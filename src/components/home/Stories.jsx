import { useState,useEffect } from 'react'
import { supabase } from '../../services/supabase.js'

const types={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4','video/quicktime':'mov'}
export default function Stories({onOpenProfile,userId,profileId=null}){
  const canPost=Boolean(userId&&(!profileId||userId===profileId))
  const [composer,setComposer]=useState(false)
  const [rows,setRows]=useState([]),[status,setStatus]=useState('Loading stories…'),[refresh,setRefresh]=useState(0)
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[view,setView]=useState(null)
  useEffect(()=>{
    let active=true
    async function read(){
      const request=supabase.rpc('list_active_creator_stories')
      const {data,error}=await (profileId?request.eq('creator_user_id',profileId).order('created_at',{ascending:false}):request)
      const visible=(data||[]).filter(r=>!profileId||r.creator_user_id===profileId)
      if(active){setRows(error?[]:visible);setStatus(error?'Could not load stories.':visible.length?'':'No active stories yet.');if(!error)setView(v=>visible.some(r=>r.story_id===v?.story_id)?v:null)}
    }
    read();const timer=setInterval(read,60000)
    return ()=>{active=false;clearInterval(timer)}
  },[userId,profileId,refresh])
  async function post(event){
    event.preventDefault()
    const form=event.currentTarget,file=form.elements.media.files[0],caption=form.elements.caption.value.trim()
    if(busy||!canPost)return
    if(!file?.size||file.size>50*1024*1024||!Object.hasOwn(types,file.type)){setNotice('Choose a JPG, PNG, WebP, MP4 or MOV up to 50 MB.');return}
    setBusy(true);setNotice('')
    try {
      async function verify(){const {data,error}=await supabase.auth.getUser();if(error||data?.user?.id!==userId)throw Error('Please sign in again before posting.')}
      await verify()
      const policy=await supabase.rpc('get_my_fameverse_policy_status',{p_policy_version:'2026-10'})
      const accepted=Array.isArray(policy.data)?policy.data[0]:policy.data
      if(policy.error||accepted?.user_id!==userId||accepted?.policy_version!=='2026-10'||accepted?.decision!=='accepted')throw Error('Before posting, review your account’s decision in Profile → Settings → Fameverse policy.')
      const path=userId+'/'+crypto.randomUUID()+'.'+types[file.type]
      const upload=await supabase.storage.from('fameverse-stories').upload(path,file,{contentType:file.type,upsert:false})
      if(upload.error)throw Error('Upload did not complete. Please try again.')
      await verify()
      const result=await supabase.rpc('create_creator_story',{p_media_type:file.type.startsWith('video/')?'video':'photo',p_media_path:path,p_caption:caption})
      if(result.error||!result.data?.[0]?.story_id)throw Error('Could not confirm publication. Refresh Stories before retrying.')
      form.reset();setComposer(false);setNotice('Your story is live.');setRefresh(n=>n+1)
    }catch(error){setNotice(error.message)}finally{setBusy(false)}
  }
  function open(row){setView(row);if(!row.is_mine)void supabase.rpc('record_creator_story_view',{p_story_id:row.story_id}).then(({error})=>{if(!error)return supabase.rpc('record_beta_test_mission',{p_mission_key:'view_story'})})}
  async function removeOwn(){
    if(busy||!view?.is_mine||view.creator_user_id!==userId||!window.confirm('Delete your story? This cannot be undone.'))return
    setBusy(true)
    try{
      const {data:auth,error:authError}=await supabase.auth.getUser()
      if(authError||auth?.user?.id!==userId)throw Error('Sign in to your account again.')
      const {data:path,error}=await supabase.rpc('delete_creator_story',{p_story_id:view.story_id})
      if(error)throw error
      setView(null);setRefresh(n=>n+1);setNotice('Story deleted.')
      if(typeof path==='string'&&path===view.media_path&&path.startsWith(userId+'/'))await supabase.storage.from('fameverse-stories').remove([path])
    }catch{setNotice('Could not confirm deletion. Refresh Stories to check.')}finally{setBusy(false)}
  }
  return <section className={'fv-story-section'+(profileId?' fv-profile-stories':'')} aria-label="Stories"><header><h2>Stories</h2>{profileId&&canPost&&<button type="button" aria-expanded={composer} onClick={()=>setComposer(v=>!v)}>{composer?'Cancel':'Add story'}</button>}</header>{!profileId&&<p>Share a moment for 24 hours.</p>}
    {canPost&&(!profileId||composer)&&<form onSubmit={post}><label>Photo or video<input required type="file" name="media" accept={Object.keys(types).join(',')}/></label>
      <label>Caption<input name="caption" placeholder="Add a caption (optional)" maxLength={160}/></label><button disabled={busy}>{busy?'Publishing…':'Post story'}</button>
    </form>}{notice&&<p role="status">{notice}</p>}
    {status&&<p>{status}</p>}{rows.map(r=><button type="button" className="fv-story-author" key={r.story_id} onClick={()=>open(r)}>{profileId?(r.caption||'View story'):(r.display_name||r.username||'Creator')+' · View story'}</button>)}
    {view&&<section aria-label="Story viewer"><h3>{onOpenProfile?<button type="button" onClick={()=>onOpenProfile(view.creator_user_id)}>{view.display_name||view.username||'View creator profile'}</button>:view.display_name||view.username||'Story'}</h3>{view.media_type==='video'?<video controls playsInline src={supabase.storage.from('fameverse-stories').getPublicUrl(view.media_path).data.publicUrl}/>:<img src={supabase.storage.from('fameverse-stories').getPublicUrl(view.media_path).data.publicUrl} alt={view.caption||'Creator story'}/>}<p>{view.caption}</p><button onClick={()=>setView(null)}>Close story</button></section>}
    {view?.is_mine&&view.creator_user_id===userId&&<button type="button" disabled={busy} onClick={removeOwn}>Delete my story</button>}
  </section>
}
