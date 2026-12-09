// 공고 저장 뒤 직업분류 채우기 — 직업분류의 최종 판정 권한은 AI(read-occupation-ai.mjs) 한 곳이다(Lee 2026-12-09, 등록 경로와 무관).
// 수집기는 등록 입구(ingest_gateway.ai_occupation)에서 같은 모듈로 판정한다. 웹(고용주 작성)·관리자 입력은 키워드 결과를 저장하지 않고(안내 표시만),
// 코드가 비어 저장된 공고를 이 단계가 같은 AI 모듈로 한 번 채운다. 이미 코드가 있는 공고는 건드리지 않는다(AI·사람이 정한 코드를 바꾸지 않음, 일괄 재분류 없음).
// 대상: 직업 코드가 없고 관리자 숨김이 아닌 공고 중 자동 처리 기준 시각 이후(autoScope, 기존 공고 보호 — 다른 자동 단계와 같은 한 줄). 같은 원문으로 '분류 불가'였으면 다시 하지 않는다.
// AI를 못 부르면(열쇠 없음·한도·장애) 판정하지 않고 건너뛴다 — 오류를 '분류 불가'로 기록하지 않아 다음 실행에서 다시 한다. 키워드로 대신 확정하지 않는다.
// 기록: 코드·근거는 ingest_job 한 입구(경로 이름은 공고 origin을 따름), 판정 기록은 ocr_check.occupation_ai(판정 칸 쓰기 입구).
// 필요 환경변수: SUPABASE_DB_URL, ANTHROPIC_API_KEY
import pg from 'pg'
import { pathToFileURL } from 'node:url'
import { readOccupationByAi } from './read-occupation-ai.mjs'

const CHANNEL = { crawler: 'crawler_other', employer: 'employer' }  // 그 밖(관리자 등)은 admin

/** 대상 공고(코드 없음) 조회 — scope는 자동 처리 범위 SQL 조건 한 줄(auto-cutoff.autoScope). */
export async function pendingRows(client, scope) {
  const { rows } = await client.query(`
    select id, origin, title, coalesce(nullif(source_text, ''), description, '') as text, images,
           md5(coalesce(title, '') || '|' || coalesce(nullif(source_text, ''), description, '')) as src_hash,
           ocr_check->'occupation_ai'->>'src_hash' as tried
    from public.local_jobs
    where occupation_code is null and not admin_hidden and ${scope}
    order by id`)
  return rows.filter((r) => String(r.text).trim() && r.tried !== r.src_hash)
}

/** 한 건 판정·기록. 반환: 'set' | 'none' | 'error'. read는 시험에서 바꿔 넣는다. */
export async function fillOne(client, job, read = readOccupationByAi) {
  let got
  try { got = await read({ title: job.title, text: job.text }) }
  catch (e) { console.log(`#${job.id} 직업분류 AI 못 부름(${String(e.message).slice(0, 60)}) — 다음 실행에 다시`); return 'error' }
  const record = { src_hash: job.src_hash, at: new Date().toISOString(), result: got.reason, calls: got.calls, tokens_in: got.tokens_in, tokens_out: got.tokens_out }
  if (got.code && got.evidence) {
    const payload = { channel: CHANNEL[job.origin] ?? 'admin', job_id: job.id, refresh: true, update_fields: ['occupation_code', 'occupation_evidence'],
      source_text: job.text, images: job.images, occupation_code: got.code, occupation_evidence: got.evidence }
    const w = await client.query('select public.ingest_job($1::jsonb) as job_id', [JSON.stringify(payload)])
    if (Number(w.rows[0]?.job_id) !== Number(job.id)) throw new Error('ingest_job returned wrong id')
  }
  await client.query('select public.job_judgment_write($1, $2::jsonb)', [job.id, JSON.stringify({ merge: { occupation_ai: record } })])
  console.log(`#${job.id} 직업분류 AI: ${got.reason} ${got.code || '-'} (호출 ${got.calls}번·토큰 ${got.tokens_in}/${got.tokens_out})`)
  return got.code && got.evidence ? 'set' : 'none'
}

export async function fillOccupations(client, scope, read = readOccupationByAi) {
  const count = { set: 0, none: 0, error: 0 }
  for (const job of await pendingRows(client, scope)) count[await fillOne(client, job, read)]++
  console.log(`직업분류 채우기: 정함 ${count.set} · 분류 불가 ${count.none} · 못 부름 ${count.error}`)
  return count
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { SUPABASE_DB_URL } = process.env
  if (!SUPABASE_DB_URL) { console.error('SUPABASE_DB_URL 필요'); process.exit(1) }
  const { autoScope } = await import('../ops/auto-cutoff.mjs')
  const client = new pg.Client({ connectionString: SUPABASE_DB_URL })
  await client.connect()
  try { await fillOccupations(client, autoScope()) } finally { await client.end() }
}
