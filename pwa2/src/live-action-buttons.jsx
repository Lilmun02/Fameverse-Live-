import React from 'react';
export function LiveActionButtons({setOpen,onMenu}){
  return <div className="fv-host-toolbar">
    <button type="button" className="fv-live-action" aria-label="Gifts" onClick={()=>setOpen('all')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 11h16v9H4zM2 7h20v4H2zM12 7v13M12 7C2 6 6 0 12 7c6-7 10-1 0 0"/></svg></button>
    <button type="button" aria-label="Live controls" className="fv-host-menu" onClick={onMenu}>F</button>
  </div>;
}
