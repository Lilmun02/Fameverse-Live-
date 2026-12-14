import SettingsPage from './SettingsPage.jsx'
import GifterProgressSection from '../profile/GifterProgressSection.jsx'

// The full gifter badge collection lives in Settings. Profiles show only the
// earned badge and level beside the name.
export default function GiftBadgesSettings({ gifterStats, onBack }) {
  return (
    <SettingsPage title="Gift badges" onBack={onBack}>
      <GifterProgressSection gifterStats={gifterStats} />
    </SettingsPage>
  )
}
