// Lee 2026-11-26 "같은 공장을 다시 묻지 않게": 같은 회사 + 같은 사업장 확정 좌표(DB location_site_memory)가 있으면 Google을 부르지 않는다.
// 같은 사업장 판정 자체는 DB(supabase/tests/location_site_memory.local.sql). 여기서는 위치 확인 순서·출처·충돌 처리.
import { precheckJob, precheckVerdict } from './locationPrecheck.ts'
import { agreedSiteMemory, resolveAutoLocation } from './autoLocationResolver.ts'
function assert(v: unknown, m: string) { if (!v) throw new Error(m) }

let asked = 0
const place = { places: [{ id: 'hj1', displayName: { text: 'Công ty TNHH Hojeong Vina' }, formattedAddress: 'Lô C3, KCN Quế Võ, Bắc Ninh', location: { latitude: 21.18, longitude: 106.07 }, types: ['establishment'] }] }
type Hit = { lat: number; lng: number; source: string }
const deps = (memory: (() => Promise<Hit[]>) | null) => ({
  async cached() { return null }, async cache() {},
  async reserve() { return true }, async request() { return [] },
  async google() { asked++; return place },
  async withinAdministrativeArea() { return true },
  ...(memory ? { siteMemory: memory } : {}),
})
const job = precheckJob({ company: 'CTY HOJEONG VINA', location: 'Bắc Ninh', addresses: ['lô C3 KCN Que Vo, Bắc Ninh'] })!

// 1) 기억이 있으면 Google을 부르지 않고 그 좌표, 원래 출처(Google)를 앞에 둔다(위치 원본 출처 표시 유지)
asked = 0
const r1 = await resolveAutoLocation(job, deps(async () => [{ lat: 21.15, lng: 106.15, source: 'Google' }]))
assert(precheckVerdict(r1).findable && asked === 0, `memory hit must skip Google (asked ${asked})`)
assert(r1.kind === 'exact' && (r1 as Hit).lat === 21.15 && /^Google .*site memory/.test(String((r1 as Hit).source)), 'memory point + Google origin: ' + JSON.stringify(r1))

// 2) 기억이 없으면 예전처럼 Google
asked = 0
const r2 = await resolveAutoLocation(job, deps(async () => []))
assert(precheckVerdict(r2).findable && asked === 1, `no memory → Google once (asked ${asked})`)

// 3) 기억 조회 실패는 '없음' — 위치 확인을 막지 않는다
asked = 0
const r3 = await resolveAutoLocation(job, deps(async () => { throw new Error('db down') }))
assert(precheckVerdict(r3).findable && asked === 1, `memory failure → Google (asked ${asked})`)

// 4) 같은 사업장 기억이 서로 다른 곳(300m 넘게)을 가리키면 쓰지 않고 Google로(다른 지점 병합 금지)
asked = 0
const r4 = await resolveAutoLocation(job, deps(async () => [{ lat: 21.15, lng: 106.15, source: 'Google' }, { lat: 21.2, lng: 106.2, source: 'VietMap' }]))
assert(asked === 1 && (r4 as Hit).lat === 21.18 && /memory:conflict/.test(String(r4.evidence ?? '')) === false, `conflict → Google place (asked ${asked})`)
assert(agreedSiteMemory([{ lat: 21.15, lng: 106.15, source: 'a' }, { lat: 21.1501, lng: 106.1501, source: 'b' }])?.source === 'a', 'close points agree')
assert(agreedSiteMemory([{ lat: 0, lng: 0, source: 'bad' }]) === null, 'invalid point is not memory')

// 5) 기억 기능이 없는 호출(예전 deps)은 그대로
asked = 0
const r5 = await resolveAutoLocation(job, deps(null))
assert(precheckVerdict(r5).findable && asked === 1, 'old deps unchanged')

