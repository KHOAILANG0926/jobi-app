// 포스터가 있는 공고의 상세요강 정리(대표 2026-12-31 "포스터 내용을 하나하나 상세 요강에", 같은 날 포스터 77장 전수 대조: 내용은 93% 들어갔으나 직무별 조건이 섞이고 로고·빈 제목이 남음).
// AI가 글(P번호)과 포스터 글자(I번호) 줄에 번호로만 답한다: 어느 줄을 이어 한 항목으로 할지·칸(01~07)·어느 직무의 것인지·로고/구호/빈 제목·글에 이미 있는 줄·면접 시간 줄.
//  → AI는 글자를 만들 수 없다(번호와 원문 글자 그대로의 직무 이름만). 글자는 여기서 원문 줄을 이어 붙이기만 한다.
// 글(P) 줄은 AI가 장식이라고 해도 숫자·채용 낱말이 있으면 버리지 않고 07에 남긴다(원문 빠짐 0, inspectReading.decorLine — 검사표도 같은 조건을 따로 확인).
// 받는 곳(api/_lib/intake-finish.mjs)과 등록 뒤 보충(detail-fill.mjs)이 같이 쓴다. 결과(plan)는 ocr_check.detail_fill.poster에 남겨 같은 글·같은 포스터는 다시 묻지 않는다.
import { createHash } from 'node:crypto'
import { askJSON } from './ai-ask.mjs'
import { FILL_HEADINGS } from '../../src/lib/jobDetailFill.ts'
import { lineKey } from '../../src/lib/aiClassifyGuard.ts'
import { isRoleHeading } from '../../src/lib/jobRolePresentation.ts'
import { headingOf } from '../../src/lib/jobDetailSections.ts'
import { decorLine } from '../../src/lib/inspectReading.ts'

export const POSTER_LINES_VERSION = 'poster-plan-20261231'
const SECTIONS = ['01', '02', '03', '04', '05', '06', '07']
const s = (v) => String(v ?? '')
const fold = (v) => s(v).normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()
const linesOf = (t) => s(t).split(/\r?\n/).map((l) => l.trim()).filter(Boolean)

const flat = (v) => fold(v).replace(/[^\p{L}\p{N}]+/gu, '')
const wordCounts = (t) => { const m = new Map(); for (const w of fold(t).match(/[\p{L}\p{N}]+/gu) ?? []) m.set(w, (m.get(w) ?? 0) + 1); return m }
/** 원문이 된 첫 사진 판독이 중간에 끊겼는가(2026-12-31 #9503·#9592: 직무가 통째로 빠짐). 다시 읽은 포스터 글자의 낱말 15% 이상이 원문에 없으면 끊긴 것(다시 읽은 글이 더 길 때만) —
 *  같은 사진을 두 번 읽은 글자 차이는 그보다 작다. 횟수까지 세므로 직무마다 같은 문구가 반복되는 표도 가려진다. */
export function firstReadCut(post, poster) {
  const have = wordCounts(post)
  let total = 0, extra = 0
  for (const [w, n] of wordCounts(poster)) { total += n; extra += Math.max(0, n - (have.get(w) ?? 0)) }
  return total > [...have.values()].reduce((a, n) => a + n, 0) && extra / total >= 0.15
}

/** 번호 붙인 줄. 원문이 이미 포스터 글자인 공고(사진만 있는 글)는 포스터를 한 번 더 넣지 않는다(같은 내용 두 벌).
 *  다만 첫 판독이 끊겼으면 다시 읽은 글자에서 원문에 없는 줄을 더하고, 끊긴 원문 줄은 온전한 줄로 대신한다. */
