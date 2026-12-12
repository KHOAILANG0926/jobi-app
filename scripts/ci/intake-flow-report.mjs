// 받는 곳(api/intake) 처리 집계 — 저녁 8시 보고의 한 줄 묶음(#1503 4-5b·7-4). 새 저장소·새 계측이 아니다:
// 받는 곳이 이미 남기는 원본 이력(research_artifacts crawl-source의 meta.history, api/_lib/intake-store.ts archiveSource)만 읽는다.
// 세는 단위 = 결과 줄(원문 글 × 지점). ① 전체 수집 ② 정상 제외 ③ 공개 대상 = ④ 3분 이내 공개 + ⑤ 지연 + ⑥ 처리 실패(결과 없는 글 = 누락 포함).
// 판정할 수 없는 것은 실패 쪽으로 센다(시간 초과·미확인을 정상 제외로 돌려 달성률을 맞추지 않는다). 보고에는 건수·사유 낱말·공고 번호만 싣는다(원문·주소·연락처 없음).
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'

export const WINDOW_HOURS = 24
export const PUBLIC_LIMIT_MS = 180_000  // 읽은 시각 → 공개 조회에 처음 나온 시각
export const IN_FLIGHT_MS = 5 * 60_000  // 받은 지 이 안이면 아직 처리 중으로 본다(누락으로 세지 않음)

const ROUTES = new Set(['intake', 'intake-retry'])
// 규정대로 끝난 결과(공개 대상이 아니다): 이미 있는 공고·보완·제외·판단 보류·회사 이름 미확정·수집 금지·못 찾은 지점 기록.
const EXCLUDED = new Set(['existing', 'refreshed', 'rejected', 'review', 'unfound', 'stores_not_found', 'stores_over_limit', 'not_held_hidden'])
// 저장은 됐지만 규정이 공개를 막은 사유(공개 게이트·마감·포스터 불일치·직업분류 없음). 그 밖의 미공개 사유는 처리 실패다.
const RULE_PRIVATE = new Set(['held_by_rule', 'closed', 'ocr_mismatch', 'unclassified'])
const CODE = /^[a-z][a-z0-9_]{1,39}$/
const SOURCE = /^[a-z][a-z0-9_-]{1,39}$/

const ms = (v) => { const t = Date.parse(String(v ?? '')); return Number.isFinite(t) ? t : null }
const code = (v, fallback) => { const head = String(v ?? '').split(/[:\s]/)[0]; return CODE.test(head) ? head : fallback }
const bump = (map, key, id) => { const g = map.get(key) ?? { n: 0, ids: [] }; g.n += 1; if (id != null && g.ids.length < 10) g.ids.push(id); map.set(key, g) }
const list = (map) => [...map].sort(([a], [b]) => a.localeCompare(b)).map(([k, g]) => `${k} ${g.n}${g.ids.length ? ` [${g.ids.join(', ')}]` : ''}`).join(' · ')

