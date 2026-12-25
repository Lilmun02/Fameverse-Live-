import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inspectSourceBudget,sourceLineCount} from '../scripts/source-line-budget.mjs';

test('line budget counts actual lines including blanks without inventing a trailing line',()=>{
  assert.equal(sourceLineCount(''),0);
  assert.equal(sourceLineCount('one\r\n\r\ntwo\n'),3);
  assert.equal(sourceLineCount('one\ntwo'),2);
});
test('450 target, 500 hard maximum, nested directories and binary exclusions',async(t)=>{
  const root=await mkdtemp(join(tmpdir(),'fv-lines-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(root,'src/nested'),{recursive:true});
  const lines=n=>'line\n'.repeat(n);
  for(const [name,count] of [['ok.mjs',450],['nested/warn.jsx',451],['nested/max.css',500],['bad.ts',501],['asset.webp',900]]){
    await writeFile(join(root,'src',name),lines(count));
  }
  const report=await inspectSourceBudget(root,['src']);
  assert.deepEqual(report.warnings.map(x=>[x.path,x.lines]),[['src/nested/max.css',500],['src/nested/warn.jsx',451]]);
  assert.deepEqual(report.violations.map(x=>[x.path,x.lines]),[['src/bad.ts',501]]);
  assert.equal(report.files.length,4);
});
test('current PWA2 source, tests, scripts and API stay within the hard cap',async()=>{
  const root=fileURLToPath(new URL('../',import.meta.url));
  const report=await inspectSourceBudget(root,['src','test','scripts','api','backend','public']);
  assert.deepEqual(report.violations,[]);
  if(report.warnings.length) console.warn('PWA2 files above 450 target:',report.warnings);
});