export function numbered(post, poster, fromPoster = false) {
  const P = linesOf(post).map((l, i) => [`P${i + 1}`, l]), I = linesOf(poster).map((l, i) => [`I${i + 1}`, l])
  if (!fromPoster) return new Map([...P, ...I])
  if (!firstReadCut(post, poster)) return new Map(P)
  const whole = I.map(([, l]) => flat(l)).filter(Boolean), had = new Set(P.map(([, l]) => flat(l)))
  return new Map([...P.filter(([, l]) => !whole.some((x) => x !== flat(l) && x.startsWith(flat(l)))), ...I.filter(([, l]) => !had.has(flat(l)))])
}

export const POSTER_PLAN_PROMPT = (rows) => `Below is a Vietnamese job advertisement as numbered lines. P lines are the post text, I lines are the text a machine read from its poster image.
Organize the lines for a job page. Answer with line numbers only; never rewrite text.
If the poster image is attached, use it to see which lines belong together: posters are often laid out in columns, boxes or tables, so a condition may be printed far from its position in the line list. Match each condition to the position it is printed under in the image.
- items: every piece of information an applicant needs, in reading order. "n" = the line numbers, in reading order and not necessarily adjacent, that together make ONE complete statement (a sentence broken over several poster lines, a label and its value, a table row, a position name and its own condition in brackets). Keep separate statements separate. If a condition is printed once for several positions, or under several positions in the image but listed only once, repeat its line number in each of those items.
  "s" = section: "01" duties and positions being hired (with number to hire), "02" requirements for the candidate, "03" working hours, days and employment type, "04" pay, allowances and bonuses, "05" benefits and work environment, "06" documents, interview, how and when to apply, start date, "07" anything else (addresses, contact, notes).
  "r" = the position this statement belongs to, as an index list into "roles". Use it whenever the ad hires two or more positions and the statement is only about some of them (its requirements, pay, number, workplace, bonus). Leave it out when the statement is for everyone or only one position is hired.
- roles: names of the positions being hired, copied exactly from the lines. Empty list if only one position is hired.
- decor: lines with no job information: logos, company name alone, slogans, greetings, "tuyển dụng" banners, headings or labels without a value, list numbers alone, buttons, unreadable pieces.
- same: I lines that only repeat what a P line or an earlier I line says. If an I line adds any detail (a number, a condition, a position, a bonus), it is an item, not same.
- I lines with only a phone number, contact name, email, web page or address go to decor.
- interview: line numbers whose clock times are interview or document-receiving times, not working hours.
Every line number must appear in items, decor or same. When unsure, use items.
Answer only JSON: {"roles": [], "items": [{"n": ["P1"], "s": "01", "r": [0]}], "decor": ["P2"], "same": ["I4"], "interview": ["P9"]}

${[...rows].map(([k, l]) => `${k}: ${l}`).join('\n')}`

