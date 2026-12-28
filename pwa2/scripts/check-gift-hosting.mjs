import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {giftPack,approvedPackUrl} from '../src/gift-pack.mjs';
const lock=JSON.parse(readFileSync(new URL('./approved-gift-assets.json',import.meta.url)));
export async function checkHosting(request=fetch){
  const failures=[];
  for(const item of giftPack){
    try{
      const response=await request(approvedPackUrl(item),{redirect:'error',signal:AbortSignal.timeout(30000)});
      if(response.status!==200)throw Error('HTTP '+response.status);
      if(response.headers.get('content-type')?.split(';')[0]!=='video/webm')throw Error('wrong media type');
      const sha=createHash('sha256').update(new Uint8Array(await response.arrayBuffer())).digest('hex');
      if(sha!==lock.sha256[item.id+'.webm'])throw Error('checksum mismatch');
    }catch(error){failures.push(item.id+' '+error.message);}
  }
  return failures;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const failures=await checkHosting();
  if(failures.length){console.error(failures.join('\n'));process.exitCode=1;}
  else console.log('8 approved WebMs verified. No catalog writes performed.');
}
