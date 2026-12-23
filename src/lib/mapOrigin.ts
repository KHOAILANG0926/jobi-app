// 메인 지도 출발 위치(대표 2026-12-22): 브라우저 저장소에는 위치를 두지 않는다.
// - 방문 간 기억 = 로그인 사용자가 직접 고른 지역 '이름'만, 서버 계정 설정(user_profiles.map_region)에(components/home/useAccountMapRegion.ts).
// - 현재 위치(GPS)·지도에서 찍은 점의 좌표는 저장하지도 서버로 보내지도 않는다.
// - 아래 값은 메모리에만 있다: 같은 방문에서 공고를 보고 돌아왔을 때 지도가 그대로이게 하고, 새로고침·탭 닫기로 사라진다.
import { REGION_MACRO_TABS } from '../data/jobRegions'
import type { MapJobPoint } from './homeMapFilters'
import type { HomeMapViewport } from '../types/homeMap'
import type { MapBounds } from './mapR1'

export type MapOrigin =
  | { kind: 'user'; point: MapJobPoint; accuracyMeters: number }
  | { kind: 'region'; label: string; point: MapJobPoint }
  | { kind: 'chosen'; point: MapJobPoint }

/** 이번 방문(메모리)에서만 쓰는 지도 상태 */
export const mapVisit: { origin: MapOrigin | null; viewport: HomeMapViewport | null; bounds: MapBounds | null } = { origin: null, viewport: null, bounds: null }

/** 지역 선택 목록에 있는 이름만 계정에 저장하고 되살린다(좌표·임의 글자 차단). */
export function mapRegionLabel(value: unknown): string | null {
  return typeof value === 'string' && REGION_MACRO_TABS.some((tab) => tab.provinces.some((p) => p.label === value)) ? value : null
}
