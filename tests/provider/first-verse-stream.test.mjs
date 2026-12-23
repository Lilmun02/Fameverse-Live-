import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import test from 'node:test';
import { decodeStreamBoundary, reconcileStreamInterval } from '../../scripts/lib/first-verse-stream.mjs';

const secret = 'synthetic-fixture-key';
const userId = 'd121b341-70af-4f17-abda-29987a556a72';
const joinTime = '2026-11-01T12:00:00Z';
const liveTime = '2026-11-01T12:01:00Z';
const endTime = '2026-11-01T12:06:00Z';
function signed(event, gzip = false) {
  const payload = Buffer.from(JSON.stringify(event));
  return [gzip ? gzipSync(payload) : payload, createHmac('sha256', secret).update(payload).digest('hex'), secret];
}
const base = { call_cid: 'livestream:room-1', session_id: 'call-session-1', participant: {
  user: { id: userId }, user_session_id: 'connection-1', joined_at: joinTime, role: 'host',
} };
const joined = { ...base, type: 'call.session_participant_joined', created_at: joinTime };
const left = { ...base, type: 'call.session_participant_left', created_at: endTime, duration_seconds: 360 };
const trusted = { callCid: base.call_cid, callSessionId: base.session_id, userId, role: 'watch',
  providerConnectionId: base.participant.user_session_id, startedAt: liveTime, endedAt: endTime, transport: 'rtc' };
const verified = (event) => decodeStreamBoundary(...signed(event));
const interval = (leave = left, window = trusted) => reconcileStreamInterval(verified(joined), verified(leave), window);

test('verifies exact and compressed bytes before admitting a signed boundary', () => {
  assert.deepEqual(decodeStreamBoundary(...signed(joined, true)), verified(joined));
  const [body, signature] = signed(joined);
  assert.throws(() => decodeStreamBoundary(Buffer.concat([body, Buffer.from(' ')]), signature, secret), /signature/);
  assert.throws(() => decodeStreamBoundary(body, signature, 'unrelated-key'), /signature/);
  assert.throws(() => decodeStreamBoundary(body, '0'.repeat(63), secret), /signature/);
  assert.throws(() => decodeStreamBoundary(Buffer.alloc(10 * 1024 * 1024 + 1), signature, secret), /payload/);
  assert.throws(() => decodeStreamBoundary(gzipSync(Buffer.alloc(10 * 1024 * 1024 + 1)), signature, secret));
  assert.equal(verified({ type: 'call.session_ended' }), null);
});

test('matches one exact RTC connection and clips backstage time to actual live window', () => {
  const result = interval();
  assert.equal(result.role, 'watch', 'provider role cannot override app role');
  assert.equal(result.startedAt, new Date(liveTime).toISOString());
  assert.equal(result.endedAt, new Date(endTime).toISOString());
  assert.equal(result.connectedSeconds, 300);
  assert.deepEqual(interval(), result, 'a retried event derives the same key');
  assert.equal(interval(left, { ...trusted, transport: 'hls' }), null);
  assert.equal(interval(left, { ...trusted, startedAt: endTime }), null);
});

test('rejects forged normalized data, wrong users/rooms, and reconnect edges', () => {
  assert.equal(reconcileStreamInterval({ ...verified(joined) }, verified(left), trusted), null);
  assert.equal(interval(left, { ...trusted, userId: 'wrong' }), null);
  assert.equal(interval(left, { ...trusted, callSessionId: 'reused-call-id' }), null);
  assert.equal(interval(left, { ...trusted, providerConnectionId: 'stale-connection' }), null);
  assert.equal(interval({ ...left, participant: { ...left.participant, user_session_id: 'reconnected' } }), null);
  assert.equal(interval({ ...left, call_cid: 'livestream:other' }), null);
});

test('uses reported duration as an upper bound, never delayed delivery time', () => {
  assert.equal(interval({ ...left, duration_seconds: 359 }).connectedSeconds, 299);
  assert.equal(interval({ ...left, duration_seconds: 45 }), null);
  assert.throws(() => interval({ ...left, duration_seconds: -1 }), /duration/);
  assert.throws(() => interval({ ...left, created_at: 'yesterday' }), /time/);
  assert.equal(interval({ ...left, created_at: liveTime, duration_seconds: 360 }), null);
});

test('rounds sub-millisecond start inward at the mission boundary', () => {
  const result = interval(left, { ...trusted, startedAt: '2026-11-01T12:01:00.000001Z' });
  assert.equal(result.connectedSeconds, 299);
  assert.throws(() => interval(left, { ...trusted, startedAt: '2026-02-30T12:01:00Z' }), /time/);
});
