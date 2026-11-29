// 작업 착수 시 관련 정책·결정 이력·시험·작업 큐를 자동으로 보여 준다(새 검사기가 아니라 policy-registry.mjs를 읽는 안내).
// 사용: node scripts/ci/policy-context.mjs            → 지금 브랜치가 origin/master 대비 바꾼 파일 기준
//       node scripts/ci/policy-context.mjs a.py b.ts → 지정한 파일 기준
import { execFileSync } from 'node:child_process'
import { loadRegistry, affectedPolicies, policyNotice, policyTestProblems } from './policy-registry.mjs'

const args = process.argv.slice(2)
let files = args
if (!files.length) {
  try { files = execFileSync('git', ['diff', '--name-only', 'origin/master...HEAD'], { encoding: 'utf8' }).split('\n').filter(Boolean) } catch { files = [] }
  try { files.push(...execFileSync('git', ['diff', '--name-only', 'HEAD'], { encoding: 'utf8' }).split('\n').filter(Boolean)) } catch { /* 작업 사본 변경 없음 */ }
}
const reg = loadRegistry()
const notice = policyNotice(affectedPolicies(reg, [...new Set(files)]))
console.log(notice || '바뀐 파일이 닿는 확정 정책 없음(색인에 연결된 코드·시험이 아님).')
for (const e of policyTestProblems(reg, [...new Set(files)])) console.log('⚠️  ' + e)
