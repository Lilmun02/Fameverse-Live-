const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4','video/quicktime':'mov'};
export function validateStoryMedia(file,caption){
  if(!file||!Number.isSafeInteger(file.size)||file.size<1||file.size>50*1024*1024||!Object.hasOwn(extensions,file.type))throw Error('Choose a JPG, PNG, WEBP, MP4 or MOV file up to 50 MB.');
  if(typeof caption!=='string'||caption.trim().length>160)throw Error('Caption too long.');
  return {type:file.type.startsWith('video/')?'video':'photo',extension:extensions[file.type],caption:caption.trim()};
}
export async function publishStory({client,userId,file,caption,requireAccepted,verifyAccount,makeId=()=>crypto.randomUUID()}){
  const media=validateStoryMedia(file,caption);
  await requireAccepted();
  const session=await verifyAccount();
  const path=userId+'/'+makeId()+'.'+media.extension;
  const bucket=client.storage.from('fameverse-stories');
  const uploaded=await bucket.upload(path,file,{contentType:file.type,upsert:false});
  if(uploaded.error)throw uploaded.error;
  // Do not delete media after an ambiguous transport failure: the RPC may have committed.
  if(await verifyAccount()!==session)throw Error('Session changed');
  const result=await client.rpc('create_creator_story',{p_media_type:media.type,p_media_path:path,p_caption:media.caption});
  if(result.error)throw result.error;
  const row=Array.isArray(result.data)?result.data[0]:result.data;
  if(!(row?.story_id||row?.id))throw Error('Story result unavailable');
  if(await verifyAccount()!==session)throw Error('Session changed');
  return row.story_id||row.id;
}
