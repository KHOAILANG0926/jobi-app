// 지도 출발 위치 기억(대표 2026-12-21 "한 번 위치를 정하면 다음에 Hoàn Kiếm으로 가지 말고 그 위치로").
// 기본 위치는 그대로 하노이(Hoàn Kiếm 좌표). 사용자가 지역 선택·지도에서 고르기·Gần tôi로 정한 위치는
// 이 브라우저에만 저장하고(서버로 보내지 않음) 다음 방문 때 그 위치로 연다. PC·모바일 웹 지도가 같이 쓴다.
import { validPoint } from './mapR1'
import type { MapJobPoint } from './homeMapFilters'

export type MapOrigin =
  | { kind: 'user'; point: MapJobPoint; accuracyMeters: number }
  | { kind: 'region'; label: string; point: MapJobPoint }
  | { kind: 'chosen'; point: MapJobPoint }

export const ORIGIN_KEY = 'jobi.mapOrigin.v1'

export function readOrigin(raw: string | null): MapOrigin | null {
  if (!raw) return null
  try {
    const o = JSON.parse(raw)
    const point = o?.point && { lat: Number(o.point.lat), lng: Number(o.point.lng) }
    if (!point || !validPoint(point)) return null
    if (o.kind === 'region' && typeof o.label === 'string' && o.label.trim()) return { kind: 'region', label: o.label, point }
    if (o.kind === 'chosen') return { kind: 'chosen', point }
    if (o.kind === 'user') return { kind: 'user', point, accuracyMeters: Number.isFinite(Number(o.accuracyMeters)) ? Number(o.accuracyMeters) : 0 }
    return null
  } catch { return null }
}

export function loadOrigin(): MapOrigin | null {
  try { return readOrigin(localStorage.getItem(ORIGIN_KEY)) } catch { return null }
}

export function saveOrigin(origin: MapOrigin): void {
  try { if (validPoint(origin.point)) localStorage.setItem(ORIGIN_KEY, JSON.stringify(origin)) } catch { /* storage disabled */ }
}
