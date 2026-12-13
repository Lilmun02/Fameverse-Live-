export function ownerRoute(section) {
  const base = /^\/admin(?:\/|$)/.test(window.location.pathname) ? '/admin' : '/owner'
  return section === 'overview' ? base : base + '/' + section
}
