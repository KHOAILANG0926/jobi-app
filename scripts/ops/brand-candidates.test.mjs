// 브랜드 채용관 후보 점검 시험(Lee 2026-12-04). 실제 데이터 파일이 규칙을 지키는지와, 규칙이 실제 위반을 잡는지(음성 사례)를 함께 본다.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { analyzeCandidates, companyCollisions, migrationBrandSlugs, registrationSql } from './brand-candidates.mjs'

const data = JSON.parse(readFileSync('data/brand-candidates.json', 'utf8'))
const { inserted, allText } = migrationBrandSlugs()

// 1) 실제 데이터: 오류 0, migration 등록 현황과 일치, 보류 업종 때문에 나머지가 막히지 않음.
const real = analyzeCandidates(data, { insertedSlugs: inserted, migrationText: allText })
assert.deepEqual(real.errors, [], real.errors.join('\n'))
assert.ok(inserted.has('jollibee') && inserted.has('joythai') && inserted.has('wallace'), 'migration 브랜드 slug 읽기')
assert.ok(!inserted.has('cafe') && !inserted.has('restaurant'), '업종 허용 목록(check) 따옴표 묶음을 브랜드로 읽지 않음')
assert.ok(data.brands.filter((b) => b.status === 'registered').length >= 17, '기존 등록 17개 보존')
assert.ok(data.brands.some((b) => b.status === 'candidate'), '보류가 아닌 후보가 있음(제한 업종이 전체를 막지 않음)')
for (const b of data.brands.filter((x) => x.status === 'held')) assert.ok(b.holdReason, `${b.slug} 보류 사유`)
assert.equal(real.ready.length, 0, '확인(verified) 전에는 등록 준비 0건')

const base = () => ({ allowedCategories: ['cafe', 'fastfood'], pendingCategories: { mart: 'category_pending' }, brands: [] })
const mk = (o) => ({ slug: 'a-cafe', name: 'A Cafe', category: 'cafe', aliases: ['A Cafe House'], status: 'candidate', ...o })
const errs = (brands) => analyzeCandidates({ ...base(), brands }).errors.join('\n')

// 2) 음성 사례
assert.match(errs([mk({ aliases: ['Coffee'] })]), /범용 단독 별칭/, '범용 단독 별칭 거부')
assert.match(errs([mk(), mk({ slug: 'a-cafe-2', name: 'B Cafe', aliases: ['A Cafe House Bắc Ninh'] })]), /별칭 충돌/, '다른 브랜드 별칭이 서로 포함되면 충돌')
assert.match(errs([mk(), mk({ slug: 'a-cafe', name: 'Other', aliases: ['Other Cafe'] })]), /slug 중복/, 'slug 중복')
assert.match(errs([mk({ status: 'verified' })]), /evidence\.url/, 'verified는 공식 출처 필요')
assert.match(errs([mk({ status: 'verified', evidence: { url: 'https://x.vn', branches: 2, verifiedOn: '2026-12-04' }, collisionCheckedOn: '2026-12-04', color: '#112233' })]), /지점 3곳/, '지점 3곳 미만 거부')
assert.match(errs([mk({ status: 'verified', evidence: { url: 'https://x.vn', branches: 3, verifiedOn: '2026-12-04' }, color: '#112233' })]), /충돌 표 확인일/, '충돌 확인 없이 verified 불가')
assert.match(errs([mk({ category: 'mart' })]), /아직 없는 업종/, '없는 업종은 held로만')
assert.equal(errs([mk({ category: 'mart', status: 'held', holdReason: 'category_pending' })]), '', '업종 대기 보류는 허용')
assert.match(errs([mk({ status: 'held' })]), /holdReason/, '보류는 사유 필요')
assert.match(errs([{ ...mk(), status: 'registered' }]), /^$|migration/, 'registered 확인은 migration 본문이 있을 때만')
const warn = analyzeCandidates({ ...base(), brands: [mk({ aliases: ['KFC'] })] }).warnings.join()
assert.match(warn, /짧은 별칭/, '짧은 별칭은 경고')

// 3) 회사명 대조(이중 매칭 표)
const two = { brands: [mk({ slug: 'x', aliases: ['Alpha Coffee'] }), mk({ slug: 'y', name: 'Y', aliases: ['Coffee Beta'] })] }
const c = companyCollisions(two, ['Alpha Coffee Beta Hà Nội', 'Alpha Coffee Bắc Ninh', 'ADTEK'])
assert.equal(c.overlaps.length, 1, '한 글이 두 브랜드에 맞으면 이중 매칭')
assert.equal(c.perAlias.find((p) => p.slug === 'x').count, 2)

// 4) 등록 SQL 초안: 공고 이미지 적용 칸은 건드리지 않고(기본 false), 확인된 항목만 담는다.
const ready = { slug: 'new-brand', name: "New 'Brand'", category: 'cafe', aliases: ['New Brand', 'NewBrand'], color: '#112233', domain: 'newbrand.vn', status: 'verified',
  evidence: { url: 'https://newbrand.vn/', branches: 5, verifiedOn: '2026-12-04', note: '공식 지점 5곳' }, collisionCheckedOn: '2026-12-04' }
assert.equal(analyzeCandidates({ ...base(), brands: [ready] }).ready.length, 1, '확인 끝난 브랜드는 등록 준비')
const sql = registrationSql([ready])
assert.match(sql, /insert into public\.job_brands/)
assert.match(sql, /'New ''Brand'''/, '따옴표 이스케이프')
assert.match(sql, /\('new-brand', 'New Brand', true\)/, '첫 별칭이 대표')
assert.doesNotMatch(sql, /apply_logo_to_jobs\s*=|set\s+apply_logo_to_jobs/i, '공고 이미지 적용 칸을 켜지 않음')
assert.equal(registrationSql([]), '')
console.log('brand-candidates.test.mjs: 통과')
