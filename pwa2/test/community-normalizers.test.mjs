import test from 'node:test';
import assert from 'node:assert/strict';
import * as service from '../src/community-data.mjs';
import * as normalizers from '../src/community-normalizers.mjs';

test('community service preserves its original normalizer exports', () => {
  for (const name of ['profileFromRow', 'normalizeRooms', 'filterCreators', 'normalizeLiveDraft', 'normalizeProfileEdit']) {
    assert.equal(service[name], normalizers[name]);
  }
  assert.equal('validCount' in service, false);
});

test('extracted normalizers preserve counts, validation and profile semantics', () => {
  assert.equal(normalizers.validCount('120'), 120);
  assert.equal(normalizers.validCount(-1), null);
  assert.equal(normalizers.validCount('1.2'), null);
  assert.deepEqual(normalizers.normalizeLiveDraft({ title: ' Live ', goal: ' Hello ' }), { title: 'Live', goal: 'Hello' });
  assert.throws(() => normalizers.normalizeLiveDraft({ title: 'x'.repeat(81), goal: '' }), /exceeds limits/);
  assert.deepEqual(normalizers.normalizeProfileEdit({ display_name: ' Creator ', username: ' NAME ', bio: ' Bio ' }), { display_name: 'Creator', username: 'name', bio: 'Bio' });
  assert.throws(() => normalizers.normalizeProfileEdit({ display_name: '', username: '', bio: '' }), /Invalid profile fields/);
  const rooms = normalizers.normalizeRooms([{ room_id: 'r', host_user_id: 'h', host_username: 'host', fame_taps: '42' }]);
  assert.equal(rooms[0].taps, 42);
  assert.equal('viewerCount' in rooms[0], false);
  assert.equal(rooms[0].host.name, 'host');
});
