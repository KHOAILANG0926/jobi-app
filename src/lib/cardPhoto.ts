/**
 * 업종 대표 사진 — Lee 2026-11-01(사람인 방식), 2026-11-02 정정: 카드 틀은 그대로 두고
 * 로고·포스터가 없을 때 비는 로고 자리만 업종 사진으로 채운다(표시 없음).
 * 사진: public/images/industry/<업종>.jpg, 출처·저작자·라이선스: data/industry-photos/SOURCES.json.
 */
import type { JobCategory } from '../types/job'
import { shopKindOf } from './shopKinds'
import { categoryForOccupation } from './jobRoles.ts'
import { mentionsIndustrialPark } from './industrialPark'
import photoManifest from '../../data/industry-photos/manifest.json' with { type: 'json' }
import { combineEnvironment, type PhotoProfile } from './imageMatch.ts'

const INDUSTRY: Record<JobCategory, true> = {
  am_thuc_do_uong: true, quan_ly_ban_hang: true, dich_vu: true, van_phong: true, cskh_kinh_doanh: true,
  san_xuat_xay_dung: true, cntt_ky_thuat: true, thiet_ke: true, truyen_thong: true, lai_xe_giao_hang: true,
  y_te_dieu_duong: true, giao_duc_giang_day: true, khac: true,
}

// 음식 업종은 카페와 식당 사진을 나눈다(Lee 2026-11-02 "보문뜰은 식당이야").
const CAFE_SUB = new Set(['barista', 'quan_ca_phe', 'kem_trang_mieng', 'tiem_banh', 'tho_lam_banh'])
const NUONG_WORDS = /nướng|bbq|barbecue|barbeque/iu
const LAU_WORDS = /\blẩu\b|hot\s*pot|hotpot/iu
const RESTAURANT_WORDS = /nhà\s*hàng|restaurant|cuisine/iu
const CAFE_WORDS = /cà\s*phê|ca\s*phe|coffee|caf[eé]|trà\s*sữa|barista|pha\s*chế/iu

// 판매 가게 종류 낱말은 shopKinds.ts 한 곳(상세 그림·Google 이름 비교와 같은 표). 사진이 없는 종류(ban_hang_me_be)는 판매 기본 사진.
const SHOP_PHOTOS = new Set(['ban_hang_noi_that', 'ban_hang_dien_thoai', 'ban_hang_dien_may', 'ban_hang_thoi_trang', 'ban_hang_tien_loi'])

/** 업종 사진 종류(사진 파일 이름) — 카드 로고 자리·상세 ④ 위쪽 그림이 같이 쓴다(2026-11-11 Lee "쭝응웬은 커피인데 쌀국수 집을 넣으면 어떻게 해").
 *  음식: 식당 종류 낱말(nướng·lẩu) → 카페 낱말 → 일반 식당 / 판매: 가게 종류(shopKinds) / 그 밖·모름: null. */
export function photoKind(category: string | null | undefined, subcategory?: string | null, text?: string | null, head?: string | null): string | null {
  if (category === 'am_thuc_do_uong') {
    if (subcategory && CAFE_SUB.has(subcategory)) return 'am_thuc_do_uong'
    // 식당은 공고에 적힌 식당 종류 낱말로 고른다(Lee 2026-11-02: 한국 고깃집에 중국 연회장 사진 금지). 없으면 나라 느낌 없는 일반 식당.
    // 2026-11-03 Lee "사진을 왜 커피로 했어?": 식당 종류 낱말을 카페 낱말보다 먼저 본다 — 핫팟 식당의 "pha chế"(음료 담당) 직무 때문에 카페 사진이 나왔다.
    const t = text ?? ''
    if (NUONG_WORDS.test(t)) return 'nha_hang_nuong'
    if (LAU_WORDS.test(t)) return 'nha_hang_lau'
    if (CAFE_WORDS.test(t) && !RESTAURANT_WORDS.test(t)) return 'am_thuc_do_uong'
    return 'nha_hang_chung'
  }
  // 2026-11-03 Lee "사진을 더 찾아서 다양하게": 판매 업종은 공고 낱말로 가게 종류를 고른다(Groupe SEB 가전에 우유 진열대 사진 사례).
  // 맞는 낱말이 없으면 예전 판매 사진(진열대). 약국은 쓸 만한 사진이 없어 아직 없음.
  if (category === 'quan_ly_ban_hang') {
    // 가게 종류는 회사 이름·제목(head)에서만 본다(대표 2026-12-08: 본문 우대 문구 "cửa hàng điện máy / di động"가 근무 매장으로 읽힘, #7513). 모르면 일반 판매 사진.
    const kind = shopKindOf(head)
    if (kind && SHOP_PHOTOS.has(kind)) return kind
  }
  return null
}

