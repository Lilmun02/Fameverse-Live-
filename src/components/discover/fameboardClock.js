// These are UTC calendar windows, not trailing 24-hour or 7-day periods.
export function nextResetUtc(period,ms){
  if(period!=='24h'&&period!=='7d')throw Error('Unsupported Fameboard window')
  const d=new Date(ms)
  return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+(period==='24h'?1:7-d.getUTCDay()))
}
export function remainingTime(end,now){
  const s=Math.max(0,Math.ceil((end-now)/1000)),days=Math.floor(s/86400)
  const hms=[Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':')
  return (days?days+'d ':'')+hms
}
