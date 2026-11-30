// 정책 색인(policy/repository-policies.json) 읽기·검사·변경 파일 매핑 — 기존 check-repository-policy(필수 checks)가 부르는 한 곳.
// 정책 원본은 CLAUDE.md·AGENTS.md·docs/decisions이고, 이 색인은 정책 → 코드·시험·결정 이력·작업 큐 이슈를 잇는다(규칙 본문 복사 없음).
// 새 승인 게이트·새 필수 검사 이름·새 워크플로를 만들지 않는다.
import { readFileSync, existsSync } from 'node:fs'

export const REGISTRY_PATH = 'policy/repository-policies.json'
export const STATUSES = ['정상', '부분', '미구현', '훼손', '충돌']

export function loadRegistry(read = (p) => readFileSync(p, 'utf8')) {
  return JSON.parse(read(REGISTRY_PATH))
}

// 끝이 '/'이면 폴더, 끝이 '*'이면 그 앞 글자로 시작하는 파일 전부(예: crawler/test_*), 그 밖에는 정확한 경로
const hit = (pattern, file) => (pattern.endsWith('*') ? file.startsWith(pattern.slice(0, -1)) : pattern.endsWith('/') ? file.startsWith(pattern) : file === pattern)

/** 색인 자체의 무결성: 연결된 파일이 실제 있고, 정책 문서 절이 실제 있고, 정상이 아니면 작업 큐 이슈가 있다. */
export function registryProblems(reg, { exists = existsSync, headings = (doc) => readFileSync(doc, 'utf8').split('\n').filter((l) => l.startsWith('## ')) } = {}) {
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
    if (heads.length && !heads.some((h) => h.slice(3).trim().startsWith(p.section))) errors.push(`${at}: ${p.doc}에 '${p.section}'로 시작하는 절이 없음(문서가 단일 원본 — 절 이름이 바뀌면 색인도 같은 PR에서 고침)`)
    for (const f of [...(p.code ?? []), ...(p.tests ?? [])]) if (!f.endsWith('*') && !exists(f)) errors.push(`${at}: 연결된 파일이 없음 — ${f}(옮기거나 지웠다면 색인을 같은 PR에서 고침)`)
    for (const f of p.guarded ?? []) if (!(p.code ?? []).includes(f)) errors.push(`${at}: guarded ${f}는 code에도 있어야 함`)
    if ((p.guarded ?? []).length && !(p.tests ?? []).length) errors.push(`${at}: guarded 파일이 있으면 회귀 시험(tests)이 있어야 함`)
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

/** 실제 정책 위반 차단: 판정 규칙(guarded 코드)을 고치면서 그 정책의 회귀 시험은 하나도 안 바꾼 PR. */
export function policyTestProblems(reg, files) {
  const errors = []
  for (const p of reg.policies ?? []) {
    const touched = files.filter((f) => (p.guarded ?? []).some((x) => hit(x, f)))
    if (!touched.length) continue
    if (files.some((f) => (p.tests ?? []).some((x) => hit(x, f)))) continue
    errors.push(`정책 ${p.id}(${p.doc}「${p.section}」): ${touched.join(', ')} 변경은 회귀 시험(${(p.tests ?? []).join(' · ')}) 중 하나가 같은 PR에서 바뀌어야 함 — 사례를 시험에 추가한 뒤 고친다`)
  }
  return errors
}

/** 자동 제공(확인 누락 보완): 바뀐 파일과 관련된 정책·결정 이력·작업 큐를 사람이 읽는 글로. */
export function policyNotice(affected) {
  if (!affected.length) return ''
  return ['관련 확정 정책(자동 — policy/repository-policies.json):', ...affected.map(({ policy: p, files }) =>
    `- ${p.id} ${p.title} [${p.status}${p.issue ? ` #${p.issue}` : ''}] — ${p.doc}「${p.section}」 ${p.decisions.join('·')} / 시험 ${(p.tests ?? []).join(' · ') || '없음'} / 닿은 파일 ${files.join(', ')}`)].join('\n')
}
