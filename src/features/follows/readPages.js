// Each direction has one row per peer. Read through the last ID, not just
// the first returned page, before treating a missing reverse edge as absent.
export async function readFollowPages(peer,fetchPage){
  const rows=[]
  let after=null
  for(;;){
    const {data,error}=await fetchPage(after)
    if(error)throw error
    if(!data?.length)return rows
    const last=data[data.length-1][peer]
    if(!last||(after!==null&&last<=after))throw Error('Follow cursor did not advance')
    rows.push(...data)
    after=last
  }
}
