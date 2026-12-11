import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const modulePath = process.env.PGLITE_MODULE;
const { PGlite } = await import(modulePath ? pathToFileURL(modulePath).href : '@electric-sql/pglite');

test('staged PostgreSQL gift send policy', async (t) => {
  const db = new PGlite();
  try {
    await db.exec('create role service_role; create role anon; create role authenticated;');
    await db.exec(await readFile(new URL('../docs/gift-studio/gift-send-policy.sql', import.meta.url), 'utf8'));
    const personas = ['host', 'viewer', 'cohost', 'box', 'other', 'expired', 'unrelated'];
    const id = Object.fromEntries(personas.map((name, i) => [name, `10000000-0000-4000-8000-00000000000${i + 1}`]));
    const reg = 'gift_send_private.assert_can_send';
    const check = (role, values) => db.transaction(async (tx) => {
      await tx.exec(`set local role ${role}`);
      return tx.query(`select ${reg}($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, values);
    });
    const base = [id.viewer, id.host, id.host, true, true, [id.cohost, id.box], 'public', false, null, null];
    const args = (changes) => Object.assign([...base], changes);
    const denied = (promise) => assert.rejects(promise, { code: '42501' });
    const trusted = (changes = {}) => check('service_role', args(changes));

    await t.test('eligible viewer can send to host or active seat', async () => {
      await trusted();
      await trusted({ 1: id.cohost });
      await trusted({ 1: id.box });
    });
    await t.test('only live and backend-authorized viewers can send', async () => {
      await denied(trusted({ 3: false }));
      await denied(trusted({ 3: null }));
      await denied(trusted({ 4: false }));
      await denied(trusted({ 4: null }));
      await denied(trusted({ 5: null }));
      await denied(trusted({ 5: [null] }));
      await denied(trusted({ 1: id.expired }));
    });
    await t.test('solo host sending is denied; shared-room host can send to a current seat', async () => {
      await denied(trusted({ 0: id.host, 1: id.box, 5: [] }));
      await denied(trusted({ 0: id.host, 1: id.host }));
      await trusted({ 0: id.host, 1: id.box, 4: false });
    });
    await t.test('active cohosts and boxes can send, never to themselves', async () => {
      await trusted({ 0: id.cohost, 1: id.box, 4: false });
      await trusted({ 0: id.box, 1: id.host, 4: false });
      await denied(trusted({ 0: id.box, 1: id.box }));
      await denied(trusted({ 0: id.expired, 4: false }));
    });
    await t.test('private test lane needs both exact CEO seats and a verified private room', async () => {
      const testLane = { 6: 'private_test', 7: true, 8: id.host, 9: id.viewer };
      await trusted(testLane);
      await trusted({ ...testLane, 0: id.host, 1: id.viewer, 4: false, 5: [id.viewer] });
      await denied(trusted({ ...testLane, 7: false }));
      await denied(trusted({ ...testLane, 7: null }));
      await denied(trusted({ ...testLane, 9: null }));
      await denied(trusted({ ...testLane, 9: id.host }));
      await denied(trusted({ ...testLane, 0: id.unrelated }));
      await denied(trusted({ ...testLane, 1: id.cohost }));
      await denied(trusted({ 6: 'unknown' }));
      await denied(trusted({ 6: null }));
    });
    await t.test('assertion is unavailable to all non-server execution roles', async () => {
      await denied(check('anon', base));
      await denied(check('authenticated', base));
    });
  } finally {
    await db.close();
  }
});
