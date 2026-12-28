// 공고 작성 지도에서 누른 자리의 주소(대표 2026-12-28 "지도 누르면 바로 주소 뜨게"). 지도 답(VietMap Reverse v4)에서 번지·도로와 지금 동·성 이름만 꺼낸다.
// 작성자가 고칠 수 있는 입력칸을 채우는 값일 뿐이다 — 공고 위치(핀)는 작성자가 누른 좌표 그대로다.

/** 하루에 이 기능이 쓸 수 있는 데까지(VietMap 하루 250회를 함께 세는 기존 표). 나머지는 관리자·공고 위치 찾기 몫으로 남긴다. */
export const PIN_DAILY_LIMIT = 150
/** 이보다 먼 결과의 번지는 다른 집이다 — 길 이름만 쓴다(km). */
const SAME_HOUSE_KM = 0.03
/** 이보다 멀면 다른 길일 수 있어 동·성만 쓴다(km). */
const SAME_STREET_KM = 0.1

export function readPin(raw) {
  const lat = raw?.lat, lng = raw?.lng
  return typeof lat === 'number' && typeof lng === 'number' && lat >= 8 && lat <= 24 && lng >= 102 && lng <= 110 ? { lat, lng } : null
}

const text = (v) => (typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : '')
const unit = (hit, type) => text((Array.isArray(hit?.boundaries) ? hit.boundaries : []).find((b) => b?.type === type)?.full_name)

/** 가게·회사 이름은 주소가 아니다 — 주소 결과의 이름, 업체 결과는 주소 줄에서 동 이름 앞부분만. */
function streetOf(hit) {
  const km = Number(hit?.distance)
  if (!Number.isFinite(km) || km > SAME_STREET_KM) return ''
  const poi = /:POI:/i.test(String(hit?.ref_id ?? ''))
  const ward = unit(hit, 2).toLowerCase(), address = text(hit?.address)
  const cut = ward ? address.toLowerCase().indexOf(ward) : -1
  const line = poi ? (cut > 0 ? address.slice(0, cut).replace(/[\s,]+$/, '') : '') : text(hit?.name)
  if ([ward, unit(hit, 0).toLowerCase()].includes(line.toLowerCase())) return ''
  return km <= SAME_HOUSE_KM ? line : line.replace(/^(?:số\s*)?\d+[\p{L}\d/.-]*\s+(?=\p{L})/iu, '')
}

export function pinAddress(hits) {
  const list = Array.isArray(hits) ? hits : []
  const area = list.find((h) => unit(h, 0) && unit(h, 2))
  if (!area) return null
  const same = list.filter((h) => unit(h, 2) === unit(area, 2) && unit(h, 0) === unit(area, 0))
  return { street: same.map(streetOf).find(Boolean) ?? '', ward: unit(area, 2), province: unit(area, 0) }
}
