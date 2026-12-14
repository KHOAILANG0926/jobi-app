// 직업분류 AI 읽기(Lee 2026-12-09 "신규 직업분류는 AI가 직무명과 실제 업무를 읽고 판단한다") — 받는 곳(api/intake — src/lib/intakeEngine.ts)이
// 위치 확인 뒤, 코드가 아직 없는 새 공고에만 부른다. 회사 이름 AI 읽기(read-company-ai.mjs)와 같은 틀: 공용 호출(ai-ask.mjs)·답이 원문 글자 그대로 있어야 인정.
// 키워드 규칙은 쓰지 않는다(AI 판단을 규칙이 바꾸지 않음). 시스템 검증은 둘뿐: ① occupation_master(공식 목록)에 있는 코드 ② 근거 구절이 원문에 실제로 있음
// (DB 공개 게이트 job_occupation_publish_reason과 같은 기준). 업무와 코드의 뜻이 맞는지는 시험·실제 공고 사례로 본다(별도 의미 검증 AI 없음).
// 공식 목록이 1,500건이라 한 번에 못 주므로 두 번 묻는다: ① 2단계 큰 묶음(48개) 하나 고르기 ② 그 묶음 안 3~5단계 코드 하나 고르기.
// 입력(stdin JSON): {"title","text"}. 출력(stdout JSON): {"code","evidence","reason","calls","ms","tokens_in","tokens_out"} — code가 ''이면 분류 불가(reason: ai_none | ai_invalid_code | ai_not_in_source).
// 오류(열쇠 없음·HTTP·잘림·JSON 깨짐)면 판정하지 않고 종료 코드 1 → 입구는 '지금 확인 못 함'으로 보류(복구 뒤 다시 판정). 오류를 '분류 불가'로 세지 않는다.
// 실행: node --experimental-strip-types --import ./scripts/ts-extensionless-register.mjs scripts/ocr/read-occupation-ai.mjs < input.json
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { askJSON, READ_MAX_TOKENS } from './ai-ask.mjs'
import { PHOTO_CLASS_PROMPT, checkPhotoClass } from '../../src/lib/photoClass.mjs'

// 목록은 파일 읽기가 아니라 가져오기로 둔다 — 서버 묶음(dist/api-lib, 받는 곳 #1503)에도 같은 목록이 함께 들어가게.
import CODES from '../../data/occupations/34-2020/occupation_codes.json' with { type: 'json' }
const BY_CODE = new Map(CODES.map((c) => [c.code, c]))
const GROUPS = CODES.filter((c) => c.level === 2)

const list = (rows) => rows.map((c) => `${c.code} | ${c.name_vi}`).join('\n')
const POST = (title, text) => `Title: ${title}\n\n${text}`

export const GROUP_PROMPT = (title, text) => `Read the Vietnamese job post below. Decide what work the hired person will actually do (the real duties, not the company or the industry park),
then choose the ONE group of the official Vietnamese occupation list (QĐ 34/2020/QĐ-TTg) that contains that work.
Groups:
${list(GROUPS)}
Answer only JSON: {"group": "<code from the list>"} or {"group": null} if the post does not say what work is done.

Post:
"""
${POST(title, text)}
"""`

export const CODE_PROMPT = (title, text, group) => `Read the Vietnamese job post below. Decide what work the hired person will actually do, then choose the ONE most specific code that fits that work from this official list.
Codes:
${list(CODES.filter((c) => c.code.startsWith(group) && c.level >= 3))}
Rules:
- Judge by the real duties written in the post, not by a single word. A word like a job title can mean something else; the duties decide.
- "evidence" must be a short phrase (job title or duty) copied exactly, character for character, from the post text. Do not translate or correct it.
- Answer {"code": null, "evidence": null} if no code in the list fits the work written in the post.
${PHOTO_CLASS_PROMPT}
Answer only JSON: {"code": "<code from the list>", "evidence": "<exact phrase from the post>", "env": "<env or null>", "product": "<product or null>", "class_evidence": "<exact phrase or null>"}

Post:
"""
${POST(title, text)}
"""`