// 6) 행정구역만 적힌 주소는 사업장이 아니다 — 같은 회사·같은 지역 글자여도 기억을 묻지 않는다(다른 지점 병합 금지).
//    실제 2026-12-11 Muaban 71410531(#7667 VINAMILK, 주소 "Huyện Thuận Thành, Bắc Ninh"): 12-08 #7513의 매장 좌표가 지도 검색 없이 그대로 붙었다.
let memoryAsked = 0
const areaJob = precheckJob({ company: 'VINAMILK', location: 'Huyện Thuận Thành, Bắc Ninh', addresses: ['Huyện Thuận Thành, Bắc Ninh'] })!
asked = 0
const r6 = await resolveAutoLocation(areaJob, { ...deps(async () => { memoryAsked++; return [{ lat: 21.0550379, lng: 106.0870153, source: 'source_evidence' }] }), async google() { asked++; return { places: [] } } })
assert(memoryAsked === 0, `region-only address must not ask site memory (asked ${memoryAsked})`)
assert(!/site memory/.test(String((r6 as { source?: string }).source ?? '')) && asked >= 1, `region-only address goes to map search, not memory (google ${asked}): ` + JSON.stringify(r6))
// 공단·번지처럼 장소를 가리키는 주소는 그대로 기억을 쓴다(1번과 같은 길) — 지역 이름이 뒤에 붙어도 같다
memoryAsked = 0
const parkJob = precheckJob({ company: 'CTY HOJEONG VINA', location: 'Bắc Ninh', addresses: ['KCN Quế Võ, Huyện Quế Võ, Bắc Ninh'] })!
const r7 = await resolveAutoLocation(parkJob, deps(async () => { memoryAsked++; return [{ lat: 21.15, lng: 106.15, source: 'Google' }] }))
assert(memoryAsked === 1 && /site memory/.test(String((r7 as { source?: string }).source ?? '')), 'park address still uses site memory: ' + JSON.stringify(r7))

console.log('siteMemory.test: all assertions passed')

{
// 8) 다른 회사의 같은 근무지(대표 2026-12-17 설계 3, 47건 원문 16 LG ↔ #7854 Công ty Spiral — 주소는 실제 원문 모양): 같은 사업장 판정은 workplaceIdentity.sameWorkplace(그 파일 시험).
//    회사가 달라도(LG ↔ #7854 Công ty Spiral) 같은 사업장 확정 줄이면 지도 검색 없이 그 좌표
let anchorAsked = ''
const lg = 'Điện Máy Xanh – Lô A1 và A2, Thửa đất 50 và 51, Khu dân cư dịch vụ Đồng Khu, P. Đình Bảng, TX. Từ Sơn, T. Bắc Ninh'
const spiral = 'Cửa hàng điện máy – Lô A1 & A2, Thửa đất 50 & 51, Khu dân cư dịch vụ Đồng Khu, Phường Từ Sơn, Tỉnh Bắc Ninh'
asked = 0
const base = {
  async cached() { return null }, async cache() {}, async reserve() { return true }, async request() { return [] },
  async google() { asked++; return { places: [] } }, async withinAdministrativeArea() { return true },
}
const lgJob = precheckJob({ company: 'LG', location: 'Bắc Ninh', addresses: [lg] })!
const w1 = await resolveAutoLocation(lgJob, { ...base, async workplaceMemory(a: string) { anchorAsked = a; return [{ lat: 21.08682, lng: 105.96481, source: 'source_evidence', rawAddress: spiral }] } })
assert(anchorAsked === 'Đồng Khu' && asked === 0 && precheckVerdict(w1).findable, `workplace memory hit skips map search (asked ${asked}): ` + JSON.stringify(w1))
assert(w1.kind === 'exact' && /^source_evidence .*workplace memory/.test(String((w1 as { source?: string }).source)), 'origin kept: ' + JSON.stringify(w1))
// 같은 구역 글자가 든 다른 사업장 줄은 쓰지 않는다 → 지도 검색으로
asked = 0
const w2 = await resolveAutoLocation(lgJob, { ...base, async workplaceMemory() { return [{ lat: 21.08, lng: 105.96, source: 'Google', rawAddress: spiral.replace('A1 & A2', 'B7') }] } })
assert(asked >= 1 && !/workplace memory/.test(String((w2 as { source?: string }).source ?? '')), 'other parcel in the same area is not reused')
// 같은 사업장 줄끼리 300m 넘게 어긋나면 쓰지 않는다
asked = 0
const w3 = await resolveAutoLocation(lgJob, { ...base, async workplaceMemory() { return [{ lat: 21.08682, lng: 105.96481, source: 'a', rawAddress: spiral }, { lat: 21.1, lng: 106.0, source: 'b', rawAddress: spiral }] } })
assert(asked >= 1 && !/workplace memory/.test(String((w3 as { source?: string }).source ?? '')), 'conflicting memory is not used')
// 조회 실패는 '없음'
asked = 0
await resolveAutoLocation(lgJob, { ...base, async workplaceMemory() { throw new Error('db down') } })
assert(asked >= 1, 'memory failure falls back to map search')
}
