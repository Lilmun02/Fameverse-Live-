import { beforeEach, describe, expect, it, vi } from 'vitest'
const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }))
vi.mock('../../src/services/supabase.js', () => ({ supabase: { functions: { invoke } } }))
import { createStripeCheckout, loadStripeStoreConfig, normalizeStripePacks } from '../../src/services/economy/coinStore.js'

const pack = { id: 'pack-1000', label: '1000 Fame Coins', coins: 1000, price_cents: 899, currency: 'usd' }
beforeEach(() => vi.resetAllMocks())

describe('Settings recharge catalog and redirect safety', () => {
  it('preserves exact server amounts without rounding or currency substitution', () => {
    expect(normalizeStripePacks([pack])).toEqual([
      { id: pack.id, label: pack.label, coins: 1000, priceCents: 899, currency: 'USD' },
    ])
    expect(normalizeStripePacks([{ ...pack, coins: '1000', price_cents: '899' }])[0].priceCents).toBe(899)
  })

  it('rejects invalid amounts, ambiguous identifiers and invalid USD catalogs', () => {
    for (const row of [
      { ...pack, coins: 1.5 }, { ...pack, price_cents: 899.9 },
      { ...pack, coins: Number.MAX_SAFE_INTEGER + 1 }, { ...pack, price_cents: 0 },
      { ...pack, currency: 'EUR' }, { ...pack, currency: undefined },
      { ...pack, id: '' }, { ...pack, id: ' pack-1000' },
    ]) expect(() => normalizeStripePacks([row])).toThrow('Invalid coin pack catalog')
    expect(() => normalizeStripePacks([pack, pack])).toThrow('Invalid coin pack catalog')
    expect(() => normalizeStripePacks(null)).toThrow('Invalid coin pack catalog')
  })

  it('fails closed on a malformed enabled store', async () => {
    invoke.mockResolvedValue({ data: { checkout_enabled: true, packs: [{ ...pack, coins: 1.5 }] }, error: null })
    await expect(loadStripeStoreConfig()).rejects.toThrow('Invalid coin pack catalog')
  })

  it('accepts Stripe Checkout and rejects lookalikes or credential-bearing URLs', async () => {
    const valid = 'https://checkout.stripe.com/c/pay/cs_test_example'
    invoke.mockResolvedValue({ data: { checkout_url: valid }, error: null })
    expect(await createStripeCheckout(pack.id)).toBe(valid)
    for (const url of [
      'http://checkout.stripe.com/c/pay/test',
      'https://checkout.stripe.com.example.test/c/pay/test',
      'https://user@checkout.stripe.com/c/pay/test',
      'https://checkout.stripe.com:8443/c/pay/test',
      'https://example.test/c/pay/test',
    ]) {
      invoke.mockResolvedValue({ data: { checkout_url: url }, error: null })
      await expect(createStripeCheckout(pack.id)).rejects.toThrow('invalid-stripe-checkout-url')
    }
  })
})
