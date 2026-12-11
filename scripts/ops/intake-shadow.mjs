// 저장 없는 시험 실행(작업 그룹 #1503 3-5): 보류함의 실제 원문을 새 받는 곳(/api/intake, dry_run)에 보내 ① 처리 시간 ② 예전 처리와 같은 판정인지 ③ 지점 부분 실패 사례를 본다.
// 공고·보류 줄·원본 이력은 바꾸지 않는다(받는 곳이 dry_run에서는 보관·보류·등록을 부르지 않는다). 위치 확인이 평소 하는 일(지도 조회 결과 저장·월 한도 차감)만 일어난다.
// 로그(공개 저장소)에는 원문·회사 이름·주소·전화번호를 찍지 않는다 — 줄 이름 앞 8글자, 예전 상태·사유 종류, 새 판정·사유 종류, 걸린 시간만.
// 실행: 워크플로 intake-shadow.yml(수동). 환경: SUPABASE_SERVICE_ROLE_KEY(보류함 읽기), INTAKE_RECEIVE_KEY(받기 전용 열쇠), LIMIT, MODEL(비교할 때만).
import { pathToFileURL } from 'node:url'

export const reasonCode = (reason) => /^[a-z0-9_]{2,40}/i.exec(String(reason ?? '').trim())?.[0]?.toLowerCase() ?? ''

/** 예전 처리 결과(보류함 줄 상태) → 새 판정에서 기대하는 종류. 비교할 수 없는 상태는 null.
 *  held(그때 확인 못 함)는 그때의 한도·장애 탓이라 지금 판정과 견줄 수 없고, expired(재시도 상한)도 판정이 아니다. */
export function expectedKind(meta) {
  const status = String(meta?.status ?? '')
  if (status === 'registered') return 'register'
  if (status === 'rejected') return 'rejected'
  if (status === 'review') return 'review'
  if (status === 'unfound') return reasonCode(meta?.reason) === 'company_unconfirmed' ? 'refused' : 'rejected'
  return null
}

/** 한 줄 비교: same(같은 판정) / differ(다른 판정) / skip(견줄 수 없음) / error(요청 실패). */
export function compare(meta, result) {
  if (!result || result.status !== 'dry_run') return 'error'
  const want = expectedKind(meta)
  if (!want) return 'skip'
  return want === result.kind ? 'same' : 'differ'
}

const percentile = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)] : 0)

export function summarize(rows) {
  const count = (k) => rows.filter((r) => r.verdict === k).length
  const ms = rows.filter((r) => typeof r.ms === 'number').map((r) => r.ms).sort((a, b) => a - b)
  const kinds = {}
  for (const r of rows) kinds[r.kind || 'error'] = (kinds[r.kind || 'error'] ?? 0) + 1
  return { total: rows.length, same: count('same'), differ: count('differ'), skip: count('skip'), error: count('error'), kinds,
    partial_branches: rows.filter((r) => r.kind === 'register' && (r.unfound > 0 || r.overflow > 0)).length,
    multi_branches: rows.filter((r) => r.kind === 'register' && r.branches > 1).length,
    ms_median: percentile(ms, 0.5), ms_p95: percentile(ms, 0.95), ms_max: ms.at(-1) ?? 0, over_60s: ms.filter((x) => x > 60000).length }
}

export const line = (r) => `${r.id} | 예전 ${r.old_status || '-'}:${r.old_reason || '-'} | 새 ${r.kind || 'error'}:${r.reason || '-'}`
  + `${r.kind === 'register' ? ` 지점 ${r.branches}(못 찾음 ${r.unfound}·상한 밖 ${r.overflow})` : ''} | ${typeof r.ms === 'number' ? `${r.ms}ms` : '-'} | ${r.verdict}`

