// 지도 출발 위치 기억(대표 2026-12-21): 저장한 위치만 되살리고, 망가진·베트남 밖 값은 버려 기본(Hà Nội)으로 간다.
import { readOrigin } from './mapOrigin.ts'
const eq = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`) }
eq(readOrigin(null), null, '저장 없음 → 기본 위치')
eq(readOrigin('not json'), null, '망가진 값 → 기본 위치')
eq(readOrigin(JSON.stringify({ kind: 'region', label: 'Bắc Ninh', point: { lat: 21.18, lng: 106.07 } })), { kind: 'region', label: 'Bắc Ninh', point: { lat: 21.18, lng: 106.07 } }, '지역 선택 기억')
eq(readOrigin(JSON.stringify({ kind: 'chosen', point: { lat: 21.1, lng: 106 } })), { kind: 'chosen', point: { lat: 21.1, lng: 106 } }, '지도에서 고른 위치 기억')
eq(readOrigin(JSON.stringify({ kind: 'user', point: { lat: 21.1, lng: 106 }, accuracyMeters: 30 })), { kind: 'user', point: { lat: 21.1, lng: 106 }, accuracyMeters: 30 }, 'Gần tôi 위치 기억')
eq(readOrigin(JSON.stringify({ kind: 'chosen', point: { lat: 37.5, lng: 127 } })), null, '베트남 밖 좌표 → 버림')
eq(readOrigin(JSON.stringify({ kind: 'region', label: '', point: { lat: 21.1, lng: 106 } })), null, '이름 없는 지역 → 버림')
eq(readOrigin(JSON.stringify({ kind: 'other', point: { lat: 21.1, lng: 106 } })), null, '모르는 종류 → 버림')
console.log('mapOrigin.test.ts: all assertions passed')
