import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { IScannerControls } from '@zxing/browser'
import { Icon, type IconName } from './components/Icon'
import { AlertModal, type AlertModalTone } from './components/AlertModal'
import './App.css'
type View = 'dashboard' | 'items' | 'suppliers' | 'restock' | 'issue' | 'reports' | 'access' | 'audit' | 'approvals' | 'expired' | 'archived'
type ExpiredFilter = 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'DISPOSED'
type Account = { id: number; displayName: string; email: string; role: 'ADMIN' | 'MEMBER' }
type Product = { id: number; code: string; name: string; unit: string; brand: string; minimum: number; storeLocation: string; openingBalance: number; quantity: number }
type Batch = { id: number; productId: number; batchId: string; supplierBatch: string; expiry: string; quantity: number }
type Movement = { id: number; date: string; productId: number; batchId: string; type: 'OPENING' | 'RECEIVED' | 'ISSUED' | 'DISPOSAL' | 'REVERSAL_IN' | 'REVERSAL_OUT'; quantity: number; party: string; reference: string; recordedBy: string; remarks: string; balance: number; transactionId:number; transactionType:'RECEIPT'|'ISSUE'|'REVERSAL'; linkedSourceTransactionId:number|null; status:'RECORDED'|'CORRECTED'|'REVERSED'|'ADJUSTMENT'; effectiveQuantity:number; isPrimaryTransactionMovement:boolean }
type Supplier = { id: number; name: string; contactPerson: string; contactNumber: string; active: boolean }
type InventoryData = { products: Product[]; batches: Batch[]; movements: Movement[]; suppliers: Supplier[] }
type ArchivedRecord = { type:'ITEM';id:number;name:string;code:string;unit:string;brand:string;storeLocation:string;quantity:number;archivedAt:string|null;archivedBy:string|null;createdAt:null } | { type:'MEMBER';id:number;name:string;email:string;unit:null;brand:null;storeLocation:null;quantity:null;archivedAt:string|null;archivedBy:string|null;createdAt:string }
type ReportDialogState = { type: 'PHYSICAL_COUNT' | 'STOCK_ISSUED'; location: string }
type TransactionActionState = { mode:'CORRECTION'|'REVERSAL'|'HISTORY'; movement:Movement }
type AdjustmentHistoryData = {
  transaction:{id:number;type:string;reference:string;counterparty:string;recordedBy:string;remarks:string;createdAt:string;status:string}
  movements:{id:number;productId:number;itemCode:string;itemName:string;unit:string;batchId:string;type:string;originalQuantity:number;effectiveQuantity:number}[]
  adjustments:{id:number;transactionId:number;reference:string;type:string;reason:string;adminId:number;adminName:string;createdAt:string;targets:{sourceMovementId:number;itemName:string;itemCode:string;unit:string;sourceBatchId:string;quantityBefore:number;quantityAfter:number;complete:boolean;effects:{movementId:number;type:string;batchId:string;expiryDate:string|null;quantity:number}[]}[]}[]
}
type LocationInventoryDialogState = { location: string }
type BulkEntryRow = { source:string; productId:string; quantity:string; expiry?:string; suggestionId:string; suggestionIds:string[]; error:string }
type ScanTarget = { type: 'receipt'; lineIndex: number } | { type: 'issue' } | { type: 'new-item' }

const nav: { id: View; label: string; icon: IconName }[] = [
  { id: 'dashboard', label: 'Overview', icon: 'dashboard' },
  { id: 'items', label: 'Items', icon: 'items' },
  { id: 'suppliers', label: 'Suppliers', icon: 'suppliers' },
  { id: 'restock', label: 'Restock', icon: 'restock' },
  { id: 'issue', label: 'Issue stock', icon: 'issue' },
  { id: 'reports', label: 'Reports', icon: 'reports' },
  { id: 'audit', label: 'Trail logs', icon: 'audit' },
  { id: 'approvals', label: 'Requests', icon: 'approvals' },
  { id: 'access', label: 'Access control', icon: 'users' },
]
const pageTitle: Record<View, string> = { dashboard: 'Overview', items: 'Item catalogue', suppliers: 'Suppliers', restock: 'Receive stock', issue: 'Issue stock', reports: 'Stock reports', access: 'Create Member account', audit: 'Trail logs', approvals: 'Requests', expired: 'Expired Items', archived: 'Archived Records' }
const IDLE_SESSION_MS = 8 * 60 * 60 * 1000
const IDLE_SESSION_MESSAGE = 'Your session has expired due to inactivity. Please log in again.'
const LAST_ACTIVITY_KEY = 'adk-ims-last-activity'
const SESSION_EXPIRED_KEY = 'adk-ims-session-expired'
type ApiRequestInit = RequestInit & { background?: boolean }
const readClientValue = (key: string) => { try { return window.localStorage.getItem(key) } catch { return null } }
const writeClientValue = (key: string, value: string) => { try { window.localStorage.setItem(key, value) } catch {} }
const removeClientValue = (key: string) => { try { window.localStorage.removeItem(key) } catch {} }
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const fmtDate = (date: string | null | undefined) => {
  if (typeof date !== 'string' || !date.trim()) return '—'
  const value = date.trim()
  const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const parsed = dateOnly
    ? new Date(Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 12))
    : new Date(value)
  if (Number.isNaN(parsed.getTime())) return '—'
  if (dateOnly && (parsed.getUTCFullYear() !== Number(dateOnly[1]) || parsed.getUTCMonth() !== Number(dateOnly[2]) - 1 || parsed.getUTCDate() !== Number(dateOnly[3]))) return '—'
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: '2-digit', year: 'numeric' }).format(parsed).replaceAll('/', '-')
}
const normalizeItemName = (value:string) => value.toLocaleLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
function parseBulkExpiry(value:string):string|null {
  const text=value.trim()
  const iso=text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  const shortDate=text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2})$/)
  let year:number,month:number,day:number
  if(iso){year=Number(iso[1]);month=Number(iso[2]);day=Number(iso[3])}
  else if(shortDate){month=Number(shortDate[1]);day=Number(shortDate[2]);year=2000+Number(shortDate[3])}
  else {
    return null
  }
  const date=new Date(Date.UTC(year,month-1,day))
  if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return null
  return `${year.toString().padStart(4,'0')}-${month.toString().padStart(2,'0')}-${day.toString().padStart(2,'0')}`
}
function itemNameDistance(left:string,right:string) {
  const a=normalizeItemName(left),b=normalizeItemName(right)
  if(!a||!b)return 1
  const previous=Array.from({length:b.length+1},(_,index)=>index)
  for(let i=1;i<=a.length;i++){
    let diagonal=previous[0];previous[0]=i
    for(let j=1;j<=b.length;j++){const above=previous[j];previous[j]=Math.min(previous[j]+1,previous[j-1]+1,diagonal+(a[i-1]===b[j-1]?0:1));diagonal=above}
  }
  return previous[b.length]/Math.max(a.length,b.length)
}
function itemNameSimilarityDistance(left:string,right:string) {
  const normalizedLeft=normalizeItemName(left),normalizedRight=normalizeItemName(right)
  if(!normalizedLeft||!normalizedRight)return 1
  return Math.min(itemNameDistance(normalizedLeft,normalizedRight),itemNameDistance(normalizedLeft.replaceAll(' ',''),normalizedRight.replaceAll(' ','')))
}
function isCloseItemNameMatch(left:string,right:string) {
  const length=Math.max(normalizeItemName(left).replaceAll(' ','').length,normalizeItemName(right).replaceAll(' ','').length)
  const maxDistance=length<=5?1:2
  return itemNameSimilarityDistance(left,right)<=maxDistance/length
}

