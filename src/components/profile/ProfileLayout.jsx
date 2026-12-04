import { FAMEVERSE_RELEASE } from '../../config/version.js'
import ProfileStreak from './ProfileStreak.jsx'
import Stories from '../home/Stories.jsx'

// Both the account page and a creator's public page use this exact identity layout.
export default function ProfileLayout({userId,viewerId,displayName,username,avatar,initial,bio,badge,topAction,photoAction,connections,children}){
  return <section className="panel full-panel profile-panel refined-profile fv-profile">
    <div className="fv-profile-topbar"><div><span>{FAMEVERSE_RELEASE.family}</span></div>{topAction}</div>
    <div className="fv-profile-main"><div className="fv-profile-avatar-wrap">
      {avatar?<img className="fv-profile-avatar" src={avatar} alt={displayName+' profile'}/>:<div className="fv-profile-avatar fallback">{initial}</div>}
      {photoAction}
    </div><div className="fv-profile-identity"><div className="fv-profile-name-row"><h1>{displayName}</h1>
      {badge&&<div className="fv-profile-badges" aria-label="Earned Fameverse identity badge">{badge}</div>}</div>
      {username&&<span>{username}</span>}
    </div>{connections}<p className="fv-profile-bio">{bio}</p><ProfileStreak userId={userId}/>{userId&&<Stories key={userId} profileId={userId} userId={viewerId}/>} {children}</div>
  </section>
}
