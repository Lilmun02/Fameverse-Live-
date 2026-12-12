import { useEffect, useState } from 'react'
import { browserAlertPermission } from '../../hooks/useSystemInbox.js'

const STATUS = {
  granted: 'On for this browser',
  denied: 'Blocked in this browser',
  default: 'Off',
  unsupported: 'Not supported in this browser',
}

export default function NotificationSettings({ onBack, onOpenInbox }) {
  const [permission, setPermission] = useState(browserAlertPermission)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const sync = () => setPermission(browserAlertPermission())
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])
  async function enable() {
    if (busy || permission !== 'default') return
    setBusy(true)
    try { setPermission(await Notification.requestPermission()) } catch { setPermission(browserAlertPermission()) } finally { setBusy(false) }
  }
  return (
    <section className="panel full-panel account-panel">
      <button className="account-back" onClick={onBack}>← Settings</button>
      <span className="eyebrow">NOTIFICATIONS</span>
      <h2>Notifications</h2>
      <p className="settings-detail-copy">Your private Inbox always receives policy notices, app updates and progression notices, whether or not browser alerts are on.</p>
      <div className="settings-info-card">
        <b>Browser alerts</b>
        <p role="status">Status: {STATUS[permission] || STATUS.default}</p>
        <p>When on, this browser shows an alert for a new Inbox notice while Fameverse is open in the background. Alerts after the app is closed are not available yet.</p>
        {permission === 'default' && <button type="button" className="settings-row" disabled={busy} onClick={enable}><span><b>{busy ? 'Waiting for your browser…' : 'Turn on browser alerts'}</b></span></button>}
        {permission === 'denied' && <p>To turn alerts on, allow notifications for this site in your browser or device settings.</p>}
        {permission === 'granted' && <p>To turn alerts off, block notifications for this site in your browser or device settings.</p>}
      </div>
      <button type="button" className="settings-row" onClick={onOpenInbox}><span><b>Open Inbox</b><small>Read your private system notices</small></span><i>›</i></button>
    </section>
  )
}
