import type { HomeMapMarker } from './HomeMapTypes'

/** One physical pin per exact workplace point, retaining every job id. */
export function groupHomeMapMarkers(markers: HomeMapMarker[]): HomeMapMarker[][] {
  const groups = new Map<string, HomeMapMarker[]>()
  for (const marker of markers) {
    const key = `${marker.lat},${marker.lng}`
    const group = groups.get(key)
    if (group) { if (!group.some(m => m.id === marker.id)) group.push(marker) }
    else groups.set(key, [marker])
  }
  return [...groups.values()]
}

/** 묶인 공고가 모두 반경 밖이면 그 핀(묶음)을 회색으로 그린다. 하나라도 반경 안이면 빨간색 그대로 — 지도 네 종류 공용. */
export function paintFar(element: HTMLElement, markers: HomeMapMarker[]): void {
  if (!markers.length || !markers.every((m) => m.far)) return
  element.classList.add('is-far')
  element.style.filter = 'grayscale(1) brightness(1.15)'
  element.style.opacity = '.8'
}
