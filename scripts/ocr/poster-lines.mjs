// 포스터에만 있는 내용을 상세요강에 넣기(대표 2026-12-31 "포스터 내용을 보고 그 내용을 하나하나 상세 요강에 넣을 줄 알았더만").
// 글이 있는 공고도 AI가 포스터 글자를 읽어 글에 없는 채용 내용 줄만 고른다 — 로고·구호·홍보·회사 이름·연락처·주소 조각과 이미 글에 있는 내용은 고르지 않는다(2026-11-04 '포스터 조각을 넣지 않음'의 까닭 #5437).
// 막는 것은 하나: 고른 줄은 포스터 글자 그대로여야 인정(지어낸 줄·고쳐 쓴 줄 버림). 칸 나누기·중복 거르기는 기존 상세요강 만들기(jobDescriptionBuild)가 그대로 한다.
// 받는 곳(api/_lib/intake-finish.mjs)과 등록 뒤 보충(detail-fill.mjs)이 같이 쓴다. 결과는 ocr_check.detail_fill.poster에 남겨 같은 글·같은 포스터는 다시 묻지 않는다.
import { createHash } from 'node:crypto'
import { askJSON, READ_MAX_TOKENS } from './ai-ask.mjs'

export const POSTER_LINES_VERSION = 'poster-lines-20261231'
const s = (v) => String(v ?? '')

export const POSTER_LINES_PROMPT = (post, poster) => `A Vietnamese job advertisement has a post text and a poster image whose text was read by a machine.
Pick the poster lines that tell an applicant something about the job that the post text does not already say.
Rules:
- Copy each line exactly as it is written in the poster text. Do not translate, correct, shorten, join or rewrite. Keep the poster order.
- Pick: positions being hired, number to hire, duties, requirements, pay, allowances and bonuses, working hours and days, benefits, documents, interview and application steps.
- When you pick lines that stand under a poster heading (e.g. "Yêu cầu:", "Quyền lợi"), also pick that heading line.
- Do not pick: anything the post text already says, even in other words; logos, slogans, greetings and calls to apply; the company name alone; phone numbers, Zalo, email, web pages, contact names; addresses and place names; broken or unreadable pieces.
- If the poster adds nothing, answer an empty list.
Answer only JSON: {"lines": ["<exact poster line>", ...]}

Post text:
"""
${post}
"""

Poster text:
"""
${poster}
"""`

const fold = (v) => s(v).normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()

/** AI 한 번 → 포스터 글자 대조. 오류(열쇠 없음·HTTP·잘림·JSON 깨짐)는 그대로 던진다 — '없음'으로 세지 않는다. */
export async function readPosterLinesByAi({ text, poster }, ask = (p) => askJSON(p, { maxTokens: READ_MAX_TOKENS, strict: true })) {
  const a = await ask(POSTER_LINES_PROMPT(s(text).slice(0, 20000), s(poster).slice(0, 20000)))
  if (!a || !Array.isArray(a.lines) || a.lines.some((x) => typeof x !== 'string')) throw new Error('bad_answer')
  const inPoster = fold(poster)
  return [...new Map(a.lines.map((x) => x.trim()).filter((x) => x && inPoster.includes(fold(x))).map((x) => [fold(x), x])).values()]
}

/** 같은 글·같은 포스터인가(지문). SQL 식과 같다. */
export const posterHash = (source_text, ocr_text) => createHash('md5').update(`${POSTER_LINES_VERSION}|${s(source_text)}|${s(ocr_text)}`).digest('hex')
/** 포스터 줄을 아직 고르지 않은(또는 글·포스터가 바뀐) 공고 조건(SQL, 별칭 a). 글과 포스터 글자가 둘 다 있는 공고만 — 포스터 없는 공고는 대상이 아니다. */
export const needsPosterSql = (a) => `(coalesce(${a}.source_text, '') ~ '\\S' and ${a}.ocr_check->>'reader' = 'ai-v1' and coalesce(${a}.ocr_text, '') ~ '\\S'
    and (${a}.ocr_check->'detail_fill'->'poster'->>'hash') is distinct from md5('${POSTER_LINES_VERSION}|' || ${a}.source_text || '|' || ${a}.ocr_text))`

/** 상세요강 만들기에 넘기는 원문 묶음. 고른 줄은 'poster_lines'로 넣고, 나머지 포스터 글자는 예전처럼 대조에만 쓴다('ocr_text' — 만들기가 뺀 줄로 기록). */
export function posterSources(source_text, ocr_text, lines = []) {
  const picked = new Set(lines.map(fold))
  const rest = s(ocr_text).split(/\r?\n/).filter((line) => !picked.has(fold(line))).join('\n')
  return [{ name: 'source_text', text: source_text }, ...(lines.length ? [{ name: 'poster_lines', text: lines.join('\n') }] : []), { name: 'ocr_text', text: rest || null }]
}

/** 저장된 기록으로 다시 쓸지, 새로 읽을지. 새로 읽지 못하면(장애·상한) 지난번 고른 줄 가운데 지금 포스터에도 있는 줄을 그대로 쓰고 기록은 바꾸지 않는다 — 다음 실행이 다시 묻는다. */
export async function posterLinesFor({ source_text, ocr_text, saved = null }, read = readPosterLinesByAi) {
  if (!s(source_text).trim() || !s(ocr_text).trim()) return null
  const hash = posterHash(source_text, ocr_text)
  if (saved?.hash === hash && Array.isArray(saved.lines)) return saved
  try { return { hash, lines: await read({ text: source_text, poster: ocr_text }) } } catch (error) {
    const now = fold(ocr_text)
    return { ...(saved?.hash ? { hash: saved.hash } : {}), lines: (saved?.lines ?? []).filter((line) => now.includes(fold(line))), error }
  }
}
