/**
 * 브랜드 27업종 — 확정 목록(대표 2026-12-04, 번호는 대표 목록 순서). 전문 레스토랑은 1번 일반 식당에 통합했고 나머지는 합치거나 지우지 않는다.
 * 기존 7분류(`BrandCategoryId`, DB `job_brands.category`)는 그대로이며, 업종은 그 아래의 세부 층(DB `job_brands.industry`)이다.
 *  - displayCategory: 지금 채용관 화면(V3·승인된 틀)이 그 업종 브랜드를 묶는 기존 분류. null = 화면에 묶을 기존 분류가 없어 등록을 보류한다
 *    (화면 디자인과 분류 CHECK를 바꾸지 않고, 대표가 표시 방식을 정한 뒤 해제).
 *  - restriction: 기존 정책상 제한 업종. 제한 업종은 등록 보류로만 관리하고 다른 업종 작업을 막지 않는다.
 * 기존 브랜드의 업종은 기존 분류와 같은 값(재분류 0건). 판정·후보 점검은 이 목록 한 곳(scripts/ops/brand-candidates.mjs도 읽음).
 * 이 파일은 문자열 목록만 갖는다(번역·화면 글자는 표시 방식이 정해질 때 추가).
 */
import type { BrandCategoryId } from './brandDirectory'

export interface BrandIndustry {
  id: string
  /** 대표 목록 번호(1~27) */
  no: number
  /** 대표 목록의 이름 */
  ko: string
  displayCategory: BrandCategoryId | null
  restriction?: 'policy_restricted'
}

export const BRAND_INDUSTRIES: readonly BrandIndustry[] = [
  { id: 'restaurant', no: 1, ko: '일반 식당', displayCategory: 'restaurant' },
  { id: 'fastfood', no: 2, ko: '패스트푸드', displayCategory: 'fastfood' },
  { id: 'cafe', no: 3, ko: '카페·밀크티', displayCategory: 'cafe' },
  { id: 'bakery', no: 4, ko: '베이커리', displayCategory: 'bakery' },
  { id: 'convenience', no: 5, ko: '편의점', displayCategory: 'convenience' },
  { id: 'retail', no: 6, ko: '일반 소매점', displayCategory: 'retail' },
  { id: 'delivery', no: 7, ko: '배달 서비스', displayCategory: 'delivery' },
  { id: 'mart', no: 8, ko: '대형마트·슈퍼마켓', displayCategory: null },
  { id: 'department_mall', no: 9, ko: '백화점·쇼핑몰', displayCategory: null },
  { id: 'fashion', no: 10, ko: '의류·패션', displayCategory: null },
  { id: 'cosmetics', no: 11, ko: '화장품', displayCategory: null },
  { id: 'electronics', no: 12, ko: '휴대전화·전자제품', displayCategory: null },
  { id: 'furniture', no: 13, ko: '가구·인테리어', displayCategory: null },
  { id: 'books_stationery', no: 14, ko: '서점·문구', displayCategory: null },
  { id: 'pharmacy', no: 15, ko: '약국', displayCategory: null },
  { id: 'logistics', no: 16, ko: '택배·물류·창고', displayCategory: 'delivery' },
  { id: 'cinema', no: 17, ko: '영화관', displayCategory: null },
  { id: 'hotel_resort', no: 18, ko: '호텔·리조트', displayCategory: null },
  { id: 'theme_park', no: 19, ko: '놀이공원·테마파크', displayCategory: null },
  { id: 'fitness_sports', no: 20, ko: '헬스·스포츠', displayCategory: null },
  { id: 'education', no: 21, ko: '교육·학원', displayCategory: null },
  { id: 'auto_service', no: 22, ko: '주유·자동차 서비스', displayCategory: null },
  { id: 'beauty_salon', no: 23, ko: '미용·헤어숍', displayCategory: null },
  { id: 'medical', no: 24, ko: '병원·의료 서비스', displayCategory: null },
  { id: 'finance', no: 25, ko: '은행·금융', displayCategory: null, restriction: 'policy_restricted' },
  { id: 'security', no: 26, ko: '보안·경비', displayCategory: null },
  { id: 'dessert', no: 27, ko: '아이스크림·디저트', displayCategory: null },
]

export const BRAND_INDUSTRY_IDS: readonly string[] = BRAND_INDUSTRIES.map((i) => i.id)

export function brandIndustryById(id: string | null | undefined): BrandIndustry | undefined {
  return BRAND_INDUSTRIES.find((i) => i.id === id)
}

/** 브랜드의 업종. industry 칸이 비어 있으면(관리자 화면 등에서 칸 없이 만든 예전 줄) 기존 분류와 같은 값으로 본다. */
export function brandIndustryOf(brand: { industry?: string | null; category?: string | null }): string | null {
  return brand.industry ?? brand.category ?? null
}

/** 지금 화면에 묶을 수 있는(= 바로 등록할 수 있는) 업종인지. 제한 업종·표시 분류 없는 업종은 보류 대상. */
export function brandIndustryRegistrable(id: string | null | undefined): boolean {
  const i = brandIndustryById(id)
  return !!i && i.displayCategory != null && !i.restriction
}
