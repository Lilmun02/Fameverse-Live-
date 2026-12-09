// Only current Stream participant IDs may be represented in the viewer panel.
export function viewerRosterIds(participants,hostId){
  return [...new Set((participants||[]).map(p=>p?.userId).filter(id=>typeof id==='string'&&id&&id!==hostId))].sort().slice(0,200);
}
export function normalizeViewerActivity(rows,ids){
  if(!Array.isArray(rows))throw Error('Viewer activity unavailable');
  const allowed=new Set(ids),seen=new Set();
  return rows.flatMap(row=>{
    if(!allowed.has(row?.user_id)||seen.has(row.user_id))return [];
    const raw=row.room_fame_taps;
    const taps=typeof raw==='string'&&/^\d+$/.test(raw)?Number(raw):raw;
    if(!Number.isSafeInteger(taps)||taps<0)return [];
    const name=[row.display_name,row.username].find(v=>typeof v==='string'&&v.trim());
    if(!name)return [];
    seen.add(row.user_id);
    return [{id:row.user_id,name:name.trim(),taps}];
  });
}
