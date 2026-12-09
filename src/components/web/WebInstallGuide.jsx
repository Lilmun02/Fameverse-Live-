const APP_URL = 'https://fameverse-pwa.vercel.app/'

export default function WebInstallGuide() {
  return (
    <section className="fv-install-guide" aria-labelledby="fv-install-title">
      <div className="fv-web-eyebrow">YOUR FAME. YOUR UNIVERSE.</div>
      <h2 id="fv-install-title">Get Fameverse Live</h2>
      <p>Install the web app directly on your phone. No app store download required.</p>
      <a className="fv-web-primary-link" href={APP_URL}>Open Fameverse Live</a>
      <div className="fv-install-platforms">
        <details><summary>Install on iPhone (iOS)</summary>
          <ol><li>Open Fameverse Live in Safari.</li><li>Tap Share. If needed, open the More menu first.</li><li>Choose Add to Home Screen.</li><li>Enable Open as Web App if shown, then tap Add.</li><li>Open Fameverse Live from your Home Screen.</li></ol>
        </details>
        <details><summary>Install on Android</summary>
          <ol><li>Open Fameverse Live in Chrome.</li><li>Tap the three-dot menu.</li><li>Choose Install app, Add to Home screen, or Install and create shortcut.</li><li>Select Install and confirm. If only a shortcut is offered, you can add it instead.</li><li>Open Fameverse Live from your Home Screen.</li></ol>
        </details>
      </div>
      <p className="fv-install-note">Use your existing Fameverse account to sign in. This is the web app, not the native App Store or Google Play release.</p>
    </section>
  )
}
