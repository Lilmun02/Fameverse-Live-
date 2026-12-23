import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { collectStoryProof } from '../../scripts/lib/first-verse-story-proof.mjs'

const row = {objectId:'obj',version:'v1',size:3}
const body = (...parts) => (async function*(){yield* parts})()
const hash = createHash('sha256').update('abc').digest('hex')
test('downloads all Story bytes and submits a version-bound proof once', async () => {
  let count=0
  const proof=await collectStoryProof('story',{
    lookup:async()=>row,
    download:async()=>body(Buffer.from('a'),Buffer.from('bc')),
    record:async value=>{count++;return value}
  })
  assert.deepEqual(proof,{storyId:'story',objectId:'obj',version:'v1',bytes:3,sha256:hash})
  assert.equal(count,1)
})
test('does not submit proof for replaced, short, oversized or unreadable objects', async () => {
  for (const [after,os] of [[{...row,version:'v2'},'abc'],[row,'ab'],[row,'abcd'],[null,'abc']]) {
    let reads=0
    assert.equal(await collectStoryProof('story',{
      lookup:async()=>reads++ ? after : row,download:async()=>body(Buffer.from(os)),
      record:()=>assert.fail('invalid proof submitted')
    }),false)
  }
  await assert.rejects(collectStoryProof('story',{
    lookup:async()=>row,download:async()=>{throw new Error('storage unavailable')},
    record:()=>assert.fail('invalid proof submitted')
  }),/storage unavailable/)
})
