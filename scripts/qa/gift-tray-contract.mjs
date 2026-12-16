// Acceptance only. Call with a captured public viewer tray, not a draft,
// private QA catalog, Wallet balance, or ledger data.
export function tierForCoins(coins) {
  if (!Number.isSafeInteger(coins) || coins < 1) return null
  if (coins < 100) return 'Bronze'
  if (coins < 1_000) return 'Silver'
  if (coins < 10_000) return 'Gold'
  return 'Platinum'
}

const supportedArt = new Set(['poster', 'vector', 'neutral'])
const assetRef = /^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,179}$/

export function checkTraySnapshot(snapshot) {
  if (snapshot?.version !== 1 || !Array.isArray(snapshot.gifts)) return ['snapshot-shape']
  const issues = []
  if (snapshot.visibleViewerBalances !== 1) issues.push('viewer-balance-count')
  const oneCoin = snapshot.gifts.filter(gift => gift?.coins === 1).length
  if (oneCoin !== 1) issues.push(`entry-coin-count:${oneCoin}`)
  const seenIds = new Set()
  for (const [index, gift] of snapshot.gifts.entries()) {
    const id = gift?.id
    if (typeof id !== 'string' || !assetRef.test(id)) {
      issues.push(`id:${index}`)
      continue
    }
    if (seenIds.has(id)) issues.push(`duplicate-id:${id}`)
    seenIds.add(id)
    const expectedTier = tierForCoins(gift.coins)
    if (expectedTier === null) issues.push(`price:${id}`)
    else if (gift.tier !== expectedTier) issues.push(`tier:${id}`)
    const { mode, assetId } = gift.artwork ?? {}
    if (!supportedArt.has(mode) || typeof assetId !== 'string' || !assetRef.test(assetId)) {
      issues.push(`artwork:${id}`)
    } else if (gift.coins === 1 && mode === 'neutral') {
      issues.push(`entry-artwork:${id}`)
    }
  }
  return issues
}
