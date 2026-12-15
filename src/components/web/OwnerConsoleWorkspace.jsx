import { HistorySelector,HistoryRows } from './OwnerRecordHistory.jsx'
import OwnerCommandRecovery from './OwnerCommandRecovery.jsx'
import {rememberOwnerCommand,forgetOwnerCommand} from '../../services/ownerPendingCommand.js'
import OwnerTestCoinForm from './OwnerTestCoinForm.jsx'
import { ownerRoute } from './ownerRoute.js'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { isConfirmedOwnerReceipt } from '../../services/ownerCommandReceipt.js'
import WebIcon from './WebIcon.jsx'
import OwnerCaseRecord from './OwnerCaseRecords.jsx'
import OwnerSystemRecord from './OwnerSystemRecord.jsx'
import '../../styles/web/owner-workspace.css'

// Each menu destination is a real URL, not an anchor that scrolls through Home.
import { OWNER_SECTIONS } from './ownerSections.js'
export { OWNER_SECTIONS } from './ownerSections.js'

const ACTIONS = {
  users: [['warn','Warn member'],['suspend','Suspend account'],['ban','Ban account'],['permanent_ban','Permanent ban'],['unban','Remove ban'],['restrict','Restrict features'],['restore_access','Restore access'],['review_activity','Inspect activity']],
  live: [['kick_live','Kick from live'],['end_live','End broadcast'],['mute_live','Mute participant'],['restrict','Restrict live access']],
  moderation: [['warn','Warn'],['suspend','Suspend'],['ban','Ban'],['permanent_ban','Permanent ban'],['unban','Unban'],['restrict','Restrict'],['restore_access','Remove restriction'],['review_fraud','Fraud review']],
  gifts: [['review_fraud','Review suspicious gift activity'],['grant_test_coins','Prepare QA coin grant']],
  finance: [['hold_payout','Hold payout for review'],['approve_payout','Approve withdrawal'],['reject_payout','Reject withdrawal'],['review_fraud','Review chargeback or gifting']],
  funding: [['allocate_reserve','Prepare reserve allocation']],
  badges: [['approve_badge','Approve badge'],['reject_badge','Reject badge']],
  reports: [['exclude_gift_entry','Disqualify gift event'],['restore_gift_entry','Restore gift event'],['exclude_tap_entry','Disqualify FameTap batch'],['restore_tap_entry','Restore FameTap batch']],
  support: [['review_support','Review support case'],['resolve_support','Resolve support case'],['warn','Warn member']],
  policy: [['publish_notice','Prepare policy/update notice'],['restrict','Review policy restriction']],
  system: [['system_maintenance','Prepare maintenance notice'],['staff_permission','Review staff permissions']],
}
const NEEDS_ID = new Set([...ACTIONS.reports.map(([key])=>key),'warn','suspend','ban','permanent_ban','unban','restrict','restore_access','review_activity','kick_live','end_live','mute_live','review_fraud','grant_test_coins','hold_payout','approve_payout','reject_payout','approve_badge','reject_badge','review_support','staff_permission','resolve_support'])
const EXECUTABLE_ACTIONS = new Set(['hold_payout','approve_payout','reject_payout',...ACTIONS.reports.map(([key])=>key),'approve_badge','reject_badge','review_support','resolve_support'])
function money(v) {
  return v == null || !Number.isFinite(Number(v)) ? 'Unavailable' :
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(v) / 100)
}
function number(v) {
  return v == null || !Number.isFinite(Number(v)) ? 'Unavailable' : Number(v).toLocaleString('en-US')
}
function Metric({ label, value, description }) {
  return <article className="fv-oc-metric"><span>{label}</span><strong>{value}</strong>{description && <small>{description}</small>}</article>
}
function Notice({ children, kind = 'neutral' }) {
  return <div className={'fv-oc-notice fv-oc-notice-' + kind} role="status">{children}</div>
}
function Row({ item, section, onChoose, executable }) {
  const label = item.display_name || item.username || item.title || item.label ||
    item.gift_id || item.update_type || item.id || item.user_id || 'Record'
  const id = item.id || item.user_id || item.payout_id || ''
  const sub = item.username && item.display_name ? '@' + item.username :
    item.status || item.category || item.update_type || item.verification_status || (id ? 'ID ' + id.slice(0, 10) : 'Fameverse')
  const amount = item.amount_cents != null ? money(item.amount_cents) :
    item.cost_coins != null ? number(item.cost_coins) + ' coins' :
    item.coins_spent != null ? number(item.coins_spent) + ' coins' :
    item.score != null ? 'Rank score: ' + number(item.score) : null
  const actions = ['gifts','policy','reports'].includes(section) ? [] : (ACTIONS[section] || []).filter(([key]) => executable.includes(key))
  const targetFor = (operation) => section === 'live'
    ? (operation === 'end_live' ? item.id : item.host_user_id || '')
    : section === 'finance' ? (['hold_payout','approve_payout','reject_payout'].includes(operation)
      ? item.payout_id || item.id : item.user_id || item.creator_user_id || '')
    : section === 'badges' ? item.user_id : id
  const targetIds = Object.fromEntries(actions.map(([operation]) => [operation,targetFor(operation)]))
  return <article className="fv-oc-record">
    <div className="fv-oc-record-copy"><strong>{label}</strong><span>{sub}</span>
      {section === 'users' && item.id && <a className="fv-oc-profile-link" href={'/profile/' + encodeURIComponent(item.id)}>Open member profile</a>}
      {item.rank_position != null && <small>Rank #{item.rank_position}</small>}
      {amount && <small>{amount}</small>}
      {item.requested_at && <small>Requested: {new Date(item.requested_at).toLocaleDateString()}</small>}
      {item.started_at && <small>Started: {new Date(item.started_at).toLocaleString()}</small>}
    </div>
    {actions.length > 0 && <div className="fv-oc-row-actions">
      {actions.slice(0, section === 'moderation' ? 4 : section === 'users' ? 3 : 2).map(([key,name]) =>
        <button key={key} type="button" onClick={() => onChoose(key,targetFor(key),targetIds)}>{name}</button>)}
      {actions.length > 2 && <button type="button" onClick={() => onChoose(actions[0][0],targetFor(actions[0][0]),targetIds)}>
        More controls <WebIcon name="arrow" size={15} /></button>}
    </div>}
  </article>
}
function ControlForm({ commands, choice, setChoice, onSubmit, busy, result }) {
  if (isConfirmedOwnerReceipt(result,choice)) {
    return <section className="fv-oc-action-panel" aria-label="Owner action result">
      <Notice>{result.message}<p><strong>Applied and recorded. Audit ID: {result.auditId}</strong></p></Notice>
    </section>
  }
  if (!commands?.some(([key]) => key === choice.operation)) return <section className="fv-oc-action-panel" aria-label="Owner action status">
    <Notice kind="warning">{busy ? 'Action pending. Wait for the server response.' :
      result?.error || 'This control is no longer available. Close this dialog and verify access again.'}</Notice>
  </section>
  const mustTarget = NEEDS_ID.has(choice.operation)
  return <section className="fv-oc-action-panel" aria-label="Owner action review">
    <div className="fv-oc-panel-heading"><div><span className="fv-oc-eyebrow">REVIEW & APPLY</span><h3>Owner controls</h3></div>
      <span className="fv-oc-pill">AUDITED ACTION</span></div>
    <p>This operation can update a real Fameverse record after explicit confirmation. The server must confirm the change and record an audit event in the same transaction. Server availability is not proof that the backend is ready.</p>
    <form className="fv-oc-form" onSubmit={onSubmit}>
      <label htmlFor="fv-oc-operation">Control
        <select id="fv-oc-operation" value={choice.operation} disabled={busy}
          onChange={(e) => setChoice({ ...choice, operation:e.target.value, targetId:choice.targetIds?.[e.target.value] || '' })}>
          {commands.map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      {mustTarget && <label htmlFor="fv-oc-target">{choice.operation.endsWith('_entry') ? 'Source event ID' : 'Target user / room / request ID'}
        <input id="fv-oc-target" value={choice.targetId} disabled={busy} onChange={(e) => setChoice({ ...choice, targetId: e.target.value.trim() })}
          placeholder="Select an item above, or enter its UUID" required />
      </label>}
      <label htmlFor="fv-oc-reason">Reason and supporting context
        <textarea id="fv-oc-reason" value={choice.reason} disabled={busy} onChange={(e) => setChoice({ ...choice, reason: e.target.value })}
          minLength={12} maxLength={600} required rows={4} placeholder="Explain the evidence, notice and intended review…" />
      </label>
      <button className="fv-oc-primary" type="submit" disabled={busy || choice.reason.trim().length < 12 || (mustTarget && !choice.targetId)}>
        {busy ? 'Applying…' : 'Apply audited change'}
      </button>
    </form>
    {result && <Notice kind={result.error ? 'error' : 'warning'}>
      {result.error || result.message}
    </Notice>}
  </section>
}

function sectionFromLocation() {
  const key = window.location.pathname.split('/')[2] || 'overview'
  return OWNER_SECTIONS.some(([name]) => name === key) ? key : 'overview'
}

function filtersFromLocation() {
  const params = new URLSearchParams(window.location.search)
  return {caseId:params.get('caseId') || '',targetId:params.get('targetId') || ''}
}
export default function OwnerConsoleWorkspace({ actorId, token, overview, onLock, lease, leaseStatus, ensureCurrent, lockLease }) {
  const [section, setSection] = useState(sectionFromLocation)
  const info = OWNER_SECTIONS.find(([key]) => key === section)
  const [searchDraft, setSearchDraft] = useState('')
  const [query, setQuery] = useState('')
  const [history,setHistory] = useState('')
  const [page, setPage] = useState(0)
  const [filters, setFilters] = useState(filtersFromLocation)
  const [version, setVersion] = useState(0)
  const [kind, setKind] = useState('creators')
  const [windowName, setWindowName] = useState('daily')
  const [data, setData] = useState({ key:null, state:'loading', value:null, error:'' })
  // Never reuse owner records after navigation: an IP or role can change
  // between requests, so each section requires a fresh protected server read.
  const options = ACTIONS[section] || []
  const [choice, setChoice] = useState({ operation:options[0]?.[0] || '', targetId:'', reason:'' })
  const [actionBusy, setActionBusy] = useState(false)
  const [actionOpen, setActionOpen] = useState(false)
  const [actionResult, setActionResult] = useState(null)
  const pendingAction = useRef(null)
  const pendingCommandKey = useRef(null)
  const observedStatus = leaseStatus(lease)
  const displayAllowed = observedStatus === 'current'
  useLayoutEffect(() => { if (['expired','hidden'].includes(observedStatus)) lockLease(lease); else ensureCurrent(lease) })
  const currentLabel = useMemo(() => info?.[1] || 'Overview',[info])
  const requestKey = JSON.stringify([section,history,page,query,kind,windowName,version,filters.caseId,filters.targetId])
  const currentControls = data.key === requestKey && data.state === 'ready' && !data.value?.availability ? data.value?.controls : null
  const executable = currentControls?.mode === 'restricted-execution' && Array.isArray(currentControls.executable)
    ? currentControls.executable.filter(key => EXECUTABLE_ACTIONS.has(key)) : []
  const availableOptions = options.filter(([key]) => executable.includes(key))
  const canApply = currentControls?.mode === 'restricted-execution' &&
    availableOptions.some(([key]) => key === choice.operation)
  const cancelAction = () => {
    pendingAction.current?.abort()
    pendingAction.current = null
    pendingCommandKey.current = null
    setActionBusy(false)
  }
  useEffect(() => () => {
    pendingAction.current?.abort()
    pendingAction.current = null
  }, [token])
  // Section transitions stay inside one signed-in workspace. Browser Back/Forward
  // updates the selected section without refreshing Supabase auth or remounting.
  useEffect(() => {
    const syncRoute = () => {
      cancelAction()
      setSection(sectionFromLocation())
      setHistory('')
      setFilters(filtersFromLocation())
      setPage(0)
      setSearchDraft('')
      setQuery('')
      setActionOpen(false)
      setActionResult(null)
    }
    window.addEventListener('popstate',syncRoute)
    return () => window.removeEventListener('popstate',syncRoute)
  }, [])

  const navigate = (event, key) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    cancelAction()
    const destination = event.currentTarget.getAttribute('href') || ownerRoute(key)
    if (window.location.pathname + window.location.search !== destination) window.history.pushState({},'',destination)
    setHistory('')
    setSection(key)
    setFilters(filtersFromLocation())
    setPage(0)
    setSearchDraft('')
    setQuery('')
    setActionOpen(false)
    setActionResult(null)
    window.scrollTo({top:0,behavior:'instant'})
  }

  // Search executes after the owner stops typing. Pressing Search below
  // can commit it immediately, but entering each character never calls the API.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(0)
      setQuery(searchDraft.trim())
    }, 350)
    return () => window.clearTimeout(timer)
  }, [searchDraft])

  // A revoked owner session or changed IP must invalidate all private UI state.
  // The parent removes this workspace and requires a fresh server access check.
  const lockWorkspace = () => {
    cancelAction()
    setData({key:null,state:'loading',value:null,error:''})
    setActionResult(null)
    setActionOpen(false)
    onLock()
  }

  useEffect(() => {
    // An 80ms coalescing window avoids StrictMode's dev-only setup/cleanup
    // cycle firing two real network requests. Abort cancels stale requests.
    const controller = new AbortController()
    let active = true
    let deadline
    setData({key:requestKey,state:'loading',value:null,error:''})
    const timer = window.setTimeout(() => {
      if (!active || !ensureCurrent(lease)) return
      deadline = window.setTimeout(() => {
        if (!active || !ensureCurrent(lease)) return
        controller.abort()
        setData({key:requestKey,state:'error',value:null,error:'The protected section read timed out. Retry to verify access again.'})
      }, 10000)
      const request = {
        method:'POST',credentials:'same-origin',cache:'no-store',signal:controller.signal,
        headers:{'Content-Type':'application/json',Authorization:'Bearer ' + token},
        body:JSON.stringify({action:'read',section,page,query,kind,window:windowName,...(history ? {history} : {}),...filters}),
      }
      if (!ensureCurrent(lease)) return
      fetch('/api/owner/console', request).then(async (response) => {
        if (!active || controller.signal.aborted || !ensureCurrent(lease)) return
        if (response.status === 401 || response.status === 403) {
          if (active) lockWorkspace()
          return
        }
        if (!String(response.headers.get('content-type') || '').includes('application/json')) throw new Error('Secure preview session unavailable.')
        const body = await response.json()
        if (!response.ok || !body?.authorized) throw new Error(body?.error || 'Owner records unavailable.')
        if (active && !controller.signal.aborted && ensureCurrent(lease)) {
          setData({key:requestKey,state:'ready',value:body,error:''})
        }
      }).catch((error) => {
        if (active && error.name !== 'AbortError' && ensureCurrent(lease)) setData({key:requestKey,state:'error',value:null,error:error.message})
      }).finally(() => window.clearTimeout(deadline))
    }, 80)
    return () => {active=false;window.clearTimeout(timer);window.clearTimeout(deadline);controller.abort()}
  }, [token,section,history,page,query,version,kind,windowName,requestKey,lease,ensureCurrent])

  const selectAction = (operation, targetId = '', targetIds = {}) => {
    if (!availableOptions.some(([key]) => key === operation)) return
    pendingCommandKey.current = null
    setChoice({ operation, targetId:targetId || '', targetIds, reason:'' })
    setActionResult(null)
    setActionOpen(true)
  }
  const submitAction = async (event) => {
    event.preventDefault()
    if (pendingAction.current || !ensureCurrent(lease)) return
    if (!canApply) return
    if (!window.confirm('Apply this change to the Fameverse backend and record an audit event?')) return
    if (!ensureCurrent(lease)) return
    if (!pendingCommandKey.current) {
      pendingCommandKey.current = window.crypto?.randomUUID?.() || null
      if (!pendingCommandKey.current) {
        setActionResult({error:'Secure command ID generation is not available in this browser.'})
        return
      }
    }
    const controller = new AbortController()
    pendingAction.current = controller
    setActionBusy(true)
    setActionResult(null)
    try {
      const pending = await rememberOwnerCommand(actorId,choice,pendingCommandKey.current)
      if (pendingAction.current !== controller || !ensureCurrent(lease)) return
      pendingCommandKey.current = pending.key
      const request = {
        method:'POST',credentials:'same-origin',cache:'no-store',signal:controller.signal,
        headers:{'Content-Type':'application/json',Authorization:'Bearer ' + token},
        body:JSON.stringify({
          action:'execute_action',
          operation:choice.operation,targetId:choice.targetId,reason:choice.reason,
          confirmed:true,idempotencyKey:pendingCommandKey.current,
        }),
      }
      if (!ensureCurrent(lease)) return
      const response = await fetch('/api/owner/console', request)
      if (pendingAction.current !== controller || !ensureCurrent(lease)) return
      if (response.status === 401 || response.status === 403) {
        lockWorkspace()
        return
      }
      const body = await response.json()
      if (pendingAction.current !== controller || !ensureCurrent(lease)) return
      if (!response.ok || body?.authorized !== true || body?.error != null) {
        setActionResult({error:'The outcome could not be confirmed. Contact the COO before retrying; the server may have applied the action.'})
        return
      }
      if (!isConfirmedOwnerReceipt(body,choice)) {
        setActionResult({error:'The outcome could not be confirmed. Contact the COO before retrying; the server may have applied the action.'})
        return
      }
      void forgetOwnerCommand(pending).catch(()=>{})
      setActionResult(body)
      pendingCommandKey.current = null
      setVersion(n => n + 1)
    } catch (error) {
      if (pendingAction.current === controller && error.name !== 'AbortError' && ensureCurrent(lease)) setActionResult({error:'The outcome could not be confirmed. Contact the COO before retrying; the server may have applied the action.'})
    } finally {
      if (pendingAction.current === controller) {pendingAction.current=null;setActionBusy(false)}
    }
  }

  const renderContent = () => {
    const shown = data.key === requestKey ? data : {state:'loading',value:null,error:''}
    if (shown.state === 'loading') return <div className="fv-oc-loading" role="status">Loading verified {currentLabel.toLowerCase()} data…</div>
    if (shown.state === 'error') return <Notice kind="error">{shown.error} <button type="button" onClick={() => setVersion(n => n+1)}>Retry</button></Notice>
    const v = shown.value || {}
    if (history) return <HistoryRows data={v} page={page} setPage={setPage}/>
    if (v.availability) return <Notice kind="warning">{v.message || 'This source needs an audited backend before live access is allowed.'}</Notice>
    if (section === 'overview') {
      const o=v.overview || overview || {}
      return <>
        <div className="fv-oc-metrics">
          <Metric label="Public profiles" value={number(v.users)} />
          <Metric label="Live right now" value={number(v.live)} />
          <Metric label="Reported reward reserve" value={money(o.reward_reserve_cents)} />
          <Metric label="Unpaid creator earnings" value={money(o.creator_earnings_unpaid_cents)} />
          <Metric label="Outstanding cash-backed coins" value={number(o.cash_backed_coins_outstanding)} />
          <Metric label="Platform share earned" value={money(o.platform_share_earned_cents)} />
          <Metric label="Payouts in review" value={money(o.creator_payouts_in_review_cents)} />
          <Metric label="Lifetime reserve allocated" value={money(o.reward_reserve_lifetime_cents)} />
        </div>
        <Notice>Bank or payment-provider funds have not been verified by this dashboard. The reserve figure is reported by the backend and is not proof of available payout funds.</Notice>
        {v.warnings?.length > 0 && <Notice kind="warning">{v.warnings.join(' · ')}</Notice>}
        <div className="fv-oc-quick"><h3>Operate your platform</h3><div>
          {['users','live','moderation','finance','support','policy'].map(key => {
            const item=OWNER_SECTIONS.find(s=>s[0]===key)
            return <a key={key} href={ownerRoute(key)} onClick={(event)=>navigate(event,key)}><span>{item[2]}</span>{item[1]} <WebIcon name="arrow" size={16}/></a>
          })}
        </div></div>
      </>
    }
    if (section === 'funding') {
      const v2=v.summary || {}
      return <><div className="fv-oc-metrics">
        <Metric label="Reported reserve" value={money(v2.reserve_gross_cents)} />
        <Metric label="Lifetime allocations" value={money(v2.lifetime_allocated_gross_cents)} />
        <Metric label="Coins per USD" value={number(v2.coins_per_usd)} />
        <Metric label="Creator share" value={v2.creator_share_bps == null ? 'Unavailable' : (v2.creator_share_bps/100) + '%'} />
      </div><Notice>Bank or payment-provider funds have not been verified by this dashboard. The reserve figure is reported by the backend and is not proof of available payout funds. No allocation is performed here.</Notice></>
    }
    if (section === 'system' && !Array.isArray(v.items)) return <Notice kind="warning">Release state records unavailable.</Notice>
    const items=Array.isArray(v.items) ? v.items : []
    return <>
      {section === 'finance' && <Notice kind="warning">Review standard creator requests here. Approval records a decision. Settlement requires a verified Stripe bank payout.</Notice>}
      {section === 'badges' && <Notice kind="warning">This is the existing creator verification queue. Imported badge requests and screenshot evidence require a separate case intake before approval is possible.</Notice>}
      {section === 'moderation' && <Notice>High-impact actions require case evidence, human review, notice and an appeal route. A refund or chargeback alone is not proof of fraud.</Notice>}
      {section === 'finance' && <div className="fv-oc-metrics">
        <Metric label="Unpaid creator earnings" value={money(v.summary?.creator_earnings_unpaid_cents)} />
        <Metric label="Payouts pending review" value={money(v.summary?.creator_payouts_in_review_cents)} />
        <Metric label="Creator share earned" value={money(v.summary?.creator_share_earned_cents)} />
        <Metric label="Platform share earned" value={money(v.summary?.platform_share_earned_cents)} />
      </div>}
      {v.warnings?.length > 0 && <Notice kind="warning">{v.warnings.join(' · ')}</Notice>}
      {section === 'policy' && <Notice kind="warning">Active release notices are shown below. Select policy acceptance records to review member decisions.</Notice>}
      {section === 'gifts' && currentControls?.executable?.includes('grant_test_coins') && currentControls.mode === 'restricted-execution' ?
        <OwnerTestCoinForm actorId={actorId} token={token} recipients={currentControls.recipients} isCurrent={()=>ensureCurrent(lease)} onLock={lockWorkspace}/> : section === 'gifts' && <Notice>Gift prices and activation are read from the existing catalog. Coin grants, cash-backed gifts and payout changes require separately approved backend operations.</Notice>}
      {section === 'system' && <Notice>Live release state is read-only. Channel, label and unconverted timestamp sources use JSON strings; spaces, controls and some Unicode characters are escaped. Values over 1024 UTF-16 code units show a labeled, escaped prefix and counts. No CodeMagic, TestFlight, Supabase, Stripe or Vercel settings can be changed from this preview.</Notice>}
      {section === 'support' && <Notice>{executable.includes('review_support')
        ? 'Each support decision records its reason in the case history.'
        : 'Protected support intake and linked cases are read-only. Case lifecycle changes require a separately approved backend.'}</Notice>}
      {section === 'audit' && <OwnerCommandRecovery actorId={actorId} token={token} isCurrent={()=>ensureCurrent(lease)} onLock={lockWorkspace}/>}
      {items.length === 0 ? <Notice>No records are available to your current authorized view. This is not proof that there are no records elsewhere.</Notice> :
        <div className="fv-oc-records">{items.map((item,i)=>section === 'system' ? <OwnerSystemRecord key={i} item={item}/> : ['support','audit','moderation'].includes(section) ?
          <OwnerCaseRecord key={item.id} item={item} section={section} onNavigate={navigate} onChoose={selectAction} executable={executable}/> :
          <Row key={item.id || item.user_id || item.payout_id || i} item={item} section={section} onChoose={selectAction} executable={executable}/>)}</div>}
      {v.total != null && <div className="fv-oc-pagination">
        <span>Page {page+1} · {number(v.total)} total records</span>
        <button type="button" disabled={page===0} onClick={()=>setPage(n=>Math.max(0,n-1))}>Previous</button>
        <button type="button" disabled={(page+1)*25>=v.total} onClick={()=>setPage(n=>n+1)}>Next</button>
      </div>}
      {section === 'reports' && items.length > 0 && <Notice>{v.windowType === 'rolling' ? 'Rolling report' : v.nextReset ? 'Next UTC reset: ' + new Date(v.nextReset).toISOString() : 'All-time report'}</Notice>}
    </>
  }

  if (!displayAllowed) return null
  return <div className="fv-oc-shell">
    <aside className="fv-oc-sidebar" aria-label="Owner Command Center sections">
      <a href="/" className="fv-oc-return"><WebIcon name="home" size={17}/> Return to Fameverse Home</a>
      <span className="fv-oc-sidebar-label">OWNER OPERATIONS</span>
      <nav>{OWNER_SECTIONS.map(([key,label,icon])=><a key={key} href={ownerRoute(key)} onClick={(event)=>navigate(event,key)}
        aria-current={section===key?'page':undefined} className={section===key?'fv-oc-nav-active':''}><span aria-hidden="true">{icon}</span>{label}</a>)}</nav>
      <div className="fv-oc-sidebar-foot"><strong>Owner + approved IP</strong><span>All actions require server checks.</span></div>
    </aside>
    <div className="fv-oc-main">
      <div className="fv-oc-top">
        <div><span className="fv-oc-eyebrow">OWNER COMMAND CENTER / {info[1].toUpperCase()}</span>
          <h2>{info[1]}</h2><p>{info[3]}</p></div>
        <div className="fv-oc-top-actions"><a href="/">Home</a>
          <button type="button" onClick={()=>setVersion(n=>n+1)}><WebIcon name="refresh" size={16}/>Refresh</button>
          <button type="button" onClick={onLock}>Lock</button></div>
      </div>
      {section !== 'overview' && <Notice kind="warning">{availableOptions.length
        ? 'Only the controls listed below are advertised by the server. Each action still requires confirmation and a verified, audited backend result.'
        : 'Administrative actions in this section are unavailable until their audited backend integration is approved and activated.'}</Notice>}
      {(section==='users'||section==='moderation')&&<form className="fv-oc-search" onSubmit={(e)=>{e.preventDefault();setPage(0);setQuery(searchDraft.trim())}}>
        <label htmlFor="fv-oc-user-search">{section==='moderation' ? 'Search case summaries' : 'Search member usernames'}</label>
        <input id="fv-oc-user-search" value={searchDraft} onChange={(e)=>setSearchDraft(e.target.value)} placeholder={section==='moderation' ? 'Case summary...' : 'Username...'} />
        <button type="submit">Search</button>
      </form>}
      {section==='reports'&&<div className="fv-oc-filters">
        <label>Ranking type<select value={kind} onChange={(e)=>setKind(e.target.value)}><option value="creators">Creators</option><option value="supporters">Supporters</option><option value="pulse">Pulse</option></select></label>
        <label>Time window<select value={windowName} onChange={(e)=>setWindowName(e.target.value)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="all_time">All-time</option></select></label>
      </div>}
      <HistorySelector section={filters.caseId || filters.targetId ? null : section} value={history} onChange={value=>{cancelAction();setActionOpen(false);setHistory(value);setPage(0)}}/>
      <div className="fv-oc-section-content">{renderContent()}</div>
      {(filters.caseId || filters.targetId) && <Notice>Filtered by {filters.caseId ? 'case ' + filters.caseId : 'target ' + filters.targetId}. <a href={ownerRoute(section)} onClick={event=>navigate(event,section)}>Clear filter</a></Notice>}
      {availableOptions.length>0&&!actionOpen&&<div className="fv-oc-toolbar">
        <button className="fv-oc-primary" type="button" onClick={()=>selectAction(availableOptions[0][0])}>
          Review available {info[1].toLowerCase()} controls
        </button>
        <span>Other operations require COO-approved backend integration.</span>
      </div>}
      {actionOpen && <div className="fv-oc-modal-backdrop" onMouseDown={(event) => {if(event.target===event.currentTarget&&!actionBusy) setActionOpen(false)}}>
        <div className="fv-oc-modal" role="dialog" aria-modal="true" aria-label="Review owner control"
          onKeyDown={(event) => {if(event.key==='Escape'&&!actionBusy) setActionOpen(false)}}>
          <div className="fv-oc-modal-close"><button type="button" disabled={actionBusy} onClick={() => setActionOpen(false)}>Close</button></div>
          <ControlForm commands={availableOptions} choice={choice} setChoice={value=>{pendingCommandKey.current=null;setChoice(value);setActionResult(null)}}
            onSubmit={submitAction} busy={actionBusy} result={actionResult}/>
        </div>
      </div>}
    </div>
  </div>
}