/** data = { now, rows: [{ name, source, history }], active: [공개 중 공고 번호] } → 집계. */
export function summarizeIntakeFlow(data, { hours = WINDOW_HOURS } = {}) {
  if (!data || !Array.isArray(data.rows) || !Array.isArray(data.active)) throw new Error('받는 곳 집계 조회 결과 형식 오류')
  const now = ms(data.now)
  if (now == null) throw new Error('받는 곳 집계 조회 결과에 기준 시각 없음')
  const since = now - hours * 3600_000, active = new Set(data.active.map(Number))
  const collected = [], results = []
  for (const row of data.rows) {
    const history = Array.isArray(row?.history) ? row.history : []
    history.forEach((e, i) => {
      if (!e || !ROUTES.has(e.route)) return
      const at = ms(e.last_at) ?? ms(e.at)
      if (at == null) return
      if (e.stage === 'collected') collected.push({ row: row.name, i, at, sha: e.text_sha256 })
      else if (e.outcome && e.outcome !== 'branches_scanned') results.push({ row: row.name, i, at, sha: e.text_sha256, e })
    })
  }
  const later = (r) => results.some((x) => x.row === r.row && x.i > r.i)  // 같은 줄에 그 뒤 결과가 있으면 앞의 실패는 지나간 일이다
  const out = { collected: 0, results: 0, excluded: new Map(), fast: 0, late: new Map(), failed: new Map(), pending: 0 }
  for (const c of collected.filter((x) => x.at >= since)) {
    out.collected += 1
    if (results.some((r) => (r.row === c.row && r.i > c.i) || (r.row !== c.row && r.sha && r.sha === c.sha && r.at >= c.at))) continue
    if (now - c.at <= IN_FLIGHT_MS) out.pending += 1
    else bump(out.failed, '결과 없음(누락)')
  }
  for (const r of results.filter((x) => x.at >= since)) {
    const e = r.e, id = /^\d+$/.test(String(e.job_id ?? '')) ? Number(e.job_id) : null
    if (e.outcome === 'ingested') {
      out.results += 1
      const read = ms(e.read_at), listed = ms(e.listed_at)
      if (e.route === 'intake' && read != null && listed != null && listed - read <= PUBLIC_LIMIT_MS) out.fast += 1
      else if (listed != null || (id != null && active.has(id))) bump(out.late, listed != null && read != null ? '3분 넘김' : listed != null ? '다시 확인 뒤 공개' : '뒤에 공개(등록 뒤 보충)', id)
      else if (RULE_PRIVATE.has(e.publish_reason)) bump(out.excluded, `규정 비공개:${e.publish_reason}`)
      else bump(out.failed, `미공개 저장:${code(e.publish_reason, e.published_at ? 'not_listed' : 'not_attempted')}`, id)
    } else if (e.outcome === 'held' || e.outcome === 'refresh_failed' || (e.outcome === 'ingest_rejected' && !CODE.test(String(e.reason ?? '')))) {
      if (later(r)) continue  // 다시 받거나 다시 확인해 결과가 난 것은 그 결과 줄로 센다
      out.results += 1
      bump(out.failed, e.outcome === 'held' ? `보류 중:${code(e.reason, 'unknown')}` : e.outcome === 'refresh_failed' ? '보완 실패' : '등록 오류')
    } else if (EXCLUDED.has(e.outcome) || e.outcome === 'ingest_rejected') {
      out.results += 1
      bump(out.excluded, e.outcome === 'ingest_rejected' ? `수집 금지:${e.reason}` : e.outcome)
    } else {
      out.results += 1
      bump(out.failed, `모르는 결과:${code(e.outcome, 'unknown')}`)
    }
  }
  return out
}

export function renderIntakeFlowReport(data, opt = {}) {
  const hours = opt.hours ?? WINDOW_HOURS, s = summarizeIntakeFlow(data, { hours })
  const count = (map) => [...map.values()].reduce((n, g) => n + g.n, 0)
  const excluded = count(s.excluded), late = count(s.late), failed = count(s.failed), target = s.fast + late + failed
  const head = `받는 곳 처리 집계(최근 ${hours}시간, 결과 줄 = 원문 글 × 지점)`
  if (!s.collected && !s.results && !failed) return `${head}: 받은 글 없음`
  const lines = [head,
    `① 전체 수집: 원문 ${s.collected}건 · 결과 ${s.results + (s.failed.get('결과 없음(누락)')?.n ?? 0)}줄${s.pending ? ` · 처리 중 ${s.pending}건(5분 이내)` : ''}`,
    `② 정상 제외 ${excluded}줄${excluded ? ` — ${list(s.excluded)}` : ''}`,
    `③ 공개 대상 ${target}줄 = ④ 3분 이내 공개 ${s.fast}${target ? ` (${Math.floor((s.fast * 1000) / target) / 10}%)` : ''} · ⑤ 지연 ${late} · ⑥ 처리 실패 ${failed}`]
  if (late) lines.push(`⑤ 내역: ${list(s.late)}`)
  if (failed) lines.push(`⑥ 내역: ${list(s.failed)}`)
  // 수집원별 한 줄씩(같은 원문의 지점 줄은 같은 수집원이라 수집원끼리 나눠 세도 누락 검사가 같다). 이름은 낱말 모양만 싣는다.
  const sources = new Map()
  for (const row of data.rows) {
    const name = SOURCE.test(String(row?.source ?? '')) ? String(row.source) : '수집원 미상'
    sources.set(name, [...(sources.get(name) ?? []), row])
  }
  for (const [name, rows] of [...sources].sort(([a], [b]) => a.localeCompare(b))) {
    const p = summarizeIntakeFlow({ ...data, rows }, { hours }), pl = count(p.late), pf = count(p.failed), pt = p.fast + pl + pf
    if (!p.collected && !p.results && !pf) continue
    lines.push(`- ${name}: ① ${p.collected} · ② ${count(p.excluded)} · ③ ${pt} = ④ ${p.fast}${pt ? ` (${Math.floor((p.fast * 1000) / pt) / 10}%)` : ''} · ⑤ ${pl} · ⑥ ${pf}`)
  }
  return lines.join('\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(renderIntakeFlowReport(JSON.parse(readFileSync(0, 'utf8'))))
}