/** 업종 사진 — 카드 로고 자리·대표 이미지·상세 ④가 같이 쓴다. head = 회사 이름·제목, body = 원문.
 *  공장 그림은 회사 이름·제목만 본다(Lee 2026-11-11 "덧대기": 본문 낱말 'xe máy'(통근)·'vai trò'(역할)·'ô tô'(통근차)에 끌려 예외를 계속 더해야 했다
 *  → 모르면 업종 기본 사진, 엉뚱한 공장 그림보다 낫다 — 11-10 원칙). 가게·식당 종류(photoKind)는 지금까지처럼 원문까지(카페 "pha chế cà phê" 등, Lee 11-02·11-03 순서 그대로). */
export function industryPhotoUrl(category: string | null | undefined, subcategory?: string | null, head?: string | null, body?: string | null, roleCode?: string | null, assignedId?: string | null): string {
  // 직무별 사진만 있는 업종(목록에 roles가 적힌 사진이 있는 업종)은 직무가 맞는 사진만 쓴다 — 없으면 중립 기본 사진(2026-11-27 Lee).
  const managed = managedPhoto(category, roleCode, 0, photoEnvironment(`${head ?? ''} ${body ?? ''}`, head), assignedId)
  if (managed !== undefined) return managed
  // 공장은 무엇을 만드는지로 고른 공장 그림 — 상세 ④ 그림과 같은 한 장(2026-11-11 Lee "3개 사진이 안 맞는데": 과자 공장에 봉제 공장 사진)
  if (category === 'san_xuat_xay_dung') {
    const f = factoryPhotos(head ?? '')
    if (f) return `/images/template/${f[0]}.jpg`
  }
  const kind = photoKind(category, subcategory, body ? `${head ?? ''} ${body}` : head, head ?? '')
  return `/images/industry/${kind ?? (category && category in INDUSTRY ? category : 'khac')}.jpg`
}

/** 대표 이미지 목록(data/industry-photos/manifest.json) — 이미지 추가는 이 목록에 한 줄만(코드 수정 없음, 2026-11-27 Lee 승인).
 *  id = 고유 번호(고정 배정이 이 번호를 저장), file, group = 업종(category), roles = 맞는 공식 직업코드 앞자리, env = 근무환경(ENV_KEYS 중 하나, 없으면 null),
 *  kind = stock(실제 사진)·ai(우리가 만든 그림), source = SOURCES.json 열쇠(stock) 또는 origin = 제작 출처 글(ai). 출처·라이선스는 지우지 않는다(photoManifest.test가 지킴). */