export const PHOTO_CLASS_ONLY_PROMPT = (title, text) => `Read the Vietnamese job post below.
${PHOTO_CLASS_PROMPT}
Answer only JSON: {"env": "<env or null>", "product": "<product or null>", "class_evidence": "<exact phrase or null>"}

Post:
"""
${POST(title, text)}
"""`

const fold = (s) => String(s ?? '').normalize('NFC').trim().toLowerCase()

/** AI 두 번 → 공식 목록·원문 대조. ask는 시험에서 바꿔 넣는다. 오류는 그대로 던진다(판정하지 않음). */
export async function readOccupationByAi({ title, text }, ask = (p, o) => askJSON(p, { maxTokens: READ_MAX_TOKENS, strict: true, ...o })) {
  const src = String(text ?? '').slice(0, 20000)
  const head = String(title ?? '').slice(0, 300)
  const stat = { calls: 0, tokens_in: 0, tokens_out: 0 }
  const call = async (prompt) => {
    stat.calls++
    return ask(prompt, { onUsage: (u) => { stat.tokens_in += u.input_tokens || 0; stat.tokens_out += u.output_tokens || 0 } })
  }
  let photo_class
  const none = (reason) => ({ code: '', evidence: '', reason, ...(photo_class ? { photo_class } : {}), ...stat })
  const g = (await call(GROUP_PROMPT(head, src)))?.group
  if (g === null || g === undefined) return none('ai_none')
  if (typeof g !== 'string') throw new Error('bad_answer')
  if (!GROUPS.some((x) => x.code === g)) return none('ai_invalid_code')
  const a = await call(CODE_PROMPT(head, src, g))
  const code = a?.code, evidence = a?.evidence
  photo_class = checkPhotoClass(a, src)                                        // 같은 호출에서 근무환경·생산 제품도 받는다(추가 호출 없음) — 근거가 원문에 없으면 미확인
  if (code === null || code === undefined) return none('ai_none')
  if (typeof code !== 'string' || (evidence !== null && evidence !== undefined && typeof evidence !== 'string')) throw new Error('bad_answer')
  if (!BY_CODE.has(code)) return none('ai_invalid_code')                       // ① 공식 목록(occupation_master)에 있는 코드
  const ev = String(evidence ?? '').trim()
  if (!ev || !fold(src).includes(fold(ev))) return none('ai_not_in_source')    // ② 근거 구절이 원문에 실제로 있음(DB 게이트와 같은 기준)
  const exact = src.normalize('NFC')
  const at = fold(exact).indexOf(fold(ev))
  return { code, evidence: exact.slice(at, at + ev.normalize('NFC').length), reason: 'ok', photo_class, ...stat } // 근거는 원문 글자 그대로 잘라 낸다
}

/** 사진 분류만 AI 한 번(직업코드는 이미 있는 공고 — 기존 공고 채우기·코드가 먼저 들어온 등록 경로). 오류는 던진다(분류하지 않음). */
export async function readPhotoClassByAi({ title, text }, ask = (p, o) => askJSON(p, { maxTokens: READ_MAX_TOKENS, strict: true, ...o })) {
  const src = String(text ?? '').slice(0, 20000)
  const stat = { calls: 1, tokens_in: 0, tokens_out: 0 }
  const a = await ask(PHOTO_CLASS_ONLY_PROMPT(String(title ?? '').slice(0, 300), src), { onUsage: (u) => { stat.tokens_in += u.input_tokens || 0; stat.tokens_out += u.output_tokens || 0 } })
  if (!a || typeof a !== 'object') throw new Error('bad_answer')
  return { photo_class: checkPhotoClass(a, src), ...stat }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const input = JSON.parse(readFileSync(0, 'utf8'))
    const t0 = Date.now()
    const out = await readOccupationByAi(input)
    process.stdout.write(JSON.stringify({ ...out, ms: Date.now() - t0 }))
  } catch (e) {
    // 원문·열쇠는 출력하지 않는다. 오류 종류만.
    console.error('occupation_ai_unavailable', String(e?.message ?? '').slice(0, 80))
    process.exit(1)
  }
}
