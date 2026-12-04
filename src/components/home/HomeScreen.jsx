import { useMemo, useState } from 'react'
import SystemNotices from './SystemNotices.jsx'
import {relationshipList,relationshipDescription} from '../../features/follows/relationshipLists.js'

const GROUPS = [
  ['friends', 'Friends'],
  ['following', 'Following'],
  ['followers', 'Followers'],
]

export default function HomeScreen({
  displayName, onOpenProfile,userId,
  username,
  initial,
  followNetwork,
  setTab,
  standalone,
  installPwa,
}) {
  const [group, setGroup] = useState('friends')
  const [query, setQuery] = useState('')

  const [friendView,setFriendView]=useState('friends')
  const view=group==='friends'?friendView:group
  const viewLabel={friends:'Mutual friends','not-following-back':'Not following back','follow-back':'To follow back',following:'Following',followers:'Followers'}[view]
  const visiblePeople = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const list=relationshipList(view,followNetwork.followers,followNetwork.following)
    if (!needle) return list
    return list.filter((person) => (
      person.display_name?.toLowerCase().includes(needle)
      || person.username?.toLowerCase().includes(needle)
    ))
  }, [view, followNetwork.followers, followNetwork.following, query])

  return (
    <section className="fv-home" aria-labelledby="fv-home-title">
      <header className="fv-home-topbar">
        <button type="button" className="fv-wordmark" onClick={() => setTab('home')} aria-label="Fameverse home">FAMEVERSE</button>
        <div className="fv-home-actions">
          {!standalone && <button type="button" className="fv-install" onClick={installPwa}>Install</button>}
          <button type="button" className="fv-avatar-button" onClick={() => setTab('profile')} aria-label="Open profile">{initial}</button>
        </div>
      </header>

      <div className="fv-home-intro">
        <span>COMMUNITY</span>
        <h1 id="fv-home-title">Inbox</h1>
        <p>Your followers, following, and mutual connections.</p>
      </div>

      <label className="fv-search">
        <span aria-hidden="true">⌕</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search creators" aria-label="Search your community" />
      </label>

      <div className="fv-community-tabs" role="tablist" aria-label="Community connections">
        {GROUPS.map(([key, label]) => {
          const count = key === 'friends' ? relationshipList('friends',followNetwork.followers,followNetwork.following).length : key === 'following' ? followNetwork.followingCount : followNetwork.followerCount
          return (
            <button type="button" role="tab" aria-selected={group === key} className={group === key ? 'active' : ''} key={key} onClick={() => setGroup(key)}>
              <span>{label}</span><small>{count}</small>
            </button>
          )
        })}
      </div>

      <section className="fv-home-section">
        {group==='friends'&&<div className="profile-network-filters" role="group" aria-label="Friends list filters">{[['friends','Mutual friends'],['not-following-back','Not following back'],['follow-back','To follow back']].map(([key,label])=><button type="button" key={key} aria-pressed={friendView===key} onClick={()=>setFriendView(key)}>{label}</button>)}</div>}
        <div className="fv-section-heading">
          <div><span>Your circle</span><h2>{viewLabel}</h2></div>
        </div>

        {visiblePeople.length ? (
          <div className="fv-people-grid">
            {visiblePeople.map((person) => {
              const personInitial = (person.display_name || person.username || 'F').trim().charAt(0).toUpperCase()
              return (
                <article className="fv-person-card fv-profile-link-row" key={person.id}>
                  <button type="button" className="fv-open-creator" aria-label={`View ${person.display_name||person.username||'creator'} profile`} onClick={()=>onOpenProfile(person.id)}/>
                  <div className="fv-person-avatar">{person.avatar_url?<img src={person.avatar_url} alt=""/>:personInitial}</div>
                  <div className="fv-person-copy"><strong>{person.display_name || 'Fameverse User'}</strong><small>{person.username ? `@${person.username}` : '@newuser'}</small><small>{relationshipDescription[person.relation.key]}</small></div>
                  <button type="button" className={`fv-relation relation-${person.relation.key}`} disabled={followNetwork.busyTargetId === person.id} onClick={() => followNetwork.toggleFollow(person.id)}>
                    {followNetwork.busyTargetId === person.id ? '…' : person.relation.label}
                  </button>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="fv-empty-inline">
            <div><strong>{query ? 'No matches' : 'Nobody in this list'}</strong><p>{query ? 'Try another name or username.' : 'Try another connections filter.'}</p></div>
          </div>
        )}
      </section>
      <SystemNotices key={userId} userId={userId}/>
    </section>
  )
}