export const ENV_KEYS = ['nha_hang', 'nha_hang_nuong', 'nha_hang_lau', 'nha_hang_pho', 'cafe', 'ban_hang_dien_may', 'ban_hang_dien_thoai', 'ban_hang_noi_that', 'ban_hang_thoi_trang', 'ban_hang_tien_loi', 'nha_may', 'nha_may_dien_tu', 'nha_may_nhua', 'kho_hang', 'khach_san'] as const
export type PhotoEnv = (typeof ENV_KEYS)[number]
export interface ManagedImage {
  id: string; file: string; group: string; roles?: string[]; env?: PhotoEnv | null; kind: 'stock' | 'ai'; source?: string; origin?: string; sha256?: string
  // 2026-12-14 재설계 칸(imageMatch.ImageEntry와 같은 뜻). 옛 선택은 읽지 않는다 — stage='v2' 사진은 옛 선택에서 빠진다(새 대조로 전환할 때 stage를 지운다).
  envs?: PhotoEnv[]; also_roles?: string[]; fits?: 'any' | string[]; product?: string; neutral?: boolean; scene?: string; review?: { by: string; at: string; via?: string }; stage?: string
}
interface ManifestGroup { fallback?: 'legacy' | 'neutral' }
const MANIFEST = photoManifest as unknown as { images: ManagedImage[]; groups?: Record<string, ManifestGroup> }
const MANAGED: ManagedImage[] = MANIFEST.images
const NEUTRAL_PHOTO = '/images/industry/khac.jpg'
const HOTEL_WORDS = /khách\s*sạn|hotel|resort|homestay/iu
const PHO_WORDS = /(?<!\p{L})(?:phở|bún|miến|cháo|mỳ\s*cay|mì\s*cay)(?!\p{L})/iu
const FACTORY_WORDS = /(?<!\p{L})(?:nhà\s*máy|công\s*xưởng|nhà\s*xưởng|xưởng\s*sản\s*xuất)(?!\p{L})/iu
const WAREHOUSE_WORDS = /(?<!\p{L})(?:kho|kho\s*(?:bãi|vận|hàng)|logistics?|warehouse)(?!\p{L})/iu
/** 근무환경 낱말(기존 낱말표 그대로 — 식당 종류·카페·판매 가게 종류·공장 이름·공단·호텔). 모르면 null. */
/** 상위 환경: 전자·플라스틱 공장 사진이 없으면 일반 공장 사진을 ① 다음 단계로 쓴다. 고깃집·훠궈·쌀국수집은 음식 종류가 다르므로(Lee 2026-11-02 "한국 고깃집에 중국 연회장 사진 금지") 일반 식당 사진으로 대신하지 않고 기존 종류별 사진(legacy)으로 간다. */
const ENV_PARENT: Partial<Record<PhotoEnv, PhotoEnv>> = { nha_may_dien_tu: 'nha_may', nha_may_nhua: 'nha_may' }
/** 근무환경 낱말(기존 낱말표 그대로 — 식당 종류·카페·판매 가게 종류·공장 이름·공단·창고·호텔). 모르면 null. head = 회사 이름·제목(공장 종류는 거기서만 봄, 본문 낱말에 끌리지 않게). */
export function photoEnvironment(text: string | null | undefined, head?: string | null): PhotoEnv | null {
  const t = String(text ?? '')
  if (NUONG_WORDS.test(t)) return 'nha_hang_nuong'
  if (LAU_WORDS.test(t)) return 'nha_hang_lau'
  if (CAFE_WORDS.test(t) && !RESTAURANT_WORDS.test(t)) return 'cafe'
  if (PHO_WORDS.test(t)) return 'nha_hang_pho'
  if (RESTAURANT_WORDS.test(t)) return 'nha_hang'
  // 공장 판정이 가게 낱말보다 먼저(핸드폰 부품 '공장'이 핸드폰 매장으로 읽히던 문제): 가게 종류 낱말(điện thoại·điện máy)은 공장 글에도 나온다.
  const factory = factoryPhotos(head ?? t)
  if (factory?.[0] === '07-dientu') return 'nha_may_dien_tu'
  if (factory?.[0] === '07-nhua-ep') return 'nha_may_nhua'
  if (mentionsIndustrialPark(t) || factory || FACTORY_WORDS.test(head ?? '')) return 'nha_may'
  const shop = shopKindOf(head) // 가게 종류는 회사 이름·제목만(본문 우대 문구에 끌리지 않게, 대표 2026-12-08)
  if (shop && SHOP_PHOTOS.has(shop)) return shop as PhotoEnv
  if (WAREHOUSE_WORDS.test(t)) return 'kho_hang'
  if (HOTEL_WORDS.test(t)) return 'khach_san'
  return null
}
const roleMatches = (entry: ManagedImage, roleCode: string | null | undefined) =>
  !!roleCode && !!entry.roles?.some((r) => roleCode.startsWith(r) || r.startsWith(roleCode))
