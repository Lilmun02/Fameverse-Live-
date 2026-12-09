import React from 'react';

export function RoomViewerCount({count}){
  const known=Number.isSafeInteger(count)&&count>=0;
  return <span className="fv-room-viewers" aria-label={known?count+' viewers':'Viewer count unavailable'}>
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" data-symbol="human"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2Z"/></svg>
    <span>{known?count:'—'}</span>
  </span>;
}
