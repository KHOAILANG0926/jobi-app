#!/usr/bin/env node
// 공고 내용 파일(scripts/ops/jobs/<name>.json) → 입구 함수 ingest_job 한 번만 부르는 SQL을 출력한다.
// 직접 local_jobs·job_work_locations에 쓰는 SQL을 만들지 않는다(입구 전환 1단계, Lee 2026-10-28 순서).
// 사용: node scripts/ops/ingest-sql.mjs <file.json> [storage_path] | psql ... -v ON_ERROR_STOP=1 -1
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { logoCheckProblems, withoutLogoCheck } from './logo-check.mjs'
import { photoProcessPlan } from './photo-process.mjs'

const fail = (msg) => { console.error(`::error::${msg}`); process.exit(1) }

// SQL 파일이 쓸 수 있는 칸 목록은 1단계 ingest_job 정의(migration 20261028160000)의 허용 칸 목록에서 읽는다(목록을 따로 베끼지 않음).
// 2단계(20261029010000)부터 입구 자체는 "판정 칸을 뺀 모든 칸"을 받지만, 사람이 손으로 쓰는 공고 내용 파일은
// 이 좁은 목록을 유지한다(복리후생 등 원문 규칙이 채우는 칸을 손으로 넣지 않음). 넓히려면 Lee 결정 후 이 목록을 새 migration에 둔다.
export function gatewayFields(dir = 'supabase/migrations') {
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
  let body = null
  for (const f of files) {
    const sql = readFileSync(join(dir, f), 'utf8')
    if (/create\s+(or\s+replace\s+)?function\s+public\.ingest_job\s*\(/i.test(sql) && /where\s+key\s+in\s*\(/i.test(sql)) body = sql
  }
  if (!body) throw new Error('ingest_job 정의 migration 없음')
  const m = body.match(/where\s+key\s+in\s*\(([^)]*)\)/i)
  if (!m) throw new Error('ingest_job 허용 칸 목록을 찾지 못함')
  return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1])
}

export function buildSql(payload, storagePath, fields = gatewayFields()) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('공고 내용은 JSON 객체여야 함')
  if (typeof payload.source_text !== 'string' || payload.source_text.trim() === '') throw new Error('source_text(원문) 필요')
  // 경로 이름은 작업이 정한다(sql_file). 위치는 다른 등록 경로와 같이 저장 훅이 canonical writer로 기록한다.
  // 지점별 독립 공고(Lee 2026-11-23): 한 원문에 근무지가 여러 곳이면 지점마다 파일 하나, 그 지점 주소를 branch_location에 적는다 —
  // 입구가 (원문, 지점 위치) 쌍으로 같은 공고를 가른다(20261124000000, local_jobs 칸이 아니라 저장되지 않음). 없으면 예전과 같다.
  if ('branch_location' in payload && (typeof payload.branch_location !== 'string' || payload.branch_location.trim() !== String(payload.location ?? '').trim() || !payload.branch_location.trim())) throw new Error('branch_location은 이 파일의 location(지점 주소)과 같은 글자여야 함')
  const extra = Object.keys(payload).filter((k) => !fields.includes(k) && k !== 'branch_location')
  if (extra.length) throw new Error(`입구가 받지 않는 칸: ${extra.join(', ')} (판정·위치 칸은 넣지 않음)`)
  const images = payload.images ?? []
  if (!Array.isArray(images) || images.some((p) => typeof p !== 'string')) throw new Error('images는 저장 경로 글자 목록이어야 함')
  if (storagePath ? !images.includes(storagePath) : images.length) throw new Error('images와 올린 포스터 경로(storage_path)가 다름')
  const json = JSON.stringify({ ...payload, channel: 'sql_file' })
  let tag = 'ingest'
  while (json.includes(`$${tag}$`)) tag += '_x'
  return [
    `select public.ingest_job($${tag}$${json}$${tag}$::jsonb) as job_id \\gset`,
    `select step, outcome from public.job_ingest_log where raw_id = (select max(id) from public.job_ingest_raw where job_id = :job_id) order by array_position(array['preserve','dedup','occupation','location','publication'], step);`,
    `\\echo 공고 번호 :job_id`,
    '',
  ].join('\n')
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, storagePath] = process.argv.slice(2)
  if (!file) fail('사용: ingest-sql.mjs <file.json> [storage_path]')
  let payload
  try { payload = JSON.parse(readFileSync(file, 'utf8')) } catch (e) { fail(`JSON 읽기 실패: ${e.message}`) }
  // 로고 확인(Lee 2026-11-03): 등록은 멈추지 않는다 — 기록이 빠졌으면 경고만(로고 없으면 업종 사진).
  for (const w of logoCheckProblems(payload)) console.error(`::warning::${w}`)
  try {
    process.stdout.write(buildSql(withoutLogoCheck(payload), storagePath || undefined))
    const photo = photoProcessPlan(payload)
    // A successful ingest is not evidence that the photo process finished.
    process.stdout.write(`\\echo 사진 처리 미완료: ${photo.stage} — photo-process-verify.mjs로 별도 검증 필요\n`)
  } catch (e) { fail(e.message) }
}