/** 직무 중심 선택(2026-11-27 Lee 승인): ① 세부 직무 + 근무환경 → ② 세부 직무 일반 → ③ 상위 직무군(업종) 일반 → (2026-12-02 A-2) 같은 근무환경의 '환경 일반' 사진 → 그 업종의 기본(legacy = 기존 선택, neutral = 중립 기본 사진).
 *  assignedId가 있으면(고정 배정) 그 이미지를 그대로 쓴다 — 이미지가 추가돼도 기존 배정은 바뀌지 않는다. 목록에 그 업종이 없으면 undefined(기존 선택 그대로).
 *  같은 단계에 사진이 여럿이면 seed(공고 번호)로 하나. */
/** ①→③ 단계별 후보 목록(목록에 그 업종이 없으면 undefined, 후보가 하나도 없으면 빈 목록 + neutral 여부). 선택과 고정 배정이 같은 단계를 쓴다. */
export function managedCandidates(manifest: { images: ManagedImage[]; groups?: Record<string, ManifestGroup> }, category: string | null | undefined, roleCode: string | null | undefined, env?: PhotoEnv | null): { list: ManagedImage[]; neutral: boolean } | undefined {
  const pool = manifest.images.filter((m) => m.stage !== 'v2') // 옛 선택은 새 대조 전용 사진을 보지 않는다(전환 전 화면 불변)
  const group = pool.filter((m) => m.group === category)
  if (!group.length) return undefined
  const byRole = group.filter((m) => roleMatches(m, roleCode))
  const tier1 = env ? byRole.filter((m) => m.env === env) : []
  if (tier1.length) return { list: tier1, neutral: false }
  const parent = env ? ENV_PARENT[env] : undefined
  const tier1b = parent ? byRole.filter((m) => m.env === parent) : []
  if (tier1b.length) return { list: tier1b, neutral: false }
  const tier2 = byRole.filter((m) => !m.env)
  if (tier2.length) return { list: tier2, neutral: false }
  // ③ 업종 일반(직무 미지정). 근무환경이 적힌 일반 사진은 같은 환경(또는 상위 환경)일 때만 — 다른 환경 공고에 섞이지 않게(2026-12-02, 환경 일반 사진 도입).
  const tier3 = group.filter((m) => !m.roles?.length && (!m.env || m.env === env || m.env === parent))
  if (tier3.length) return { list: tier3, neutral: false }
  // ④ 환경 일반(대표 2026-12-02 A-2안): 앞 단계가 모두 비고 공고의 근무환경이 특정된 경우에만, 업종·직무가 달라도 같은 근무환경의 '환경 일반'(직무 미지정) 사진을 쓴다.
  //    직무가 정해진 사진은 후보가 아니다(직무가 맞지 않는 사진을 무조건 배정하지 않음). 업종·직무 분류와 이미 배정된 번호는 그대로.
  if (env) {
    const tier4 = pool.filter((m) => !m.roles?.length && !!m.env && (m.env === env || m.env === parent))
    if (tier4.length) return { list: tier4, neutral: false }
  }
  return { list: [], neutral: (manifest.groups?.[String(category)]?.fallback ?? 'legacy') === 'neutral' }
}
export function selectManaged(manifest: { images: ManagedImage[]; groups?: Record<string, ManifestGroup> }, category: string | null | undefined, roleCode: string | null | undefined, seed: number, env?: PhotoEnv | null, assignedId?: string | null): string | undefined {
  const assigned = assignedId ? manifest.images.find((m) => m.id === assignedId) : undefined
  if (assigned) return assigned.file
  const found = managedCandidates(manifest, category, roleCode, env)
  if (!found) return undefined
  if (found.list.length) return found.list[Math.abs(Math.trunc(seed || 0)) % found.list.length].file
  return found.neutral ? NEUTRAL_PHOTO : undefined
}
/** 고정 배정(2026-11-27 Lee): 새 공고에 같은 단계 후보 중 가장 적게 배정된 이미지를 순서대로(같으면 목록 순서) 고른다. 배정할 이미지가 없으면(기존 선택·중립 기본) null.
 *  usage = 이미지 번호별 이미 배정된 공고 수. 한 번 정해진 번호는 저장되므로 이미지가 추가돼도 바뀌지 않는다. */
