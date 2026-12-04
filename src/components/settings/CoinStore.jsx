import { useCallback, useEffect, useRef, useState } from 'react'
import { loadBetaWalletBalance } from '../../services/giftWallet.js'
import { createStripeCheckout, formatPackPrice, loadStripeStoreConfig } from '../../services/economy/coinStore.js'

// Native parity: FameCoinStoreScreen ("Buy Fame Coins"), Stripe Checkout path.
export default function CoinStore({ userId, onBack }) {
  const [balance, setBalance] = useState(null)
  const [store, setStore] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [busyPack, setBusyPack] = useState('')
  const [notice, setNotice] = useState('')
  const awaitingReturn = useRef(false)
  const balanceRef = useRef(0)

  const load = useCallback(async () => {
    setLoadError('')
    try {
      const value = await loadBetaWalletBalance(userId)
      balanceRef.current = value
      setBalance(value)
    } catch { setLoadError('Fameverse could not load the coin store right now.') }
    try { setStore(await loadStripeStoreConfig()) } catch { setStore({ packs: [], enabled: false, failed: true }) }
  }, [userId])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    const onVisible = async () => {
      if (document.visibilityState !== 'visible' || !awaitingReturn.current) return
      awaitingReturn.current = false
      const before = balanceRef.current
      try {
        const next = await loadBetaWalletBalance(userId)
        balanceRef.current = next
        setBalance(next)
        setNotice(next > before
          ? `${(next - before).toLocaleString()} Fame Coins added through Stripe. Balance: ${next.toLocaleString()}.`
          : 'Stripe payment confirmation is still processing. Tap Refresh to check your Fame Coin balance.')
      } catch {
        setNotice('Fameverse could not refresh your balance yet. Stripe Checkout never credits coins from the browser alone.')
      } finally { setBusyPack('') }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [userId])

  async function buy(pack) {
    if (busyPack) return
    if (!store?.enabled) { setNotice('Stripe Checkout is wired but not enabled for this environment yet.'); return }
    setBusyPack(pack.id); setNotice('')
    // Open the tab inside the tap gesture so iPhone Safari does not block it.
    const tab = window.open('', '_blank')
    try {
      const url = await createStripeCheckout(pack.id)
      awaitingReturn.current = true
      setNotice('Stripe Checkout opened. Fame Coins are credited only after Stripe confirms payment with Fameverse.')
      if (tab) { tab.opener = null; tab.location.href = url } else window.location.assign(url)
    } catch {
      tab?.close()
      awaitingReturn.current = false
      setBusyPack('')
      setNotice('Stripe Checkout could not start. No Fame Coins were charged.')
    }
  }

  return (
    <section className="fv-legal-screen fv-coin-store">
      <header className="fv-legal-bar"><button type="button" onClick={onBack} aria-label="Back to Settings">‹</button><h2>Buy Fame Coins</h2><button type="button" className="fv-coin-refresh" onClick={() => { setNotice(''); void load() }} aria-label="Refresh store">↻</button></header>
      <div className="fv-coin-hero">
        <span>Your Fame Coins</span>
        <strong data-testid="coin-store-balance">{balance === null ? '…' : balance.toLocaleString()}</strong>
        <div><em>SECURE STORE</em><small>Verified checkout</small></div>
      </div>
      {loadError && <p className="fv-coin-notice" role="alert">{loadError}</p>}
      {notice && <p className="fv-coin-notice" role="status">{notice}</p>}
      <div className="fv-coin-head"><b>Stripe Checkout</b>{store && !store.failed && <i>{store.environment === 'live' ? 'STRIPE LIVE' : 'STRIPE TEST'}</i>}</div>
      <p className="fv-coin-copy">Stripe opens its hosted Checkout page in your browser. Fameverse never collects your card number and only credits coins after the signed Stripe webhook is verified on the server.</p>
      {!store && <p className="fv-coin-copy" role="status">Loading coin packs…</p>}
      {store?.failed && <p className="fv-coin-notice">Stripe Checkout packs could not be loaded right now.</p>}
      {store && !store.failed && !store.enabled && <p className="fv-coin-notice">Stripe Checkout is wired but disabled until the matching test/live Stripe secrets are configured on the Fameverse backend.</p>}
      <div className="fv-coin-packs">
        {store?.packs.map((pack) => (
          <div className="fv-coin-pack" key={pack.id}>
            <span className="fv-coin-gem" aria-hidden="true">F</span>
            <span className="fv-coin-pack-copy"><b>{pack.coins.toLocaleString()}</b><small>Fame Coins · {formatPackPrice(pack)}</small></span>
            <button type="button" disabled={Boolean(busyPack) || !store.enabled} onClick={() => buy(pack)}>{busyPack === pack.id ? 'Opening…' : 'Buy'}</button>
          </div>
        ))}
      </div>
      <p className="fv-coin-legal">Fame Coins are consumable digital currency for gifting inside Fameverse. Stripe purchases are credited only after a signed Stripe webhook confirms payment. Creator earnings and owner reward reserves are separate balances.</p>
    </section>
  )
}
