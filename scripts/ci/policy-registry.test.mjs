import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadRegistry, registryProblems, affectedPolicies, policyTestProblems, policyNotice, REGISTRY_PATH } from './policy-registry.mjs'

const reg = loadRegistry()
// 실제 색인은 무결하다(연결 파일·CLAUDE.md 절·작업 큐 이슈가 모두 실제)
assert.deepEqual(registryProblems(reg), [], '실제 정책 색인 무결성')
assert.ok(reg.policies.length >= 15, '정책 색인에 크롤링→게시 경로 정책이 들어 있다')
for (const p of reg.policies) if (p.status !== '정상') assert.ok(Number.isInteger(p.issue), `${p.id}: 정상이 아니면 작업 큐 이슈`)

// 무결성 실패 사례
const bad = { policies: [
  { id: 'x', title: '', decisions: [], status: '이상함', doc: 'CLAUDE.md', section: '없는 절', code: ['없는/파일.ts'], tests: [], guarded: ['다른.ts'] },
  { id: 'P-A', title: 't', decisions: ['Lee 2026-11-23'], status: '부분', doc: 'CLAUDE.md', section: '지도 위치 절대 원칙', code: ['crawler/ingest_gateway.py'], tests: ['crawler/test_ingest_gateway.py'], guarded: [] },
] }
const errs = registryProblems(bad)
for (const needle of ['id 형식', 'title 없음', '결정 이력', 'status는', "'없는 절'", '연결된 파일이 없음', 'guarded 다른.ts', '작업 큐 이슈 번호', 'gap']) assert.ok(errs.some((e) => e.includes(needle)), `무결성 실패 사례: ${needle}`)

// 변경 파일 → 정책 매핑과 자동 제공 글
const aff = affectedPolicies(reg, ['crawler/ingest_gateway.py', 'README.md'])
assert.ok(aff.some((a) => a.policy.id === 'P-LOC-FIRST') && aff.some((a) => a.policy.id === 'P-HOLD-LIFECYCLE'), '게이트웨이는 위치 첫 단계·보류 수명주기 정책에 닿는다')
assert.ok(policyNotice(aff).includes('P-HOLD-LIFECYCLE') && policyNotice([]) === '')

// 정책 위반 차단: 판정 코드만 고치면 막고, 시험을 함께 바꾸면 통과, 관계없는 PR·일반 크롤링 변경은 영향 없음
assert.ok(policyTestProblems(reg, ['crawler/ingest_gateway.py']).length >= 1, 'guarded 코드만 변경하면 차단')
assert.deepEqual(policyTestProblems(reg, ['crawler/ingest_gateway.py', 'crawler/test_ingest_gateway.py']), [], '회귀 시험을 함께 바꾸면 통과')
assert.deepEqual(policyTestProblems(reg, ['README.md', 'docs/plans/x.md', '.github/workflows/crawl.yml', 'crawler/crawl_topcv.py', 'crawler/crawl_facebook.py', 'crawler/hold_precheck_probe.py', 'src/app/Home.tsx']), [], '정상 개발·일반 크롤링·정기 수집 변경은 막지 않는다')
assert.ok(policyTestProblems(reg, ['src/lib/companyPlaceSearch.ts']).some((e) => e.includes('P-LOC-PRIORITY')), '위치 판정 변경은 위치 시험 필요')
assert.deepEqual(policyTestProblems(reg, ['crawler/job_quality.py', 'crawler/test_address_pipeline_integration.py']), [], 'crawler/test_* 패턴: 크롤러 시험을 함께 바꾸면 통과')
console.log('policy-registry: 색인 무결성·매핑·차단·비차단 시험 통과')