export function assignManagedId(manifest: { images: ManagedImage[]; groups?: Record<string, ManifestGroup> }, usage: Map<string, number>, category: string | null | undefined, roleCode: string | null | undefined, env?: PhotoEnv | null): string | null {
  const found = managedCandidates(manifest, category, roleCode, env)
  if (!found?.list.length) return null
  return found.list.reduce((best, m) => ((usage.get(m.id) ?? 0) < (usage.get(best.id) ?? 0) ? m : best)).id
}
export function managedPhoto(category: string | null | undefined, roleCode: string | null | undefined, seed: number, env?: PhotoEnv | null, assignedId?: string | null): string | undefined {
  return selectManaged(MANIFEST, category, roleCode, seed, env, assignedId)
}
export const photoManifestData = MANIFEST

/** 근무환경 → 업종(목록 manifest.json의 environment_groups 한 곳 — 등록 스크립트도 같은 표를 읽는다). 새 대조가 환경 근거 충돌을 업종 수준으로만 판단하는 데 쓴다. */
const ENV_INDUSTRY = (photoManifest as unknown as { environment_groups: Record<string, string> }).environment_groups
// Google 장소 종류 → 근무환경(대표 2026-12-14: Google 종류는 근거 하나일 뿐 단독 확정이 아님 — imageMatch.combineEnvironment). 판매 가게는 문자 근거(회사 이름·제목, 12-08 확정)가 이미 가리킨 환경을 뒷받침·충돌 확인만 한다.
const GOOGLE_ENV: Array<[RegExp, PhotoEnv]> = [
  [/^(?:barbecue_restaurant|korean_barbecue_restaurant)$/, 'nha_hang_nuong'],
  [/^hot_pot_restaurant$/, 'nha_hang_lau'],
  [/^(?:cafe|coffee_shop|tea_house|coffee_roaster)$/, 'cafe'],
  [/^(?:restaurant|.+_restaurant|meal_takeaway|food_court)$/, 'nha_hang'],
  [/^electronics_store$/, 'ban_hang_dien_may'],
  [/^cell_phone_store$/, 'ban_hang_dien_thoai'],
  [/^furniture_store$/, 'ban_hang_noi_that'],
  [/^(?:clothing_store|shoe_store)$/, 'ban_hang_thoi_trang'],
  [/^convenience_store$/, 'ban_hang_tien_loi'],
  [/^(?:lodging|hotel|motel|resort_hotel|hostel|guest_house|inn|bed_and_breakfast)$/, 'khach_san'],
]
/** Google 장소 종류(저장된 값 ocr_check.business_type.google_types)에서 근무환경 한 곳을 읽는다. 대표 종류가 있으면 그것만 본다(businessType.kindFromGoogleTypes와 같은 원칙). 모르면 null. */
export function googleEnvFromTypes(primaryType: string | null | undefined, types?: readonly string[] | null): PhotoEnv | null {
  for (const t of primaryType ? [primaryType] : (types ?? [])) {
    const hit = GOOGLE_ENV.find(([re]) => re.test(t))
    if (hit) return hit[1]
  }
  return null
}
/** 이미지 종류(AI 그림/실제 사진) — 목록에 있는 사진만 안다. 표시 방식은 승인된 화면 변경이라 따로 한다. */
export function managedPhotoKind(file: string): 'stock' | 'ai' | undefined { return MANAGED.find((m) => m.file === file)?.kind }
/** AI 그림 표시 대상 판정(대표 2026-11-28) — 이미지 목록 kind='ai'인 우리 그림만. 기업 사진·브랜드 로고·실제 사진(stock)은 아니다. */
export const AI_PHOTO_LABEL = 'Ảnh minh họa (AI)'
export const isAiPhoto = (url?: string | null): boolean => !!url && managedPhotoKind(url) === 'ai'

export interface PhotoJob {
  category?: string | null; subcategory?: string | null; company?: string | null; title?: string | null; description?: string | null
  occupationCode?: string | null; roleCodes?: string[]; primaryRoleCode?: string; representativeImageId?: string | null
}
/** 사진을 고르는 업종(2026-11-27 Lee 승인): 직무가 하나이면 저장된 category 그대로. 복수 직무인데 직무들의 업종이 서로 다르면 모집 직무를 포괄하는
 *  근무환경(가게·식당·공장 낱말)을 쓰고, 환경을 모르면 대표 직무(인원 많은 직무)의 업종을 쓴다. 코드 '5'는 category를 코드로 다시 계산하지 않는다. */
