// 지도 위치 저장 규칙(대표 2026-12-22): 브라우저 저장소에 위치를 두지 않고, 계정에는 지역 목록에 있는 이름만 저장한다.
// 앱 타입 검사에 node 형식이 없어 다른 시험(privacyPolicy.test.ts)과 같은 방식으로 동적 가져오기
import { mapRegionLabel, mapVisit } from './mapOrigin.ts'
const eq = (a: unknown, b: unknown, m: string) => { if (a !== b) throw new Error(`${m}: ${String(a)} !== ${String(b)}`) }
eq(mapVisit.origin, null, '새 방문은 정한 위치 없음 → 기본 Hà Nội')
eq(mapRegionLabel('Bắc Ninh'), 'Bắc Ninh', '목록의 지역')
eq(mapRegionLabel('TP. Hồ Chí Minh'), 'TP. Hồ Chí Minh', '목록의 지역')
for (const bad of ['21.0285,105.8542', 'Vị trí hiện tại', 'bắc ninh', '', null, undefined, { lat: 21, lng: 105 }]) eq(mapRegionLabel(bad), null, '목록에 없는 값은 저장·복원하지 않음')

const fsModule = 'node:fs'
const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as { readFileSync(u: URL, enc: 'utf8'): string }
for (const file of ['./mapOrigin.ts', '../components/home/useAccountMapRegion.ts', './mapR1.ts', './accountProfileStorage.ts', '../components/home/DesktopHomeMapExplorer.tsx', '../components/home/HomeMapExplorer.tsx']) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
  if (/localStorage|sessionStorage|kvLocal|kvSession|indexedDB|document\.cookie/.test(source)) throw new Error(`${file}: 지도 위치 코드는 브라우저 저장소를 쓰지 않는다`)
}
console.log('mapOrigin.test.ts: all assertions passed')
