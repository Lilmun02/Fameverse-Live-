import {relationshipList,relationshipDescription} from '../../features/follows/relationshipLists.js'

export default function ProfileConnections({
  mode, onOpenProfile, onMode,
  followers,
  following,
  busyTargetId,
  toggleFollow,
  onClose,
}) {
  if (!mode) return null

  const views={following:'Following',followers:'Followers',friends:'Friends','follow-back':'To follow back','not-following-back':'Not following back'}
  const items=relationshipList(mode,followers,following)
  const title=views[mode]
  const empty={following:'People you follow will appear here.',followers:'People who follow you will appear here.',friends:'When you follow each other, you’ll see them here.','follow-back':'There’s nobody to follow back right now.','not-following-back':'Nobody you follow is missing a follow back.'}

  return (
    <section className="profile-connections" aria-label={title}>
      <div className="profile-connections-heading">
        <div>
          <span>YOUR CONNECTIONS</span>
          <strong>{title}</strong>
        </div>
        <button type="button" onClick={onClose}>Done</button>
      </div>
      <div className="profile-network-filters" role="group" aria-label="Filter connections">{Object.entries(views).map(([key,label])=><button type="button" key={key} aria-pressed={mode===key} onClick={()=>onMode(key)}>{label}</button>)}</div>

      {items.length ? (
        <div className="profile-connections-list">
          {items.map((item) => {
            const initial = (item.display_name || item.username || 'F').trim().charAt(0).toUpperCase()
            return (
              <div className="profile-connection-row fv-profile-link-row" key={item.id}>
                <button type="button" className="fv-open-creator" aria-label={`View ${item.display_name||item.username||'creator'} profile`} onClick={()=>onOpenProfile(item.id)}/>
                {item.avatar_url
                  ? <img className="avatar profile-connection-avatar" src={item.avatar_url} alt="" />
                  : <div className="avatar profile-connection-avatar">{initial}</div>}
                <div className="profile-connection-copy">
                  <strong>{item.display_name || 'Fameverse User'}</strong>
                  <small>{item.username ? `@${item.username}` : '@newuser'}</small>
                  <small>{relationshipDescription[item.relation.key]}</small>
                </div>
                <button
                  type="button"
                  className={`profile-relation-button relation-${item.relation.key}`}
                  disabled={busyTargetId === item.id}
                  onClick={() => toggleFollow(item.id)}
                >
                  {busyTargetId === item.id ? '…' : item.relation.label}
                </button>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="profile-connections-empty">
          <span>◎</span>
          <strong>No connections in this list</strong>
          <p>{empty[mode]}</p>
        </div>
      )}
    </section>
  )
}
