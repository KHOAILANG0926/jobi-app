// 직무별 급여 짝(대표 2026-12-26 "직무별 급여 추출 방식으로 진행 — 상세 상단에 급여가 표시되지 않는 문제"): 직무마다 급여가 달라 급여 칸이
// 'Theo vị trí — xem chi tiết' 문구뿐인 공고만, AI가 원문에서 직무와 급여를 짝지어 읽어 기존 급여 메모 칸(local_jobs.salary_note)에 '직무: 급여' 줄로 둔다.
// 급여 칸(salary)·상세요강·숫자 칸은 건드리지 않는다(목록·검색 필터가 읽는 칸). 새 DB 칸 없음.
// read-pay-time-ai.mjs(급여·시간 읽기)를 고치지 않고 파일을 나눈 이유: 그 파일이 바뀌면 기준 시각 이후 공고 전부의 급여를 다시 읽어 목록 급여까지 바뀐다(fill-scope.fillStamps).
import { createHash } from 'node:crypto'
import { askJSON, READ_MAX_TOKENS } from './ai-ask.mjs'
import { NO_LIMITS } from './ai-limits.mjs'
import { MULTI_ROLE_SALARY } from '../../src/lib/salaryReader.ts'
import { needsBonusRole, roleBonusLine } from '../../src/lib/jobQuyenLoi.ts'

export const ROLE_PAY_PROMPT = (post) => `Read the Vietnamese job post below as a whole. It hires for several jobs whose pay differs. For each job, find the pay that the post gives for that job.
Rules:
- One entry per job that has its own stated pay, in the order of the post. If one pay statement covers several jobs, give one entry whose role is the exact text naming those jobs.
- If the same job has a different pay for full-time and part-time (or for different levels), those are separate entries.
- role: the job name exactly as written in the post, as short as possible, keeping words that tell the entries apart (gender, full-time or part-time, level). Without list marks, numbering or a label such as "Vị trí tuyển:".
- pay: the wage or income amount of that job exactly as written, with its unit and pay period if the post writes them. Without a label such as "Lương:". Not allowances, bonuses or overtime.
- quote: one continuous piece copied exactly from the post, line breaks included, that contains both this role and this pay and shows that they belong together. As short as possible.
- Do not translate, correct, compute, convert, merge or guess anything. Leave out a job when the post does not state its pay. Use an empty list if the post does not give different pay for different jobs.
Answer only JSON: {"items": [{"role": "<exact text>", "pay": "<exact text>", "quote": "<exact text>"}]}

Post text:
"""
${post}
"""`

const fold = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()
const clean = (s) => String(s).normalize('NFC').replace(/\s+/g, ' ').trim()

/** AI 답 → 원문 대조. 직무·급여·둘을 잇는 구절이 모두 원문 글자 그대로이고, 구절 안에 급여가 다른 직무가 끼어 있지 않을 때만 짝으로 인정한다.
 *  하나라도 어긋나면 그 공고 전체를 쓰지 않는다(일부만 보여 주면 나머지 직무의 급여가 없는 것처럼 보임). 돌려줌: { items, reason }. */
export function checkRolePay(answer, source) {
  const list = answer?.items
  if (!Array.isArray(list) || list.some((x) => !x || ['role', 'pay', 'quote'].some((k) => typeof x[k] !== 'string' || !x[k].trim()))) throw new Error('bad_answer')
  const items = list.map((x) => ({ role: clean(x.role).replace(/\s*[:：]+$/, ''), pay: clean(x.pay), quote: clean(x.quote) }))
  if (items.length < 2) return { items: [], reason: 'not_by_role' }
  const post = fold(source)
  const no = (reason) => ({ items: [], reason })
  if (new Set(items.map((x) => fold(x.role))).size !== items.length) return no('same_role_twice')
  for (const x of items) {
    const [role, pay, quote] = [fold(x.role), fold(x.pay), fold(x.quote)]
    if (!/\d/.test(pay) || !/\p{L}/u.test(role) || role.length > 80 || pay.length > 120 || /[\n]/.test(x.role)) return no('bad_shape')
    if (!post.includes(role) || !post.includes(pay)) return no('not_in_source')
    if (!post.includes(quote) || !quote.includes(role) || !quote.includes(pay)) return no('pair_not_in_source')
    // 구절에서 이 직무 이름을 뺀 자리에 급여가 다른 직무의 이름이 있으면 어느 직무 급여인지 원문이 보여 주지 못한 것이다.
    const rest = quote.replace(role, ' ')
    if (items.some((o) => o !== x && fold(o.pay) !== pay && rest.includes(fold(o.role)))) return no('pair_crosses_role')
  }
  return { items: items.map(({ role, pay }) => ({ role, pay })), reason: 'ok' }
}

