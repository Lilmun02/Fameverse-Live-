import assert from 'node:assert/strict'
import test from 'node:test'
import { checkTraySnapshot, tierForCoins } from '../../scripts/qa/gift-tray-contract.mjs'

const art = { mode: 'vector', assetId: 'fixture-vector' }
const gift = (id, coins, tier, artwork = art) => ({ id, coins, tier, artwork })
const entry = gift('fixture-entry', 1, 'Bronze')
const yacht = gift('fixture-yacht', 1_000, 'Gold')
const base = { version: 1, visibleViewerBalances: 1, gifts: [entry, yacht] }

test('uses nonoverlapping tiers and rejects non-integer or unsafe prices', () => {
  for (const [coins, tier] of [[1, 'Bronze'], [99, 'Bronze'], [100, 'Silver'], [999, 'Silver'],
    [1_000, 'Gold'], [9_999, 'Gold'], [10_000, 'Platinum'], [51_000, 'Platinum']]) {
    assert.equal(tierForCoins(coins), tier)
  }
  for (const coins of [0, -1, 0.99, '1', Infinity, Number.MAX_SAFE_INTEGER + 1]) assert.equal(tierForCoins(coins), null)
})

test('an isolated fixture can meet the contract with no real SKU selection', () => {
  assert.deepEqual(checkTraySnapshot(base), [])
  assert.deepEqual(checkTraySnapshot({
    ...base, gifts: [entry, { ...yacht, artwork: { mode: 'neutral', assetId: 'fixture-fallback' } }],
  }), [])
})

test('rejects the observed regression: five one-coin gift IDs and a keyboard yacht', () => {
  const gifts = ['rose', 'heart', 'fire', 'star', 'crown'].map(id => gift(id, 1, 'Bronze'))
  gifts.push(gift('yacht', 90, 'Bronze', { mode: 'keyboard', text: '🛥️' }))
  assert.deepEqual(checkTraySnapshot({ ...base, gifts }), ['entry-coin-count:5', 'artwork:yacht'])
})

test('requires original art for the entry gift and checks category per gift', () => {
  assert.deepEqual(checkTraySnapshot({ ...base, gifts: [
    { ...entry, artwork: { mode: 'neutral', assetId: 'fixture-fallback' } },
    { ...yacht, tier: 'Silver' },
  ] }), ['entry-artwork:fixture-entry', 'tier:fixture-yacht'])
  assert.deepEqual(checkTraySnapshot({ ...base, gifts: [yacht] }), ['entry-coin-count:0'])
})

test('requires one rendered viewer balance without confusing it with Wallet', () => {
  for (const visibleViewerBalances of [0, 2, '1', undefined]) {
    assert.deepEqual(checkTraySnapshot({ ...base, visibleViewerBalances }), ['viewer-balance-count'])
  }
})

test('rejects duplicate identifiers and missing or unsupported artwork evidence', () => {
  assert.deepEqual(checkTraySnapshot({ ...base, gifts: [entry, { ...yacht, id: entry.id, artwork: {} }] }),
    ['duplicate-id:fixture-entry', 'artwork:fixture-entry'])
  assert.deepEqual(checkTraySnapshot({ version: 0, gifts: [] }), ['snapshot-shape'])
  assert.deepEqual(checkTraySnapshot({ ...base, gifts: [entry, { ...yacht, coins: 0 }] }),
    ['price:fixture-yacht'])
})
