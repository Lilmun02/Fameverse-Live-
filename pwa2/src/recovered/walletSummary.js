// Exact integer amounts only; missing or inconsistent financial data is not zero.
export function nonnegativeInteger(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value))) return null
  const number = Number(value)
  return Number.isSafeInteger(number) && number >= 0 ? number : null
}
export function walletSummary(funding, earnings, exchangeHistory) {
  const total = nonnegativeInteger(funding?.total_balance)
  const cash = nonnegativeInteger(funding?.cash_backed_coins)
  const promo = nonnegativeInteger(funding?.promo_coins)
  if (total === null || cash === null || promo === null || cash + promo !== total) throw Error('Wallet funding mismatch')
  // The legacy backend combines recharge and converted earnings in its cash bucket.
  // Only display a purchase balance when the existing exchange history is empty.
  const purchased = cash === 0 ? 0 : Array.isArray(exchangeHistory) && exchangeHistory.length === 0 ? cash : null
  return {total, purchased, cash, promo, earnings: nonnegativeInteger(earnings?.withdrawable_cents)}
}
