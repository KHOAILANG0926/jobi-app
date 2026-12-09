// AI 칸·복리후생 판정 실행기(2026-10-25 Lee 결정). job-ocr-check.yml에서 상세요강 만들기(detail-fill) 앞에 실행.
// ① 단어 규칙이 칸을 못 정한 줄(지난 실행의 detail_fill.unclassified) 중 아직 번호표가 없는 줄 → AI가 01~07 중 고름 → detail_line_kinds에 저장
//    (같은 줄은 다음부터 AI 없이 바로 그 칸. Lee가 정한 줄은 AI가 못 바꿈)
// ② 원문이 바뀐 공고 → AI가 복리후생 번호표 고름(근거는 원문 글자 그대로) → job_ai_suggestions에 제안 저장, 검사(원문 근거·부정문·복수직무 식사 제외)를 통과한 칸을 공고에 "있음" 기록
//    (Lee 2026-12-07: 낱말표에 없다는 이유로는 거부하지 않음 — aiClassifyGuard.appliedFlags)
//    (없다고 단정하지 않는다: false로 바꾸지 않음)
// AI 답은 aiClassifyGuard.ts가 검사(목록 밖·준 적 없는 줄·원문에 없는 근거·부정 문장 버림). 필요: SUPABASE_DB_URL, ANTHROPIC_API_KEY
import pg from 'pg'
import { createHash } from 'node:crypto'
import { buildPrompt, guardAiResult, lineKey, BENEFIT_CODES, appliedFlags } from '../../src/lib/aiClassifyGuard.ts'
import { applyLeeBenefitPicks } from './lee-benefit-picks.mjs'
import { autoScope } from '../ops/auto-cutoff.mjs'
import { askJSON } from './ai-ask.mjs'
import { classifyNeedSql } from './fill-scope.mjs'

const { SUPABASE_DB_URL, ANTHROPIC_API_KEY } = process.env
// 2026-11-08 Lee "진행": Sonnet→Haiku(PR #546 비교 시험 10/10 같음, 1건 약 $0.009→$0.0015). 모델이 hash에 들어가므로 바꾸면 한 번 다시 판정한다.
const MODEL = process.env.CLASSIFY_AI_MODEL || 'claude-haiku-5-5'
if (!SUPABASE_DB_URL) { console.error('SUPABASE_DB_URL 필요'); process.exit(1) }
if (!ANTHROPIC_API_KEY) { console.log('::warning::ANTHROPIC_API_KEY 없음 — AI 판정 건너뜀'); process.exit(0) }

// AI 부르기는 ai-ask.askJSON 한 곳(회사 이름 확인 read-company-ai와 같은 코드, 2026-11-17)
const ask = (prompt) => askJSON(prompt, { model: MODEL, maxTokens: 3000, apiKey: ANTHROPIC_API_KEY })

