const destinations = new Map([
  ['https://fameverse-pwa.vercel.app', 'https://fameverse-pwa.vercel.app/'],
  ['https://fameverse.app', 'https://fameverse.app/settings'],
])

export function payoutOrigin(origin) {
  // Server calls without a browser Origin retain the original PWA return URL.
  const site = origin === null ? 'https://fameverse-pwa.vercel.app' : origin
  const returnUrl = destinations.get(site)
  return returnUrl ? {site, returnUrl} : null
}

export function validPayoutReturn(url) {
  return Array.from(destinations.values()).includes(url)
}
