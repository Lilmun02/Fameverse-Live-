export default function WebCreatorMigration() {
  const openSupport = () => window.dispatchEvent(new Event('fameverse:badge-request'))
  return (
    <section id="bring-your-badge" className="fv-install-guide fv-creator-migration" aria-labelledby="fv-migration-title">
      <div className="fv-web-eyebrow">YOUR NEXT CHAPTER</div>
      <h2 id="fv-migration-title">Bring Your Badge</h2>
      <p>Coming from MeetMe, Tagged, Skout or LOVOO? Fameverse Live welcomes creators and their communities as we prepare for our release.</p>
      <div className="fv-migration-steps">
        <article><strong>01 · Save your proof</strong><p>Save a screenshot of your existing creator badge and username before your previous platform closes.</p></article>
        <article><strong>02 · Request recognition</strong><p>Sign in to Fameverse and tell our support team your previous platform and creator handle. Keep your evidence for private review.</p></article>
        <article><strong>03 · Join your community</strong><p>Eligible creators may receive a Fameverse verification badge after manual review.</p></article>
      </div>
      <button type="button" className="fv-web-primary-link" onClick={openSupport}>Request creator verification</button>
      <p className="fv-install-note">Free to request. Approval is not guaranteed. Existing badges, balances and earnings do not automatically transfer. Creator withdrawals are being prepared and are not yet available through the new Stripe payout system.</p>
    </section>
  )
}
