import { useCallback, useState } from 'react'
import { mapVisit } from '../../lib/mapOrigin'

export type OriginState = { status: 'idle' | 'loading' | 'denied' | 'unsupported'; point?: undefined } | { status: 'ready'; point: { lat: number; lng: number } }

/** 현재 위치(사용자가 버튼을 눌렀을 때만 요청). 기준 위치는 "검색 출발점"일 뿐 공고 좌표가 아니다(lib/homeMapFilters 원칙).
 *  받은 위치는 웹 지도와 같은 창 기억(lib/mapOrigin)에 두어 화면을 옮기거나 새로고침해도 유지한다(창을 닫거나 로그아웃하면 지워짐). */
export function useOrigin(): { origin: OriginState; request: () => void } {
  const [origin, setOrigin] = useState<OriginState>(() => { const o = mapVisit.origin; return o?.kind === 'user' ? { status: 'ready', point: o.point } : { status: 'idle' } })
  const request = useCallback(() => {
    if (!('geolocation' in navigator)) { setOrigin({ status: 'unsupported' }); return }
    setOrigin({ status: 'loading' })
    navigator.geolocation.getCurrentPosition(
      (p) => { const point = { lat: p.coords.latitude, lng: p.coords.longitude }; mapVisit.origin = { kind: 'user', point, accuracyMeters: p.coords.accuracy }; setOrigin({ status: 'ready', point }) },
      () => setOrigin({ status: 'denied' }),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    )
  }, [])
  return { origin, request }
}
