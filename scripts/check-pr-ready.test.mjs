import assert from 'node:assert/strict'
import { checkCompletion, recordProblems, recentPrsFor, titleWords, ghApiJson } from './check-pr-ready.mjs'
import { effectiveBase, evaluateFiles, parseNameStatusZ, classifyBaseRun } from './check-repository-policy.mjs'

const valid = `## 사용자 요청 및 확정된 완료 조건
- 요청: 중복 작업 방지
- 완료 조건: 최종 CI 통과

## 작업 범위와 변경 파일
- 범위(하지 않는 것 포함): UI/DB 제외
- 변경 파일: scripts/check-pr-ready.mjs

## 필수 테스트 결과 및 검증 SHA
| 테스트/CI | 결과 | 검증 SHA |
|---|---|---|
| checks | success | 1234567890123456789012345678901234567890 |
| app-screen | success | 1234567890123456789012345678901234567890 |
https://github.com/KHOAILANG0926/jobi-app/actions/runs/12345

## 미충족 조건 또는 실제 병합 차단 사유
없음

## 후속 개선 과제 (현재 작업 완료 조건과 분리)
- 없음

## 최종 상태
- [ ] BLOCKED
- [x] READY FOR APPROVAL
- [ ] MERGED`

assert.deepEqual(checkCompletion(valid, '1234567890123456789012345678901234567890'), [])
assert.ok(checkCompletion(valid, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa').length > 0, 'old HEAD evidence rejected')
{
  const sha = '1234567890123456789012345678901234567890'
  const later = (text) => valid.replace('- 없음\n\n## 최종 상태', text + '\n\n## 최종 상태')
  assert.ok(checkCompletion(valid.replace(/## 후속 개선 과제[^\n]*\n- 없음\n\n/, ''), sha).some(e => e.includes('후속')), 'missing follow-up section rejected')
  assert.ok(checkCompletion(later('- VPS 브라우저 옛 버전 지우기'), sha).some(e => e.includes('할 일 번호')), 'follow-up without issue rejected')
  assert.deepEqual(checkCompletion(later('- VPS 브라우저 옛 버전 지우기 (#640)'), sha), [], 'follow-up with issue accepted')
  assert.deepEqual(checkCompletion(later('없음 — 이번 범위 안에서 끝남'), sha), [], 'none with reason accepted')
}
assert.ok(checkCompletion(valid.replace('| app-screen | success |', '| app-screen | failure |'), '1234567890123456789012345678901234567890').length > 0, 'failed screen check rejected')
assert.ok(checkCompletion('').length > 0)
// 2026-11-01: 링크·성공 미리 적기는 요구하지 않는다(실제 결과는 봇 병합이 check-runs로 확인)
assert.deepEqual(checkCompletion(valid.replace('https://github.com/KHOAILANG0926/jobi-app/actions/runs/12345', 'pending'), '1234567890123456789012345678901234567890'), [], 'no link needed')
assert.ok(checkCompletion(valid.replace('- [x] READY FOR APPROVAL', '- [ ] READY FOR APPROVAL')).length > 0)
// F12(Lee 2026-11-21): READY 줄 뒤 설명은 형식 차이라 막지 않음. BLOCKED를 함께 고르면 여전히 막음
assert.ok(!checkCompletion(valid.replace('- [x] READY FOR APPROVAL', '- [x] READY FOR APPROVAL (Draft 유지 — Lee 승인 대기)'), '1234567890123456789012345678901234567890').includes('READY FOR APPROVAL만 선택해야 함'), 'READY 뒤 설명 허용')
assert.ok(checkCompletion(valid.replace('- [x] READY FOR APPROVAL', '- [x] READY FOR APPROVAL\n- [x] BLOCKED'), '1234567890123456789012345678901234567890').includes('READY FOR APPROVAL만 선택해야 함'), 'BLOCKED 함께 선택은 차단')
for (const extra of ['- [x] BLOCKED: 사유 있음', '- [x] MERGED (병합됨)']) assert.ok(checkCompletion(valid.replace('- [x] READY FOR APPROVAL', '- [x] READY FOR APPROVAL\n' + extra), '1234567890123456789012345678901234567890').includes('READY FOR APPROVAL만 선택해야 함'), `뒤 설명이 붙은 BLOCKED·MERGED도 함께 선택하면 차단: ${extra}`)
assert.deepEqual(checkCompletion(valid.replaceAll('| success | 1234567890123456789012345678901234567890 |', '| pending | (검사 후 자동 확인) |'), '1234567890123456789012345678901234567890'), [], 'pending before checks allowed')
console.log('PR completion guard: 7/7 passed')

assert.ok(evaluateFiles(['scripts/status/generate-status.mjs']).length > 0, 'STATUS edits denied')
// 결정 0002: 추가형 migration은 통과, 데이터 삭제·되돌리기 어려운 변경은 막음
assert.equal(evaluateFiles(['supabase/migrations/20261024.sql'], '', { 'supabase/migrations/20261024.sql': '+create table x(id int);\n' }).length, 0, 'additive DB migration allowed (decision 0002)')
assert.ok(evaluateFiles(['supabase/migrations/20261024.sql'], '', { 'supabase/migrations/20261024.sql': '+delete from public.local_jobs;\n' }).length > 0, 'destructive DB migration denied')
// #728 S2: 정답 파일 보호 — 기존 줄을 바꾸려면 PR 본문에 출처(결정 번호·Lee 결정 날짜·원문 인용)가 있어야 한다
const ans = 'src/lib/realJobs.fixtures.ts', prodF = 'src/lib/jobQuyenLoi.ts', edit = { [ans]: '-  salary: "7 triệu",\n+  salary: "8 triệu",\n' }
assert.ok(evaluateFiles([ans, prodF], '', edit).some((e) => e.includes('기대값 변경 근거')), 'answer edit + production code without a source denied')
assert.ok(evaluateFiles([ans, prodF], '기대값 변경 근거: 그냥 바꿈', edit).some((e) => e.includes('기대값 변경 근거')), 'answer edit with a vague reason denied')
// 2026-11-12 Lee 승인 ①: 근거는 실제 기록으로 이어져야 한다(조회 함수를 넣어 시험, 정상 근거는 통과·가짜 근거는 차단)
const recs = { self: 99, leeDate: (d) => (d === '2026-11-11' ? 'CLAUDE.md' : null), issue: (n) => (n === 729 ? '#729 시험만: realJobs fixtures salary 기대값 triệu 급여 읽기 회귀' : n === 5 ? '무관한 이슈 지도 핀 위치 마커' : null), decision: (n) => (n === '0004' ? '결정 0004 급여 salary 기대값 triệu 판정은 원문 글자' : null) }
const withRec = (body, patches = edit, paths = [ans, prodF]) => evaluateFiles(paths, body, patches, { resolve: recs })
// 2026-12-06 대표 지시(통제 구조 A): 날짜만으로는 근거가 아니다(같은 날 다른 주제 기록으로 통과하던 #1442 실증)
assert.ok(withRec('기대값 변경 근거: Lee 2026-11-11 지도 위치 절대 원칙').some((e) => e.includes('날짜만으로는 근거가 아님')), 'Lee 날짜만 적은 근거는 차단')
assert.ok(withRec('기대값 변경 근거: Lee 2026-01-01 지도 위치').some((e) => e.includes('날짜만으로는 근거가 아님')), '기록 없는 Lee 날짜 차단(GPT 재현)')
assert.ok(withRec('기대값 변경 근거: #999999').some((e) => e.includes('#999999을 읽지 못함')), '없는 번호 차단(GPT 재현)')
assert.ok(withRec('기대값 변경 근거: #99').some((e) => e.includes('이 PR 자신')), '자기 자신을 근거로 삼을 수 없음')
assert.ok(withRec('기대값 변경 근거: #5').some((e) => e.includes('이어지지 않음')), '있는 번호라도 바뀐 줄과 무관하면 차단')
assert.equal(withRec('기대값 변경 근거: #729').length, 0, '이어지는 실제 이슈는 통과')
assert.ok(withRec('기대값 변경 근거: "abcdefgh"').some((e) => e.includes('원문 인용')), '변경 안에 없는 인용 차단(GPT 재현)')
assert.equal(withRec('기대값 변경 근거: 원문 줄 「salary: "8 triệu",」').length, 0, '변경 안에 실제 있는 인용은 통과')
assert.equal(withRec('기대값 변경 근거: 결정 0004').length, 0, '실제 결정 문서와 이어지면 통과')
assert.ok(withRec('기대값 변경 근거: 결정 9999').some((e) => e.includes('결정 9999 문서를 못 찾음')), '없는 결정 차단')
assert.ok(evaluateFiles([ans, prodF], '기대값 변경 근거: Lee 2026-11-11', edit).some((e) => e.includes('근거')), '조회 수단이 없으면 통과시키지 않음(닫힌 실패)')
// 2026-11-12 Lee 승인 ②: 새 의미 시험은 목록에 안 적어도 보호, 인프라 시험만 제외
for (const f of ['src/lib/newSemantic.test.ts', 'src/lib/r2Oracle.fixtures.ts', 'src/lib/r2Industry.test.ts', 'src/lib/industrialPark.test.ts']) assert.ok(evaluateFiles([f, 'src/lib/x.ts'], '', { [f]: '-a\n+b\n' }).some((e) => e.includes('기대값 변경 근거')), f + ' 기본 보호')
assert.equal(evaluateFiles(['src/lib/homeDiscovery.test.ts', 'src/lib/x.ts'], '', { 'src/lib/homeDiscovery.test.ts': '-a\n+b\n' }).length, 0, '인프라 시험은 제외')
assert.equal(withRec('기대값 변경 근거: 원문 인용 "7 – 8,5 triệu/tháng" (#729)', edit, [ans]).length, 0, 'answer edit with a quoted source / issue number allowed')
assert.equal(evaluateFiles([ans, prodF], '', { [ans]: '+  salary: "9 triệu",\n' }).filter((e) => e.includes(ans)).length, 0, 'adding answer lines with production code allowed')
// GPT 검토(#728): 의미 정답 시험(jobQuyenLoi 등)도 생산 코드와 같은 PR에서 기존 줄을 바꾸면 막는다. 인프라 시험은 자유.
assert.ok(evaluateFiles(['src/lib/jobQuyenLoi.test.ts', 'src/lib/jobQuyenLoi.ts'], '', { 'src/lib/jobQuyenLoi.test.ts': '-x\n+y\n' }).some((e) => e.includes('기대값 변경 근거')), 'semantic test (jobQuyenLoi) expectation edit without a source denied')
assert.ok(evaluateFiles(['supabase/tests/occupation_publication.pglite.test.mjs', 'supabase/migrations/20261112000000_x.sql'], '', { 'supabase/tests/occupation_publication.pglite.test.mjs': '-assert.equal(a, 1)\n+assert.equal(a, 2)\n' }).some((e) => e.includes('기대값 변경 근거')), 'DB rule test (pglite) expectation edit denied without a source')
assert.ok(evaluateFiles(['crawler/test_x.py', 'crawler/x.py'], '', { 'crawler/test_x.py': '-    assert f(1) == 1\n+    assert f(1) == 2\n' }).some((e) => e.includes('기대값 변경 근거')), 'crawler test expectation edit denied without a source')
assert.equal(evaluateFiles(['scripts/ocr/ocr-compare.test.mjs'], '', { 'scripts/ocr/ocr-compare.test.mjs': '+assert.equal(1, 1)\n' }).length, 0, 'a test file alone is not production code')
assert.equal(evaluateFiles(['src/lib/businessType.test.ts', 'src/lib/businessType.ts'], '- 정책 확인: P-OCCUPATION — 가게 업종 판정에 사례만 추가, 분류 규칙은 그대로', { 'src/lib/businessType.test.ts': "-import { a } from './b.ts'\n+import { a, c } from './b.ts'\n+eq(1, 1, 'new case')\n" }).length, 0, 'import line edits and added cases are not expectation changes')
assert.equal(evaluateFiles(['src/lib/homeMapFilters.test.ts', 'src/lib/homeMapFilters.ts'], '', { 'src/lib/homeMapFilters.test.ts': '-x\n+y\n' }).length, 0, 'infrastructure tests stay free')
assert.ok(evaluateFiles(['supabase/migrations/20261024.sql'], '', { 'supabase/migrations/20261024.sql': '+alter table public.local_jobs drop column title;\n' }).length > 0, 'dropping a column denied')
assert.ok(evaluateFiles(['src/lib/jobDetailSections.ts']).length > 0, 'unverified detail categorization denied')
assert.deepEqual(evaluateFiles(['src/lib/jobDetailSections.ts', 'src/lib/jobDetailSections.test.ts']), [], 'covered detail classification allowed')
assert.ok(evaluateFiles(['src/pages/JobDetail.tsx']).length > 0, 'detail UI requires regression proof')
console.log('Repository policy negative tests: 5/5 passed')
// ── 2026-12-06 대표 지시 통제 구조 A·B: 정답 시험을 바꾼 PR은 변경 전 시험을 변경 후 코드로 돌린 결과로 가른다 ──
{
  const t = 'src/lib/jobDetailSections.test.ts', code = 'src/lib/jobDetailSections.ts'
  const edit = { [t]: "-  '07': ['- KCN', '- NGOC ANH DUONG: 0877 880 756'],\n+  '07': ['- KCN', '- NGOC ANH DUONG'],\n", [code]: '+x\n' }
  const reg = { policies: [{ id: 'P-DETAIL-LAYOUT', section: '공고 상세페이지 구성·공고 작성 체크리스트 최종 확정', tests: [t], guarded: [{ path: code, tests: [t] }], code: [code], decisions: [] }] }
  const prs = {
    1429: { merged: true, leeApproved: true, ruleDocs: ['CLAUDE.md'], sections: ['공고 상세페이지 구성·공고 작성 체크리스트 최종 확정'], ruleText: '+ 상세 연락처 번호 표시 규정' },
    1430: { merged: true, leeApproved: false, ruleDocs: ['CLAUDE.md'], sections: ['공고 상세페이지 구성·공고 작성 체크리스트 최종 확정'], ruleText: '' },
    1431: { merged: true, leeApproved: true, ruleDocs: [], sections: [], ruleText: '' },
    1432: { merged: true, leeApproved: true, ruleDocs: ['CLAUDE.md'], sections: ['공고 위치 확인 프로세스'], ruleText: '+ 주소 규정' },
    1433: { merged: false },
  }
  const rs = { self: 99, pr: (n) => prs[n] ?? null, issue: (n) => (n === 729 ? '#729 NGOC ANH DUONG jobDetailSections 연락처 줄 기대값 상세 정답 회귀' : null), decision: () => null }
  const run = (body, baseRun, patches = edit) => evaluateFiles([t, code], body, patches, { resolve: rs, baseRun, registry: reg })
  // 기존 기준 유지(변경 전 시험이 변경 후 코드에서 통과) → 줄을 고쳐도 자동(리팩터링·시험 정리)
  assert.equal(run('', { [t]: 'pass' }).filter((e) => e.includes(t)).length, 0, '변경 전 시험 통과면 근거 없이 자동')
  // 기준 변경(변경 전 시험 판정 실패) → 대표가 승인한 같은 정책 절의 규정 PR만 근거
  assert.ok(run('', { [t]: 'assert' }).some((e) => e.includes('판정 기준이 바뀜')), '기준 변경 + 근거 없음 차단')
  assert.ok(run('기대값 변경 근거: #729', { [t]: 'assert' }).some((e) => e.includes('판정 기준이 바뀜')), '기준 변경에 단순 오류 이슈 번호는 근거 아님')
  assert.ok(run('기대값 변경 근거: Lee 2026-12-06 원문 「- NGOC ANH DUONG」', { [t]: 'assert' }).some((e) => e.includes('판정 기준이 바뀜')), '기준 변경에 날짜·인용은 근거 아님(#1442 실제 근거 모양)')
  assert.ok(run('기대값 변경 근거: #1430', { [t]: 'assert' }).some((e) => e.includes('대표 Approve가 없는 PR')), '대표 Approve 없는 PR은 근거 아님')
  assert.ok(run('기대값 변경 근거: #1431', { [t]: 'assert' }).some((e) => e.includes('규정 문서를 바꾸지 않은 PR')), '규정 문서를 안 바꾼 PR은 근거 아님')
  assert.ok(run('기대값 변경 근거: #1432', { [t]: 'assert' }).some((e) => e.includes('이어지지 않음')), '다른 정책 절의 승인된 규정은 근거 아님(무관한 승인)')
  assert.ok(run('기대값 변경 근거: #1433', { [t]: 'assert' }).some((e) => e.includes('병합되지 않은 PR')), '병합 안 된 PR은 근거 아님')
  assert.ok(run('기대값 변경 근거: #99', { [t]: 'assert' }).some((e) => e.includes('이 PR 자신')), '자기 PR은 근거 아님')
  assert.equal(run('기대값 변경 근거: #1429', { [t]: 'assert' }).filter((e) => e.includes(t)).length, 0, '같은 정책 절의 대표 승인 규정 PR은 통과(승인된 규정 구현)')
  // 기술적 호환성(변경 전 시험을 불러오지 못함) → 기존 근거 규칙(오류 이슈 등)
  assert.equal(run('기대값 변경 근거: #729', { [t]: 'compat' }).filter((e) => e.includes(t)).length, 0, '호환성 실패는 기존 근거(이어지는 이슈)로 통과')
  assert.ok(run('', { [t]: 'compat' }).some((e) => e.includes('기대값 변경 근거')), '호환성 실패라도 근거 없는 기대값 수정은 차단')
  // 시험에 건너뛰기 줄을 넣어 기준을 좁히면 줄 추가여도 기준 변경(r2Inspect #1444 실제 모양)
  const skip = { [t]: "+    if (phonesIn(f.evidence).some((p) => buttonPhones.has(p)) && !stripPhones(f.evidence, buttonPhones)) continue\n", [code]: '+x\n' }
  assert.ok(run('', { [t]: 'pass' }, skip).some((e) => e.includes('판정 기준이 바뀜')), '건너뛰기 줄 추가는 변경 전 시험이 통과해도 기준 변경')
  assert.equal(run('', { [t]: 'pass' }, { [t]: "+eq(read('새 사례'), 'x', 'new case')\n", [code]: '+x\n' }).filter((e) => e.includes(t)).length, 0, '사례 추가(강화)는 자동')
  // 변경 전 시험 실행 결과 분류
  assert.equal(classifyBaseRun(0, ''), 'pass')
  assert.equal(classifyBaseRun(1, 'Error: #4824 정답표와 다름'), 'assert')
  assert.equal(classifyBaseRun(1, "SyntaxError: The requested module './x.ts' does not provide an export named 'BENEFIT_ORDER'"), 'compat')
  // 규칙과 구현을 같은 PR로(규정 문서도 바꿈 → approval-gate가 대표 Approve 강제): 같은 정책 절이면 근거, 다른 절이면 아님
  const selfRun = (sections) => evaluateFiles([t, code, 'CLAUDE.md'], '', { ...edit, 'CLAUDE.md': '+규정\n' }, { resolve: { ...rs, selfRule: { ruleDocs: ['CLAUDE.md'], sections, ruleText: '+규정' } }, baseRun: { [t]: 'assert' }, registry: reg })
  assert.equal(selfRun(['공고 상세페이지 구성·공고 작성 체크리스트 최종 확정']).filter((e) => e.includes(t)).length, 0, '같은 PR의 같은 절 규정 변경은 근거(대표 Approve 대상)')
  assert.ok(selfRun(['공고 위치 확인 프로세스']).some((e) => e.includes('판정 기준이 바뀜')), '같은 PR이라도 다른 절 규정 변경은 근거 아님')
  console.log('통제 구조 A·B(정답 시험 기준 변경·승인 근거): 20/20 passed')
}


assert.ok(evaluateFiles(['.env.production']).length > 0, 'environment secrets blocked')
assert.ok(evaluateFiles(['src/lib/directionsPlan.ts']).length > 0, 'directions changes require regression')
assert.ok(evaluateFiles(['src/lib/jobCoords.ts']).length > 0, 'coordinates changes require regression')
assert.ok(evaluateFiles(['src/components/JobVietMap.tsx']).length > 0, 'map rendering requires regression')
assert.ok(evaluateFiles(['src/components/JobCard.tsx']).length > 0, 'job card changes require layout test')
assert.ok(evaluateFiles(['src/pages/KoreaJobDetail.tsx']).length > 0, 'Korea module needs scoped test')
assert.ok(evaluateFiles(['src/pages/JobDetail.tsx', 'scripts/test-job-location-detail.mjs']).length === 0, 'tested detail updates pass')
assert.ok(evaluateFiles(['src/lib/jobCoords.ts', 'src/lib/jobCoords.test.ts']).length === 0, 'tested coordinate changes pass')
// 바뀐 파일 목록은 git의 정확한 목록(--name-status -z)에서, 바뀐 줄은 파일마다 따로 받은 diff로(S4-4 — 예전 diff 글 읽기 함수는 지움)
const samplePatch = 'diff --git a/src/pages/JobDetail.tsx b/src/pages/JobDetail.tsx\n@@ -1,0 +1 @@\n+window.open(job.source_url)\n'
const parsedFiles = parseNameStatusZ('M\0src/pages/JobDetail.tsx\0')
assert.deepEqual(parsedFiles, ['src/pages/JobDetail.tsx'])
assert.ok(evaluateFiles(parsedFiles, '', { 'src/pages/JobDetail.tsx': samplePatch }).some(x => x.includes('원문 URL')), 'source URL leak blocked')
assert.ok(evaluateFiles(['src/pages/JobDetail.tsx', 'scripts/test-job-location-detail.mjs'], '', {'src/pages/JobDetail.tsx': '+// source_url is forbidden\n'}).length === 0, 'comment is not exposure')
console.log('Expanded policy negative/positive cases: 10/10 passed')

// #648: 봇(claude[bot])이 고친 커밋을 올린 뒤 — 작업자 줄은 옛 SHA 그대로, 봇이 새 HEAD에서 돌린 검증 줄이 있으면 통과
{
  const { BOT_PROOF_LABEL } = await import('./check-pr-ready.mjs')
  const head = 'a'.repeat(40)
  const withBot = valid.replace('| app-screen | success | 1234567890123456789012345678901234567890 |',
    `| app-screen | success | 1234567890123456789012345678901234567890 |\n| ${BOT_PROOF_LABEL} | [직접 확인] 통과 | ${head} |`)
  assert.deepEqual(checkCompletion(withBot, head, () => true), [], 'bot-only commits after old SHA + bot proof at HEAD → ok')
  assert.ok(checkCompletion(withBot, head, () => false).some(e => e.includes('옛 근거')), 'a human commit after old SHA → still stale')
  assert.ok(checkCompletion(valid, head, () => true).some(e => e.includes('옛 근거')), 'no bot proof row at HEAD → still stale')
  assert.ok(checkCompletion(withBot.replace(`[직접 확인] 통과 | ${head}`, `실패 | ${head}`), head, () => true).length > 0, 'failed bot proof → not ok')
}
// #648: 봇 검증 줄 넣기 → 같은 줄 두 번째는 바꾸기, 다른 줄은 그대로
{
  const { withBotProof } = await import('./ops/pr-bot-proof.mjs')
  const head = 'b'.repeat(40)
  const once = withBotProof(valid, head, '[직접 확인] 통과')
  assert.deepEqual(checkCompletion(once, head, () => true), [], 'inserted bot proof passes')
  const twice = withBotProof(once, 'c'.repeat(40), '[직접 확인] 통과')
  assert.equal(twice.split('\n').filter(l => l.includes('봇 수정 뒤')).length, 1, 'one bot proof row')
  assert.ok(twice.includes('| checks | success | 1234567890123456789012345678901234567890 |'), 'worker rows untouched')
  console.log('PR bot proof (#648): passed')
}

// 확인한 기록(#666): #661 사례 — companyReader.ts를 바꾸면서 최근 병합 PR #616과 같은 파일을 고치던 열린 PR #663을 안 봄
{
  const now = Date.parse('2026-11-10T16:00:00Z')
  const api = (path) => {
    if (path.startsWith('commits?') && path.includes(encodeURIComponent('src/lib/companyReader.ts'))) return [
      { commit: { message: '회사·주소 읽기: 공통 고침 (#616)\n\n본문' } },
      { commit: { message: '회사 이름 규정 (#540)' } },
      { commit: { message: '직접 올린 커밋(번호 없음)' } }]
    if (path.startsWith('commits?')) return []
    if (path.startsWith('pulls?')) return [
      { number: 663, title: '회사·주소 읽기: #633 HAIDILAO 대괄호·CÔNG TY MÌNH·JMT 공단 주소', updated_at: '2026-11-10T15:00:00Z' },
      { number: 661, updated_at: '2026-11-10T15:00:00Z' }, // 자기 자신
      { number: 300, updated_at: '2026-10-30T00:00:00Z' }] // 오래된 열린 PR은 제외
    if (path === 'pulls/663/files?per_page=100&page=1') return [{ filename: 'src/lib/companyReader.ts' }]
    throw new Error('예상 밖 호출 ' + path)
  }
  const required = recentPrsFor({ files: ['src/lib/companyReader.ts', 'WORK_LOG.md'], self: 661, now, api })
  assert.deepEqual(required.map((r) => r.num), [616, 540, 663])
  assert.match(required[2].why, /열린 PR/)
  // 칸 없음 / 하나 빠짐 / 번호만 → 실패
  assert.match(recordProblems('## 작업 범위와 변경 파일\n- 변경 파일: x', required).join(), /칸 없음/)
  const partial = '## 확인한 기록\n- #616: 회사 이름·주소 공통 고침, 같은 단계 순서를 그대로 씀\n- #540: 11-07 회사 이름 규정(한 곳에서 읽기)\n\n## 다음'
  assert.match(recordProblems(partial, required).join(), /#663 없음/)
  const bare = partial.replace('\n\n## 다음', '\n- #663\n\n## 다음')
  assert.match(recordProblems(bare, required).join(), /#663 설명 없음/)
  const full = partial.replace('\n\n## 다음', '\n- #663: 밤 근무가 같은 함수에 HAIDILAO·JMT 사례 추가 중 — 충돌 없게 그 뒤에 합침\n\n## 다음')
  assert.deepEqual(recordProblems(full, required), [])
  // #6630처럼 앞 번호가 같은 다른 번호는 #663으로 치지 않음
  assert.match(recordProblems(full.replace('#663:', '#6630:'), required).join(), /#663 없음/)
  // 볼 기록이 없으면(작업 기록만 바꾼 PR 등) 칸이 없어도 통과
  assert.deepEqual(recordProblems('본문', []), [])
  assert.deepEqual(recentPrsFor({ files: ['WORK_LOG.md'], self: 1, now, api: (p) => (p.startsWith('pulls?') ? [] : assert.fail(p)) }), [])
}
// Codex 지적: 한 줄에 필수 번호 둘을 몰아 쓰면 실패, 101번째 파일에서만 겹쳐도 찾음
{
  const r = [{ num: 616, why: 'x', words: ['회사'] }, { num: 663, why: 'y', words: ['회사'] }]
  const merged = '## 확인한 기록\n- #616 #663: 회사 이름 그대로 유지하며 기존 결정을 따름\n'
  assert.ok(recordProblems(merged, r).length >= 1)
  const big = (path) => {
    if (path.startsWith('commits?')) return []
    if (path.startsWith('pulls?')) return [{ number: 9, title: '큰 PR', updated_at: '2026-11-10T15:00:00Z' }]
    const page = Number(/page=(\d+)/.exec(path)[1])
    return page === 1 ? Array.from({ length: 100 }, (_, i) => ({ filename: `a${i}.ts` })) : [{ filename: 'src/lib/companyReader.ts' }]
  }
  assert.deepEqual(recentPrsFor({ files: ['src/lib/companyReader.ts'], self: 1, now: Date.parse('2026-11-10T16:00:00Z'), api: big }).map((x) => x.num), [9])
}
// Codex 지적: 열린 PR 목록 둘째 페이지의 PR에서만 파일이 겹쳐도 찾음
{
  const recent = (i) => ({ number: 1000 + i, title: `다른 일 ${i}`, updated_at: '2026-11-10T15:00:00Z' })
  const paged = (path) => {
    if (path.startsWith('commits?')) return []
    if (path.startsWith('pulls?')) {
      const page = Number(/page=(\d+)/.exec(path)[1])
      return page === 1 ? Array.from({ length: 100 }, (_, i) => recent(i)) : [{ number: 7, title: '같은 파일 고침', updated_at: '2026-11-10T14:00:00Z' }]
    }
    const n = Number(/pulls\/(\d+)\/files/.exec(path)[1])
    return n === 7 ? [{ filename: 'src/lib/companyReader.ts' }] : [{ filename: 'x.ts' }]
  }
  assert.deepEqual(recentPrsFor({ files: ['src/lib/companyReader.ts'], self: 1, now: Date.parse('2026-11-10T16:00:00Z'), api: paged }).map((x) => x.num), [7])
}
// 그 PR을 열어 봤는지(#666 2단계): 제목 낱말이 줄에 하나도 없으면 실패
{
  assert.deepEqual(titleWords('fix(ci): 회사 이름 규정 HAIDILAO (#616)'), ['회사', '이름', '규정', 'haidilao'])
  const r = [{ num: 616, why: 'x', words: titleWords('위치 확인: 회사 이름·이름 비교·주소 읽기 공통 고침 (#616)') }]
  assert.match(recordProblems('## 확인한 기록\n- #616: 잘 봤고 이번 변경과 관계없음 확인했습니다\n', r).join(), /그 PR 내용이 없음/)
  assert.deepEqual(recordProblems('## 확인한 기록\n- #616: 이름 비교를 공통으로 고친 PR — 이번엔 그 비교는 안 건드림\n', r), [])
  // 성조 없이 적어도 같은 낱말로 침
  const v = [{ num: 1, why: 'x', words: titleWords('Công ty JMT Quế Võ (#1)') }]
  assert.deepEqual(recordProblems('## 확인한 기록\n- #1: cong ty JMT 공단 주소 읽기 사례\n', v), [])
}
// 11-07 결정(#666 3단계): 회사·주소·급여 읽기 함수를 고치면 그 시험에 eq 사례가 더해져야 함
{
  const src = { 'src/lib/companyReader.ts': '+  const x = 1\n' }
  assert.match(evaluateFiles(['src/lib/companyReader.ts'], '', src).join(), /companyReader\.test\.ts에 eq/)
  assert.match(evaluateFiles(['src/lib/companyReader.ts', 'src/lib/companyReader.test.ts'], '', { ...src, 'src/lib/companyReader.test.ts': '-eq(n("a"), "", "x")\n' }).join(), /eq/)
  assert.deepEqual(evaluateFiles(['src/lib/companyReader.ts', 'src/lib/companyReader.test.ts'], '- 정책 확인: P-COMPANY — 사례만 추가, 읽는 순서 규정은 그대로', { ...src, 'src/lib/companyReader.test.ts': '+eq(n("Quán X"), "", "새 사례")\n' }).filter((e) => /Reader/.test(e)), [])
  assert.match(evaluateFiles(['src/lib/companyReader.ts', 'src/lib/companyReader.test.ts'], '', { ...src, 'src/lib/companyReader.test.ts': '+// eq(n("a"), "", "다음에 추가")\n' }).join(), /eq/)
  assert.deepEqual(evaluateFiles(['src/lib/salaryReader.test.ts'], '', { 'src/lib/salaryReader.test.ts': '+eq(1, 1, "y")\n' }).filter((e) => /Reader/.test(e)), [])
}
console.log('check-pr-ready: 확인한 기록(#666) 통과')

// ───────── R3 (Lee 2026-11-13): 변경 범위·지운 것/합친 것·공고 번호 예외·반복 수정 표시 — 고의 위반 시험 ─────────
import { declaredFiles, fieldOf, scopeProblems, mergeLineProblems, exceptionProblems, repeatedFiles, nameExceptionNotes, copyProblems, engineBypassNotes, addedLineNumbers } from './check-pr-ready.mjs'
const prBody = (files, merged = '없음 — 이유가 있는 설명입니다', extra = '') => `## 작업 범위와 변경 파일\n- 범위(하지 않는 것 포함): 시험\n- 변경 파일: ${files}\n- 지운 것/합친 것: ${merged}\n${extra}\n## 확인한 기록\n`
const ch = (filename, o = {}) => ({ filename, status: 'modified', additions: 3, deletions: 0, ...o })
// 변경 파일 읽기: 쉼표·공백·백틱·폴더/·* 무늬
assert.deepEqual(declaredFiles(prBody('`src/a.ts`, scripts/b.mjs (새 파일) docs/')).filter((t) => ['src/a.ts', 'scripts/b.mjs', 'docs/'].includes(t)), ['src/a.ts', 'scripts/b.mjs', 'docs/'])
assert.ok(['src/a.ts', 'scripts/b.mjs'].every((f) => declaredFiles(prBody('src/a.ts(신규), scripts/b.mjs(추가만 — 시험)')).includes(f)), '파일 뒤 괄호 설명은 버림')
assert.deepEqual(declaredFiles(prBody('')), [], '비어 있음')
// ② 범위 대조: 본문에 없는 파일은 차단, 폴더·무늬는 포함, 이름 바꾸기는 옛 이름도 인정, 작업 기록 파일은 제외, 적고 안 바꾼 파일도 차단
assert.deepEqual(scopeProblems(prBody('src/a.ts, scripts/b.mjs'), [ch('src/a.ts'), ch('scripts/b.mjs')]), [], '일치하면 통과')
assert.ok(scopeProblems(prBody('src/a.ts'), [ch('src/a.ts'), ch('supabase/migrations/x.sql')]).some((e) => e.includes('본문에 없는 파일') && e.includes('supabase/migrations/x.sql')), '범위 밖 파일 차단')
assert.deepEqual(scopeProblems(prBody('src/lib/'), [ch('src/lib/a.ts'), ch('src/lib/deep/b.ts')]), [], '폴더 접두')
assert.deepEqual(scopeProblems(prBody('src/lib/*.test.ts'), [ch('src/lib/x.test.ts')]), [], '* 무늬')
assert.ok(scopeProblems(prBody('src/a.ts'), [ch('src/a.ts'), ch('src/z.ts')]).length === 1)
assert.deepEqual(scopeProblems(prBody('src/new.ts'), [ch('src/new.ts', { status: 'renamed', previous_filename: 'src/old.ts' })]), [])
assert.deepEqual(scopeProblems(prBody('src/a.ts'), [ch('src/a.ts'), ch('WORK_LOG.md'), ch('tsconfig.tsbuildinfo')]), [], '작업 기록·자동 생성 파일은 제외')
assert.ok(scopeProblems(prBody('src/a.ts, src/ghost.ts'), [ch('src/a.ts')], (p) => p === 'src/ghost.ts').some((e) => e.includes('실제로 바뀌지 않은') && e.includes('src/ghost.ts')), '적고 안 바꾼 파일')
assert.ok(scopeProblems(prBody(''), [ch('src/a.ts')]).some((e) => e.includes('읽지 못함')), '목록 없음')
// ③ 지운 것/합친 것: 칸 없음·이유 없는 없음·추가만 있는데 지웠다고 적음·새 검사기에 비교 근거 없음
assert.ok(mergeLineProblems('## 작업 범위와 변경 파일\n- 변경 파일: a\n', [ch('src/a.ts')]).some((e) => e.includes('칸 없음')))
assert.ok(mergeLineProblems(prBody('src/a.ts', '없음'), [ch('src/a.ts')]).some((e) => e.includes('이유가 없음')), '이유 없는 없음')
assert.deepEqual(mergeLineProblems(prBody('src/a.ts', '없음 — 새 기능이라 같은 일을 하는 기존 코드가 없음'), [ch('src/a.ts')]), [])
assert.ok(mergeLineProblems(prBody('src/a.ts', '합친 것 — 두 함수를 한 곳으로'), [ch('src/a.ts', { deletions: 0 })]).some((e) => e.includes('삭제된 줄·파일이 없음')), '추가만 있는데 합쳤다고 적음')
assert.deepEqual(mergeLineProblems(prBody('src/a.ts', '합친 것 — 두 함수를 한 곳으로'), [ch('src/a.ts', { deletions: 12 })]), [], '실제 삭제가 있으면 통과')
assert.deepEqual(mergeLineProblems(prBody('src/a.ts', '지운 것 — 옛 파일'), [ch('src/old.ts', { status: 'removed', additions: 0, deletions: 0 })]), [], '파일 삭제도 삭제로 인정')
const wf = ch('.github/workflows/new-check.yml', { status: 'added' })
assert.ok(mergeLineProblems(prBody('x', '없음 — 기존에 비슷한 검사가 전혀 없음'), [wf]).some((e) => e.includes('새 검사기')), '새 워크플로에 비교 근거 없는 없음')
assert.deepEqual(mergeLineProblems(prBody('x', '없음 — scripts/check-pr-ready.mjs와 비교했고 겹치지 않음'), [wf]), [], '비교한 기존 파일을 적으면 통과')
assert.deepEqual(mergeLineProblems(prBody('x', '없음 — #666 장치와 겹치지 않음을 확인'), [wf]), [], 'PR 번호도 비교 근거')
assert.ok(mergeLineProblems(prBody('x', '없음 — 이유가 충분히 있음'), [ch('scripts/ops/new-audit.mjs', { status: 'added' })]).some((e) => e.includes('새 검사기')), '새 검사 스크립트')
assert.deepEqual(mergeLineProblems(prBody('x', '없음 — 이유가 충분히 있음'), [ch('scripts/ops/new-audit.test.mjs', { status: 'added' })]), [], '시험 파일은 새 검사기가 아님')
assert.equal(fieldOf(prBody('a', '합친 것 — 줄 하나\n  - 이어지는 줄', '- 예외 근거: #1'), '지운 것\\/합친 것'), '합친 것 — 줄 하나\n  - 이어지는 줄', '이어지는 줄까지 읽음')
// F12(Lee 2026-11-21): 목록에 없는 다른 칸 이름 줄('- 재사용한 기존 기능:')에서 '변경 파일' 읽기를 멈춤 — 그 줄 낱말을 파일로 읽어 '안 바꾼 파일'로 막던 문제
{ const b = `## 작업 범위와 변경 파일\n- 변경 파일: src/a.ts\n- 재사용한 기존 기능: scripts/ci/protected-paths.mjs 목록\n- 지운 것/합친 것: 없음 — 이유가 있는 설명입니다\n`
  assert.equal(fieldOf(b, '변경 파일'), 'src/a.ts', '다음 칸 이름 줄에서 멈춤')
  assert.deepEqual(scopeProblems(b, [ch('src/a.ts')], (p) => p === 'scripts/ci/protected-paths.mjs'), [], '다른 칸의 파일 이름을 안 바꾼 파일로 막지 않음')
  const nested = `## 작업 범위와 변경 파일\n- 변경 파일:\n  - 코드: src/a.ts\n  - 시험: src/a.test.ts\n- 지운 것/합친 것: 없음 — 이유가 있는 설명입니다\n`
  assert.ok(['src/a.ts', 'src/a.test.ts'].every((f) => declaredFiles(nested).includes(f)), '들여쓴 하위 글머리(코드:·시험:)는 같은 칸으로 계속 읽음')
  assert.ok(declaredFiles(`## 작업 범위와 변경 파일\n- 변경 파일: src/a.ts\n- scripts/b.mjs: 설명\n`).includes('scripts/b.mjs'), '경로 글머리(/·. 포함)는 칸 이름이 아님') }
// 공고 번호 예외: 코드에 id 비교·sb-번호 상수를 더하면 차단(시험·자료·주석 제외), 실제 있는 근거(#이슈·결정)가 있으면 통과
const patch = (line) => ({ ...ch('src/lib/x.ts'), patch: `@@ -1,1 +1,2 @@\n context\n+${line}\n` })
assert.ok(exceptionProblems(prBody('x'), [patch("if (job.id === 5438) return 'area'")]).length === 1, 'id 비교 예외 차단')
assert.ok(exceptionProblems(prBody('x'), [patch("const SPECIAL = ['sb-5438']")]).length === 1, 'sb-번호 상수 차단')
assert.ok(exceptionProblems(prBody('x'), [patch("switch (x) { case 5438: break }")]).length === 1, 'case 번호 차단')
assert.deepEqual(exceptionProblems(prBody('x'), [patch("// job.id === 5438 은 예전 예외라 지움")]), [], '주석은 제외')
assert.deepEqual(exceptionProblems(prBody('x'), [{ ...patch("if (job.id === 5438) return 1"), filename: 'src/lib/x.test.ts' }]), [], '시험 파일은 제외')
assert.deepEqual(exceptionProblems(prBody('x'), [patch('const year = 2026')]), [], '일반 코드는 통과')
// 덧대기 관리(결정 0008): 근거는 단일 관리 영역(정책 색인 exceptions)의 등록번호. 등록 항목은 원인·적용 범위·삭제 조건·근거가 있어야 하고 적용 범위가 바뀐 파일을 덮어야 통과
const EX = { id: 'EX-001', cause: '운영 공고 하나의 위치 오류를 임시로 막음', scope: ['src/lib/x.ts'], removal: '공통 위치 판정 수정 병합 뒤 지움', basis: '#728', match: 'job.id === 5438' }
const reg = (e = EX) => ({ policies: [], exceptions: [e] })
const exLine = patch("if (job.id === 5438) return 1")
assert.ok(exceptionProblems(prBody('x', '없음 — 이유가 충분히 있음', '- 예외 근거: #728 Lee 결정'), [exLine], reg()).length === 1, '이슈 번호만으로는 통과 못 함(등록번호 필요)')
assert.ok(exceptionProblems(prBody('x', '없음 — 이유가 충분히 있음', '- 예외 근거: EX-002'), [exLine], reg()).length === 1, '등록 안 된 번호는 차단')
assert.ok(exceptionProblems(prBody('x', '없음 — 이유가 충분히 있음', '- 예외 근거: EX-001'), [exLine], reg({ ...EX, scope: ['src/lib/y.ts'] })).length === 1, '적용 범위 밖 파일은 차단')
assert.ok(exceptionProblems(prBody('x', '없음 — 이유가 충분히 있음', '- 예외 근거: EX-001'), [exLine], reg({ ...EX, removal: '' })).length === 1, '삭제 조건 없는 등록은 차단')
assert.ok(exceptionProblems(prBody('x', '없음 — 이유가 충분히 있음', '- 예외 근거: EX-001'), [exLine], null).length === 1, '등록부를 못 읽으면 닫힌 실패')
assert.deepEqual(exceptionProblems(prBody('x', '없음 — 이유가 충분히 있음', '- 예외 근거: EX-001'), [exLine], reg()), [], '등록번호·원인·범위·삭제 조건·근거가 맞으면 통과')
assert.deepEqual(exceptionProblems(prBody('x'), [{ ...patch('x'), patch: '@@ -1,2 +1,1 @@\n-if (job.id === 5438) return 1\n' }], reg()), [], '예외를 지우는 변경은 대상 아님')
// 개별 예외 단위(Codex P1 보완, Lee 2026-12-04): 등록 1건으로 같은 파일의 예외 줄 2개를 통과시키지 않는다
{
  const two = { ...patch('x'), patch: '@@ -1,1 +1,3 @@\n context\n+if (job.id === 5438) return 1\n+if (job.id === 5063) return 2\n' }
  const body1 = prBody('x', '없음 — 이유가 충분히 있음', '- 예외 근거: EX-001')
  const r1 = exceptionProblems(body1, [two], reg())
  assert.ok(r1.length === 1 && r1[0].includes('5063') && r1[0].includes('1/2'), '등록 안 된 두 번째 예외 줄은 차단: ' + r1)
  const EX2 = { ...EX, id: 'EX-002', match: 'job.id === 5063' }
  assert.deepEqual(exceptionProblems(prBody('x', '없음 — 이유가 충분히 있음', '- 예외 근거: EX-001, EX-002'), [two], { policies: [], exceptions: [EX, EX2] }), [], '예외 줄마다 등록하면 통과')
  assert.ok(exceptionProblems(prBody('x', '없음 — 이유가 충분히 있음', '- 예외 근거: EX-001'), [two], { policies: [], exceptions: [EX, EX2] }).length === 1, '등록돼 있어도 본문에 번호를 안 적은 예외 줄은 차단')
  assert.ok(exceptionProblems(body1, [exLine], reg({ ...EX, match: undefined })).length === 1, '예외 줄 표시(match) 없는 등록은 차단')
  assert.ok(exceptionProblems(body1, [two], reg({ ...EX, match: 'job.id ===' })).length === 1, '흔한 match 등록 1건이 예외 줄 2개를 덮으면 차단(등록 1건 = 예외 줄 1개)')
}
assert.deepEqual(scopeProblems(prBody('.gitignore, .env.example'), [ch('.gitignore'), ch('.env.example')]), [], '루트 점 파일도 변경 파일로 읽는다')
assert.deepEqual(exceptionProblems(prBody('x'), [{ ...patch('job = {"id": "sb-4312"}'), filename: 'crawler/test_job_quality.py' }]), [], '파이썬 시험 파일은 제외')
// 덧대기 보완(Lee 2026-12-03, #1380 34건 검증): 파이썬 get("id")·SQL migration의 공고 번호 예외도 차단
const at = (filename, line) => ({ ...ch(filename), patch: `@@ -1,1 +1,2 @@\n context\n+${line}\n` })
assert.ok(exceptionProblems(prBody('x'), [at('crawler/job_quality.py', 'if rec.get("id") == 4824:')]).length === 1, '파이썬 get("id") 비교 차단(#1380 6-05)')
assert.ok(exceptionProblems(prBody('x'), [at('crawler/job_quality.py', 'if job_id in (4824, 5063):')]).length === 1, '파이썬 번호 목록 in 차단')
assert.ok(exceptionProblems(prBody('x'), [at('src/lib/x.ts', 'if ([4824, 5063].includes(job.id)) return null')]).length === 1, '번호 목록 includes 차단')
assert.ok(exceptionProblems(prBody('x'), [at('supabase/migrations/20261203999999_x.sql', 'update public.local_jobs set admin_hidden = true where id = 4824;')]).length === 1, 'migration SQL 공고 번호 차단(#1380 6-06)')
assert.deepEqual(exceptionProblems(prBody('x'), [at('supabase/migrations/20261203999999_x.sql', 'select id from public.local_jobs order by id limit 100;')]), [], 'SQL 일반 숫자는 통과')
assert.deepEqual(exceptionProblems(prBody('x'), [at('scripts/ops/jobs/fix.sql', "select public.ingest_job(4824, '{}'::jsonb);")]), [], '운영 지정 SQL(정식 입구 1줄)은 대상 아님')
assert.deepEqual(exceptionProblems(prBody('x'), [at('src/lib/x.ts', 'if ([200, 404].includes(res.status)) return')]), [], 'HTTP 상태 목록은 통과')
// 회사·직종·지역 값 비교: 자동 판정 불가 → 검토 필요(차단 아님), 등록부 EX가 덮으면 표시 안 함, typeof·빈 값은 대상 아님
assert.equal(nameExceptionNotes(prBody('x'), [at('src/lib/cardPhoto.ts', "if (company === 'CÔNG TY TNHH KDA') return 'brand'")]).length, 1, '회사 이름 비교는 검토 필요(#1380 4a)')
assert.equal(nameExceptionNotes(prBody('x'), [at('src/lib/x.ts', "if (occupationCode === '5') return true")]).length, 1, '직종 코드 비교는 검토 필요(#1380 4b)')
assert.equal(nameExceptionNotes(prBody('x'), [at('crawler/x.py', 'if rec.get("province") == "Bắc Ninh":')]).length, 1, '지역 비교는 검토 필요(#1380 4d)')
assert.deepEqual(nameExceptionNotes(prBody('x'), [at('src/lib/x.ts', "const company = typeof body?.company === 'string' ? body.company : ''")]), [], 'typeof 검사는 대상 아님')
assert.deepEqual(nameExceptionNotes(prBody('x'), [at('src/lib/x.ts', "if (job.company !== '') return")]), [], '빈 값 비교는 대상 아님')
assert.deepEqual(nameExceptionNotes(prBody('x'), [at('policy/province-names.json', '"Bắc Ninh": "bac ninh",')]), [], '정책 자료 파일은 대상 아님')
assert.equal(nameExceptionNotes(prBody('x'), [at('src/lib/administrativeArea.ts', "export const probeRegion = (name: string) => (name === 'Bắc Ninh' ? 'Hà Nội' : name)")]).length, 1, '일반 변수라도 성 이름 값 비교는 검토 필요(#1380 4d, 정책 자료 성 별칭)')
assert.equal(nameExceptionNotes(prBody('x'), [at('src/lib/x.ts', "if (v === 'CÔNG TY TNHH KDA') return v")]).length, 1, '회사 표지가 든 값 비교는 검토 필요')
assert.deepEqual(nameExceptionNotes(prBody('x'), [at('src/lib/x.ts', "if (unit === 'month' || lang === 'vi') return")]), [], '일반 낱말 값 비교는 대상 아님')
assert.ok(exceptionProblems(prBody('x'), [at('.github/workflows/x.yml', "    if: ${{ inputs.job_id != '4824' }}")]).length === 1, '워크플로 공고 번호 예외 차단(#1380 6-11b)')
assert.deepEqual(nameExceptionNotes(prBody('x', '없음 — 이유가 충분히 있음', '- 예외 근거: EX-001'), [at('src/lib/x.ts', "if (company === 'KDA') return 1")], reg({ ...EX, match: "company === 'KDA'" })), [], '등록부 EX가 그 줄을 덮으면 표시 안 함')
assert.equal(nameExceptionNotes(prBody('x', '없음 — 이유가 충분히 있음', '- 예외 근거: EX-001'), [at('src/lib/x.ts', "if (company === 'KDA') return 1")], reg()).length, 1, '다른 줄을 가리키는 등록은 이 줄을 덮지 않음(개별 예외 단위)')
// 기존 코드 복제: 다른 파일 6줄(240자) 이상 연속 복제는 차단, 옮기기(원본 삭제)·짧은 공통 줄은 통과, 짧은 함수 본문 복제는 검토 필요
{
  const engine = ['export function readPay(s: string) {', "  const lower = String(s ?? '').toLowerCase()", "  const unit = /giờ|hour/.test(lower) ? 'hour' : 'month'", "  const nums = lower.match(/\\d+(?:[.,]\\d+)*/g) ?? []", '  const values = nums.map((n) => Number(n.replace(/[.,]/g, \'\'))).filter((n) => n > 0)', '  const min = values.length ? Math.min(...values) : null', '  const max = values.length ? Math.max(...values) : null', '  return { unit, min, max }', '}'].join('\n')
  const newFile = (f, text) => ({ ...ch(f, { status: 'added' }), patch: `@@ -0,0 +1,${text.split('\n').length} @@\n` + text.split('\n').map((l) => '+' + l).join('\n') })
  const repo = (extra) => new Map([['src/lib/pay.ts', engine], ...extra])
  const copied = engine.replace('readPay', 'readPay2')
  assert.equal(copyProblems([newFile('src/lib/pay2.ts', copied)], repo([['src/lib/pay2.ts', copied]])).errors.length, 1, '엔진 통째 복제 차단(#1380 2a·2c)')
  assert.deepEqual(copyProblems([newFile('src/lib/pay2.ts', copied)], new Map([['src/lib/pay2.ts', copied]])).errors, [], '옮기기(원본 삭제)는 통과')
  const small = 'export function label(s: string) {\n  return s.trim()\n}'
  assert.deepEqual(copyProblems([newFile('src/lib/l.ts', small)], repo([['src/lib/l.ts', small]])).errors, [], '짧은 공통 줄은 통과')
  const py = 'def extract_phones(text):\n    return [re.sub(r"\\D", "", m) for m in _PHONE_RE.findall(text or "")]\n'
  const py2 = py + '\n\ndef extract_phones2(text):\n    return [re.sub(r"\\D", "", m) for m in _PHONE_RE.findall(text or "")]\n'
  const pyPatch = { ...ch('crawler/q.py'), patch: '@@ -1,2 +1,6 @@\n def extract_phones(text):\n     return [re.sub(r"\\D", "", m) for m in _PHONE_RE.findall(text or "")]\n+\n+\n+def extract_phones2(text):\n+    return [re.sub(r"\\D", "", m) for m in _PHONE_RE.findall(text or "")]\n' }
  const r = copyProblems([pyPatch], new Map([['crawler/q.py', py2]]))
  assert.ok(!r.errors.length && r.reviews.length === 1, '같은 본문 짧은 함수 복제는 검토 필요(#1380 2b): ' + JSON.stringify(r))
  assert.deepEqual([...addedLineNumbers(pyPatch.patch)], [3, 4, 5, 6], '덧붙인 줄 번호')
  // 공통 엔진 우회 의심: 같은 영역 판독 함수가 이미 다른 파일에 있으면 검토 필요, 그 파일 안·첫 함수는 표시 안 함
  const bypass = newFile('src/lib/probe.ts', 'export function parseSalaryAmount(s: string) { return Number(s) }')
  assert.equal(engineBypassNotes([bypass], new Map([['src/lib/salaryReader.ts', 'export function readSalary(s) {}'], ['src/lib/probe.ts', 'export function parseSalaryAmount(s: string) { return Number(s) }']])).length, 1, '급여 판독 별도 경로는 검토 필요(#1380 5d)')
  assert.deepEqual(engineBypassNotes([bypass], new Map([['src/lib/probe.ts', 'export function parseSalaryAmount(s: string) { return Number(s) }']])), [], '영역의 첫 판독 함수는 표시 안 함')
  assert.deepEqual(engineBypassNotes([bypass, { ...ch('src/lib/old.ts'), patch: '@@ -1,1 +0,0 @@\n-export function parseSalaryAmount(s: string) { return Number(s) }' }], new Map([['src/lib/salaryReader.ts', 'export function readSalary(s) {}'], ['src/lib/probe.ts', 'export function parseSalaryAmount(s: string) { return Number(s) }']])), [], '옮기기(같은 PR에서 원래 정의 삭제)는 표시 안 함')
  // Codex P1(#1406): 정의 줄만 고친 수정 + 다른 파일 새 판독 함수는 옮기기가 아님(전체 이름·실제로 사라졌는지)
  const editPatch = { ...ch('src/lib/salaryReader.ts'), patch: '@@ -1,1 +1,1 @@\n-export function parseSalaryRange(s) {}\n+export function parseSalaryRange(s, unit) {}' }
  const repo2 = new Map([['src/lib/salaryReader.ts', 'export function parseSalaryRange(s, unit) {}'], ['src/lib/probe.ts', 'export function parseSalaryAmount(s: string) { return Number(s) }']])
  assert.equal(engineBypassNotes([editPatch, bypass], repo2).length, 1, 'Codex 재현: 기존 함수 인자 수정이 새 판독 함수를 면제하지 않음')
  assert.deepEqual(engineBypassNotes([editPatch], repo2), [], '기존 판독 함수 수정만은 표시 안 함')
  assert.equal(engineBypassNotes([{ ...ch('src/lib/salaryReader.test.ts'), patch: '@@ -1,1 +0,0 @@\n-function parseSalaryAmount(s) { return Number(s) }' }, bypass], repo2).length, 1, 'Codex 재현 2: 시험 도우미 삭제가 새 운영 판독 함수 경고를 지우지 않음')
  // Codex P1(#1406 세 번째): 출발지 1곳 ↔ 목적지 1곳 — 같은 이름 새 정의 2곳 중 하나만 옮기기
  const delOne = { ...ch('src/lib/salaryReader.ts'), patch: '@@ -1,1 +0,0 @@\n-export function parseSalaryAmount(s) { return Number(s) }' }
  const repo3 = new Map([['src/lib/old.ts', 'export function readSalary(s) {}'], ['src/lib/salaryA.ts', 'export function parseSalaryAmount(s: string) { return Number(s) }'], ['src/lib/salaryB.ts', 'export function parseSalaryAmount(s: string) { return parseInt(s) }']])
  const notes3 = engineBypassNotes([delOne, newFile('src/lib/salaryA.ts', 'export function parseSalaryAmount(s: string) { return Number(s) }'), newFile('src/lib/salaryB.ts', 'export function parseSalaryAmount(s: string) { return parseInt(s) }')], repo3)
  assert.ok(notes3.length === 1 && notes3[0].startsWith('src/lib/salaryB.ts'), 'Codex 재현 3: 남는 목적지 하나는 검토 필요: ' + JSON.stringify(notes3))
}
// 반복 수정 표시(차단 아님)
assert.deepEqual(repeatedFiles({ 'src/lib/a.ts': 3, 'src/lib/a.test.ts': 5, 'src/lib/b.ts': 2 }, ['src/lib/a.ts', 'src/lib/a.test.ts', 'src/lib/b.ts']), [{ file: 'src/lib/a.ts', count: 3 }], '같은 파일 고침 PR 3건 이상만, 시험 파일 제외')
// recentPrsFor 통계: 제목에 고침 낱말이 있는 병합 PR만 센다
{
  const stats = { fixCounts: {} }
  const api = (path) => path.startsWith('commits?') ? [{ commit: { message: '오판 고침 (#11)' } }, { commit: { message: '새 기능 추가 (#12)' } }, { commit: { message: '예외 수정 (#13)' } }] : []
  recentPrsFor({ files: ['src/lib/a.ts'], self: 1, api, stats })
  assert.equal(stats.fixCounts['src/lib/a.ts'], 2, '고침 제목 2건만 반복 수정으로 센다')
}
// 방법 변경 시험(Codex 지적 3건): 점 파일·긴 확장자·앞머리 와일드카드·크롤러 파이썬 시험을 모양 추측 없이 덮는다
assert.deepEqual(scopeProblems(prBody('.gitignore, .env.example'), [ch('.gitignore'), ch('.env.example')]), [], '루트 점 파일')
assert.deepEqual(scopeProblems(prBody('README.md'), [ch('README.md')]), [])
assert.deepEqual(scopeProblems(prBody('*.md'), [ch('README.md'), ch('docs/a.md')]), [], '앞머리 * 보존')
assert.deepEqual(scopeProblems(prBody('**/*.mjs'), [ch('scripts/check-pr-ready.mjs')]), [], '앞머리 ** 보존')
assert.deepEqual(scopeProblems(prBody('LICENSE Makefile'), [ch('LICENSE'), ch('Makefile')]), [], '확장자 없는 루트 파일도 같은 방법')
assert.deepEqual(scopeProblems(prBody('src/very-long.extension_name'), [ch('src/very-long.extension_name')]), [], '확장자 길이 제한 없음')
assert.ok(scopeProblems(prBody('src/a.ts'), [ch('src/a.ts'), ch('.gitignore')]).some((e) => e.includes('.gitignore')), '점 파일을 안 적고 바꾸면 차단')
assert.ok(scopeProblems(prBody('src/a.ts, src/b.ts'), [ch('src/a.ts')], (p) => p === 'src/b.ts').some((e) => e.includes('src/b.ts')), '있는 파일을 적고 안 바꿈')
assert.deepEqual(scopeProblems(prBody('src/a.ts, 새 파일은 src/n.ts.'), [ch('src/a.ts'), ch('src/n.ts', { status: 'added' })], () => false), [], '없는(새) 낱말·문장 끝 마침표')
assert.deepEqual(exceptionProblems(prBody('x'), [{ ...ch('crawler/test_job_quality.py'), patch: '@@ -1 +1,2 @@\n+job = {"id": "sb-4312"}\n' }]), [], '크롤러 파이썬 시험 제외')
console.log('R3 PR scope/merge-line/exception guards: passed')
// gh 응답이 1MiB를 넘어도(열린 PR 목록 한 쪽 1,061,159바이트, 2026-11-22 #970·#971·#972 checks ENOBUFS) 읽는다 — 가짜 gh로 2MB 응답을 만들어 확인
{
  const { mkdtempSync, writeFileSync, chmodSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const dir = mkdtempSync(join(tmpdir(), 'fake-gh-'))
  writeFileSync(join(dir, 'gh'), '#!/bin/sh\nnode -e "process.stdout.write(JSON.stringify([{a: \'x\'.repeat(2*1024*1024)}]))"\n')
  chmodSync(join(dir, 'gh'), 0o755)
  const oldPath = process.env.PATH, oldRepo = process.env.GITHUB_REPOSITORY
  process.env.PATH = dir + ':' + oldPath; process.env.GITHUB_REPOSITORY = 'o/r'
  try { assert.equal(ghApiJson('pulls?state=open')[0].a.length, 2 * 1024 * 1024, '1MiB 넘는 gh 응답도 읽는다') } finally { process.env.PATH = oldPath; if (oldRepo === undefined) delete process.env.GITHUB_REPOSITORY; else process.env.GITHUB_REPOSITORY = oldRepo }
}
console.log('gh 큰 응답(>1MiB) 읽기: passed')

// 기준 커밋 보정(2026-11-26): 이벤트 이후 기준 브랜치가 앞으로 간 병합본에서 남의 변경이 PR 변경으로 섞이지 않는다.
{
  const chain = ['B0', 'B1', 'B2'] // 기준 브랜치 역사(오래된 → 최신), 현재 끝 = B2
  const anc = (a, b) => chain.includes(a) && chain.includes(b) && chain.indexOf(a) <= chain.indexOf(b)
  const eb = (eventBase, parents, { baseTip = 'B2', headSha = 'P' } = {}) => effectiveBase({ eventBase, headSha, parents, baseTip, isAncestor: anc })
  assert.equal(eb('B0', ['B1', 'P']), 'B1', '병합본 첫째 부모가 앞으로 간 기준이면 그것을 씀')
  assert.equal(eb('B1', ['B1', 'P']), 'B1', '같으면 그대로')
  assert.equal(eb('B1', ['X', 'P']), 'B1', '첫째 부모가 기준 브랜치 역사 밖(후보가 고른 커밋)이면 이벤트 값')
  assert.equal(eb('B2', ['B1', 'P']), 'B2', '첫째 부모가 이벤트 기준보다 옛것이면(뒤로 가기) 이벤트 값')
  assert.equal(eb('B0', ['B2', 'P'], { baseTip: 'B1' }), 'B0', '첫째 부모가 기준 브랜치 현재 끝보다 앞서면(역사 밖) 이벤트 값')
  assert.equal(eb('B0', ['B1', 'OTHER']), 'B0', '둘째 부모가 이벤트의 PR head와 다르면(이 PR로 만든 병합본이 아님) 이벤트 값')
  assert.equal(eb('B0', ['B1', 'P'], { headSha: null }), 'B0', 'PR head를 모르면 보정하지 않음')
  assert.equal(eb('B0', ['P']), 'B0', '병합본이 아니면(부모 1개) 이벤트 값')
  assert.equal(eb('B0', ['B1', 'P', 'Q']), 'B0', '부모 셋 이상이면 이벤트 값')
  assert.equal(eb(undefined, ['B1', 'P']), undefined, '기준 값이 없으면 그대로')
}

// 작업 그룹 연결(2026-12-04): 필수 검사가 열린 작업 그룹이 있을 때 PR 본문의 연결 줄을 요구한다 — 판정 함수와 실제 연결(main 블록이 실제로 부름)을 함께 본다.
{
  const { groupLinkProblems } = await import('./ci/work-group.mjs')
  const { readFileSync } = await import('node:fs')
  const groups = [{ number: 1031, title: '앱 디자인 완료' }]
  assert.equal(groupLinkProblems(valid, groups).length, 1, '열린 그룹이 있는데 연결 줄이 없는 PR 본문은 막힘')
  assert.deepEqual(groupLinkProblems(valid + '\n- 작업 그룹: #1031', groups), [], '소속 선언은 통과')
  assert.deepEqual(groupLinkProblems(valid + '\n- 작업 그룹: 없음', groups), [], '별개 작업 선언은 통과')
  assert.match(readFileSync(new URL('./check-pr-ready.mjs', import.meta.url), 'utf8'), /errors\.push\(\.\.\.groupLinkProblems\(body, ghApiJson\('issues\?labels=work-group&state=open/, '검사 본체가 열린 작업 그룹 목록으로 연결을 확인')
}
