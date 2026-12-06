// 브랜드 로고 수평 전개(Lee 2026-11-01) — 공고 회사 이름이 브랜드와 맞을 때만, 공식 사이트 domain이 있을 때만
import { brandLogoFor } from './brandLogo.ts'
function eq(got: unknown, want: unknown, name: string) { if (got !== want) throw new Error(`${name}: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`) }
const brands = [
  { id: 1, name: 'Highlands Coffee', matchKeys: ['Highlands Coffee'], category: 'cafe', linkTo: 'Highlands Coffee', domain: 'highlandscoffee.com.vn', initial: 'H', color: '#b22830', featured: true },
  { id: 2, name: 'Tamba Coffee', matchKeys: ['Tamba Coffee'], category: 'cafe', linkTo: 'Tamba Coffee', initial: 'T', color: '#8b4513', featured: true },
] as never
eq(brandLogoFor({ company: 'Highlands Coffee Mường Thanh Bắc Ninh', title: 'x' }, brands), 'https://www.google.com/s2/favicons?sz=128&domain=highlandscoffee.com.vn', '#5157 brand logo')
eq(brandLogoFor({ company: 'Tamba Coffee Bắc Ninh', title: 'x' }, brands), undefined, 'brand without official domain → no logo')
eq(brandLogoFor({ company: 'ADTEK', title: 'Việc làm' }, brands), undefined, 'not a brand')

// Lee 2026-12-04: 새 브랜드(공고 이미지 적용 꺼짐)는 domain이 있어도 공고 대표 이미지·검사표 판정에 쓰이지 않고, 채용관 로고는 그대로 보인다.
import { brandFor, brandImageUrl } from './brandLogo.ts'
import { jobRepresentativeImageUrl } from './companyLogo.ts'
import { assembleBrands } from './brandRows.ts'
const off = { id: 3, name: 'New Brand', matchKeys: ['New Brand'], category: 'cafe', linkTo: 'New Brand', domain: 'newbrand.vn', logoUrl: '/brand-logos/new-brand.png', applyLogoToJobs: false, initial: 'N', color: '#000', featured: false } as never
const on = { ...(off as object), applyLogoToJobs: true } as never
const job = { company: 'New Brand Bắc Ninh', title: 'x', category: 'am_thuc_do_uong' as const }
eq(brandLogoFor(job, [off]), undefined, 'flag off → no job logo')
eq(brandFor(job, [off]), undefined, 'flag off → brandFor ignores it')
eq(brandImageUrl(off), '/brand-logos/new-brand.png', 'flag off → hall logo still shown')
eq(brandLogoFor(job, [on]), '/brand-logos/new-brand.png', 'flag on → job logo')
eq(jobRepresentativeImageUrl(job, [off]), jobRepresentativeImageUrl(job, []), 'flag off → job image identical to before the brand existed')
// 칸이 없는 예전 응답은 예전 동작(domain 있으면 로고)을 유지한다.
const [legacy] = assembleBrands([{ id: 9, name: 'Old', category: 'cafe', domain: 'old.vn', initial: 'O', color: '#111', featured: false }], [{ brand_id: 9, alias: 'Old Cafe', is_primary: true }])
eq(legacy.applyLogoToJobs, undefined, 'row without the column → undefined')
eq(brandLogoFor({ company: 'Old Cafe Hà Nội', title: 'x' }, [legacy]), 'https://www.google.com/s2/favicons?sz=128&domain=old.vn', 'row without the column → legacy behaviour')
const [flagged] = assembleBrands([{ id: 10, name: 'Fl', category: 'cafe', domain: 'fl.vn', apply_logo_to_jobs: false, initial: 'F', color: '#111', featured: false }], [{ brand_id: 10, alias: 'Fl Cafe', is_primary: true }])
eq(flagged.applyLogoToJobs, false, 'row with the column → value')
// Lee 2026-12-06: 맞는 브랜드가 여럿이면 다른 브랜드 로고를 붙이지 않는다 — 회사 이름의 가장 긴 별칭이 하나로 갈릴 때만 그 브랜드, 아니면 로고 없음.
const mk = (id: number, name: string, keys: string[]) => ({ id, name, matchKeys: keys, category: 'retail', linkTo: name, domain: `b${id}.vn`, logoUrl: `/brand-logos/b${id}.png`, initial: 'X', color: '#111', featured: false }) as never
const lotte = [mk(1, 'Lotte Mart', ['Lotte Mart']), mk(2, 'Lotteria', ['Lotteria']), mk(3, 'Lotte Cinema', ['Lotte Cinema'])]
eq(brandLogoFor({ company: 'Lotteria Bắc Ninh', title: 'Nhân viên Lotte Mart' }, lotte), '/brand-logos/b2.png', 'company key wins over title key')
eq(brandLogoFor({ company: 'Công ty ABC', title: 'Lotteria hoặc Lotte Mart' }, lotte), undefined, 'two brands only in title → no logo')
eq(brandLogoFor({ company: 'Lotte Mart Lotte Mart', title: 'x' }, [...lotte, mk(4, 'Lotte Mart 2', ['Lotte Mart'])]), undefined, 'two brands with the same company key → no logo')
eq(brandLogoFor({ company: 'Lotte Mart Bắc Ninh', title: 'x' }, [mk(5, 'Lotte', ['Lotte']), ...lotte]), '/brand-logos/b1.png', 'longest company key wins over a shorter shared prefix')
eq(brandFor({ company: 'Lotte Cinema Hà Nội', title: 'x' }, lotte)?.name, 'Lotte Cinema', 'single match → brand')
console.log('brandLogo: passed')
