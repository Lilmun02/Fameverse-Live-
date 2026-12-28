import { useEffect, useState, useRef } from 'react'
import './policy-review.css'
import { auth as supabase } from './auth.js'
import { policyDocuments } from './policy-documents.js'
import {launchPolicySections} from './launch-policy-review.js'
import {boundedSettingsRead} from './settings-read.mjs'
const version = '2026-10'

// Native parity: FameversePolicyScreen ("Safety & legal") + consent status, Build 48.
const rows = [
  ['Terms of Use', 'Rules for using Fameverse', '§'],
  ['Privacy Notice', 'How your information is used', '◐'],
  ['Community Standards', 'What Fameverse will and will not tolerate', '◎'],
  ['Creator Terms', 'Live, monetization and payout responsibilities', '▶'],
]

function statusLabel(record) {
  if (!record) return ''
  if (record.decision === 'accepted') return 'Signed — thank you. You will not be asked again for this version.'
  if (record.decision === 'declined') return 'Declined — hosting, coin purchases, gifts and badges are restricted.'
  if (record.decision === 'not-started') return 'No policy notice on this account yet.'
  return 'Awaiting your signature.'
}

export default function PolicyReview({ userId, onBack, onDecisionVerified, backLabel='Back to Settings' }) {
  const lock=useRef(false)
  const [record, setRecord] = useState(null)
  const [busy, setBusy] = useState(false)
  const [agree, setAgree] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [doc, setDoc] = useState(null)

  async function requireAccount() {
    const { data, error } = await supabase.auth.getUser()
    if (error || !userId || data?.user?.id !== userId) throw Error('Policy account mismatch')
  }

  async function read() {
    await requireAccount()
    const { data, error: rpcError } = await supabase.rpc('get_my_fameverse_policy_status', { p_policy_version: version })
    if (rpcError) throw rpcError
    await requireAccount()
    if (!Array.isArray(data) || data.length > 1) throw Error('Invalid policy response')
    const row = data[0]
    if (row && (row.user_id !== userId || row.policy_version !== version || !['unsigned','accepted','declined'].includes(row.decision))) throw Error('Policy account mismatch')
    return row || { decision: 'not-started' }
  }

  useEffect(() => {
    const scroll=document.querySelector('main.fv-settings-scroll')
    if(scroll)scroll.scrollTop=0
    window.scrollTo(0,0)
  },[doc])

  useEffect(() => {
    const controller=new AbortController()
    setRecord(null); setError(''); setAgree(false)
    boundedSettingsRead(read,controller.signal).then(row=>{if(!controller.signal.aborted)setRecord(row)}).catch(()=>{if(!controller.signal.aborted)setError('Could not verify policy status.')})
    return ()=>controller.abort()
  }, [userId, retry])

  async function save(decision) {
    if (lock.current || busy || !record || (decision === 'accepted' && (!agree || record.requires_support))) return
    lock.current=true; setBusy(true); setError('')
    try {
      await requireAccount()
      const { error: saveError } = await supabase.from('policy_acceptances').upsert(
        { user_id: userId, policy_version: version, decision },
        { onConflict: 'user_id,policy_version', ignoreDuplicates: decision === 'unsigned' },
      )
      if (saveError) throw saveError
      const verified = await boundedSettingsRead(read)
      if (verified.decision !== decision) throw Error('unconfirmed')
      setRecord(verified); setAgree(false)
      // Only refresh the Inbox after the backend has confirmed the decision.
      onDecisionVerified?.()
    } catch {
      setRecord(null); setError('Decision not confirmed. Check your account status before retrying.')
    } finally { lock.current=false; setBusy(false) }
  }

  if (doc === 'launch') return <section className="fv-legal-screen fv-policy-review">
    <header className="fv-legal-bar"><button type="button" onClick={()=>setDoc(null)} aria-label="Back to Safety & legal">‹</button><h2>Launch policies</h2><span/></header>
    <article className="fv-legal-doc"><h3>Fameverse Live — Public Launch Policy Package</h3><small>Owner-directed review draft · not yet effective</small>
    {launchPolicySections.map(([title,paragraphs])=><section key={title}><h3>{title}</h3>{paragraphs.map(p=><p key={p}>{p}</p>)}</section>)}</article></section>;
  if (doc !== null) {
    const [title, ...body] = policyDocuments[doc].split('\n\n')
    return (
      <section className="fv-legal-screen fv-policy-review">
        <header className="fv-legal-bar"><button type="button" onClick={() => setDoc(null)} aria-label="Back to Safety & legal">‹</button><h2>{rows[doc][0]}</h2><span /></header>
        <article className="fv-legal-doc"><h3>{title}</h3><small>Version {version}</small>{body.map((p) => <p key={p}>{p}</p>)}</article>
      </section>
    )
  }

  const needsDecision = record && !['accepted', 'not-started'].includes(record.decision) && !record.requires_support
  return (
    <section className="fv-legal-screen fv-policy-review">
      <header className="fv-legal-bar"><button type="button" onClick={onBack} aria-label={backLabel}>‹</button><h2>Safety &amp; legal</h2><span /></header>
      <div className="fv-legal-hero">
        <i aria-hidden="true">⛨</i>
        <div><strong>Know the rules before you go live</strong><small>Fameverse policy, privacy, community safety and creator terms live here.</small></div>
      </div>
      <span className="fv-legal-label">PUBLIC LAUNCH POLICY</span>
      <div className="fv-legal-group"><button type="button" className="fv-legal-row" onClick={()=>setDoc('launch')}><i aria-hidden="true">§</i><span><b>Public launch policy package</b><small>Review draft · accounts, payments, gifting and privacy</small></span><em aria-hidden="true">›</em></button></div>
      <span className="fv-legal-label">CURRENT SIGNED VERSION · {version}</span>
      <div className="fv-legal-group">
        {rows.map(([title, subtitle, icon], index) => (
          <button type="button" key={title} className="fv-legal-row" onClick={() => setDoc(index)}>
            <i aria-hidden="true">{icon}</i><span><b>{title}</b><small>{subtitle}</small></span><em aria-hidden="true">›</em>
          </button>
        ))}
      </div>
      <span className="fv-legal-label">YOUR AGREEMENT · VERSION {version}</span>
      <div className="fv-legal-group fv-legal-status">
        {error && <p role="alert">{error} <button type="button" onClick={() => setRetry((n) => n + 1)}>Check again</button></p>}
        {!record && !error && <p role="status">Checking your account…</p>}
        {record && <p role="status" className={`is-${record.decision}`}>{statusLabel(record)}</p>}
        {record?.decision === 'not-started' && <><small>Starting your review begins the server’s 10-day notice period. It does not record agreement.</small><button type="button" className="fv-legal-primary" disabled={busy} onClick={() => save('unsigned')}>Start policy review</button></>}
        {record?.requires_support && <small>The notice period has expired. Contact Fameverse support for review.</small>}
        {needsDecision && <>
          {record.notice_ends_at && <small>Notice deadline: {new Date(record.notice_ends_at).toLocaleString()}</small>}
          <label className="fv-legal-check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I have read and agree to these policies</label>
          <button type="button" className="fv-legal-primary" disabled={busy || !agree} onClick={() => save('accepted')}>Accept policy</button>
          {record.decision !== 'declined' && <button type="button" className="fv-legal-secondary" disabled={busy} onClick={() => save('declined')}>Decline agreement</button>}
          {record.decision !== 'declined' && <small>Declining restricts features such as Go Live.</small>}
        </>}
      </div>
    </section>
  )
}
