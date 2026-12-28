const assert = {
  equal(actual: unknown, expected: unknown, msg = '') { if (actual !== expected) throw new Error(msg || `${actual} !== ${expected}`) },
  deepEqual(actual: unknown, expected: unknown, msg = '') { if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(msg || `not equal: ${JSON.stringify(actual)} != ${JSON.stringify(expected)}`) },
}
import { filterAndSortJobs, parseJobSearchParamsFromQueryString } from './jobSearch.ts'
import type { Job } from '../types/job.ts'

// 2026-12-27 버그: 공개 검색 ?q=주방 → normalizeViText가 한글을 전부 지워 빈 검색어가 되고 전체 공고가 반환됐다.
// 제목/회사에 한글·중문이 섞인 공고 픽스처로 한글·혼합·베트남어 성조 무시·영문·brand 필터를 고정한다.
const jobs = [
  { id: 'kitchen-title', title: 'Nhân viên nhà bếp - 주방 보조', company: 'Công ty TNHH Hàn Quốc', location: 'Bắc Ninh' },
  { id: 'kitchen-company', title: 'Nhân viên văn phòng', company: 'Công ty TNHH 주방 Việt Nam', location: 'Bắc Ninh' },
  { id: 'phu-bep', title: 'Phụ bếp nhà hàng', company: 'Nhà hàng Sen', location: 'Hà Nội' },
  { id: 'kyocera', title: 'Nhân viên sản xuất KYOCERA', company: 'KYOCERA Việt Nam', location: 'Bắc Ninh' },
  { id: 'cjk-line', title: 'Nhân viên vận hành 生产线', company: 'Công ty TNHH Trung Quốc', location: 'Hải Phòng' },
].map((j) => ({ ...j, category: 'san_xuat_xay_dung', salary: 'Thỏa thuận', urgent: false } as Job))

const search = (q: string) => filterAndSortJobs(jobs, parseJobSearchParamsFromQueryString(`?q=${encodeURIComponent(q)}`), new Map()).map((j) => j.id)
const brand = (b: string) => filterAndSortJobs(jobs, parseJobSearchParamsFromQueryString(`?brand=${encodeURIComponent(b)}`), new Map()).map((j) => j.id)

// 한글 검색: 일치하는 공고만 (전체 통과 금지)
assert.deepEqual(search('주방'), ['kitchen-title', 'kitchen-company'], 'Korean query matches only jobs containing 주방 (title or company)')
// 한글 미일치: 0건
assert.deepEqual(search('존재하지않는단어'), [], 'unmatched Korean query returns nothing, not all jobs')
// 한글+라틴 혼합: 두 조건 모두 만족해야 한다 ('phu-bep'는 주방이 없어 제외)
assert.deepEqual(search('주방 Bếp'), ['kitchen-title'], 'mixed query requires both 주방 and bếp')
assert.deepEqual(search('주방Bếp'), ['kitchen-title'], 'mixed token without space also requires both')
assert.deepEqual(search('주방 KYOCERA'), [], 'mixed query with no job having both returns nothing')
// 베트남어 성조 무시 검색은 그대로 유지
assert.deepEqual(search('bep'), ['kitchen-title', 'phu-bep'], 'accent-insensitive Latin search still works (bep ↔ bếp)')
assert.deepEqual(search('BẾP'), ['kitchen-title', 'phu-bep'], 'case/accent-insensitive Latin search still works')
// 영문 검색 유지
assert.deepEqual(search('KYOCERA'), ['kyocera'], 'English query still works')
assert.deepEqual(search('kyocera'), ['kyocera'], 'English query is case-insensitive')
// 중문(비라틴) 검색도 같은 규칙
assert.deepEqual(search('生产'), ['cjk-line'], 'CJK query matches only the job containing it')
// 빈 검색어는 전체 반환
assert.deepEqual(search(''), jobs.map((j) => j.id), 'empty query returns all jobs')
assert.deepEqual(search('   '), jobs.map((j) => j.id), 'whitespace-only query returns all jobs')

// brandFilter도 같은 빈 정규화 버그가 있었다 (?brand=주방 → 전체 반환)
assert.deepEqual(brand('주방'), ['kitchen-title', 'kitchen-company'], 'Korean brand filter matches only 주방 jobs')
assert.deepEqual(brand('없는브랜드'), [], 'unmatched Korean brand filter returns nothing')
assert.deepEqual(brand('bep'), ['kitchen-title', 'phu-bep'], 'accent-insensitive brand filter still works')
assert.deepEqual(brand('KYOCERA'), ['kyocera'], 'English brand filter still works')

assert.equal(search('주방').length < jobs.length, true, 'Korean search must not return all postings')
console.log('jobSearch: Korean/CJK, mixed, accent-insensitive Latin, English, empty query and brand filter passed')
