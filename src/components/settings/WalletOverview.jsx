import SettingsPage from './SettingsPage.jsx'
import WalletCard from './WalletCard.jsx'

export default function WalletOverview({userId,onBack,onNavigate,isOwner}) {
  return <SettingsPage title="Wallet" onBack={onBack} className="fv-wallet-page">
    <WalletCard key={userId} userId={userId} isOwner={isOwner} onRecharge={()=>onNavigate('coinStore')}/>
  </SettingsPage>
}
