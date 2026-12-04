// Only account owners can open their connection lists from these counters.
export default function ProfileCounts({following,followers,onOpen}) {
  const counts=[['following','Following',following],['followers','Followers',followers]]
  return <div className="fv-profile-stats" aria-label="Profile connections">
    {counts.map(([key,label,count])=>{
      const content=<><strong>{count?.toLocaleString() ?? '—'}</strong><span>{label}</span></>
      return onOpen?<button type="button" key={key} onClick={()=>onOpen(key)}>{content}</button>:<div key={key}>{content}</div>
    })}
  </div>
}
