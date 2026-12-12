// The RPC sees the verified JWT forwarded by this request's Supabase client.
// It uses the Auth session row to detect revocation before JWT expiry.
export async function ownerSessionActive(client, requireRecentPassword) {
  const { data, error } = await client.schema('public').rpc('owner_session_active_v1', {
    p_recent_password: requireRecentPassword,
  })
  return !error && data === true
}
