import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'

const a = '00000000-0000-4000-8000-000000000011'
const b = '00000000-0000-4000-8000-000000000022'
const other = '00000000-0000-4000-8000-000000000033'
const ddl = await readFile(new URL('../../docs/gift-studio/private-revision-store.sql', import.meta.url), 'utf8')
const { PGlite } = await import(process.env.PGLITE_MODULE
  ? pathToFileURL(process.env.PGLITE_MODULE).href
  : '@electric-sql/pglite')

test('private Gift Studio rehearsal enforces exact seats, immutable history and explicit QA staging', async () => {
  const db = new PGlite()
  try {
    await db.exec('create role anon; create role authenticated; create role service_role;')
    await db.exec(ddl)
    const change = (actor, expected, action, payload, restore = null, confirm = false) => db.query(
      'select gift_studio_private.change_revision($1,$2,$3,$4,$5::jsonb,$6,$7) as revision',
      [actor, 'winter', expected, action, payload && JSON.stringify(payload), restore, confirm],
    )
    const read = actor => db.query('select * from gift_studio_private.read_revisions($1,$2)', [actor, 'winter'])
    for (const role of ['anon', 'authenticated']) {
      await db.exec('set role ' + role)
      await assert.rejects(change(a, 0, 'save', { id: 'winter' }), { code: '42501' })
      await assert.rejects(read(a), { code: '42501' })
      await db.exec('reset role')
    }
    await db.exec('set role service_role')
    await assert.rejects(change(a, 0, 'save', { id: 'winter' }), { code: '42501' })
    await assert.rejects(db.query('select * from gift_studio_private.revision'), { code: '42501' })
    await db.exec('reset role')
    await db.query('insert into gift_studio_private.ceo_seat values (1,$1),(2,$2)', [a, b])
    await assert.rejects(db.query('insert into gift_studio_private.ceo_seat values (3,$1)', [other]), { code: '23514' })
    await db.exec('set role service_role')
    await assert.rejects(read(other), { code: '42501' })
    await assert.rejects(change(other, 0, 'save', { id: 'winter' }), { code: '42501' })
    await assert.rejects(change(a, 0, 'save', { id: 'wrong' }), { code: '22023' })
    assert.equal(Number((await change(a, 0, 'save', { id: 'winter', coinPrice: 20 })).rows[0].revision), 1)
    await assert.rejects(change(b, 0, 'save', { id: 'winter' }), { code: '40001' })
    assert.equal(Number((await change(b, 1, 'save', { id: 'winter', coinPrice: 25 })).rows[0].revision), 2)
    await assert.rejects(change(a, 2, 'stage_qa', null), { code: '22023' })
    await change(a, 2, 'stage_qa', null, null, true)
    await assert.rejects(change(b, 3, 'rollback', null, 999, true), { code: '22023' })
    await change(b, 3, 'rollback', null, 1, true)
    const history = (await read(a)).rows
    assert.deepEqual(history.map(r => [r.operation, r.payload.coinPrice, r.current_qa]), [
      ['rollback', 20, false], ['stage_qa', 25, true], ['save', 25, false], ['save', 20, false],
    ])
    assert.equal(Number(history[0].rollback_from), 1)
  } finally {
    await db.close()
  }
})
