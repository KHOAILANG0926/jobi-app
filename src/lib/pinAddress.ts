// 공고 작성 지도에서 누른 자리의 주소를 입력칸에 채운다(대표 2026-12-28). 작성자가 직접 쓴 칸은 바꾸지 않는다.
import { normalizeViText } from './jobCoords'

export interface PinAddress { street: string; ward: string; province: string }

export async function fetchPinAddress(pin: { lat: number; lng: number }): Promise<PinAddress | null> {
  try {
    const res = await fetch('/api/location-hook', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin }) })
    const got = res.ok ? await res.json() : null
    return got?.address && typeof got.address.province === 'string' ? got.address as PinAddress : null
  } catch { return null }
}

/** 지도가 준 이름을 우리 선택 목록의 이름으로: 글자 그대로 → 성조만 다름 → 앞말(Tỉnh·Thành phố, Phường·Xã)만 다름. 뒤의 둘은 하나뿐일 때만. */
export function sameName(name: string, list: readonly string[]): string {
  const low = (v: string) => v.normalize('NFC').toLowerCase().trim()
  const bare = (v: string) => low(v).replace(/^(tỉnh|thành phố|phường|xã|đặc khu)\s+/, '')
  const exact = list.find((x) => low(x) === low(name))
  if (exact) return exact
  for (const same of [normalizeViText, bare]) {
    const hits = list.filter((x) => same(x) !== '' && same(x) === same(name))
    if (hits.length === 1) return hits[0]!
  }
  return ''
}

/** 비어 있거나 지난번 지도가 채운 칸만 새 값으로 바꾼다. 직접 고른 성과 다른 곳이면 아무것도 채우지 않는다.
 *  auto = 이번에 지도가 채운 값(직접 쓴 칸은 빈 글자) — 다음에 누를 때 last로 넘긴다. */
export function fillFromPin(now: PinAddress, last: PinAddress | null, got: PinAddress, provinces: readonly string[], wardsOf: Record<string, readonly string[]>): { next: PinAddress; auto: PinAddress } {
  const free = (k: keyof PinAddress) => !now[k].trim() || now[k] === last?.[k]
  const province = sameName(got.province, provinces)
  if (!province || (now.province !== province && !free('province'))) return { next: { province: now.province, ward: now.ward, street: now.street }, auto: last ?? { province: '', ward: '', street: '' } }
  const auto = {
    province: free('province') ? province : '',
    ward: free('ward') || now.province !== province ? sameName(got.ward, wardsOf[province] ?? []) : '',
    street: free('street') ? got.street : '',
  }
  return { next: { province, ward: free('ward') || now.province !== province ? auto.ward : now.ward, street: free('street') ? auto.street : now.street }, auto }
}
