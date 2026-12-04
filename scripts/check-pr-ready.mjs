import { readFileSync, appendFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { changedPhotoPayloads } from './ops/photo-process-changed.mjs'
import { photoProcessPrProblems } from './ops/photo-process-pr.mjs'
import { groupLinkProblems } from './ci/work-group.mjs'
import { loadRegistry, exceptionRegistryProblems, exceptionsCovering, isTestOrData, isExceptionLine, exceptionCodeFile, isNameExceptionLine, isSqlFile, addedLines, JOB_EXCEPTION } from './ci/policy-registry.mjs'
export { JOB_EXCEPTION }

/** 봇 수정 뒤 자동 검증 줄(claude-auto codex-response가 고친 커밋을 올린 뒤 tsc·시험·빌드를 돌려 적는 줄, #648). */
export const BOT_PROOF_LABEL = '봇 수정 뒤 tsc / npm test / build (자동)'

/**
 * @param botOnlySince 옛 SHA 이후 커밋이 모두 봇(claude[bot]) 커밋인지 — #648: 봇이 Codex 지적을 고쳐 올린 뒤에도
 *   작업자 검증 줄(옛 SHA)을 거짓으로 새 SHA로 바꾸지 않고 둔 채, 봇이 새 HEAD에서 직접 돌린 검증 줄이 있으면 통과.
 */
export function checkCompletion(body, headSha, botOnlySince = () => false) {
  const errors = []
  const headings = [
    '사용자 요청 및 확정된 완료 조건',
    '작업 범위와 변경 파일',
    '필수 테스트 결과 및 검증 SHA',
    '미충족 조건 또는 실제 병합 차단 사유',
  ]
  for (const heading of headings) {
    const section = body.split('## ' + heading + '\n')[1]?.split('\n## ')[0]?.trim()
    if (!section) errors.push(heading + ': 내용 없음')
  }
  if (!/^- 요청:\s*\S/m.test(body) || !/^- 완료 조건:\s*\S/m.test(body))
    errors.push('요청 및 확정된 완료 조건 누락')
  if (!/^- 변경 파일:\s*\S/m.test(body)) errors.push('변경 파일 누락')
  // Lee 2026-11-10: 끝내지 못한 일이 기록 없이 사라지지 않게(11-07 VPS 정리를 다 하지 않고 기록도 안 해 다시 문제로 꺼낸 일).
  // 후속 칸은 "없음"이거나, 줄마다 할 일 번호(#이슈)가 있어야 한다.
  const later = body.split(/^## 후속 개선 과제[^\n]*\n/m)[1]?.split('\n## ')[0]
  if (later === undefined) errors.push('후속 개선 과제: 칸 없음(없으면 "없음")')
  else {
    const lines = later.replace(/<!--[\s\S]*?-->/g, '').split('\n').map(l => l.trim()).filter(Boolean)
    if (!lines.length) errors.push('후속 개선 과제: 내용 없음(없으면 "없음")')
    for (const line of lines) {
      if (/^(?:-\s*)?없음(?:$|[\s—(,.:-])/.test(line)) continue
      if (!/#\d+/.test(line)) errors.push('후속 개선 과제: 할 일 번호(#이슈) 없는 줄 — ' + line.slice(0, 60))
    }
  }

  // 2026-11-01 Lee "기초 정리": 이 검사(checks)가 끝나기 전에 checks·app-screen 성공을 설명란에 미리 적으라는 요구는
  // 스스로를 증명하라는 순환이라 삭제. 실제 검사 결과는 봇 병합(bot-pr-automerge.yml)이 GitHub check-runs로 직접 확인한다.
  // 대신 설명란이 거짓·옛 근거를 담지 못하게 한다: 표에 적은 SHA는 현재 HEAD여야 하고, 실패라고 적었으면 READY 불가.
  const proof = body.split('## 필수 테스트 결과 및 검증 SHA\n')[1]?.split('\n## ')[0] || ''
  if (!headSha || !/^[0-9a-f]{40}$/i.test(headSha)) errors.push('현재 PR HEAD SHA 확인 불가')
  const rows = proof.split('\n').filter(l => l.startsWith('|')).map(line => line.split('|').map(c => c.trim()))
  const shaOf = (cells) => cells.find(c => /^[0-9a-f]{40}$/i.test(c))
  const botProofAtHead = !!headSha && rows.some(cells => cells[1] === BOT_PROOF_LABEL && /통과|success/i.test(cells[2] ?? '') && shaOf(cells)?.toLowerCase() === headSha.toLowerCase())
  for (const cells of rows) {
    const sha = shaOf(cells)
    const stale = sha && headSha && sha.toLowerCase() !== headSha.toLowerCase()
    if (stale && !(botProofAtHead && botOnlySince(sha))) errors.push(cells[1] + ': 표의 SHA가 현재 HEAD가 아님(옛 근거)')
    if (/^(?:failure|failed|실패)$/i.test(cells[2] ?? '')) errors.push(cells[1] + ': 실패로 적힌 검사가 있으면 READY 불가')
  }
  // 형식만 다른 경우는 막지 않는다(Lee 2026-11-21, F12): READY 줄 뒤에 설명이 붙어도 READY 선택으로 본다. BLOCKED·MERGED도 같은 기준(뒤 설명 포함)으로 보고 함께 고르면 막는다.
  if (!/^- \[x\] READY FOR APPROVAL\b/mi.test(body) ||
      /^- \[x\] (?:BLOCKED|MERGED)\b/mi.test(body))
    errors.push('READY FOR APPROVAL만 선택해야 함')
  return errors
}

/**
 * 확인한 기록(#666, Lee 2026-11-10 "규칙을 확인도 안 할 거면 규칙은 왜 있니"): PR이 바꾼 파일을 최근에 바꾼 PR·지금 같은 파일을 고치는
 * 다른 열린 PR을 검사가 직접 찾고(recentPrsFor), PR 설명 `## 확인한 기록` 칸에 그 번호가 줄마다 설명과 함께 있는지 본다.
 * 목록은 검사가 정하므로 작성자가 빼거나 "확인함"만 적고 넘어갈 수 없다. 읽고 이해했는지는 기계가 확인하지 못한다(한계).
 * 사례: #661이 companyReader.ts에 새 단계를 붙일 때 11-07 결정·#616을 안 보고, 같은 파일을 고치던 #663도 몰랐다.
 */
export const RECORD_HEADING = '확인한 기록'
/** 기록을 볼 필요 없는 파일(모든 PR이 같이 바꾸는 작업 기록·자동 생성 파일) */
export const RECORD_SKIP = /^(?:WORK_LOG\.md|CHATGPT_HANDOFF\.md|package-lock\.json|tsconfig\.tsbuildinfo)$/
const foldWords = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/đ/gi, 'd').toLowerCase()
const STOP = new Set(['fix', 'feat', 'docs', 'test', 'tests', 'chore', 'ci', 'rules', 'ops', 'lee', 'pr', '추가', '고침', '수정', '검사', '정리', '반영', '확인', '변경', '공통', '자동', '실제', '기록'])
export const FIX_TITLE = /고침|고쳐|수정|오판|오류|예외|보정|막기|fix\b|bug/i
/** PR 제목(병합 커밋 첫 줄)의 낱말 — 확인한 기록 줄에 이 중 하나는 있어야 그 PR을 열어 본 것으로 본다. */
export function titleWords(title) {
  return [...new Set(foldWords(String(title ?? '').replace(/\(#\d+\)/g, ' ')).split(/[^a-z0-9\uac00-\ud7a3]+/)
    .filter((w) => !STOP.has(w) && !/^\d+$/.test(w) && (/[\uac00-\ud7a3]/.test(w) ? w.length >= 2 : w.length >= 4)))]
}
export function recordProblems(body, required) {
  if (!required.length) return []
  const section = body.split(/^## 확인한 기록[^\n]*\n/m)[1]?.split('\n## ')[0]
  if (section === undefined) return [`${RECORD_HEADING}: 칸 없음 — 이 PR이 바꾼 파일의 최근·진행 중 PR(${required.map((r) => '#' + r.num).join(' ')})을 읽고 줄마다 한 줄씩 적어야 함`]
  const lines = section.replace(/<!--[\s\S]*?-->/g, '').split('\n')
  const errors = []
  for (const r of required) {
    // 번호마다 자기 줄: 줄 맨 앞(글머리 뒤)의 번호가 그 PR이어야 하고, 다른 필수 PR 번호가 같이 있는 줄은 쓰지 않는다
    const others = required.filter((o) => o.num !== r.num).map((o) => new RegExp(`#${o.num}(?!\\d)`))
    const line = lines.find((l) => new RegExp(`^\\s*(?:[-*]\\s*)?#${r.num}(?!\\d)`).test(l) && !others.some((re) => re.test(l)))
    // 번호만 적은 줄은 안 됨: 번호·기호를 뺀 설명 글자가 8자 이상
    const said = line?.replace(/#\d+/g, '').replace(/[\s\-–—:·,.|()[\]*`]/g, '') ?? ''
    if (!line) errors.push(`${RECORD_HEADING}: #${r.num} 없음 (${r.why})`)
    else if (said.length < 8) errors.push(`${RECORD_HEADING}: #${r.num} 설명 없음(번호만) — 무엇을 왜 바꿨고 이번 변경과 어떤 관계인지 한 줄`)
    // 그 PR을 실제로 열어 봤는지: 제목 낱말이 하나도 없으면 실패(번호만 베껴 아무 말이나 쓴 줄을 막음)
    else if (r.words?.length && !r.words.some((w) => foldWords(line).includes(w))) errors.push(`${RECORD_HEADING}: #${r.num} 줄에 그 PR 내용이 없음 — 제목 낱말(${r.words.slice(0, 4).join(', ')} …) 중 하나 이상으로 무엇을 바꿨는지 적기`)
  }
  return errors
}
/** gh api 한 번 호출해 JSON으로. 열린 PR 목록 한 쪽이 1MiB를 넘어(2026-11-22 1,061,159바이트) 기본 버퍼로는 ENOBUFS — 같은 파일 아래쪽 files 조회와 같은 한도. */
export function ghApiJson(path) {
  return JSON.parse(execFileSync('gh', ['api', `repos/${process.env.GITHUB_REPOSITORY}/${path}`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }))
}
/** 바뀐 파일마다 ① 최근 14일 그 파일을 바꾼 병합 PR(파일당 최근 5개) ② 최근 3일 갱신된 다른 열린 PR 중 같은 파일을 고치는 것. */
export function recentPrsFor({ files, self, now = Date.now(), api, stats }) {
  const need = new Map()
  const since = new Date(now - 14 * 864e5).toISOString()
  const targets = files.filter((f) => !RECORD_SKIP.test(f))
  for (const f of targets) {
    const nums = api(`commits?sha=master&path=${encodeURIComponent(f)}&since=${since}&per_page=30`)
      .map((c) => { const t = String(c.commit?.message ?? '').split('\n')[0]; const n = /\(#(\d+)\)\s*$/.exec(t)?.[1]; return n && { n: Number(n), t } }).filter(Boolean)
    const seen = new Set()
    for (const { n, t } of nums) {
      if (seen.size >= 5) break
      if (seen.has(n)) continue
      seen.add(n)
      // 같은 파일을 '고치는' 병합 PR 수(제목에 고침 낱말) — 반복 수정 표시용(stats.fixCounts)
      if (n !== self && stats && FIX_TITLE.test(t)) stats.fixCounts[f] = (stats.fixCounts[f] ?? 0) + 1
      if (n !== self && !need.has(n)) need.set(n, { why: `최근 ${f}를 바꾼 병합 PR`, words: titleWords(t) })
    }
  }
  // 열린 PR 목록도 끝 페이지까지(최근 갱신 순이라 3일 범위를 벗어나는 PR이 나오면 거기서 멈춤)
  const cutoff = now - 3 * 864e5
  const open = []
  for (let page = 1; page <= 30; page++) {
    const got = api(`pulls?state=open&sort=updated&direction=desc&per_page=100&page=${page}`)
    open.push(...got.filter((p) => p.number !== self && Date.parse(p.updated_at) >= cutoff))
    if (got.length < 100 || got.some((p) => Date.parse(p.updated_at) < cutoff)) break
  }
  for (const p of open) {
    // 파일 목록은 끝 페이지까지(100개 넘는 큰 PR에서 뒤쪽 공통 파일을 놓치지 않게)
    const all = []
    for (let page = 1; page <= 30; page++) {
      const got = api(`pulls/${p.number}/files?per_page=100&page=${page}`)
      all.push(...got)
      if (got.length < 100) break
    }
    const same = all.map((x) => x.filename).filter((f) => targets.includes(f))
    if (same.length && !need.has(p.number)) need.set(p.number, { why: `지금 같은 파일(${same.slice(0, 3).join(', ')})을 고치는 열린 PR`, words: titleWords(p.title) })
  }
  return [...need].map(([num, v]) => ({ num, ...v }))
}

// ───────── R3(Lee 2026-11-13): 변경 범위 대조 · 지운 것/합친 것 대조 · 반복 수정 표시 · 공고 번호 예외 차단 ─────────
// 모두 GitHub가 준 실제 변경 파일(pulls/N/files)과 PR 본문을 대조한다(작업자가 Claude든 Codex든 같은 필수 검사 `checks`). 본문 문구가 있다는 것만으로 통과시키지 않는다.
// 한계: 본문의 변경 파일 목록은 작성자가 선언한 범위이지 Lee의 승인 기록이 아니다 — 목록이 맞아도 '승인됨'으로 보지 않으며, 승인이 필요한 운영·보안·DB 파일은
// 기존 장치(check-repository-policy STRICT·approved-migrations·decision-approval-gate)가 따로 막는다. 승인 기록을 확인할 수 없으면 승인된 것으로 처리하지 않는다.
const sectionOf = (body, heading) => body.split(new RegExp(`^## ${heading}[^\\n]*\\n`, 'm'))[1]?.split('\n## ')[0] ?? ''
/** `- <이름>:` 칸의 값(그 줄 + 이어지는 들여쓴·글머리 줄, 다음 칸 이름 줄 전까지). 주석은 뺀다. */
export function fieldOf(body, name) {
  const scope = sectionOf(body, '작업 범위와 변경 파일').replace(/<!--[\s\S]*?-->/g, '')
  const lines = scope.split('\n')
  const i = lines.findIndex((l) => new RegExp(`^-\\s*${name}\\s*:`).test(l))
  if (i < 0) return null
  const out = [lines[i].replace(new RegExp(`^-\\s*${name}\\s*:\\s*`), '')]
  for (let k = i + 1; k < lines.length; k++) {
    if (/^-\s*(?:범위|변경 파일|지운 것\/합친 것|사진 처리|예외 근거|방법 변경)[^:\n]*:/.test(lines[k])) break
    // 위 목록에 없는 다른 칸 이름 줄(예: '- 재사용한 기존 기능:')도 다음 칸이다 — 경로가 아닌 이름(/·.·백틱 없음) 뒤 쌍점(F12, Lee 2026-11-21)
    if (/^-\s*[^\s`/.][^:/.`\n]{0,40}:(?:\s|$)/.test(lines[k])) break
    out.push(lines[k])
  }
  return out.join('\n').trim()
}
/** 본문 `변경 파일:` 칸에서 파일 경로(또는 폴더/ 접두·* 무늬)를 읽는다. */
export function declaredFiles(body) {
  // 방법 변경(Codex 지적 3건 — 점 파일·와일드카드 앞머리·확장자 길이): 글자 모양으로 '이게 파일 경로인가'를 추측해 거르지 않는다.
  // 낱말을 그대로 후보로 두고(앞뒤 괄호·따옴표·쉼표만 벗김, 점·* 는 보존) 실제 변경 파일이 후보에 덮이는지만 본다.
  const v = fieldOf(body, '변경 파일')
  if (!v) return []
  const out = new Set()
  for (const raw of v.split(/[\s,;、]+/)) {
    const t = raw.replace(/\(.*$/, '').replace(/^[`'"(\[]+|[`'")\],;:]+$/g, '')
    if (!t || /^https?:/.test(t)) continue
    out.add(t)
    if (/\.$/.test(t)) out.add(t.slice(0, -1)) // 문장 끝 마침표
    if (/^-+$/.test(t)) out.delete(t)
  }
  return [...out]
}
const covers = (decl, f) => decl === f || (decl.endsWith('/') && f.startsWith(decl)) || (decl.includes('*') && new RegExp('^' + decl.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(f))
/** changed: [{filename, previous_filename?, status, additions, deletions, patch?}] */
export function scopeProblems(body, changed, exists = () => false) {
  const decl = declaredFiles(body)
  if (!decl.length) return ['변경 범위: 본문 `변경 파일:`에서 파일 경로를 읽지 못함 — 실제 변경 파일을 줄이나 쉼표로 적어야 함']
  const real = changed.filter((c) => !RECORD_SKIP.test(c.filename))
  const names = (c) => [c.filename, c.previous_filename].filter(Boolean)
  const out = []
  const undeclared = real.filter((c) => !names(c).some((n) => decl.some((d) => covers(d, n)))).map((c) => c.filename)
  if (undeclared.length) out.push(`변경 범위: 본문에 없는 파일을 바꿈(${undeclared.length}개) — ${undeclared.slice(0, 6).join(', ')}${undeclared.length > 6 ? ' …' : ''}. 범위를 넓히려면 본문 범위·변경 파일을 먼저 고쳐 알린다`)
  const all = changed.flatMap(names)
  // 본문에 적은 낱말이 저장소에 실제 있는 파일인데 이 PR이 바꾸지 않았다면 거짓 범위(없는 낱말·새 파일은 변경 목록 쪽에서 이미 대조)
  const phantom = decl.filter((d) => !d.endsWith('/') && !d.includes('*') && !all.includes(d) && !RECORD_SKIP.test(d) && exists(d))
  if (phantom.length) out.push(`변경 범위: 본문에 적었지만 실제로 바뀌지 않은 파일 — ${phantom.slice(0, 6).join(', ')}`)
  return out
}
const NEW_CHECKER = (c) => c.status === 'added' && (/^\.github\/workflows\/.+\.ya?ml$/.test(c.filename) || (/^scripts\/(?:[^/]+\/)*[^/]*(?:check|audit|verify|guard|gate|inspect)[^/]*\.m?[jt]s$/.test(c.filename) && !/\.test\.m?[jt]s$/.test(c.filename)))
/** 지운 것/합친 것 칸을 실제 변경과 대조한다. */
export function mergeLineProblems(body, changed) {
  const v = fieldOf(body, '지운 것\\/합친 것')
  if (v === null || !v.trim()) return ['지운 것/합친 것: 칸 없음(없으면 "없음 — 이유")']
  const real = changed.filter((c) => !RECORD_SKIP.test(c.filename))
  const deleted = real.reduce((n, c) => n + (c.status === 'removed' ? Math.max(c.deletions, 1) : c.deletions || 0), 0)
  const none = /^없음(?:$|[\s—(,.:-])/.test(v.trim())
  const out = []
  const newCheckers = real.filter(NEW_CHECKER).map((c) => c.filename)
  if (none) {
    const reason = v.trim().replace(/^없음[\s—\-:(,.]*/, '').replace(/\s+/g, '')
    if (reason.length < 6) out.push('지운 것/합친 것: "없음"에 이유가 없음(없음 — 이유)')
    // 새 검사기·워크플로를 더하는데 기존 어떤 것과 비교했는지(파일 경로나 #번호)가 없으면 '없음'을 인정하지 않는다
    if (newCheckers.length && !(/[\w.-]+\/[\w./-]+/.test(v) || /#\d+/.test(v))) out.push(`지운 것/합친 것: 새 검사기·워크플로(${newCheckers.slice(0, 3).join(', ')})를 더하는데 기존 어떤 검사와 비교했는지(파일 경로나 #번호) 없이 "없음"`)
  } else if (deleted < 1) out.push('지운 것/합친 것: 지우거나 합쳤다고 적었지만 실제 변경에 삭제된 줄·파일이 없음(추가만 있음)')
  return out
}
/** 공고 번호·id 비교 같은 개별 예외를 코드에 더하는 줄(CLAUDE.md 우선 원칙 8: 공고 번호 예외 금지). 시험·자료·문서는 제외.
 *  덧대기 관리(결정 0008): 예외는 단일 관리 영역(정책 색인의 exceptions 등록부)에 등록번호·원인·적용 범위·삭제 조건·근거로 등록하고,
 *  PR 본문 `- 예외 근거: EX-NNN`으로 그 번호를 적어야 한다(적용 범위가 바뀐 파일을 덮어야 함). 코드에 예외를 넣는 것 자체는 approval-gate가 대표 승인으로 판정한다. */
export function exceptionProblems(body, changed, registry = null) {
  const hits = []
  for (const c of changed) {
    if (!exceptionCodeFile(c.filename) || !c.patch) continue
    for (const line of c.patch.split('\n')) {
      if (!line.startsWith('+') || line.startsWith('+++')) continue
      if (isExceptionLine(line.slice(1).trim(), c.filename)) { hits.push({ file: c.filename, text: line.slice(1).trim() }); break }
    }
  }
  if (!hits.length) return []
  const ids = [...String(fieldOf(body, '예외 근거') ?? '').matchAll(/EX-\d{3}/g)].map((m) => m[0])
  const regErrors = registry ? exceptionRegistryProblems(registry, { exists: () => true }) : ['예외 등록부(정책 색인)를 읽지 못함']
  const uncovered = hits.filter((h) => !registry || !exceptionsCovering(registry, ids, h.file).length)
  if (ids.length && !uncovered.length && !regErrors.length) return []
  const where = (uncovered.length ? uncovered : hits).slice(0, 3).map((h) => `${h.file}: ${h.text.slice(0, 80)}`).join(' | ')
  return [`예외 코드(공고 번호·id 비교)를 더함 — 결정 0008: 단일 관리 영역(policy/repository-policies.json exceptions)에 등록번호·원인·적용 범위·삭제 조건·근거로 등록하고 본문에 \`- 예외 근거: EX-NNN\`을 적어야 함(적용 범위가 이 파일을 덮어야 함): ${where}${regErrors.length ? ' / 등록부 오류: ' + regErrors.slice(0, 2).join('; ') : ''}`]
}
/** 검토 필요(자동 판정 불가 — 빨간불 아님, Lee 2026-12-03): 회사·직종·지역 값을 글자 그대로 비교하는 줄. 등록부(EX) 근거가 그 파일을 덮으면 표시하지 않는다.
 *  병합은 approval-gate가 같은 검출기(isNameExceptionLine)로 대표 확인에 넘긴다. */
export function nameExceptionNotes(body, changed, registry = null) {
  const ids = [...String(fieldOf(body, '예외 근거') ?? '').matchAll(/EX-\d{3}/g)].map((m) => m[0])
  const out = []
  for (const c of changed) {
    if (!exceptionCodeFile(c.filename) || !/\.(?:[mc]?[jt]sx?|py)$/.test(c.filename)) continue
    const hit = addedLines(c.patch).find((t) => isNameExceptionLine(t))
    if (hit && !(registry && exceptionsCovering(registry, ids, c.filename).length)) out.push(`${c.filename}: 회사·직종·지역 값 비교 — 공통 규칙이면 정책 자료(policy/)로, 예외면 등록부 EX 번호로(결정 0008): ${hit.slice(0, 80)}`)
  }
  return out
}

// ---- 기존 코드 복제·공통 엔진 우회 (Lee 2026-12-03 #1380 보완 3·5) ------------------------------------------------
// 덧붙인 줄이 저장소의 다른 코드(이 PR이 더한 줄 제외)를 연속으로 그대로 옮긴 것이면 중복 구현이다. 옮기기(원본을 지움)는 원본이 사라져 걸리지 않는다.
const COPY_FILE = (f) => exceptionCodeFile(f) && /\.(?:[mc]?[jt]sx?|py)$/.test(f) && !/\.d\.[cm]?ts$/.test(f)  // 코드만(SQL·워크플로의 공통 틀은 복제 대상 아님)
const sig = (t) => { const v = String(t).trim().replace(/\s+/g, ' '); return v.length >= 12 && !/^(?:\/\/|#|\*|\/\*|import\b|from\b|export\s*\{|[)\]}]+[;,]?$)/.test(v) ? v : '' }
/** patch의 덧붙인 줄 번호(새 파일 기준, 1부터). */
export function addedLineNumbers(patch) {
  const out = new Set(); let n = 0
  for (const l of String(patch ?? '').split('\n')) {
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(l)
    if (h) { n = Number(h[1]); continue }
    if (l.startsWith('+') && !l.startsWith('+++')) { out.add(n); n++ } else if (!l.startsWith('-') && !l.startsWith('\\')) n++
  }
  return out
}
export const COPY_BLOCK_LINES = 6, COPY_BLOCK_CHARS = 240
/** errors: 다른 코드 6줄(240자) 이상을 연속 그대로 복제 → 차단. reviews: 새 함수의 본문 전체가 기존 함수 본문과 같음(짧은 복제) → 검토 필요. */
export function copyProblems(changed, repo) {
  const added = new Map(changed.filter((c) => COPY_FILE(c.filename)).map((c) => [c.filename, addedLineNumbers(c.patch)]))
  const seq = new Map()  // 파일 → [{n, t}] 의미 있는 줄만
  for (const [f, src] of repo) {
    if (!COPY_FILE(f)) continue
    seq.set(f, String(src).split('\n').map((t, i) => ({ n: i + 1, t: sig(t) })).filter((x) => x.t))
  }
  const index = new Map()  // 줄 → [[파일, 순번]] (이 PR이 더한 줄은 원본에서 뺀다)
  for (const [f, xs] of seq) xs.forEach((x, k) => { if (added.get(f)?.has(x.n)) return; const a = index.get(x.t) ?? []; a.push([f, k]); index.set(x.t, a) })
  const errors = [], reviews = []
  for (const [f, nums] of added) {
    const xs = (seq.get(f) ?? []).map((x, k) => ({ ...x, k })).filter((x) => nums.has(x.n))
    let prev = new Map(), best = { len: 0, chars: 0, src: '', at: 0 }
    const runEnd = new Map()  // 덧붙인 줄 순번 k → 그 줄에서 끝나는 가장 긴 연속 복제 길이
    for (let i = 0; i < xs.length; i++) {
      const contiguous = i > 0 && xs[i - 1].k === xs[i].k - 1
      const cur = new Map()
      for (const [g, j] of index.get(xs[i].t) ?? []) {
        const p = contiguous ? prev.get(`${g}:${j - 1}`) : undefined
        const run = p ? { len: p.len + 1, chars: p.chars + xs[i].t.length } : { len: 1, chars: xs[i].t.length }
        cur.set(`${g}:${j}`, run)
        if (run.len > best.len || (run.len === best.len && run.chars > best.chars)) best = { ...run, src: g, at: xs[i].n }
        runEnd.set(xs[i].k, Math.max(runEnd.get(xs[i].k) ?? 0, run.len))
      }
      prev = cur
    }
    if (best.len >= COPY_BLOCK_LINES && best.chars >= COPY_BLOCK_CHARS) { errors.push(`기존 코드 복제(중복 구현): ${f} ${best.at}행 근처 ${best.len}줄이 ${best.src}와 같음 — 기존 함수를 가져다 쓰거나 한 곳으로 합친다(우선 원칙 8·9)`); continue }
    // 새로 더한 함수의 본문(머리 다음 줄부터 다음 머리 전까지)이 모두 기존 코드와 연속 일치하면 짧은 복제 — 자동 판정 불가라 검토 필요
    const HEAD = /^(?:async\s+)?def\s+\w+|^(?:export\s+)?(?:async\s+)?function\s+\w+|^(?:export\s+)?const\s+\w+\s*=\s*(?:async\s*)?\(/
    for (let i = 0; i < xs.length; i++) {
      if (!HEAD.test(xs[i].t)) continue
      let j = i + 1
      while (j < xs.length && xs[j].k === xs[j - 1].k + 1 && !HEAD.test(xs[j].t)) j++
      const body = xs.slice(i + 1, j)
      const chars = body.reduce((a, x) => a + x.t.length, 0)
      if (body.length && chars >= 40 && (runEnd.get(body.at(-1).k) ?? 0) >= body.length) reviews.push(`${f} ${xs[i].n}행: 새 함수 본문이 기존 코드와 같음 — 같은 일을 하는 기존 함수를 쓸 수 있는지 확인(중복 함수 의심): ${xs[i].t.slice(0, 60)}`)
    }
  }
  return { errors, reviews }
}
// 공통 엔진 우회 의심: 판독 함수(parse·read·extract·detect·normalize·resolve·guess·infer + 급여·주소·회사·직업·전화·지역·위치)를
// 그 영역 판독 함수가 이미 있는 파일 밖에 새로 만들면 검토 필요(같은 판독을 따로 두는 별도 경로). 영역의 첫 함수는 표시하지 않는다.
const ENGINE_DEF = /^(?:export\s+)?(?:async\s+)?(?:function\s+|def\s+|const\s+)_?((?:parse|read|extract|detect|normalize|resolve|guess|infer)\w*?(salary|luong|address|addr|company|employer|occupation|phone|contact|province|district|ward|location|coord))/i
const engineDomain = (d) => ({ luong: 'salary', addr: 'address', employer: 'company', contact: 'phone', district: 'province', ward: 'province', coord: 'location' }[d.toLowerCase()] ?? d.toLowerCase())
export function engineBypassNotes(changed, repo) {
  const added = new Map(changed.filter((c) => COPY_FILE(c.filename)).map((c) => [c.filename, addedLineNumbers(c.patch)]))
  const owners = new Map(), mine = []
  for (const [f, src] of repo) {
    if (!COPY_FILE(f)) continue
    String(src).split('\n').forEach((t, i) => {
      const m = ENGINE_DEF.exec(t.trim()); if (!m) return
      const d = engineDomain(m[2])
      if (added.get(f)?.has(i + 1)) mine.push({ f, n: i + 1, name: m[1], d })
      else { const s = owners.get(d) ?? new Set(); s.add(f); owners.set(d, s) }
    })
  }
  return mine.filter((x) => owners.get(x.d)?.size && !owners.get(x.d).has(x.f))
    .map((x) => `${x.f} ${x.n}행 ${x.name}: '${x.d}' 판독은 ${[...owners.get(x.d)].slice(0, 3).join(', ')}에 이미 있음 — 공통 엔진 우회(별도 처리 경로)인지 확인`)
}
/** 같은 파일을 최근 14일 안에 '고침' 제목 PR이 3번 이상 바꿨으면 구조 변경 검토 대상으로 표시한다(차단 아님). */
export function repeatedFiles(fixCounts, files) {
  return files.filter((f) => !isTestOrData(f) && (fixCounts[f] ?? 0) >= 3).map((f) => ({ file: f, count: fixCounts[f] }))
}

if (process.argv[1]?.endsWith('check-pr-ready.mjs')) {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
  const pr = event.pull_request
  if (!pr || pr.draft) {
    console.log('Draft/master: READY 근거 검사는 생략, 코드 검사는 유지')
    process.exit(0)
  }
  // 설명란은 실행 때의 최신 글로 본다(다시 돌리기·봇 수정 뒤 이벤트 글이 옛 글일 수 있음, #648). 못 읽으면 이벤트 글.
  let body = pr.body || ''
  try {
    if (process.env.GH_TOKEN) body = execFileSync('gh', ['api', `repos/${process.env.GITHUB_REPOSITORY}/pulls/${pr.number}`, '--jq', '.body // ""'], { encoding: 'utf8' }).replace(/\n$/, '')
  } catch (e) { console.log('::warning::최신 PR 설명을 못 읽어 이벤트 글로 검사: ' + String(e.message).split('\n')[0]) }
  // 옛 SHA 이후 커밋이 모두 봇 커밋인지 — GitHub이 계정으로 연결한 작성자(login)로 본다(git 이름은 아무나 쓸 수 있음).
  let prCommits = []
  try {
    if (process.env.GH_TOKEN) prCommits = execFileSync('gh', ['api', `repos/${process.env.GITHUB_REPOSITORY}/pulls/${pr.number}/commits?per_page=100`, '--paginate', '--jq', '.[] | {sha, login: .author.login} | @json'], { encoding: 'utf8' }).split('\n').filter(Boolean).map(l => JSON.parse(l))
  } catch (e) { console.log('::warning::PR 커밋 목록을 못 읽음: ' + String(e.message).split('\n')[0]) }
  const botOnlySince = (sha) => {
    const i = prCommits.findIndex(c => c.sha.toLowerCase() === sha.toLowerCase())
    const after = i < 0 ? [] : prCommits.slice(i + 1)
    return after.length > 0 && after.every(c => c.login === 'claude[bot]') && after.at(-1).sha === pr.head.sha
  }
  const errors = checkCompletion(body, pr.head?.sha, botOnlySince)
  errors.push(...photoProcessPrProblems(body, changedPhotoPayloads(event)))
  // 작업 그룹 연결(Lee 2026-12-04 「프로세스 통합 및 강제화」 잔여 결함): 열린 작업 그룹이 있는데 PR 본문에 연결 줄(`- 작업 그룹: #N`·Closes/Refs #N)도 `- 작업 그룹: 없음`도 없으면 막는다 — 소속 PR이 줄을 빼먹으면 병합 때 그룹 기록·다음 항목 재개가 이어지지 않는다.
  // 봇 PR(dependabot 등, claude[bot] 제외)은 요구하지 않는다. 그룹 목록을 못 읽으면 막지 않고 알린다(조회 실패는 위험 판정이 아님).
  try {
    if (!(pr.user?.type === 'Bot' && pr.user?.login !== 'claude[bot]')) errors.push(...groupLinkProblems(body, ghApiJson('issues?labels=work-group&state=open&per_page=100').filter((i) => !i.pull_request)))
  } catch (e) { console.log('::warning::열린 작업 그룹 목록을 못 읽어 그룹 연결 확인을 건너뜀: ' + String(e.message).split('\n')[0]) }
  // 확인한 기록(#666): 목록은 검사가 GitHub에서 직접 찾는다. 못 읽으면 통과시키지 않는다(우회 방지).
  try {
    const api = ghApiJson
    const changed = execFileSync('gh', ['api', `repos/${process.env.GITHUB_REPOSITORY}/pulls/${pr.number}/files?per_page=100`, '--paginate', '--jq', '.[] | {filename, previous_filename, status, additions, deletions, patch} | @json'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }).split('\n').filter(Boolean).map((l) => JSON.parse(l))
    const files = changed.map((c) => c.filename)
    const stats = { fixCounts: {} }
    const required = recentPrsFor({ files, self: pr.number, api, stats })
    // R3: 변경 범위·지운 것/합친 것·공고 번호 예외 대조, 반복 수정 표시
    let registry = null
    try { registry = loadRegistry() } catch { /* 못 읽으면 예외 근거를 인정하지 않음(닫힌 실패) */ }
    errors.push(...scopeProblems(body, changed, (p) => { try { return statSync(p).isFile() } catch { return false } }), ...mergeLineProblems(body, changed), ...exceptionProblems(body, changed, registry))
    // 덧대기 보완(Lee 2026-12-03 #1380): 기존 코드 복제는 차단, 자동 판정이 안 되는 것(회사·직종·지역 값 비교·짧은 함수 복제·공통 엔진 우회 의심)은 '검토 필요'로 표시만
    const repo = new Map()
    for (const f of execFileSync('git', ['ls-files'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n').filter(Boolean)) {
      try { if (exceptionCodeFile(f) && /\.(?:[mc]?[jt]sx?|py)$/.test(f) && statSync(f).size < 400_000) repo.set(f, readFileSync(f, 'utf8')) } catch { /* 지운 파일 */ }
    }
    const copy = copyProblems(changed, repo)
    errors.push(...copy.errors)
    const reviews = [...nameExceptionNotes(body, changed, registry), ...copy.reviews, ...engineBypassNotes(changed, repo)]
    for (const r of reviews) console.log('::warning::검토 필요(자동 판정 불가): ' + r)
    if (reviews.length && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### 검토 필요(자동 판정 불가 — 차단 아님, 결정 0008)\n${reviews.map((r) => `- ${r}`).join('\n')}\n`)
    const repeated = repeatedFiles(stats.fixCounts, files)
    for (const r of repeated) console.log(`::warning::구조 변경 검토 필요: ${r.file}을(를) 최근 14일 '고침' PR ${r.count}건이 바꿨다 — 예외를 더하기 전에 방법을 바꾸는 안(무엇을 지우고 바꿀지·잃는 것)을 PR 댓글로 남긴다(CLAUDE.md 우선 원칙 8)`)
    if (repeated.length && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### 구조 변경 검토 필요\n${repeated.map((r) => `- ${r.file}: 최근 14일 고침 PR ${r.count}건`).join('\n')}\n`)
    if (required.length) console.log('확인한 기록 대상: ' + required.map((r) => `#${r.num}(${r.why})`).join(', '))
    errors.push(...recordProblems(body, required))
  } catch (e) { errors.push(`${RECORD_HEADING}: 최근·진행 중 PR 목록을 못 읽음 — ${String(e.message).split('\n')[0]}`) }
  for (const error of errors) console.error('::error::' + error)
  if (errors.length) process.exit(1)
  console.log('READY 근거 형식 확인; 실제 테스트 성공 여부는 필수 CI에서 별도 판정')
}