export function photoCategory(job: PhotoJob): string | null | undefined {
  const cats = [...new Set((job.roleCodes ?? []).filter((c) => c !== '5').map((c) => categoryForOccupation(c)).filter((c): c is string => !!c))]
  if (cats.length <= 1) return job.category
  const text = `${job.company ?? ''} ${job.title ?? ''} ${job.description ?? ''}`
  // 직무 중심: 대표 직무의 업종에 그 직무(+근무환경)에 맞는 사진이 목록에 있으면 그 업종 그대로(가전 매장 배송 직무 → 배송 업종의 가전 배송 사진). 없을 때만 아래 근무환경 업종.
  const own = categoryForOccupation(job.primaryRoleCode)
  if (own && managedCandidates(MANIFEST, own, job.primaryRoleCode, photoEnvironment(text, `${job.company ?? ''} ${job.title ?? ''}`))?.list.length) return own
  if (shopKindOf(`${job.company ?? ''} ${job.title ?? ''}`)) return 'quan_ly_ban_hang'
  if (NUONG_WORDS.test(text) || LAU_WORDS.test(text) || RESTAURANT_WORDS.test(text) || CAFE_WORDS.test(text)) return 'am_thuc_do_uong'
  if (factoryPhotos(`${job.company ?? ''} ${job.title ?? ''}`)) return 'san_xuat_xay_dung'
  return categoryForOccupation(job.primaryRoleCode) ?? job.category
}
/** 사진 선택의 입력(업종·대표 직무 코드·근무환경) 한 곳 — 카드·상세 ④·고정 배정 단계가 같은 값을 쓴다. */
export function jobPhotoInputs(job: PhotoJob): { category: string | null | undefined; roleCode: string | null | undefined; env: PhotoEnv | null } {
  return { category: photoCategory(job), roleCode: job.primaryRoleCode ?? job.occupationCode, env: photoEnvironment(`${job.company ?? ''} ${job.title ?? ''} ${job.description ?? ''}`, `${job.company ?? ''} ${job.title ?? ''}`) }
}
/** 새 대조(imageMatch)의 공고 쪽 분류 — 저장하지 않는 계산값. 근무환경은 기존 문자 근거(`photoEnvironment`: 회사 이름·제목·원문 낱말, 판매 가게 종류는 회사 이름·제목만 — 대표 2026-12-08)가 기준이고,
 *  Google 업체 종류(저장된 값)는 근거 하나로 합친다(combineEnvironment: 단독이면 unconfirmed, 문자 근거와 다른 업종이면 conflict). 공개 화면에는 Google 종류를 내려주지 않으므로 Google 근거를 쓰는 곳은 서버 배정기다. */
export function jobPhotoProfile(job: PhotoJob, google?: { primaryType?: string | null; types?: readonly string[] | null } | null): PhotoProfile {
  const head = `${job.company ?? ''} ${job.title ?? ''}`
  const textEnv = photoEnvironment(`${head} ${job.description ?? ''}`, head)
  const env = combineEnvironment(textEnv, google ? googleEnvFromTypes(google.primaryType, google.types) : null, (e) => ENV_INDUSTRY[e])
  const factory = factoryPhotos(head)
  const product = factory && factory[0] !== '07-dientu' && factory[0] !== '07-nhua-ep' ? factory[0].replace(/^07-/, '') : null
  return { industry: photoCategory(job), roleCode: job.primaryRoleCode ?? job.occupationCode, env: env.env, envConfidence: env.confidence, product, evidence: env.evidence }
}
/** 카드·앱 카드·웹/앱 상세 ④가 같이 쓰는 입력 한 곳(2026-11-27): 사진을 고르는 업종 + 대표 직무 코드. */
export function jobPhotoUrl(job: PhotoJob): string {
  const head = `${job.company ?? ''} ${job.title ?? ''}`
  return industryPhotoUrl(photoCategory(job), job.subcategory, head, job.description, job.primaryRoleCode ?? job.occupationCode, job.representativeImageId)
}

