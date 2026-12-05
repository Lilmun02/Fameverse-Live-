import { readFileSync } from 'node:fs'
import { spawnSync, execFileSync } from 'node:child_process'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
// Run each independent law even after another fails. Never turn failures green.
const checks = Object.keys(pkg.scripts).filter(
  key => key.startsWith('check:') && !['check:laws', 'check:release-physical'].includes(key),
)
const failures = []
for (const name of checks) {
  console.log('\n=== LAW: ' + name + ' ===')
  const result = spawnSync('npm', ['run', name], { stdio: 'inherit' })
  console.log('LAW_RESULT ' + name + ' ' + (result.status === 0 ? 'PASS' : 'FAIL'))
  if (result.status !== 0) failures.push(name)
}
// This existing law was not wired into check:laws.
const shell = spawnSync('node', ['scripts/check-one-pwa-shell.mjs'], { stdio: 'inherit' })
if (shell.status !== 0) failures.push('one-pwa-shell')
console.log('LAW_RESULT one-pwa-shell ' + (shell.status === 0 ? 'PASS' : 'FAIL'))
const paths = execFileSync('git', ['ls-files', 'native/flutter_v1/lib', 'native/flutter_v1/test', 'native/flutter_v1/tool'], { encoding: 'utf8' }).trim().split('\n').filter(p => p.endsWith('.dart'))
const oversized = paths.map(path => ({
  path,
  lines: readFileSync(path, 'utf8').replace(/\n$/, '').split('\n').length,
})).filter(file => file.lines > 500)
for (const file of oversized) console.log('LINE_LIMIT_FAIL ' + file.lines + ' ' + file.path)
if (oversized.length) failures.push('native-500-line-limit')
console.log('LAW_SUMMARY ' + JSON.stringify({ checks: checks.length + 2, failures, oversized }))
if (failures.length) process.exitCode = 1
