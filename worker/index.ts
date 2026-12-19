import { Hono, type Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'

type Env = { Bindings: { DB: D1Database; ADMIN_SETUP_KEY?: string }; Variables: { account: Omit<Account, 'password_hash'> } }
type Account = { id: number; display_name: string; email: string; password_hash: string; role: 'ADMIN' | 'MEMBER'; active: number }
type ProductRow = { id:number; item_code:string; item_name:string; unit:string; brand:string|null; minimum_stock:number; store_location:string|null; opening_balance:number; quantity:number }
type BatchRow = { id:number; product_id:number; stockroom_batch_id:string; supplier_batch_number:string|null; expiry_date:string|null; quantity_on_hand:number }
type MovementRow = { id:number; movement_date:string; product_id:number; stockroom_batch_id:string; movement_type:string; quantity:number; counterparty:string; reference_number:string|null; recorded_by:string; remarks:string|null; item_balance:number; transaction_id:number; transaction_type:string; corrects_transaction_id:number|null; transaction_status:string; effective_quantity:number; is_primary_transaction_movement:number }
type AdjustmentEffect = { batchId:number; quantity:number; direction:'IN'|'OUT' }
type AdjustmentPlan = { sourceMovementId:number; before:number; after:number; effects:AdjustmentEffect[] }

const app = new Hono<Env>().basePath('/api')
const fail = (c: Context<Env>, status: 400|401|403|404|409|429|500, code: string, message: string) => c.json({error:{code,message}}, status)
const dateOnly = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
const stockBusinessDate = (at = new Date()) => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dubai',year:'numeric',month:'2-digit',day:'2-digit'}).format(at)
const positiveInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0
const nonNegativeInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const getBody = async (c: Context<Env>) => { try { return await c.req.json<Record<string,unknown>>() } catch { return null } }
const text = (v: unknown) => typeof v === 'string' ? v.trim() : ''
const requireAdmin = (c: Context<Env>) => c.get('account').role === 'ADMIN' ? null : fail(c,403,'ADMIN_REQUIRED','Only an Admin can correct or reverse stock transactions.')
const adjustmentKey = (accountId:number,clientKey:string) => `account:${accountId}:stock-adjustment:${clientKey}`
const hasLaterExternalMovement = async (db:D1Database,sourceTransactionId:number,sourceMovementId:number,batchId:number) => Boolean(await db.prepare(`SELECT 1 FROM stock_movements m JOIN stock_transactions t ON t.id=m.transaction_id
  WHERE m.batch_id=? AND m.id>? AND t.id<>? AND NOT EXISTS (
    SELECT 1 FROM stock_transaction_adjustments adjustment
    WHERE adjustment.adjustment_transaction_id=t.id AND adjustment.source_transaction_id=?
  ) LIMIT 1`).bind(batchId,sourceMovementId,sourceTransactionId,sourceTransactionId).first())
async function saveAdjustment(db:D1Database,source:{id:number;reference_number:string|null;counterparty:string},actor:Omit<Account,'password_hash'>,type:'CORRECTION'|'REVERSAL',reason:string,key:string,reference:string,stamp:string,plans:AdjustmentPlan[],summary:string) {
  const movementDate=stockBusinessDate(new Date(stamp))
  const statements:D1PreparedStatement[]=[
    db.prepare("INSERT INTO stock_transactions(transaction_type,reference_number,counterparty,recorded_by,remarks,idempotency_key,created_at,corrects_transaction_id) VALUES('REVERSAL',?,?,?,?,?,?,?)").bind(reference,source.counterparty,actor.display_name,`${type}: ${reason}`,key,stamp,source.id),
    db.prepare(`INSERT INTO stock_transaction_adjustments(source_transaction_id,adjustment_transaction_id,adjustment_type,reason,admin_id,admin_name,idempotency_key,created_at)
      SELECT ?,id,?,?,?,?,?,? FROM stock_transactions WHERE idempotency_key=?`).bind(source.id,type,reason,actor.id,actor.display_name,key,stamp,key)
  ]
  for(const plan of plans){
    const expected=plan.effects.reduce((sum,effect)=>sum+effect.quantity,0)
    statements.push(db.prepare(`INSERT INTO stock_transaction_adjustment_targets(adjustment_id,source_movement_id,effective_quantity_before,effective_quantity_after,expected_effect_count,expected_effect_quantity)
      SELECT id,?,?,?,?,? FROM stock_transaction_adjustments WHERE idempotency_key=?`).bind(plan.sourceMovementId,plan.before,plan.after,plan.effects.length,expected,key))
    for(const effect of plan.effects){
      const movementType=effect.direction==='IN'?'REVERSAL_IN':'REVERSAL_OUT'
      const current=await db.prepare('SELECT quantity_on_hand FROM batches WHERE id=?').bind(effect.batchId).first<{quantity_on_hand:number}>(),expectedCurrent=current?.quantity_on_hand??-1
      statements.push(db.prepare(`INSERT INTO stock_movements(transaction_id,product_id,batch_id,movement_type,quantity,movement_date,item_balance,created_at)
        SELECT t.id,b.product_id,b.id,?,?,?,(SELECT COALESCE(SUM(quantity_on_hand),0) FROM batches WHERE product_id=b.product_id)+?,?
        FROM stock_transactions t JOIN batches b ON b.id=? AND b.product_id=(SELECT product_id FROM stock_movements WHERE id=?)
        WHERE t.idempotency_key=? AND b.quantity_on_hand=? AND EXISTS(SELECT 1 FROM products p WHERE p.id=b.product_id AND p.active=1)
          AND (?='OUT' OR b.expiry_date IS NULL OR date(b.expiry_date)>=date(?))
          AND NOT EXISTS(SELECT 1 FROM stock_movements later JOIN stock_transactions later_transaction ON later_transaction.id=later.transaction_id
            WHERE later.batch_id=b.id AND later.id>? AND later_transaction.id<>? AND NOT EXISTS(
              SELECT 1 FROM stock_transaction_adjustments previous WHERE previous.adjustment_transaction_id=later_transaction.id AND previous.source_transaction_id=?
            ))`).bind(movementType,effect.quantity,movementDate,effect.direction==='IN'?effect.quantity:-effect.quantity,stamp,effect.batchId,plan.sourceMovementId,key,expectedCurrent,effect.direction,movementDate,plan.sourceMovementId,source.id,source.id))
      if(effect.direction==='IN'){
        statements.push(db.prepare(`UPDATE batches SET quantity_on_hand=quantity_on_hand+? WHERE id=? AND product_id=(SELECT product_id FROM stock_movements WHERE id=?) AND quantity_on_hand=? AND (expiry_date IS NULL OR date(expiry_date)>=date(?)) AND EXISTS(SELECT 1 FROM products p WHERE p.id=batches.product_id AND p.active=1) AND changes()=1`).bind(effect.quantity,effect.batchId,plan.sourceMovementId,expectedCurrent,movementDate))
      }else{
        statements.push(db.prepare(`UPDATE batches SET quantity_on_hand=quantity_on_hand-? WHERE id=? AND product_id=(SELECT product_id FROM stock_movements WHERE id=?) AND quantity_on_hand=? AND quantity_on_hand>=? AND EXISTS(SELECT 1 FROM products p WHERE p.id=batches.product_id AND p.active=1) AND changes()=1`).bind(effect.quantity,effect.batchId,plan.sourceMovementId,expectedCurrent,effect.quantity))
      }
      statements.push(db.prepare(`INSERT INTO stock_transaction_adjustment_effects(target_id,adjustment_movement_id,quantity)
        SELECT target.id,m.id,? FROM stock_transaction_adjustment_targets target
        JOIN stock_transaction_adjustments adjustment ON adjustment.id=target.adjustment_id
        JOIN stock_movements m ON m.transaction_id=adjustment.adjustment_transaction_id AND m.batch_id=? AND m.movement_type=?
        WHERE adjustment.idempotency_key=? AND target.source_movement_id=? AND changes()=1`).bind(effect.quantity,effect.batchId,movementType,key,plan.sourceMovementId))
    }
    statements.push(db.prepare(`UPDATE stock_transaction_adjustment_targets SET complete=1
      WHERE adjustment_id=(SELECT id FROM stock_transaction_adjustments WHERE idempotency_key=?) AND source_movement_id=? AND complete=0`).bind(key,plan.sourceMovementId))
  }
  statements.push(db.prepare('INSERT INTO audit_events(actor_id,actor_name,event_type,target_type,target_id,summary,created_at) VALUES(?,?,?,\'STOCK_TRANSACTION\',?,?,?)').bind(actor.id,actor.display_name,type==='CORRECTION'?'STOCK_TRANSACTION_CORRECTED':'STOCK_TRANSACTION_REVERSED',source.id,summary,stamp))
  await db.batch(statements)
}
async function findAdjustmentByKey(db:D1Database,key:string) {
  return db.prepare(`SELECT adjustment.id,adjustment.source_transaction_id,adjustment.adjustment_transaction_id,adjustment.adjustment_type,adjustment.reason,transaction_record.reference_number,adjustment.idempotency_key
    FROM stock_transaction_adjustments adjustment JOIN stock_transactions transaction_record ON transaction_record.id=adjustment.adjustment_transaction_id
    WHERE adjustment.idempotency_key=?`).bind(key).first<{id:number;source_transaction_id:number;adjustment_transaction_id:number;adjustment_type:'CORRECTION'|'REVERSAL';reason:string;reference_number:string|null;idempotency_key:string}>()
}
const SESSION_COOKIE = 'stockroom_session'
const SESSION_SECONDS = 60 * 60 * 8
const LOGIN_LOCK_SECONDS = 60
const LOGIN_LOCK_MESSAGE = 'Too many failed login attempts. Please try again in 60 seconds.'
const IDLE_SESSION_MESSAGE = 'Your session has expired due to inactivity. Please log in again.'
const DUMMY_PASSWORD_HASH = 'pbkdf2-sha256$100000$00000000000000000000000000000000$a450cc02bc0e9d6514cb1d4451979c311ede8b2d2ec01eaaa11aff37ba854094'
async function loginLockResponse(c:Context<Env>,emailHash:string) {
  const lock=await c.env.DB.prepare("SELECT CAST((julianday(locked_until)-julianday('now'))*86400+0.999 AS INTEGER) AS remaining FROM login_attempts WHERE email_hash=? AND locked_until IS NOT NULL AND datetime(locked_until)>datetime('now')").bind(emailHash).first<{remaining:number}>()
  return lock ? c.json({error:{code:'LOGIN_LOCKED',message:LOGIN_LOCK_MESSAGE},retryAfterSeconds:Math.max(1,lock.remaining)},429) : null
}
// Workers Web Crypto rejects PBKDF2 iteration counts above its runtime limit.
const PASSWORD_HASH_ITERATIONS = 100_000
const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
const fromHex = (value: string) => new Uint8Array(value.match(/.{2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? [])
async function hashPassword(password: string, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PASSWORD_HASH_ITERATIONS }, key, 256)
  return `pbkdf2-sha256$${PASSWORD_HASH_ITERATIONS}$${toHex(salt)}$${toHex(new Uint8Array(bits))}`
}
async function verifyPassword(password: string, stored: string) {
  const [algorithm, iterations, saltHex, expectedHex] = stored.split('$')
  if (algorithm !== 'pbkdf2-sha256' || iterations !== String(PASSWORD_HASH_ITERATIONS) || !saltHex || !expectedHex) return false
  const calculated = await hashPassword(password, fromHex(saltHex))
  const actual = fromHex(calculated.split('$')[3])
  const expected = fromHex(expectedHex)
  return actual.length === expected.length && actual.reduce((diff, value, index) => diff | (value ^ expected[index]), 0) === 0
}
const sessionHash = async (token: string) => toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))))