/** 보류함 줄 하나를 받는 곳에 시험 실행으로 보낸다. 실패는 던지지 않고 error 줄로. */
export async function tryRow(row, { url, key, model, fetchImpl = fetch }) {
  const meta = row.meta ?? {}
  const base = { id: String(row.name ?? '').slice(0, 8), old_status: String(meta.status ?? ''), old_reason: reasonCode(meta.reason) }
  try {
    const res = await fetchImpl(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ job: row.payload, dry_run: true, ...(model ? { model } : {}) }), signal: AbortSignal.timeout(300000) })
    if (!res.ok) return { ...base, kind: '', reason: `http_${res.status}`, verdict: 'error' }
    const got = await res.json()
    return { ...base, kind: String(got.kind ?? ''), reason: reasonCode(got.reason), branches: Number(got.branches ?? 0), unfound: Number(got.unfound ?? 0), overflow: Number(got.overflow ?? 0),
      ms: Number(got.ms), verdict: compare(meta, got) }
  } catch (e) {
    return { ...base, kind: '', reason: e?.name === 'TimeoutError' ? 'timeout' : 'request_failed', verdict: 'error' }
  }
}

async function main() {
  const need = (k) => { const v = process.env[k]; if (!v) { console.error(`::error::${k} 없음`); process.exit(1) } return v }
  const supabaseUrl = process.env.SUPABASE_URL || 'https://edhuesdnuxlbcfephutq.supabase.co'
  const url = process.env.INTAKE_URL || 'https://viecganban.vn/api/intake'
  const key = need('INTAKE_RECEIVE_KEY'), service = need('SUPABASE_SERVICE_ROLE_KEY')
  const limit = Math.max(1, Math.min(50, Number(process.env.LIMIT) || 20))
  const model = !process.env.MODEL || process.env.MODEL === 'default' ? '' : process.env.MODEL
  const { createClient } = await import('@supabase/supabase-js')
  const db = createClient(supabaseUrl, service, { auth: { persistSession: false, autoRefreshToken: false } })
  // 최근에 보류함에 들어온 줄부터(읽기만). 상태를 고르지 않는다 — 등록됨·제외·검토·보류가 섞여야 판정 비교가 된다.
  const { data, error } = await db.from('research_artifacts').select('name,payload,meta').eq('kind', 'location-hold').order('meta->>held_at', { ascending: false }).limit(limit)
  if (error) { console.error('::error::보류함 조회 실패'); process.exit(1) }
  const rows = (data ?? []).filter((r) => r.payload && typeof r.payload === 'object')
  console.log(`보류함 원문 ${rows.length}건 → ${new URL(url).host} 시험 실행(저장 없음)${model ? ` · 판독 모델 ${model}` : ''}`)
  const out = []
  const started = Date.now()
  for (const row of rows) {  // 한 건씩(지도 한도·같은 검색 동시 실행 금지)
    const r = await tryRow(row, { url, key, model })
    out.push(r)
    console.log(line(r))
  }
  const s = summarize(out)
  console.log(`\n합계 ${s.total}건 · 같은 판정 ${s.same} · 다른 판정 ${s.differ} · 견줄 수 없음 ${s.skip} · 요청 실패 ${s.error}`)
  console.log(`새 판정 종류: ${Object.entries(s.kinds).map(([k, n]) => `${k} ${n}`).join(' · ')}`)
  console.log(`지점 여러 곳 ${s.multi_branches}건 · 일부 지점만 등록 대상 ${s.partial_branches}건`)
  console.log(`처리 시간: 중간값 ${s.ms_median}ms · 95% ${s.ms_p95}ms · 최대 ${s.ms_max}ms · 60초 넘음 ${s.over_60s}건 · 전체 ${Math.round((Date.now() - started) / 1000)}초`)
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import('node:fs')
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### 받는 곳 시험 실행(저장 없음)${model ? ` — ${model}` : ''}\n\n\`\`\`\n${out.map(line).join('\n')}\n\`\`\`\n\n${JSON.stringify(s)}\n`)
  }
  if (s.error === s.total && s.total > 0) process.exit(1)  // 한 건도 못 보냈으면(열쇠·배포 문제) 실패로
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
