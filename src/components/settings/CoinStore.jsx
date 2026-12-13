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
  const balanceRef = useRef(null)

  const load = useCallback(async () => {
    setLoadError('')
    setBalance(null)
    balanceRef.current = null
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
        setNotice(before !== null && next > before
          ? `Your coin balance is now ${next.toLocaleString()}. Check purchase history for payment status.`
          : 'Check purchase history for your payment status, or refresh your coin balance.')
      } catch {
        setNotice('Your balance could not refresh. Try again in a moment.')
      } finally { setBusyPack('') }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [userId])

  async function buy(pack) {
    if (busyPack) return
    if (!store?.enabled) { setNotice('Recharge is currently unavailable.'); return }
    setBusyPack(pack.id); setNotice('')
    // Open the tab inside the tap gesture so iPhone Safari does not block it.
    const tab = window.open('', '_blank')
    try {
      const url = await createStripeCheckout(pack.id)
      awaitingReturn.current = true
      setNotice('Complete your payment in the checkout tab. Coins are added after payment confirmation.')
      if (tab) { tab.opener = null; tab.location.href = url } else window.location.assign(url)
    } catch {
      tab?.close()
      awaitingReturn.current = false
      setBusyPack('')
      setNotice('Checkout could not open. Check your purchase history before trying again.')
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
      <div className="fv-coin-head"><b>Choose a coin pack</b>{store && !store.failed && store.environment !== 'live' && <i>Test checkout</i>}</div>
      <p className="fv-coin-copy">Pay securely with Stripe. Coins are added to your balance after payment is confirmed.</p>
      {!store && <p className="fv-coin-copy" role="status">Loading coin packs…</p>}
      {store?.failed && <p className="fv-coin-notice">Coin packs could not load. Please refresh.</p>}
      {store && !store.failed && !store.enabled && <p className="fv-coin-notice">Recharge is currently unavailable.</p>}
      <div className="fv-coin-packs">
        {store?.packs.map((pack) => (
          <div className="fv-coin-pack" key={pack.id}>
            <span className="fv-coin-gem" aria-hidden="true">F</span>
            <span className="fv-coin-pack-copy"><b>{pack.coins.toLocaleString()}</b><small>Fame Coins · {formatPackPrice(pack)}</small></span>
            <button type="button" disabled={Boolean(busyPack) || !store.enabled} onClick={() => buy(pack)}>{busyPack === pack.id ? 'Opening…' : 'Buy'}</button>
          </div>
        ))}
      </div>
      <p className="fv-coin-legal">Fame Coins are used to send gifts on Fameverse.</p>
    </section>
  )
}
