import React from 'react';
export function LiveActionButtons({setOpen,onMenu}){
  return <div className="fv-host-toolbar">
    <button type="button" className="fv-live-action" aria-label="Rose" onClick={()=>setOpen('all')}><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="8.9" r="3.5"/><path d="M12 3.4a5.5 5.5 0 0 1 5.5 5.3c0 2.9-3.5 4.5-5.5 9.9-2-5.4-5.5-7-5.5-9.9A5.5 5.5 0 0 1 12 3.4zM12 18.6V22"/></svg></button>
    <button type="button" className="fv-live-action" aria-label="Gifts" onClick={()=>setOpen('all')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 11h16v9H4zM2 7h20v4H2zM12 7v13M12 7C2 6 6 0 12 7c6-7 10-1 0 0"/></svg></button>
    <button type="button" aria-label="Live controls" className="fv-host-menu" onClick={onMenu}>F</button>
  </div>;
}
