export const histories={
  reports:[['tapEvidence','FameTap evidence'],['giftEvidence','Gift evidence'],['excluded','Disqualified events']],
  finance:[['earnings','Earnings transactions'],['payouts','Payout and provider status']],
  funding:[['reserves','Reserve movements']],
  gifts:[['coins','Coin funding history'],['gifts','Gift funding breakdowns'],['issued','Owner test coin issuances']],
  policy:[['policy','Policy acceptance records']],
  overview:[['broadcasts','Recent creator broadcasts']],
  moderation:[['integrity','Flagged FameTaps']],
}
const labels={
  id:'Record ID',user_id:'Account',actor_user_id:'Actor',recipient_user_id:'Recipient',creator_user_id:'Creator',
  amount:'Test coins issued',amount_cents:'Amount (USD)',delta_gross_cents:'Reserve change (USD)',
  balance_after_gross_cents:'Reserve after movement (USD)',creator_earning_micros:'Creator earnings (ledger micros)',
  cash_delta:'Cash-backed coin change',promo_delta:'Promotional coin change',is_qa:'QA record',
}
function format(key,value){
  if(value==null) return 'Unavailable'
  if(key.endsWith('_cents')) return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(value)/100)
  if(key.endsWith('_at')) return Number.isNaN(Date.parse(value)) ? String(value) : new Date(value).toISOString()
  if(typeof value==='boolean') return value?'Yes':'No'
  return String(value)
}
export function HistorySelector({section,value,onChange}){
  if(!histories[section]) return null
  return <label className="fv-oc-filters">View <select value={value} onChange={e=>onChange(e.target.value)}>
    <option value="">Section overview</option>
    {histories[section].map(([key,label])=><option key={key} value={key}>{label}</option>)}
  </select></label>
}
export function HistoryRows({data,page,setPage}){
  if(!Array.isArray(data.items)||!Array.isArray(data.fields)) return <p role="alert">Records unavailable.</p>
  return <>
    {!data.items.length && <p>No matching records.</p>}
    <div className="fv-oc-records">{data.items.map((row,i)=><article className="fv-oc-record" key={row.id||row.gift_event_id||i}>
      <dl>{data.fields.map(field=><div key={field}><dt>{labels[field]||field.replaceAll('_',' ')}</dt>
        <dd>{format(field,row[field])}</dd></div>)}</dl>
    </article>)}</div>
    <div className="fv-oc-pagination"><span>Page {page+1} · {data.total} records</span>
      <button type="button" disabled={!page} onClick={()=>setPage(page-1)}>Previous</button>
      <button type="button" disabled={page>=200 || (page+1)*25>=data.total} onClick={()=>setPage(page+1)}>Next</button>
    </div>
  </>
}