app.get('/health', c => c.json({ status: 'ok', persistence: 'd1', authentication: 'enabled' }))
app.get('/auth/setup-status', async c => {
  const row = await c.env.DB.prepare("SELECT COUNT(*) AS count FROM access_accounts WHERE role='ADMIN'").first<{count:number}>()
  return c.json({setupRequired:(row?.count ?? 0) === 0})
})
app.post('/auth/setup', async c => {
  const configuredSetupKey=c.env.ADMIN_SETUP_KEY
  const suppliedSetupKey=c.req.header('X-Admin-Setup-Key')
  if(!configuredSetupKey||!suppliedSetupKey||suppliedSetupKey.length!==configuredSetupKey.length)return fail(c,403,'SETUP_KEY_REQUIRED','Admin setup is not configured or the setup key is invalid.')
  const setupKeyMismatch=[...configuredSetupKey].reduce((diff,char,index)=>diff|(char.charCodeAt(0)^suppliedSetupKey.charCodeAt(index)),0)
  if(setupKeyMismatch!==0)return fail(c,403,'SETUP_KEY_REQUIRED','Admin setup is not configured or the setup key is invalid.')
  if(c.req.header('Origin') && new URL(c.req.header('Origin')!).origin !== new URL(c.req.url).origin)return fail(c,403,'CROSS_ORIGIN_DENIED','Cross-origin setup is disabled.')
  const body=await getBody(c);if(!body)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const name=text(body.displayName),email=text(body.email).toLowerCase(),password=typeof body.password==='string'?body.password:''
  if(name.length<1||name.length>120||!/^\S+@\S+\.\S+$/.test(email)||email.length>254||password.length<6||password.length>128)return fail(c,400,'VALIDATION_ERROR','Enter a name, valid email, and password of 6-128 characters.')
  let setupStage='password_hash'
  try {
    const passwordHash=await hashPassword(password)
    setupStage='admin_insert'
    const account=await c.env.DB.prepare("INSERT INTO access_accounts(display_name,email,password_hash,role) SELECT ?,?,?, 'ADMIN' WHERE NOT EXISTS (SELECT 1 FROM access_accounts WHERE role='ADMIN') RETURNING id,display_name,email,role,active").bind(name,email,passwordHash).first<Omit<Account,'password_hash'>>()
    if(!account)return fail(c,409,'SETUP_COMPLETE','An Admin account already exists. Sign in instead.')
    setupStage='session_insert'
    const token=crypto.randomUUID()+crypto.randomUUID(),hash=await sessionHash(token)
    await c.env.DB.prepare("INSERT INTO access_sessions(account_id,token_hash,expires_at) VALUES(?,?,datetime('now', '+8 hours'))").bind(account.id,hash).run()
    setCookie(c,SESSION_COOKIE,token,{httpOnly:true,secure:new URL(c.req.url).protocol==='https:',sameSite:'Strict',path:'/api',maxAge:SESSION_SECONDS})
    return c.json({account:{id:account.id,displayName:account.display_name,email:account.email,role:account.role}})
  } catch(e) {
    if(e instanceof Error&&e.message.includes('UNIQUE'))return fail(c,409,'SETUP_COMPLETE','An Admin account already exists. Sign in instead.')
    const errorMessage=e instanceof Error?e.message:''
    const errorType=/constraint/i.test(errorMessage)?'DATABASE_CONSTRAINT':/no such (table|column)/i.test(errorMessage)?'DATABASE_SCHEMA_MISMATCH':e instanceof Error?e.name:'UNKNOWN'
    console.error(JSON.stringify({event:'admin_setup_failed',stage:setupStage,errorType}))
    return fail(c,500,'SETUP_FAILED',`Could not complete setup (${setupStage}). Contact the deployment owner.`)
  }
})
app.post('/auth/login',async c=>{
  const body=await getBody(c);if(!body)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const email=text(body.email).toLowerCase(),password=typeof body.password==='string'?body.password:''
  const emailHash=await sessionHash(email)
  await c.env.DB.prepare("DELETE FROM login_attempts WHERE updated_at<datetime('now','-1 day') AND (locked_until IS NULL OR datetime(locked_until)<=datetime('now'))").run()
  const initialLock=await loginLockResponse(c,emailHash)
  if(initialLock)return initialLock
  const account=await c.env.DB.prepare('SELECT id,display_name,email,password_hash,role,active FROM access_accounts WHERE email=?').bind(email).first<Account>()
  const passwordMatches=await verifyPassword(password,account?.password_hash??DUMMY_PASSWORD_HASH)
  if(!account||account.active!==1||!passwordMatches){
    const attempt=await c.env.DB.prepare(`INSERT INTO login_attempts(email_hash,failed_attempts,updated_at) VALUES(?,1,CURRENT_TIMESTAMP)
      ON CONFLICT(email_hash) DO UPDATE SET
        failed_attempts=CASE WHEN login_attempts.locked_until IS NOT NULL AND datetime(login_attempts.locked_until)<=datetime('now') THEN 1 ELSE MIN(login_attempts.failed_attempts+1,5) END,
        locked_until=CASE
          WHEN login_attempts.locked_until IS NOT NULL AND datetime(login_attempts.locked_until)>datetime('now') THEN login_attempts.locked_until
          WHEN login_attempts.locked_until IS NOT NULL AND datetime(login_attempts.locked_until)<=datetime('now') THEN NULL
          WHEN login_attempts.failed_attempts>=4 THEN datetime('now','+60 seconds')
          ELSE NULL END,
        updated_at=CURRENT_TIMESTAMP
      RETURNING failed_attempts,locked_until`).bind(emailHash).first<{failed_attempts:number;locked_until:string|null}>()
    if(attempt?.locked_until){
      const remaining=await c.env.DB.prepare("SELECT CAST((julianday(?)-julianday('now'))*86400+0.999 AS INTEGER) AS seconds").bind(attempt.locked_until).first<{seconds:number}>()
      return c.json({error:{code:'LOGIN_LOCKED',message:LOGIN_LOCK_MESSAGE},retryAfterSeconds:Math.max(1,remaining?.seconds??LOGIN_LOCK_SECONDS)},429)
    }
    return fail(c,401,'INVALID_CREDENTIALS','Email or password is incorrect.')
  }
  const token=crypto.randomUUID()+crypto.randomUUID()
  const tokenHash=await sessionHash(token)
  const sessionWrites=await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM login_attempts WHERE email_hash=? AND (locked_until IS NULL OR datetime(locked_until)<=datetime('now'))").bind(emailHash),
    c.env.DB.prepare(`INSERT INTO access_sessions(account_id,token_hash,expires_at)
      SELECT ?,?,datetime('now','+8 hours') WHERE NOT EXISTS (
        SELECT 1 FROM login_attempts WHERE email_hash=? AND locked_until IS NOT NULL AND datetime(locked_until)>datetime('now')
      )`).bind(account.id,tokenHash,emailHash),
  ])
  if(!sessionWrites[1].meta.changes){
    const concurrentLock=await loginLockResponse(c,emailHash)
    if(concurrentLock)return concurrentLock
    return fail(c,500,'SESSION_CREATE_FAILED','Could not complete sign in. Please try again.')
  }
  setCookie(c,SESSION_COOKIE,token,{httpOnly:true,secure:new URL(c.req.url).protocol==='https:',sameSite:'Strict',path:'/api',maxAge:SESSION_SECONDS})
  return c.json({account:{id:account.id,displayName:account.display_name,email:account.email,role:account.role}})
})
app.use('*',async(c,next)=>{
  if(['/health','/auth/setup-status','/auth/setup','/auth/login','/auth/logout'].includes(c.req.path))return next()
  const token=getCookie(c,SESSION_COOKIE)
  if(!token)return fail(c,401,'AUTH_REQUIRED','Sign in to access this resource.')
  const tokenHash=await sessionHash(token)
  const session=await c.env.DB.prepare('SELECT s.expires_at,s.revoked_at,a.id,a.display_name,a.email,a.role,a.active FROM access_sessions s JOIN access_accounts a ON a.id=s.account_id WHERE s.token_hash=?').bind(tokenHash).first<{expires_at:string;revoked_at:string|null;id:number;display_name:string;email:string;role:'ADMIN'|'MEMBER';active:number}>()
  if(!session||session.revoked_at||session.active!==1)return fail(c,401,'AUTH_REQUIRED','Session expired. Sign in again.')
  const stillValid=await c.env.DB.prepare("SELECT 1 AS valid WHERE datetime(?)>datetime('now')").bind(session.expires_at).first<{valid:number}>()
  if(!stillValid){
    await c.env.DB.prepare("UPDATE access_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE token_hash=? AND revoked_at IS NULL AND datetime(expires_at)<=datetime('now')").bind(tokenHash).run()
    return fail(c,401,'SESSION_EXPIRED',IDLE_SESSION_MESSAGE)
  }
  const account={id:session.id,display_name:session.display_name,email:session.email,role:session.role,active:session.active}
  if(c.req.header('X-Session-Activity')==='1'){
    const touched=await c.env.DB.prepare("UPDATE access_sessions SET expires_at=datetime('now','+8 hours'),last_seen_at=CURRENT_TIMESTAMP WHERE token_hash=? AND revoked_at IS NULL AND datetime(expires_at)>datetime('now')").bind(tokenHash).run()
    if(!touched.meta.changes)return fail(c,401,'SESSION_EXPIRED',IDLE_SESSION_MESSAGE)
    setCookie(c,SESSION_COOKIE,token,{httpOnly:true,secure:new URL(c.req.url).protocol==='https:',sameSite:'Strict',path:'/api',maxAge:SESSION_SECONDS})
  }
  const adminOnlyGetPaths=['/api/auth/members','/api/audit-events','/api/disposals','/api/archived-records']
  if(c.req.method==='GET'&&adminOnlyGetPaths.includes(c.req.path)&&account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can access this resource.')
  if(c.req.method==='POST'&&['/items','/suppliers','/auth/members'].includes(c.req.path.replace('/api',''))&&account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can make this change.')
  if(c.req.method==='PATCH'&&c.req.path.startsWith('/api/items/')&&account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can archive items.')
  if(c.req.method==='DELETE'&&c.req.path.startsWith('/api/items/')&&account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can permanently delete items.')
  if(c.req.method==='POST'&&c.req.path.startsWith('/api/archived-records/')&&account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can restore archived records.')
  if(c.req.method==='POST'&&c.req.path==='/api/requests'&&account.role!=='MEMBER')return fail(c,403,'MEMBER_REQUIRED','Only a Member can submit approval requests.')
  if(c.req.path.startsWith('/api/member/pinned-items')&&account.role!=='MEMBER')return fail(c,403,'MEMBER_REQUIRED','Only Members can manage their own pinned items.')
  if(c.req.method==='POST'&&c.req.path.startsWith('/api/requests/')&&c.req.path.endsWith('/revisions')&&account.role!=='MEMBER')return fail(c,403,'MEMBER_REQUIRED','Only a Member can revise a request.')
  if(c.req.method==='POST'&&c.req.path.startsWith('/api/requests/')&&!c.req.path.endsWith('/revisions')&&account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can review requests.')
  c.set('account',account)
  await next()
})
app.get('/auth/me',c=>{const a=c.get('account') as Omit<Account,'password_hash'>;return c.json({account:{id:a.id,displayName:a.display_name,email:a.email,role:a.role}})})
app.post('/auth/activity',c=>c.json({ok:true}))
app.get('/member/pinned-items',async c=>{
  const actor=c.get('account')
  if(actor.role!=='MEMBER')return fail(c,403,'MEMBER_REQUIRED','Only Members can view pinned items.')
  const pins=await c.env.DB.prepare(`SELECT pin.product_id FROM member_pinned_items pin
    JOIN access_accounts member ON member.id=pin.member_id AND member.role='MEMBER' AND member.active=1
    JOIN products item ON item.id=pin.product_id AND item.active=1
    WHERE pin.member_id=? ORDER BY pin.created_at DESC,pin.product_id`).bind(actor.id).all<{product_id:number}>()
  return c.json({productIds:pins.results.map(pin=>pin.product_id)})
})
app.post('/member/pinned-items',async c=>{
  const actor=c.get('account')
  if(actor.role!=='MEMBER')return fail(c,403,'MEMBER_REQUIRED','Only Members can manage their own pinned items.')
  const body=await getBody(c)
  if(!body)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const productId=body.productId
  if(!positiveInt(productId))return fail(c,400,'VALIDATION_ERROR','Provide a valid inventory item ID.')
  try{
    const result=await c.env.DB.prepare(`INSERT INTO member_pinned_items(member_id,product_id)
      SELECT ?,item.id FROM products item WHERE item.id=? AND item.active=1`).bind(actor.id,productId).run()
    if(result.meta.changes!==1)return fail(c,404,'ITEM_NOT_FOUND','Active inventory item was not found.')
    return c.json({pinned:true,productId},201)
  }catch(error){
    if(error instanceof Error&&error.message.includes('UNIQUE'))return fail(c,409,'ITEM_ALREADY_PINNED','This item is already pinned to your dashboard.')
    console.error(JSON.stringify({event:'member_pin_failed',error:error instanceof Error?error.message:'unknown'}))
    return fail(c,500,'PIN_FAILED','Could not save this pinned item.')
  }
})
app.delete('/member/pinned-items/:productId',async c=>{
  const actor=c.get('account')
  if(actor.role!=='MEMBER')return fail(c,403,'MEMBER_REQUIRED','Only Members can manage their own pinned items.')
  const productId=Number(c.req.param('productId'))
  if(!positiveInt(productId))return fail(c,400,'VALIDATION_ERROR','Inventory item ID is invalid.')
  const result=await c.env.DB.prepare('DELETE FROM member_pinned_items WHERE member_id=? AND product_id=?').bind(actor.id,productId).run()
  if(result.meta.changes!==1)return fail(c,404,'PIN_NOT_FOUND','This item is not pinned to your account.')
  return c.json({unpinned:true,productId})
})
app.post('/auth/logout',async c=>{const token=getCookie(c,SESSION_COOKIE);if(token)await c.env.DB.prepare("UPDATE access_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE token_hash=? AND revoked_at IS NULL").bind(await sessionHash(token)).run();deleteCookie(c,SESSION_COOKIE,{httpOnly:true,secure:new URL(c.req.url).protocol==='https:',sameSite:'Strict',path:'/api'});return c.json({ok:true})})
app.get('/auth/members',async c=>{
  const account=c.get('account')
  if(account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can manage Member accounts.')
  const result=await c.env.DB.prepare("SELECT id,display_name,email,active,created_at,archived_at FROM access_accounts WHERE role='MEMBER' ORDER BY (archived_at IS NOT NULL),display_name,id LIMIT 200").all<{id:number;display_name:string;email:string;active:number;created_at:string;archived_at:string|null}>()
  return c.json({members:result.results.map(member=>({id:member.id,displayName:member.display_name,email:member.email,active:member.active===1,archivedAt:member.archived_at,createdAt:member.created_at}))})
})
app.post('/auth/members',async c=>{
  const account=c.get('account')
  if(account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can create Member accounts.')
  const body=await getBody(c);if(!body)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const name=text(body.displayName),email=text(body.email).toLowerCase(),password=typeof body.password==='string'?body.password:''
  if(name.length<1||name.length>120||!/^\S+@\S+\.\S+$/.test(email)||email.length>254||password.length<6||password.length>128)return fail(c,400,'VALIDATION_ERROR','Enter a name, valid email, and password of 6-128 characters.')
  try{
    await c.env.DB.batch([
      c.env.DB.prepare("INSERT INTO access_accounts(display_name,email,password_hash,role) VALUES(?,?,?,'MEMBER')").bind(name,email,await hashPassword(password)),
      c.env.DB.prepare("INSERT INTO audit_events(actor_id,actor_name,event_type,target_type,target_id,summary) SELECT ?,?,'MEMBER_CREATED','MEMBER',id,? FROM access_accounts WHERE email=? AND role='MEMBER'").bind(account.id,account.display_name,`Created Member account for ${name}.`,email)
    ])
    const result=await c.env.DB.prepare("SELECT id,display_name,email,active,created_at FROM access_accounts WHERE email=? AND role='MEMBER'").bind(email).first<{id:number;display_name:string;email:string;active:number;created_at:string}>()
    if(!result)return fail(c,500,'MEMBER_CREATE_FAILED','Could not create Member account.')
    return c.json({member:{id:result.id,displayName:result.display_name,email:result.email,active:result.active===1,createdAt:result.created_at}},201)
  }catch(error){if(error instanceof Error&&error.message.includes('UNIQUE'))return fail(c,409,'EMAIL_IN_USE','An account already uses that email.');console.error(JSON.stringify({event:'member_create_failed'}));return fail(c,500,'MEMBER_CREATE_FAILED','Could not create Member account.')}
})
app.post('/auth/members/:id/archive',async c=>{
  const actor=c.get('account')
  if(actor.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can archive Member accounts.')
  const id=Number(c.req.param('id'))
  if(!Number.isSafeInteger(id)||id<1)return fail(c,400,'INVALID_MEMBER_ID','Member account ID is invalid.')
  const member=await c.env.DB.prepare("SELECT id,display_name FROM access_accounts WHERE id=? AND role='MEMBER' AND active=1 AND archived_at IS NULL").bind(id).first<{id:number;display_name:string}>()
  if(!member)return fail(c,404,'MEMBER_NOT_FOUND','Active Member account was not found.')
  try{
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE access_accounts SET active=0,archived_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND role='MEMBER' AND active=1 AND archived_at IS NULL").bind(id),
      c.env.DB.prepare("UPDATE access_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE account_id=? AND revoked_at IS NULL").bind(id),
      c.env.DB.prepare("INSERT INTO audit_events(actor_id,actor_name,event_type,target_type,target_id,summary) SELECT ?,?,'MEMBER_ARCHIVED','MEMBER',id,? FROM access_accounts WHERE id=? AND role='MEMBER' AND archived_at IS NOT NULL").bind(actor.id,actor.display_name,`Archived Member account ${member.display_name}.`,id)
    ])
    return c.json({archived:true,memberId:id})
  }catch{console.error(JSON.stringify({event:'member_archive_failed'}));return fail(c,500,'ARCHIVE_FAILED','Could not archive Member account.')}
})
app.get('/audit-events',async c=>{
  const actor=c.get('account')
  if(actor.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can view audit trail events.')
  const limit=Math.min(Math.max(Number(c.req.query('limit')??100),1),200)
  const before=Number(c.req.query('before')??0)
  const rows=await c.env.DB.prepare(`SELECT id,actor_name,event_type,target_type,target_id,summary,created_at FROM audit_events ${Number.isSafeInteger(before)&&before>0?'WHERE id<?':''} ORDER BY id DESC LIMIT ?`).bind(...(Number.isSafeInteger(before)&&before>0?[before,limit]:[limit])).all<{id:number;actor_name:string;event_type:string;target_type:string;target_id:number|null;summary:string;created_at:string}>()
  return c.json({events:rows.results.map(event=>({id:event.id,actorName:event.actor_name,eventType:event.event_type,targetType:event.target_type,targetId:event.target_id,summary:event.summary,createdAt:event.created_at})),nextBefore:rows.results.length===limit?rows.results.at(-1)?.id:null})
})
app.get('/transactions/:id/adjustment-history',async c=>{
  const denied=requireAdmin(c);if(denied)return denied
  const sourceId=Number(c.req.param('id'))
  if(!positiveInt(sourceId))return fail(c,400,'INVALID_TRANSACTION_ID','Transaction ID is invalid.')
  const source=await c.env.DB.prepare('SELECT id,transaction_type,reference_number,counterparty,recorded_by,remarks,created_at FROM stock_transactions WHERE id=? AND corrects_transaction_id IS NULL').bind(sourceId).first<{id:number;transaction_type:string;reference_number:string|null;counterparty:string;recorded_by:string;remarks:string|null;created_at:string}>()
  if(!source)return fail(c,404,'TRANSACTION_NOT_FOUND','Original stock transaction was not found.')
  const [movements,adjustments,targets,effects]=await Promise.all([
    c.env.DB.prepare(`SELECT m.id,m.product_id,p.item_code,p.item_name,p.unit,b.stockroom_batch_id,m.movement_type,m.quantity,
      COALESCE((SELECT target.effective_quantity_after FROM stock_transaction_adjustment_targets target WHERE target.source_movement_id=m.id ORDER BY target.id DESC LIMIT 1),m.quantity) effective_quantity
      FROM stock_movements m JOIN products p ON p.id=m.product_id JOIN batches b ON b.id=m.batch_id WHERE m.transaction_id=? ORDER BY m.id`).bind(sourceId).all<{id:number;product_id:number;item_code:string;item_name:string;unit:string;stockroom_batch_id:string;movement_type:string;quantity:number;effective_quantity:number}>(),
    c.env.DB.prepare(`SELECT adjustment.id,adjustment.adjustment_type,adjustment.reason,adjustment.admin_id,adjustment.admin_name,adjustment.created_at,
      transaction_record.id adjustment_transaction_id,transaction_record.reference_number
      FROM stock_transaction_adjustments adjustment JOIN stock_transactions transaction_record ON transaction_record.id=adjustment.adjustment_transaction_id
      WHERE adjustment.source_transaction_id=? ORDER BY adjustment.id`).bind(sourceId).all<{id:number;adjustment_type:string;reason:string;admin_id:number;admin_name:string;created_at:string;adjustment_transaction_id:number;reference_number:string|null}>(),
    c.env.DB.prepare(`SELECT target.id,target.adjustment_id,target.source_movement_id,target.effective_quantity_before,target.effective_quantity_after,target.complete,
      source.product_id,p.item_name,p.item_code,p.unit,b.stockroom_batch_id
      FROM stock_transaction_adjustment_targets target JOIN stock_movements source ON source.id=target.source_movement_id
      JOIN products p ON p.id=source.product_id JOIN batches b ON b.id=source.batch_id
      JOIN stock_transaction_adjustments adjustment ON adjustment.id=target.adjustment_id WHERE adjustment.source_transaction_id=? ORDER BY target.id`).bind(sourceId).all<{id:number;adjustment_id:number;source_movement_id:number;effective_quantity_before:number;effective_quantity_after:number;complete:number;product_id:number;item_name:string;item_code:string;unit:string;stockroom_batch_id:string}>(),
    c.env.DB.prepare(`SELECT effect.target_id,effect.quantity,m.id movement_id,m.movement_type,b.stockroom_batch_id,b.expiry_date
      FROM stock_transaction_adjustment_effects effect JOIN stock_movements m ON m.id=effect.adjustment_movement_id JOIN batches b ON b.id=m.batch_id
      JOIN stock_transaction_adjustment_targets target ON target.id=effect.target_id JOIN stock_transaction_adjustments adjustment ON adjustment.id=target.adjustment_id
      WHERE adjustment.source_transaction_id=? ORDER BY effect.id`).bind(sourceId).all<{target_id:number;quantity:number;movement_id:number;movement_type:string;stockroom_batch_id:string;expiry_date:string|null}>()
  ])
  const status=adjustments.results.some(adjustment=>adjustment.adjustment_type==='REVERSAL')?'REVERSED':adjustments.results.length?'CORRECTED':'RECORDED'
  return c.json({transaction:{id:source.id,type:source.transaction_type,reference:source.reference_number??'',counterparty:source.counterparty,recordedBy:source.recorded_by,remarks:source.remarks??'',createdAt:source.created_at,status},
    movements:movements.results.map(row=>({id:row.id,productId:row.product_id,itemCode:row.item_code,itemName:row.item_name,unit:row.unit,batchId:row.stockroom_batch_id,type:row.movement_type,originalQuantity:row.quantity,effectiveQuantity:row.effective_quantity})),
    adjustments:adjustments.results.map(row=>({id:row.id,transactionId:row.adjustment_transaction_id,reference:row.reference_number??'',type:row.adjustment_type,reason:row.reason,adminId:row.admin_id,adminName:row.admin_name,createdAt:row.created_at,
      targets:targets.results.filter(target=>target.adjustment_id===row.id).map(target=>({sourceMovementId:target.source_movement_id,itemName:target.item_name,itemCode:target.item_code,unit:target.unit,sourceBatchId:target.stockroom_batch_id,quantityBefore:target.effective_quantity_before,quantityAfter:target.effective_quantity_after,complete:target.complete===1,
        effects:effects.results.filter(effect=>effect.target_id===target.id).map(effect=>({movementId:effect.movement_id,type:effect.movement_type,batchId:effect.stockroom_batch_id,expiryDate:effect.expiry_date,quantity:effect.quantity}))}))}))})
})
app.post('/transactions/:id/corrections',async c=>{
  const denied=requireAdmin(c);if(denied)return denied
  const sourceId=Number(c.req.param('id')),body=await getBody(c)
  if(!positiveInt(sourceId))return fail(c,400,'INVALID_TRANSACTION_ID','Transaction ID is invalid.')
  if(!body)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const movementId=body.movementId,correctedQuantity=body.correctedQuantity,reason=text(body.reason),clientKey=text(body.idempotencyKey)
  if(!positiveInt(movementId)||!nonNegativeInt(correctedQuantity)||reason.length<5||reason.length>2000||!clientKey||clientKey.length>200)return fail(c,400,'VALIDATION_ERROR','Provide a movement, whole-number corrected quantity, a reason of 5-2000 characters, and a valid idempotency key.')
  const key=adjustmentKey(c.get('account').id,clientKey)
  const existing=await findAdjustmentByKey(c.env.DB,key)
  if(existing){
    const target=await c.env.DB.prepare('SELECT source_movement_id,effective_quantity_after FROM stock_transaction_adjustment_targets WHERE adjustment_id=?').bind(existing.id).first<{source_movement_id:number;effective_quantity_after:number}>()
    if(existing.source_transaction_id===sourceId&&existing.adjustment_type==='CORRECTION'&&existing.reason===reason&&target?.source_movement_id===movementId&&target.effective_quantity_after===correctedQuantity)return c.json({adjustmentId:existing.id,transactionId:existing.adjustment_transaction_id,reference:existing.reference_number??'',status:'CORRECTED',correctedQuantity},200)
    return fail(c,409,'IDEMPOTENCY_KEY_REUSED','This idempotency key was already used for a different adjustment.')
  }
  const source=await c.env.DB.prepare(`SELECT t.id,t.transaction_type,t.reference_number,t.counterparty,t.recorded_by,m.id movement_id,m.product_id,m.batch_id,m.quantity,m.movement_type,
    b.stockroom_batch_id,b.expiry_date,b.quantity_on_hand,p.item_name,p.item_code,p.unit,p.active,
    COALESCE((SELECT target.effective_quantity_after FROM stock_transaction_adjustment_targets target WHERE target.source_movement_id=m.id ORDER BY target.id DESC LIMIT 1),m.quantity) effective_quantity
    FROM stock_transactions t JOIN stock_movements m ON m.transaction_id=t.id JOIN batches b ON b.id=m.batch_id JOIN products p ON p.id=m.product_id
    WHERE t.id=? AND m.id=? AND t.transaction_type IN ('RECEIPT','ISSUE') AND t.corrects_transaction_id IS NULL AND m.movement_type IN ('RECEIVED','ISSUED')`).bind(sourceId,movementId).first<{id:number;transaction_type:'RECEIPT'|'ISSUE';reference_number:string|null;counterparty:string;recorded_by:string;movement_id:number;product_id:number;batch_id:number;quantity:number;movement_type:'RECEIVED'|'ISSUED';stockroom_batch_id:string;expiry_date:string|null;quantity_on_hand:number;item_name:string;item_code:string;unit:string;active:number;effective_quantity:number}>()
  if(!source)return fail(c,404,'TRANSACTION_NOT_FOUND','An original receipt or issue movement was not found.')
  if(source.active!==1)return fail(c,409,'ITEM_INACTIVE','Archived items cannot be corrected automatically.')
  if(await c.env.DB.prepare("SELECT 1 FROM stock_transaction_adjustments WHERE source_transaction_id=? AND adjustment_type='REVERSAL'").bind(sourceId).first())return fail(c,409,'TRANSACTION_REVERSED','A reversed transaction cannot be corrected.')
  if(correctedQuantity===source.effective_quantity)return fail(c,400,'NO_CORRECTION_NEEDED','Corrected quantity must differ from the current effective quantity.')
  if(await hasLaterExternalMovement(c.env.DB,sourceId,source.movement_id,source.batch_id))return fail(c,409,'DEPENDENT_MOVEMENTS','A later stock movement uses this batch. Review the linked transactions before correcting it.')
  const stamp=new Date().toISOString(),today=stockBusinessDate(),delta=source.movement_type==='RECEIVED'?correctedQuantity-source.effective_quantity:source.effective_quantity-correctedQuantity
  const effects:AdjustmentEffect[]=[]
  if(delta>0){
    if(source.expiry_date&&source.expiry_date<today)return fail(c,409,'EXPIRED_BATCH','The affected batch is expired; the correction cannot restore it to usable stock.')
    effects.push({batchId:source.batch_id,quantity:delta,direction:'IN'})
  }else{
    const quantity=-delta
    if(source.movement_type==='RECEIVED'){
      if(source.quantity_on_hand<quantity)return fail(c,409,'INSUFFICIENT_BATCH_STOCK','The original receipt batch no longer contains enough stock for this correction.')
      effects.push({batchId:source.batch_id,quantity,direction:'OUT'})
    }else{
      const dated=await c.env.DB.prepare('SELECT id,quantity_on_hand FROM batches WHERE product_id=? AND expiry_date IS NOT NULL AND date(expiry_date)>=date(?) AND quantity_on_hand>0 ORDER BY date(expiry_date),id').bind(source.product_id,today).all<{id:number;quantity_on_hand:number}>()
      const undated=await c.env.DB.prepare('SELECT id,quantity_on_hand FROM batches WHERE product_id=? AND expiry_date IS NULL AND quantity_on_hand>0 ORDER BY id').bind(source.product_id).all<{id:number;quantity_on_hand:number}>()
      let remaining=quantity
      for(const batch of [...dated.results,...undated.results]){if(!remaining)break;const take=Math.min(remaining,batch.quantity_on_hand);effects.push({batchId:batch.id,quantity:take,direction:'OUT'});remaining-=take}
      if(remaining)return fail(c,409,'INSUFFICIENT_ELIGIBLE_STOCK',`Only ${quantity-remaining} eligible units are available for the corrected issue.`)
    }
  }
  const reference=`ADJ-${today.replaceAll('-','')}-${crypto.randomUUID().slice(0,8).toUpperCase()}`
  const statusBefore=await c.env.DB.prepare("SELECT 1 FROM stock_transaction_adjustments WHERE source_transaction_id=? AND adjustment_type='CORRECTION' LIMIT 1").bind(sourceId).first()?'CORRECTED':'RECORDED'
  const summary=`${statusBefore} → CORRECTED ${source.transaction_type} ${source.reference_number??`#${source.id}`} line ${source.movement_id} (${source.item_name}, batch ${source.stockroom_batch_id}): ${source.effective_quantity} → ${correctedQuantity} ${source.unit}; stock adjustment ${delta>0?'+':''}${delta}; reason: ${reason}`
  try{
    await saveAdjustment(c.env.DB,{id:source.id,reference_number:source.reference_number,counterparty:source.counterparty},c.get('account'),'CORRECTION',reason,key,reference,stamp,[{sourceMovementId:source.movement_id,before:source.effective_quantity,after:correctedQuantity,effects}],summary)
    return c.json({adjustmentId:await c.env.DB.prepare('SELECT id FROM stock_transaction_adjustments WHERE idempotency_key=?').bind(key).first<{id:number}>().then(row=>row?.id??null),transactionId:await c.env.DB.prepare('SELECT adjustment_transaction_id id FROM stock_transaction_adjustments WHERE idempotency_key=?').bind(key).first<{id:number}>().then(row=>row?.id??null),reference,status:'CORRECTED',correctedQuantity},201)
  }catch(error){
    const message=error instanceof Error?error.message:''
    const retry=await findAdjustmentByKey(c.env.DB,key)
    if(retry){const target=await c.env.DB.prepare('SELECT source_movement_id,effective_quantity_after FROM stock_transaction_adjustment_targets WHERE adjustment_id=?').bind(retry.id).first<{source_movement_id:number;effective_quantity_after:number}>();if(retry.source_transaction_id===sourceId&&retry.adjustment_type==='CORRECTION'&&retry.reason===reason&&target?.source_movement_id===movementId&&target.effective_quantity_after===correctedQuantity)return c.json({adjustmentId:retry.id,transactionId:retry.adjustment_transaction_id,reference:retry.reference_number??'',status:'CORRECTED',correctedQuantity},200)}
    const conflict=/UNIQUE|stale or invalid|insufficient batch|effects are incomplete|no such row/i.test(message)
    console.error(JSON.stringify({event:'stock_correction_failed',error:message}))
    return fail(c,conflict?409:500,conflict?'CORRECTION_CONFLICT':'CORRECTION_FAILED',conflict?'Stock or transaction history changed while correcting this item. Refresh the ledger and review the adjustment history.':'Correction could not be completed; no partial inventory change was kept.')
  }
})
app.post('/transactions/:id/reversal',async c=>{
  const denied=requireAdmin(c);if(denied)return denied
  const sourceId=Number(c.req.param('id')),body=await getBody(c)
  if(!positiveInt(sourceId))return fail(c,400,'INVALID_TRANSACTION_ID','Transaction ID is invalid.')
  if(!body)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const reason=text(body.reason),clientKey=text(body.idempotencyKey)
  if(reason.length<5||reason.length>2000||!clientKey||clientKey.length>200)return fail(c,400,'VALIDATION_ERROR','Provide a reason of 5-2000 characters and a valid idempotency key.')
  const key=adjustmentKey(c.get('account').id,clientKey),existing=await findAdjustmentByKey(c.env.DB,key)
  if(existing){if(existing.source_transaction_id===sourceId&&existing.adjustment_type==='REVERSAL'&&existing.reason===reason)return c.json({adjustmentId:existing.id,transactionId:existing.adjustment_transaction_id,reference:existing.reference_number??'',status:'REVERSED'},200);return fail(c,409,'IDEMPOTENCY_KEY_REUSED','This idempotency key was already used for a different adjustment.')}
  const source=await c.env.DB.prepare('SELECT id,transaction_type,reference_number,counterparty FROM stock_transactions WHERE id=? AND transaction_type IN (\'RECEIPT\',\'ISSUE\') AND corrects_transaction_id IS NULL').bind(sourceId).first<{id:number;transaction_type:'RECEIPT'|'ISSUE';reference_number:string|null;counterparty:string}>()
  if(!source)return fail(c,404,'TRANSACTION_NOT_FOUND','Only an original receipt or issue can be reversed.')
  if(await c.env.DB.prepare("SELECT 1 FROM stock_transaction_adjustments WHERE source_transaction_id=? AND adjustment_type='REVERSAL'").bind(sourceId).first())return fail(c,409,'ALREADY_REVERSED','This transaction has already been reversed.')
  const rows=await c.env.DB.prepare(`SELECT m.id,m.product_id,m.batch_id,m.movement_type,m.quantity,b.stockroom_batch_id,b.expiry_date,b.quantity_on_hand,p.item_name,p.active,
    COALESCE((SELECT target.effective_quantity_after FROM stock_transaction_adjustment_targets target WHERE target.source_movement_id=m.id ORDER BY target.id DESC LIMIT 1),m.quantity) effective_quantity
    FROM stock_movements m JOIN batches b ON b.id=m.batch_id JOIN products p ON p.id=m.product_id WHERE m.transaction_id=? AND m.movement_type IN ('RECEIVED','ISSUED') ORDER BY m.id`).bind(sourceId).all<{id:number;product_id:number;batch_id:number;movement_type:'RECEIVED'|'ISSUED';quantity:number;stockroom_batch_id:string;expiry_date:string|null;quantity_on_hand:number;item_name:string;active:number;effective_quantity:number}>()
  if(!rows.results.length)return fail(c,409,'NO_REVERSIBLE_MOVEMENTS','The transaction has no receipt or issue movements to reverse.')
  const stamp=new Date().toISOString(),today=stockBusinessDate(),plans:AdjustmentPlan[]=[]
  for(const row of rows.results){
    if(row.active!==1)return fail(c,409,'ITEM_INACTIVE',`Archived item ${row.item_name} cannot be reversed automatically.`)
    if(await hasLaterExternalMovement(c.env.DB,sourceId,row.id,row.batch_id))return fail(c,409,'DEPENDENT_MOVEMENTS',`A later stock movement uses batch ${row.stockroom_batch_id}. Review the linked transactions before reversing this transaction.`)
    const effects:AdjustmentEffect[]=[]
    if(source.transaction_type==='RECEIPT'){
      if(row.effective_quantity>row.quantity_on_hand)return fail(c,409,'INSUFFICIENT_BATCH_STOCK',`Batch ${row.stockroom_batch_id} no longer contains the effective receipt quantity.`)
      if(row.effective_quantity)effects.push({batchId:row.batch_id,quantity:row.effective_quantity,direction:'OUT'})
    }else{
      const allocationRows=await c.env.DB.prepare(`SELECT movement.batch_id,movement.movement_type,movement.quantity,b.stockroom_batch_id,b.expiry_date,b.quantity_on_hand
        FROM stock_transaction_adjustment_targets target JOIN stock_transaction_adjustments adjustment ON adjustment.id=target.adjustment_id
        JOIN stock_transaction_adjustment_effects effect ON effect.target_id=target.id JOIN stock_movements movement ON movement.id=effect.adjustment_movement_id
        JOIN batches b ON b.id=movement.batch_id WHERE adjustment.source_transaction_id=? AND target.source_movement_id=? ORDER BY effect.id`).bind(sourceId,row.id).all<{batch_id:number;movement_type:string;quantity:number;stockroom_batch_id:string;expiry_date:string|null;quantity_on_hand:number}>()
      const debit=new Map<number,{batchId:number;batch:string;expiry:string|null;onHand:number;quantity:number}>()
      debit.set(row.batch_id,{batchId:row.batch_id,batch:row.stockroom_batch_id,expiry:row.expiry_date,onHand:row.quantity_on_hand,quantity:row.quantity})
      for(const allocation of allocationRows.results){const current=debit.get(allocation.batch_id)??{batchId:allocation.batch_id,batch:allocation.stockroom_batch_id,expiry:allocation.expiry_date,onHand:allocation.quantity_on_hand,quantity:0};current.quantity+=allocation.movement_type==='REVERSAL_OUT'?allocation.quantity:-allocation.quantity;debit.set(allocation.batch_id,current)}
      const outstanding=[...debit.values()].filter(allocation=>allocation.quantity!==0)
      if(outstanding.some(allocation=>allocation.quantity<0)||outstanding.reduce((sum,allocation)=>sum+allocation.quantity,0)!==row.effective_quantity)return fail(c,409,'ADJUSTMENT_HISTORY_MISMATCH',`The issue allocation history for batch ${row.stockroom_batch_id} cannot be safely reconciled.`)
      for(const allocation of outstanding){
        if(allocation.expiry&&allocation.expiry<today)return fail(c,409,'EXPIRED_BATCH',`Batch ${allocation.batch} is expired; the reversal will not restore expired stock.`)
        if(await hasLaterExternalMovement(c.env.DB,sourceId,row.id,allocation.batchId))return fail(c,409,'DEPENDENT_MOVEMENTS',`A later transaction uses batch ${allocation.batch}. Review the linked transactions before reversing.`)
        effects.push({batchId:allocation.batchId,quantity:allocation.quantity,direction:'IN'})
      }
    }
    plans.push({sourceMovementId:row.id,before:row.effective_quantity,after:0,effects})
  }
  const priorCorrection=await c.env.DB.prepare("SELECT 1 FROM stock_transaction_adjustments WHERE source_transaction_id=? AND adjustment_type='CORRECTION' LIMIT 1").bind(sourceId).first()
  const beforeStatus=priorCorrection?'CORRECTED':'RECORDED',reference=`REV-${today.replaceAll('-','')}-${crypto.randomUUID().slice(0,8).toUpperCase()}`
  const summary=`${beforeStatus} → REVERSED ${source.transaction_type} ${source.reference_number??`#${source.id}`}; ${plans.length} movement line(s); net effective quantities were cancelled; reason: ${reason}`
  try{
    await saveAdjustment(c.env.DB,source,c.get('account'),'REVERSAL',reason,key,reference,stamp,plans,summary)
    const saved=await findAdjustmentByKey(c.env.DB,key)
    return c.json({adjustmentId:saved?.id??null,transactionId:saved?.adjustment_transaction_id??null,reference,status:'REVERSED'},201)
  }catch(error){
    const message=error instanceof Error?error.message:'',retry=await findAdjustmentByKey(c.env.DB,key)
    if(retry&&retry.source_transaction_id===sourceId&&retry.adjustment_type==='REVERSAL'&&retry.reason===reason)return c.json({adjustmentId:retry.id,transactionId:retry.adjustment_transaction_id,reference:retry.reference_number??'',status:'REVERSED'},200)
    const conflict=/UNIQUE|stale or invalid|insufficient batch|effects are incomplete|no such row/i.test(message)
    console.error(JSON.stringify({event:'stock_reversal_failed',error:message}))
    return fail(c,conflict?409:500,conflict?'REVERSAL_CONFLICT':'REVERSAL_FAILED',conflict?'Stock or transaction history changed while reversing. Refresh the ledger and review the adjustment history.':'Reversal could not be completed; no partial inventory change was kept.')
  }
})
app.get('/reports/stock-issued',async c=>{
  const month=text(c.req.query('month')),location=c.req.query('location')
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||location===undefined||location.length>160)return fail(c,400,'VALIDATION_ERROR','Provide a valid YYYY-MM month and a location value of at most 160 characters.')
  const rows=await c.env.DB.prepare(`SELECT p.id,p.item_code,p.item_name,p.unit,p.brand,p.store_location,
    SUM(CASE WHEN source.transaction_type='ISSUE' AND m.movement_type='ISSUED' THEN m.quantity
      WHEN source.transaction_type='ISSUE' AND m.movement_type='REVERSAL_OUT' THEN m.quantity
      WHEN source.transaction_type='ISSUE' AND m.movement_type='REVERSAL_IN' THEN -m.quantity ELSE 0 END) quantity_issued,
    SUM(CASE WHEN source.transaction_type='ISSUE' AND adjustment.adjustment_type='CORRECTION' THEN m.quantity ELSE 0 END) correction_quantity,
    SUM(CASE WHEN source.transaction_type='ISSUE' AND adjustment.adjustment_type='REVERSAL' THEN m.quantity ELSE 0 END) reversal_quantity
    FROM stock_movements m JOIN products p ON p.id=m.product_id JOIN stock_transactions t ON t.id=m.transaction_id
    LEFT JOIN stock_transactions source ON source.id=COALESCE(t.corrects_transaction_id,t.id)
    LEFT JOIN stock_transaction_adjustments adjustment ON adjustment.adjustment_transaction_id=t.id
    WHERE substr(m.movement_date,1,7)=? AND COALESCE(p.store_location,'')=? AND p.active=1
    GROUP BY p.id,p.item_code,p.item_name,p.unit,p.brand,p.store_location
    HAVING quantity_issued>0 OR correction_quantity>0 OR reversal_quantity>0 ORDER BY p.item_name`).bind(month,location).all<{id:number;item_code:string;item_name:string;unit:string;brand:string|null;store_location:string|null;quantity_issued:number;correction_quantity:number;reversal_quantity:number}>()
  return c.json({month,location,items:rows.results.map(row=>({id:row.id,itemCode:row.item_code,itemName:row.item_name,unit:row.unit,brand:row.brand??'',location:row.store_location??'',quantityIssued:row.quantity_issued,correctionQuantity:row.correction_quantity,reversalQuantity:row.reversal_quantity}))})
})
app.use('*',async(c,next)=>{
  if(c.req.method==='POST'){
    const origin=c.req.header('Origin')
    if(origin && new URL(origin).origin!==new URL(c.req.url).origin)return fail(c,403,'CROSS_ORIGIN_DENIED','Cross-origin changes are disabled in this local prototype.')
  }
  await next()
})
app.get('/disposals',async c=>{
  const rows=await c.env.DB.prepare('SELECT d.id,d.batch_id,d.product_id,d.stockroom_batch_id,d.quantity_disposed,d.reason,d.notes,d.disposal_date,d.disposed_by,d.disposed_at,p.item_name,p.item_code,p.unit,p.brand FROM disposals d JOIN products p ON p.id=d.product_id ORDER BY d.id DESC LIMIT 500').all<{id:number;batch_id:number;product_id:number;stockroom_batch_id:string;quantity_disposed:number;reason:string;notes:string|null;disposal_date:string;disposed_by:string;disposed_at:string;item_name:string;item_code:string;unit:string;brand:string|null}>()
  return c.json({disposals:rows.results.map(row=>({id:row.id,batchDbId:row.batch_id,batchId:row.stockroom_batch_id,productId:row.product_id,itemName:row.item_name,itemCode:row.item_code,unit:row.unit,brand:row.brand??'',quantity:row.quantity_disposed,reason:row.reason,notes:row.notes??'',date:row.disposal_date,disposedBy:row.disposed_by,disposedAt:row.disposed_at}))})
})
app.post('/disposals',async c=>{
  const actor=c.get('account')
  if(actor.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can dispose inventory.')
  const body=await getBody(c);if(!body)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const batchId=body.batchId,quantity=body.quantity,reason=text(body.reason),notes=text(body.notes),disposalDate=body.disposalDate
  const reasons=['EXPIRED']
  if(!positiveInt(batchId)||!positiveInt(quantity)||!reasons.includes(reason)||notes.length>2000||!dateOnly(disposalDate)||disposalDate>new Date().toISOString().slice(0,10))return fail(c,400,'VALIDATION_ERROR','Provide a valid batch, positive whole-number quantity, disposal reason, notes under 2000 characters, and a valid disposal date not in the future.')
  const key=text(body.idempotencyKey)
  if(!key||key.length>200)return fail(c,400,'VALIDATION_ERROR','A valid idempotency key is required.')
  const batch=await c.env.DB.prepare('SELECT b.id,b.product_id,b.stockroom_batch_id,b.expiry_date,b.quantity_on_hand,p.item_name FROM batches b JOIN products p ON p.id=b.product_id WHERE b.id=? AND p.active=1').bind(batchId).first<{id:number;product_id:number;stockroom_batch_id:string;expiry_date:string|null;quantity_on_hand:number;item_name:string}>()
  if(!batch)return fail(c,404,'BATCH_NOT_FOUND','The selected batch does not exist.')
  if(!batch.expiry_date||batch.expiry_date>=new Date().toISOString().slice(0,10))return fail(c,409,'BATCH_NOT_EXPIRED','Only expired stock can be disposed.')
  if(quantity>batch.quantity_on_hand)return fail(c,409,'INSUFFICIENT_BATCH_STOCK','Disposal quantity exceeds the remaining quantity in this batch.')
  const stamp=new Date().toISOString()
  const runningBalance=Number((await c.env.DB.prepare('SELECT COALESCE(SUM(quantity_on_hand),0) quantity FROM batches WHERE product_id=?').bind(batch.product_id).first<{quantity:number}>())?.quantity??0)-quantity
  try{
    const result=await c.env.DB.batch([
      c.env.DB.prepare("INSERT INTO stock_transactions(transaction_type,reference_number,counterparty,recorded_by,remarks,idempotency_key,created_at) VALUES('DISPOSAL',?,?,?, ?,?,?)").bind(key,batch.stockroom_batch_id,actor.display_name,`Disposal: ${reason}${notes?` — ${notes}`:''}`,key,stamp),
      c.env.DB.prepare("INSERT INTO stock_movements(transaction_id,product_id,batch_id,movement_type,quantity,movement_date,item_balance,created_at) SELECT t.id,?,?, 'DISPOSAL',?,?,?,? FROM stock_transactions t WHERE t.idempotency_key=?").bind(batch.product_id,batch.id,quantity,disposalDate,runningBalance,stamp,key),
      c.env.DB.prepare('UPDATE batches SET quantity_on_hand=quantity_on_hand-? WHERE id=? AND quantity_on_hand>=? AND expiry_date IS NOT NULL AND date(expiry_date)<date(?) AND EXISTS(SELECT 1 FROM stock_movements m JOIN stock_transactions t ON t.id=m.transaction_id WHERE t.idempotency_key=? AND m.batch_id=batches.id AND m.movement_type=\'DISPOSAL\')').bind(quantity,batch.id,quantity,new Date().toISOString().slice(0,10),key),
      c.env.DB.prepare('INSERT INTO disposals(transaction_id,batch_id,product_id,stockroom_batch_id,quantity_disposed,reason,notes,disposal_date,disposed_by_id,disposed_by,disposed_at) SELECT t.id,?,?,?,?,?,?,?,?,?,? FROM stock_transactions t JOIN stock_movements m ON m.transaction_id=t.id WHERE t.idempotency_key=?').bind(batch.id,batch.product_id,batch.stockroom_batch_id,quantity,reason,notes||null,disposalDate,actor.id,actor.display_name,stamp,key),
      c.env.DB.prepare("INSERT INTO audit_events(actor_id,actor_name,event_type,target_type,target_id,summary,created_at) SELECT ?,?,'STOCK_DISPOSED','DISPOSAL',d.id,?,? FROM disposals d JOIN stock_transactions t ON t.id=d.transaction_id WHERE t.idempotency_key=?").bind(actor.id,actor.display_name,`Disposed ${quantity} from batch ${batch.stockroom_batch_id} (${reason}).`,stamp,key)
    ])
    if(result[1]?.meta.changes!==1||result[2]?.meta.changes!==1)throw new Error('Batch stock changed while disposal was being recorded.')
    return c.json({disposalId:result[3]?.meta.last_row_id,batchId:batch.stockroom_batch_id,quantity,remaining:batch.quantity_on_hand-quantity},201)
  }catch(error){const message=error instanceof Error?error.message:'';if(message.includes('UNIQUE'))return fail(c,409,'DUPLICATE_DISPOSAL','This disposal has already been recorded.');console.error(JSON.stringify({event:'disposal_failed',error:message}));return fail(c,message.includes('Batch stock changed')?409:500,message.includes('Batch stock changed')?'BATCH_STOCK_CHANGED':'DISPOSAL_FAILED',message.includes('Batch stock changed')?'Batch stock changed; refresh inventory before retrying.':'Could not record disposal; no partial inventory change was kept.')}
})
app.get('/archived-records',async c=>{
  const actor=c.get('account')
  if(actor.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can view archived records.')
  const [items,members]=await Promise.all([
    c.env.DB.prepare(`SELECT p.id,p.item_code,p.item_name,p.unit,p.brand,p.store_location,COALESCE((SELECT SUM(b.quantity_on_hand) FROM batches b WHERE b.product_id=p.id),0) quantity,
      (SELECT event.created_at FROM audit_events event WHERE event.target_type='ITEM' AND event.target_id=p.id AND event.event_type='ITEM_ARCHIVED' ORDER BY event.id DESC LIMIT 1) archived_at,
      (SELECT event.actor_name FROM audit_events event WHERE event.target_type='ITEM' AND event.target_id=p.id AND event.event_type='ITEM_ARCHIVED' ORDER BY event.id DESC LIMIT 1) archived_by
      FROM products p WHERE p.active=0 ORDER BY p.item_name COLLATE NOCASE,p.id`).all<{id:number;item_code:string;item_name:string;unit:string;brand:string|null;store_location:string|null;quantity:number;archived_at:string|null;archived_by:string|null}>(),
    c.env.DB.prepare(`SELECT member.id,member.display_name,member.email,member.created_at,COALESCE(member.archived_at,
      (SELECT event.created_at FROM audit_events event WHERE event.target_type='MEMBER' AND event.target_id=member.id AND event.event_type='MEMBER_ARCHIVED' ORDER BY event.id DESC LIMIT 1)) archived_at,
      (SELECT event.actor_name FROM audit_events event WHERE event.target_type='MEMBER' AND event.target_id=member.id AND event.event_type='MEMBER_ARCHIVED' ORDER BY event.id DESC LIMIT 1) archived_by
      FROM access_accounts member WHERE member.role='MEMBER' AND member.active=0 ORDER BY member.display_name COLLATE NOCASE,member.id`).all<{id:number;display_name:string;email:string;created_at:string;archived_at:string|null;archived_by:string|null}>()
  ])
  const records=[
    ...items.results.map(item=>({type:'ITEM' as const,id:item.id,name:item.item_name,code:item.item_code,unit:item.unit,brand:item.brand??'',storeLocation:item.store_location??'',quantity:item.quantity,archivedAt:item.archived_at,archivedBy:item.archived_by,createdAt:null})),
    ...members.results.map(member=>({type:'MEMBER' as const,id:member.id,name:member.display_name,email:member.email,unit:null,brand:null,storeLocation:null,quantity:null,archivedAt:member.archived_at,archivedBy:member.archived_by,createdAt:member.created_at}))
  ].sort((left,right)=>(right.archivedAt??'').localeCompare(left.archivedAt??'')||left.name.localeCompare(right.name))
  return c.json({records,count:records.length})
})
app.post('/archived-records/items/:id/restore',async c=>{
  const actor=c.get('account')
  if(actor.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can restore archived records.')
  const id=Number(c.req.param('id'))
  if(!Number.isSafeInteger(id)||id<1)return fail(c,400,'VALIDATION_ERROR','Invalid item ID.')
  const item=await c.env.DB.prepare('SELECT id,item_code,item_name,active FROM products WHERE id=?').bind(id).first<{id:number;item_code:string;item_name:string;active:number}>()
  if(!item)return fail(c,404,'ITEM_NOT_FOUND','The archived item does not exist.')
  if(item.active!==0)return fail(c,409,'ITEM_NOT_ARCHIVED','This item is already active.')
  const dependencyCheck=await c.env.DB.prepare(`SELECT
    (SELECT COUNT(*) FROM batches b LEFT JOIN products p ON p.id=b.product_id WHERE b.product_id=? AND p.id IS NULL)+
    (SELECT COUNT(*) FROM stock_movements m LEFT JOIN batches b ON b.id=m.batch_id WHERE m.product_id=? AND (b.id IS NULL OR b.product_id<>m.product_id)) invalid_count`).bind(id,id).first<{invalid_count:number}>()
  if((dependencyCheck?.invalid_count??0)>0)return fail(c,409,'ARCHIVE_DEPENDENCY_CONFLICT','The item has inconsistent stock history and cannot be restored safely.')
  try{
    const results=await c.env.DB.batch([
      c.env.DB.prepare('UPDATE products SET active=1 WHERE id=? AND active=0').bind(id),
      c.env.DB.prepare("INSERT INTO audit_events(actor_id,actor_name,event_type,target_type,target_id,summary) SELECT ?,?,'ITEM_RESTORED','ITEM',id,? FROM products WHERE id=? AND active=1 AND changes()=1").bind(actor.id,actor.display_name,`Restored item ${item.item_name} (${item.item_code}).`,id)
    ])
    if(results[0]?.meta.changes!==1||results[1]?.meta.changes!==1)return fail(c,409,'ITEM_RESTORE_CONFLICT','The item changed while it was being restored. Refresh and try again.')
  }catch(error){console.error(JSON.stringify({event:'item_restore_failed',error:error instanceof Error?error.message:'unknown'}));return fail(c,500,'RESTORE_FAILED','Could not restore the item; no partial change was kept.')}
  return c.json({restored:true,id,type:'ITEM'})
})
app.post('/archived-records/members/:id/restore',async c=>{
  const actor=c.get('account')
  if(actor.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can restore archived records.')
  const id=Number(c.req.param('id'))
  if(!Number.isSafeInteger(id)||id<1)return fail(c,400,'VALIDATION_ERROR','Invalid Member ID.')
  const member=await c.env.DB.prepare("SELECT id,display_name,email,active,archived_at FROM access_accounts WHERE id=? AND role='MEMBER'").bind(id).first<{id:number;display_name:string;email:string;active:number;archived_at:string|null}>()
  if(!member)return fail(c,404,'MEMBER_NOT_FOUND','The archived Member account does not exist.')
  if(member.active!==0||!member.archived_at)return fail(c,409,'MEMBER_NOT_ARCHIVED','This Member account is not archived.')
  const dependencyCheck=await c.env.DB.prepare(`SELECT COUNT(*) invalid_count FROM access_sessions session
    LEFT JOIN access_accounts account ON account.id=session.account_id WHERE session.account_id=? AND account.id IS NULL`).bind(id).first<{invalid_count:number}>()
  if((dependencyCheck?.invalid_count??0)>0)return fail(c,409,'ARCHIVE_DEPENDENCY_CONFLICT','The Member account has inconsistent session history and cannot be restored safely.')
  try{
    const results=await c.env.DB.batch([
      c.env.DB.prepare("UPDATE access_accounts SET active=1,archived_at=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND role='MEMBER' AND active=0 AND archived_at IS NOT NULL").bind(id),
      c.env.DB.prepare("INSERT INTO audit_events(actor_id,actor_name,event_type,target_type,target_id,summary) SELECT ?,?,'MEMBER_RESTORED','MEMBER',id,? FROM access_accounts WHERE id=? AND role='MEMBER' AND active=1 AND archived_at IS NULL AND changes()=1").bind(actor.id,actor.display_name,`Restored Member account ${member.display_name}.`,id)
    ])
    if(results[0]?.meta.changes!==1||results[1]?.meta.changes!==1)return fail(c,409,'MEMBER_RESTORE_CONFLICT','The Member account changed while it was being restored. Refresh and try again.')
  }catch(error){
    if(error instanceof Error&&error.message.includes('UNIQUE'))return fail(c,409,'MEMBER_RESTORE_CONFLICT','Another account already uses this email; the archived account was not changed.')
    console.error(JSON.stringify({event:'member_restore_failed',error:error instanceof Error?error.message:'unknown'}));return fail(c,500,'RESTORE_FAILED','Could not restore the Member account; no partial change was kept.')
  }
  return c.json({restored:true,id,type:'MEMBER'})
})
app.get('/inventory',async c=>{
  const actor=c.get('account')
  try{
    const [products,batches,movements,suppliers]=await Promise.all([
      c.env.DB.prepare('SELECT p.id,p.item_code,p.item_name,p.unit,p.brand,p.minimum_stock,p.store_location,p.opening_balance,COALESCE(SUM(b.quantity_on_hand),0) quantity FROM products p LEFT JOIN batches b ON b.product_id=p.id WHERE p.active=1 GROUP BY p.id ORDER BY p.item_name').all<ProductRow>(),
      c.env.DB.prepare('SELECT id,product_id,stockroom_batch_id,supplier_batch_number,expiry_date,quantity_on_hand FROM batches ORDER BY product_id,expiry_date,id').all<BatchRow>(),
      c.env.DB.prepare(`SELECT m.id,m.movement_date,m.product_id,b.stockroom_batch_id,m.movement_type,m.quantity,t.counterparty,t.reference_number,t.recorded_by,t.remarks,m.item_balance,
        t.id transaction_id,t.transaction_type,t.corrects_transaction_id,
        CASE WHEN t.transaction_type='REVERSAL' THEN 'ADJUSTMENT'
          WHEN EXISTS(SELECT 1 FROM stock_transaction_adjustments adjustment WHERE adjustment.source_transaction_id=t.id AND adjustment.adjustment_type='REVERSAL') THEN 'REVERSED'
          WHEN EXISTS(SELECT 1 FROM stock_transaction_adjustments adjustment WHERE adjustment.source_transaction_id=t.id AND adjustment.adjustment_type='CORRECTION') THEN 'CORRECTED' ELSE 'RECORDED' END transaction_status,
        COALESCE((SELECT target.effective_quantity_after FROM stock_transaction_adjustment_targets target WHERE target.source_movement_id=m.id ORDER BY target.id DESC LIMIT 1),m.quantity) effective_quantity,
        CASE WHEN m.id=(SELECT MIN(primary_movement.id) FROM stock_movements primary_movement WHERE primary_movement.transaction_id=t.id) THEN 1 ELSE 0 END is_primary_transaction_movement
        FROM stock_movements m JOIN batches b ON b.id=m.batch_id JOIN stock_transactions t ON t.id=m.transaction_id ORDER BY m.id DESC LIMIT 500`).all<MovementRow>(),
      c.env.DB.prepare('SELECT id,name,contact_person,contact_number,active FROM suppliers ORDER BY name').all<{id:number;name:string;contact_person:string|null;contact_number:string|null;active:number}>()])
  return c.json({products:products.results.map(p=>({id:p.id,code:p.item_code,name:p.item_name,unit:p.unit,brand:p.brand??'—',minimum:p.minimum_stock,storeLocation:p.store_location??'',openingBalance:p.opening_balance,quantity:p.quantity})),batches:batches.results.map(b=>({id:b.id,productId:b.product_id,batchId:b.stockroom_batch_id,supplierBatch:b.supplier_batch_number??'—',expiry:b.expiry_date??'',quantity:b.quantity_on_hand})),movements:movements.results.map(m=>({id:m.id,date:m.movement_date,productId:m.product_id,batchId:m.stockroom_batch_id,type:m.movement_type==='OPENING'?'OPENING':m.movement_type==='RECEIVED'?'RECEIVED':m.movement_type==='DISPOSAL'?'DISPOSAL':m.movement_type==='REVERSAL_IN'?'REVERSAL_IN':m.movement_type==='REVERSAL_OUT'?'REVERSAL_OUT':'ISSUED',quantity:m.quantity,party:m.counterparty,reference:m.reference_number??'',recordedBy:m.recorded_by,remarks:actor.role==='ADMIN'||m.transaction_type!=='REVERSAL'?m.remarks??'':'',balance:m.item_balance,transactionId:m.transaction_id,transactionType:m.transaction_type,linkedSourceTransactionId:m.corrects_transaction_id,status:m.transaction_status,effectiveQuantity:m.effective_quantity,isPrimaryTransactionMovement:m.is_primary_transaction_movement===1})),suppliers:suppliers.results.map(s=>({id:s.id,name:s.name,contactPerson:s.contact_person??'—',contactNumber:s.contact_number??'—',active:s.active===1}))})
  }catch(e){console.error(JSON.stringify({event:'inventory_read_failed',error:e instanceof Error?e.message:'unknown'}));return fail(c,500,'INVENTORY_READ_FAILED','Could not load local inventory. Confirm the local database is initialized.')}
})
app.delete('/items/:id',async c=>{
  const actor=c.get('account')
  if(actor.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can permanently delete items.')
  const id=Number(c.req.param('id'))
  if(!Number.isSafeInteger(id)||id<1)return fail(c,400,'VALIDATION_ERROR','Invalid item ID.')
  const item=await c.env.DB.prepare('SELECT id,item_name,item_code,active FROM products WHERE id=?').bind(id).first<{id:number;item_name:string;item_code:string;active:number}>()
  if(!item)return fail(c,404,'ITEM_NOT_FOUND','The item does not exist.')
  if(item.active!==1)return fail(c,409,'ITEM_NOT_ACTIVE','Only active items can be permanently deleted from the catalogue.')
  try{
    const results=await c.env.DB.batch([
      c.env.DB.prepare(`DELETE FROM products WHERE id=? AND active=1
        AND NOT EXISTS(SELECT 1 FROM batches batch WHERE batch.product_id=products.id)
        AND NOT EXISTS(SELECT 1 FROM stock_movements movement WHERE movement.product_id=products.id)
        AND NOT EXISTS(SELECT 1 FROM disposals disposal WHERE disposal.product_id=products.id)
        AND NOT EXISTS(SELECT 1 FROM member_pinned_items pin WHERE pin.product_id=products.id)
        AND NOT EXISTS(SELECT 1 FROM audit_events event WHERE event.target_type='ITEM' AND event.target_id=products.id)
        AND NOT EXISTS(SELECT 1 FROM inventory_request_revisions revision WHERE
          json_extract(revision.payload_json,'$.productId')=products.id OR
          json_extract(revision.payload_json,'$.code')=products.item_code OR
          EXISTS(SELECT 1 FROM json_each(revision.payload_json,'$.items') line WHERE
            json_extract(line.value,'$.productId')=products.id OR json_extract(line.value,'$.code')=products.item_code))`).bind(id),
      c.env.DB.prepare(`INSERT INTO audit_events(actor_id,actor_name,event_type,target_type,target_id,summary)
        SELECT ?,?,'ITEM_PERMANENTLY_DELETED','ITEM',?,? WHERE changes()=1`).bind(actor.id,actor.display_name,id,`Permanently deleted unused item ${item.item_name} (${item.item_code}).`)
    ])
    if(results[0]?.meta.changes!==1)return fail(c,409,'ITEM_HAS_DEPENDENCIES','This item has stock, pins, requests, or audit history and cannot be permanently deleted. Archive it to retain its records.')
    if(results[1]?.meta.changes!==1)return fail(c,500,'ITEM_DELETE_AUDIT_FAILED','The item deletion could not be recorded; no partial change was kept.')
  }catch(error){
    if(error instanceof Error&&/FOREIGN KEY constraint failed/i.test(error.message))return fail(c,409,'ITEM_HAS_DEPENDENCIES','This item has stock or historical records and cannot be permanently deleted. Archive it to retain its records.')
    console.error(JSON.stringify({event:'item_permanent_delete_failed',error:error instanceof Error?error.message:'unknown'}))
    return fail(c,500,'ITEM_DELETE_FAILED','Could not permanently delete the item; no partial change was kept.')
  }
  return c.json({deleted:true,id})
})
app.patch('/items/:id/archive',async c=>{
  const actor=c.get('account')
  if(actor.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can archive items.')
  const id=Number(c.req.param('id'))
  if(!Number.isSafeInteger(id)||id<1)return fail(c,400,'VALIDATION_ERROR','Invalid item ID.')
  const item=await c.env.DB.prepare('SELECT id,item_name,active FROM products WHERE id=?').bind(id).first<{id:number;item_name:string;active:number}>()
  if(!item)return fail(c,404,'ITEM_NOT_FOUND','The item does not exist.')
  if(item.active!==1)return fail(c,409,'ITEM_ALREADY_ARCHIVED','This item is already archived.')
  try{
    const results=await c.env.DB.batch([
      c.env.DB.prepare('UPDATE products SET active=0 WHERE id=? AND active=1').bind(id),
      c.env.DB.prepare("INSERT INTO audit_events(actor_id,actor_name,event_type,target_type,target_id,summary) SELECT ?,?,'ITEM_ARCHIVED','ITEM',id,? FROM products WHERE id=? AND active=0 AND changes()=1").bind(actor.id,actor.display_name,`Archived item ${item.item_name}.`,id)
    ])
    if(results[0]?.meta.changes!==1||results[1]?.meta.changes!==1)return fail(c,409,'ITEM_ARCHIVE_CONFLICT','The item changed while it was being archived. Refresh and try again.')
  }catch(error){console.error(JSON.stringify({event:'item_archive_failed',error:error instanceof Error?error.message:'unknown'}));return fail(c,500,'ARCHIVE_FAILED','Could not archive the item; no partial change was kept.')}
  return c.json({id,active:false})
})
app.patch('/items/:id',async c=>{
  const account=c.get('account')
  if(account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can edit items.')
  const id=Number(c.req.param('id'))
  if(!Number.isSafeInteger(id)||id<1)return fail(c,400,'VALIDATION_ERROR','Invalid item ID.')
  const body=await getBody(c)
  if(!body)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const name=text(body.name),unit=text(body.unit),brand=text(body.brand),storeLocation=text(body.storeLocation),minimum=body.minimum
  if(!name||name.length>160||!unit||unit.length>80||brand.length>160||storeLocation.length>160||typeof minimum!=='number'||!Number.isSafeInteger(minimum)||minimum<0)return fail(c,400,'VALIDATION_ERROR','Enter a name (160 characters max), unit (80 characters max), brand/location (160 characters max), and nonnegative whole-number minimum stock.')
  const result=await c.env.DB.prepare('UPDATE products SET item_name=?,unit=?,brand=?,minimum_stock=?,store_location=? WHERE id=? AND active=1').bind(name,unit,brand||null,minimum,storeLocation||null,id).run()
  if(!result.meta.changes)return fail(c,404,'ITEM_NOT_FOUND','The active item does not exist.')
  return c.json({id,name,unit,brand,minimum,storeLocation})
})
app.get('/items/code-check',async c=>{
  const code=text(c.req.query('code'))
  if(!code||code.length>80)return fail(c,400,'VALIDATION_ERROR','Provide an item ID no longer than 80 characters.')
  const existing=await c.env.DB.prepare('SELECT 1 AS found FROM products WHERE item_code=? COLLATE NOCASE LIMIT 1').bind(code).first<{found:number}>()
  return c.json({exists:Boolean(existing)})
})
const requestPayload = (row:{id:number;requester_id:number;requester_name:string;request_type:string;status:string;current_revision:number;payload_json:string;item_name:string|null;item_code:string|null;item_unit:string|null;submitted_at:string;created_at:string;decided_at:string|null;reviewer_name:string|null;decision:string|null;note:string|null;decision_at:string|null}) => ({id:row.id,requesterId:row.requester_id,requesterName:row.requester_name,type:row.request_type,status:row.status,revision:row.current_revision,payload:JSON.parse(row.payload_json),itemName:row.item_name,itemCode:row.item_code,itemUnit:row.item_unit,submittedAt:row.submitted_at,createdAt:row.created_at,decidedAt:row.decided_at,reviewerName:row.reviewer_name,decision:row.decision,note:row.note,decisionAt:row.decision_at})
const requestSelect=`SELECT r.id,r.requester_id,a.display_name requester_name,r.request_type,r.status,r.current_revision,v.payload_json,COALESCE(p.item_name,json_extract(v.payload_json,'$.name')) item_name,COALESCE(p.item_code,json_extract(v.payload_json,'$.code')) item_code,COALESCE(p.unit,json_extract(v.payload_json,'$.unit')) item_unit,v.submitted_at,r.created_at,r.decided_at,d.decision,d.note,d.decided_at decision_at,reviewer.display_name reviewer_name FROM inventory_requests r JOIN access_accounts a ON a.id=r.requester_id JOIN inventory_request_revisions v ON v.request_id=r.id AND v.revision_number=r.current_revision LEFT JOIN products p ON p.id=CAST(json_extract(v.payload_json,'$.productId') AS INTEGER) LEFT JOIN inventory_request_decisions d ON d.request_id=r.id AND d.revision_number=r.current_revision LEFT JOIN access_accounts reviewer ON reviewer.id=d.admin_id`
app.get('/requests',async c=>{
  const account=c.get('account'),admin=account.role==='ADMIN'
  const rows=await c.env.DB.prepare(`${requestSelect} ${admin?'':'WHERE r.requester_id=?'} ORDER BY r.id DESC LIMIT 200`).bind(...(admin?[]:[account.id])).all<{id:number;requester_id:number;requester_name:string;request_type:string;status:string;current_revision:number;payload_json:string;item_name:string|null;item_code:string|null;item_unit:string|null;submitted_at:string;created_at:string;decided_at:string|null;reviewer_name:string|null;decision:string|null;note:string|null;decision_at:string|null}>()
  return c.json({requests:rows.results.map(requestPayload)})
})
app.post('/requests',async c=>{
  const account=c.get('account');if(account.role!=='MEMBER')return fail(c,403,'MEMBER_REQUIRED','Only Members submit approval requests.')
  const b=await getBody(c);if(!b)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const type=b.type,key=text(b.idempotencyKey)||crypto.randomUUID();let payload:Record<string,unknown>
  if(type==='RECEIPT'||type==='ISSUE')return fail(c,400,'DIRECT_STOCK_POSTING_REQUIRED','Receipts and issues must use the direct stock-posting endpoints.')
  if(type==='ITEM'){
    const code=text(b.code),name=text(b.name),unit=text(b.unit),brand=text(b.brand),minimum=b.minimum,storeLocation=text(b.storeLocation),openingBalance=b.openingBalance
    if(!code||code.length>80||!name||name.length>160||!unit||unit.length>80||brand.length>160||storeLocation.length>160||typeof minimum!=='number'||!Number.isSafeInteger(minimum)||minimum<0||typeof openingBalance!=='number'||!Number.isSafeInteger(openingBalance)||openingBalance<0)return fail(c,400,'VALIDATION_ERROR','Enter valid item details, a nonnegative whole-number minimum and opening balance, and a store/location under 160 characters.')
    payload={code,name,unit,brand,minimum,storeLocation,openingBalance}
  }else if(type==='SUPPLIER'){
    const name=text(b.name),contactPerson=text(b.contactPerson),contactNumber=text(b.contactNumber)
    if(!name||name.length>160||contactPerson.length>160||contactNumber.length>40)return fail(c,400,'VALIDATION_ERROR','Enter a supplier name (160 characters max), contact person (160 characters max), and contact number (40 characters max).')
    payload={name,contactPerson,contactNumber}
  }else return fail(c,400,'VALIDATION_ERROR','Only item and supplier approval requests are supported.')
  try{
    const result=await c.env.DB.batch([c.env.DB.prepare('INSERT INTO inventory_requests(requester_id,request_type,idempotency_key) VALUES(?,?,?)').bind(account.id,type,key),c.env.DB.prepare('INSERT INTO inventory_request_revisions(request_id,revision_number,payload_json) SELECT id,1,? FROM inventory_requests WHERE idempotency_key=?').bind(JSON.stringify(payload),key)])
    const id=Number(result[0].meta.last_row_id),row=await c.env.DB.prepare(`${requestSelect} WHERE r.id=?`).bind(id).first<{id:number;requester_id:number;requester_name:string;request_type:string;status:string;current_revision:number;payload_json:string;item_name:string|null;item_code:string|null;item_unit:string|null;submitted_at:string;created_at:string;decided_at:string|null;reviewer_name:string|null;decision:string|null;note:string|null;decision_at:string|null}>()
    return c.json({request:row?requestPayload(row):null},201)
  }catch(e){const m=e instanceof Error?e.message:'';return fail(c,m.includes('UNIQUE')?409:500,m.includes('UNIQUE')?'DUPLICATE_REQUEST':'REQUEST_CREATE_FAILED',m.includes('UNIQUE')?'This request was already submitted.':'Could not save this request.')}
})
app.post('/requests/:id/revisions',async c=>{
  const account=c.get('account')
  if(account.role!=='MEMBER')return fail(c,403,'MEMBER_REQUIRED','Only the submitting Member can revise a request.')
  const id=Number(c.req.param('id'))
  if(!Number.isSafeInteger(id)||id<1)return fail(c,400,'VALIDATION_ERROR','Invalid request ID.')
  const body=await getBody(c)
  if(!body)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const expectedRevision=body.expectedRevision
  const key=text(body.idempotencyKey)
  const payload=body.payload
  if(!Number.isSafeInteger(expectedRevision)||Number(expectedRevision)<1||!key||key.length>160||!payload||typeof payload!=='object'||Array.isArray(payload))return fail(c,400,'VALIDATION_ERROR','Provide a valid revision number, idempotency key, and request payload.')
  const current=await c.env.DB.prepare("SELECT request_type,current_revision,status FROM inventory_requests WHERE id=? AND requester_id=?").bind(id,account.id).first<{request_type:string;current_revision:number;status:string}>()
  if(!current)return fail(c,404,'NOT_FOUND','Request not found.')
  if(current.request_type==='RECEIPT'||current.request_type==='ISSUE')return fail(c,409,'DIRECT_STOCK_POSTING_REQUIRED','Receipts and issues cannot be revised; use the direct stock-posting endpoints.')
  if(current.status!=='DECLINED'||current.current_revision!==expectedRevision)return fail(c,409,'INVALID_REQUEST_STATE','Only the latest declined revision can be resubmitted.')
  const p=payload as Record<string,unknown>
  if(current.request_type==='ITEM'){
    const code=text(p.code),name=text(p.name),unit=text(p.unit),brand=text(p.brand),location=text(p.storeLocation),minimum=p.minimum,opening=p.openingBalance
    if(!code||code.length>80||!name||name.length>160||!unit||unit.length>80||brand.length>160||location.length>160||typeof minimum!=='number'||!Number.isSafeInteger(minimum)||minimum<0||typeof opening!=='number'||!Number.isSafeInteger(opening)||opening<0)return fail(c,400,'VALIDATION_ERROR','Enter valid item details and nonnegative whole-number minimum and opening balance.')
    if(await c.env.DB.prepare('SELECT id FROM products WHERE item_code=? COLLATE NOCASE').bind(code).first())return fail(c,409,'ITEM_CODE_EXISTS','An item already uses this code.')
    p.code=code;p.name=name;p.unit=unit;p.brand=brand;p.storeLocation=location;p.minimum=minimum;p.openingBalance=opening
  }else if(current.request_type==='SUPPLIER'){
    const name=text(p.name),contactPerson=text(p.contactPerson),contactNumber=text(p.contactNumber)
    if(!name||name.length>160||contactPerson.length>160||contactNumber.length>40)return fail(c,400,'VALIDATION_ERROR','Enter a valid supplier name and contact details.')
    if(await c.env.DB.prepare('SELECT id FROM suppliers WHERE name=? COLLATE NOCASE').bind(name).first())return fail(c,409,'SUPPLIER_EXISTS','A supplier already uses this name.')
    p.name=name;p.contactPerson=contactPerson;p.contactNumber=contactNumber
  }else return fail(c,409,'INVALID_REQUEST_STATE','This request type cannot be revised.')
  const nextRevision=Number(expectedRevision)+1
  try{
    const results=await c.env.DB.batch([
      c.env.DB.prepare("INSERT INTO inventory_request_revisions(request_id,revision_number,payload_json,idempotency_key) SELECT id,?,?,? FROM inventory_requests WHERE id=? AND requester_id=? AND status='DECLINED' AND current_revision=?").bind(nextRevision,JSON.stringify(payload),key,id,account.id,expectedRevision),
      c.env.DB.prepare("UPDATE inventory_requests SET status='PENDING',current_revision=?,decided_at=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND requester_id=? AND status='DECLINED' AND current_revision=? AND EXISTS(SELECT 1 FROM inventory_request_revisions WHERE request_id=? AND revision_number=? AND idempotency_key=?)").bind(nextRevision,id,account.id,expectedRevision,id,nextRevision,key),
      c.env.DB.prepare("INSERT INTO audit_events(actor_id,actor_name,event_type,target_type,target_id,summary) SELECT ?,?,'REQUEST_RESUBMITTED','REQUEST',r.id,? FROM inventory_requests r WHERE r.id=? AND r.requester_id=? AND r.status='PENDING' AND r.current_revision=? AND EXISTS(SELECT 1 FROM inventory_request_revisions rr WHERE rr.request_id=r.id AND rr.revision_number=? AND rr.idempotency_key=?)").bind(account.id,account.display_name,`Resubmitted request #${id} as revision ${nextRevision}.`,id,account.id,nextRevision,nextRevision,key)
    ])
    if(results[0]?.meta.changes!==1||results[1]?.meta.changes!==1||results[2]?.meta.changes!==1)return fail(c,409,'INVALID_REQUEST_STATE','This request was already resubmitted; refresh your request history.')
    return c.json({id,status:'PENDING',revision:nextRevision},201)
  }catch(error){
    const message=error instanceof Error?error.message:''
    if(message.includes('UNIQUE'))return fail(c,409,'DUPLICATE_REQUEST','This revision was already submitted or the request changed.')
    console.error(JSON.stringify({event:'request_revision_failed'}))
    return fail(c,500,'REVISION_FAILED','Could not resubmit this request.')
  }
})
app.post('/requests/:id/decision',async c=>{
  const account=c.get('account');if(account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can review requests.')
  const id=Number(c.req.param('id'));if(!Number.isSafeInteger(id)||id<1)return fail(c,400,'VALIDATION_ERROR','Invalid request ID.')
  const b=await getBody(c);if(!b)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const decision=b.decision,note=text(b.note);if(!['APPROVE','DECLINE'].includes(String(decision))||note.length>2000)return fail(c,400,'VALIDATION_ERROR','Choose approve or decline and keep the note under 2000 characters.')
  const row=await c.env.DB.prepare(`${requestSelect} WHERE r.id=?`).bind(id).first<{id:number;requester_id:number;requester_name:string;request_type:string;status:string;current_revision:number;payload_json:string;item_name:string|null;item_code:string|null;item_unit:string|null;submitted_at:string;created_at:string;decided_at:string|null;reviewer_name:string|null;decision:string|null;note:string|null;decision_at:string|null}>()
  if(!row)return fail(c,409,'REQUEST_NOT_PENDING','This request was already reviewed or does not exist.')
  if(row.request_type==='RECEIPT'||row.request_type==='ISSUE')return fail(c,409,'DIRECT_STOCK_POSTING_REQUIRED','Receipts and issues cannot be approved or declined; use the direct stock-posting endpoints.')
  if(row.status!=='PENDING')return fail(c,409,'REQUEST_NOT_PENDING','This request was already reviewed or does not exist.')
  if(row.requester_id===account.id)return fail(c,403,'SELF_REVIEW_DENIED','You cannot review your own request.')
  let p=JSON.parse(row.payload_json) as Record<string,unknown>;const key=`approval:${id}:${row.current_revision}`,stamp=new Date().toISOString()
  if(row.request_type==='ITEM'&&decision==='APPROVE'){
    const code=text(p.code),name=text(p.name),unit=text(p.unit),brand=text(p.brand),location=text(p.storeLocation),minimum=p.minimum,opening=p.openingBalance??0
    if(!code||code.length>80||!name||name.length>160||!unit||unit.length>80||brand.length>160||location.length>160||typeof minimum!=='number'||!Number.isSafeInteger(minimum)||minimum<0||typeof opening!=='number'||!Number.isSafeInteger(opening)||opening<0)return fail(c,409,'INVALID_ITEM_REQUEST','This item request has invalid details and cannot be approved.')
    p={...p,code,name,unit,brand,storeLocation:location,minimum,openingBalance:opening}
    const duplicate=await c.env.DB.prepare('SELECT id FROM products WHERE item_code=? COLLATE NOCASE').bind(p.code).first()
    if(duplicate)return fail(c,409,'ITEM_CODE_EXISTS','An item with this code already exists; decline this request and ask the Member to resubmit with a different code.')
  }
  const stmts:D1PreparedStatement[]=[]
  if(decision==='APPROVE'&&row.request_type==='ITEM'){
    const opening=Number(p.openingBalance??0),batch=`OB-${stamp.slice(0,10).replaceAll('-','')}-${crypto.randomUUID().slice(0,8).toUpperCase()}`
    stmts.push(c.env.DB.prepare('INSERT INTO products(item_code,item_name,unit,brand,minimum_stock,store_location,opening_balance) VALUES(?,?,?,?,?,?,?)').bind(p.code,p.name,p.unit,p.brand||null,p.minimum,p.storeLocation||null,opening))
    if(opening>0){
      stmts.push(c.env.DB.prepare("INSERT INTO batches(stockroom_batch_id,product_id,supplier_id,supplier_batch_number,expiry_date,quantity_on_hand) SELECT ?,id,NULL,'OPENING BALANCE',NULL,? FROM products WHERE item_code=? COLLATE NOCASE").bind(batch,opening,p.code))
      stmts.push(c.env.DB.prepare("INSERT INTO stock_transactions(transaction_type,reference_number,counterparty,recorded_by,remarks,idempotency_key) VALUES('RECEIPT',?,?,?, ?,?)").bind(`OPENING:${p.code}`,p.storeLocation||'Opening balance',account.display_name,`Opening balance for ${p.code}`,key))
      stmts.push(c.env.DB.prepare("INSERT INTO stock_movements(transaction_id,product_id,batch_id,movement_type,quantity,movement_date,item_balance) SELECT t.id,b.product_id,b.id,'RECEIVED',?,?,? FROM batches b JOIN products p ON p.id=b.product_id JOIN stock_transactions t ON t.idempotency_key=? WHERE b.stockroom_batch_id=?").bind(opening,stamp.slice(0,10),opening,key,batch))
    }
  }
  const approved=decision==='APPROVE',status=approved?'APPROVED':'DECLINED'
  if(decision==='APPROVE'&&row.request_type==='SUPPLIER')stmts.push(c.env.DB.prepare('INSERT INTO suppliers(name,contact_person,contact_number) VALUES(?,?,?)').bind(p.name,p.contactPerson||null,p.contactNumber||null))
  stmts.push(c.env.DB.prepare("INSERT INTO inventory_request_decisions(request_id,revision_number,admin_id,decision,note,decided_at) SELECT id,current_revision,?,?,?,? FROM inventory_requests WHERE id=? AND status='PENDING'").bind(account.id,decision,note||null,stamp,id),c.env.DB.prepare("UPDATE inventory_requests SET status=?,decided_at=?,updated_at=? WHERE id=? AND status='PENDING'").bind(status,stamp,stamp,id),c.env.DB.prepare('INSERT INTO audit_events(actor_id,actor_name,event_type,target_type,target_id,summary,created_at) VALUES(?,?,?,?,?,?,?)').bind(account.id,account.display_name,`REQUEST_${status}`,'REQUEST',id,`${status.toLowerCase()} ${row.request_type.toLowerCase()} request #${id}.`,stamp))
  try{const results=await c.env.DB.batch(stmts);const decisionResult=results.at(-3);if(!decisionResult||decisionResult.meta.changes!==1)return fail(c,409,'REQUEST_NOT_PENDING','This request was already reviewed.');return c.json({id,status,reviewer:account.display_name,decidedAt:stamp})}catch(e){const m=e instanceof Error?e.message:'';return fail(c,m.includes('UNIQUE')?409:500,m.includes('UNIQUE')?'REQUEST_CONFLICT':'REQUEST_DECISION_FAILED',m.includes('UNIQUE')?'This request or its item code conflicts with existing data.':'Could not complete the decision; no partial inventory change was kept.')}
})
app.post('/items',async c=>{
  const b=await getBody(c);if(!b)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const code=text(b.code),name=text(b.name),unit=text(b.unit),brand=text(b.brand),minimum=b.minimum,storeLocation=text(b.storeLocation),openingBalance=b.openingBalance
  if(!code||code.length>80||!name||name.length>160||!unit||unit.length>80||brand.length>160||storeLocation.length>160||typeof minimum!=='number'||!Number.isSafeInteger(minimum)||minimum<0||typeof openingBalance!=='number'||!Number.isSafeInteger(openingBalance)||openingBalance<0)return fail(c,400,'VALIDATION_ERROR','Enter valid item details, a nonnegative whole-number minimum and opening balance, and a store/location under 160 characters.')
  const key=text(b.idempotencyKey)||crypto.randomUUID(),openingBatch=`OB-${new Date().toISOString().slice(0,10).replaceAll('-','')}-${crypto.randomUUID().slice(0,8).toUpperCase()}`,stamp=new Date().toISOString()
  try{
    const statements:D1PreparedStatement[]=[c.env.DB.prepare('INSERT INTO products(item_code,item_name,unit,brand,minimum_stock,store_location,opening_balance) VALUES(?,?,?,?,?,?,?)').bind(code,name,unit,brand||null,minimum,storeLocation||null,openingBalance)]
    if(openingBalance>0)statements.push(c.env.DB.prepare('INSERT INTO batches(stockroom_batch_id,product_id,supplier_id,supplier_batch_number,expiry_date,quantity_on_hand) SELECT ?,id,NULL,\'OPENING BALANCE\',NULL,? FROM products WHERE item_code=? COLLATE NOCASE').bind(openingBatch,openingBalance,code),c.env.DB.prepare("INSERT INTO stock_transactions(transaction_type,reference_number,counterparty,recorded_by,remarks,idempotency_key,created_at) VALUES('RECEIPT',?,?,?, ?,?,?)").bind(`OPENING:${code}`,storeLocation||'Opening balance',c.get('account').display_name,`Opening balance for ${code}`,key,stamp),c.env.DB.prepare("INSERT INTO stock_movements(transaction_id,product_id,batch_id,movement_type,quantity,movement_date,item_balance,created_at) SELECT t.id,b.product_id,b.id,'RECEIVED',?,?,?,? FROM batches b JOIN products p ON p.id=b.product_id JOIN stock_transactions t ON t.idempotency_key=? WHERE b.stockroom_batch_id=?").bind(openingBalance,stamp.slice(0,10),openingBalance,stamp,key,openingBatch))
    await c.env.DB.batch(statements)
    return c.json({code,name,unit,brand:brand||'—',minimum,storeLocation,openingBalance,quantity:openingBalance},201)
  }catch(e){const m=e instanceof Error?e.message:'';if(m.includes('UNIQUE'))return fail(c,409,'ITEM_CODE_EXISTS','Item ID already exists and has already been recorded.');console.error(JSON.stringify({event:'item_create_failed',error:m}));return fail(c,500,'ITEM_CREATE_FAILED','Could not save this item.')}
})
app.post('/suppliers',async c=>{
  const b=await getBody(c);if(!b)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const name=text(b.name),contactPerson=text(b.contactPerson),contactNumber=text(b.contactNumber),account=c.get('account')
  if(!name||name.length>160||contactPerson.length>160||contactNumber.length>40)return fail(c,400,'VALIDATION_ERROR','Enter a supplier name (160 characters max), contact person (160 characters max), and contact number (40 characters max).')
  if(account.role==='MEMBER'){
    const key=text(b.idempotencyKey)||crypto.randomUUID(),payload={name,contactPerson,contactNumber}
    try{
      const result=await c.env.DB.batch([c.env.DB.prepare("INSERT INTO inventory_requests(requester_id,request_type,idempotency_key) VALUES(?,'SUPPLIER',?)").bind(account.id,key),c.env.DB.prepare('INSERT INTO inventory_request_revisions(request_id,revision_number,payload_json) SELECT id,1,? FROM inventory_requests WHERE idempotency_key=?').bind(JSON.stringify(payload),key)])
      return c.json({requestId:Number(result[0].meta.last_row_id),status:'PENDING'},202)
    }catch(error){const message=error instanceof Error?error.message:'';return fail(c,message.includes('UNIQUE')?409:500,message.includes('UNIQUE')?'DUPLICATE_REQUEST':'SUPPLIER_REQUEST_FAILED',message.includes('UNIQUE')?'This supplier request was already submitted.':'Could not submit supplier for review.')}
  }
  if(account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can add an approved supplier directly.')
  try{const r=await c.env.DB.prepare('INSERT INTO suppliers(name,contact_person,contact_number) VALUES(?,?,?)').bind(name,contactPerson||null,contactNumber||null).run();return c.json({id:r.meta.last_row_id,name,contactPerson,contactNumber,active:true},201)}
  catch(e){const m=e instanceof Error?e.message:'';if(m.includes('UNIQUE'))return fail(c,409,'SUPPLIER_EXISTS','A supplier with that name already exists.');console.error(JSON.stringify({event:'supplier_create_failed',error:m}));return fail(c,500,'SUPPLIER_CREATE_FAILED','Could not save this supplier.')}
})
app.post('/receipts',async c=>{
  const account=c.get('account')
  const b=await getBody(c);if(!b)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  if(Array.isArray(b.items)){
    const items=b.items,party=text(b.party),supplierId=b.supplierId,date=dateOnly(b.date)?b.date:new Date().toISOString().slice(0,10)
    if(items.length<1||items.length>50||!party||party.length>200||(supplierId!==null&&supplierId!==undefined&&!positiveInt(supplierId)))return fail(c,400,'VALIDATION_ERROR','Enter batch details and 1–50 valid item lines.')
    const lines:{productId:number;quantity:number;expiry:string|null}[]=[]
    for(const item of items){if(!item||typeof item!=='object')return fail(c,400,'VALIDATION_ERROR','Every line needs an item and quantity.');const line=item as Record<string,unknown>;const expiry=line.expiry===null||line.expiry===undefined||line.expiry===''?null:line.expiry;if(!positiveInt(line.productId)||!positiveInt(line.quantity)||(expiry!==null&&!dateOnly(expiry)))return fail(c,400,'VALIDATION_ERROR','Every line needs a valid item, positive whole-number quantity, and valid optional expiry.');if(!await c.env.DB.prepare('SELECT id FROM products WHERE id=? AND active=1').bind(line.productId).first())return fail(c,404,'ITEM_NOT_FOUND','One selected item does not exist.');lines.push({productId:line.productId,quantity:line.quantity,expiry})}
    if(typeof supplierId==='number'&&!await c.env.DB.prepare('SELECT id FROM suppliers WHERE id=? AND active=1').bind(supplierId).first())return fail(c,404,'SUPPLIER_NOT_FOUND','Selected supplier does not exist.')
    const clientKey=text(b.idempotencyKey)
    if(!clientKey||clientKey.length>200)return fail(c,400,'IDEMPOTENCY_KEY_REQUIRED','A valid idempotency key (200 characters or fewer) is required.')
    const receiptKey=`account:${account.id}:receipt:${clientKey}`
  try{const batchIds=lines.map(()=>`SR-${date.slice(0,4)}-${crypto.randomUUID().slice(0,8).toUpperCase()}`),stamp=new Date().toISOString(),stmts:D1PreparedStatement[]=[c.env.DB.prepare("INSERT INTO stock_transactions(transaction_type,reference_number,counterparty,recorded_by,remarks,idempotency_key,created_at) VALUES('RECEIPT',?,?,?, ?,?,?)").bind(text(b.reference)||null,party,account.display_name,'Multi-item receipt',receiptKey,stamp)];lines.forEach((line,index)=>{stmts.push(c.env.DB.prepare('INSERT INTO batches(stockroom_batch_id,product_id,supplier_id,supplier_batch_number,expiry_date,quantity_on_hand) VALUES(?,?,?,?,?,0)').bind(batchIds[index],line.productId,supplierId??null,text(b.supplierBatch).slice(0,120)||null,line.expiry),c.env.DB.prepare("INSERT INTO stock_movements(transaction_id,product_id,batch_id,movement_type,quantity,movement_date,item_balance,created_at) SELECT t.id,b.product_id,b.id,'RECEIVED',?,?,COALESCE((SELECT SUM(quantity_on_hand) FROM batches WHERE product_id=b.product_id),0)+?,? FROM batches b JOIN stock_transactions t ON t.idempotency_key=? WHERE b.stockroom_batch_id=?").bind(line.quantity,date,line.quantity,stamp,receiptKey,batchIds[index]),c.env.DB.prepare('UPDATE batches SET quantity_on_hand=quantity_on_hand+? WHERE stockroom_batch_id=? AND quantity_on_hand=0').bind(line.quantity,batchIds[index]))});stmts.push(c.env.DB.prepare("INSERT INTO audit_events(actor_id,actor_name,event_type,target_type,target_id,summary,created_at) SELECT ?,?,'STOCK_RECEIVED','STOCK_TRANSACTION',id,?,? FROM stock_transactions WHERE idempotency_key=?").bind(account.id,account.display_name,`Received ${lines.length} line(s) from ${party}.`,stamp,receiptKey));const results=await c.env.DB.batch(stmts);if(results.length!==stmts.length||results.slice(1,1+lines.length*3).some((result,index)=>index%3===2&&result.meta.changes!==1)||results.at(-1)?.meta.changes!==1)throw new Error('Receipt batch or audit write did not affect every expected row.');return c.json({batches:batchIds,receivedLines:lines.length},201)}catch(e){const m=e instanceof Error?e.message:'';console.error(JSON.stringify({event:'receipt_batch_failed',error:m}));return fail(c,m.includes('UNIQUE')?409:500,m.includes('UNIQUE')?'DUPLICATE_REQUEST':'RECEIPT_FAILED',m.includes('UNIQUE')?'This receipt was already posted for this account.':'Receipt could not be completed; no partial batch was saved.')}
  }
  return fail(c,400,'VALIDATION_ERROR','Submit stock receipts with one or more valid item lines.')
})
app.post('/issues',async c=>{
  const account=c.get('account')
  const b=await getBody(c);if(!b)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const items=b.items,party=text(b.party),reference=text(b.reference),date=dateOnly(b.date)?b.date:new Date().toISOString().slice(0,10),clientKey=text(b.idempotencyKey)
  if(!Array.isArray(items)||items.length<1||items.length>50||!party||party.length>200||reference.length>120)return fail(c,400,'VALIDATION_ERROR','Add 1–50 issue lines and enter a destination.')
  if(!clientKey||clientKey.length>200)return fail(c,400,'IDEMPOTENCY_KEY_REQUIRED','A valid idempotency key (200 characters or fewer) is required.')
  const key=`account:${account.id}:issue:${clientKey}`
  try{
    const normalized:{productId:number;quantity:number}[]=[]
    for(const item of items){if(!item||typeof item!=='object')return fail(c,400,'VALIDATION_ERROR','Every issue line needs an item and quantity.');const line=item as Record<string,unknown>;if(!positiveInt(line.productId)||!positiveInt(line.quantity))return fail(c,400,'VALIDATION_ERROR','Every issue line needs an item and positive whole-number quantity.');if(!await c.env.DB.prepare('SELECT id FROM products WHERE id=? AND active=1').bind(line.productId).first())return fail(c,404,'ITEM_NOT_FOUND','One selected item does not exist.');normalized.push({productId:line.productId,quantity:line.quantity})}
    const quantities=new Map<number,number>();for(const line of normalized)quantities.set(line.productId,(quantities.get(line.productId)??0)+line.quantity)
    const issueLines:{productId:number;quantity:number;allocations:{id:number;batch:string;quantity:number}[]}[]=[]
    for(const [productId,quantity] of quantities){
      const batches=await c.env.DB.prepare('SELECT id,stockroom_batch_id,quantity_on_hand FROM batches WHERE product_id=? AND expiry_date IS NOT NULL AND date(expiry_date)>=date(?) AND quantity_on_hand>0 ORDER BY date(expiry_date),id').bind(productId,date).all<{id:number;stockroom_batch_id:string;quantity_on_hand:number}>()
      const openingBatches=await c.env.DB.prepare('SELECT id,stockroom_batch_id,quantity_on_hand FROM batches WHERE product_id=? AND expiry_date IS NULL AND quantity_on_hand>0 ORDER BY id').bind(productId).all<{id:number;stockroom_batch_id:string;quantity_on_hand:number}>()
      let remaining=quantity
      const allocations:{id:number;batch:string;quantity:number}[]=[]
      for(const batch of [...batches.results,...openingBatches.results]){
        if(!remaining)break
        const take=Math.min(remaining,batch.quantity_on_hand)
        allocations.push({id:batch.id,batch:batch.stockroom_batch_id,quantity:take})
        remaining-=take
      }
      if(remaining)return fail(c,409,'INSUFFICIENT_ELIGIBLE_STOCK',`Only ${quantity-remaining} eligible units of item ${productId} can be issued.`)
      issueLines.push({productId,quantity,allocations})
    }
    const stamp=new Date().toISOString()
    const statements:D1PreparedStatement[]=[c.env.DB.prepare("INSERT INTO stock_transactions(transaction_type,reference_number,counterparty,recorded_by,remarks,idempotency_key,created_at) VALUES('ISSUE',?,?,?, ?,?,?)").bind(reference||null,party,account.display_name,text(b.remarks)||null,key,stamp)]
    for(const line of issueLines){let balance=Number((await c.env.DB.prepare('SELECT COALESCE(SUM(quantity_on_hand),0) quantity FROM batches WHERE product_id=?').bind(line.productId).first<{quantity:number}>())?.quantity??0);for(const a of line.allocations){balance-=a.quantity;statements.push(c.env.DB.prepare("INSERT INTO stock_movements(transaction_id,product_id,batch_id,movement_type,quantity,movement_date,item_balance,created_at) SELECT t.id,?,?, 'ISSUED',?,?,?,? FROM stock_transactions t WHERE t.idempotency_key=?").bind(line.productId,a.id,a.quantity,date,balance,stamp,key));statements.push(c.env.DB.prepare('UPDATE batches SET quantity_on_hand=quantity_on_hand-? WHERE id=? AND quantity_on_hand>=?').bind(a.quantity,a.id,a.quantity))}}
    statements.push(c.env.DB.prepare("INSERT INTO audit_events(actor_id,actor_name,event_type,target_type,target_id,summary,created_at) SELECT ?,?,'STOCK_ISSUED','STOCK_TRANSACTION',id,?,? FROM stock_transactions WHERE idempotency_key=?").bind(account.id,account.display_name,`Issued ${issueLines.length} line(s) to ${party}.`,stamp,key))
    const results=await c.env.DB.batch(statements)
    if(results.length!==statements.length||results.slice(1,-1).some((result,index)=>index%2===1&&result.meta.changes!==1)||results.at(-1)?.meta.changes!==1)throw new Error('Batch stock or audit write did not affect every expected row.')
    return c.json({issued:normalized,allocations:issueLines.flatMap(line=>line.allocations.map(a=>({productId:line.productId,batchId:a.batch,quantity:a.quantity})))},201)
  }catch(e){const m=e instanceof Error?e.message:'';console.error(JSON.stringify({event:'issue_failed',error:m}));const duplicate=m.includes('UNIQUE');const conflict=m.includes('Batch stock changed');return fail(c,duplicate||conflict?409:500,duplicate?'DUPLICATE_REQUEST':conflict?'BATCH_STOCK_CHANGED':'ISSUE_FAILED',duplicate?'This issue was already posted for this account.':conflict?'Stock changed while the issue was being processed. Refresh inventory and try again.':'Issue could not be completed; no partial inventory change was kept.')}
})
app.notFound(c=>fail(c,404,'NOT_FOUND','API route not found.'))
app.onError((e,c)=>{console.error(JSON.stringify({event:'unhandled_api_error',error:e.message}));return fail(c,500,'INTERNAL_ERROR','Unexpected server error.')})
export default app
