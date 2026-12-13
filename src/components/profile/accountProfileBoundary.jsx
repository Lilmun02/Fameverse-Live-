// Keep the identity boundary independently testable without importing browser-only services.
export function renderAccountProfile(Component, props) {
  return <Component key={props.session?.user?.id || 'signed-out'} {...props} />
}