const ids = (v, rows) => {
  if (v === undefined || v === null) return []
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string' && typeof x !== 'number')) throw new Error('bad_answer')
  return [...new Set(v.map(String))].filter((x) => rows.has(x))
}
/** AI 한 번 → 모양·원문 대조. 오류(열쇠 없음·HTTP·잘림·JSON 깨짐·줄을 많이 빠뜨린 답)는 던진다 — '없음'으로 세지 않는다. */
export async function readPosterPlanByAi({ text, poster, fromPoster = false, images = [] }, ask = (p) => askJSON(p, { maxTokens: 12000, strict: true })) {
  const rows = numbered(text, poster, fromPoster)
  const prompt = POSTER_PLAN_PROMPT(rows)
  // 사진도 같이 보여 준다: 좌우 두 단 포스터는 글자 줄 순서만으로는 어느 직무의 조건인지 알 수 없다(#8902). AI는 여전히 번호로만 답한다.
  const pics = images.filter((u) => /^https:\/\//.test(u)).slice(0, 8).map((url) => ({ type: 'image', source: { type: 'url', url } }))
  let a
  try { a = await ask(pics.length ? [...pics, { type: 'text', text: prompt }] : prompt) }
  catch (e) { if (!pics.length || !/HTTP 400\b/.test(String(e?.message))) throw e; a = await ask(prompt) }   // 사진 주소를 못 여는 경우만 글자로
  if (!a || !Array.isArray(a.items) || !Array.isArray(a.roles ?? [])) throw new Error('bad_answer')
  const all = fold([...rows.values()].join(' '))
  const roles = (a.roles ?? []).map((r) => (typeof r === 'string' && r.trim() && all.includes(fold(r)) ? r.trim() : null))   // 원문 글자 그대로인 직무 이름만
  const used = new Set()
  const items = a.items.flatMap((it) => {
    const n = ids(it?.n, rows)   // 같은 조건 줄을 여러 직무가 함께 쓸 수 있다
    if (n.length && n.every((x) => used.has(x))) return []
    if (!n.length || !SECTIONS.includes(it.s)) return []
    n.forEach((x) => used.add(x))
    const r = (Array.isArray(it.r) ? it.r : []).filter((i) => roles[i])
    return [{ n, s: it.s, ...(r.length ? { r } : {}) }]
  })
  const decor = ids(a.decor, rows).filter((x) => !used.has(x)), same = ids(a.same, rows).filter((x) => x.startsWith('I') && !used.has(x))
  const seen = new Set([...used, ...decor, ...same])
  if (seen.size < rows.size * 0.8 || (rows.size && !items.length)) throw new Error('lines_missing')   // 줄을 많이 빠뜨린 답은 믿지 않는다 — 다음 실행에 다시
  return { roles, items, decor, same, interview: ids((a.interview ?? []).map((x) => (/^\d+$/.test(x) && ![...rows.keys()].some((k) => k.startsWith('I')) ? `P${x}` : x)), rows) }
}

/** 같은 글·같은 포스터인가(지문). SQL 식과 같다. */
export const posterHash = (source_text, ocr_text) => createHash('md5').update(`${POSTER_LINES_VERSION}|${s(source_text)}|${s(ocr_text)}`).digest('hex')
/** 정리를 아직 하지 않은(또는 글·포스터가 바뀐) 공고 조건(SQL, 별칭 a). 글과 포스터 글자가 둘 다 있는 공고만 — 포스터 없는 공고는 대상이 아니다. */
export const needsPosterSql = (a) => `(coalesce(${a}.source_text, '') ~ '\\S' and ${a}.ocr_check->>'reader' = 'ai-v1' and coalesce(${a}.ocr_text, '') ~ '\\S'
    and (${a}.ocr_check->'detail_fill'->'poster'->>'hash') is distinct from md5('${POSTER_LINES_VERSION}|' || ${a}.source_text || '|' || ${a}.ocr_text))`

/** 저장된 정리를 다시 쓸지, 새로 읽을지. 못 읽으면(장애·상한) error만 돌려준다 — 기록이 없어 다음 실행이 다시 묻는다. */
export async function posterPlanFor({ source_text, ocr_text, saved = null, fromPoster = false, images = [] }, read = readPosterPlanByAi) {
  if (!s(source_text).trim() || !s(ocr_text).trim()) return null
  const hash = posterHash(source_text, ocr_text)
  if (saved?.hash === hash && saved.plan) return saved
  try { return { hash, plan: await read({ text: source_text, poster: ocr_text, fromPoster, images }) } } catch (error) { return { error } }
}

/** 상세요강 만들기 결과(built — 안내 줄·기록 모양은 그대로)를 정리한 배치로 바꾼다. 정리가 없으면 그대로.
 *  직무가 다른 줄은 줄마다 직무 이름을 앞에 적어 어느 직무의 조건인지 줄 하나만 봐도 알 수 있다. 관리자가 정한 칸(lineKinds 'lee')이 항상 먼저다. */
export function arrangePoster(built, plan, { source_text, ocr_text, fromPoster = false, lineKinds = {}, company = '' }) {
  if (!plan) return built
  let rows = numbered(source_text, ocr_text, fromPoster)
  if (plan.items.some((it) => it.n.some((k) => !rows.has(k)))) rows = numbered(source_text, '')   // 끊긴 판독을 다시 읽기 전에 정리해 둔 답 — 그때 번호(원문 줄만) 그대로
  const out = [], dropped = [], seen = new Set()
  // 모든 직무가 기존 직무 제목 모양일 때만 기존 묶음 표시(' — ')를 쓴다. 일부만 맞으면 상단이 '2 vị trí'처럼 직무 수를 틀리게 세므로(#9502) '직무: 내용' 한 줄로 둔다.
  const mark = plan.roles.length && plan.roles.every((r) => r && isRoleHeading(r)) ? ' — ' : ': '
  const put = (key, line, from, role) => {
    const lee = lineKinds[lineKey(line)]
    const shown = role && !fold(line).includes(fold(role)) ? `${role}${mark}${line}` : line
    if (seen.has(fold(shown))) { dropped.push({ line, reason: 'duplicate' }); return }
    seen.add(fold(shown))
    out.push({ key: lee?.by === 'lee' ? lee.section : key, line: shown, from, how: 'line', rule: 'poster_plan' })
  }
  for (const it of plan.items) put(it.s, it.n.map((k) => rows.get(k)).join(' '), it.n[0].startsWith('P') ? 'source_text' : 'poster_lines', (it.r ?? []).map((i) => plan.roles[i]).join(', '))
  const used = new Set(plan.items.flatMap((it) => it.n)), same = new Set(plan.same), decor = new Set(plan.decor)
  const digits = (v) => s(v).replace(/(\d)[.,\s](?=\d{3}(?!\d))/g, '$1').match(/\d+/g) ?? []
  const kept = new Set([...rows].filter(([k]) => used.has(k) || k.startsWith('P')).flatMap(([, l]) => digits(l)).map(Number))
  const newNumber = (line) => !/\d[\d .-]{7,}\d/.test(line) && digits(line).some((n) => !kept.has(Number(n)))
  for (const [k, line] of rows) {
    if (used.has(k)) continue
    if (same.has(k) && newNumber(line)) { put('07', line, 'poster_lines'); continue }   // 겹친다고 답했지만 다른 줄에 없는 숫자(금액·인원·시간)가 있으면 남긴다
    if (k.startsWith('I')) dropped.push({ line, reason: same.has(k) ? 'duplicate' : 'poster_decor' })
    else if (decor.has(k) && (decorLine(line) || headingOf(line) || fold(line) === fold(company))) dropped.push({ line, reason: 'poster_decor' })
    else put('07', line, 'source_text')
  }
  const annotations = built.annotations.filter((a) => a.key !== '01' || !out.some((l) => l.key === '01'))
  const all = [...out, ...annotations]
  const description = SECTIONS.filter((key) => all.some((l) => l.key === key)).map((key) => [FILL_HEADINGS[key], ...all.filter((l) => l.key === key).map((l) => l.line)].join('\n')).join('\n')
  return { ...built, description, lines: out, unclassified: [], dropped, annotations }
}

/** 근무시간 칸의 시간이 면접·서류 접수 시간 줄에만 있는가(#8876·#9594: 면접 9:00–16:00이 근무시간으로). 근무시간을 말하는 다른 줄에도 있으면 아니다. */
export function hoursAreInterview(hours, plan, { source_text, ocr_text, fromPoster = false }) {
  if (!plan?.interview?.length || !s(hours).trim()) return false
  const rows = numbered(source_text, ocr_text, fromPoster), iv = new Set(plan.interview)
  return s(hours).split(',').map(fold).filter(Boolean).every((h) => {
    const where = [...rows].filter(([, l]) => fold(l).includes(h)).map(([k]) => k)
    return where.length > 0 && where.every((k) => iv.has(k))
  })
}
