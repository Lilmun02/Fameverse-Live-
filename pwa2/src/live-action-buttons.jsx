import React from 'react';
export function LiveActionButtons({setOpen,onMenu}){
  return <div className="fv-host-toolbar">
    <button type="button" className="fv-live-action" aria-label="Rose" onClick={()=>setOpen('rose')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14v8m0-5c-4-4-6-2-6-2m6 4c4-4 6-2 6-2M12 14C4 12 4 5 8 4c-1-3 5-3 5 0 5-3 9 2 5 6-2 2-4 4-6 4Z"/><path d="M8 4c0 5 7 6 9 2"/></svg></button>
    <button type="button" className="fv-live-action" aria-label="Gifts" onClick={()=>setOpen('all')}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="18" height="4" rx="1"/><path d="M5 13v8h14v-8M12 9v12M12 9C3 9 5 0 10 5l2 4Zm0 0c9 0 7-9 2-4l-2 4Z"/></svg></button>
    <button type="button" aria-label="Live controls" className="fv-host-menu" onClick={onMenu}>F</button>
  </div>;
}
