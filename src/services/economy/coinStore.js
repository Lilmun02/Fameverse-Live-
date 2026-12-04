import { supabase } from '../supabase.js'

// Native parity: FameCoinStoreScreen Stripe path (Build 48). Uses the existing
// authorized `stripe-checkout-session` function unchanged. Coins are credited
// only by the signed server webhook, never by this client.
export function normalizeStripePacks(raw) {
  const list = Array.isArray(raw) ? raw : []
  return list.map((row) => ({
    id: String(row?.id || ''),
    label: String(row?.label || ''),
    coins: Math.trunc(Number(row?.coins) || 0),
    priceCents: Math.trunc(Number(row?.price_cents) || 0),
    currency: String(row?.currency || 'USD').toUpperCase(),
  })).filter((pack) => pack.id && pack.coins > 0 && pack.priceCents > 0)
    .map((pack) => ({ ...pack, label: pack.label || `${pack.coins.toLocaleString()} Fame Coins` }))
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
  if (!parsed || parsed.protocol !== 'https:') throw Error('invalid-stripe-checkout-url')
  return parsed.toString()
}
