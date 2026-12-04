import { useState } from 'react'

// Owners open their lists. Everyone else sees real counts, and a tap only says
// the list is private: no names are requested for another account.
export default function ProfileCounts({following,followers,onOpen,isPrivate=false}) {
  const [notice,setNotice]=useState(false)
  const counts=[['following','Following',following],['followers','Followers',followers]]
  const open=isPrivate?()=>setNotice(true):onOpen
  return <>
    <div className="fv-profile-stats" aria-label="Profile connections">
      {counts.map(([key,label,count])=>{
        const content=<><strong>{count?.toLocaleString() ?? '—'}</strong><span>{label}</span></>
        return open?<button type="button" key={key} onClick={()=>open(key)}>{content}</button>:<div key={key}>{content}</div>
      })}
    </div>
    {isPrivate&&notice&&<p className="fv-profile-private-list" role="status">This list is private.</p>}
  </>
}
