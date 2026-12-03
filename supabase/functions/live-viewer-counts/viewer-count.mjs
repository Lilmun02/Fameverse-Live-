// Stream call-session counts, not FameTaps or historical attendance.
export function viewerCount(call, hostId, cohostId) {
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
  if (cohostId) {
    // If the provider's participant snapshot is incomplete, do not guess
    // whether the authorized co-host is connected or counted as a viewer.
    const participants = session.participants;
    if (!Array.isArray(participants)) return null;
    const observed = new Map();
    const sessions = new Set();
    let cohostConnections = 0;
    for (const participant of participants) {
      const id = participant?.user?.id;
      const role = participant?.role;
      const sessionId = participant?.user_session_id;
      if (typeof id !== "string" || typeof role !== "string" ||
          typeof sessionId !== "string" || !sessionId || sessions.has(sessionId)) return null;
      sessions.add(sessionId);
      if (role === "anonymous") continue;
      observed.set(role, (observed.get(role) ?? 0) + 1);
      if (id === cohostId && role !== "host" && role !== "cohost" && role !== "co-host") {
        cohostConnections++;
      }
    }
    for (const [role, n] of Object.entries(roles)) {
      if (role !== "anonymous" && (observed.get(role) ?? 0) !== n) return null;
    }
    for (const role of observed.keys()) {
      if (!Object.hasOwn(roles, role)) return null;
    }
    count -= cohostConnections;
  }
  return valid(count) ? count : null;
}
