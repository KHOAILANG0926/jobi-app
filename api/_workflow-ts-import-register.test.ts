// 워크플로가 `node --experimental-strip-types X.mjs`로 돌리는 스크립트가 (간접으로) 확장자 없는 import를 가진 .ts를 불러오면 그걸 풀어 주는
// `--import ./scripts/ts-extensionless-register.mjs`가 있어야 한다. 없으면 ERR_MODULE_NOT_FOUND로 죽는다
// (2026-11-30 refresh-facebook-existing 'Unified job reprocess queue' — #1043이 salary-fill에 recommendStorage.ts import를 더한 뒤 ocr-check 단계가 계속 실패).
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import assert from 'node:assert/strict'
const root = resolve(import.meta.dirname, '..')
const REL = /(?:import|export)\s[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|import\s*['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g
function reachesExtensionless(file: string, seen = new Set<string>()): string | null {
  if (seen.has(file)) return null
  seen.add(file)
  let src: string
  try { src = readFileSync(file, 'utf8') } catch { return null }
  for (const m of src.matchAll(REL)) {
    const spec = m[1] || m[2] || m[3]
    if (/\.ts$/.test(file) && !/\.\w+$/.test(spec)) return `${file} (확장자 없는 import '${spec}')`   // 풀어 주는 loader 없이는 못 찾는 import
    const base = resolve(dirname(file), spec)
    const cand = [base, base + '.ts', base + '.mjs', base + '.js'].find((c) => existsSync(c) && /\.\w+$/.test(c) && !readdirSafe(c))
    const hit = cand ? reachesExtensionless(cand, seen) : null
    if (hit) return hit
  }
  return null
}
function readdirSafe(p: string) { try { readdirSync(p); return true } catch { return false } }
const bad: string[] = []
let checked = 0
const wfDir = join(root, '.github', 'workflows')
for (const name of readdirSync(wfDir).filter((f) => /\.ya?ml$/.test(f))) {
  for (const line of readFileSync(join(wfDir, name), 'utf8').split('\n')) {
    const m = line.match(/node\s+--experimental-strip-types\s+((?:--import\s+\S+\s+)*)(\S+\.mjs)/)
    if (!m) continue
    checked++
    const hit = reachesExtensionless(join(root, m[2]))
    if (hit && !/ts-extensionless-register\.mjs/.test(m[1])) bad.push(`${name}: ${m[2]} -> ${hit.split(root + '/').join('')}`)
  }
}
assert.ok(checked > 0, '검사할 워크플로 node 실행 줄이 없음')
assert.deepEqual(bad, [], `.ts 확장자 없는 import를 거치는 스크립트는 --import ./scripts/ts-extensionless-register.mjs 가 필요함:\n${bad.join('\n')}`)
console.log(`workflow-ts-import-register.test.ts: node 실행 ${checked}건 통과`)