function App() {
  const isProductionEnvironment = __APP_ENVIRONMENT__ === 'production'
  const localBypassEnabled = import.meta.env.DEV && new URLSearchParams(window.location.search).get('local-test') === '1'
  const [theme, setTheme] = useState<'light'|'dark'>(()=>document.documentElement.dataset.theme==='dark'?'dark':'light')
  const [account, setAccount] = useState<Account | null>(null)
  const [setupRequired, setSetupRequired] = useState<boolean | null>(null)
  const [authReady, setAuthReady] = useState(localBypassEnabled)
  const apiFetch = async (input: RequestInfo | URL, init: ApiRequestInit = {}) => {
    const { background = false, ...requestInit } = init
    const headers = new Headers(requestInit.headers)
    if (!background && !localBypassEnabled) headers.set('X-Session-Activity', '1')
    if (localBypassEnabled) headers.set('X-Local-Test-Role', 'ADMIN')
    const response = await fetch(input, { ...requestInit, headers })
    if (response.status === 401 && account) {
      const result = await response.clone().json().catch(() => null) as { error?: { code?: string } } | null
      if (result?.error?.code === 'SESSION_EXPIRED') {
        writeClientValue(SESSION_EXPIRED_KEY, '1')
        setAccount(null)
        setAuthError(IDLE_SESSION_MESSAGE)
        setAuthReady(true)
      }
    }
    return response
  }
  const [authForm, setAuthForm] = useState({ displayName: '', email: '', password: '' })
  const [setupKey, setSetupKey] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [loginLockoutDeadline, setLoginLockoutDeadline] = useState(0)
  const [loginLockoutSeconds, setLoginLockoutSeconds] = useState(0)
  const [view, setView] = useState<View>('dashboard')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [data, setData] = useState<InventoryData>({ products: [], batches: [], movements: [], suppliers: [] })
  const [ready, setReady] = useState(false)
  const [loading, setLoading] = useState(true)
  const [message, setMessageText] = useState('')
  const [messageTone, setMessageTone] = useState<AlertModalTone>('success')
  const [transactionProcessing, setTransactionProcessing] = useState(false)
  const [transactionProcessingMessage, setTransactionProcessingMessage] = useState('Processing your request. Please wait...')
  const processingDialogRef = useRef<HTMLElement>(null)
  const [transactionAction,setTransactionAction]=useState<TransactionActionState|null>(null)
  const [adjustmentReason,setAdjustmentReason]=useState('')
  const [correctedQuantity,setCorrectedQuantity]=useState('')
  const [adjustmentHistory,setAdjustmentHistory]=useState<AdjustmentHistoryData|null>(null)
  const [adjustmentHistoryLoading,setAdjustmentHistoryLoading]=useState(false)
  const [adjustmentHistoryError,setAdjustmentHistoryError]=useState('')
  const adjustmentHistoryRequestId=useRef(0)
  const [confirmation, setConfirmation] = useState<{title:string;message:string;confirmLabel:string;tone?:AlertModalTone;onConfirm:()=>void}|null>(null)
  function setMessage(text:string) {
    const normalized=text.toLowerCase()
    const tone=normalized.includes('request submitted')||normalized.includes('submitted for admin review')||normalized.includes('waiting for review')||normalized.includes('new request')?'request'
      :normalized.includes('could not')||normalized.includes('failed')||normalized.includes('error')||normalized.includes('unavailable')||normalized.includes('declined')||normalized.includes('rejected')?'error'
      :normalized.includes('cannot')||normalized.includes('not enough')||normalized.includes('only ')||normalized.includes('enter ')||normalized.includes('select ')||normalized.includes('complete ')||normalized.includes('already exists')||normalized.includes('already uses')||normalized.includes('valid json')?'warning'
      :'success'
    setMessageTone(tone)
    setMessageText(text)
  }
  const [filter, setFilter] = useState('')
  const [reportDialog, setReportDialog] = useState<ReportDialogState | null>(null)
  const [locationInventoryDialog, setLocationInventoryDialog] = useState<LocationInventoryDialogState | null>(null)
  const locationInventoryOpen = locationInventoryDialog !== null
  const locationInventoryDialogRef = useRef<HTMLElement>(null)
  const locationInventoryCloseRef = useRef<HTMLButtonElement>(null)
  const locationInventoryReturnFocus = useRef<HTMLElement | null>(null)
  const [reportBusy, setReportBusy] = useState(false)
  const [productStatusFilter, setProductStatusFilter] = useState<'LOW_STOCK' | null>(null)
  const [days, setDays] = useState('15')
  const [expiredQuery, setExpiredQuery] = useState('')
  const [expiredFilter, setExpiredFilter] = useState<ExpiredFilter>('EXPIRED')
  const [disposalBatch, setDisposalBatch] = useState<Batch | null>(null)
  const [disposalForm, setDisposalForm] = useState({quantity:'',reason:'Expired',notes:'',date:today()})
  const [disposalBusy, setDisposalBusy] = useState(false)
  const [selectedExpiredBatch, setSelectedExpiredBatch] = useState<Batch | null>(null)
  const [disposals, setDisposals] = useState<{id:number;batchDbId:number;batchId:string;productId:number;itemName:string;itemCode:string;unit:string;brand:string;quantity:number;reason:string;notes:string;date:string;disposedBy:string;disposedAt:string}[]>([])
  const [issueItems, setIssueItems] = useState<{productId:string;quantity:string}[]>([{productId:'',quantity:''}])
  const [issueBulkText,setIssueBulkText]=useState('')
  const [issueBulkRows,setIssueBulkRows]=useState<BulkEntryRow[]|null>(null)
  const [issueParty, setIssueParty] = useState('')
  const [issueReference, setIssueReference] = useState('')
  const [receiptItems, setReceiptItems] = useState<{productId:string;quantity:string;expiry:string}[]>([{productId:'',quantity:'',expiry:''}])
  const [receiptBulkText,setReceiptBulkText]=useState('')
  const [receiptBulkRows,setReceiptBulkRows]=useState<BulkEntryRow[]|null>(null)
  const [scanTarget, setScanTarget] = useState<ScanTarget | null>(null)
  const [scanError, setScanError] = useState('')
  const [scanStarting, setScanStarting] = useState(false)
  const [scanActive, setScanActive] = useState(false)
  const scanVideo = useRef<HTMLVideoElement>(null)
  const scannerControls = useRef<IScannerControls | null>(null)
  const scanGeneration = useRef(0)
  const scanHandledGeneration = useRef<number | null>(null)
  const receiptQuantityInputs = useRef(new Map<number, HTMLInputElement>())
  const issueQuantityInputs = useRef(new Map<number, HTMLInputElement>())
  const [supplierBatch, setSupplierBatch] = useState('')
  const [receiveParty, setReceiveParty] = useState('')
  const [receiveSupplier, setReceiveSupplier] = useState('')
  const [receiptReference, setReceiptReference] = useState('')
  const [supplierForm, setSupplierForm] = useState({ name: '', contactPerson: '', contactNumber: '' })
  const [itemForm, setItemForm] = useState({ code: '', name: '', unit: '', brand: '', minimum: '0', storeLocation: '', openingBalance: '0' })
  const [editingItemId, setEditingItemId] = useState<number | null>(null)
  const [deletingItemId,setDeletingItemId]=useState<number|null>(null)
  const [itemDialogOpen, setItemDialogOpen] = useState(false)
  const itemDialogRef = useRef<HTMLElement>(null)
  const itemDialogCloseRef = useRef<HTMLButtonElement>(null)
  const itemDialogReturnFocus = useRef<HTMLElement | null>(null)
  const closeItemDialogRef = useRef<() => void>(() => {})
  const [itemCodeStatus, setItemCodeStatus] = useState<'idle'|'checking'|'available'|'duplicate'|'error'>('idle')
  const itemCodeCheckGeneration = useRef(0)
  const [memberForm, setMemberForm] = useState({ displayName: '', email: '', password: '' })
  const [members, setMembers] = useState<{id:number;displayName:string;email:string;active:boolean;archivedAt:string|null;createdAt:string}[]>([])
  const [archivedRecords,setArchivedRecords]=useState<ArchivedRecord[]>([])
  const [archivedLoading,setArchivedLoading]=useState(false)
  const [archivedError,setArchivedError]=useState('')
  const [archivedQuery,setArchivedQuery]=useState('')
  const [archivedTypeFilter,setArchivedTypeFilter]=useState<'ALL'|'ITEM'|'MEMBER'>('ALL')
  const [archivedSort,setArchivedSort]=useState<'NEWEST'|'OLDEST'|'NAME'>('NEWEST')
  const [restoringRecord,setRestoringRecord]=useState<string|null>(null)
  const [pinnedProductIds,setPinnedProductIds]=useState<Set<number>>(()=>new Set())
  const [pinnedItemsLoading,setPinnedItemsLoading]=useState(false)
  const [pinnedItemsError,setPinnedItemsError]=useState('')
  const [pinningItemIds,setPinningItemIds]=useState<Set<number>>(()=>new Set())
  const pinnedItemsRequestId=useRef(0)
  const [auditEvents, setAuditEvents] = useState<{id:number;actorName:string;eventType:string;targetType:string;targetId:number|null;summary:string;createdAt:string}[]>([])
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditError, setAuditError] = useState('')
  const [memberBusy, setMemberBusy] = useState(false)
  const [requests, setRequests] = useState<{id:number;requesterName:string;type:string;status:string;revision:number;payload:Record<string,unknown>;itemName:string|null;itemCode:string|null;itemUnit:string|null;submittedAt:string;reviewerName:string|null;decision:string|null;note:string|null;decisionAt:string|null}[]>([])
  const [selectedRequestIds, setSelectedRequestIds] = useState<Set<number>>(() => new Set())
  const [bulkDecisionBusy, setBulkDecisionBusy] = useState(false)
  const bulkDecisionLock = useRef(false)
  const submissionLocks = useRef(new Set<string>())
  const submissionKeys = useRef(new Map<string, { fingerprint: string; key: string }>())
  const [submitting, setSubmitting] = useState<Record<string, boolean>>({})
  const [decidingRequest, setDecidingRequest] = useState<number | null>(null)
  const decidingRequestRef = useRef<number | null>(null)
  const requestSnapshot = useRef<{accountId:number;requests:typeof requests}|null>(null)
  const notificationAudio = useRef<AudioContext|null>(null)
  const scanAudio = useRef<HTMLAudioElement|null>(null)
  const [receiptReview, setReceiptReview] = useState<{supplier:string;receivedFrom:string;supplierBatch:string;receivingReference:string;batches:string[];lines:{name:string;code:string;unit:string;quantity:number;expiry:string}[]}|null>(null)

  function toggleTheme() {
    const nextTheme=theme==='dark'?'light':'dark'
    document.documentElement.dataset.theme=nextTheme
    try{window.localStorage.setItem('adk-ims-theme',nextTheme)}catch{}
    setTheme(nextTheme)
  }

  function beginSubmission(form:string) {
    if(submissionLocks.current.has(form))return false
    submissionLocks.current.add(form)
    setSubmitting(current=>({...current,[form]:true}))
    return true
  }
  function endSubmission(form:string) {
    submissionLocks.current.delete(form)
    setSubmitting(current=>({...current,[form]:false}))
  }
  function submissionKey(form:string,payload:unknown) {
    const fingerprint=JSON.stringify(payload),previous=submissionKeys.current.get(form)
    if(previous?.fingerprint===fingerprint)return previous.key
    const key=crypto.randomUUID()
    submissionKeys.current.set(form,{fingerprint,key})
    return key
  }
  function completeSubmission(form:string) { submissionKeys.current.delete(form) }
  function transactionTimeoutSignal() { return AbortSignal.timeout(120_000) }
  function transactionErrorMessage(error:unknown,fallback:string) {
    return error instanceof DOMException && error.name==='TimeoutError'
      ? 'The request timed out before its result could be confirmed. Check the transaction history before retrying.'
      : error instanceof Error ? error.message : fallback
  }
  function openTransactionAction(mode:TransactionActionState['mode'],movement:Movement) {
    const requestId=++adjustmentHistoryRequestId.current
    const selected={mode,movement}
    setTransactionAction(selected)
    setAdjustmentReason('')
    setCorrectedQuantity(String(movement.effectiveQuantity))
    setAdjustmentHistory(null)
    setAdjustmentHistoryError('')
    setAdjustmentHistoryLoading(mode==='HISTORY'||mode==='REVERSAL')
    if(mode==='HISTORY'||mode==='REVERSAL')void loadAdjustmentHistory(movement,requestId)
  }
  async function loadAdjustmentHistory(movement:Movement,requestId:number) {
    try{
      const transactionId=movement.linkedSourceTransactionId??movement.transactionId
      const response=await apiFetch(`/api/transactions/${transactionId}/adjustment-history`)
      const result=await response.json() as AdjustmentHistoryData|{error?:{message?:string}}
      if(!response.ok)throw new Error('error'in result?result.error?.message??'Could not load adjustment history.':'Could not load adjustment history.')
      if(requestId!==adjustmentHistoryRequestId.current)return
      setAdjustmentHistory(result as AdjustmentHistoryData)
    }catch(error){if(requestId===adjustmentHistoryRequestId.current){const message=error instanceof Error?error.message:'Could not load adjustment history.';setAdjustmentHistoryError(message);setMessage(message)}}
    finally{if(requestId===adjustmentHistoryRequestId.current)setAdjustmentHistoryLoading(false)}
  }
  async function submitTransactionAdjustment(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!transactionAction||transactionAction.mode==='HISTORY'||account?.role!=='ADMIN')return
    const reason=adjustmentReason.trim()
    const quantity=Number(correctedQuantity)
    if(reason.length<5){setMessage('Enter a reason with at least 5 characters.');return}
    if(transactionAction.mode==='CORRECTION'&&(!Number.isSafeInteger(quantity)||quantity<0)){setMessage('Enter a whole-number corrected quantity.');return}
    const sourceTransactionId=transactionAction.movement.linkedSourceTransactionId??transactionAction.movement.transactionId
    const payload=transactionAction.mode==='CORRECTION'?{movementId:transactionAction.movement.id,correctedQuantity:quantity,reason}:{reason}
    if(!beginSubmission('stockAdjustment'))return
    const idempotencyKey=submissionKey('stockAdjustment',{sourceTransactionId,mode:transactionAction.mode,...payload})
    setTransactionProcessingMessage('Processing transaction. Please wait...')
    setTransactionProcessing(true)
    try{
      const endpoint=transactionAction.mode==='CORRECTION'?`/api/transactions/${sourceTransactionId}/corrections`:`/api/transactions/${sourceTransactionId}/reversal`
      const response=await apiFetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...payload,idempotencyKey}),signal:transactionTimeoutSignal()})
      const result=await response.json() as {error?:{message?:string};reference?:string}
      if(!response.ok)throw new Error(result.error?.message??'The transaction adjustment could not be saved.')
      completeSubmission('stockAdjustment')
      setTransactionAction(null)
      setAdjustmentReason('')
      const refreshed=await loadInventory()
      const reference=result.reference?` (${result.reference})`:''
      setMessage(transactionAction.mode==='CORRECTION'?`Correction saved${reference}.${refreshed?' Inventory and transaction history were refreshed.':' Refresh inventory to see the updated balances.'}`:`Transaction reversed${reference}.${refreshed?' Inventory and transaction history were refreshed.':' Refresh inventory to see the updated balances.'}`)
    }catch(error){setMessage(transactionErrorMessage(error,'The adjustment could not be confirmed. Check transaction history before retrying.'))}
    finally{setTransactionProcessing(false);endSubmission('stockAdjustment')}
  }

  useEffect(() => {
    if (!transactionProcessing) return
    const previousOverflow = document.body.style.overflow
    const inertStates = Array.from(document.body.children).map(element => ({
      element: element as HTMLElement,
      inert: (element as HTMLElement).inert,
    })).filter(({ element }) => !element.classList.contains('transaction-processing-backdrop'))
    for (const { element } of inertStates) element.inert = true
    document.body.style.overflow = 'hidden'
    processingDialogRef.current?.focus()

    const blockInput = (event: Event) => {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    const blockKeyboard = (event: KeyboardEvent) => {
      blockInput(event)
      processingDialogRef.current?.focus()
    }
    document.addEventListener('keydown', blockKeyboard, true)
    document.addEventListener('keyup', blockInput, true)
    document.addEventListener('wheel', blockInput, { capture: true, passive: false })
    document.addEventListener('touchmove', blockInput, { capture: true, passive: false })
    return () => {
      document.removeEventListener('keydown', blockKeyboard, true)
      document.removeEventListener('keyup', blockInput, true)
      document.removeEventListener('wheel', blockInput, true)
      document.removeEventListener('touchmove', blockInput, true)
      for (const { element, inert } of inertStates) element.inert = inert
      document.body.style.overflow = previousOverflow
    }
  }, [transactionProcessing])

  function playScanSound() {
    try {
      const audio = scanAudio.current ?? new Audio('/sound/barcodesound.mp3')
      scanAudio.current = audio
      audio.currentTime = 0
      void audio.play().catch(() => {
        // Audio is optional; scanning must still succeed if the browser blocks sound.
      })
    } catch {
      // Audio is optional; scanning must still succeed if the browser blocks it.
    }
  }

  function prepareScanSound() {
    try {
      const audio = scanAudio.current ?? new Audio('/sound/barcodesound.mp3')
      scanAudio.current = audio
      audio.preload = 'auto'
      void audio.play().then(() => {
        audio.pause()
        audio.currentTime = 0
      }).catch(() => {
        // The actual scan will retry playback after the camera returns a barcode.
      })
    } catch {
      // Audio is optional; scanning must still work if the browser blocks sound.
    }
  }

  async function loadInventory(options: { background?: boolean } = {}) {
    const background = options.background === true
    if (!background) setLoading(true)
    try {
      const response = await apiFetch('/api/inventory', { background })
      if (!response.ok) throw new Error('Inventory service returned an error.')
      setData(await response.json() as InventoryData)
      setReady(true)
      return true
    } catch (error) {
      if (!background) {
        setMessage(error instanceof Error ? error.message : 'Could not load local inventory.')
        setReady(false)
      }
      return false
    } finally { if (!background) setLoading(false) }
  }
  async function checkItemCode(code: string): Promise<boolean | null> {
    const normalized = code.trim()
    const generation = ++itemCodeCheckGeneration.current
    if (!normalized) {
      setItemCodeStatus('idle')
      return false
    }
    setItemCodeStatus('checking')
    try {
      const response = await apiFetch(`/api/items/code-check?code=${encodeURIComponent(normalized)}`)
      const result = await response.json() as { exists?: boolean; error?: { message?: string } }
      if (!response.ok) throw new Error(result.error?.message ?? 'Could not check item ID.')
      if (generation !== itemCodeCheckGeneration.current) return null
      setItemCodeStatus(result.exists ? 'duplicate' : 'available')
      return result.exists === true
    } catch {
      if (generation === itemCodeCheckGeneration.current) {
        const exists = data.products.some(product => product.code.trim().toLowerCase() === normalized.toLowerCase())
        setItemCodeStatus(exists ? 'duplicate' : 'error')
        return exists ? true : null
      }
      return null
    }
  }
  async function loadRequests({notify=true,background=false}:{notify?:boolean;background?:boolean}={}) {
    const response=await apiFetch('/api/requests',{background});const result=await response.json() as {requests?:typeof requests;error?:{message?:string}}
    if(!response.ok)throw new Error(result.error?.message??'Could not load requests.')
    const next=result.requests??[],snapshot=requestSnapshot.current
    if(notify&&snapshot&&snapshot.accountId===account?.id&&account){
      const previousById=new Map(snapshot.requests.map(request=>[request.id,request]))
      const incoming=next.filter(request=>!previousById.has(request.id))
      const reviewed=next.filter(request=>{const previous=previousById.get(request.id);return previous?.status==='PENDING'&&request.status!=='PENDING'})
      if(incoming.length&&account.role==='ADMIN'){
        const description=incoming.length===1?`New ${incoming[0].type.toLowerCase()} request from ${incoming[0].requesterName}.`:`${incoming.length} new requests are waiting for review.`
        setMessage(description)
        if('Notification'in window&&Notification.permission==='granted')new Notification('Stockroom request received',{body:description})
        try{const AudioContextClass=window.AudioContext;if(AudioContextClass){const audio=notificationAudio.current??new AudioContextClass();notificationAudio.current=audio;if(audio.state==='suspended')void audio.resume();const oscillator=audio.createOscillator(),gain=audio.createGain();oscillator.connect(gain);gain.connect(audio.destination);oscillator.type='sine';oscillator.frequency.value=880;gain.gain.setValueAtTime(0.0001,audio.currentTime);gain.gain.exponentialRampToValueAtTime(0.12,audio.currentTime+0.02);gain.gain.exponentialRampToValueAtTime(0.0001,audio.currentTime+0.35);oscillator.start();oscillator.stop(audio.currentTime+0.36)} }catch{}
      }else if(reviewed.length&&account.role==='MEMBER')setMessage(reviewed.length===1?`Your ${reviewed[0].type.toLowerCase()} request was ${reviewed[0].status.toLowerCase()}.`:`${reviewed.length} of your requests were reviewed.`)
    }
    requestSnapshot.current={accountId:account?.id??0,requests:next};setRequests(next)
  }
  async function submitRequest(type:'ITEM'|'SUPPLIER'|'RECEIPT'|'ISSUE',payload:Record<string,unknown>,idempotencyKey:string) { const response=await apiFetch('/api/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,...payload,idempotencyKey})});const result=await response.json() as {error?:{message?:string}};if(!response.ok)throw new Error(result.error?.message??'Request could not be submitted.');await loadRequests() }
  async function decideRequest(id:number,decision:'APPROVE'|'DECLINE') {
    if (decidingRequestRef.current === id) return
    decidingRequestRef.current = id
    setDecidingRequest(id)
    try {
      const response=await apiFetch('/api/requests/'+id+'/decision',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({decision})})
      const result=await response.json() as {error?:{message?:string;code?:string}}
      if(!response.ok) {
        if (result.error?.code === 'REQUEST_NOT_PENDING') {
          await loadRequests()
          setMessage('This request was already reviewed.')
          return
        }
        throw new Error(result.error?.message??'Request decision failed.')
      }
      await Promise.all([loadRequests(),loadInventory()])
      setMessage('Request '+decision.toLowerCase()+'d.')
    } finally {
      decidingRequestRef.current = null
      setDecidingRequest(null)
    }
  }
  function toggleRequestSelection(id:number) {
    setSelectedRequestIds(current=>{
      const next=new Set(current)
      if(next.has(id))next.delete(id);else next.add(id)
      return next
    })
  }
  const pendingRequests = requests.filter(request=>request.status==='PENDING')
  const selectedPendingRequests = pendingRequests.filter(request=>selectedRequestIds.has(request.id))
  const allPendingSelected = pendingRequests.length>0&&pendingRequests.every(request=>selectedRequestIds.has(request.id))
  function toggleAllPendingRequests() {
    setSelectedRequestIds(current=>{
      const next=new Set(current)
      if(allPendingSelected)pendingRequests.forEach(request=>next.delete(request.id))
      else pendingRequests.forEach(request=>next.add(request.id))
      return next
    })
  }
  function confirmBulkDecision(decision:'APPROVE'|'DECLINE') {
    const targets=selectedPendingRequests
    if(!targets.length||bulkDecisionLock.current)return
    const action=decision==='APPROVE'?'approve':'reject'
    setConfirmation({title:`${decision==='APPROVE'?'Approve':'Reject'} ${targets.length} requests?`,message:`This will ${action} the ${targets.length} selected pending request${targets.length===1?'':'s'}. Each request will be processed separately; other requests can still succeed if one fails.`,confirmLabel:`${decision==='APPROVE'?'Approve':'Reject'} ${targets.length}`,onConfirm:()=>{
      setConfirmation(null)
      void processBulkDecision(targets,decision)
    }})
  }
  async function processBulkDecision(targets:typeof requests,decision:'APPROVE'|'DECLINE') {
    if(bulkDecisionLock.current)return
    bulkDecisionLock.current=true
    setBulkDecisionBusy(true)
    setMessage('')
    let succeeded=0
    const failures:{request:typeof requests[number];reason:string}[]=[]
    try{
      for(const request of targets){
        try{
          const response=await apiFetch(`/api/requests/${request.id}/decision`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({decision})})
          const result=await response.json() as {error?:{message?:string}}
          if(!response.ok)throw new Error(result.error?.message??'Request decision failed.')
          succeeded++
        }catch(error){failures.push({request,reason:error instanceof Error?error.message:'Could not connect to the request service.'})}
      }
      setSelectedRequestIds(current=>{
        const next=new Set(current)
        targets.filter(request=>!failures.some(failure=>failure.request.id===request.id)).forEach(request=>next.delete(request.id))
        return next
      })
      try{await Promise.all([loadRequests(),...(decision==='APPROVE'?[loadInventory()]:[])])}
      catch(error){failures.push({request:targets[0],reason:`Decision results were saved, but the page could not refresh: ${error instanceof Error?error.message:'refresh failed'}`})}
      const summary=`${succeeded} of ${targets.length} request${targets.length===1?'':'s'} ${decision==='APPROVE'?'approved':'rejected'}.${failures.length?` ${failures.length} failed: ${failures.map(({request,reason})=>`#${request.id} (${request.requesterName}): ${reason}`).join('; ')}`:''}`
      setMessage(summary)
    }finally{
      bulkDecisionLock.current=false
      setBulkDecisionBusy(false)
    }
  }
  useEffect(() => {
    if (localBypassEnabled) {
      let active = true
      void fetch('/api/auth/me', { headers: { 'X-Local-Test-Role': 'ADMIN' } }).then(async response => {
        if (!response.ok) throw new Error('Local test access is unavailable.')
        const result = await response.json() as { account: Account }
        if (active) setAccount(result.account)
      }).catch(error => {
        if (active) setAuthError(error instanceof Error ? error.message : 'Could not connect to local test access.')
      })
      return () => { active = false }
    }
    void (async () => {
      try {
        const [status, me] = await Promise.all([fetch('/api/auth/setup-status'), fetch('/api/auth/me', { headers: { 'X-Session-Activity': '1' } })])
        const setup = await status.json() as { setupRequired: boolean }
        setSetupRequired(setup.setupRequired)
        if (me.ok) {
          setAccount((await me.json() as { account: Account }).account)
          writeClientValue(LAST_ACTIVITY_KEY, String(Date.now()))
          removeClientValue(SESSION_EXPIRED_KEY)
        }
        else {
          const result = await me.json() as { error?: { code?: string } }
          const lastActivity = Number(readClientValue(LAST_ACTIVITY_KEY))
          const inactivityElapsed = Number.isFinite(lastActivity) && lastActivity > 0 && Date.now() - lastActivity >= IDLE_SESSION_MS
          if (result.error?.code === 'SESSION_EXPIRED' || readClientValue(SESSION_EXPIRED_KEY) === '1' || inactivityElapsed) setAuthError(IDLE_SESSION_MESSAGE)
        }
      } catch { setAuthError('Could not connect to the local account service.') }
      finally { setAuthReady(true) }
    })()
  }, [localBypassEnabled])
  useEffect(() => {
    if (!loginLockoutDeadline) return
    const updateCountdown = () => {
      const remaining = Math.max(0, Math.ceil((loginLockoutDeadline - Date.now()) / 1000))
      setLoginLockoutSeconds(remaining)
      if (remaining === 0) setLoginLockoutDeadline(0)
    }
    const timer = window.setInterval(updateCountdown, 1000)
    return () => window.clearInterval(timer)
  }, [loginLockoutDeadline])
  useEffect(() => {
    if (!account || localBypassEnabled) return
    let lastActivity = Number(readClientValue(LAST_ACTIVITY_KEY))
    if (!Number.isFinite(lastActivity) || lastActivity <= 0) {
      lastActivity = Date.now()
      writeClientValue(LAST_ACTIVITY_KEY, String(lastActivity))
    }
    let logoutTimer = 0
    let touchTimer = 0
    const activityChannel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('adk-ims-session-activity')
    const latestActivity = () => {
      const shared = Number(readClientValue(LAST_ACTIVITY_KEY))
      if (Number.isFinite(shared) && shared > lastActivity) lastActivity = shared
      return lastActivity
    }
    const expireIfIdle = () => {
      const remaining = latestActivity() + IDLE_SESSION_MS - Date.now()
      if (remaining > 0) {
        logoutTimer = window.setTimeout(expireIfIdle, remaining)
        return
      }
      writeClientValue(SESSION_EXPIRED_KEY, '1')
      activityChannel?.postMessage({ type: 'expired' })
      setAccount(null)
      setAuthError(IDLE_SESSION_MESSAGE)
      setAuthReady(true)
      void fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined)
    }
    const scheduleLogout = () => {
      window.clearTimeout(logoutTimer)
      logoutTimer = window.setTimeout(expireIfIdle, Math.max(0, latestActivity() + IDLE_SESSION_MS - Date.now()))
    }
    const onUserActivity = () => {
      lastActivity = Date.now()
      writeClientValue(LAST_ACTIVITY_KEY, String(lastActivity))
      activityChannel?.postMessage({ type: 'activity', timestamp: lastActivity })
      scheduleLogout()
      window.clearTimeout(touchTimer)
      touchTimer = window.setTimeout(() => {
        void fetch('/api/auth/activity', { method: 'POST', headers: { 'X-Session-Activity': '1' } }).then(async response => {
          if (response.status !== 401) return
          const result = await response.json().catch(() => null) as { error?: { code?: string } } | null
          if (result?.error?.code === 'SESSION_EXPIRED') {
            writeClientValue(SESSION_EXPIRED_KEY, '1')
            setAccount(null)
            setAuthError(IDLE_SESSION_MESSAGE)
            setAuthReady(true)
          }
        }).catch(() => undefined)
      }, 1000)
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === LAST_ACTIVITY_KEY && event.newValue) {
        const shared = Number(event.newValue)
        if (Number.isFinite(shared) && shared > lastActivity) {
          lastActivity = shared
          scheduleLogout()
        }
      } else if (event.key === SESSION_EXPIRED_KEY && event.newValue === '1') {
        setAccount(null)
        setAuthError(IDLE_SESSION_MESSAGE)
        setAuthReady(true)
      }
    }
    const onBroadcast = (event: MessageEvent<{ type?: string; timestamp?: number }>) => {
      if (event.data.type === 'activity' && Number.isFinite(event.data.timestamp) && (event.data.timestamp ?? 0) > lastActivity) {
        lastActivity = event.data.timestamp ?? lastActivity
        scheduleLogout()
      } else if (event.data.type === 'expired') {
        setAccount(null)
        setAuthError(IDLE_SESSION_MESSAGE)
        setAuthReady(true)
      }
    }
    const onVisibilityChange = () => { if (document.visibilityState === 'visible') expireIfIdle() }
    const activityEvents: (keyof DocumentEventMap)[] = ['pointerdown', 'keydown', 'input', 'touchstart']
    activityEvents.forEach(event => document.addEventListener(event, onUserActivity, true))
    window.addEventListener('storage', onStorage)
    activityChannel?.addEventListener('message', onBroadcast)
    document.addEventListener('visibilitychange', onVisibilityChange)
    scheduleLogout()
    return () => {
      window.clearTimeout(logoutTimer)
      window.clearTimeout(touchTimer)
      activityEvents.forEach(event => document.removeEventListener(event, onUserActivity, true))
      window.removeEventListener('storage', onStorage)
      activityChannel?.removeEventListener('message', onBroadcast)
      activityChannel?.close()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [account, localBypassEnabled])
  useEffect(() => () => {
    scanGeneration.current += 1
    scannerControls.current?.stop()
    scannerControls.current = null
    const video = scanVideo.current
    if (video?.srcObject instanceof MediaStream) {
      video.srcObject.getTracks().forEach(track => track.stop())
      video.srcObject = null
    }
    setScanActive(false)
  }, [])
  useEffect(() => {
    if (scanTarget) {
      scanHandledGeneration.current = null
      void startScanner()
    }
  }, [scanTarget])
  function stopScannerCamera() {
    scannerControls.current?.stop()
    scannerControls.current = null
    const video = scanVideo.current
    if (video?.srcObject instanceof MediaStream) {
      video.srcObject.getTracks().forEach(track => track.stop())
      video.srcObject = null
    }
    setScanActive(false)
  }
  function closeScanner() {
    scanGeneration.current += 1
    stopScannerCamera()
    setScanTarget(null)
    setScanError('')
    setScanStarting(false)
  }
  function addItemFromScanner() {
    const match = scanError.match(/No item matches barcode ?([^?]+)?/)
    if (!match) return
    const barcode = match[1]
    closeScanner()
    setItemForm(form => ({ ...form, code: barcode }))
    setView('items')
    setProductStatusFilter(null)
    setEditingItemId(null)
    openItemDialog()
  }
  async function startScanner() {
    const video = scanVideo.current
    if (!video || !scanTarget) return
    const generation = ++scanGeneration.current
    const isNewItemScan = scanTarget.type === 'new-item'
    setScanError('')
    setScanStarting(true)
    try {
      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
        import('@zxing/browser'),
        import('@zxing/library'),
      ])
      const hints = new Map<number, unknown>([
        [DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.ITF,
          BarcodeFormat.CODABAR,
        ]],
        [DecodeHintType.TRY_HARDER, true],
      ])
      const reader = new BrowserMultiFormatReader(hints, {
        delayBetweenScanAttempts: 100,
        delayBetweenScanSuccess: 100,
      })
      const videoConstraints = {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
        focusMode: 'continuous',
      } as MediaTrackConstraints & { focusMode: string }
      const controls = await reader.decodeFromConstraints({ audio: false, video: videoConstraints }, video, (result, _error, activeControls) => {
        if (!result || generation !== scanGeneration.current || scanHandledGeneration.current === generation) return
        const scannedCode = result.getText().trim()
        if (isNewItemScan) {
          scanHandledGeneration.current = generation
          playScanSound()
          activeControls?.stop()
          scannerControls.current?.stop()
          scannerControls.current = null
          setScanActive(false)
          setItemForm(form => ({ ...form, code: scannedCode }))
          void checkItemCode(scannedCode)
          closeScanner()
          return
        }
        const matches = data.products.filter(product => product.code.trim().toLocaleLowerCase() === scannedCode.toLocaleLowerCase())
        if (matches.length !== 1) {
          scanHandledGeneration.current = generation
          playScanSound()
          if (matches.length) {
            activeControls?.stop()
            closeScanner()
            setScanError(`More than one item uses code ${scannedCode}. Use manual selection until the codes are unique.`)
          } else {
            setScanError(`No item matches barcode ${scannedCode}. Try again or select the item manually.`)
          }
          return
        }
        scanHandledGeneration.current = generation
        playScanSound()
        if (scanTarget.type === 'issue') {
          setIssueItems(rows => rows.map((row, index) => index === 0 ? { ...row, productId: String(matches[0].id) } : row))
        } else {
          setReceiptItems(rows => rows.map((row, index) => index === scanTarget.lineIndex ? { ...row, productId: String(matches[0].id) } : row))
        }
        activeControls?.stop()
        closeScanner()
        requestAnimationFrame(() => {
          const quantityInput = scanTarget.type === 'issue'
            ? issueQuantityInputs.current.get(0)
            : receiptQuantityInputs.current.get(scanTarget.lineIndex)
          quantityInput?.focus()
        })
        setMessage(`Selected ${matches[0].name} (${matches[0].code}).`)
      })
      if (generation !== scanGeneration.current) controls.stop()
      else {
        scannerControls.current = controls
        setScanActive(true)
        try {
          const track = video.srcObject instanceof MediaStream ? video.srcObject.getVideoTracks()[0] : undefined
          const capabilities = track?.getCapabilities() as (MediaTrackCapabilities & { zoom?: { min: number; max: number } }) | undefined
          if (track && capabilities?.zoom && capabilities.zoom.max > 1) {
            const zoom = Math.min(capabilities.zoom.max, Math.max(capabilities.zoom.min, 1.5))
            await track.applyConstraints({ advanced: [{ zoom } as MediaTrackConstraintSet] })
          }
        } catch {
          // Continuous focus and zoom are optional; continue scanning without them.
        }
      }
    } catch {
      if (generation === scanGeneration.current) {
        setScanActive(false)
        setScanError('Could not start barcode scanning. Check camera permission or use manual item selection.')
      }
    } finally {
      if (generation === scanGeneration.current) setScanStarting(false)
    }
  }
  useEffect(() => {
    pinnedItemsRequestId.current+=1
    setPinningItemIds(new Set())
    if(!account){setPinnedProductIds(new Set());setPinnedItemsLoading(false);setPinnedItemsError('');return}
    void loadInventory()
    if(account.role==='ADMIN'){void loadArchivedRecords();setPinnedProductIds(new Set());setPinnedItemsLoading(false);setPinnedItemsError('')}
    else{setPinnedProductIds(new Set());void loadPinnedItems()}
  }, [account])
  useEffect(() => {
    if(!account)return
    let active=true
    const refresh=()=>{if(active&&document.visibilityState==='visible'){void loadRequests({background:true}).catch(error=>setMessage(error instanceof Error?error.message:'Could not load requests.'));if(account.role==='MEMBER')void loadInventory({background:true})}}
    void loadRequests({notify:false,background:true}).catch(error=>setMessage(error instanceof Error?error.message:'Could not load requests.'))
    const timer=window.setInterval(refresh,account.role==='MEMBER'?60*1000:5*60*1000)
    document.addEventListener('visibilitychange',refresh)
    return()=>{active=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[account])
  useEffect(() => {
    if (!mobileMenuOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false)
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [mobileMenuOpen])
  const closeMessage = () => setMessageText('')
  const totals = data.products
  // Inventory lookups are used repeatedly while filtering movements, batches,
  // and location summaries. Build indexes once per inventory refresh instead
  // of repeatedly scanning the full arrays during every render.
  const { productsById, batchesByProductId } = useMemo(() => {
    const productsById = new Map(data.products.map(product => [product.id, product]))
    const batchesByProductId = new Map<number, Batch[]>()
    for (const batch of data.batches) {
      const productBatches = batchesByProductId.get(batch.productId)
      if (productBatches) productBatches.push(batch)
      else batchesByProductId.set(batch.productId, [batch])
    }
    return { productsById, batchesByProductId }
  }, [data.products, data.batches])
  const getProduct = (id: number) => productsById.get(id)
  const getProductBatches = (id: number) => batchesByProductId.get(id) ?? []
  const pendingRequestCount = requests.filter(request => request.status === 'PENDING').length

  async function submitAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loginLockoutDeadline > Date.now()) return
    setAuthBusy(true); setAuthError('')
    try {
      const response = await apiFetch(setupRequired ? '/api/auth/setup' : '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(setupRequired ? { 'X-Admin-Setup-Key': setupKey } : {}) }, body: JSON.stringify(authForm) })
      const result = await response.json() as { account?: Account; error?: { code?: string; message?: string }; retryAfterSeconds?: number }
      if (response.status === 429 && result.error?.code === 'LOGIN_LOCKED') {
        const retryAfter = Math.max(1, result.retryAfterSeconds ?? 60)
        setAuthError(result.error.message ?? 'Too many failed login attempts. Please try again in 60 seconds.')
        setLoginLockoutSeconds(retryAfter)
        setLoginLockoutDeadline(Date.now() + retryAfter * 1000)
        return
      }
      if (!response.ok || !result.account) throw new Error(result.error?.message ?? 'Could not sign in.')
      setAccount(result.account); setSetupRequired(false); setAuthForm({ displayName: '', email: '', password: '' }); setSetupKey(''); setLoginLockoutSeconds(0); setLoginLockoutDeadline(0); writeClientValue(LAST_ACTIVITY_KEY, String(Date.now())); removeClientValue(SESSION_EXPIRED_KEY)
    } catch (error) { setAuthError(error instanceof Error ? error.message : 'Could not sign in.') }
    finally { setAuthBusy(false) }
  }

  // Keep hooks below unconditional while presenting the auth screen until a
  // session exists.

  const authScreen = !authReady
    ? <main className="auth-shell"><section className="auth-card"><div className="brand-mark">S<span>+</span></div><p>{localBypassEnabled ? 'Connecting to local test access...' : 'Connecting to the local account service...'}</p>{authError && <div className="auth-error" role="alert">{authError}</div>}</section></main>
    : !account
      ? <main className="auth-shell"><section className="auth-card"><div className="brand-mark">S<span>+</span></div><p className="auth-kicker">STOCKROOM - ADK IMS</p><h1>{setupRequired ? 'Set up your Admin account' : 'Sign in to Stockroom'}</h1><p>{setupRequired ? 'Create the first Admin account for this production database.' : 'Sign in to access ADK IMS inventory.'}</p>{authError && <div className="auth-error" role="alert">{authError}{loginLockoutSeconds>0&&<span className="login-lockout-countdown" aria-live="polite"> Time remaining: {loginLockoutSeconds} seconds.</span>}</div>}<form className="auth-form" onSubmit={submitAuth}>{setupRequired && <><label className="field"><span>One-time setup key</span><input type="password" autoComplete="off" required value={setupKey} onChange={e=>setSetupKey(e.target.value)}/></label><label className="field"><span>Display name</span><input autoComplete="name" required maxLength={120} value={authForm.displayName} onChange={e=>setAuthForm({...authForm,displayName:e.target.value})}/></label></>}<label className="field"><span>Email</span><input type="email" autoComplete="email" required maxLength={254} value={authForm.email} onChange={e=>setAuthForm({...authForm,email:e.target.value})}/></label><label className="field"><span>Password {setupRequired && '(6-128 characters)'}</span><input type="password" autoComplete={setupRequired?'new-password':'current-password'} required minLength={setupRequired?6:1} maxLength={128} value={authForm.password} onChange={e=>setAuthForm({...authForm,password:e.target.value})}/></label><button className="button primary auth-submit" disabled={authBusy||loginLockoutSeconds>0}>{authBusy?'Please wait...':loginLockoutSeconds>0?`Try again in ${loginLockoutSeconds}s`:setupRequired?'Create Admin account':'Sign in'}</button></form><p className="auth-safety">Your setup key is temporary. Never reuse your Admin password elsewhere.</p></section></main>
      : null

  const lowStock = totals.filter((item) => item.quantity <= item.minimum)
  const expiryCutoff = new Date(new Date(`${today()}T12:00:00Z`).getTime() + 86400000 * Number(days)).toISOString().slice(0, 10)
  const expiring = data.batches.filter((batch) => batch.quantity > 0 && batch.expiry && batch.expiry >= today() && batch.expiry <= expiryCutoff).sort((a, b) => a.expiry.localeCompare(b.expiry))
  const expiringSoonCount = expiring.length
  const expiredCount = data.batches.filter(batch => batch.quantity > 0 && batch.expiry && batch.expiry < today()).length
  const disposedByBatch = new Map<number, number>()
  for (const disposal of disposals) disposedByBatch.set(disposal.batchDbId, (disposedByBatch.get(disposal.batchDbId) ?? 0) + disposal.quantity)
  const filteredExpiredBatches = data.batches.filter(batch => {
    const isExpired = Boolean(batch.expiry && batch.expiry < today())
    return expiredFilter === 'EXPIRING' ? batch.quantity > 0 && Boolean(batch.expiry) && batch.expiry >= today() && batch.expiry <= expiryCutoff
      : expiredFilter === 'ACTIVE' ? batch.quantity > 0 && !isExpired
      : expiredFilter === 'EXPIRED' ? isExpired && batch.quantity > 0 && !disposedByBatch.has(batch.id)
      : disposedByBatch.has(batch.id)
  }).filter(batch => {
    const product = getProduct(batch.productId)
    return `${product?.name ?? ''} ${product?.brand ?? ''} ${batch.batchId} ${batch.expiry}`.toLocaleLowerCase().includes(expiredQuery.toLocaleLowerCase())
  }).sort((a, b) => a.expiry.localeCompare(b.expiry) || a.id - b.id)
  const issuePreviewOffsets = new Map<number, number>()
  const receiptPreviewItems = receiptItems.map(item => ({ item, product: getProduct(Number(item.productId)) }))
  const issuePreviewItems = issueItems.map(item => {
    const product = getProduct(Number(item.productId))
    const productBatches = getProductBatches(Number(item.productId))
    const datedBatches = productBatches
      .filter(batch => batch.quantity > 0 && batch.expiry && batch.expiry >= today())
      .sort((a, b) => a.expiry.localeCompare(b.expiry) || a.id - b.id)
    const openingBatches = productBatches.filter(batch => batch.quantity > 0 && !batch.expiry).sort((a,b)=>a.id-b.id)
    const eligibleBatches = [...datedBatches,...openingBatches]
    const productId = Number(item.productId)
    const start = issuePreviewOffsets.get(productId) ?? 0
    const end = start + (Number(item.quantity) || 0)
    let batchStart = 0
    const allocations = eligibleBatches.flatMap(batch => {
      const batchEnd = batchStart + batch.quantity
      const quantity = Math.max(0, Math.min(end, batchEnd) - Math.max(start, batchStart))
      batchStart = batchEnd
      return quantity ? [{ batch: batch.batchId, expiry: batch.expiry || 'No expiry (opening balance)', quantity }] : []
    })
    issuePreviewOffsets.set(productId, end)
    return { item, product, available: eligibleBatches.reduce((sum, batch) => sum + batch.quantity, 0), allocations }
  })
  const uniqueSuggestions = (values: string[]) => [...new Map(values.map(value => [value.trim().toLocaleLowerCase(), value.trim()])).values()].filter(Boolean).sort((a,b)=>a.localeCompare(b))
  const storeLocationSuggestions = uniqueSuggestions(data.products.map(product=>product.storeLocation))
  const locationRecordCounts = (() => {
    const counts = new Map<string, number>()
    for (const product of data.products) {
      const location = product.storeLocation.trim()
      const key = location.toLocaleLowerCase()
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return storeLocationSuggestions.map(location => ({ location, count: counts.get(location.toLocaleLowerCase()) ?? 0 }))
  })()
  const selectedLocationProducts = locationInventoryDialog ? data.products.filter(product=>product.storeLocation.trim().toLocaleLowerCase()===locationInventoryDialog.location.toLocaleLowerCase()).sort((a,b)=>a.code.localeCompare(b.code)) : []
  const locationItems = locationInventoryDialog ? selectedLocationProducts.map(product=>{
    const expired=getProductBatches(product.id).filter(batch=>batch.quantity>0&&batch.expiry&&batch.expiry<today()).reduce((sum,batch)=>sum+batch.quantity,0)
    return {...product,expired,available:Math.max(0,product.quantity-expired)}
  }) : []
  const unitSuggestions = uniqueSuggestions(data.products.map(product=>product.unit))
  const brandSuggestions = uniqueSuggestions(data.products.map(product=>product.brand))
  const receivedFromSuggestions = uniqueSuggestions(data.movements.filter(movement=>movement.type==='RECEIVED').map(movement=>movement.party))
  const issuedToSuggestions = uniqueSuggestions(data.movements.filter(movement=>movement.type==='ISSUED').map(movement=>movement.party))
  const filteredProducts = totals.filter((item) => `${item.code} ${item.name} ${item.brand} ${item.storeLocation}`.toLowerCase().includes(filter.toLowerCase()) && (view !== 'items' || productStatusFilter !== 'LOW_STOCK' || item.quantity <= item.minimum))
  const pinnedProducts=account?.role==='MEMBER'?data.products.filter(product=>pinnedProductIds.has(product.id)):[]
  const filteredArchivedRecords=archivedRecords.filter(record=>archivedTypeFilter==='ALL'||record.type===archivedTypeFilter).filter(record=>{
    const searchable=record.type==='ITEM'?`${record.id} ${record.name} ${record.code} ${record.unit} ${record.brand} ${record.storeLocation}`:`${record.id} ${record.name} ${record.email}`
    return searchable.toLocaleLowerCase().includes(archivedQuery.trim().toLocaleLowerCase())
  }).sort((left,right)=>archivedSort==='NAME'?left.name.localeCompare(right.name):archivedSort==='OLDEST'?(Date.parse(left.archivedAt??'')||Infinity)-(Date.parse(right.archivedAt??'')||Infinity): (Date.parse(right.archivedAt??'')||0)-(Date.parse(left.archivedAt??'')||0))
  const visibleProducts = productStatusFilter === 'LOW_STOCK'
    ? filteredProducts.filter(item => item.quantity <= item.minimum)
    : filteredProducts
  const filteredMovements = data.movements.filter((row) => { const item = getProduct(row.productId); return `${item?.code} ${item?.name} ${row.party} ${row.batchId}`.toLowerCase().includes(filter.toLowerCase()) }).sort((a, b) => b.id - a.id)

  async function archiveItem(item:Product) {
    const response=await apiFetch('/api/items/'+item.id+'/archive',{method:'PATCH'})
    const result=await response.json() as {error?:{message?:string}}
    if(!response.ok)throw new Error(result.error?.message??'Could not archive item.')
    await Promise.all([loadInventory(),loadArchivedRecords()])
    setMessage(item.name+' archived. Existing history was retained.')
  }

  function confirmPermanentDeleteItem(item:Product) {
    setConfirmation({
      title:'Permanently delete item?',
      message:`Permanently delete ${item.name} (${item.code})? This cannot be undone. Items linked to stock, pins, requests, or audit history will be blocked; archive those items to retain their records.`,
      confirmLabel:'Delete permanently',
      tone:'error',
      onConfirm:async()=>{
        setConfirmation(null)
        setDeletingItemId(item.id)
        try{
          const response=await apiFetch(`/api/items/${item.id}`,{method:'DELETE'})
          const result=await response.json() as {error?:{message?:string}}
          if(!response.ok)throw new Error(result.error?.message??'Could not permanently delete item.')
          await loadInventory()
          setMessage(`${item.name} was permanently deleted.`)
        }catch(error){setMessageTone('error');setMessage(error instanceof Error?error.message:'Could not permanently delete item.')}
        finally{setDeletingItemId(null)}
      }
    })
  }

  function startItemEdit(item: Product) {
    setEditingItemId(item.id)
    setItemForm({ code:item.code, name:item.name, unit:item.unit, brand:item.brand, minimum:String(item.minimum), storeLocation:item.storeLocation, openingBalance:String(item.openingBalance) })
    setItemCodeStatus('idle')
    openItemDialog()
  }

  function openItemDialog() {
    itemDialogReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setItemDialogOpen(true)
  }

  function closeItemDialog() {
    if (submitting.item) return
    setItemDialogOpen(false)
    setEditingItemId(null)
    setItemCodeStatus('idle')
    setItemForm({code:'',name:'',unit:'',brand:'',minimum:'0',storeLocation:'',openingBalance:'0'})
  }
  useEffect(() => { closeItemDialogRef.current = closeItemDialog })

  useEffect(() => {
    if (!locationInventoryOpen) return
    const previousOverflow = document.body.style.overflow
    const app = document.querySelector<HTMLElement>('.app-shell')
    const portal = locationInventoryDialogRef.current?.parentElement
    const wasInert = app?.inert ?? false
    const portalWasInert = portal?.inert ?? false
    if (app) app.inert = true
    if (portal) portal.inert = false
    document.body.style.overflow = 'hidden'
    locationInventoryCloseRef.current?.focus()
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); setLocationInventoryDialog(null); return }
      if (event.key !== 'Tab') return
      const focusable = locationInventoryDialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])')
      if (!focusable?.length) { event.preventDefault(); locationInventoryDialogRef.current?.focus(); return }
      const first = focusable[0], last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (app) app.inert = wasInert
      if (portal) portal.inert = portalWasInert
      document.body.style.overflow = previousOverflow
      locationInventoryReturnFocus.current?.focus()
    }
  }, [locationInventoryOpen])

  useEffect(() => {
    if (!itemDialogOpen) return
      const previousOverflow = document.body.style.overflow
      const shell = document.querySelector<HTMLElement>('.app-shell')
      const wasInert = shell?.inert ?? false
      if (shell) shell.inert = true
      document.body.style.overflow = 'hidden'
      itemDialogCloseRef.current?.focus()
      function onKeyDown(event: KeyboardEvent) {
        if (event.key === 'Escape') { event.preventDefault(); closeItemDialogRef.current(); return }
        if (event.key !== 'Tab') return
        const focusable = itemDialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')
        if (!focusable?.length) { event.preventDefault(); itemDialogRef.current?.focus(); return }
        const first = focusable[0], last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      }
      document.addEventListener('keydown', onKeyDown)
      return () => {
        document.removeEventListener('keydown', onKeyDown)
        if (shell) shell.inert = wasInert
        document.body.style.overflow = previousOverflow
        itemDialogReturnFocus.current?.focus()
      }
  }, [itemDialogOpen, submitting.item])

  function openProductResults(status: 'LOW_STOCK' | null) {
    setProductStatusFilter(status)
    setView('items')
  }

  function openProduct(item: Product) {
    setProductStatusFilter(null)
    setFilter(item.code)
    setView('items')
  }

  function openMovement(row: Movement) {
    const product = getProduct(row.productId)
    if (product) openProduct(product)
  }

  function analyzeBulkEntry(text:string, kind:'ISSUE'|'RECEIPT'):BulkEntryRow[] {
    const lines=text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
    if(!lines.length)return []
    const analyzed=lines.map(source=>{
      const datedMatch=source.match(/^(.+?)\s*(?:-|,)\s*(\d+)\s*(?:-|,)\s*(.+)$/)
      const simpleMatch=source.match(/^(.*?)\s+(\S+)\s*$/)
      if(kind==='ISSUE'&&datedMatch)return{source,productId:'',quantity:datedMatch[2],suggestionId:'',suggestionIds:[],error:'Expiry dates are only used for stock receipts.'}
      const match=kind==='RECEIPT'&&datedMatch?datedMatch:simpleMatch
      if(!match)return{source,productId:'',quantity:'',suggestionId:'',suggestionIds:[],error:kind==='RECEIPT'?'Use “item,quantity,expiry date”, for example chicken mince,5,12.12.26, or “item quantity”.':'Use “item name quantity”, for example Hotdog 5.'}
      const rawName=match[1].trim(),rawQuantity=match[2].trim()
      const expiry=kind==='RECEIPT'&&datedMatch?parseBulkExpiry(datedMatch[3]):''
      if(kind==='RECEIPT'&&datedMatch&&!expiry)return{source,productId:'',quantity:rawQuantity,expiry:'',suggestionId:'',suggestionIds:[],error:'Enter a valid expiry date in MM.DD.YY format, such as 12.12.28.'}
      const productName=rawName.trim()
      if(!/^\d+$/.test(rawQuantity)||!Number.isSafeInteger(Number(rawQuantity))||Number(rawQuantity)<1)return{source,productId:'',quantity:rawQuantity,expiry:expiry||'',suggestionId:'',suggestionIds:[],error:'Quantity must be a positive whole number.'}
      const normalized=normalizeItemName(productName).replaceAll(' ','')
      const exact=data.products.find(product=>normalizeItemName(product.name).replaceAll(' ','')===normalized||normalizeItemName(product.code).replaceAll(' ','')===normalized)
      const normalizedWords=normalizeItemName(productName).split(' ').filter(Boolean)
      const matches=data.products.map(product=>{
        const candidateName=normalizeItemName(product.name),candidateCode=normalizeItemName(product.code)
        const nameStartsWith=normalizedWords.length>0&&normalizedWords.every(word=>candidateName.split(' ').some(candidateWord=>candidateWord.startsWith(word)))
        const nameContains=normalizedWords.length>0&&normalizedWords.every(word=>candidateName.includes(word))
        const codeStartsWith=normalizedWords.length>0&&normalizedWords.every(word=>candidateCode.includes(word))
        const distance=Math.min(itemNameSimilarityDistance(productName,product.name),itemNameSimilarityDistance(productName,product.code))
        return{product,distance,rank:nameStartsWith?0:nameContains?1:codeStartsWith?2:isCloseItemNameMatch(productName,product.name)||isCloseItemNameMatch(productName,product.code)?3:4}
      }).filter(match=>match.rank<4).sort((a,b)=>a.rank-b.rank||a.distance-b.distance||a.product.name.localeCompare(b.product.name))
      const product=exact
      if(!product){const suggestions=matches.slice(0,5).map(match=>String(match.product.id));const suggestion=suggestions.length?data.products.find(item=>item.id===Number(suggestions[0])):undefined;return{source,productId:'',quantity:rawQuantity,expiry:expiry||'',suggestionId:suggestions[0]??'',suggestionIds:suggestions,error:suggestion?`Suggested matches found. Select the correct item to confirm.`:'No close inventory item match. Correct the item name and analyze again.'}}
      const eligible=data.batches.filter(batch=>batch.productId===product.id&&batch.quantity>0&&(!batch.expiry||batch.expiry>=today())).reduce((sum,batch)=>sum+batch.quantity,0)
      const issueError=kind==='ISSUE'&&Number(rawQuantity)>eligible?`Only ${eligible} eligible ${product.unit} currently available.`:''
      return{source,productId:String(product.id),quantity:rawQuantity,expiry:expiry||'',suggestionId:'',suggestionIds:[],error:issueError}
    })
    if(kind!=='ISSUE')return analyzed
    const requested=new Map<number,number>()
    return analyzed.map(row=>{
      if(!row.productId||row.error)return row
      const productId=Number(row.productId),total=(requested.get(productId)??0)+Number(row.quantity)
      requested.set(productId,total)
      const product=getProduct(productId)
      const available=data.batches.filter(batch=>batch.productId===productId&&batch.quantity>0&&(!batch.expiry||batch.expiry>=today())).reduce((sum,batch)=>sum+batch.quantity,0)
      return total>available?{...row,error:`Combined issue quantity is ${total}; only ${available} eligible ${product?.unit??'units'} are available.`}:row
    })
  }

  function applyBulkRows(rows:BulkEntryRow[],kind:'ISSUE'|'RECEIPT') {
    const resolved=rows
    const issueTotals=new Map<number,number>()
    if(kind==='ISSUE')for(const row of resolved)issueTotals.set(Number(row.productId),(issueTotals.get(Number(row.productId))??0)+Number(row.quantity))
    const hasIssueShortage=kind==='ISSUE'&&[...issueTotals].some(([productId,quantity])=>{const eligible=data.batches.filter(batch=>batch.productId===productId&&batch.quantity>0&&(!batch.expiry||batch.expiry>=today())).reduce((sum,batch)=>sum+batch.quantity,0);return !getProduct(productId)||quantity>eligible})
    if(!resolved.length||resolved.some(row=>!row.productId||row.error)||hasIssueShortage){setMessageTone('warning');setMessage('Resolve all unmatched items, confirm suggested matches, and correct any invalid quantities or stock shortages before applying.');return}
    if(kind==='ISSUE')setIssueItems(resolved.map(row=>({productId:row.productId,quantity:row.quantity})))
    else setReceiptItems(resolved.map(row=>({productId:row.productId,quantity:row.quantity,expiry:row.expiry??''})))
    setMessage(`${resolved.length} item ${resolved.length===1?'line':'lines'} added to the form. Review the form and submit to continue.`)
  }

  function handleCardKeyDown(event: React.KeyboardEvent<HTMLElement>, activate: () => void) {
    if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) {
      event.preventDefault()
      activate()
    }
  }

  async function recordReceipt(event: React.FormEvent<HTMLFormElement>) {
    if(!account)return
    event.preventDefault()
    if(!beginSubmission('receipt'))return
    const lines=receiptItems.map(item=>({productId:Number(item.productId),quantity:Number(item.quantity),expiry:item.expiry||null}))
    if (!receiveParty.trim()||!lines.length||lines.some(line=>!getProduct(line.productId)||!Number.isSafeInteger(line.quantity)||line.quantity<1)) { setMessage('Complete the shared supplier/source fields and each item and quantity.'); endSubmission('receipt'); return }
    const payload={items:lines,supplierId:receiveSupplier?Number(receiveSupplier):null,supplierBatch,party:receiveParty,reference:receiptReference}
    const key=submissionKey('receipt',payload)
    setTransactionProcessing(true)
    try {
      const response=await apiFetch('/api/receipts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,date:today(),idempotencyKey:key}),signal:transactionTimeoutSignal()});const result=await response.json() as {batches?:string[];error?:{message?:string}};if(!response.ok)throw new Error(result.error?.message??'Receipt could not be saved.')
      setReceiptReview({supplier:data.suppliers.find(s=>s.id===Number(receiveSupplier))?.name??'',receivedFrom:receiveParty,supplierBatch,receivingReference:receiptReference,batches:result.batches??[],lines:lines.map(line=>{const product=getProduct(line.productId);return{name:product?.name??'Item',code:product?.code??'',unit:product?.unit??'',quantity:line.quantity,expiry:line.expiry?new Intl.DateTimeFormat('en-US',{month:'numeric',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(line.expiry+'T12:00:00Z')):'No expiration date'}})})
      setMessage(`Received ${lines.length} item ${lines.length===1?'line':'lines'} into batch ${result.batches?.join(', ')??'new batches'}.`)
      await loadInventory()
    } catch (error) { setMessageTone('error'); setMessage(transactionErrorMessage(error,'Receipt could not be saved.')); return }
    finally { setTransactionProcessing(false); endSubmission('receipt') }
    completeSubmission('receipt')
    setReceiptItems([{productId:'',quantity:'',expiry:''}]);setSupplierBatch('');setReceiveParty('');setReceiveSupplier('');setReceiptReference('')
  }
  async function recordIssue(event: React.FormEvent<HTMLFormElement>) {
    if(!account)return
    event.preventDefault()
    if(!beginSubmission('issue'))return
    const lines=issueItems.map(item=>({productId:Number(item.productId),quantity:Number(item.quantity)}))
    if (!issueParty.trim()||!lines.length||lines.some(line=>!getProduct(line.productId)||!Number.isSafeInteger(line.quantity)||line.quantity<1)) { setMessageTone('error'); setMessage('Complete the destination and every item and quantity using positive whole numbers.'); endSubmission('issue'); return }
    const requestedByProduct=new Map<number,number>()
    for(const line of lines)requestedByProduct.set(line.productId,(requestedByProduct.get(line.productId)??0)+line.quantity)
    for(const [productId,quantity] of requestedByProduct){const product=getProduct(productId);const dated=data.batches.filter(batch=>batch.productId===productId&&batch.quantity>0&&batch.expiry&&batch.expiry>=today()).reduce((sum,batch)=>sum+batch.quantity,0);const opening=data.batches.filter(batch=>batch.productId===productId&&batch.quantity>0&&!batch.expiry).reduce((sum,batch)=>sum+batch.quantity,0);const available=dated+opening;if(quantity>available){setMessageTone('warning');setMessage(`Cannot submit issue: only ${available} eligible ${product?.unit??'units'} of ${product?.name??'this item'} are available across its issue lines.`);endSubmission('issue');return}}
    const payload={items:lines,party:issueParty,reference:issueReference},key=submissionKey('issue',payload)
    setTransactionProcessing(true)
    try {
      const response = await apiFetch('/api/issues', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, date: today(), idempotencyKey: key }), signal: transactionTimeoutSignal() })
      const result = await response.json() as { error?: { message?: string } }
      if (!response.ok) throw new Error(result.error?.message ?? 'Issue could not be saved.')
      await loadInventory()
    } catch (error) { setMessageTone('error'); setMessage(transactionErrorMessage(error,'Issue could not be saved.')); return }
    finally { setTransactionProcessing(false); endSubmission('issue') }
    completeSubmission('issue')
    setIssueItems([{productId:'',quantity:''}]); setIssueParty(''); setIssueReference('')
    setMessage(`Issued ${lines.length} item ${lines.length===1?'line':'lines'} using earliest eligible expiry first.`)
  }

  async function addItem(event: React.FormEvent<HTMLFormElement>) {
    if(!account)return
    event.preventDefault()
    if(!beginSubmission('item'))return
    const minimum = Number(itemForm.minimum)
    const openingBalance = Number(itemForm.openingBalance)
    if (!itemForm.code.trim() || !itemForm.name.trim() || !itemForm.unit.trim() || itemForm.code.trim().length>80 || itemForm.name.trim().length>160 || itemForm.unit.trim().length>80 || itemForm.brand.trim().length>160 || itemForm.storeLocation.trim().length > 160 || !Number.isSafeInteger(minimum) || minimum < 0 || (!editingItemId && (!Number.isSafeInteger(openingBalance) || openingBalance < 0))) { setMessage('Enter valid item details and nonnegative whole-number minimum and opening balance.'); endSubmission('item'); return }
    if (editingItemId) {
      try {
        const nextCode = itemForm.code.trim()
        const duplicateCode = data.products.some(product => product.id !== editingItemId && product.code.trim().toLowerCase() === nextCode.toLowerCase())
        if (duplicateCode) { setItemCodeStatus('duplicate'); setMessageTone('error'); setMessage('That item code is already in use.'); endSubmission('item'); return }
        const response = await apiFetch(`/api/items/${editingItemId}`, { method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({code:nextCode,name:itemForm.name,unit:itemForm.unit,brand:itemForm.brand,minimum,storeLocation:itemForm.storeLocation}) })
        const result = await response.json() as {error?:{message?:string;code?:string}}
        if (!response.ok) {
          if (result.error?.code === 'DUPLICATE_ITEM_CODE') setItemCodeStatus('duplicate')
          throw new Error(result.error?.message ?? 'Could not update item.')
        }
        await loadInventory()
        setEditingItemId(null)
        setItemForm({code:'',name:'',unit:'',brand:'',minimum:'0',storeLocation:'',openingBalance:'0'})
        setItemCodeStatus('idle')
        setItemDialogOpen(false)
        setMessage('Item details updated.')
      } catch (error) { setMessageTone('error'); setMessage(error instanceof Error ? error.message : 'Could not update item.') }
      finally { endSubmission('item') }
      return
    }
    const checkedCode = itemForm.code.trim()
    let duplicateCode: boolean | null
    try { duplicateCode = await checkItemCode(checkedCode) }
    catch (error) { endSubmission('item'); setMessageTone('error'); setMessage(error instanceof Error?error.message:'Could not verify this Item ID.'); return }
    if (duplicateCode === true) { setMessageTone('error'); setMessage('Item ID already exists and has already been recorded.'); endSubmission('item'); return }
    if (duplicateCode === null) { setMessageTone('error'); setMessage('Could not verify this Item ID. Check your connection and try again.'); endSubmission('item'); return }
    const payload={code:itemForm.code,name:itemForm.name,unit:itemForm.unit,brand:itemForm.brand,minimum,storeLocation:itemForm.storeLocation,openingBalance}
    const key=submissionKey('item',payload)
    try {
      if(account.role==='MEMBER') { await submitRequest('ITEM',payload,key);completeSubmission('item');setItemForm({code:'',name:'',unit:'',brand:'',minimum:'0',storeLocation:'',openingBalance:'0'});setItemDialogOpen(false);setMessage('Item request submitted for Admin review; it will appear in the catalogue only after approval.');return }
      const response = await apiFetch('/api/items', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({...payload,idempotencyKey:key}) })
      const result = await response.json() as { error?:{message?:string;code?:string} }
      if(!response.ok)throw new Error(result.error?.message??'Could not save this item.')
      await loadInventory(); completeSubmission('item');setItemForm({ code:'',name:'',unit:'',brand:'',minimum:'0',storeLocation:'',openingBalance:'0' }); setItemDialogOpen(false);setMessage('Item saved in the local D1 database.')
    } catch(error){setMessage(error instanceof Error?error.message:'Could not save item.')}
    finally { endSubmission('item') }
  }

  async function addSupplier(event: React.FormEvent<HTMLFormElement>) {
    if(!account)return
    event.preventDefault()
    if(!beginSubmission('supplier'))return
    const name = supplierForm.name.trim()
    if (!name) { setMessage('Enter a supplier name.'); endSubmission('supplier'); return }
    const payload={...supplierForm,name}
    const key=submissionKey('supplier',payload)
    try {
      const response = await apiFetch('/api/suppliers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, idempotencyKey: key }) })
      const result = await response.json() as { error?: { message?: string } }
      if (!response.ok) throw new Error(result.error?.message ?? 'Could not save supplier.')
      await loadInventory()
      setMessage('Supplier saved in the local D1 database.')
      completeSubmission('supplier')
      setSupplierForm({ name: '', contactPerson: '', contactNumber: '' })
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save supplier.') }
    finally { endSubmission('supplier') }
  }

  async function loadMembers() {
    const response=await apiFetch('/api/auth/members')
    const result=await response.json() as {members?:typeof members;error?:{message?:string}}
    if(!response.ok)throw new Error(result.error?.message??'Could not load Member accounts.')
    setMembers(result.members??[])
  }

  async function loadArchivedRecords() {
    setArchivedLoading(true)
    setArchivedError('')
    try{
      const response=await apiFetch('/api/archived-records')
      const result=await response.json() as {records?:unknown;error?:{message?:string}}
      if(!response.ok)throw new Error(result.error?.message??'Could not load archived records.')
      if(!Array.isArray(result.records))throw new Error('The archived records service returned an invalid response.')
      setArchivedRecords(result.records as ArchivedRecord[])
    }catch(error){setArchivedError(error instanceof Error?error.message:'Could not load archived records.')}
    finally{setArchivedLoading(false)}
  }

  async function loadPinnedItems() {
    const requestId=++pinnedItemsRequestId.current
    setPinnedItemsLoading(true)
    setPinnedItemsError('')
    try{
      const response=await apiFetch('/api/member/pinned-items')
      const result=await response.json() as {productIds?:unknown;error?:{message?:string}}
      if(requestId!==pinnedItemsRequestId.current)return
      if(!response.ok)throw new Error(result.error?.message??'Could not load your pinned items.')
      if(!Array.isArray(result.productIds)||!result.productIds.every(id=>Number.isSafeInteger(id)&&id>0))throw new Error('The pinned items service returned an invalid response.')
      setPinnedProductIds(new Set(result.productIds as number[]))
    }catch(error){if(requestId===pinnedItemsRequestId.current)setPinnedItemsError(error instanceof Error?error.message:'Could not load your pinned items.')}
    finally{if(requestId===pinnedItemsRequestId.current)setPinnedItemsLoading(false)}
  }

  async function togglePinnedItem(item:Product) {
    if(account?.role!=='MEMBER'||pinningItemIds.has(item.id))return
    const memberId=account.id
    const isPinned=pinnedProductIds.has(item.id)
    setPinningItemIds(current=>new Set(current).add(item.id))
    try{
      const response=await apiFetch(isPinned?`/api/member/pinned-items/${item.id}`:'/api/member/pinned-items',{
        method:isPinned?'DELETE':'POST',
        ...(!isPinned?{headers:{'Content-Type':'application/json'},body:JSON.stringify({productId:item.id})}:{})
      })
      const result=await response.json() as {error?:{message?:string}}
      if(!response.ok)throw new Error(result.error?.message??'Could not update your pinned items.')
      if(account?.id===memberId)setPinnedProductIds(current=>{const next=new Set(current);if(isPinned)next.delete(item.id);else next.add(item.id);return next})
    }catch(error){setMessage(error instanceof Error?error.message:'Could not update your pinned items.')}
    finally{setPinningItemIds(current=>{const next=new Set(current);next.delete(item.id);return next})}
  }

  function restoreArchivedRecord(record:ArchivedRecord) {
    const key=`${record.type}:${record.id}`
    setConfirmation({
      title:record.type==='ITEM'?'Restore archived item?':'Restore Member account?',
      message:record.type==='ITEM'
        ? `Restore ${record.name} (${record.code}) to the active item catalogue? Its original ID, stock batches, and movement history will be retained.`
        : `Restore ${record.name} (${record.email}) as an active Member? They will need to sign in again; previous sessions remain revoked.`,
      confirmLabel:'Restore record',
      onConfirm:async()=>{
        setConfirmation(null)
        setRestoringRecord(key)
        try{
          const endpoint=record.type==='ITEM'?`/api/archived-records/items/${record.id}/restore`:`/api/archived-records/members/${record.id}/restore`
          const response=await apiFetch(endpoint,{method:'POST'})
          const result=await response.json() as {error?:{message?:string}}
          if(!response.ok)throw new Error(result.error?.message??'Could not restore archived record.')
          await Promise.all([loadArchivedRecords(),loadInventory(),loadMembers()])
          setMessage(`${record.name} was restored. Its original record and history were retained.`)
        }catch(error){setMessage(error instanceof Error?error.message:'Could not restore archived record.')}
        finally{setRestoringRecord(null)}
      }
    })
  }

  async function createMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();setMemberBusy(true)
    try {
      const response=await apiFetch('/api/auth/members',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(memberForm)})
      const result=await response.json() as {member?:{displayName:string};error?:{message?:string}}
      if(!response.ok||!result.member)throw new Error(result.error?.message??'Could not create Member account.')
      await loadMembers();setMemberForm({displayName:'',email:'',password:''});setMessage(`Member account created for ${result.member.displayName}. They can sign in to the shared local database.`)
    } catch(error) {setMessage(error instanceof Error?error.message:'Could not create Member account.')}
    finally {setMemberBusy(false)}
  }

  async function archiveMember(member:{id:number;displayName:string}) {
    setConfirmation({title:'Archive Member account?',message:`Archive ${member.displayName}? They will be signed out and unable to sign in.`,confirmLabel:'Archive account',onConfirm:async()=>{
      setConfirmation(null)
      try {
        const response=await apiFetch(`/api/auth/members/${member.id}/archive`,{method:'POST'})
        const result=await response.json() as {error?:{message?:string}}
        if(!response.ok)throw new Error(result.error?.message??'Could not archive Member.')
        await Promise.all([loadMembers(),loadArchivedRecords()]);setMessage(`${member.displayName} was archived and signed out.`)
      }catch(error){setMessage(error instanceof Error?error.message:'Could not archive Member.')}
    }})
  }

  async function loadAuditEvents() {
    setAuditLoading(true)
    setAuditError('')
    try {
      const response=await apiFetch('/api/audit-events?limit=100')
      const result=await response.json() as {events?:unknown;error?:{message?:string}}
      if(!response.ok)throw new Error(result.error?.message??'Could not load trail logs.')
      if(!Array.isArray(result.events))throw new Error('The audit log service returned an invalid response.')
      setAuditEvents(result.events as typeof auditEvents)
    } catch(error) {
      setAuditError(error instanceof Error?error.message:'Could not load trail logs.')
    } finally {
      setAuditLoading(false)
    }
  }

  async function loadDisposals() {
    const response=await apiFetch('/api/disposals')
    const result=await response.json() as {disposals?:typeof disposals;error?:{message?:string}}
    if(!response.ok)throw new Error(result.error?.message??'Could not load disposal history.')
    setDisposals(result.disposals??[])
  }

  async function openExpiredItems() {
    setView('expired')
    setExpiredFilter('EXPIRED')
    setExpiredQuery('')
    setSelectedExpiredBatch(null)
    try { await loadDisposals() }
    catch(error) { setMessage(error instanceof Error?error.message:'Could not load disposal history.') }
  }

  async function openExpiringItems() {
    setView('expired')
    setExpiredFilter('EXPIRING')
    setExpiredQuery('')
    setSelectedExpiredBatch(null)
    try { await loadDisposals() }
    catch(error) { setMessage(error instanceof Error?error.message:'Could not load disposal history.') }
  }

  function beginBatchDisposal(batch: Batch) {
    if(account?.role!=='ADMIN')return
    setSelectedExpiredBatch(null)
    setDisposalBatch(batch)
    setDisposalForm({quantity:String(batch.quantity),reason:'Expired',notes:'',date:today()})
  }

  async function recordDisposal(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(account?.role!=='ADMIN'||!disposalBatch)return
    const quantity=Number(disposalForm.quantity)
    if(!Number.isSafeInteger(quantity)||quantity<1||quantity>disposalBatch.quantity){setMessage('Enter a positive whole-number disposal quantity no greater than the expired batch quantity.');return}
    setDisposalBusy(true)
    try{
      setDisposalBusy(false)
      const batch = disposalBatch
      const payload={batchId:batch.id,quantity,reason:disposalForm.reason.toUpperCase().replaceAll(' ','_'),notes:disposalForm.notes,disposalDate:disposalForm.date}
      const key=submissionKey('disposal',payload)
      setConfirmation({title:'Confirm stock disposal',message:`Dispose ${quantity} ${getProduct(batch.productId)?.unit??'units'} from expired batch ${batch.batchId}? This action is permanent and will remain in audit history.`,confirmLabel:'Dispose stock',onConfirm:async()=>{
      setConfirmation(null)
      if(!beginSubmission('disposal'))return
      setDisposalBusy(true)
      setTransactionProcessing(true)
      try {
        const response=await apiFetch('/api/disposals',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,idempotencyKey:key}),signal:transactionTimeoutSignal()})
      const result=await response.json() as {error?:{message?:string}}
      if(!response.ok)throw new Error(result.error?.message??'Could not record disposal.')
      await Promise.all([loadInventory(),loadDisposals()])
      setDisposalBatch(null)
      setDisposalForm({quantity:'',reason:'Expired',notes:'',date:today()})
      completeSubmission('disposal')
      setMessage(`Disposed ${quantity} ${getProduct(batch.productId)?.unit??'units'} from batch ${batch.batchId}. Remaining expired stock: ${Math.max(0,batch.quantity-quantity)}.`)
      }catch(error){setMessageTone('error');setMessage(transactionErrorMessage(error,'Could not record disposal.'))}
      finally{setTransactionProcessing(false);endSubmission('disposal');setDisposalBusy(false)}
    }})
    }catch(error){setMessage(error instanceof Error?error.message:'Could not record disposal.')}
  }

  function exportCsv(kind: 'items' | 'movements') {
    const rows = kind === 'items' ? filteredProducts.map((item) => [item.code, item.name, item.unit, item.brand, item.storeLocation, item.openingBalance, item.quantity, item.minimum]) : filteredMovements.map((row) => { const product = getProduct(row.productId); const opening = row.reference.startsWith('OPENING:'); return [fmtDate(row.date), product?.code ?? '', product?.name ?? '', product?.unit ?? '', product?.brand ?? '', product?.storeLocation ?? '', product?.openingBalance ?? 0, row.batchId, opening ? row.quantity : '', row.type === 'RECEIVED' && !opening ? row.quantity : '', row.type === 'ISSUED' || row.type === 'DISPOSAL' ? row.quantity : '', row.type === 'REVERSAL_IN' ? row.quantity : '', row.type === 'REVERSAL_OUT' ? row.quantity : '', row.effectiveQuantity, row.status, row.transactionType, row.reference, row.balance, row.party, row.recordedBy, row.remarks] })
    const headers = kind === 'items' ? ['Item Code', 'Item Name', 'Unit', 'Brand', 'Store / Location', 'Opening Balance', 'Current Stock', 'Minimum Stock'] : ['Date', 'Item Code', 'Item Name', 'Unit', 'Brand', 'Store / Location', 'Opening Balance', 'Stockroom Batch ID', 'Opening', 'Received', 'Issued / Disposed', 'Adjustment In', 'Adjustment Out', 'Effective Transaction Quantity', 'Transaction Status', 'Transaction Type', 'Transaction Reference', 'Item Balance', 'Received from / Issued to', 'Recorded by', 'Remarks']
    const csv = [headers, ...rows].map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })), anchor = document.createElement('a')
    anchor.href = url; anchor.download = `${kind === 'items' ? 'item-list' : 'stock-report'}-${today()}.csv`; anchor.click(); URL.revokeObjectURL(url)
    setMessage('Downloaded a spreadsheet-compatible CSV file. A true .xlsx export is not implemented yet.')
  }

  function printReport(popup:Window, title:string, subtitle:string, headers:string[], rows:string[][], extra='', options:{portrait?:boolean;checklist?:boolean}={}) {
    const escape=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]??char))
    const tableRows=rows.map(row=>`<tr>${row.map(value=>`<td>${escape(value)}</td>`).join('')}</tr>`).join('')
    const checklist=options.checklist?'<style>@page{size:A4 portrait;margin:0}body{width:540px;min-height:780px;margin:0 auto;padding:70px 36px 30px;font:10.56px Arial,sans-serif;color:#161616}h1{margin:0;color:#111;font:bold 18px Aptos,Arial,sans-serif;letter-spacing:0}.brandbar{height:76px;margin:0;border:0;padding:0;display:grid;place-items:center;position:relative}.brandbar img{position:absolute;left:0;top:0;width:70px;height:55px;object-fit:contain}.brand-copy{position:absolute;left:105px;top:30px;width:270px;text-align:center}.brand-copy small{display:none}.brand-subtitle{margin:0;color:#111;font:17px Calibri,Arial,sans-serif}.meta{height:40px;margin:13px 0 10px;display:flex;flex-direction:row-reverse;justify-content:space-between;align-items:center;gap:18px}.meta .line{flex:none;min-width:0;padding:0;border:0;color:#111;font:12px Calibri,Arial,sans-serif;white-space:nowrap}.meta .line:first-child{max-width:55%;overflow:hidden;text-overflow:ellipsis}.meta .line b{font-weight:400;color:#111}.checklist{width:100%;border-collapse:collapse;table-layout:fixed}.checklist th,.checklist td{height:auto;padding:7px 4px;border:0;text-align:left;overflow-wrap:anywhere}.checklist th{height:29px;border-top:1px solid #161616;border-bottom:1px solid #161616;background:#fff!important;color:#111;font:12px Calibri,Arial,sans-serif;letter-spacing:0}.checklist td{min-height:29px;padding-top:8px;padding-bottom:8px;color:#111;font:10.56px Arial,sans-serif}.checklist td:nth-child(1){width:21%;font-weight:bold}.checklist td:nth-child(2){width:37%}.checklist td:nth-child(3),.checklist td:nth-child(4){width:21%;text-align:left}.checklist tbody tr{break-inside:avoid}.checklist tbody tr:nth-child(even){background:#fff}@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0}}</style>':''
    const html=`<!doctype html><html><head><meta charset="utf-8"><title>${escape(title)}</title><style>@page{size:A4 ${options.portrait?'portrait':'landscape'};margin:12mm 13mm}*{box-sizing:border-box}body{font:11px Arial,sans-serif;color:#172033;margin:0}h1{font-size:20px;letter-spacing:.6px;margin:0 0 3px;color:#1f4e8c}.brand-subtitle{margin:2px 0 0;color:#52647a;font-size:11px}.brandbar{display:flex;align-items:center;gap:14px;border-bottom:3px solid #1f4e8c;padding:0 0 10px;margin-bottom:11px}.brandbar img{width:66px;height:auto;object-fit:contain}.brand-copy{flex:1}.brand-copy small{color:#52647a;font-weight:700;letter-spacing:1.2px}.meta{display:flex;gap:18px;margin:14px 0}.line{flex:1;min-width:0;border-bottom:1px solid #64748b;padding:0 0 7px}.meta b{color:#1f4e8c}.checklist{width:100%;border-collapse:collapse;table-layout:fixed}.checklist th,.checklist td{border:1px solid #64748b;padding:8px 7px;text-align:left;overflow-wrap:anywhere}.checklist th{background:#1f4e8c;color:#fff;font-size:9px;letter-spacing:.35px}.checklist td{height:32px}.checklist tbody tr:nth-child(even){background:#f4f7fb}.checkcell{text-align:center!important;font-size:16px}.notes{min-height:42px;margin-top:16px;padding:8px;border:1px solid #64748b;background:#f4f7fb}.signatures{display:flex;justify-content:space-between;gap:36px;margin-top:28px}.signature{width:46%;padding:32px 4px 7px;border-bottom:1px solid #334155;text-align:center;font-weight:700;color:#1f4e8c}${checklist}</style></head><body><div class="brandbar"><img src="${location.origin}/report/checklist-logo.png" alt="Checklist logo"><div class="brand-copy"><small>INVENTORY CONTROL</small><h1>${escape(title)}</h1><p class="brand-subtitle">${escape(subtitle)}</p></div></div>${extra}<table class="checklist"><thead><tr>${headers.map(header=>`<th>${escape(header)}</th>`).join('')}</tr></thead><tbody>${tableRows}</tbody></table></body></html>`
    popup.document.write(html);popup.document.close();popup.focus();let printed=false;const print=()=>{if(!printed&&!popup.closed){printed=true;popup.print()}};popup.onload=print;window.setTimeout(print,500)
  }

  async function generateLocationReport() {
    if(!reportDialog)return
    setReportBusy(true)
    const popup=window.open('about:blank','_blank')
    if(!popup){setReportBusy(false);setMessage('Allow pop-ups to print or save this report as PDF.');return}
      popup.document.write('<meta charset="UTF-8"><p style="font:14px Arial;padding:24px">Preparing report…</p>')
    try{
      const location=reportDialog.location
      const locationLabel=location||'Unassigned / No location'
      const month=today().slice(0,7)
      const dateLabel=fmtDate(today())
      if(reportDialog.type==='PHYSICAL_COUNT'){
        const rows=data.products.filter(product=>reportDialog.location?product.storeLocation.trim()===location:!product.storeLocation.trim()).sort((a,b)=>a.code.localeCompare(b.code)).map(product=>{
          const expired=data.batches.filter(batch=>batch.productId===product.id&&batch.quantity>0&&batch.expiry&&batch.expiry<today()).reduce((sum,batch)=>sum+batch.quantity,0)
          return[product.code,product.name,`${Math.max(0,product.quantity-expired)} ${product.unit}`,expired?`${expired} ${product.unit}`:'']
        })
        printReport(popup,'INVENTORY AUDIT CHECKLIST', 'System Record', ['ITEM CODE','ITEM NAME','AVAILABLE','EXPIRED'],rows,`<div class="meta"><div class="line"><b>Date:</b> ${dateLabel}</div><div class="line"><b>Store / Location:</b> ${locationLabel}</div></div>`,{portrait:true,checklist:true})
      }else{
        const response=await apiFetch(`/api/reports/stock-issued?month=${encodeURIComponent(month)}&location=${encodeURIComponent(location)}`)
        const result=await response.json() as {items?:{itemCode:string;itemName:string;unit:string;brand:string;quantityIssued:number;correctionQuantity:number;reversalQuantity:number}[];error?:{message?:string}}
        if(!response.ok)throw new Error(result.error?.message??'Could not load Stock Issued totals.')
        const items=result.items??[]
        printReport(popup,'STOCK ISSUED REPORT','Monthly net issued quantities - '+month+' - '+locationLabel,['ITEM CODE','ITEM NAME','UNIT','BRAND','NET ISSUED','CORRECTION MOVEMENT','REVERSAL MOVEMENT'],items.map(item=>[item.itemCode,item.itemName,item.unit,item.brand,String(item.quantityIssued),String(item.correctionQuantity),String(item.reversalQuantity)]),'<div class="meta"><div class="line">Month: '+month+'</div><div class="line">Store / Location: '+locationLabel+'</div><div class="line">Generated: '+dateLabel+'</div><div class="line">Net issued reflects correction and reversal effects.</div></div>')
    }
      setReportDialog(null)
    }catch(error){popup.close();setMessage(error instanceof Error?error.message:'Could not generate report.')}
    finally{setReportBusy(false)}
  }

  function openLocationInventory(location:string) {
    locationInventoryReturnFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null
    setLocationInventoryDialog({location:location||locationRecordCounts[0]?.location||''})
  }

  function printLocationInventory() {
    if(!locationInventoryDialog)return
    const popup=window.open('about:blank','_blank')
    if(!popup){setMessage('Allow pop-ups to print or save this checklist as PDF.');return}
    const {location}=locationInventoryDialog
    const locationProducts=data.products.filter(product=>product.storeLocation.trim().toLocaleLowerCase()===location.toLocaleLowerCase()).sort((a,b)=>a.code.localeCompare(b.code))
    const rows=locationProducts.map(product=>{
      const expired=getProductBatches(product.id).filter(batch=>batch.quantity>0&&batch.expiry&&batch.expiry<today()).reduce((sum,batch)=>sum+batch.quantity,0)
      return[product.code,product.name,`${Math.max(0,product.quantity-expired)} ${product.unit}`,expired?`${expired} ${product.unit}`:'']
    })
    const extra=`<div class="meta"><div class="line"><b>Date:</b> ${fmtDate(today())}</div><div class="line"><b>Store / Location:</b> ${location}</div></div>`
    printReport(popup,'INVENTORY AUDIT CHECKLIST','System Record',['ITEM CODE','ITEM NAME','AVAILABLE','EXPIRED'],rows,extra,{portrait:true,checklist:true})
  }

  return <>{!authReady || !account ? authScreen : <div className="app-shell">
    <aside id="workspace-navigation-drawer" className={`sidebar ${mobileMenuOpen ? 'mobile-menu-open' : ''}`}>
      <div className="drawer-header"><div className="brand"><div className="brand-mark">S<span>+</span></div><div className="brand-copy"><strong>Stockroom <span className="brand-version">{__APP_VERSION__}</span></strong><small>INVENTORY CONTROL</small><span className="brand-credit">Developed by Jim Justin Poso</span></div></div><button type="button" className="drawer-close" aria-label="Close navigation menu" onClick={()=>setMobileMenuOpen(false)}><Icon name="close" size={18}/></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav id="workspace-navigation" aria-label="Main navigation">{nav.filter(item => item.id !== 'approvals' && (account.role === 'ADMIN' || (item.id !== 'access' && item.id !== 'audit' && item.id !== 'reports'))).map((item) => <button key={item.id} className={`nav-item ${view === item.id ? 'active' : ''}`} onClick={() => { setView(item.id); setMobileMenuOpen(false); setFilter(''); if(account.role==='ADMIN'&&item.id==='access')void loadMembers().catch(error=>setMessage(error instanceof Error?error.message:'Could not load Member accounts.'));if(account.role==='ADMIN'&&item.id==='audit')void loadAuditEvents().catch(error=>setMessage(error instanceof Error?error.message:'Could not load trail logs.'));if(item.id==='approvals')void loadRequests().catch(error=>setMessage(error instanceof Error?error.message:'Could not load requests.')) }}><Icon className="nav-icon" name={item.icon} size={19}/>{item.label}{item.id === 'approvals' && account.role === 'ADMIN' && pendingRequestCount > 0 && <span className="nav-count" aria-label={`${pendingRequestCount} pending approvals`}>{pendingRequestCount > 99 ? '99+' : pendingRequestCount}</span>}{item.id === 'restock' && <span className="nav-dot"/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="environment"><span className="green-dot"/><div><b>{isProductionEnvironment?'Production Environment':'Local prototype'}</b><small>{isProductionEnvironment?'Connected to Cloudflare D1':'Saved in local D1'}</small></div></div><div className="profile"><div className="avatar">{account.displayName.slice(0,2).toUpperCase()}</div><div><b>{account.displayName}</b><small>{account.role}</small></div><button className="more" aria-label="Sign out" onClick={async()=>{await apiFetch('/api/auth/logout',{method:'POST'});removeClientValue(LAST_ACTIVITY_KEY);removeClientValue(SESSION_EXPIRED_KEY);setAccount(null);setReady(false)}}><Icon name="logout" size={19}/></button></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><button type="button" className="mobile-menu-toggle" aria-label="Open navigation menu" aria-expanded={mobileMenuOpen} aria-controls="workspace-navigation-drawer" onClick={()=>setMobileMenuOpen(open=>!open)}><Icon className="mobile-menu-toggle-icon" name="menu" size={19}/>{account.role==='ADMIN'&&pendingRequestCount>0&&<span className="nav-count">{pendingRequestCount>99?'99+':pendingRequestCount}</span>}</button><div className="crumb">Workspace <span>/</span> <b>{pageTitle[view]}</b></div><div className="top-actions"><span className="today-label">{fmtDate(today())}</span><button type="button" className="icon-button theme-toggle" aria-label={theme==='dark'?'Switch to light mode':'Switch to dark mode'} aria-pressed={theme==='dark'} title={theme==='dark'?'Switch to light mode':'Switch to dark mode'} onClick={toggleTheme}><Icon name={theme==='dark'?'sun':'moon'} size={20}/></button><div className="avatar small-avatar">LU</div></div></header>
      {mobileMenuOpen && <button type="button" className="mobile-menu-backdrop" aria-label="Close navigation menu" onClick={()=>setMobileMenuOpen(false)}/>}
      <section className="page-content">
        <div className="page-heading"><div><div className="eyebrow">INVENTORY MANAGEMENT <span>-</span> STOCKROOM A</div><h1>{pageTitle[view]}</h1><p>{view === 'dashboard' ? (account.role === 'MEMBER' ? 'Your pinned items, recent transactions, and personal activity.' : 'A clear view of what is on hand, moving, and nearing expiry.') : view === 'items' ? 'Your item master and current available quantities.' : view==='archived'?'Review archived items and Member accounts. Restore records with their original IDs and history intact.':view==='expired'?'Review expired batches and record auditable disposals.':view === 'restock' ? 'Record incoming goods and create a traceable stock batch.' : view === 'issue' ? 'Issue stock using earliest eligible expiry first.' : view==='approvals'?'Review pending requests or check the status of your submissions.':'Review movement history and export inventory data.'}</p></div><div className="heading-actions">{view === 'dashboard' && account.role === 'ADMIN' && <button className="button secondary" onClick={() => setView('reports')}><Icon name="external-link" size={15}/>&nbsp; View reports</button>}{view === 'items' && <button className="button primary" onClick={() => { setEditingItemId(null); setItemForm({code:'',name:'',unit:'',brand:'',minimum:'0',storeLocation:'',openingBalance:'0'}); setItemCodeStatus('idle'); openItemDialog() }}><Icon name="add" size={15}/>&nbsp; Add item</button>}{view === 'restock' && <span className="status-pill"><span className="green-dot"/>Receiving open</span>}{account.role==='ADMIN'&&<button type="button" className="icon-button notification-button" aria-label="Enable desktop notifications for new requests" title="Enable desktop notifications for new requests" onClick={()=>{if('Notification'in window)void Notification.requestPermission();else setMessage('Desktop notifications are not supported in this browser.')}}><Icon name="notifications" size={20}/>{pendingRequestCount>0&&<i/>}</button>}</div></div>
         {view==='audit'&&account.role==='ADMIN' ? <section className="panel stock-panel"><div className="panel-heading"><div><h2>Audit events</h2><p>Review recorded account and inventory changes.</p></div><button type="button" className="button secondary" disabled={auditLoading} onClick={()=>void loadAuditEvents()}>{auditLoading?'Refreshing...':'Refresh logs'}</button></div>{auditLoading?<div className="loading" role="status"><span className="spinner"/>Loading audit logs...</div>:auditError?<div className="empty-state" role="alert"><b>Could not load audit logs</b><p>{auditError}</p><button type="button" className="button secondary" onClick={()=>void loadAuditEvents()}>Retry</button></div>:auditEvents.length?<div className="table-wrap"><table><thead><tr><th>DATE</th><th>ACTOR</th><th>EVENT</th><th>TARGET</th><th>SUMMARY</th></tr></thead><tbody>{auditEvents.map(event=><tr key={event.id}><td className="muted-cell date-cell">{fmtDate(event.createdAt)}</td><td>{event.actorName}</td><td>{event.eventType}</td><td>{event.targetType}{event.targetId===null?'':` #${event.targetId}`}</td><td>{event.summary}</td></tr>)}</tbody></table></div>:<Empty icon="audit" title="No audit events yet" text="Recorded changes will appear here."/>}</section> : loading ? <div className="loading"><span className="spinner"/>Loading local inventory...</div> : !ready ? <div className="empty-state"><Icon className="empty-icon" name="database" size={34}/><b>Local database is unavailable</b><p>Initialize the local D1 database, then try again.</p><button className="button secondary" onClick={() => void loadInventory()}>Retry</button></div> : <>
          {view==='archived'&&account.role==='ADMIN'&&<section className="panel stock-panel archived-records-panel"><div className="panel-heading"><div><h2>Archived records <span className="count-chip">{archivedRecords.length}</span></h2><p>Search and restore archived items or Member accounts. Restores keep the existing record and audit history.</p></div><button type="button" className="button secondary" disabled={archivedLoading} onClick={()=>void loadArchivedRecords()}>{archivedLoading?'Refreshing...':'Refresh'}</button></div><div className="archived-toolbar"><Search value={archivedQuery} onChange={setArchivedQuery} placeholder="Search name, code, email, or record ID..."/><label className="archived-filter-label">Type<select className="archived-filter" aria-label="Filter archived records by type" value={archivedTypeFilter} onChange={event=>setArchivedTypeFilter(event.target.value as typeof archivedTypeFilter)}><option value="ALL">All records</option><option value="ITEM">Items</option><option value="MEMBER">Members</option></select></label><label className="archived-filter-label">Sort by<select className="archived-filter" aria-label="Sort archived records" value={archivedSort} onChange={event=>setArchivedSort(event.target.value as typeof archivedSort)}><option value="NEWEST">Newest archived</option><option value="OLDEST">Oldest archived</option><option value="NAME">Name</option></select></label><span className="table-note">{filteredArchivedRecords.length} shown</span></div>{archivedLoading?<div className="loading" role="status"><span className="spinner"/>Loading archived records...</div>:archivedError?<div className="empty-state" role="alert"><b>Could not load archived records</b><p>{archivedError}</p><button type="button" className="button secondary" onClick={()=>void loadArchivedRecords()}>Try again</button></div>:filteredArchivedRecords.length?<div className="archived-record-list">{filteredArchivedRecords.map(record=><article className="archived-record" key={`${record.type}:${record.id}`}><div className="archived-record-main"><div className="archived-record-title"><span className="archived-record-icon"><Icon name={record.type==='ITEM'?'items':'users'} size={17}/></span><div><span className="archived-record-type">{record.type==='ITEM'?'Archived item':'Archived Member'}</span><h3>{record.name}</h3><small>{record.type==='ITEM'?`${record.code} · ${record.unit}`:record.email}</small></div></div><dl className="archived-record-details">{record.type==='ITEM'?<><div><dt>Brand / location</dt><dd>{[record.brand,record.storeLocation].filter(Boolean).join(' · ')||'—'}</dd></div><div><dt>On hand</dt><dd>{record.quantity.toLocaleString()} {record.unit}</dd></div></>:<><div><dt>Created</dt><dd>{fmtDate(record.createdAt)}</dd></div><div><dt>Account ID</dt><dd>#{record.id}</dd></div></>}<div><dt>Archived</dt><dd>{record.archivedAt?fmtDate(record.archivedAt):'Date not recorded'}</dd></div><div><dt>Archived by</dt><dd>{record.archivedBy||'Not recorded'}</dd></div></dl></div><div className="archived-record-actions"><button type="button" className="button secondary" disabled={restoringRecord===`${record.type}:${record.id}`} onClick={()=>restoreArchivedRecord(record)}><Icon name="archive" size={15}/>&nbsp; {restoringRecord===`${record.type}:${record.id}`?'Restoring...':'Restore'}</button></div></article>)}</div>:<Empty icon="archive" title={archivedRecords.length?'No matching records':'No archived records'} text={archivedRecords.length?'Try a different search or record type.':'Archived items and Member accounts will appear here.'}/>}</section>}
          {view === 'dashboard' && account.role === 'MEMBER' && <MemberDashboard movements={data.movements} getProduct={getProduct} products={data.products} pinnedItems={pinnedProducts} pinnedItemIds={pinnedProductIds} batches={data.batches} pinsLoading={pinnedItemsLoading} pinsError={pinnedItemsError} pinningItemIds={pinningItemIds} onRetryPins={()=>void loadPinnedItems()} onTogglePin={togglePinnedItem} />}
          {view === 'dashboard' && account.role === 'ADMIN' && <>
            <section className="panel location-overview-panel"><div className="panel-heading"><div><h2>Store / location inventory</h2><p>{locationRecordCounts.length} assigned locations · item counts, not stock units</p></div><button type="button" className="button secondary" onClick={()=>openLocationInventory('')}>View checklist</button></div>{locationRecordCounts.length?<div className="location-overview-list">{locationRecordCounts.map(({location,count})=><button type="button" className="location-overview-row" key={location} onClick={()=>openLocationInventory(location)}><span>{location}</span><strong>{count} {count===1?'item':'items'}</strong><Icon name="chevron-right" size={16}/></button>)}</div>:<Empty icon="items" title="No locations assigned" text="Active item records with a store/location will appear here."/>}</section>
            <div className="metric-grid"><article className="metric-card metric-card-clickable" role="link" tabIndex={0} aria-label="View all products" onClick={()=>openProductResults(null)} onKeyDown={event=>handleCardKeyDown(event,()=>openProductResults(null))}><div className="metric-top"><span>Total item types</span><Icon className="metric-icon blue" name="items" size={21}/></div><strong>{data.products.length}</strong><small>Active catalogue items</small><div className="metric-foot blue-text">Stockroom A <Icon name="chevron-right" size={12}/></div></article><article className="metric-card metric-card-clickable" role="link" tabIndex={0} aria-label="View inventory items" onClick={()=>openProductResults(null)} onKeyDown={event=>handleCardKeyDown(event,()=>openProductResults(null))}><div className="metric-top"><span>Units on hand</span><Icon className="metric-icon green" name="box-check" size={21}/></div><strong>{totals.reduce((sum, item) => sum + item.quantity, 0).toLocaleString()}</strong><small>Across {data.batches.filter((batch) => batch.quantity > 0).length} active batches</small><div className="metric-foot green-text">Local item balance <Icon name="external-link" size={12}/></div></article><article className="metric-card metric-card-clickable" role="link" tabIndex={0} aria-label="View low stock items" onClick={()=>openProductResults('LOW_STOCK')} onKeyDown={event=>handleCardKeyDown(event,()=>openProductResults('LOW_STOCK'))}><div className="metric-top"><span>Low stock</span><Icon className="metric-icon amber" name="warning" size={21}/></div><strong>{lowStock.length.toString().padStart(2, '0')}</strong><small>At or below minimum</small><div className="metric-foot amber-text">Needs attention <Icon name="warning" size={12}/></div></article><article className="metric-card metric-card-clickable" role="link" tabIndex={0} aria-label="View expiring inventory" onClick={openExpiringItems} onKeyDown={event=>handleCardKeyDown(event,openExpiringItems)}><div className="metric-top"><span>Expiring soon</span><Icon className="metric-icon red" name="audit" size={21}/></div><strong>{expiring.length.toString().padStart(2, '0')}</strong><small>Within {days} days</small><div className="metric-foot red-text">Review expiry dates <Icon name="chevron-right" size={12}/></div></article><article className="metric-card metric-card-clickable expired-metric-card" role="link" tabIndex={0} aria-label="View expired stock" onClick={openExpiredItems} onKeyDown={event=>handleCardKeyDown(event,openExpiredItems)}><div className="metric-top"><span>Expired Stock</span><Icon className="metric-icon red" name="trash" size={21}/></div><strong>{expiredCount.toString().padStart(2,'0')}</strong><small>Active batches past expiry</small><div className="metric-foot red-text">Review expired batches <Icon name="chevron-right" size={12}/></div></article><article className="metric-card metric-card-clickable archived-metric-card" role="link" tabIndex={0} aria-label="View archived records" onClick={()=>{setView('archived');void loadArchivedRecords()}} onKeyDown={event=>handleCardKeyDown(event,()=>{setView('archived');void loadArchivedRecords()})}><div className="metric-top"><span>Archived Records</span><Icon className="metric-icon amber" name="archive" size={21}/></div><strong>{archivedLoading||archivedError?'—':archivedRecords.length.toString().padStart(2,'0')}</strong><small>{archivedError?'Archive count unavailable':'Items and Member accounts'}</small><div className="metric-foot amber-text">Review archived records <Icon name="chevron-right" size={12}/></div></article></div>
            <section className="panel expiry-panel"><div className="panel-heading"><div><h2>Expiry watch</h2><p>Lots approaching their date</p></div><SearchableSelect ariaLabel="Expiry window" value={days} onChange={setDays} options={[{value:'15',label:'15 days'},{value:'30',label:'30 days'},{value:'60',label:'60 days'},{value:'90',label:'90 days'}]}/></div>{expiring.length ? <div className="expiry-list">{expiring.map((batch) => { const product = getProduct(batch.productId); return <div className="expiry-row expiry-row-clickable" key={batch.id} role="link" tabIndex={0} aria-label={`View ${product?.name ?? 'item'} batch ${batch.batchId}`} onClick={()=>{setSelectedExpiredBatch(batch)}} onKeyDown={event=>handleCardKeyDown(event,()=>setSelectedExpiredBatch(batch))}><Icon className="expiry-symbol" name="audit" size={20}/><div className="expiry-info"><b>{product?.name}</b><small>{batch.batchId} - {batch.quantity} {product?.unit}</small></div><span className={`expiry-date ${batch.expiry < today() ? 'expired' : ''}`}>{fmtDate(batch.expiry)}</span></div> })}</div> : <Empty icon="approvals" title="Nothing nearing expiry" text={`No active lots expire within ${days} days.`}/>}<button className="expiry-link" onClick={() => setView('reports')}>Open stock report <Icon name="chevron-right" size={13}/></button></section>
            <section className="panel stock-panel"><div className="panel-heading"><div><h2>Stock at a glance</h2><p>Current item-wide balance against minimum level</p></div><button className="text-button" onClick={() => setView('items')}>View item catalogue <Icon name="chevron-right" size={13}/></button></div><ProductTable rows={filteredProducts.slice(0, 5)} query={filter} setQuery={setFilter} batches={data.batches} onProductSelect={openProduct}/></section>
          </>}
          {view === 'expired' && <section className="panel stock-panel expired-stock-panel"><div className="panel-heading"><div><h2>{expiredFilter==='ACTIVE'?'Active batches':expiredFilter==='EXPIRING'?'Expiring soon':expiredFilter==='EXPIRED'?'Expired batches':'Disposed batches'} ({filteredExpiredBatches.length})</h2><p>{account.role==='ADMIN'?'Review batch balances and audited stock disposals.':'Read-only inventory and disposal history.'}</p></div></div><div className="toolbar"><div className="filter-tabs inventory-status-tabs" role="group" aria-label="Batch status filter">{(['ACTIVE','EXPIRING','EXPIRED','DISPOSED'] as const).map(status=><button key={status} type="button" className={`filter-tab inventory-status-tab${expiredFilter===status?' selected':''}`} aria-pressed={expiredFilter===status} onClick={()=>setExpiredFilter(status)}>{status==='ACTIVE'?'Active':status==='EXPIRING'?'Expiring soon':status==='EXPIRED'?'Expired':'Disposed'}</button>)}</div><Search value={expiredQuery} onChange={setExpiredQuery} placeholder="Search item, brand, or batch..."/><span className="table-note">{filteredExpiredBatches.reduce((sum,b)=>sum+b.quantity,0).toLocaleString()} remaining units</span></div>{filteredExpiredBatches.length?<div className="table-wrap"><table><thead><tr><th>ITEM</th><th>BRAND</th><th>BATCH</th><th>EXPIRY DATE</th><th>REMAINING QTY</th><th>DISPOSED DATE</th><th>DISPOSED BY</th><th>STATUS</th>{account.role==='ADMIN'&&<th>ACTIONS</th>}</tr></thead><tbody>{filteredExpiredBatches.map(batch=>{const product=getProduct(batch.productId),batchHistory=disposals.filter(d=>d.batchDbId===batch.id),latest=batchHistory[0],status=batchHistory.length?'Disposed':batch.expiry&&batch.expiry<today()?'Expired':'Active';return <tr key={batch.id}><td>{product?.name}</td><td>{product?.brand||'-'}</td><td>{batch.batchId}</td><td>{batch.expiry?fmtDate(batch.expiry):'-'}</td><td>{batch.quantity} {product?.unit}</td><td>{latest?fmtDate(latest.date):'-'}</td><td>{latest?.disposedBy??'-'}</td><td><span className={`badge inventory-status-badge ${status.toLowerCase()}`}><i/>{status}</span></td>{account.role==='ADMIN'&&<td><div className="expired-actions"><button type="button" className="button secondary" onClick={()=>setSelectedExpiredBatch(batch)}>View details</button>{batch.quantity>0&&batch.expiry<today()&&<button type="button" className="button secondary dispose-button" onClick={()=>beginBatchDisposal(batch)}>Dispose</button>}</div></td>}</tr>})}</tbody></table></div>:<Empty icon="audit" title="No matching batches" text="Try another search or select a different status."/>}</section>}
          {view === 'items' && <><div className="expiry-summary-grid"><article className="expiry-summary-card soon"><span>Expiring soon</span><strong>{expiringSoonCount}</strong><small>Active batches within {days} days</small></article><article className="expiry-summary-card expired"><span>Expired</span><strong>{expiredCount}</strong><small>Active batches past expiry</small></article></div><section className="panel stock-panel"><div className="panel-heading"><div><h2>{productStatusFilter==='LOW_STOCK'?'Low stock items':'All items'} <span className="count-chip">{productStatusFilter==='LOW_STOCK'?visibleProducts.length:data.products.length}</span></h2><p>{productStatusFilter==='LOW_STOCK'?'Items at or below their minimum stock level.':'Search and review current stock by item.'}</p>{productStatusFilter==='LOW_STOCK'&&<button type="button" className="text-button product-filter-clear" onClick={()=>setProductStatusFilter(null)}>Clear low-stock filter <Icon name="close" size={13}/></button>}</div><button className="button secondary" onClick={() => exportCsv('items')}><Icon name="reports" size={15}/>&nbsp; Export list</button></div><ProductTable rows={visibleProducts} query={filter} setQuery={setFilter} batches={data.batches} onProductSelect={openProduct} onArchive={item=>void archiveItem(item).catch(error=>setMessage(error instanceof Error?error.message:'Could not archive item.'))} canArchive={account.role==='ADMIN'} onDelete={confirmPermanentDeleteItem} canDelete={account.role==='ADMIN'} deletingItemId={deletingItemId} onEdit={startItemEdit} canEdit={account.role==='ADMIN'} canPin={account.role==='MEMBER'} pinnedItemIds={pinnedProductIds} pinningItemIds={pinningItemIds} onTogglePin={item=>void togglePinnedItem(item)}/></section>{itemDialogOpen && createPortal(<div className="item-dialog-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)closeItemDialog()}}><section className="item-dialog panel form-panel" ref={itemDialogRef} role="dialog" aria-modal="true" aria-labelledby="item-dialog-title" tabIndex={-1}><div className="panel-heading"><div><h2 id="item-dialog-title">{editingItemId?'Edit item':account.role==='MEMBER'?'Request a new item':'Add item'}</h2><p>{account.role==='MEMBER'?'An Admin must approve this request before the item is added.':'Catalogue changes are an Admin responsibility.'}</p></div><button ref={itemDialogCloseRef} type="button" className="receipt-review-close" aria-label="Close item form" onClick={closeItemDialog}><Icon name="close" size={18}/></button></div>{scanTarget?.type==='new-item'&&<div className="item-scanner-panel"><div className="scanner-header"><div><h2>Scan item barcode</h2><p>Center the product barcode in the camera view. Keep it steady and close enough for the lines and digits to look sharp.</p></div><button type="button" className="scanner-close" aria-label="Close scanner" onClick={closeScanner}><Icon name="close" size={17}/></button></div><video ref={scanVideo} className="scanner-video" muted playsInline aria-label="Live barcode camera preview"/><p className="scanner-feedback" role="status">{scanError || (scanStarting?'Starting barcode scanner...':scanActive?'Scanner is on. Center the barcode and hold steady.':'Scanner is off. Tap Start scanning below.')}</p><div className="scanner-actions">{scanError.startsWith('No item matches barcode')&&<button type="button" className="button primary" onClick={addItemFromScanner}>Add this item</button>}<button type="button" className="button secondary" onClick={closeScanner}>Close scanner</button><button type="button" className="button primary" disabled={scanStarting || scanActive} onClick={()=>void startScanner()}>{scanStarting?'Starting...':scanActive?'Scanning...':'Start scanning'}</button></div></div>}<form className="form-grid" onSubmit={addItem}>{scanTarget?.type!=='new-item'&&<div className="scan-item-field new-item-code-field"><Field label="Item code" required><input required maxLength={80} className={itemCodeStatus === "duplicate" ? "item-code-duplicate" : undefined} aria-invalid={itemCodeStatus === "duplicate"} aria-describedby={itemCodeStatus === "duplicate" ? "item-code-duplicate-message" : undefined} value={itemForm.code} onChange={(e) => { const code=e.target.value; setItemForm({ ...itemForm, code }); void checkItemCode(code); }}/></Field>{itemCodeStatus === "duplicate" && <p id="item-code-duplicate-message" className="item-code-error" role="alert">Item ID already exists and has already been recorded.</p>}<button type="button" className="button secondary scan-button" onClick={()=>{prepareScanSound();setScanError('');setScanTarget({type:'new-item'})}}><Icon name="scan" size={18}/><span>Scan barcode</span></button></div>}<Field label="Item name" required><input required maxLength={160} value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} placeholder="Product name"/></Field><Field label="Unit" required><input required list="item-unit-suggestions" maxLength={80} value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })} placeholder="Box, pack, or each..."/><datalist id="item-unit-suggestions">{unitSuggestions.map(value=><option key={value} value={value}/>)}</datalist></Field><Field label="Brand"><input list="item-brand-suggestions" maxLength={160} value={itemForm.brand} onChange={(e) => setItemForm({ ...itemForm, brand: e.target.value })} placeholder="Optional"/><datalist id="item-brand-suggestions">{brandSuggestions.map(value=><option key={value} value={value}/>)}</datalist></Field><Field label="Store / location"><input list="item-location-suggestions" maxLength={160} value={itemForm.storeLocation} onChange={e=>setItemForm({...itemForm,storeLocation:e.target.value})} placeholder="e.g. Main store / Shelf A3"/><datalist id="item-location-suggestions">{storeLocationSuggestions.map(value=><option key={value} value={value}/>)}</datalist></Field><Field label="Opening balance" required><input type="number" min="0" step="1" required={editingItemId===null} readOnly={editingItemId!==null} value={itemForm.openingBalance} onChange={e=>setItemForm({...itemForm,openingBalance:e.target.value})}/></Field><Field label="Minimum stock"><input type="number" min="0" step="1" value={itemForm.minimum} onChange={(e) => setItemForm({ ...itemForm, minimum: e.target.value })}/></Field><div className="form-note full-span"><Icon name="info" size={17}/><div><b>Opening balance is immutable</b><p>It is recorded once when the item is created. Without an expiry date, it can be issued only after dated eligible batches.</p></div></div><div className="form-submit"><button disabled={submitting.item||itemCodeStatus==='duplicate'||itemCodeStatus==='checking'||itemCodeStatus==='error'} className="button primary">{submitting.item?'Submitting...':editingItemId?'Save changes':account.role==='MEMBER'?'Add item request':'Add item'}</button>{editingItemId&&<button type='button' className='button secondary' onClick={()=>{setEditingItemId(null);setItemForm({code:'',name:'',unit:'',brand:'',minimum:'0',storeLocation:'',openingBalance:'0'})}}>Cancel</button>}</div></form></section></div>, document.body)}</>}
          {view === 'suppliers' && <><section className="panel stock-panel"><div className="panel-heading"><div><h2>Supplier directory <span className="count-chip">{data.suppliers.length}</span></h2><p>Suppliers available for stock receipts.</p></div></div>{data.suppliers.length ? <div className="table-wrap"><table><thead><tr><th>SUPPLIER</th><th>CONTACT PERSON</th><th>CONTACT NUMBER</th><th>STATUS</th></tr></thead><tbody>{data.suppliers.map((supplier) => <tr key={supplier.id}><td><div className="item-cell"><span className="item-symbol">{supplier.name.slice(0,1).toUpperCase()}</span><div><b>{supplier.name}</b><small>Supplier record #{supplier.id}</small></div></div></td><td>{supplier.contactPerson||'-'}</td><td>{supplier.contactNumber||'-'}</td><td><span className={`badge ${supplier.active ? 'good' : 'warning'}`}><i/>{supplier.active ? 'Active' : 'Inactive'}</span></td></tr>)}</tbody></table></div> : <Empty icon="suppliers" title="No suppliers yet" text="Add your first supplier below."/>}</section><section className="panel form-panel"><div className="panel-heading"><div><h2>Add supplier</h2><p>Supplier names must be unique.</p></div></div><form className="form-grid" onSubmit={addSupplier}><Field label="Supplier name" required><input required maxLength={160} value={supplierForm.name} onChange={(e) => setSupplierForm({ ...supplierForm, name:e.target.value })} placeholder="Company or supplier name"/></Field><Field label="Contact person"><input maxLength={160} autoComplete="name" value={supplierForm.contactPerson} onChange={e=>setSupplierForm({...supplierForm,contactPerson:e.target.value})} placeholder="Optional contact name"/></Field><Field label="Contact number"><input type="tel" maxLength={40} autoComplete="tel" value={supplierForm.contactNumber} onChange={e=>setSupplierForm({...supplierForm,contactNumber:e.target.value})} placeholder="Optional phone number"/></Field><div className="form-submit"><button disabled={submitting.supplier} className="button primary"><Icon name="add" size={15}/>&nbsp; {submitting.supplier?'Adding...':'Add supplier'}</button></div></form></section></>}
          {view === 'restock' && <div className="single-column">
            <section className="panel form-panel">
              <div className="panel-heading">
                <div>
                  <h2>New stock receipt</h2>
                  <p>Members and Admins can post receipts directly to inventory; no receipt approval is required. Expiry dates are optional.</p>
                </div>
                <span className="required-note">* Required fields</span>
              </div>
              {data.products.length ? (
                <form className="form-grid receipt-form" onSubmit={recordReceipt}>
                  <section className="receipt-batch-details">
                    <h3>Batch and supplier details</h3>
                    <div className="receipt-shared-grid">
                      <Field label="Supplier">
                        <SearchableSelect
                          ariaLabel="Supplier"
                          value={receiveSupplier}
                          placeholder="Select supplier (optional)"
                          options={data.suppliers.filter(supplier => supplier.active).map(supplier => ({ value: String(supplier.id), label: supplier.name }))}
                          onChange={value => {
                            setReceiveSupplier(value)
                            const selected = data.suppliers.find(supplier => supplier.id === Number(value))
                            if (selected) setReceiveParty(selected.name)
                          }}
                        />
                      </Field>
                      <Field label="Supplier batch number">
                        <input maxLength={120} value={supplierBatch} onChange={event => setSupplierBatch(event.target.value)} placeholder="Optional supplier lot ID" />
                      </Field>
                      <Field label="Received from" required>
                        <input required list="received-from-suggestions" maxLength={200} value={receiveParty} onChange={event => setReceiveParty(event.target.value)} placeholder="Supplier or source" />
                        <datalist id="received-from-suggestions">
                          {receivedFromSuggestions.map(value => <option key={value} value={value} />)}
                        </datalist>
                      </Field>
                      <Field label="Receiving reference">
                        <input maxLength={120} value={receiptReference} onChange={event => setReceiptReference(event.target.value)} placeholder="Inspection or delivery reference" />
                      </Field>
        </div>
      </section>
                  <section className="receipt-lines">
                    <div className="receipt-lines-heading">
                      <div>
                        <h3>Items to receive</h3>
                        <p>Add one row for each item or expiry lot. Leave expiry blank for items with no expiration date.</p>
                      </div>
                    </div>
                    <section className="bulk-entry-panel" aria-label="AI-assisted bulk item entry">
                      <div className="bulk-entry-heading"><div><b>AI-assisted bulk entry</b><p>Paste an item and whole-number quantity per line. Optionally add an expiry date for receipts. Matching runs locally; nothing is saved during analysis.</p></div></div>
                      <label className="bulk-entry-label" htmlFor="receipt-bulk-entry">Paste receipt items</label>
                      <textarea id="receipt-bulk-entry" rows={4} value={receiptBulkText} onChange={event=>{setReceiptBulkText(event.target.value);setReceiptBulkRows(null)}} placeholder={'chicken mince,5,12.12.26\nChicken,10,01.10.28\nSugar 10'} />
                      <button type="button" className="button secondary" disabled={!receiptBulkText.trim()} onClick={()=>setReceiptBulkRows(analyzeBulkEntry(receiptBulkText,'RECEIPT'))}>Analyze</button>
                      {receiptBulkRows&&<BulkEntryPreview rows={receiptBulkRows} products={data.products} kind="RECEIPT" onChoose={(index,id)=>setReceiptBulkRows(current=>current?.map((row,rowIndex)=>rowIndex===index?{...row,productId:id,suggestionId:'',error:''}:row)??null)} onApply={()=>applyBulkRows(receiptBulkRows,'RECEIPT')} />}
                    </section>
                    {receiptItems.map((item, index) => (
                      <div className="receipt-line" key={index}>
                        <div className="receipt-line-title">
                          <b>Item {index + 1}</b>
                          {receiptItems.length > 1 && (
                            <button type="button" className="text-button" aria-label={`Remove item row ${index + 1}`} onClick={() => setReceiptItems(rows => rows.filter((_, rowIndex) => rowIndex !== index))}>
                              <Icon name="close" size={14} />&nbsp; Remove
                            </button>
                          )}
                        </div>
                        <div className="scan-item-field">
                          <Field label="Item" required>
                            <SearchableSelect
                              ariaLabel={`Item for receipt row ${index + 1}`}
                              required
                              value={item.productId}
                              placeholder="Select an item"
                              options={data.products.map(product => ({ value: String(product.id), label: `${product.name} - ${product.code}` }))}
                              onChange={value => setReceiptItems(rows => rows.map((row, rowIndex) => rowIndex === index ? { ...row, productId: value } : row))}
                            />
                          </Field>
                          <button type="button" className="button secondary scan-button" onClick={() => { prepareScanSound(); setScanError(''); setScanTarget({ type: 'receipt', lineIndex: index }) }}>
                            <Icon name="scan" size={18} /><span>Scan barcode</span>
                          </button>
                        </div>
                        <Field label="Quantity received" required>
                          <input
                            ref={element => { if (element) receiptQuantityInputs.current.set(index, element); else receiptQuantityInputs.current.delete(index) }}
                            required type="number" min="1" step="1" value={item.quantity}
                            onChange={event => setReceiptItems(rows => rows.map((row, rowIndex) => rowIndex === index ? { ...row, quantity: event.target.value } : row))}
                            placeholder="Whole number"
                          />
                        </Field>
                        <Field label="Expiry date (optional)">
                          <input
                            aria-label={`Expiry date for receipt row ${index + 1} (optional)`}
                            type="date" value={item.expiry}
                            onChange={event => setReceiptItems(rows => rows.map((row, rowIndex) => rowIndex === index ? { ...row, expiry: event.target.value } : row))}
                          />
                          {!item.expiry && <small className="optional-expiry-note">No date entered - no expiration date</small>}
                        </Field>
                      </div>
                    ))}
                    <button type="button" className="button secondary add-receipt-item" onClick={() => setReceiptItems(rows => [...rows, { productId: '', quantity: '', expiry: '' }])}>
                      <><Icon name="add" size={15} />&nbsp; Save receipt batch</>
                    </button>
                  </section>
                  <div className="form-note full-span">
                    <Icon name="info" size={17} />
                    <div>
                      <b>FEFO tracking enabled</b>
                      <p>Each item/expiry row creates its own stock batch; expiry is optional. Issues use earliest dated eligible stock first, then batches without expiry.</p>
                    </div>
                  </div>
                    <section className="receipt-preview full-span" aria-live="polite">
                    <div className="receipt-review-header">
                      <div>
                        <span className="receipt-review-kicker">RESTOCK PREVIEW</span>
                        <h3>Review before submission</h3>
                        <p>Updates as you edit the receipt details.</p>
                      </div>
                    </div>
                    <div className="receipt-review-details">
                      <div><span>Supplier</span><b>{data.suppliers.find(supplier => supplier.id === Number(receiveSupplier))?.name || '-'}</b></div>
                      <div><span>Received from / source</span><b>{receiveParty.trim() || '-'}</b></div>
                      <div><span>Supplier batch number</span><b>{supplierBatch.trim() || '-'}</b></div>
                      <div><span>Receiving reference</span><b>{receiptReference.trim() || '-'}</b></div>
                    </div>
                    <div className="receipt-review-table-wrap">
                      <table className="receipt-review-table">
                        <thead><tr><th>Product / SKU</th><th>Quantity</th><th>Expiry date</th></tr></thead>
                        <tbody>
                          {receiptPreviewItems.map(({ item: previewItem, product }, index) => (
                            <tr key={index}>
                              <td>{product?.name ?? 'Select an item'}<small>{product?.code ?? '-'}</small></td>
                              <td>{previewItem.quantity || '-'}{product?.unit ? ` ${product.unit}` : ''}</td>
                              <td>{previewItem.expiry || 'No expiration date'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                  <div className="form-submit full-span">
                    <button disabled={submitting.receipt} className="button primary">
                      <><Icon name="add" size={15} />&nbsp; Save receipt batch</>
                    </button>
                  </div>
                </form>
              ) : (
                <Empty icon="items" title="No items available" text="Add an item before recording a receipt." action="Go to items" onAction={() => setView('items')} />
              )}
            </section>
          </div>}
          {view === 'approvals' && <section className="panel stock-panel request-panel"><div className="panel-heading"><div><h2>{account.role==='ADMIN'?'Review requests':'My requests'}</h2><p>{account.role==='ADMIN'?'Approving applies the change once; declining keeps a history record without changing inventory.':'Requests stay out of shared inventory until an Admin approves them.'}</p></div><div className="request-heading-actions">{account.role==='ADMIN'&&pendingRequests.length>0&&<><span className="request-selection-count" aria-live="polite">{selectedPendingRequests.length} selected</span><button type="button" className="button primary" disabled={!selectedPendingRequests.length||bulkDecisionBusy} onClick={()=>confirmBulkDecision('APPROVE')}>{bulkDecisionBusy?'Processing...':'Approve selected'}</button><button type="button" className="button secondary" disabled={!selectedPendingRequests.length||bulkDecisionBusy} onClick={()=>confirmBulkDecision('DECLINE')}>Reject selected</button></>}<button className="button secondary" disabled={bulkDecisionBusy} onClick={()=>void loadRequests().catch(e=>setMessage(e instanceof Error?e.message:'Could not refresh requests.'))}>Refresh</button></div></div>{requests.length?<div className="table-wrap"><table><thead><tr>{account.role==='ADMIN'&&<th className="request-select-column"><input type="checkbox" aria-label="Select all pending requests" checked={allPendingSelected} disabled={!pendingRequests.length||bulkDecisionBusy} onChange={toggleAllPendingRequests}/></th>}<th>SUBMITTED</th>{account.role==='ADMIN'&&<th>REQUESTER</th>}<th>TYPE & REQUEST DETAILS</th><th>STATUS</th><th>REVIEW</th></tr></thead><tbody>{requests.map(request=><tr key={`${request.id}-${request.revision}`}>{account.role==='ADMIN'&&<td className="request-select-column">{request.status==='PENDING'&&<input type="checkbox" aria-label={`Select request ${request.id} from ${request.requesterName}`} checked={selectedRequestIds.has(request.id)} disabled={bulkDecisionBusy} onChange={()=>toggleRequestSelection(request.id)}/>}</td>}<td className="request-date">{request.submittedAt}</td>{account.role==='ADMIN'&&<td>{request.requesterName}</td>}<td className="request-detail-cell"><strong className="request-type">{request.type==='ITEM'?'New item':request.type==='SUPPLIER'?'New supplier':request.type==='RECEIPT'?'Stock receipt':request.type==='ISSUE'?'Stock issue':request.type}</strong><span className="request-item-name">{request.type==='RECEIPT'?Array.isArray(request.payload.items)?request.payload.items.map((line,index)=>{const item=line as {productId?:number;quantity?:number;expiry?:string};const product=data.products.find(entry=>entry.id===item.productId);return <span className="request-receipt-item" key={`${request.id}-${index}`}>{product?.name??`Item #${item.productId??'?'}`}<small>{product?`Code: ${product.code} - `:''}{item.quantity??'-'}{product?.unit?` ${product.unit}`:''} - Expires {item.expiry||'No expiration date'}</small></span>}):String(request.payload.name??'Item details unavailable'):request.type==='ISSUE'&&Array.isArray(request.payload.items)?request.payload.items.map((line,index)=>{const item=line as {productId?:number;quantity?:number};const product=data.products.find(entry=>entry.id===item.productId);return <span className="request-receipt-item" key={`${request.id}-${index}`}>{product?.name??`Item #${item.productId??'?'}`}<small>{product?`Code: ${product.code} - `:''}{item.quantity??'-'}{product?.unit?` ${product.unit}`:''}</small></span>}):request.itemName??'Item details unavailable'}</span>{request.type!=='RECEIPT'&&request.type!=='ISSUE'&&request.itemCode&&<small>Code: {request.itemCode}{request.itemUnit?` - ${request.itemUnit}`:''}</small>}<div className="request-facts">{request.type==='ITEM'?<><span><b>Code</b>{String(request.payload.code??'-')}</span><span><b>Unit</b>{String(request.payload.unit??'-')}</span><span><b>Brand</b>{String(request.payload.brand??'-')}</span><span><b>Minimum</b>{String(request.payload.minimum??'-')}</span></>:request.type==='SUPPLIER'?<><span><b>Contact person</b>{String(request.payload.contactPerson||'-')}</span><span><b>Contact number</b>{String(request.payload.contactNumber||'-')}</span></>:request.type==='RECEIPT'?<><span><b>Supplier batch</b>{String(request.payload.supplierBatch??'-')}</span><span><b>Received from</b>{String(request.payload.party??'-')}</span><span><b>Reference</b>{String(request.payload.reference??'-')}</span></>:<><span><b>Issued to</b>{String(request.payload.party??'-')}</span>{Boolean(request.payload.reference)&&<span><b>Reference</b>{String(request.payload.reference)}</span>}</>}</div></td><td><span className={`badge ${request.status==='APPROVED'?'good':request.status==='DECLINED'?'declined':'pending'}`}><i/>{request.status}</span></td><td className="request-review-cell">{request.status==='PENDING'&&account.role==='ADMIN'?<div className="request-actions"><button disabled={decidingRequest===request.id} className="button primary" onClick={()=>void decideRequest(request.id,'APPROVE').catch(e=>setMessage(e instanceof Error?e.message:'Decision failed.'))}>{decidingRequest===request.id?'Processing...':'Approve'}</button><button disabled={decidingRequest===request.id} className="button secondary" onClick={()=>void decideRequest(request.id,'DECLINE').catch(e=>setMessage(e instanceof Error?e.message:'Decision failed.'))}>{decidingRequest===request.id?'Processing...':'Reject'}</button></div>:request.status==='DECLINED'?<div className="request-decision-note"><span>{request.decisionAt} - {request.reviewerName??'Admin'}</span><p><strong>Rejection note:</strong> {request.note?.trim()||'No rejection note provided.'}</p></div>:request.status!=='PENDING'?<span><Icon name="box-check" size={14}/>&nbsp;{request.decisionAt} - {request.reviewerName??'Admin'}{request.note?` - ${request.note}`:''}</span>:'Awaiting review'}</td></tr>)}</tbody></table></div>:<Empty icon="approvals" title="No requests yet" text="Submitted requests and their decisions will appear here."/>}</section>}
          {view === 'reports' && account.role === 'ADMIN' && <section className="panel stock-panel"><div className="panel-heading"><div><h2>Movement ledger <span className="count-chip">{filteredMovements.length}</span></h2><p>Item-wide running balance with batch-level movement references.</p></div><div className="report-actions"><button type="button" className="button secondary" onClick={() => exportCsv('movements')}><Icon name="reports" size={15}/>&nbsp; Export report</button><button type="button" className="button primary" onClick={()=>setReportDialog({type:'PHYSICAL_COUNT',location:''})}>Physical Count / Stock Issued</button></div></div><div className="toolbar"><Search value={filter} onChange={setFilter} placeholder="Search item, batch, or recipient..."/><span className="report-date">DD-MM-YYYY - Asia/Dubai</span></div><MovementTable rows={filteredMovements} getProduct={getProduct} empty="No movements match your search." showBatch canManage={account.role==='ADMIN'} onRecordSelect={openMovement} onCorrect={row=>openTransactionAction('CORRECTION',row)} onReverse={row=>openTransactionAction('REVERSAL',row)} onAudit={row=>openTransactionAction('HISTORY',row)}/></section>}
          {view === 'access' && account.role === 'ADMIN' && <><section className="panel form-panel"><div className="panel-heading"><div><h2>Create Member account</h2><p>Members can post normal receipts and issues directly; Admins monitor the stock ledger.</p></div></div><form className="form-grid" onSubmit={createMember}><Field label="Member display name" required><input required maxLength={120} autoComplete="name" value={memberForm.displayName} onChange={e=>setMemberForm({...memberForm,displayName:e.target.value})} placeholder="Member name"/></Field><Field label="Email" required><input required type="email" maxLength={254} autoComplete="email" value={memberForm.email} onChange={e=>setMemberForm({...memberForm,email:e.target.value})} placeholder="member@example.com"/></Field><Field label="Temporary password (6-128 characters)" required><input required type="password" minLength={6} maxLength={128} autoComplete="new-password" value={memberForm.password} onChange={e=>setMemberForm({...memberForm,password:e.target.value})} placeholder="Set a temporary password"/></Field><div className="form-note full-span"><Icon name="info" size={17}/><div><b>Account security</b><p>Give the temporary password directly to the Member and ask them not to reuse a password from another account.</p></div></div><div className="form-submit full-span"><button className="button primary" disabled={memberBusy}>{memberBusy?'Creating...':<><Icon name="add" size={15}/>&nbsp; Create Member account</>}</button></div></form></section><section className="panel stock-panel"><div className="panel-heading"><div><h2>Member accounts <span className="count-chip">{members.length}</span></h2><p>Archived Members remain in history but cannot sign in.</p></div><button className="button secondary" onClick={()=>void loadMembers().catch(error=>setMessage(error instanceof Error?error.message:'Could not refresh Member list.'))}>Refresh</button></div>{members.length?<div className="table-wrap"><table><thead><tr><th>NAME</th><th>EMAIL</th><th>STATUS</th><th>CREATED</th><th>ACTION</th></tr></thead><tbody>{members.map(member=><tr key={member.id}><td>{member.displayName}</td><td>{member.email}</td><td>{member.active?'Active':'Archived'}</td><td>{fmtDate(member.createdAt)}</td><td>{member.active&&<button type="button" className="button danger" onClick={()=>void archiveMember(member)}>Archive</button>}</td></tr>)}</tbody></table></div>:<Empty icon="users" title="No Member accounts" text="Create a Member account to grant shared inventory access."/>}</section></>}
          {view === 'issue' && <div className="single-column"><section className="panel form-panel"><div className="panel-heading"><div><h2>New stock issue</h2><p>Issues post directly to inventory; Admins monitor the ledger. Eligible dated batches are allocated FEFO first.</p></div><span className="required-note">* Required fields</span><span className="fefo-tag"><Icon name="audit" size={15}/>&nbsp; FEFO</span></div>{data.products.length ? <form className="form-grid receipt-form" onSubmit={recordIssue}><section className="receipt-batch-details"><h3>Issue details</h3><div className="receipt-shared-grid"><Field label="Issued to" required><input required list="issued-to-suggestions" maxLength={200} value={issueParty} onChange={e=>setIssueParty(e.target.value)} placeholder="Person or department"/><datalist id="issued-to-suggestions">{issuedToSuggestions.map(value=><option key={value} value={value}/>)}</datalist></Field><Field label="Issue reference"><input maxLength={120} value={issueReference} onChange={e=>setIssueReference(e.target.value)} placeholder="Issue number (optional)"/></Field></div></section><section className="receipt-lines"><div className="receipt-lines-heading"><div><h3>Items to issue</h3><p>Add one or more items and their issue quantities.</p></div></div><section className="bulk-entry-panel" aria-label="AI-assisted bulk item entry"><div className="bulk-entry-heading"><div><b>AI-assisted bulk entry</b><p>Paste one item and whole-number quantity per line. Matching runs locally; nothing is saved during analysis.</p></div></div><label className="bulk-entry-label" htmlFor="issue-bulk-entry">Paste issue items</label><textarea id="issue-bulk-entry" rows={4} value={issueBulkText} onChange={event=>{setIssueBulkText(event.target.value);setIssueBulkRows(null)}} placeholder={'Hotdog 5\nButter 10\nSugar 10'}/><button type="button" className="button secondary" disabled={!issueBulkText.trim()} onClick={()=>setIssueBulkRows(analyzeBulkEntry(issueBulkText,'ISSUE'))}>Analyze</button>{issueBulkRows&&<BulkEntryPreview rows={issueBulkRows} products={data.products} kind="ISSUE" onChoose={(index,id)=>setIssueBulkRows(current=>current?.map((row,rowIndex)=>rowIndex===index?{...row,productId:id,suggestionId:'',error:''}:row)??null)} onApply={()=>applyBulkRows(issueBulkRows,'ISSUE')}/>}</section>{issueItems.map((item,index)=>{const available=data.batches.filter(batch=>batch.productId===Number(item.productId)&&batch.quantity>0&&(!batch.expiry||batch.expiry>=today())).reduce((sum,batch)=>sum+batch.quantity,0);return <div className="receipt-line" key={index}><div className="receipt-line-title"><b>Item {index+1}</b>{issueItems.length>1&&<button type="button" className="text-button" aria-label={`Remove item row ${index+1}`} onClick={()=>setIssueItems(rows=>rows.filter((_,rowIndex)=>rowIndex!==index))}><Icon name="close" size={14}/>&nbsp; Remove</button>}</div><div className="scan-item-field"><Field label="Item" required><SearchableSelect ariaLabel={`Issue item ${index+1}`} required value={item.productId} placeholder="Select an item" options={data.products.map(p=>({value:String(p.id),label:`${p.name} - ${p.code}`}))} onChange={productId=>setIssueItems(rows=>rows.map((row,rowIndex)=>rowIndex===index?{...row,productId}:row))}/></Field><button type="button" className="button secondary scan-button" onClick={()=>{prepareScanSound();setScanError('');setScanTarget({type:'issue'})}}><Icon name="scan" size={18}/><span>Scan barcode</span></button></div><Field label="Quantity to issue" required><input ref={element=>{if(element)issueQuantityInputs.current.set(index,element);else issueQuantityInputs.current.delete(index)}} required type="number" min="1" step="1" value={item.quantity} onChange={e=>setIssueItems(rows=>rows.map((row,rowIndex)=>rowIndex===index?{...row,quantity:e.target.value}:row))} placeholder="Whole number"/></Field>{item.productId&&<div className="issue-available-now" aria-live="polite"><span>Available now</span><strong>{available} {getProduct(Number(item.productId))?.unit??'units'}</strong></div>}</div>})}<button type="button" className="button secondary" onClick={()=>setIssueItems(rows=>[...rows,{productId:'',quantity:''}])}><Icon name="add" size={15}/>&nbsp; Add item</button></section><div className="form-note full-span"><Icon name="info" size={17}/><div><b>FEFO tracking enabled</b><p>Issues use the earliest eligible expiry first. Expired batches are excluded; opening balances are used after dated stock.</p></div></div>{issuePreviewItems.some(item=>item.item.productId)&&<section className="issue-preview receipt-preview full-span" aria-live="polite"><div className="receipt-review-header"><div><span className="receipt-review-kicker">ISSUE PREVIEW</span><h3>Review before submission</h3><p>Updates as you edit the issue details.</p></div></div><div className="receipt-review-details"><div><span>Issued to / department</span><b>{issueParty.trim()||'-'}</b></div><div><span>Issue reference</span><b>{issueReference.trim()||'-'}</b></div></div><div className="receipt-review-table-wrap"><table className="receipt-review-table issue-review-table"><thead><tr><th>Product / SKU</th><th>Quantity</th><th>Available</th><th>FEFO batch / expiry estimate</th></tr></thead><tbody>{issuePreviewItems.filter(({item})=>item.productId).map(({item,product,available,allocations},index)=><tr key={`${item.productId}-${index}`}><td>{product?.name??'Unknown item'}<small>{product?.code??'-'}</small></td><td>{item.quantity||'-'}{product?.unit?` ${product.unit}`:''}</td><td>{available} {product?.unit??'units'}</td><td>{allocations.length?allocations.map(allocation=><span className="issue-preview-allocation" key={`${allocation.batch}-${allocation.expiry}`}>{allocation.quantity} from {allocation.batch} — {allocation.expiry==='No expiry (opening balance)'?'No expiry (opening balance)':fmtDate(allocation.expiry)}</span>):'-'}</td></tr>)}</tbody></table></div></section>}<div className="form-submit full-span"><button disabled={submitting.issue} className="button primary">Record stock issue</button></div></form> : <Empty icon="items" title="No items available" text="Add an item before recording a stock issue." action="Go to items" onAction={()=>setView('items')} />}</section></div>}
        </>}
        <footer className="page-footer"><span>Stockroom <b>-</b> {isProductionEnvironment?'Production Environment':'Local browser prototype'}</span><span>Reports use DD-MM-YYYY - Asia/Dubai</span></footer>
      </section>
    </main>

     {locationInventoryDialog&&createPortal(<div className="receipt-review-backdrop location-inventory-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setLocationInventoryDialog(null)}}><section className="receipt-review-dialog location-inventory-dialog" ref={locationInventoryDialogRef} role="dialog" aria-modal="true" aria-labelledby="location-inventory-title" tabIndex={-1}><header className="receipt-review-header"><div><span className="receipt-review-kicker">INVENTORY AUDIT CHECKLIST</span><h2 id="location-inventory-title">Items by store / location</h2><p>{locationRecordCounts.length} assigned locations · active item records only</p></div><button ref={locationInventoryCloseRef} type="button" className="receipt-review-close" aria-label="Close location inventory" onClick={()=>setLocationInventoryDialog(null)}><Icon name="close" size={17}/></button></header><div className="location-inventory-controls"><Field label="Store / Location"><select aria-label="Store / Location" value={locationInventoryDialog.location} onChange={event=>setLocationInventoryDialog({location:event.target.value})}>{locationRecordCounts.map(({location})=><option key={location} value={location}>{location}</option>)}</select></Field><span>{locationItems.length} {locationItems.length===1?'item record':'item records'}</span></div>{locationItems.length?<div className="table-wrap location-inventory-table-wrap"><table className="location-inventory-table"><thead><tr><th>ITEM CODE</th><th>ITEM NAME</th><th>AVAILABLE</th><th>EXPIRED</th></tr></thead><tbody>{locationItems.map(item=><tr key={item.id}><td><b>{item.code}</b></td><td>{item.name}</td><td>{item.available.toLocaleString()} {item.unit}</td><td>{item.expired?`${item.expired.toLocaleString()} ${item.unit}`:'-'}</td></tr>)}</tbody></table></div>:<Empty icon="items" title="No active item records" text="Choose another location to view its checklist."/>}<footer className="receipt-review-actions"><button type="button" className="button secondary" onClick={()=>setLocationInventoryDialog(null)}>Close</button><button type="button" className="button primary" disabled={!locationItems.length} onClick={printLocationInventory}>Print / Save as PDF</button></footer></section></div>,document.body)}
     {reportDialog&&<div className="receipt-review-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget&&!reportBusy)setReportDialog(null)}}><section className="receipt-review-dialog report-dialog" role="dialog" aria-modal="true" aria-labelledby="location-report-title"><header className="receipt-review-header"><div><span className="receipt-review-kicker">REPORT EXPORT</span><h2 id="location-report-title">Print or download a report</h2><p>Choose the report and location. In the print dialog, select “Save as PDF” to download.</p></div><button type="button" className="receipt-review-close" aria-label="Close report dialog" disabled={reportBusy} onClick={()=>setReportDialog(null)}><Icon name="close" size={17}/></button></header><div className="form-grid report-dialog-fields"><Field label="Report type" required><select value={reportDialog.type} onChange={event=>setReportDialog({...reportDialog,type:event.target.value as ReportDialogState['type']})}><option value="PHYSICAL_COUNT">Physical Count Checklist</option><option value="STOCK_ISSUED">Stock Issued (this month)</option></select></Field><Field label="Store / Location" required><select value={reportDialog.location} onChange={event=>setReportDialog({...reportDialog,location:event.target.value})}><option value="">Unassigned / No location</option>{storeLocationSuggestions.map(location=><option key={location} value={location}>{location}</option>)}</select></Field></div><footer className="receipt-review-actions"><button type="button" className="button secondary" disabled={reportBusy} onClick={()=>setReportDialog(null)}>Cancel</button><button type="button" className="button primary" disabled={reportBusy} onClick={()=>void generateLocationReport()}>{reportBusy?'Preparing...':'Print / Save as PDF'}</button></footer></section></div>}
    {selectedExpiredBatch&&<div className="receipt-review-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)setSelectedExpiredBatch(null)}}><section className="receipt-review-dialog" role="dialog" aria-modal="true" aria-labelledby="expired-detail-title"><div className="receipt-review-header"><div><span className="receipt-review-kicker">EXPIRED BATCH DETAILS</span><h2 id="expired-detail-title">{getProduct(selectedExpiredBatch.productId)?.name??'Inventory item'}</h2><p>Expired batch information and current remaining quantity.</p></div><button type="button" className="receipt-review-close" aria-label="Close details" onClick={()=>setSelectedExpiredBatch(null)}><Icon name="close" size={17}/></button></div><div className="receipt-review-details"><div><span>Batch number</span><b>{selectedExpiredBatch.batchId}</b></div><div><span>Supplier batch</span><b>{selectedExpiredBatch.supplierBatch||'-'}</b></div><div><span>Expiry date</span><b>{selectedExpiredBatch.expiry?fmtDate(selectedExpiredBatch.expiry):'-'}</b></div><div><span>Expired quantity remaining</span><b>{selectedExpiredBatch.quantity} {getProduct(selectedExpiredBatch.productId)?.unit}</b></div><div><span>Latest disposal</span><b>{disposals.find(d=>d.batchDbId===selectedExpiredBatch.id)?fmtDate(disposals.find(d=>d.batchDbId===selectedExpiredBatch.id)!.date):'-'}</b></div><div><span>Disposed by</span><b>{disposals.find(d=>d.batchDbId===selectedExpiredBatch.id)?.disposedBy??'-'}</b></div><div><span>Batch status</span><b>{selectedExpiredBatch.quantity===0&&disposals.some(d=>d.batchDbId===selectedExpiredBatch.id)?'Disposed':'Expired'}</b></div></div><div className="receipt-review-actions">{selectedExpiredBatch.quantity>0&&<button type="button" className="button primary dispose-stock-detail-button" onClick={()=>beginBatchDisposal(selectedExpiredBatch)}>Dispose Stock</button>}<button type="button" className="button secondary" onClick={()=>setSelectedExpiredBatch(null)}>Done</button></div></section></div>}
    {disposalBatch&&<div className="receipt-review-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget&&!disposalBusy)setDisposalBatch(null)}}><section className="receipt-review-dialog disposal-dialog" role="dialog" aria-modal="true" aria-labelledby="disposal-title"><div className="receipt-review-header"><div><span className="receipt-review-kicker">STOCK DISPOSAL</span><h2 id="disposal-title">Dispose expired stock</h2><p>Records remain in disposal history, the stock ledger, and the audit trail.</p></div><button type="button" className="receipt-review-close" aria-label="Close disposal form" disabled={disposalBusy} onClick={()=>setDisposalBatch(null)}><Icon name="close" size={17}/></button></div><form className="form-grid disposal-form" onSubmit={recordDisposal}><Field label="Item name"><input readOnly value={getProduct(disposalBatch.productId)?.name??'Unknown item'}/></Field><Field label="Batch number"><input readOnly value={disposalBatch.batchId}/></Field><Field label="Expired quantity"><input readOnly value={`${disposalBatch.quantity} ${getProduct(disposalBatch.productId)?.unit??''}`}/></Field><Field label="Quantity to dispose" required><input type="number" min="1" max={disposalBatch.quantity} step="1" required value={disposalForm.quantity} onChange={event=>setDisposalForm({...disposalForm,quantity:event.target.value})}/></Field><Field label="Disposal reason"><input readOnly value="EXPIRED"/></Field><Field label="Disposal date" required><input type="date" required max={today()} value={disposalForm.date} onChange={event=>setDisposalForm({...disposalForm,date:event.target.value})}/></Field><Field label="Disposal notes"><textarea maxLength={2000} rows={3} value={disposalForm.notes} onChange={event=>setDisposalForm({...disposalForm,notes:event.target.value})} placeholder="Optional details"/></Field><div className="form-submit"><button type="button" className="button secondary" disabled={disposalBusy} onClick={()=>setDisposalBatch(null)}>Cancel</button><button className="button primary" disabled={disposalBusy}>{disposalBusy?'Recording...':'Record disposal'}</button></div></form></section></div>}
    {disposalBatch&&<div className="receipt-review-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget&&!disposalBusy)setDisposalBatch(null)}}><section className="receipt-review-dialog disposal-dialog" role="dialog" aria-modal="true" aria-labelledby="disposal-title"><div className="receipt-review-header"><div><span className="receipt-review-kicker">STOCK DISPOSAL</span><h2 id="disposal-title">Dispose expired stock</h2><p>Records remain in disposal history, the stock ledger, and the audit trail.</p></div><button type="button" className="receipt-review-close" aria-label="Close disposal form" disabled={disposalBusy} onClick={()=>setDisposalBatch(null)}><Icon name="close" size={17}/></button></div><form className="form-grid disposal-form" onSubmit={recordDisposal}><Field label="Item name"><input readOnly value={getProduct(disposalBatch.productId)?.name??'Unknown item'}/></Field><Field label="Batch number"><input readOnly value={disposalBatch.batchId}/></Field><Field label="Expired quantity"><input readOnly value={`${disposalBatch.quantity} ${getProduct(disposalBatch.productId)?.unit??''}`}/></Field><Field label="Quantity to dispose" required><input type="number" min="1" max={disposalBatch.quantity} step="1" required value={disposalForm.quantity} onChange={event=>setDisposalForm({...disposalForm,quantity:event.target.value})}/></Field><Field label="Disposal reason" required><select required value={disposalForm.reason} onChange={event=>setDisposalForm({...disposalForm,reason:event.target.value})}><option>Expired</option><option>Damaged</option><option>Contaminated</option><option>Returned to Supplier</option><option>Other</option></select></Field><Field label="Disposal date" required><input type="date" required max={today()} value={disposalForm.date} onChange={event=>setDisposalForm({...disposalForm,date:event.target.value})}/></Field><Field label="Disposal notes"><textarea maxLength={2000} rows={3} value={disposalForm.notes} onChange={event=>setDisposalForm({...disposalForm,notes:event.target.value})}/></Field><div className="form-submit"><button type="button" className="button secondary" disabled={disposalBusy} onClick={()=>setDisposalBatch(null)}>Cancel</button><button className="button primary" disabled={disposalBusy}>{disposalBusy?'Recording...':'Record disposal'}</button></div></form></section></div>}
    {receiptReview && <div className="receipt-review-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)setReceiptReview(null)}}><section className="receipt-review-dialog" role="dialog" aria-modal="true" aria-labelledby="receipt-review-title"><div className="receipt-review-header"><div><span className="receipt-review-kicker">RECEIPT CONFIRMATION</span><h2 id="receipt-review-title">Receipt saved</h2><p>Review the details recorded in the stockroom.</p></div><button type="button" className="receipt-review-close" aria-label="Close receipt review" onClick={()=>setReceiptReview(null)}><Icon name="close" size={17}/></button></div><div className="receipt-review-details"><div><span>Supplier</span><b>{receiptReview.supplier||'-'}</b></div><div><span>Received from</span><b>{receiptReview.receivedFrom||'-'}</b></div><div><span>Supplier batch number</span><b>{receiptReview.supplierBatch||'-'}</b></div><div><span>Receiving reference</span><b>{receiptReview.receivingReference||'-'}</b></div></div><div className="receipt-review-table-wrap"><table className="receipt-review-table"><thead><tr><th>Item</th><th>Barcode</th><th>Amount</th><th>Expiration</th></tr></thead><tbody>{receiptReview.lines.map((line,index)=><tr key={index}><td>{line.name}</td><td>{line.code||'-'}</td><td>{line.quantity}{line.unit&&' '+line.unit}</td><td>{line.expiry}</td></tr>)}{receiptReview.batches.length>0&&<tr className="receipt-review-batches"><td colSpan={4}><b>Stockroom batches:</b> {receiptReview.batches.join(', ')}</td></tr>}</tbody></table></div><div className="receipt-review-actions"><button type="button" className="button primary" onClick={()=>setReceiptReview(null)}>Done</button></div></section></div>}
    {scanTarget && scanTarget.type!=='new-item' && <div className="scanner-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)closeScanner()}}><section className="scanner-dialog" role="dialog" aria-modal="true" aria-labelledby="scanner-title" aria-describedby="scanner-help"><div className="scanner-header"><div><h2 id="scanner-title">Scan item barcode</h2><p id="scanner-help">Center the product barcode in the camera view. Keep it steady and close enough for the lines and digits to look sharp.</p></div><button type="button" className="scanner-close" aria-label="Close scanner" onClick={closeScanner}><Icon name="close" size={17}/></button></div><video ref={scanVideo} className="scanner-video" muted playsInline aria-label="Live barcode camera preview"/><p className="scanner-feedback" role="status">{scanError || (scanStarting?'Starting barcode scanner...':scanActive?'Scanner is on. Center the barcode and hold steady.':'Scanner is off. Tap Start scanning below.')}</p><div className="scanner-actions">{scanError.startsWith('No item matches barcode')&&<button type="button" className="button primary" onClick={addItemFromScanner}>Add this item</button>}<button type="button" className="button secondary" onClick={closeScanner}>Close scanner</button><button type="button" className="button primary" disabled={scanStarting || scanActive} onClick={()=>void startScanner()}>{scanStarting?'Starting...':scanActive?'Scanning...':'Start scanning'}</button></div></section></div>}
    {message && <AlertModal message={message} tone={messageTone} onClose={closeMessage}/>}
    {confirmation && !message && <AlertModal title={confirmation.title} message={confirmation.message} tone={confirmation.tone??"warning"} confirmLabel={confirmation.confirmLabel} cancelLabel="Cancel" onClose={()=>setConfirmation(null)} onConfirm={confirmation.onConfirm}/>}
    {transactionAction&&account.role==='ADMIN'&&createPortal(<div className="receipt-review-backdrop transaction-adjustment-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget&&!submitting.stockAdjustment)setTransactionAction(null)}}><section className="receipt-review-dialog transaction-adjustment-dialog" role="dialog" aria-modal="true" aria-labelledby="transaction-adjustment-title">
      <header className="receipt-review-header"><div><span className="receipt-review-kicker">STOCK TRANSACTION MANAGEMENT</span><h2 id="transaction-adjustment-title">{transactionAction.mode==='CORRECTION'?'Correct Stock Transaction':transactionAction.mode==='REVERSAL'?'Reverse Stock Transaction':'Transaction Audit History'}</h2><p>{transactionAction.mode==='HISTORY'?'Linked stock adjustments and immutable audit details.':transactionAction.mode==='REVERSAL'?'Are you sure you want to reverse this transaction? This action will update inventory quantities and cannot be undone directly.':'Correct the effective transaction quantity while preserving its original record.'}</p></div><button type="button" className="receipt-review-close" aria-label="Close transaction dialog" disabled={submitting.stockAdjustment} onClick={()=>setTransactionAction(null)}><Icon name="close" size={17}/></button></header>
      {transactionAction.mode==='HISTORY'?<div className="transaction-history-content">{adjustmentHistoryLoading?<div className="loading" role="status"><span className="spinner"/>Loading linked audit history...</div>:adjustmentHistory?<><div className="receipt-review-details"><div><span>Original transaction</span><b>{adjustmentHistory.transaction.reference||'#'+adjustmentHistory.transaction.id}</b></div><div><span>Type / status</span><b>{adjustmentHistory.transaction.type} - {adjustmentHistory.transaction.status}</b></div><div><span>Counterparty</span><b>{adjustmentHistory.transaction.counterparty}</b></div><div><span>Recorded by / date</span><b>{adjustmentHistory.transaction.recordedBy} - {fmtDate(adjustmentHistory.transaction.createdAt)}</b></div></div><div className="transaction-history-lines"><h3>Original item lines</h3>{adjustmentHistory.movements.map(line=><article key={line.id}><b>{line.itemName} ({line.itemCode})</b><span>{line.type} - {line.originalQuantity} {line.unit} recorded - {line.effectiveQuantity} {line.unit} effective - Batch {line.batchId}</span></article>)}</div>{adjustmentHistory.adjustments.length?adjustmentHistory.adjustments.map(adjustment=><article className="transaction-history-entry" key={adjustment.id}><header><b>{adjustment.type==='CORRECTION'?'Correction':'Reversal'} - {adjustment.reference||'#'+adjustment.transactionId}</b><span>{fmtDate(adjustment.createdAt)} - {adjustment.adminName} (Admin #{adjustment.adminId})</span></header><p><strong>Reason:</strong> {adjustment.reason}</p>{adjustment.targets.map(target=><div className="transaction-history-target" key={target.sourceMovementId}><b>{target.itemName} ({target.itemCode}) - Batch {target.sourceBatchId}</b><span>Effective quantity {target.quantityBefore} - {target.quantityAfter} {target.unit}</span>{target.effects.map(effect=><small key={effect.movementId}>{effect.type} {effect.quantity} - Batch {effect.batchId}{effect.expiryDate?' - Expires '+fmtDate(effect.expiryDate):''}</small>)}</div>)}</article>):<div className="empty-state"><b>No corrections or reversals recorded</b><p>The original transaction has no linked adjustment history.</p></div>}</>:null}<footer className="receipt-review-actions"><button type="button" className="button secondary" onClick={()=>setTransactionAction(null)}>Close</button></footer></div>:<form className="transaction-adjustment-form" onSubmit={submitTransactionAdjustment}><div className="receipt-review-details"><div><span>Item</span><b>{getProduct(transactionAction.movement.productId)?.name??'Inventory item'} ({getProduct(transactionAction.movement.productId)?.code??'?'})</b></div><div><span>Transaction reference</span><b>{transactionAction.movement.reference||'#'+transactionAction.movement.transactionId}</b></div><div><span>Transaction type</span><b>{transactionAction.movement.transactionType}</b></div><div><span>Original recorded quantity</span><b>{transactionAction.movement.quantity} {getProduct(transactionAction.movement.productId)?.unit??''}</b></div><div><span>Current effective quantity</span><b>{transactionAction.movement.effectiveQuantity} {getProduct(transactionAction.movement.productId)?.unit??''}</b></div><div><span>Batch</span><b>{transactionAction.movement.batchId}</b></div></div>
        {transactionAction.mode==='REVERSAL'&&<div className="reversal-line-preview"><b>All transaction lines</b>{adjustmentHistoryLoading?<div className="loading" role="status"><span className="spinner"/>Loading complete transaction lines...</div>:adjustmentHistory?.movements.length?adjustmentHistory.movements.map(line=><div key={line.id}><strong>{line.itemName} ({line.itemCode})</strong><span>{line.originalQuantity} {line.unit} recorded - {line.effectiveQuantity} {line.unit} effective - {line.type==='RECEIVED'?'Deduct':'Restore'} {line.effectiveQuantity} {line.unit} - Batch {line.batchId}</span></div>):<p className="transaction-history-error" role="alert">{adjustmentHistoryError||'No reversible movement lines were found. Close and reopen this dialog to retry.'}</p>}</div>}
        {transactionAction.mode==='CORRECTION'?<><Field label="Correct quantity" required><input type="number" min="0" step="1" required value={correctedQuantity} onChange={event=>setCorrectedQuantity(event.target.value)}/></Field><div className="adjustment-impact"><span>Calculated stock adjustment</span><b>{(()=>{const quantity=Number(correctedQuantity),delta=transactionAction.movement.transactionType==='RECEIPT'?quantity-transactionAction.movement.effectiveQuantity:transactionAction.movement.effectiveQuantity-quantity;return (delta>0?'+':'')+(Number.isFinite(delta)?delta:0)+' '+(getProduct(transactionAction.movement.productId)?.unit??'')})()}</b><small>The adjustment is applied to eligible batch balances. The original transaction remains unchanged.</small></div></>:<div className="adjustment-impact reversal-impact"><span>Expected reversal adjustment</span><b>{transactionAction.movement.transactionType==='RECEIPT'?'-':'+'}{transactionAction.movement.effectiveQuantity} {getProduct(transactionAction.movement.productId)?.unit??''}</b><small>This reverses the entire transaction, including all of its item lines. Later dependent movements, expired batches, or unavailable stock may block processing.</small></div>}
        <Field label={transactionAction.mode==='CORRECTION'?'Correction reason':'Reversal reason'} required><textarea required minLength={5} maxLength={2000} rows={4} value={adjustmentReason} onChange={event=>setAdjustmentReason(event.target.value)} placeholder="Explain why this stock transaction needs an adjustment."/></Field>
        <footer className="receipt-review-actions"><button type="button" className="button secondary" disabled={submitting.stockAdjustment} onClick={()=>setTransactionAction(null)}>Cancel</button><button type="submit" className="button primary" disabled={submitting.stockAdjustment||adjustmentReason.trim().length<5||(transactionAction.mode==='CORRECTION'&&(!Number.isSafeInteger(Number(correctedQuantity))||Number(correctedQuantity)<0))||(transactionAction.mode==='REVERSAL'&&(adjustmentHistoryLoading||!adjustmentHistory?.movements.length))}>{transactionAction.mode==='CORRECTION'?'Confirm Correction':'Confirm Reversal'}</button></footer></form>}
    </section></div>,document.body)}
     {transactionProcessing && createPortal(<div className="transaction-processing-backdrop" role="presentation" onMouseDown={event=>event.preventDefault()} onClick={event=>event.preventDefault()}><section ref={processingDialogRef} className="transaction-processing-dialog" role="dialog" aria-modal="true" aria-labelledby="transaction-processing-title" aria-describedby="transaction-processing-description" aria-busy="true" tabIndex={-1}><span className="transaction-processing-spinner" aria-hidden="true"/><h2 id="transaction-processing-title">Processing transaction</h2><p id="transaction-processing-description" role="status" aria-live="assertive">{transactionProcessingMessage}</p></section></div>, document.body)}
  </div>}</>
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) { return <label className="field"><span>{label}{required && <i>*</i>}</span>{children}</label> }
function SearchableSelect({ ariaLabel, value, options, onChange, placeholder = 'Select an option', required = false }: { ariaLabel: string; value: string; options: {value:string;label:string}[]; onChange: (value:string) => void; placeholder?: string; required?: boolean }) {

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const selected = options.find(option => option.value === value)
  const filtered = options.filter(option => option.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  useEffect(() => {
    if (!open) return
    const closeOnOutsideClick = (event: PointerEvent) => { if(event.target instanceof Node&&!root.current?.contains(event.target))setOpen(false) }
    document.addEventListener('pointerdown',closeOnOutsideClick)
    search.current?.focus()
    return () => document.removeEventListener('pointerdown',closeOnOutsideClick)
  },[open])
  function choose(option: {value:string;label:string}) { onChange(option.value);setQuery('');setOpen(false) }
  return <div className="searchable-select" ref={root}>
    <button type="button" className="searchable-select-trigger" aria-label={ariaLabel} aria-required={required||undefined} aria-haspopup="listbox" aria-expanded={open} onClick={()=>setOpen(state=>!state)} onKeyDown={event=>{if(event.key==='ArrowDown'||event.key==='Enter'||event.key===' '){event.preventDefault();setOpen(true)}}}>
      <span className={selected?'':'searchable-select-placeholder'} title={ariaLabel==='Item to receive'&&selected?selected.label:undefined}>{selected?.label??placeholder}</span><Icon className="searchable-select-chevron" name="chevron-down" size={15}/>
    </button>
    {open&&<div className="searchable-select-menu"><input ref={search} type="search" className="searchable-select-search" aria-label={`Search ${ariaLabel}`} placeholder="Type to search..." value={query} onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();setOpen(false)}else if(event.key==='ArrowDown'){event.preventDefault();(event.currentTarget.nextElementSibling?.querySelector('button') as HTMLButtonElement|null)?.focus()}else if(event.key==='Enter'&&filtered.length===1){event.preventDefault();choose(filtered[0])}}}/><div className="searchable-select-options" role="listbox" aria-label={ariaLabel}>{filtered.length?filtered.map(option=><button type="button" role="option" aria-selected={option.value===value} className={`searchable-select-option ${option.value===value?'selected':''}`} key={option.value} onClick={()=>choose(option)}>{option.label}</button>):<div className="searchable-select-empty">No matching options</div>}</div></div>}
  </div>
}
function BulkEntryPreview({rows,products,kind,onChoose,onApply}:{rows:BulkEntryRow[];products:Product[];kind:'ISSUE'|'RECEIPT';onChoose:(index:number,id:string)=>void;onApply:()=>void}) {
  const canApply=rows.length>0&&rows.every(row=>row.productId&&!row.error&&Number.isSafeInteger(Number(row.quantity))&&Number(row.quantity)>0)
  return <div className="bulk-preview" aria-live="polite"><div className="bulk-preview-scroll"><table><thead><tr><th>Item</th><th>Quantity</th>{kind==='RECEIPT'&&<th>Expiry date (MM.DD.YY)</th>}<th>Status</th></tr></thead><tbody>{rows.map((row,index)=>{const product=products.find(item=>item.id===Number(row.productId));const expiryDisplay=row.expiry?`${row.expiry.slice(5,7)}.${row.expiry.slice(8,10)}.${row.expiry.slice(2,4)}`:'';const suggestions=products.filter(option=>row.suggestionIds.includes(String(option.id)));return <tr key={`${row.source}-${index}`} className={row.error?'bulk-row-error':''}><td>{product?`${product.name} (${product.code})`:row.source}{!row.productId&&<select aria-label={`${suggestions.length?'Suggested':'Select'} item for line ${index+1}`} value="" onChange={event=>onChoose(index,event.target.value)}><option value="">{suggestions.length?'Choose a suggested item...':'No close match - correct the item name'}</option>{suggestions.map(option=><option key={option.id} value={option.id}>{option.name} - {option.code} (suggested)</option>)}</select>}</td><td>{row.quantity}</td>{kind==='RECEIPT'&&<td>{expiryDisplay||'-'}</td>}<td>{row.error|| (row.suggestionIds.includes(row.productId)?'Suggested match confirmed':'Exact match')}</td></tr>})}</tbody></table></div><button type="button" className="button primary bulk-apply" disabled={!canApply} onClick={onApply}>Approve &amp; use these lines</button><small>Approval only fills the existing form. Review its details and submit normally to record {kind==='ISSUE'?'the issue':'the receipt'}.</small></div>
}
function MemberDashboard({ movements, getProduct, products, pinnedItems, pinnedItemIds, batches, pinsLoading, pinsError, pinningItemIds, onRetryPins, onTogglePin }: {
  movements: Movement[]
  getProduct: (id:number) => Product | undefined
  products: Product[]
  pinnedItems: Product[]
  pinnedItemIds: Set<number>
  batches: Batch[]
  pinsLoading: boolean
  pinsError: string
  pinningItemIds: Set<number>
  onRetryPins: () => void
  onTogglePin: (item:Product) => void
}) {
  const [itemSearch,setItemSearch]=useState('')
  const recentMovements = [...movements].sort((a,b) => b.id-a.id).slice(0,5)
  const searchTerm=itemSearch.trim().toLocaleLowerCase()
  const matchingProducts=searchTerm?products.filter(item=>`${item.name} ${item.code} ${item.brand} ${item.storeLocation} ${item.unit}`.toLocaleLowerCase().includes(searchTerm)):[]
  const dateLabel = (date:string|null) => date ? fmtDate(date.slice(0,10)) : '—'

  return <div className="member-dashboard-grid">
    <section className="panel member-dashboard-panel member-pinned-panel" aria-labelledby="member-pinned-title">
      <div className="panel-heading"><div><h2 id="member-pinned-title">Pinned Items <span className="count-chip">{pinnedItems.length}</span></h2><p>Your saved items with current stock and expiration details.</p></div>{pinsError&&<button type="button" className="button secondary" onClick={onRetryPins}>Retry</button>}</div>
      <div className="member-pin-picker">
        <label className="search-box member-pin-search"><Icon name="search" size={18}/><input type="search" aria-label="Search inventory items to pin" placeholder="Search inventory items to pin..." value={itemSearch} onChange={event=>setItemSearch(event.target.value)}/>{itemSearch&&<button type="button" aria-label="Clear item search" onClick={()=>setItemSearch('')}><Icon name="close" size={14}/></button>}</label>
        {searchTerm&&<div className="member-pin-results" role="list" aria-label="Matching inventory items">{matchingProducts.length?matchingProducts.map(item=>{const isPinned=pinnedItemIds.has(item.id);const busy=pinningItemIds.has(item.id);return <article className="member-pin-result" role="listitem" key={item.id}><div className="member-pin-result-details"><b>{item.name}</b><small>{item.code} · {[item.unit,item.brand,item.storeLocation].filter(Boolean).join(' · ')||'Inventory item'} · On hand {item.quantity.toLocaleString()}</small>{isPinned&&<span className="pin-indicator"><Icon name="pin" size={12}/> Pinned</span>}</div><button type="button" className={`button secondary product-pin-button ${isPinned?'is-pinned':''}`} aria-label={`${isPinned?'Unpin':'Pin'} ${item.name}`} aria-pressed={isPinned} disabled={pinsLoading||Boolean(pinsError)||busy} onClick={()=>onTogglePin(item)}><Icon name="pin" size={14}/>&nbsp;{busy?(isPinned?'Unpinning...':'Pinning...'):isPinned?'Unpin':'Pin'}</button></article>}):<p className="member-pin-no-results">No active inventory items match “{itemSearch.trim()}”.</p>}</div>}
        {!searchTerm&&<p className="member-pin-hint">Search the active inventory to find items to pin. Archived items are not shown.</p>}
      </div>
      {pinsLoading?<div className="loading" role="status"><span className="spinner"/>Loading pinned items...</div>:pinsError?<div className="empty-state" role="alert"><b>Could not load pinned items</b><p>{pinsError}</p></div>:pinnedItems.length?<div className="table-wrap member-pinned-table-wrap"><table className="member-pinned-table"><thead><tr><th>ITEM NAME</th><th>AVAILABLE</th><th>EXPIRED</th><th>EXPIRATION DATE</th><th>MINIMUM LEVEL</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{pinnedItems.map(item=>{const itemBatches=batches.filter(batch=>batch.productId===item.id&&batch.quantity>0);const expired=itemBatches.filter(batch=>batch.expiry&&batch.expiry<today()).reduce((sum,batch)=>sum+batch.quantity,0);const available=Math.max(0,item.quantity-expired);const nextExpiry=itemBatches.filter(batch=>batch.expiry).sort((a,b)=>a.expiry.localeCompare(b.expiry)||a.id-b.id)[0];const status=expired>0?{label:'Expired',tone:'expired'}:available===0?{label:'Out of Stock',tone:'declined'}:available<=item.minimum?{label:'Low Stock',tone:'warning'}:{label:'In Stock',tone:'good'};return <tr key={item.id}><td><div className="table-item"><b>{item.name}</b><small>{item.code} - {item.unit}</small></div></td><td><b className="quantity">{available.toLocaleString()}</b> {item.unit}</td><td><span className={`inventory-quantity expired-quantity ${expired===0?'quantity-zero':''}`}>{expired.toLocaleString()} {item.unit}</span></td><td>{nextExpiry?fmtDate(nextExpiry.expiry):itemBatches.length?'No expiry':'—'}</td><td>{item.minimum.toLocaleString()} {item.unit}</td><td><span className={`badge ${status.tone}`}><i/>{status.label}</span></td><td><button type="button" className="button secondary member-unpin-button" disabled={pinsLoading||Boolean(pinsError)||pinningItemIds.has(item.id)} onClick={()=>onTogglePin(item)}>{pinningItemIds.has(item.id)?'Unpinning...':'Unpin'}</button></td></tr>})}</tbody></table></div>:<Empty icon="pin" title="No pinned items" text="Pin frequently used items from the item catalogue to monitor their stock here."/>}
    </section>
    <section className="panel member-dashboard-panel member-transactions-panel" aria-labelledby="member-transactions-title">
      <div className="panel-heading"><div><h2 id="member-transactions-title">My Recent Transactions</h2><p>Latest approved stockroom movements</p></div></div>
      {recentMovements.length ? <div className="table-wrap member-transactions-table"><table><thead><tr><th>DATE</th><th>ITEM</th><th>TYPE</th><th>QTY</th><th>STATUS</th><th>PARTY</th></tr></thead><tbody>{recentMovements.map(movement=>{const incoming=movement.type==='RECEIVED'||movement.type==='OPENING'||movement.type==='REVERSAL_IN';const label=movement.type==='REVERSAL_IN'?'Stock restored':movement.type==='REVERSAL_OUT'?'Stock deducted':movement.type==='DISPOSAL'?'Disposed':incoming?'Received':'Issued';return <tr key={movement.id}><td>{dateLabel(movement.date)}</td><td>{getProduct(movement.productId)?.name ?? 'Inventory item'}</td><td>{label}</td><td>{incoming?'+':'-'}{movement.quantity}</td><td>{movement.status==='CORRECTED'?'Corrected':movement.status==='REVERSED'?'Reversed':movement.status==='ADJUSTMENT'?'Adjustment':'Recorded'}</td><td>{movement.party}</td></tr>})}</tbody></table></div> : <Empty icon="issue" title="No transactions yet" text="Approved stock movements will appear here."/>}
      <p className="member-data-scope">These are recent approved stockroom movements visible to your account.</p>
    </section>
  </div>
}
function Empty({ icon, title, text, action, onAction }: { icon: IconName; title: string; text: string; action?: string; onAction?: () => void }) { return <div className="empty-state"><Icon className="empty-icon" name={icon} size={30}/><b>{title}</b><p>{text}</p>{action && <button className="button secondary" onClick={onAction}>{action}</button>}</div> }
function Search({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) { return <label className="search-box"><Icon name="search" size={18}/><input aria-label="Search records" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}/>{value && <button type="button" aria-label="Clear search" onClick={() => onChange('')}><Icon name="close" size={14}/></button>}</label> }
function ProductTable({ rows, query, setQuery, batches, onProductSelect, onArchive, canArchive=false, onEdit, canEdit=false, canDelete=false, deletingItemId=null, onDelete, canPin=false, pinnedItemIds=new Set<number>(), pinningItemIds=new Set<number>(), onTogglePin }: {
  rows: (Product & { quantity: number })[]
  query: string
  setQuery: (value: string) => void
  batches: Batch[]
  onProductSelect: (item: Product) => void
  onArchive?: (item:Product)=>void
  canArchive?:boolean
  onEdit?: (item:Product)=>void
  canEdit?:boolean
  onDelete?: (item:Product)=>void
  canDelete?:boolean
  deletingItemId?:number|null
  canPin?:boolean
  pinnedItemIds?:Set<number>
  pinningItemIds?:Set<number>
  onTogglePin?: (item:Product)=>void
}) {
  const showActions=canArchive||canEdit||canDelete||canPin
  return <>
    <div className="toolbar"><Search value={query} onChange={setQuery} placeholder="Search item, brand, location or code..."/><span className="table-note">{rows.length} items</span></div>
    {rows.length ? <div className="table-wrap"><table className="items-table"><thead><tr><th>ITEM</th><th>STORE / LOCATION</th><th>BRAND</th><th>ON HAND</th><th>AVAILABLE</th><th>EXPIRED</th><th>MIN. LEVEL</th><th>STATUS</th>{showActions&&<th>ACTION</th>}</tr></thead><tbody>{rows.map(item=>{
      const itemBatches=batches.filter(batch=>batch.productId===item.id&&batch.quantity>0)
      const expired=itemBatches.filter(batch=>batch.expiry&&batch.expiry<today()).reduce((sum,batch)=>sum+batch.quantity,0)
      const available=item.quantity-expired
      const status=expired>0?(available>0?{label:'Mixed Stock',tone:'warning'}:{label:'Expired Stock',tone:'expired'}):available===0?{label:'Out of Stock',tone:'expired'}:available<=item.minimum?{label:'Low Stock',tone:'warning'}:{label:'In Stock',tone:'good'}
      const isPinned=pinnedItemIds.has(item.id)
      const pinBusy=pinningItemIds.has(item.id)
      const ratio=item.minimum>0?Math.min(available/item.minimum,2):2
      return <tr key={item.id} className="data-row-clickable" tabIndex={0} aria-label={`View ${item.name} inventory details`} onClick={()=>onProductSelect(item)} onKeyDown={event=>{if((event.key==='Enter'||event.key===' ')&&event.target===event.currentTarget){event.preventDefault();onProductSelect(item)}}}>
        <td><div className="item-cell"><span className="item-symbol" aria-hidden="true">{item.name.slice(0,1)}</span><div><b>{item.name}</b><small>{item.code} - {item.unit}{canPin&&isPinned&&<span className="pin-indicator"><Icon name="pin" size={12}/> Pinned</span>}</small></div></div></td>
        <td>{item.storeLocation||'-'}</td><td className="muted-cell">{item.brand}</td><td><b className="quantity">{item.quantity}</b> <span className="muted-cell">{item.unit}</span></td><td><span className="inventory-quantity available-quantity">{available.toLocaleString()} Available</span></td><td><span className={`inventory-quantity expired-quantity ${expired===0?'quantity-zero':''}`}>{expired.toLocaleString()} Expired</span></td><td><div className="level-cell"><div className="level-track"><i className={available<=item.minimum?'low':''} style={{width:`${Math.max(4,ratio*50)}%`}}/></div><small>{item.minimum}</small></div></td><td><span className={`badge ${status.tone}`}><i/>{status.label}</span></td>
        {showActions&&<td className="product-actions">{canPin&&<button type="button" className={`button secondary product-pin-button ${isPinned?'is-pinned':''}`} aria-label={`${isPinned?'Unpin':'Pin'} ${item.name}`} aria-pressed={isPinned} disabled={pinBusy} onClick={event=>{event.stopPropagation();onTogglePin?.(item)}}><Icon name="pin" size={14}/>&nbsp;{pinBusy?(isPinned?'Unpinning...':'Pinning...'):isPinned?'Unpin':'Pin'}</button>} {canEdit&&<button type="button" className="button secondary" onClick={event=>{event.stopPropagation();onEdit?.(item)}}>Edit</button>} {canArchive&&<button type="button" className="button secondary" onClick={event=>{event.stopPropagation();onArchive?.(item)}}>Archive</button>} {canDelete&&<button type="button" className="button danger product-delete-button" aria-label={`Permanently delete ${item.name}`} disabled={deletingItemId===item.id} onClick={event=>{event.stopPropagation();onDelete?.(item)}}>{deletingItemId===item.id?'Deleting...':'Delete permanently'}</button>}</td>}
      </tr>
    })}</tbody></table></div> : <Empty icon="search" title="No items found" text="Try another search or add an item to the catalogue."/>}
  </>
}
function MovementTable({ rows, getProduct, empty, showBatch = false, canManage = false, onRecordSelect, onCorrect, onReverse, onAudit }: { rows: Movement[]; getProduct: (id: number) => Product | undefined; empty: string; showBatch?: boolean; canManage?:boolean; onRecordSelect: (row: Movement) => void; onCorrect?: (row:Movement)=>void; onReverse?: (row:Movement)=>void; onAudit?: (row:Movement)=>void }) {
  return rows.length ? <div className="table-wrap"><table><thead><tr><th>DATE</th><th>ITEM</th>{showBatch&&<th>BATCH</th>}<th>TYPE</th><th>QTY</th><th>STATUS</th><th>RECEIVED FROM / ISSUED TO</th><th>ITEM BALANCE</th>{canManage&&<th>ACTIONS</th>}</tr></thead><tbody>{rows.map(row=>{
    const product=getProduct(row.productId),opening=row.reference.startsWith('OPENING:'),isIn=row.type==='RECEIVED'||row.type==='OPENING'||row.type==='REVERSAL_IN'
    const label=opening?'Opening balance':row.type==='RECEIVED'?'Received':row.type==='ISSUED'?'Issued':row.type==='DISPOSAL'?'Disposed':row.type==='REVERSAL_IN'?'Adjustment in':'Adjustment out'
    const original=canManage&&row.linkedSourceTransactionId===null&&row.transactionType!=='REVERSAL'&&(row.type==='RECEIVED'||row.type==='ISSUED'||row.type==='OPENING')
    const canAdjust=original&&row.status!=='REVERSED'
    return <tr key={row.id} className="data-row-clickable" tabIndex={0} aria-label={'View '+label.toLowerCase()+' record '+row.id+' for '+(product?.name??'unknown item')} onClick={()=>onRecordSelect(row)} onKeyDown={event=>{if((event.key==='Enter'||event.key===' ')&&event.target===event.currentTarget){event.preventDefault();onRecordSelect(row)}}}>
      <td className="muted-cell date-cell">{fmtDate(row.date)}</td><td><div className="table-item"><b>{product?.name??'Unknown item'}</b><small>{product?.code}</small></div></td>
      {showBatch&&<td className="batch-code">{row.batchId}</td>}<td><span className={'movement-badge '+(isIn?'received':row.type==='DISPOSAL'?'declined':'issued')}><i/>{label}</span></td>
      <td className={isIn?'amount-in':'amount-out'}>{isIn?'+':''}{row.quantity}</td><td><span className={'badge '+(row.status==='REVERSED'?'declined':row.status==='CORRECTED'?'warning':row.status==='ADJUSTMENT'?'warning':'good')}><i/>{row.status==='RECORDED'?'Recorded':row.status==='CORRECTED'?'Corrected':row.status==='REVERSED'?'Reversed':'Adjustment'}</span></td>
      <td>{row.party}</td><td className="balance-cell">{row.balance}</td>{canManage&&<td className="movement-actions" onClick={event=>event.stopPropagation()}>
        {canAdjust&&<button type="button" className="button secondary" onClick={()=>onCorrect?.(row)}>Correct Transaction</button>}
        {original&&row.isPrimaryTransactionMovement&&<><button type="button" className="button secondary" onClick={()=>onAudit?.(row)}>View Audit History</button>{canAdjust&&<button type="button" className="button secondary" onClick={()=>onReverse?.(row)}>Reverse Transaction</button>}</>}
      </td>}
    </tr>
  })}</tbody></table></div> : <Empty icon="issue" title="No activity yet" text={empty}/>
}


export default App
