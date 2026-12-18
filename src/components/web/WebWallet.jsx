import WalletCard from '../settings/WalletCard.jsx'

export default function WebWallet({userId,accountRole}) {
  if (!userId) return null
  return <section className="fv-web-funds" aria-label="Your Fameverse wallet">
    <h2>Wallet</h2>
    <WalletCard key={userId} userId={userId} isOwner={accountRole === 'owner'}
      onRecharge={()=>window.location.assign('/coins')}/>
  </section>
}
