// Stream call-session counts, not FameTaps or historical attendance.
export function viewerCount(call, hostId) {
  if (!call || call.type !== "livestream" || call.backstage !== false ||
      call.ended_at || call.created_by?.id !== hostId) return null;
  const session = call.session;
  if (!session || !session.id || session.id !== call.current_session_id ||
      session.ended_at || session.live_ended_at) return null;
  const roles = session.participants_count_by_role;
  const anonymous = session.anonymous_participant_count;
  const valid = (n) => Number.isSafeInteger(n) && n >= 0;
  if (!roles || typeof roles !== "object" || Array.isArray(roles) ||
      !valid(anonymous) || !valid(roles.host) || roles.host < 1) return null;
  let count = anonymous;
  for (const [role, n] of Object.entries(roles)) {
    if (!valid(n)) return null;
    if (role === "anonymous") {
      if (n > 0) return null;
      continue;
    }
    if (role !== "host" && role !== "cohost" && role !== "co-host") count += n;
  }
  return valid(count) ? count : null;
}
