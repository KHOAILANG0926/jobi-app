// 정책 색인(policy/repository-policies.json) 읽기·검사·변경 파일 매핑 — 기존 check-repository-policy(필수 checks)가 부르는 한 곳.
// 정책 원본은 CLAUDE.md·AGENTS.md·docs/decisions이고, 이 색인은 정책 → 코드·시험·결정 이력·작업 큐 이슈를 잇는다(규칙 본문 복사 없음).
// 새 승인 게이트·새 필수 검사 이름·새 워크플로를 만들지 않는다.
import { readFileSync, existsSync, readdirSync } from 'node:fs'

export const REGISTRY_PATH = 'policy/repository-policies.json'
export const STATUSES = ['정상', '부분', '미구현', '훼손', '충돌']

export function loadRegistry(read = (p) => readFileSync(p, 'utf8')) {
  return JSON.parse(read(REGISTRY_PATH))
}

// 끝이 '/'이면 폴더, '*'가 있으면 그 자리 아무 글자(예: crawler/test_*, src/lib/korea*.test.ts), 그 밖에는 정확한 경로
const hit = (pattern, file) => {
  if (pattern.includes('*')) return new RegExp('^' + pattern.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(file)
  return pattern.endsWith('/') ? file.startsWith(pattern) : file === pattern
}
/** guarded 항목은 파일 이름 글자 또는 {path, tests}(그 파일만의 회귀 시험 목록). */
const guardedPath = (g) => (typeof g === 'string' ? g : g.path)
const guardedTests = (p, g) => (typeof g === 'string' || !g.tests ? p.tests ?? [] : g.tests)

/** 색인 자체의 무결성: 연결된 파일이 실제 있고, 정책 문서 절이 실제 있고, 정상이 아니면 작업 큐 이슈가 있다. */
export function registryProblems(reg, { exists = existsSync, headings = (doc) => readFileSync(doc, 'utf8').split('\n').filter((l) => l.startsWith('## ')),
  decisionFiles = () => { try { return readdirSync('docs/decisions/ko') } catch { return [] } } } = {}) {
  const errors = []
  const seen = new Set()
  for (const p of reg.policies ?? []) {
    const at = `정책 색인 ${p.id ?? '(id 없음)'}`
    if (!/^P-[A-Z0-9-]+$/.test(p.id ?? '')) errors.push(`${at}: id 형식 오류(P-대문자-숫자)`)
    if (seen.has(p.id)) errors.push(`${at}: id 중복`)
    seen.add(p.id)
    if (!p.title) errors.push(`${at}: title 없음`)
    if (!Array.isArray(p.decisions) || !p.decisions.length) errors.push(`${at}: 결정 이력(decisions)이 비어 있음`)
    if (!STATUSES.includes(p.status)) errors.push(`${at}: status는 ${STATUSES.join('·')} 중 하나`)
    if (p.status !== '정상') {
      if (!Number.isInteger(p.issue)) errors.push(`${at}: status가 ${p.status}이면 기존 작업 큐 이슈 번호(issue)가 필요 — 구현·검증 없이 정상으로 바꾸지 않는다`)
      if (!p.gap) errors.push(`${at}: status가 ${p.status}이면 gap(무엇이 빠졌는지)이 필요`)
    }
    let heads = []
    try { heads = headings(p.doc) } catch { errors.push(`${at}: 정책 문서 ${p.doc}를 읽지 못함`) }
    for (const sec of [p.section, ...(p.also_sections ?? [])]) if (heads.length && !heads.some((h) => h.slice(3).trim().startsWith(sec))) errors.push(`${at}: ${p.doc}에 '${sec}'로 시작하는 절이 없음(문서가 단일 원본 — 절 이름이 바뀌면 색인도 같은 PR에서 고침)`)
    for (const f of [...(p.code ?? []), ...(p.tests ?? [])]) if (!f.includes('*') && !exists(f)) errors.push(`${at}: 연결된 파일이 없음 — ${f}(옮기거나 지웠다면 색인을 같은 PR에서 고침)`)
    for (const g of p.guarded ?? []) if (!(p.code ?? []).includes(guardedPath(g))) errors.push(`${at}: guarded ${guardedPath(g)}는 code에도 있어야 함`)
    if ((p.guarded ?? []).length && !(p.tests ?? []).length) errors.push(`${at}: guarded 파일이 있으면 회귀 시험(tests)이 있어야 함`)
  }
  errors.push(...exceptionRegistryProblems(reg, { exists }))
  // 결정 문서(docs/decisions/ko/NNNN-*)는 정책의 decisions(`결정 NNNN`) 또는 unindexed_decisions(사유)에 있어야 한다 — 새 결정 문서가 색인에서 빠지지 않게
  const refs = new Set((reg.policies ?? []).flatMap((p) => (p.decisions ?? []).map((x) => (/결정\s*(\d{4})/.exec(String(x)) ?? [])[1]).filter(Boolean)))
  for (const f of decisionFiles()) {
    const n = (/^(\d{4})-/.exec(f) ?? [])[1]
    if (n && !refs.has(n) && !(reg.unindexed_decisions ?? {})[n]) errors.push(`결정 문서 ${f}: 어느 정책의 decisions(\`결정 ${n}\`)에도 unindexed_decisions(사유)에도 없음 — 새 결정은 같은 PR에서 정책 색인에 편입한다`)
  }
  return errors
}

/** 바뀐 파일이 닿는 정책(코드·시험 연결 기준). */
export function affectedPolicies(reg, files) {
  const out = []
  for (const p of reg.policies ?? []) {
    const hits = files.filter((f) => [...(p.code ?? []), ...(p.tests ?? [])].some((x) => hit(x, f)))
    if (hits.length) out.push({ policy: p, files: hits })
  }
  return out
}

/** 실제 정책 위반 차단: 판정 규칙(guarded 코드)을 고치면서 그 파일의 회귀 시험은 하나도 안 바꾼 PR. */
export function policyTestProblems(reg, files) {
  const errors = []
  for (const p of reg.policies ?? []) {
    for (const g of p.guarded ?? []) {
      const path = guardedPath(g)
      const touched = files.filter((f) => hit(path, f))
      if (!touched.length) continue
      const tests = guardedTests(p, g)
      if (files.some((f) => tests.some((x) => hit(x, f)))) continue
      errors.push(`정책 ${p.id}(${p.doc}「${p.section}」): ${touched.join(', ')} 변경은 회귀 시험(${tests.join(' · ')}) 중 하나가 같은 PR에서 바뀌어야 함 — 사례를 시험에 추가한 뒤 고친다`)
    }
  }
  return errors
}

/** 덧대기 관리(결정 0008): 예외·보정 코드의 단일 관리 영역 = 이 색인의 exceptions 등록부. 항목마다 등록번호(EX-NNN)·원인·적용 범위(경로)·삭제 조건·근거 기록이 있어야 한다.
 *  적용 범위 경로는 실제 있어야 하고(지운 코드의 등록은 같은 PR에서 지움), 근거는 #이슈·결정 NNNN·Lee 날짜 중 하나. */
export const EXCEPTION_ID = /^EX-\d{3}$/
const EXCEPTION_BASIS = /#\d+|결정\s*\d{4}|Lee\s*\d{4}-\d{2}-\d{2}/
export function exceptionRegistryProblems(reg, { exists = existsSync } = {}) {
  const errors = []
  const seen = new Set()
  const list = reg.exceptions ?? []
  if (!Array.isArray(list)) return ['예외 등록부(exceptions)는 목록이어야 함']
  for (const e of list) {
    const at = `예외 등록부 ${e?.id ?? '(번호 없음)'}`
    if (!EXCEPTION_ID.test(e?.id ?? '')) errors.push(`${at}: 등록번호 형식 오류(EX-숫자 3자리)`)
    if (seen.has(e?.id)) errors.push(`${at}: 등록번호 중복`)
    seen.add(e?.id)
    for (const [k, label] of [['cause', '원인'], ['removal', '삭제 조건']]) if (String(e?.[k] ?? '').trim().length < 6) errors.push(`${at}: ${label}(${k}) 기록이 없거나 너무 짧음`)
    if (!Array.isArray(e?.scope) || !e.scope.length) errors.push(`${at}: 적용 범위(scope) 경로가 없음`)
    else for (const f of e.scope) if (!f.includes('*') && !f.endsWith('/') && !exists(f)) errors.push(`${at}: 적용 범위 파일이 없음 — ${f}(코드를 지웠으면 등록도 같은 PR에서 지움)`)
    if (!EXCEPTION_BASIS.test(String(e?.basis ?? ''))) errors.push(`${at}: 근거(basis)에 #이슈·결정 NNNN·Lee 날짜가 없음`)
  }
  return errors
}
/** 예외 줄 검출(기존 R3 검출기, check-pr-ready·approval-gate가 같이 씀 — 한 곳): 공고 번호·id 비교·sb-번호 상수·case 번호. 시험·자료·문서·주석은 제외. */
export const isTestOrData = (f) => /(?:^|\/)test_[^/]*\.py$|_test\.py$/.test(f) || /(?:\.test\.|\.fixtures?\.|\.fixture\.|\/tests?\/|\/fixtures?\/)/.test(f) || /\.(?:md|json|sql|ya?ml|txt|csv)$/.test(f)
export const JOB_EXCEPTION = [/\b(?:job_?id|jobId|job\.id|\bid)\s*(?:===?|!==?)\s*['"]?(?:sb-)?\d{3,}\b/, /['"]sb-\d{3,}['"]/, /\b(?:case)\s+['"]?(?:sb-)?\d{4,}['"]?\s*:/]
export const isExceptionLine = (t) => !/^(?:\/\/|\*|\/\*|#)/.test(t) && JOB_EXCEPTION.some((re) => re.test(t))
export const exceptionCodeFile = (f) => !isTestOrData(f) && /\.(?:[mc]?[jt]sx?|py)$/.test(f)

/** 파일에 적용되는 등록 예외(번호 목록 중 적용 범위가 그 파일을 덮는 것). */
export function exceptionsCovering(reg, ids, file) {
  return (reg?.exceptions ?? []).filter((e) => ids.includes(e.id) && (e.scope ?? []).some((s) => hit(s, file)))
}

/** 실제 정책 확인(목록 표시와 다름): 판정 코드(guarded)를 고친 PR은 닿은 정책마다 PR 설명에 `- 정책 확인: P-ID — 무엇을 확인했는지` 한 줄이 있어야 한다.
 *  줄이 없으면 붙여 넣을 글을 만들어 알려 준다(자동 보완). 판정 코드를 안 건드린 PR(문서·화면·일반 크롤링)에는 요구하지 않는다. */
export function policyConfirmProblems(reg, files, body = '') {
  const errors = []
  for (const p of reg.policies ?? []) {
    if (!p.confirm) continue
    const touched = files.filter((f) => (p.guarded ?? []).some((g) => hit(guardedPath(g), f)))
    if (!touched.length) continue
    const re = new RegExp(`^\\s*-\\s*정책 확인:\\s*${p.id}\\b.{8,}`, 'm')
    if (!re.test(body)) errors.push(`정책 확인 누락: ${p.id}(${p.doc}「${p.section}」, ${p.decisions.join('·')}) — ${touched.join(', ')}가 이 정책의 판정 코드입니다. PR 설명에 한 줄을 적으세요 → \`- 정책 확인: ${p.id} — <이 변경이 ${p.title.split(' — ')[0]}를 어떻게 지키는지/영향 없는 이유>\``)
  }
  return errors
}

/** 색인에 연결된 회귀 시험이 실제로 CI에서 도는지(정적): src·api *.test.ts는 run-tests.mjs 전체 실행, supabase/tests는 이름 규칙 실행, 그 밖(crawler·scripts)은 워크플로에 이름이 있어야 한다. */
export function testsWiredProblems(reg, { workflowText }) {
  const errors = []
  for (const p of reg.policies ?? []) for (const t of p.tests ?? []) {
    if (t.includes('*')) continue
    if (/^(?:src|api)\/.+\.test\.ts$/.test(t) || /^supabase\/tests\//.test(t)) continue
    const base = t.split('/').pop()
    if (!workflowText.includes(base)) errors.push(`정책 색인 ${p.id}: 연결된 회귀 시험 ${t}가 어떤 워크플로에서도 실행되지 않음 — 시험이 안 도는데 정책이 지켜진다고 볼 수 없다(워크플로에 연결하거나 색인에서 뺀다)`)
  }
  return errors
}

/** 신규 확정 정책의 색인 누락 방지: CLAUDE.md에 새 '## 절'이 생기면 색인(section) 또는 exempt_sections(정책이 아닌 절차·보고 절)에 있어야 한다. */
export function newSectionProblems(reg, claudePatch = '') {
  const added = claudePatch.split('\n').filter((l) => l.startsWith('+## ')).map((l) => l.slice(4).trim())
  const known = [...(reg.policies ?? []).flatMap((p) => [p.section, ...(p.also_sections ?? [])]), ...(reg.exempt_sections ?? [])]
  return added.filter((h) => !known.some((k) => h.startsWith(k))).map((h) =>
    `새 규정 절 '${h}': 정책이면 policy/repository-policies.json에 정책 한 줄(코드·시험·결정 이력)을, 정책이 아닌 절차·보고 절이면 exempt_sections에 이름을 같은 PR에서 더해야 함(신규 확정 정책이 색인에서 빠지지 않게)`)
}

/** 색인 상태 변경 방지: 정상이 아니던 정책을 정상으로 바꾸려면 구현·검증 증거가 있어야 한다 — ① 그 정책의 회귀 시험이 같은 PR에서 추가·변경되거나
 *  ② PR 설명에 `- 정책 확인된 구현: ` 대신 `- 정책 검증: P-ID — #N` 줄이 있고 #N이 병합된 PR이며 그 PR이 이 정책의 회귀 시험 파일을 바꿨다(mergedFiles(N)).
 *  정책을 색인에서 빼려면 규정 문서도 같은 PR에서 바뀌어야 한다. */
export function registryTransitionProblems(base, head, files, { body = '', mergedFiles = () => [] } = {}) {
  const errors = []
  const headById = new Map((head.policies ?? []).map((p) => [p.id, p]))
  for (const b of base?.policies ?? []) {
    const h = headById.get(b.id)
    if (!h) {
      if (!files.some((f) => /^(?:CLAUDE\.md|AGENTS\.md|docs\/decisions\/)/.test(f))) errors.push(`정책 색인 ${b.id}: 색인에서 뺄 때는 규정 문서(CLAUDE.md·AGENTS.md·docs/decisions)의 변경이 같은 PR에 있어야 함(정책을 조용히 지우지 않는다)`)
      continue
    }
    if (b.status !== '정상' && h.status === '정상') {
      const inThisPr = files.some((f) => (h.tests ?? []).some((x) => hit(x, f)))
      const m = new RegExp(`^\\s*-\\s*정책 검증:\\s*${h.id}\\s*—\\s*#(\\d+)`, 'm').exec(body)
      const viaMerged = m ? mergedFiles(Number(m[1])).some((f) => (h.tests ?? []).some((x) => hit(x, f))) : false
      if (!inThisPr && !viaMerged) errors.push(`정책 색인 ${b.id}: ${b.status} → 정상으로 바꾸려면 그 정책의 회귀 시험(${(h.tests ?? []).join(' · ')}) 중 하나가 같은 PR에서 바뀌거나, PR 설명에 \`- 정책 검증: ${b.id} — #병합된PR번호\`(그 PR이 이 정책의 시험을 바꾼 병합 PR)가 있어야 함(구현·검증 증거 없이 정상으로 바꾸지 않는다)`)
    }
  }
  return errors
}

/** 작업 지시 글에서 정책을 찾는다: 글에 적힌 정책 ID, 없으면 정책의 keywords가 들어 있는 것. */
export function policiesForText(reg, text = '') {
  const t = String(text)
  const ids = new Set(t.match(/\bP-[A-Z0-9-]+\b/g) ?? [])
  const lower = t.toLowerCase()
  return (reg.policies ?? []).filter((p) => ids.has(p.id) || (p.keywords ?? []).some((k) => lower.includes(String(k).toLowerCase())))
}

/** 자동 제공(확인 누락 보완): 바뀐 파일과 관련된 정책·결정 이력·작업 큐를 사람이 읽는 글로. */
export function policyNotice(affected) {
  if (!affected.length) return ''
  return ['관련 확정 정책(자동 — policy/repository-policies.json):', ...affected.map(({ policy: p, files }) =>
    `- ${p.id} ${p.title} [${p.status}${p.issue ? ` #${p.issue}` : ''}] — ${p.doc}「${p.section}」 ${p.decisions.join('·')} / 시험 ${(p.tests ?? []).join(' · ') || '없음'} / 닿은 파일 ${files.join(', ')}`)].join('\n')
}
