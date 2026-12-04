import {test,expect} from 'vitest'
import {readFollowPages} from '../../src/features/follows/readPages.js'

test('reads reverse edges beyond a short first page before classifying a follow',async()=>{
  const seen=[]
  const rows=await readFollowPages('id',async after=>{
    seen.push(after)
    return {data:after===null?[{id:'a'}]:after==='a'?[{id:'b'}]:[]}
  })
  expect(seen).toEqual([null,'a','b'])
  expect(rows).toEqual([{id:'a'},{id:'b'}])
})
test('a failed later page is not treated as an empty list',async()=>{
  await expect(readFollowPages('id',async after=>after?{error:Error('unavailable')}:{data:[{id:'a'}]})).rejects.toThrow('unavailable')
})
