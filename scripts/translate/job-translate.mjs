// 공고 내용 번역 실행기(대표 2026-12-15 "베트남 사이트는 하이쿠"). GitHub Actions(job-translate.yml)가 주기적으로 돈다.
// 공개 중인 공고의 제목·상세요강 줄·자유 서술 칸(src/lib/jobTranslation.ts translatableTexts)을 한국어·영어로 옮겨 public.job_translations에 저장한다.
// 공고 표(local_jobs)·위치·판정 칸은 읽기만 한다(쓰지 않음). 수집·등록 입구·등록 뒤 보충(job-ocr-check)과 겹치지 않는 별도 표·별도 작업이다.
// 비용: 같은 글은 다시 묻지 않는다 — 이미 번역한 글자(열쇠)는 저장된 짝을 다시 쓰고, 새로 생긴 줄만 묻는다. 원문이 그대로면 공고를 건너뛴다(source_hash).
// 실패(열쇠 없음·HTTP·잘림·JSON 깨짐)면 그 공고는 저장하지 않고 다음 실행에 다시(원문 베트남어 그대로 보임). 원문·열쇠는 로그에 쓰지 않는다.
// 필요 환경변수: SUPABASE_DB_URL, ANTHROPIC_API_KEY. 선택: TRANSLATE_LIMIT(한 번에 처리할 공고 수, 기본 100), TRANSLATE_DRY_RUN=1(쓰기 없음).
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { askJSON } from '../ocr/ai-ask.mjs'
import { translatableTexts, acceptTranslation, trKey, TRANSLATE_VERSION, TR_LANGS } from '../../src/lib/jobTranslation.ts'
import { cardTitle } from '../../src/lib/cardText.ts'

export const TRANSLATE_MODEL = process.env.TRANSLATE_AI_MODEL || 'claude-haiku-5-5'
const BATCH = 40   // 한 번 묻는 줄 수 상한(답이 잘리지 않게)

export const TRANSLATE_PROMPT = (texts) => `You translate Vietnamese job-post text for foreign readers of a Vietnamese job site.
Translate each item of the JSON array below into Korean ("ko") and English ("en").
Rules:
- Keep every number exactly as written, with the same digits, dots and commas (e.g. "8.000.000", "7h30", "25-35"). Do not convert units or amounts.
- Keep company names, brand names, place names, street names and industrial park names unchanged (do not translate or transliterate them).
- Translate job terms by meaning (e.g. "tăng ca" = overtime, "bao ăn ở" = meals and accommodation provided, "ca đêm" = night shift, "lương" = salary).
- Do not add, remove or explain information. Never add phone numbers, links or contact details.
- Keep each item as one line. If an item is already not Vietnamese, copy it unchanged.
Answer only JSON: {"ko": [..same number of items..], "en": [..same number of items..]}

Items:
${JSON.stringify(texts)}`

/** 원문 지문: 번역 규칙 판 + 번역할 글자 목록. 같으면 다시 번역하지 않는다. */
export const sourceHash = (texts) => createHash('sha256').update(`${TRANSLATE_VERSION}\n${texts.join('\n')}`).digest('hex').slice(0, 32)

/** 묻지 않은 글자만 AI에 묻고(BATCH씩), 받을 수 있는 번역만 짝으로 돌려준다. ask는 시험에서 바꿔 넣는다. 오류는 던진다. */
export async function translateTexts(texts, prev = {}, ask = (p) => askJSON(p, { model: TRANSLATE_MODEL, maxTokens: 16000, strict: true })) {
  const pairs = Object.fromEntries(TR_LANGS.map((l) => [l, {}]))
  const todo = []
  for (const t of texts) {
    const have = TR_LANGS.every((l) => typeof prev[l]?.[t] === 'string')
    if (have) for (const l of TR_LANGS) pairs[l][t] = prev[l][t]
    else todo.push(t)
  }
  let asked = 0, rejected = 0
  for (let i = 0; i < todo.length; i += BATCH) {
    const part = todo.slice(i, i + BATCH)
    const a = await ask(TRANSLATE_PROMPT(part))
    asked += part.length
    for (const l of TR_LANGS) {
      const arr = a?.[l]
      if (!Array.isArray(arr) || arr.length !== part.length) throw new Error(`bad_answer_${l}`)
      part.forEach((src, j) => { if (acceptTranslation(src, arr[j])) pairs[l][src] = arr[j].trim(); else rejected++ })
    }
  }
  return { pairs, asked, rejected }
}

