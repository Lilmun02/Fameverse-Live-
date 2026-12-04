import GifterProgressSection from '../profile/GifterProgressSection.jsx'

// The full gifter badge collection lives in Settings. Profiles show only the
// earned badge and level beside the name.
export default function GiftBadgesSettings({ gifterStats, onBack }) {
  return (
    <section className="panel full-panel account-panel">
      <button className="account-back" onClick={onBack}>← Settings</button>
      <span className="eyebrow">GIFT BADGES</span>
      <h2>Gift badges</h2>
      <GifterProgressSection gifterStats={gifterStats} />
    </section>
  )
}
