import { auth as supabase } from '../auth.js'
import { nonnegativeInteger } from './walletSummary.js'

// Native parity: FameCoinStoreScreen Stripe path (Build 48). Uses the existing
// authorized `stripe-checkout-session` function unchanged. Coins are credited
// only by the signed server webhook, never by this client.
export function normalizeStripePacks(raw) {
  if (!Array.isArray(raw)) throw Error('Invalid coin pack catalog')
  const seen = new Set()
  return raw.map(row => {
    const id = row?.id
    const coins = nonnegativeInteger(row?.coins)
    const priceCents = nonnegativeInteger(row?.price_cents)
    const currency = typeof row?.currency === 'string' ? row.currency.toUpperCase() : ''
    if (typeof id !== 'string' || !id.trim() || id !== id.trim() || seen.has(id) ||
        coins === null || coins === 0 || priceCents === null || priceCents === 0 ||
        currency !== 'USD') {
      throw Error('Invalid coin pack catalog')
    }
    seen.add(id)
    const label = typeof row.label === 'string' && row.label.trim() ? row.label : `${coins.toLocaleString()} Fame Coins`
    return { id, label, coins, priceCents, currency }
  })
}

export function formatPackPrice(pack) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: pack.currency }).format(pack.priceCents / 100)
  } catch {
    return `$${(pack.priceCents / 100).toFixed(2)}`
  }
}

export async function loadStripeStoreConfig() {
  const { data, error } = await supabase.functions.invoke('stripe-checkout-session', { body: { action: 'config' } })
  if (error || !data || typeof data !== 'object' || data.error) throw error || Error('stripe-config')
  return {
    packs: normalizeStripePacks(data.packs),
    enabled: data.checkout_enabled === true,
    environment: data.environment === 'live' ? 'live' : 'test',
  }
}

export async function createStripeCheckout(packId) {
  const { data, error } = await supabase.functions.invoke('stripe-checkout-session', { body: { action: 'create', pack_id: packId } })
  if (error || !data || data.error) throw error || Error('stripe-create')
  const url = String(data.checkout_url || '')
  let parsed = null
  try { parsed = new URL(url) } catch { parsed = null }
  if (!parsed || parsed.protocol !== 'https:' || parsed.hostname !== 'checkout.stripe.com' ||
      parsed.username || parsed.password || parsed.port) throw Error('invalid-stripe-checkout-url')
  return parsed.toString()
}
