// Existing native Highlights table, bucket and Story-copy contract.
const table='creator_profile_highlights', bucket='fameverse-highlights';
export function createHighlights(client,verify,read,userId){
  const check=async()=>{await verify();};
  return {
    async list(owner,signal){
      const rows=await read(()=>client.from(table).select('id,owner_user_id,media_path,media_type,caption').eq('owner_user_id',owner).order('created_at',{ascending:false}),signal);
      if(!Array.isArray(rows))throw Error('Highlights unavailable');
      return rows.filter(r=>r.owner_user_id===owner&&typeof r.media_path==='string'&&r.media_path.startsWith(owner+'/')&&['photo','video'].includes(r.media_type));
    },
    async media(item,signal){
      await check();
      const {data,error}=await client.storage.from(bucket).createSignedUrl(item.media_path,300);
      await check();
      if(signal.aborted||error||!data?.signedUrl)throw Error('Highlight unavailable');
      return data.signedUrl;
    },
    async save(story){
      await check();
      if(!story.mine||story.owner!==userId||!story.path?.startsWith(userId+'/')||!(Date.parse(story.expires)>Date.now()))throw Error('Choose your active Story');
      const ext=story.path.split('.').pop().toLowerCase();
      if(!['jpg','jpeg','png','webp','mp4','mov'].includes(ext))throw Error('Unsupported Story media');
      const path=userId+'/highlights/'+crypto.randomUUID()+'.'+ext;
      const copied=await client.storage.from('fameverse-stories').copy(story.path,path,{destinationBucket:bucket});
      if(copied.error)throw copied.error;
      await check();
      const {error}=await client.from(table).insert({owner_user_id:userId,source_story_id:story.id,media_type:story.type,media_path:path,caption:story.caption});
      if(error)throw error;
    },
    async remove(item){
      await check();
      if(item.owner_user_id!==userId||!item.media_path?.startsWith(userId+'/'))throw Error('Not your highlight');
      const {data,error}=await client.from(table).delete().eq('id',item.id).eq('owner_user_id',userId).select('id');
      if(error||data?.length!==1)throw Error('Highlight removal unconfirmed');
      await check();
      await client.storage.from(bucket).remove([item.media_path]);
    }
  };
}
