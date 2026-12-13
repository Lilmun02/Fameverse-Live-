export const fixtureOwner = '11111111-1111-4111-8111-111111111111'
export const fixtureAdmin = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

// Used with a mocked Supabase Auth verifier.
export function passwordToken(sub = fixtureOwner, method = 'password') {
  const claims = { sub, amr: [{ method }] }
  return 'e30.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.fixture'
}