const FLAG = { shuttle_bus: 'shuttle_bus', dormitory: 'dormitory', meal_provided: 'meal_provided' }
const client = new pg.Client({ connectionString: SUPABASE_DB_URL })
await client.connect()
// 2026-11-02 Lee: 식비 수당도 식사 혜택으로 확인(lib/mealBenefit.ts). 규칙이 바뀌었으니 기준 시각 이후 공고는 한 번 다시 판정한다.
const MEAL_RULE_VERSION = 'benefit-ai-apply-20261207'  // 2026-12-07: 낱말표 거부권 제거 — 기준 시각 이후 공고를 한 번 다시 판정(7485 "Bao chỗ ăn, ở")
const HASH_PREFIX = MODEL + '|' + JSON.stringify(BENEFIT_CODES) + '|' + MEAL_RULE_VERSION + '|'
let kinds = 0, benefits = 0, failed = 0, leePicks = 0
try {
  // 관리자가 고른 복리후생 반영(#1171 B단계 2차) — R7 때문에 관리자 API는 선택만 기록하고 이 작업(DB 소유자)이 반영한다(lee-benefit-picks.mjs)
  const picked = await applyLeeBenefitPicks(client, { flags: FLAG })
  leePicks = picked.applied; failed += picked.failed
  const known = new Set((await client.query('select line_key from public.detail_line_kinds')).rows.map((r) => r.line_key))
  const { rows } = await client.query(`
    select id, source_text, ocr_text, description, shuttle_bus, dormitory, meal_provided, benefit_tags,
           coalesce(ocr_check->'detail_fill'->'unclassified', '[]'::jsonb) as unclassified,
           ocr_check->'benefits_ai'->>'hash' as benefits_hash
    from public.local_jobs
    where origin in ('crawler','admin') and coalesce(source_text, '') <> ''
      and ${autoScope()}   -- Lee 2026-11-01: 기존 공고는 건드리지 않는다(2026-11-08 한 번 다시 판정만 예외)
      -- 2026-12-09 구조 정상화: 일할 공고만 DB에서 고른다(새 줄이 있거나 복리후생 판정 지문이 다름). 예전에는 대상 공고 전부를 읽어 와 코드에서 건너뛰었다 — 지문 식은 아래 hash와 같다.
      and ${classifyNeedSql()}
    order by id`, [HASH_PREFIX])
  for (const job of rows) {
    const source = [job.source_text, job.ocr_text].filter(Boolean).join('\n')
    const hash = createHash('md5').update(HASH_PREFIX + source).digest('hex')
    const lines = job.unclassified.filter((l) => l && !known.has(lineKey(l)))
    const needBenefits = job.benefits_hash !== hash
    if (!lines.length && !needBenefits) continue
    try {
      const g = guardAiResult(await ask(buildPrompt(lines, source)), { lines, source })
      for (const r of g.rejected) console.log(`::warning::#${job.id} AI 답 버림 — ${r}`)
      for (const k of g.kinds) {
        await client.query(
          `insert into public.detail_line_kinds(line_key, section, example, decided_by) values ($1, $2, $3, 'ai')
           on conflict (line_key) do update set section = excluded.section, example = excluded.example, decided_by = 'ai'`,
          [lineKey(k.line), k.section, k.line])
        known.add(lineKey(k.line)); kinds++
      }
      if (needBenefits) {
        // 수집 입구 결정(Lee 2026-10-28 ②): AI 판정은 job_ai_suggestions에 제안으로 저장한다.
        // 공고 칸은 AI 판정이 검사(원문 근거·부정문)를 통과한 3개 칸(셔틀·기숙사·식사)만 켜고, 복수직무 식사는 켜지 않는다(낱말표 동의는 요구하지 않음, 2026-12-07).
        // 번호표만 있는 복리후생(benefit_tags)은 제안으로만 남긴다(Lee 선택 시 반영).
        const flags = appliedFlags(g.benefits, job.description)
        const roles = new Set(String(job.description ?? '').split(/\r?\n/).map((l) => (l.match(/^(.+\s+(?:full|part)[ -]?time)\s+—/i) || [])[1]).filter(Boolean))
        for (const b of g.benefits) {
          const applied = flags.includes(b.code)
          await client.query(
            `insert into public.job_ai_suggestions(job_id, field, value, evidence, role, model, status)
             values ($1, $2, 'true'::jsonb, $3, $4, $5, $6)
             on conflict (job_id, field, evidence) do update set model = excluded.model, status = excluded.status, created_at = now()
             where public.job_ai_suggestions.model <> 'lee'`,   // 대표가 고른 줄은 AI가 덮어쓰지 않는다(detail_line_kinds와 같은 원칙)
            [job.id, b.code, b.evidence, roles.size >= 2 ? 'multi_role' : null, MODEL, applied ? 'applied_by_rule' : 'suggested'])
        }
        // AI 복리후생 판정 칸과 판정 기록을 한 문장으로 — 판정 칸 쓰기 입구(#1171 B단계)
        await client.query('select public.job_judgment_write($1, $2::jsonb)', [job.id, JSON.stringify({
          ...Object.fromEntries(flags.map((c) => [FLAG[c], true])),
          merge: { benefits_ai: { hash, model: MODEL, found: g.benefits, applied: flags, checked_at: new Date().toISOString() } } })])
        benefits += g.benefits.length
      }
      console.log(`#${job.id} 칸 ${g.kinds.length}줄 · 복리후생 ${needBenefits ? g.benefits.map((b) => b.code).join(',') || '없음' : '(그대로)'}`)
    } catch (e) {
      failed++
      console.log(`::warning::#${job.id} AI 판정 실패: ${String(e.message).slice(0, 300)}`)
    }
  }
} finally {
  await client.end()
}
console.log(`::notice::AI 판정 완료: 줄 칸 ${kinds} · 복리후생 ${benefits} · 관리자 선택 반영 ${leePicks} · 실패 ${failed}`)
