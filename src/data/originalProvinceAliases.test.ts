// 성 별칭의 단일 원천(policy/province-names.json)이 경계 자료(originalProvinceBoundaries)의 key·aliases와 한 글자도 어긋나지 않게 지킨다.
// 카드 글자 정리가 가벼운 표를 쓰도록 떼어 낸 것이라, 경계 자료나 정책 파일이 바뀌면 이 시험이 실패해 맞추게 한다.
import { ORIGINAL_PROVINCES } from './originalProvinceBoundaries.ts'
import { ORIGINAL_PROVINCE_ALIASES } from './originalProvinceAliases.ts'
import { PROVINCE_ALIAS_ENTRIES } from '../lib/provinceNames.mjs'

const expected = ORIGINAL_PROVINCES.flatMap((a) => a.aliases)
if (JSON.stringify(ORIGINAL_PROVINCE_ALIASES) !== JSON.stringify(expected)) {
  throw new Error('FAIL: policy/province-names.json의 별칭이 originalProvinceBoundaries의 aliases와 다름 — 맞춘다')
}
if (JSON.stringify(PROVINCE_ALIAS_ENTRIES.map((p) => p.key)) !== JSON.stringify(ORIGINAL_PROVINCES.map((a) => a.key))) {
  throw new Error('FAIL: policy/province-names.json의 key 순서가 originalProvinceBoundaries와 다름')
}
console.log('originalProvinceAliases: matches boundaries aliases (' + expected.length + ')')