// 공장 공고는 무엇을 만드는 곳인지 회사 이름·제목 낱말로 먼저 가려 그 사진을 쓴다(Lee 2026-11-10 "과자회사인데 왜 전자회사 사진").
// 위에서부터 먼저 맞는 것. 맞는 종류가 없으면 공장 사진 대신 업종 구분 없는 기본 사진(엉뚱한 공장 사진보다 낫다).
// 낱말은 성조 뺀 글자로 비교 — "sữa(우유)/sửa(수리)", "giày(신발)/giấy(종이)", "may(봉제)/máy(기계)"가 같아지므로 두 낱말 이상 묶음만 쓴다.
// 새 종류는 사진(public/images/template/07-*.jpg)을 받으면 여기 한 줄 추가.
export const FACTORY_PHOTOS: [RegExp, string[]][] = [
  [/\b(?:banh keo|keo ngot|banh quy|snack|socola|chocolate|keo deo)\b/, ['07-food-banhkeo']],
  [/\b(?:banh mi|banh ngot|bakery|lo banh)\b/, ['07-food-banhmi']],
  [/\b(?:nuoc giai khat|do uong|nuoc ngot|nuoc suoi|bia|ruou|beverage|nuoc trai cay)\b/, ['07-food-douong']],
  [/\b(?:sua tuoi|sua chua|sua bot|nha may sua|vinamilk|th true milk|dairy)\b/, ['07-food-sua']],
  [/\b(?:thuy san|hai san|che bien tom|che bien ca|ca tra|fillet)\b/, ['07-food-thuysan']],
  [/\b(?:che bien thit|xuc xich|giam bong|thit heo|thit lon|thit ga|thit bo)\b/, ['07-food-thit']],
  [/\b(?:thuc pham|che bien thuc pham|dong goi thuc pham|food)\b/, ['07-food-donggoi']],
  [/\b(?:giay dep|da giay|giay the thao|pouchen|changshin|footwear)\b/, ['07-giay']],
  [/\b(?:may mac|xuong may|cong nhan may|may cong nghiep|quan ao|garment)\b/, ['07-may']],
  [/\b(?:det may|det nhuom|soi|vai|textile)\b/, ['07-detsoi']],
  // 'xe máy' 단독은 뺌(2026-11-11): 원문의 "có xe máy"(통근용 오토바이)로 자동차 부품 공장이 됐다 — 부품 공장은 'phụ tùng xe'로 잡는다.
  [/\b(?:phu tung o to|linh kien o to|phu tung xe|o to|auto parts)\b/, ['07-oto-phutung']],
  [/\b(?:dien tu|linh kien dien tu|bo mach|smt|pcb|samsung|electronics)\b/, ['07-dientu', '07-san-xuat', '07b-san-xuat']],
  [/\b(?:nhua|ep phun|khuon nhua|ep nhua|plastic)\b/, ['07-nhua-ep']],
  [/\b(?:tho han|han dien|han tig|han mig|han co2|welding)\b/, ['07-han']],
  [/\b(?:co khi|cnc|tien phay|gia cong kim loai|gia cong co khi)\b/, ['07-co-khi']],
  [/\b(?:do go|noi that|che bien go|xuong go|furniture)\b/, ['07-go-noithat']],
  [/\b(?:bao bi|in an|nha in|thung carton|printing)\b/, ['07-baobi-in']],
]
const fold = (t: string) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, ' ')
// 성조로만 갈리는 낱말은 원래 글자로 한 번 더 본다: 우유 sữa(≠ sửa chữa 수리)
const NEEDS_TONE: Record<string, RegExp> = { '07-food-sua': /sữa|vinamilk|th true milk|dairy/i }
export function factoryPhotos(text: string): string[] | null {
  const t = ` ${fold(text)} `
  const raw = String(text ?? '').normalize('NFC').toLowerCase()
  return FACTORY_PHOTOS.find(([re, photos]) => re.test(t) && (NEEDS_TONE[photos[0]]?.test(raw) ?? true))?.[1] ?? null
}
