// Shared bounded traversal of existing follow edges. The caller supplies its
// account-bound read function; this module never performs an unverified read.
export async function collectFollowIds({client,read,column,filter,id,signal,unavailable,exceeds}){
  const ids=new Set();
  for(let offset=0;offset<100000;offset+=500){
    const rows=await read(()=>client.from('follows').select(column).eq(filter,id).order(column).range(offset,offset+499),signal);
    if(!Array.isArray(rows))throw Error(unavailable);
    for(const row of rows){
      if(typeof row[column]!=='string')throw Error('Invalid connection');
      ids.add(row[column]);
    }
    if(rows.length<500)return ids;
  }
  throw Error(exceeds);
}
