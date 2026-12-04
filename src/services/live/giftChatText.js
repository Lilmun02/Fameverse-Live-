// Native parity: stream_host_live_screen.dart gift receipt text (Build 48).
export function giftChatText(gift, quantity) {
  const count = Math.max(1, Number(quantity) || 1)
  const symbol = gift?.activityEmoji || gift?.emoji || '✦'
  const label = gift?.label || 'a gift'
  if (count > 1) {
    const coins = Math.max(0, Number(gift?.cost) || 0) * count
    return `${symbol} ${label} · ${count}x combo · ${coins.toLocaleString()} coins`
  }
  return `${symbol} sent ${label}`
}

export const NATIVE_CHAT_VISIBLE = 6

export function visibleChat(messages) {
  const list = Array.isArray(messages) ? messages : []
  return list.length > NATIVE_CHAT_VISIBLE ? list.slice(-NATIVE_CHAT_VISIBLE) : list
}