export async function readRolePayByAi(source, ask = (p) => askJSON(p, { maxTokens: READ_MAX_TOKENS, strict: true })) {
  const text = String(source ?? '').slice(0, 20000)
  return checkRolePay(await ask(ROLE_PAY_PROMPT(text)), text)
}

/** 급여 메모 칸에 넣는 글자: 한 줄에 '직무: 급여' 하나. */
export const rolePayNote = (items) => items.map((x) => `${x.role.replace(/\s*[:：]\s*/g, ' ')}: ${x.pay}`).join('\n')

const RULE = createHash('md5').update(ROLE_PAY_PROMPT('') + checkRolePay).digest('hex').slice(0, 8)
export const rolePayHash = (source) => createHash('md5').update(`${RULE}|${source ?? ''}`).digest('hex')

/** 대상: 급여 칸이 문구뿐이고 급여 메모가 빈 공고(이미 올라간 공고 포함, 대표 2026-12-26). 기준 틀 공고(KDA)·시험 공고는 뺀다. 원문·규칙이 같으면 다시 묻지 않는다(ocr_check.role_pay). */
export async function fillRolePay(client, { write, skipIds = [], notTest = 'true', read = readRolePayByAi, limits = NO_LIMITS, log = console.log } = {}) {
  const { rows } = await client.query(`
    select id, origin, active, source_text, images, ocr_check->'role_pay'->>'hash' as asked
    from public.local_jobs
    where salary = $1 and coalesce(btrim(salary_note), '') = '' and coalesce(source_text, '') <> '' and origin in ('crawler', 'admin')
      and id <> all($2::bigint[]) and ${notTest}
    order by active desc, id desc limit 300`, [MULTI_ROLE_SALARY, skipIds])
  const done = { target: rows.length, ok: 0, none: 0, failed: 0 }
  for (const job of rows) {
    const hash = rolePayHash(job.source_text)
    if (job.asked === hash || !(await limits.allow(job.id, 'role-pay', hash))) continue
    try {
      const { items, reason } = await read(job.source_text)
      const state = `#${job.id}${job.active ? '' : '(비공개)'}`
      if (items.length) { done.ok++; log(`${state} 직무별 급여 ${items.length}: ${items.map((x) => `${x.role} = ${x.pay}`).join(' | ')}`) }
      else { done.none++; log(`${state} 직무별 급여 짝 없음: ${reason}`) }
      if (!write) continue
      if (items.length) {
        const r = await client.query('select public.ingest_job($1::jsonb) as job_id', [JSON.stringify({
          channel: job.origin === 'crawler' ? 'crawler_other' : 'admin', job_id: job.id, refresh: true, update_fields: ['salary_note'],
          source_text: job.source_text, images: job.images ?? null, salary_note: rolePayNote(items) })])
        if (Number(r.rows[0]?.job_id) !== Number(job.id)) throw new Error('ingest_job returned wrong id')
      }
      await client.query('select public.job_judgment_write($1, $2::jsonb)', [job.id, JSON.stringify({ merge: { role_pay: { hash, reason, count: items.length } } })])
    } catch (e) { done.failed++; await limits.fail(job.id, 'role-pay', hash, e); log(`::warning::#${job.id} 직무별 급여 읽기 못 함: ${String(e?.message ?? '').slice(0, 120)}`) }
  }
  log(`직무별 급여${write ? '' : '(저장 없는 시험)'}: 대상 ${done.target} · 짝 맞음 ${done.ok} · 짝 없음 ${done.none} · 못 읽음 ${done.failed}`)
  return done
}

// 직무별 상여 짝(대표 2026-12-28 "짧게 바꾸기"): 같은 이름의 상여가 금액만 다르게 여러 번 나오는 글("Thưởng đủ 3 tháng" 6 triệu·9 triệu)만,
// 어느 직무 것인지 위와 같은 원문 대조(checkRolePay)로 읽어 같은 급여 메모 칸에 '직무: Thưởng …: 금액' 줄로 둔다. 상세 근무조건 수당 칸(roleBonusCell)만 읽는다.
// 짝을 못 지으면 직무 이름을 붙이지 않는다(추정 금지) — 화면은 총액만 짧게 보인다.
export const ROLE_BONUS_PROMPT = (post) => `Read the Vietnamese job post below as a whole. It hires for several jobs whose bonus differs. For each job, find the bonus that the post gives for that job.
Rules:
- One entry per job that has its own stated bonus, in the order of the post.
- role: the job name exactly as written in the post, as short as possible, without numbering, list marks or a label such as "Vị trí tuyển:".
- pay: the bonus name and its total amount exactly as written, copied as one continuous piece (for example "Thưởng chuyên cần: 500.000đ/tháng"). Leave out the monthly breakdown after the total.
- quote: one continuous piece copied exactly from the post, line breaks included, that contains both this role and this bonus and shows that they belong together. As short as possible.
- Do not translate, correct, compute, convert, merge or guess anything. Leave out a job when the post does not show which bonus is for it. Use an empty list if the post does not give different bonuses for different jobs.
Answer only JSON: {"items": [{"role": "<exact text>", "pay": "<exact text>", "quote": "<exact text>"}]}

Post text:
"""
${post}
"""`

