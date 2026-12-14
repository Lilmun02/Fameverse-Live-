import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { gunzipSync } from 'node:zlib';

const JOIN = 'call.session_participant_joined';
const LEAVE = 'call.session_participant_left';
const MAX_BYTES = 10 * 1024 * 1024;
const roles = new Set(['host', 'watch', 'cohost']);
const authenticated = new WeakSet();

function id(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_.:@/-]{1,180}$/.test(value)) {
    throw new TypeError('Invalid Stream identifier');
  }
  return value;
}

function timestamp(value, roundUp = false) {
  const iso = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/;
  const match = typeof value === 'string' && iso.exec(value);
  if (match) {
    const milliseconds = (match[2] || '').padEnd(3, '0').slice(0, 3);
    const normalized = `${match[1]}.${milliseconds}Z`;
    const parsed = Date.parse(normalized);
    if (Number.isFinite(parsed) && new Date(parsed).toISOString() === normalized) {
      return parsed + Number(roundUp && /[1-9]/.test(match[2]?.slice(3) ?? ''));
    }
  }
  throw new TypeError('Invalid Stream timestamp');
}

// Stream Platform signs the exact uncompressed bytes, including whitespace.
// Only normalized fields needed to reconcile are retained. No raw payload logging.
export function decodeStreamBoundary(rawBody, signature, secret) {
  if (!Buffer.isBuffer(rawBody) || rawBody.length > MAX_BYTES) {
    throw new TypeError('Invalid Stream payload size or type');
  }
  if (typeof secret !== 'string' || secret.length === 0 ||
      typeof signature !== 'string' || !/^[0-9a-f]{64}$/.test(signature)) {
    throw new TypeError('Invalid Stream signature');
  }
  const body = rawBody[0] === 0x1f && rawBody[1] === 0x8b
    ? gunzipSync(rawBody, { maxOutputLength: MAX_BYTES }) : rawBody;
  const expected = createHmac('sha256', secret).update(body).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) {
    throw new TypeError('Invalid Stream signature');
  }
  const event = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
  if (event?.type !== JOIN && event?.type !== LEAVE) return null;
  const duration = event.type === LEAVE ? event.duration_seconds : null;
  if (event.type === LEAVE && (!Number.isSafeInteger(duration) || duration < 0 || duration > 2147483647)) {
    throw new TypeError('Invalid Stream duration');
  }
  const boundary = Object.freeze({
    type: event.type, callCid: id(event.call_cid), callSessionId: id(event.session_id),
    connectionId: id(event.participant?.user_session_id), userId: id(event.participant?.user?.id),
    eventAt: timestamp(event.created_at, event.type === JOIN),
    joinedAt: timestamp(event.participant?.joined_at),
    joinedFrom: timestamp(event.participant?.joined_at, true),
    duration,
  });
  authenticated.add(boundary);
  return boundary;
}

// Caller supplies the intersection of the server's confirmed broadcast window
// and app-owned role lease for this connection. Never pass browser/phone data.
export function reconcileStreamInterval(join, leave, window) {
  if (!authenticated.has(join) || !authenticated.has(leave) ||
      join.type !== JOIN || leave.type !== LEAVE ||
      join.callCid !== leave.callCid || join.callSessionId !== leave.callSessionId ||
      join.connectionId !== leave.connectionId || join.userId !== leave.userId ||
      join.joinedAt !== leave.joinedAt || join.joinedFrom !== leave.joinedFrom ||
      join.callCid !== window?.callCid || join.callSessionId !== window.callSessionId ||
      join.connectionId !== window.providerConnectionId || join.userId !== window.userId ||
      window.transport !== 'rtc' || !roles.has(window.role)) return null;

  const start = Math.max(join.joinedFrom, join.eventAt, timestamp(window.startedAt, true));
  const end = Math.min(leave.eventAt, leave.joinedAt + leave.duration * 1000, timestamp(window.endedAt));
  if (end - start < 1000) return null;
  const key = createHash('sha256').update(JSON.stringify([
    join.callCid, join.callSessionId, join.connectionId, join.userId, join.joinedAt,
  ])).digest('hex');
  return Object.freeze({
    intervalId: `stream:${key}`, userId: join.userId, role: window.role,
    startedAt: new Date(start).toISOString(), endedAt: new Date(end).toISOString(),
    connectedSeconds: Math.floor((end - start) / 1000),
  });
}