async function main() {
  const { SUPABASE_DB_URL, ANTHROPIC_API_KEY } = process.env
  if (!SUPABASE_DB_URL) { console.error('SUPABASE_DB_URL 필요'); process.exit(1) }
  if (!ANTHROPIC_API_KEY) { console.error('ANTHROPIC_API_KEY 필요'); process.exit(1) }
  const limit = Math.max(1, Math.min(1000, Number(process.env.TRANSLATE_LIMIT) || 100))
  const dry = process.env.TRANSLATE_DRY_RUN === '1'
  const { testJobSql } = await import('../ops/auto-cutoff.mjs')
  const pg = (await import('pg')).default
  const client = new pg.Client({ connectionString: SUPABASE_DB_URL })
  await client.connect()
  let done = 0, skipped = 0, failed = 0, askedLines = 0, rejectedLines = 0
  try {
    // 공개 중인 공고(목록·상세가 읽는 조건과 같음: active·관리자 숨김 아님), 새 공고부터. 시험 공고는 AI를 부르지 않는다.
    const { rows } = await client.query(`
      select j.id, j.title, j.company, j.description, j.hours, j.work_days, j.job_duration, j.age_requirement, j.education, j.preference,
             j.required_documents, j.language_requirement, j.gender_requirement, j.salary_note, j.shift_type,
             coalesce((select jsonb_object_agg(t.lang, jsonb_build_object('hash', t.source_hash, 'pairs', t.pairs)) from public.job_translations t where t.job_id = j.id), '{}'::jsonb) as prev
      from public.local_jobs j
      where j.active is true and j.admin_hidden is false and not (${testJobSql('j')})
      order by j.posted_at desc nulls last, j.id desc`)
    for (const job of rows) {
      if (done >= limit) break
      const texts = translatableTexts(job)
      const hash = sourceHash(texts)
      if (TR_LANGS.every((l) => job.prev?.[l]?.hash === hash)) { skipped++; continue }
      const prev = Object.fromEntries(TR_LANGS.map((l) => [l, job.prev?.[l]?.pairs ?? {}]))
      try {
        const r = await translateTexts(texts, prev)
        askedLines += r.asked; rejectedLines += r.rejected
        const titleKey = trKey(cardTitle(job.title, job.company))
        if (!dry) {
          for (const l of TR_LANGS) {
            await client.query(`insert into public.job_translations (job_id, lang, title, pairs, source_hash, model)
              values ($1, $2, $3, $4, $5, $6)
              on conflict (job_id, lang) do update set title = excluded.title, pairs = excluded.pairs, source_hash = excluded.source_hash, model = excluded.model, updated_at = now()`,
              [job.id, l, r.pairs[l][titleKey] ?? null, r.pairs[l], hash, TRANSLATE_MODEL])
          }
        }
        done++
        console.log(`#${job.id} 번역 ${texts.length}줄(새로 물음 ${r.asked}, 버림 ${r.rejected})${dry ? ' [dry-run]' : ''}`)
      } catch (e) {
        failed++
        console.log(`#${job.id} 번역 못 함(다음 실행에 다시): ${String(e?.message ?? '').slice(0, 60)}`)
      }
    }
  } finally {
    await client.end()
  }
  console.log(`번역 끝: 처리 ${done} · 변화 없음 ${skipped} · 실패 ${failed} · AI에 물은 줄 ${askedLines} · 버린 번역 ${rejectedLines}`)
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import('node:fs')
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### 공고 번역(${TRANSLATE_MODEL})\n처리 ${done} · 변화 없음 ${skipped} · 실패 ${failed} · 물은 줄 ${askedLines} · 버린 번역 ${rejectedLines}\n`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