/** 원문 대조를 통과하고, 화면이 직무별 상여 줄로 읽을 수 있을 때만 인정한다. */
export async function readRoleBonusByAi(source, ask = (p) => askJSON(p, { maxTokens: READ_MAX_TOKENS, strict: true })) {
  const text = String(source ?? '').slice(0, 20000)
  const { items, reason } = checkRolePay(await ask(ROLE_BONUS_PROMPT(text)), text)
  return items.length && !rolePayNote(items).split('\n').every(roleBonusLine) ? { items: [], reason: 'not_bonus' } : { items, reason }
}
/** 급여 메모에 상여 줄을 더한 글자(이미 있는 직무별 급여 줄은 그대로). */
export const withBonusNote = (note, items) => [String(note ?? '').trim(), rolePayNote(items)].filter(Boolean).join('\n')
const BONUS_RULE = createHash('md5').update(ROLE_BONUS_PROMPT('') + checkRolePay).digest('hex').slice(0, 8)
export const roleBonusHash = (source) => createHash('md5').update(`${BONUS_RULE}|${source ?? ''}`).digest('hex')

/** 대상: 공개 중인 수집·관리자 공고 가운데 위 글(needsBonusRole). 급여 메모에 사람이 쓴 글이 있으면 건드리지 않는다(비었거나 직무별 급여 줄일 때만 더함). */
export async function fillRoleBonus(client, { write, skipIds = [], notTest = 'true', read = readRoleBonusByAi, limits = NO_LIMITS, log = console.log } = {}) {
  const { rows } = await client.query(`
    select id, origin, active, source_text, images, description, salary_note, ocr_check->'role_bonus'->>'hash' as asked
    from public.local_jobs
    where active and description ~* 'thưởng|phụ cấp|trợ cấp|khích lệ' and coalesce(source_text, '') <> '' and origin in ('crawler', 'admin')
      and (coalesce(btrim(salary_note), '') = '' or salary = $1)
      and id <> all($2::bigint[]) and ${notTest}
    order by id desc limit 2000`, [MULTI_ROLE_SALARY, skipIds])
  const noteLines = (j) => String(j.salary_note ?? '').split('\n').map((l) => l.trim()).filter(Boolean)
  const jobs = rows.filter((j) => needsBonusRole(j.description) && noteLines(j).every((l) => /^[^:]+: .*\d/u.test(l) && !roleBonusLine(l)))
  const done = { target: jobs.length, ok: 0, none: 0, failed: 0 }
  for (const job of jobs) {
    const hash = roleBonusHash(job.source_text)
    if (job.asked === hash || !(await limits.allow(job.id, 'role-bonus', hash))) continue
    try {
      const { items, reason } = await read(job.source_text)
      if (items.length) { done.ok++; log(`#${job.id} 직무별 상여 ${items.length}: ${items.map((x) => `${x.role} = ${x.pay}`).join(' | ')}`) }
      else { done.none++; log(`#${job.id} 직무별 상여 짝 없음: ${reason}`) }
      if (!write) continue
      if (items.length) {
        const r = await client.query('select public.ingest_job($1::jsonb) as job_id', [JSON.stringify({
          channel: job.origin === 'crawler' ? 'crawler_other' : 'admin', job_id: job.id, refresh: true, update_fields: ['salary_note'],
          source_text: job.source_text, images: job.images ?? null, salary_note: withBonusNote(job.salary_note, items) })])
        if (Number(r.rows[0]?.job_id) !== Number(job.id)) throw new Error('ingest_job returned wrong id')
      }
      await client.query('select public.job_judgment_write($1, $2::jsonb)', [job.id, JSON.stringify({ merge: { role_bonus: { hash, reason, count: items.length } } })])
    } catch (e) { done.failed++; await limits.fail(job.id, 'role-bonus', hash, e); log(`::warning::#${job.id} 직무별 상여 읽기 못 함: ${String(e?.message ?? '').slice(0, 120)}`) }
  }
  log(`직무별 상여${write ? '' : '(저장 없는 시험)'}: 대상 ${done.target} · 짝 맞음 ${done.ok} · 짝 없음 ${done.none} · 못 읽음 ${done.failed}`)
  return done
}
