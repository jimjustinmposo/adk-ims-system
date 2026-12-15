import { Hono, type Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'

type Env = { Bindings: { DB: D1Database; ADMIN_SETUP_KEY?: string }; Variables: { account: Omit<Account, 'password_hash'> } }
type Account = { id: number; display_name: string; email: string; password_hash: string; role: 'ADMIN' | 'MEMBER'; active: number }
type ProductRow = { id:number; item_code:string; item_name:string; unit:string; brand:string|null; minimum_stock:number; store_location:string|null; opening_balance:number; quantity:number }
type BatchRow = { id:number; product_id:number; stockroom_batch_id:string; supplier_batch_number:string|null; expiry_date:string|null; quantity_on_hand:number }
type MovementRow = { id:number; movement_date:string; product_id:number; stockroom_batch_id:string; movement_type:string; quantity:number; counterparty:string; reference_number:string|null; recorded_by:string; remarks:string|null; item_balance:number }

const app = new Hono<Env>().basePath('/api')
const fail = (c: Context<Env>, status: 400|401|403|404|409|500, code: string, message: string) => c.json({error:{code,message}}, status)
const dateOnly = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
const positiveInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0
const getBody = async (c: Context<Env>) => { try { return await c.req.json<Record<string,unknown>>() } catch { return null } }
const text = (v: unknown) => typeof v === 'string' ? v.trim() : ''
const SESSION_COOKIE = 'stockroom_session'
const SESSION_SECONDS = 60 * 60 * 8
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
  const account=await c.env.DB.prepare('SELECT id,display_name,email,password_hash,role,active FROM access_accounts WHERE email=?').bind(email).first<Account>()
  if(!account||account.active!==1||!await verifyPassword(password,account.password_hash))return fail(c,401,'INVALID_CREDENTIALS','Email or password is incorrect.')
  const token=crypto.randomUUID()+crypto.randomUUID()
  await c.env.DB.prepare("INSERT INTO access_sessions(account_id,token_hash,expires_at) VALUES(?,?,datetime('now', '+8 hours'))").bind(account.id,await sessionHash(token)).run()
  setCookie(c,SESSION_COOKIE,token,{httpOnly:true,secure:new URL(c.req.url).protocol==='https:',sameSite:'Strict',path:'/api',maxAge:SESSION_SECONDS})
  return c.json({account:{id:account.id,displayName:account.display_name,email:account.email,role:account.role}})
})
app.use('*',async(c,next)=>{
  if(['/health','/auth/setup-status','/auth/setup','/auth/login'].includes(c.req.path))return next()
  const token=getCookie(c,SESSION_COOKIE)
  if(!token)return fail(c,401,'AUTH_REQUIRED','Sign in to access this resource.')
  const account=await c.env.DB.prepare("SELECT a.id,a.display_name,a.email,a.role,a.active FROM access_sessions s JOIN access_accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND datetime(s.expires_at)>datetime('now')").bind(await sessionHash(token)).first<Omit<Account,'password_hash'>>()
  if(!account||account.active!==1)return fail(c,401,'AUTH_REQUIRED','Session expired. Sign in again.')
  const adminOnlyGetPaths=['/api/auth/members','/api/audit-events','/api/disposals']
  if(c.req.method==='GET'&&adminOnlyGetPaths.includes(c.req.path)&&account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can access this resource.')
  if(c.req.method==='POST'&&['/items','/receipts','/issues','/auth/members'].includes(c.req.path.replace('/api',''))&&account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can make this change.')
  if(c.req.method==='PATCH'&&c.req.path.startsWith('/api/items/')&&account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can archive items.')
  if(c.req.method==='POST'&&c.req.path==='/api/requests'&&account.role!=='MEMBER')return fail(c,403,'MEMBER_REQUIRED','Only a Member can submit approval requests.')
  if(c.req.method==='POST'&&c.req.path.startsWith('/api/requests/')&&c.req.path.endsWith('/revisions')&&account.role!=='MEMBER')return fail(c,403,'MEMBER_REQUIRED','Only a Member can revise a request.')
  if(c.req.method==='POST'&&c.req.path.startsWith('/api/requests/')&&!c.req.path.endsWith('/revisions')&&account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can review requests.')
  c.set('account',account)
  await next()
})
app.get('/auth/me',c=>{const a=c.get('account') as Omit<Account,'password_hash'>;return c.json({account:{id:a.id,displayName:a.display_name,email:a.email,role:a.role}})})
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
app.get('/inventory',async c=>{
  try{
    const [products,batches,movements,suppliers]=await Promise.all([
      c.env.DB.prepare('SELECT p.id,p.item_code,p.item_name,p.unit,p.brand,p.minimum_stock,p.store_location,p.opening_balance,COALESCE(SUM(b.quantity_on_hand),0) quantity FROM products p LEFT JOIN batches b ON b.product_id=p.id WHERE p.active=1 GROUP BY p.id ORDER BY p.item_name').all<ProductRow>(),
      c.env.DB.prepare('SELECT id,product_id,stockroom_batch_id,supplier_batch_number,expiry_date,quantity_on_hand FROM batches ORDER BY product_id,expiry_date,id').all<BatchRow>(),
      c.env.DB.prepare('SELECT m.id,m.movement_date,m.product_id,b.stockroom_batch_id,m.movement_type,m.quantity,t.counterparty,t.reference_number,t.recorded_by,t.remarks,m.item_balance FROM stock_movements m JOIN batches b ON b.id=m.batch_id JOIN stock_transactions t ON t.id=m.transaction_id ORDER BY m.id DESC LIMIT 500').all<MovementRow>(),
      c.env.DB.prepare('SELECT id,name,contact_person,contact_number,active FROM suppliers ORDER BY name').all<{id:number;name:string;contact_person:string|null;contact_number:string|null;active:number}>()])
  return c.json({products:products.results.map(p=>({id:p.id,code:p.item_code,name:p.item_name,unit:p.unit,brand:p.brand??'—',minimum:p.minimum_stock,storeLocation:p.store_location??'',openingBalance:p.opening_balance,quantity:p.quantity})),batches:batches.results.map(b=>({id:b.id,productId:b.product_id,batchId:b.stockroom_batch_id,supplierBatch:b.supplier_batch_number??'—',expiry:b.expiry_date??'',quantity:b.quantity_on_hand})),movements:movements.results.map(m=>({id:m.id,date:m.movement_date,productId:m.product_id,batchId:m.stockroom_batch_id,type:m.movement_type==='OPENING'?'OPENING':m.movement_type==='RECEIVED'?'RECEIVED':m.movement_type==='DISPOSAL'?'DISPOSAL':'ISSUED',quantity:m.quantity,party:m.counterparty,reference:m.reference_number??'',recordedBy:m.recorded_by,remarks:m.remarks??'',balance:m.item_balance})),suppliers:suppliers.results.map(s=>({id:s.id,name:s.name,contactPerson:s.contact_person??'—',contactNumber:s.contact_number??'—',active:s.active===1}))})
  }catch(e){console.error(JSON.stringify({event:'inventory_read_failed',error:e instanceof Error?e.message:'unknown'}));return fail(c,500,'INVENTORY_READ_FAILED','Could not load local inventory. Confirm the local database is initialized.')}
})
app.get('/reports/stock-issued',async c=>{
  const month=text(c.req.query('month'))
  const location=c.req.query('location')
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return fail(c,400,'VALIDATION_ERROR','Month must use YYYY-MM format.')
  if(location===undefined||location.length>160)return fail(c,400,'VALIDATION_ERROR','Provide a location up to 160 characters; use an empty value for Unassigned.')
  const start=`${month}-01`
  const endRow=await c.env.DB.prepare("SELECT date(?, '+1 month') AS end_date").bind(start).first<{end_date:string}>()
  if(!endRow?.end_date)return fail(c,400,'VALIDATION_ERROR','Month is invalid.')
  try{
    const rows=await c.env.DB.prepare(`SELECT p.id,p.item_code,p.item_name,p.unit,p.brand,p.store_location,COALESCE(SUM(CASE WHEN m.movement_type='ISSUED' THEN m.quantity WHEN m.movement_type='REVERSAL_IN' THEN m.quantity WHEN m.movement_type='REVERSAL_OUT' THEN -m.quantity ELSE 0 END),0) AS quantity_issued FROM products p LEFT JOIN stock_movements m ON m.product_id=p.id AND date(m.movement_date)>=date(?) AND date(m.movement_date)<date(?) AND m.movement_type IN ('ISSUED','REVERSAL_IN','REVERSAL_OUT') WHERE p.active=1 AND ((?='' AND (p.store_location IS NULL OR trim(p.store_location)='')) OR p.store_location=?) GROUP BY p.id HAVING quantity_issued>0 ORDER BY p.item_name,p.id`).bind(start,endRow.end_date,location,location).all<{id:number;item_code:string;item_name:string;unit:string;brand:string|null;store_location:string|null;quantity_issued:number}>()
    return c.json({month,location:location||null,items:rows.results.map(row=>({id:row.id,itemCode:row.item_code,itemName:row.item_name,unit:row.unit,brand:row.brand??'',location:row.store_location??'',quantityIssued:row.quantity_issued}))})
  }catch(error){console.error(JSON.stringify({event:'stock_issued_report_failed',error:error instanceof Error?error.name:'unknown'}));return fail(c,500,'REPORT_FAILED','Could not generate the Stock Issued report.')}
})
app.patch('/items/:id/archive',async c=>{
  const id=Number(c.req.param('id'))
  if(!Number.isSafeInteger(id)||id<1)return fail(c,400,'VALIDATION_ERROR','Invalid item ID.')
  const item=await c.env.DB.prepare('SELECT id,item_name,active FROM products WHERE id=?').bind(id).first<{id:number;item_name:string;active:number}>()
  if(!item)return fail(c,404,'ITEM_NOT_FOUND','The item does not exist.')
  if(item.active!==1)return fail(c,409,'ITEM_ALREADY_ARCHIVED','This item is already archived.')
  await c.env.DB.prepare('UPDATE products SET active=0 WHERE id=? AND active=1').bind(id).run()
  return c.json({id,active:false})
})
app.patch('/items/:id',async c=>{
  const account=c.get('account')
  if(account.role!=='ADMIN')return fail(c,403,'ADMIN_REQUIRED','Only an Admin can edit items.')
  const id=Number(c.req.param('id'))
  if(!Number.isSafeInteger(id)||id<1)return fail(c,400,'VALIDATION_ERROR','Invalid item ID.')
  const body=await getBody(c)
  if(!body)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const code=text(body.code),name=text(body.name),unit=text(body.unit),brand=text(body.brand),storeLocation=text(body.storeLocation),minimum=body.minimum
  if(!code||code.length>80||!name||name.length>160||!unit||unit.length>80||brand.length>160||storeLocation.length>160||typeof minimum!=='number'||!Number.isSafeInteger(minimum)||minimum<0)return fail(c,400,'VALIDATION_ERROR','Enter an item code (80 characters max), name (160 characters max), unit (80 characters max), brand/location (160 characters max), and nonnegative whole-number minimum stock.')
  const duplicate=await c.env.DB.prepare('SELECT id FROM products WHERE item_code=? COLLATE NOCASE AND id<>? LIMIT 1').bind(code,id).first<{id:number}>()
  if(duplicate)return fail(c,409,'DUPLICATE_ITEM_CODE','That item code is already in use.')
  const result=await c.env.DB.prepare('UPDATE products SET item_code=?,item_name=?,unit=?,brand=?,minimum_stock=?,store_location=? WHERE id=? AND active=1').bind(code,name,unit,brand||null,minimum,storeLocation||null,id).run()
  if(!result.meta.changes)return fail(c,404,'ITEM_NOT_FOUND','The active item does not exist.')
  return c.json({id,code,name,unit,brand,minimum,storeLocation})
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
  if(type==='ITEM'){
    const code=text(b.code),name=text(b.name),unit=text(b.unit),brand=text(b.brand),minimum=b.minimum,storeLocation=text(b.storeLocation),openingBalance=b.openingBalance
    if(!code||code.length>80||!name||name.length>160||!unit||unit.length>80||brand.length>160||storeLocation.length>160||typeof minimum!=='number'||!Number.isSafeInteger(minimum)||minimum<0||typeof openingBalance!=='number'||!Number.isSafeInteger(openingBalance)||openingBalance<0)return fail(c,400,'VALIDATION_ERROR','Enter valid item details, a nonnegative whole-number minimum and opening balance, and a store/location under 160 characters.')
    payload={code,name,unit,brand,minimum,storeLocation,openingBalance}
  }else if(type==='SUPPLIER'){
    const name=text(b.name),contactPerson=text(b.contactPerson),contactNumber=text(b.contactNumber)
    if(!name||name.length>160||contactPerson.length>160||contactNumber.length>40)return fail(c,400,'VALIDATION_ERROR','Enter a supplier name (160 characters max), contact person (160 characters max), and contact number (40 characters max).')
    payload={name,contactPerson,contactNumber}
  }else if(type==='RECEIPT'){
    const items=b.items,party=text(b.party),supplierId=b.supplierId
    if(!Array.isArray(items)||items.length<1||items.length>50||!party||party.length>200||(supplierId!==null&&supplierId!==undefined&&!positiveInt(supplierId)))return fail(c,400,'VALIDATION_ERROR','Add 1–50 valid item lines and enter a source.')
    const normalized=[] as {productId:number;quantity:number;expiry:string|null}[]
    for(const item of items){if(!item||typeof item!=='object')return fail(c,400,'VALIDATION_ERROR','Every receipt line must include an item and quantity; expiry is optional.');const line=item as Record<string,unknown>;const expiry=line.expiry===null||line.expiry===undefined||line.expiry===''?null:line.expiry;if(!positiveInt(line.productId)||!positiveInt(line.quantity)||(expiry!==null&&!dateOnly(expiry)))return fail(c,400,'VALIDATION_ERROR','Every receipt line must include an item, positive whole-number quantity, and a valid expiry date when provided.');if(!await c.env.DB.prepare('SELECT id FROM products WHERE id=? AND active=1').bind(line.productId).first())return fail(c,404,'ITEM_NOT_FOUND','One selected item does not exist.');normalized.push({productId:line.productId,quantity:line.quantity,expiry})}
    if(typeof supplierId==='number'&&!await c.env.DB.prepare('SELECT id FROM suppliers WHERE id=? AND active=1').bind(supplierId).first())return fail(c,404,'SUPPLIER_NOT_FOUND','Selected supplier does not exist.')
    payload={items:normalized,party,supplierId:supplierId??null,supplierBatch:text(b.supplierBatch).slice(0,120),reference:text(b.reference).slice(0,120)}
  }else if(type==='ISSUE'){
    const items=b.items,party=text(b.party)
    if(!Array.isArray(items)||items.length<1||items.length>50||!party||party.length>200)return fail(c,400,'VALIDATION_ERROR','Add 1–50 valid issue lines and enter a destination.')
    const normalized=[] as {productId:number;quantity:number}[]
    for(const item of items){if(!item||typeof item!=='object')return fail(c,400,'VALIDATION_ERROR','Every issue line must include an item and quantity.');const line=item as Record<string,unknown>;if(!positiveInt(line.productId)||!positiveInt(line.quantity))return fail(c,400,'VALIDATION_ERROR','Every issue line must include an item and positive whole-number quantity.');if(!await c.env.DB.prepare('SELECT id FROM products WHERE id=? AND active=1').bind(line.productId).first())return fail(c,404,'ITEM_NOT_FOUND','One selected item does not exist.');normalized.push({productId:line.productId,quantity:line.quantity})}
    const quantities=new Map<number,number>();for(const line of normalized)quantities.set(line.productId,(quantities.get(line.productId)??0)+line.quantity)
    for(const [productId,quantity] of quantities){const available=await c.env.DB.prepare("SELECT COALESCE(SUM(quantity_on_hand),0) quantity FROM batches WHERE product_id=? AND quantity_on_hand>0 AND (expiry_date IS NULL OR date(expiry_date)>date(?))").bind(productId,new Date().toISOString().slice(0,10)).first<{quantity:number}>();if(quantity>Number(available?.quantity??0))return fail(c,409,'INSUFFICIENT_ELIGIBLE_STOCK',`Cannot submit issue request: only ${available?.quantity??0} eligible units are currently available for item ${productId}.`)}
    payload={items:normalized,party,reference:text(b.reference).slice(0,120)}
  }else return fail(c,400,'VALIDATION_ERROR','Only item, supplier, receipt, and issue requests are supported.')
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
  if(current.status!=='DECLINED'||current.current_revision!==expectedRevision)return fail(c,409,'INVALID_REQUEST_STATE','Only the latest declined revision can be resubmitted.')
  const p=payload as Record<string,unknown>
  const validDate=(v:unknown)=>dateOnly(v)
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
  }else if(current.request_type==='RECEIPT'||current.request_type==='ISSUE'){
    const items=p.items,party=text(p.party)
    if(!Array.isArray(items)||items.length<1||items.length>50||!party||party.length>200)return fail(c,400,'VALIDATION_ERROR','Provide 1–50 valid item lines and a source or destination.')
    if(current.request_type==='ISSUE'){
      const totals=new Map<number,number>()
      for(const item of items){if(!item||typeof item!=='object')return fail(c,400,'VALIDATION_ERROR','Every request line must be an object.');const line=item as Record<string,unknown>;if(!positiveInt(line.productId)||!positiveInt(line.quantity))return fail(c,400,'VALIDATION_ERROR','Every line requires a valid item and positive whole-number quantity.');totals.set(line.productId,(totals.get(line.productId)??0)+line.quantity)}
      for(const [productId,quantity] of totals){const stock=await c.env.DB.prepare("SELECT COALESCE(SUM(quantity_on_hand),0) quantity FROM batches WHERE product_id=? AND quantity_on_hand>0 AND (expiry_date IS NULL OR date(expiry_date)>date(?))").bind(productId,new Date().toISOString().slice(0,10)).first<{quantity:number}>();if(quantity>Number(stock?.quantity??0))return fail(c,409,'INSUFFICIENT_ELIGIBLE_STOCK',`Only ${stock?.quantity??0} eligible units of item ${productId} are available.`)}
    }
    const normalizedItems=[] as Record<string,unknown>[]
    for(const item of items){
      if(!item||typeof item!=='object')return fail(c,400,'VALIDATION_ERROR','Every request line must be an object.')
      const line=item as Record<string,unknown>
      if(!positiveInt(line.productId)||!positiveInt(line.quantity))return fail(c,400,'VALIDATION_ERROR','Every line requires a valid item and positive whole-number quantity.')
      if(!await c.env.DB.prepare('SELECT id FROM products WHERE id=? AND active=1').bind(line.productId).first())return fail(c,404,'ITEM_NOT_FOUND','One selected item does not exist.')
      const expiry=line.expiry===null||line.expiry===undefined||line.expiry===''?null:line.expiry
      if(current.request_type==='RECEIPT'&&expiry!==null&&!validDate(expiry))return fail(c,400,'VALIDATION_ERROR','Receipt expiry must be a valid date when provided.')
      if(current.request_type==='RECEIPT'&&typeof expiry==='string'&&expiry<new Date().toISOString().slice(0,10))return fail(c,400,'VALIDATION_ERROR','Receipt expiry cannot be in the past.')
      normalizedItems.push({productId:line.productId,quantity:line.quantity,...(current.request_type==='RECEIPT'?{expiry}:{})})
    }
    p.items=normalizedItems;p.party=party;p.reference=text(p.reference).slice(0,120)
    if(current.request_type==='RECEIPT'&&p.supplierId!==null&&p.supplierId!==undefined){
      if(!positiveInt(p.supplierId)||!await c.env.DB.prepare('SELECT id FROM suppliers WHERE id=? AND active=1').bind(p.supplierId).first())return fail(c,404,'SUPPLIER_NOT_FOUND','Selected supplier does not exist.')
    }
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
  const row=await c.env.DB.prepare(`${requestSelect} WHERE r.id=? AND r.status='PENDING'`).bind(id).first<{id:number;requester_id:number;requester_name:string;request_type:string;status:string;current_revision:number;payload_json:string;item_name:string|null;item_code:string|null;item_unit:string|null;submitted_at:string;created_at:string;decided_at:string|null;reviewer_name:string|null;decision:string|null;note:string|null;decision_at:string|null}>()
  if(!row)return fail(c,409,'REQUEST_NOT_PENDING','This request was already reviewed or does not exist.')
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
  if(decision==='APPROVE'&&row.request_type==='RECEIPT'){
    const lines=Array.isArray(p.items)?p.items as {productId:number;quantity:number;expiry:string|null}[]:[p as unknown as {productId:number;quantity:number;expiry:string}]
    stmts.push(c.env.DB.prepare("INSERT INTO stock_transactions(transaction_type,reference_number,counterparty,recorded_by,remarks,idempotency_key) VALUES('RECEIPT',?,?,?, ?,?)").bind(p.reference||null,p.party,account.display_name,`Approved request #${id}`,key))
    lines.forEach(line=>{const batch=`SR-${stamp.slice(0,4)}-${crypto.randomUUID().slice(0,8).toUpperCase()}`;stmts.push(c.env.DB.prepare('INSERT INTO batches(stockroom_batch_id,product_id,supplier_id,supplier_batch_number,expiry_date,quantity_on_hand) VALUES(?,?,?,?,?,0)').bind(batch,line.productId,p.supplierId||null,p.supplierBatch||null,line.expiry||null),c.env.DB.prepare("INSERT INTO stock_movements(transaction_id,product_id,batch_id,movement_type,quantity,movement_date,item_balance) SELECT t.id,b.product_id,b.id,'RECEIVED',?,?,COALESCE((SELECT SUM(quantity_on_hand) FROM batches WHERE product_id=b.product_id),0)+? FROM batches b JOIN stock_transactions t ON t.idempotency_key=? WHERE b.stockroom_batch_id=?").bind(line.quantity,stamp.slice(0,10),line.quantity,key,batch),c.env.DB.prepare('UPDATE batches SET quantity_on_hand=quantity_on_hand+? WHERE stockroom_batch_id=?').bind(line.quantity,batch))})
  }
  if(decision==='APPROVE'&&row.request_type==='ISSUE'){
    const date=stamp.slice(0,10),rawItems=Array.isArray(p.items)?p.items as {productId:number;quantity:number}[]:[p as unknown as {productId:number;quantity:number}],quantities=new Map<number,number>();for(const line of rawItems)quantities.set(Number(line.productId),(quantities.get(Number(line.productId))??0)+Number(line.quantity))
    const issueLines:{productId:number;quantity:number;allocations:{id:number;batch:string;quantity:number}[]}[]=[]
    for(const [productId,quantity] of quantities){
      const batches=await c.env.DB.prepare('SELECT id,stockroom_batch_id,quantity_on_hand FROM batches WHERE product_id=? AND expiry_date IS NOT NULL AND date(expiry_date)>date(?) AND quantity_on_hand>0 ORDER BY date(expiry_date),id').bind(productId,date).all<{id:number;stockroom_batch_id:string;quantity_on_hand:number}>()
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
    stmts.push(c.env.DB.prepare("INSERT INTO stock_transactions(transaction_type,reference_number,counterparty,recorded_by,remarks,idempotency_key) VALUES('ISSUE',?,?,?, ?,?)").bind(p.reference||null,p.party,account.display_name,`Approved request #${id}`,key))
    for(const line of issueLines){let balance=(await c.env.DB.prepare('SELECT COALESCE(SUM(quantity_on_hand),0) quantity FROM batches WHERE product_id=?').bind(line.productId).first<{quantity:number}>())!.quantity;for(const a of line.allocations){balance-=a.quantity;stmts.push(c.env.DB.prepare("INSERT INTO stock_movements(transaction_id,product_id,batch_id,movement_type,quantity,movement_date,item_balance) SELECT t.id,?,?, 'ISSUED',?,?,? FROM stock_transactions t WHERE t.idempotency_key=?").bind(line.productId,a.id,a.quantity,date,balance,key),c.env.DB.prepare('UPDATE batches SET quantity_on_hand=quantity_on_hand-? WHERE id=? AND quantity_on_hand>=?').bind(a.quantity,a.id,a.quantity))}}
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
  const b=await getBody(c);if(!b)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  if(Array.isArray(b.items)){
    const items=b.items,party=text(b.party),supplierId=b.supplierId,date=dateOnly(b.date)?b.date:new Date().toISOString().slice(0,10),key=text(b.idempotencyKey)||crypto.randomUUID()
    if(items.length<1||items.length>50||!party||party.length>200||(supplierId!==null&&supplierId!==undefined&&!positiveInt(supplierId)))return fail(c,400,'VALIDATION_ERROR','Enter batch details and 1–50 valid item lines.')
    const lines:{productId:number;quantity:number;expiry:string|null}[]=[]
    for(const item of items){if(!item||typeof item!=='object')return fail(c,400,'VALIDATION_ERROR','Every line needs an item and quantity; expiry is optional.');const line=item as Record<string,unknown>;const expiry=line.expiry===null||line.expiry===undefined||line.expiry===''?null:line.expiry;if(!positiveInt(line.productId)||!positiveInt(line.quantity)||(expiry!==null&&!dateOnly(expiry)))return fail(c,400,'VALIDATION_ERROR','Every line needs a valid item, positive whole-number quantity, and valid expiry when provided.');if(!await c.env.DB.prepare('SELECT id FROM products WHERE id=? AND active=1').bind(line.productId).first())return fail(c,404,'ITEM_NOT_FOUND','One selected item does not exist.');lines.push({productId:line.productId,quantity:line.quantity,expiry})}
    if(typeof supplierId==='number'&&!await c.env.DB.prepare('SELECT id FROM suppliers WHERE id=? AND active=1').bind(supplierId).first())return fail(c,404,'SUPPLIER_NOT_FOUND','Selected supplier does not exist.')
    try{const batchIds=lines.map(()=>`SR-${date.slice(0,4)}-${crypto.randomUUID().slice(0,8).toUpperCase()}`),stmts:D1PreparedStatement[]=[c.env.DB.prepare("INSERT INTO stock_transactions(transaction_type,reference_number,counterparty,recorded_by,remarks,idempotency_key) VALUES('RECEIPT',?,?,?, ?,?)").bind(text(b.reference)||null,party,'Local development user','Multi-item receipt',key)];lines.forEach((line,index)=>{stmts.push(c.env.DB.prepare('INSERT INTO batches(stockroom_batch_id,product_id,supplier_id,supplier_batch_number,expiry_date,quantity_on_hand) VALUES(?,?,?,?,?,0)').bind(batchIds[index],line.productId,supplierId??null,text(b.supplierBatch).slice(0,120)||null,line.expiry||null),c.env.DB.prepare("INSERT INTO stock_movements(transaction_id,product_id,batch_id,movement_type,quantity,movement_date,item_balance) SELECT t.id,b.product_id,b.id,'RECEIVED',?,?,COALESCE((SELECT SUM(quantity_on_hand) FROM batches WHERE product_id=b.product_id),0)+? FROM batches b JOIN stock_transactions t ON t.idempotency_key=? WHERE b.stockroom_batch_id=?").bind(line.quantity,date,line.quantity,key,batchIds[index]),c.env.DB.prepare('UPDATE batches SET quantity_on_hand=quantity_on_hand+? WHERE stockroom_batch_id=?').bind(line.quantity,batchIds[index]))});await c.env.DB.batch(stmts);return c.json({batches:batchIds,receivedLines:lines.length},201)}catch(e){const m=e instanceof Error?e.message:'';console.error(JSON.stringify({event:'receipt_batch_failed',error:m}));return fail(c,m.includes('UNIQUE')?409:500,m.includes('UNIQUE')?'DUPLICATE_REQUEST':'RECEIPT_FAILED',m.includes('UNIQUE')?'Duplicate receipt request.':'Receipt could not be completed; no partial batch was saved.')}
  }
  const productId=b.productId,quantity=b.quantity,expiry=b.expiry,party=text(b.party),supplierId=b.supplierId,date=dateOnly(b.date)?b.date:new Date().toISOString().slice(0,10),key=text(b.idempotencyKey)||crypto.randomUUID()
  if(typeof productId!=='number'||!Number.isSafeInteger(productId)||productId<1||!positiveInt(quantity)||(expiry!==null&&expiry!==undefined&&expiry!==''&&!dateOnly(expiry))||!party)return fail(c,400,'VALIDATION_ERROR','Item, positive whole-number quantity, valid optional expiry, and source are required.')
  const batchId=`SR-${date.slice(0,4)}-${crypto.randomUUID().slice(0,8).toUpperCase()}`
  try{
    const p=await c.env.DB.prepare('SELECT id FROM products WHERE id=? AND active=1').bind(productId).first();if(!p)return fail(c,404,'ITEM_NOT_FOUND','Selected item does not exist.')
    const r=await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO batches(stockroom_batch_id,product_id,supplier_id,supplier_batch_number,expiry_date,quantity_on_hand) VALUES(?,?,?,?,?,0)').bind(batchId,productId,typeof supplierId==='number'?supplierId:null,text(b.supplierBatch)||null,expiry||null),
      c.env.DB.prepare("INSERT INTO stock_transactions(transaction_type,reference_number,counterparty,recorded_by,remarks,idempotency_key) VALUES('RECEIPT',?,?,?, ?,?)").bind(text(b.reference)||null,party,'Local development user',text(b.remarks)||null,key),
      c.env.DB.prepare("INSERT INTO stock_movements(transaction_id,product_id,batch_id,movement_type,quantity,movement_date,item_balance) SELECT t.id,p.id,b.id,'RECEIVED',?,?,COALESCE((SELECT SUM(quantity_on_hand) FROM batches WHERE product_id=p.id),0)+? FROM stock_transactions t JOIN batches b ON b.stockroom_batch_id=? JOIN products p ON p.id=b.product_id WHERE t.idempotency_key=?").bind(quantity,date,quantity,batchId,key)])
    if(r.length!==3)throw new Error('Unexpected local D1 batch response')
    return c.json({batchId,received:quantity},201)
  }catch(e){const m=e instanceof Error?e.message:'';console.error(JSON.stringify({event:'receipt_failed',error:m}));return fail(c,m.includes('UNIQUE')?409:500,m.includes('UNIQUE')?'DUPLICATE_REQUEST':'RECEIPT_FAILED',m.includes('UNIQUE')?'Duplicate receipt request.':'Receipt could not be completed.')}
})
app.post('/issues',async c=>{
  const b=await getBody(c);if(!b)return fail(c,400,'INVALID_JSON','Request body must be valid JSON.')
  const items=b.items,party=text(b.party),reference=text(b.reference),date=dateOnly(b.date)?b.date:new Date().toISOString().slice(0,10),key=text(b.idempotencyKey)||crypto.randomUUID()
  if(!Array.isArray(items)||items.length<1||items.length>50||!party||party.length>200||reference.length>120)return fail(c,400,'VALIDATION_ERROR','Add 1–50 issue lines and enter a destination.')
  try{
    const normalized:{productId:number;quantity:number}[]=[]
    for(const item of items){if(!item||typeof item!=='object')return fail(c,400,'VALIDATION_ERROR','Every issue line needs an item and quantity.');const line=item as Record<string,unknown>;if(!positiveInt(line.productId)||!positiveInt(line.quantity))return fail(c,400,'VALIDATION_ERROR','Every issue line needs an item and positive whole-number quantity.');if(!await c.env.DB.prepare('SELECT id FROM products WHERE id=? AND active=1').bind(line.productId).first())return fail(c,404,'ITEM_NOT_FOUND','One selected item does not exist.');normalized.push({productId:line.productId,quantity:line.quantity})}
    const quantities=new Map<number,number>();for(const line of normalized)quantities.set(line.productId,(quantities.get(line.productId)??0)+line.quantity)
    const issueLines:{productId:number;quantity:number;allocations:{id:number;batch:string;quantity:number}[]}[]=[]
    for(const [productId,quantity] of quantities){
      const batches=await c.env.DB.prepare('SELECT id,stockroom_batch_id,quantity_on_hand FROM batches WHERE product_id=? AND expiry_date IS NOT NULL AND date(expiry_date)>date(?) AND quantity_on_hand>0 ORDER BY date(expiry_date),id').bind(productId,date).all<{id:number;stockroom_batch_id:string;quantity_on_hand:number}>()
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
    const statements=[c.env.DB.prepare("INSERT INTO stock_transactions(transaction_type,reference_number,counterparty,recorded_by,remarks,idempotency_key) VALUES('ISSUE',?,?,?, ?,?)").bind(reference||null,party,'Local development user',text(b.remarks)||null,key)]
    for(const line of issueLines){let balance=Number((await c.env.DB.prepare('SELECT COALESCE(SUM(quantity_on_hand),0) quantity FROM batches WHERE product_id=?').bind(line.productId).first<{quantity:number}>())?.quantity??0);for(const a of line.allocations){balance-=a.quantity;statements.push(c.env.DB.prepare("INSERT INTO stock_movements(transaction_id,product_id,batch_id,movement_type,quantity,movement_date,item_balance) SELECT t.id,?,?, 'ISSUED',?,?,? FROM stock_transactions t WHERE t.idempotency_key=?").bind(line.productId,a.id,a.quantity,date,balance,key));statements.push(c.env.DB.prepare('UPDATE batches SET quantity_on_hand=quantity_on_hand-? WHERE id=? AND quantity_on_hand>=?').bind(a.quantity,a.id,a.quantity))}}
    await c.env.DB.batch(statements)
    return c.json({issued:normalized,allocations:issueLines.flatMap(line=>line.allocations.map(a=>({productId:line.productId,batchId:a.batch,quantity:a.quantity})))})
  }catch(e){const m=e instanceof Error?e.message:'';console.error(JSON.stringify({event:'issue_failed',error:m}));return fail(c,m.includes('UNIQUE')?409:500,m.includes('UNIQUE')?'DUPLICATE_REQUEST':'ISSUE_FAILED',m.includes('UNIQUE')?'Issue already recorded.':'Issue could not be completed.')}
})
app.notFound(c=>fail(c,404,'NOT_FOUND','API route not found.'))
app.onError((e,c)=>{console.error(JSON.stringify({event:'unhandled_api_error',error:e.message}));return fail(c,500,'INTERNAL_ERROR','Unexpected server error.')})
export default app