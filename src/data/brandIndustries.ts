/**
 * 브랜드 업종 목록 — 대표 2026-12-04 확정 27업종(번호 = 대표 목록 번호; 전문 레스토랑은 1번 일반 식당에 통합, 나머지는 합치거나 지우지 않음)
 * + 대표 지시(2026-12-04 6번)로 검토 중인 추가 독립 업종 후보 1개(유아용품, no 28).
 * 이 배열이 브랜드 채용관 업종 선택 영역(웹 PC·모바일·앱·관리자)의 유일한 원본이다 — 배열 순서 = 화면 표시 순서
 * (기존 7분류 순서 그대로, 새 업종은 그 뒤에 대표 번호 순). 브랜드가 하나도 없는(= 공고가 없는) 업종은 기존 규칙대로 화면에 나오지 않는다(`groupBrandsByCategory`).
 *  - legacy: 기존 7분류(DB `job_brands.category`의 허용 값). 기존 브랜드는 업종 = 기존 분류(재분류 0건).
 *  - restriction: 기존 정책상 제한 업종 — 등록 보류로만 관리하고 다른 업종 작업은 막지 않는다.
 *  - proposed: 대표 확정 27개가 아닌 검토 중 후보(DB 업종 허용 값에 아직 없음 — 승인된 migration 뒤 사용).
 * 이 파일은 데이터만 갖는다(화면 글자 vi = 기존 BRAND_CATEGORY_LABELS와 같은 한 곳에서 씀).
 */
export const BRAND_INDUSTRIES = [
  { id: 'fastfood', no: 2, ko: '패스트푸드', vi: 'Fast food', legacy: true },
  { id: 'restaurant', no: 1, ko: '일반 식당', vi: 'Nhà hàng', legacy: true },
  { id: 'cafe', no: 3, ko: '카페·밀크티', vi: 'Cafe / Trà sữa', legacy: true },
  { id: 'bakery', no: 4, ko: '베이커리', vi: 'Bakery', legacy: true },
  { id: 'convenience', no: 5, ko: '편의점', vi: 'Cửa hàng tiện lợi', legacy: true },
  { id: 'retail', no: 6, ko: '일반 소매점', vi: 'Cửa hàng / Bán lẻ', legacy: true },
  { id: 'delivery', no: 7, ko: '배달 서비스', vi: 'Giao hàng / Dịch vụ', legacy: true },
  { id: 'mart', no: 8, ko: '대형마트·슈퍼마켓', vi: 'Siêu thị / Đại siêu thị' },
  { id: 'department_mall', no: 9, ko: '백화점·쇼핑몰', vi: 'Trung tâm thương mại' },
  { id: 'fashion', no: 10, ko: '의류·패션', vi: 'Thời trang' },
  { id: 'cosmetics', no: 11, ko: '화장품', vi: 'Mỹ phẩm' },
  { id: 'electronics', no: 12, ko: '휴대전화·전자제품', vi: 'Điện thoại / Điện máy' },
  { id: 'furniture', no: 13, ko: '가구·인테리어', vi: 'Nội thất' },
  { id: 'books_stationery', no: 14, ko: '서점·문구', vi: 'Sách / Văn phòng phẩm' },
  { id: 'pharmacy', no: 15, ko: '약국', vi: 'Nhà thuốc' },
  { id: 'logistics', no: 16, ko: '택배·물류·창고', vi: 'Vận chuyển / Kho bãi' },
  { id: 'cinema', no: 17, ko: '영화관', vi: 'Rạp chiếu phim' },
  { id: 'hotel_resort', no: 18, ko: '호텔·리조트', vi: 'Khách sạn / Resort' },
  { id: 'theme_park', no: 19, ko: '놀이공원·테마파크', vi: 'Công viên giải trí' },
  { id: 'fitness_sports', no: 20, ko: '헬스·스포츠', vi: 'Thể hình / Thể thao' },
  { id: 'education', no: 21, ko: '교육·학원', vi: 'Giáo dục / Trung tâm' },
  { id: 'auto_service', no: 22, ko: '주유·자동차 서비스', vi: 'Cây xăng / Dịch vụ ô tô' },
  { id: 'beauty_salon', no: 23, ko: '미용·헤어숍', vi: 'Làm đẹp / Tóc' },
  { id: 'medical', no: 24, ko: '병원·의료 서비스', vi: 'Y tế / Bệnh viện' },
  { id: 'finance', no: 25, ko: '은행·금융', vi: 'Ngân hàng / Tài chính', restriction: 'policy_restricted' },
  { id: 'security', no: 26, ko: '보안·경비', vi: 'Bảo vệ / An ninh' },
  { id: 'dessert', no: 27, ko: '아이스크림·디저트', vi: 'Kem / Tráng miệng' },
  { id: 'baby_products', no: 28, ko: '유아용품', vi: 'Mẹ và bé', proposed: true },
] as const

export type BrandIndustryId = (typeof BRAND_INDUSTRIES)[number]['id']
export type LegacyBrandCategoryId = Extract<(typeof BRAND_INDUSTRIES)[number], { legacy: true }>['id']
export interface BrandIndustry {
  id: BrandIndustryId
  no: number
  ko: string
  vi: string
  legacy?: true
  restriction?: 'policy_restricted'
  proposed?: true
}

export const BRAND_INDUSTRY_LIST: readonly BrandIndustry[] = BRAND_INDUSTRIES
export const BRAND_INDUSTRY_IDS: readonly string[] = BRAND_INDUSTRIES.map((i) => i.id)
export const LEGACY_BRAND_CATEGORY_IDS: readonly string[] = BRAND_INDUSTRIES.filter((i) => 'legacy' in i).map((i) => i.id)

export function brandIndustryById(id: string | null | undefined): BrandIndustry | undefined {
  return BRAND_INDUSTRY_LIST.find((i) => i.id === id)
}

/** 브랜드 표 한 줄의 업종: industry 칸이 있으면 그것, 비어 있으면(예전 줄·칸 없는 응답) 기존 분류와 같은 값. */
export function brandIndustryOf(row: { industry?: string | null; category?: string | null }): string | null {
  return row.industry ?? row.category ?? null
}

/** 기존 7분류인가(DB category 허용 값) — 관리자 폼처럼 아직 기존 분류만 받는 곳에서 씀. */
export function isLegacyBrandCategory(id: string | null | undefined): boolean {
  return id != null && LEGACY_BRAND_CATEGORY_IDS.includes(id)
}
