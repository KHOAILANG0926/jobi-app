/**
 * 업종 대표 사진 — Lee 2026-11-01(사람인 방식), 2026-11-02 정정: 카드 틀은 그대로 두고
 * 로고·포스터가 없을 때 비는 로고 자리만 업종 사진으로 채운다(표시 없음).
 * 사진: public/images/industry/<업종>.jpg, 출처·저작자·라이선스: data/industry-photos/SOURCES.json.
 */
import { categoryForOccupation } from './jobRoles.ts'
import photoManifest from '../../data/industry-photos/manifest.json' with { type: 'json' }
import { auditAssigned, selectImage, type PhotoProfile } from './imageMatch.ts'
import { readPhotoClass, type PhotoClass } from './photoClass.mjs'

/** 업종 사진 — 카드 로고 자리·대표 이미지·상세 ④가 같이 쓴다. 근무환경·생산 제품은 AI가 원문 전체를 읽어 저장한 분류(photoClass, local_jobs.photo_class)만 쓴다
 *  — 낱말 규칙으로 다시 판정하지 않는다(대표 2026-12-14, 회사 이름·제목 낱말로 공장·가게 종류를 추측하던 판정은 지움). 분류가 없으면 새로 고르지 않는다(resolveImage). */
export function industryPhotoUrl(category: string | null | undefined, roleCode?: string | null, photoClass?: unknown, assignedId?: string | null, seed = 0): string {
  return managedPhoto(category, roleCode, seed, photoClass, assignedId)
}

/** 대표 이미지 목록(data/industry-photos/manifest.json) — 이미지 추가는 이 목록에 한 줄만(코드 수정 없음, 2026-11-27 Lee 승인).
 *  id = 고유 번호(고정 배정이 이 번호를 저장), file, group = 업종(category), roles = 맞는 공식 직업코드 앞자리, env = 근무환경(ENV_KEYS 중 하나, 없으면 null),
 *  kind = stock(실제 사진)·ai(우리가 만든 그림), source = SOURCES.json 열쇠(stock) 또는 origin = 제작 출처 글(ai). 출처·라이선스는 지우지 않는다(photoManifest.test가 지킴). */
export const ENV_KEYS = ['nha_hang', 'nha_hang_nuong', 'nha_hang_lau', 'nha_hang_pho', 'cafe', 'ban_hang_dien_may', 'ban_hang_dien_thoai', 'ban_hang_noi_that', 'ban_hang_thoi_trang', 'ban_hang_tien_loi', 'nha_may', 'nha_may_dien_tu', 'nha_may_nhua', 'kho_hang', 'khach_san'] as const
export type PhotoEnv = (typeof ENV_KEYS)[number]
export interface ManagedImage {
  id: string; file: string; group: string; roles?: string[]; env?: PhotoEnv | null; kind: 'stock' | 'ai'; source?: string; origin?: string; sha256?: string
  // 2026-12-14 재설계 칸(imageMatch.ImageEntry와 같은 뜻).
  envs?: PhotoEnv[]; also_roles?: string[]; fits?: 'any' | string[]; product?: string; neutral?: boolean; scene?: string; review?: { by: string; at: string; via?: string }
}
const MANIFEST = photoManifest as unknown as { images: ManagedImage[] }
const MANAGED: ManagedImage[] = MANIFEST.images
const NEUTRAL_PHOTO = '/images/industry/khac.jpg'
/** 사진 결정 한 곳(대표 2026-12-14): 카드·앱·웹/앱 상세·고정 배정이 모두 이 함수로 고른다. 이미 배정된 사진이 지금 공고에 맞으면 그대로, 맞지 않으면 새로 고르고,
 *  맞는 사진이 없으면 null(= 중립 이미지 + 제작 필요 목록). 사진을 추가해도 이 코드를 고칠 일은 없다 — 목록(manifest.json)의 분류만 본다.
 *  usage가 있으면(고정 배정) 같은 단계에서 가장 적게 쓰인 사진, 없으면(화면) 공고 번호(seed)로 같은 단계 후보 중 하나. */
export function resolveImage(profile: PhotoProfile, o: { seed?: number; assignedId?: string | null; usage?: ReadonlyMap<string, number>; images?: readonly ManagedImage[] } = {}): ManagedImage | null {
  const images = o.images ?? MANAGED
  const assigned = o.assignedId ? images.find((m) => m.id === o.assignedId) : undefined
  // 분류가 아직 없으면(AI 분류 전) 새로 고르지 않는다 — 이미 정해진 배정만 그대로 두고, 없으면 null(= 중립 이미지, 임의 배정 금지).
  if (profile.classified === false) return assigned ?? null
  if (assigned && auditAssigned(profile, assigned).fit) return assigned
  const sel = selectImage(profile, images, o.usage)
  if (!sel.image) return null
  if (o.usage) return sel.image as ManagedImage
  return sel.candidates[Math.abs(Math.trunc(o.seed || 0)) % sel.candidates.length] as ManagedImage
}
/** 저장된 사진 분류로 만든 공고 쪽 분류로 사진 파일을 고른다(화면용). 맞는 사진이 없거나 분류가 없으면 중립 이미지. */
export function managedPhoto(category: string | null | undefined, roleCode: string | null | undefined, seed: number, photoClass?: unknown, assignedId?: string | null): string {
  const profile = profileFromClass(category, roleCode, photoClass)
  return resolveImage(profile, { seed, assignedId })?.file ?? NEUTRAL_PHOTO
}
/** 공고 쪽 분류 한 곳: 저장된 사진 분류(근무환경·생산 제품)를 그대로 옮긴다. 분류 칸이 없거나 모양이 틀리면 classified=false(새로 고르지 않음), 미확인(env·product 없음)이면 환경 한정 사진은 못 고른다. */
export function profileFromClass(category: string | null | undefined, roleCode: string | null | undefined, photoClass?: unknown): PhotoProfile {
  const pc: PhotoClass | null = readPhotoClass(photoClass)
  return { industry: category, roleCode, env: pc?.env ?? null, envConfidence: pc?.env ? 'confirmed' : 'unknown', product: pc?.product ?? null, evidence: pc ? (pc.evidence ? [`ai:${pc.evidence}`] : ['ai:미확인']) : ['분류 없음'], classified: !!pc }
}
export const photoManifestData = MANIFEST

/** 근무환경 → 업종(목록 manifest.json의 environment_groups 한 곳 — 등록 스크립트도 같은 표를 읽는다). 새 대조가 환경 근거 충돌을 업종 수준으로만 판단하는 데 쓴다. */
const ENV_INDUSTRY = (photoManifest as unknown as { environment_groups: Record<string, string> }).environment_groups
/** 이미지 종류(AI 그림/실제 사진) — 목록에 있는 사진만 안다. 표시 방식은 승인된 화면 변경이라 따로 한다. */
export function managedPhotoKind(file: string): 'stock' | 'ai' | undefined { return MANAGED.find((m) => m.file === file)?.kind }
/** AI 그림 표시 대상 판정(대표 2026-11-28) — 이미지 목록 kind='ai'인 우리 그림만. 기업 사진·브랜드 로고·실제 사진(stock)은 아니다. */
export const AI_PHOTO_LABEL = 'Ảnh minh họa (AI)'
export const isAiPhoto = (url?: string | null): boolean => !!url && managedPhotoKind(url) === 'ai'

export interface PhotoJob {
  category?: string | null; subcategory?: string | null; company?: string | null; title?: string | null; description?: string | null
  occupationCode?: string | null; roleCodes?: string[]; primaryRoleCode?: string; representativeImageId?: string | null
  /** 저장된 사진 분류(local_jobs.photo_class, AI가 원문 전체에서 읽음) */ photoClass?: unknown
}
/** 사진을 고르는 업종(2026-11-27 Lee 승인): 직무가 하나이면 저장된 category 그대로. 복수 직무인데 직무들의 업종이 서로 다르면 모집 직무를 포괄하는
 *  근무환경(저장된 사진 분류의 환경)의 업종을 쓰고, 환경을 모르면 대표 직무(인원 많은 직무)의 업종을 쓴다. 코드 '5'는 category를 코드로 다시 계산하지 않는다. */
export function photoCategory(job: PhotoJob): string | null | undefined {
  const cats = [...new Set((job.roleCodes ?? []).filter((c) => c !== '5').map((c) => categoryForOccupation(c)).filter((c): c is string => !!c))]
  if (cats.length <= 1) return job.category
  const pc = readPhotoClass(job.photoClass)
  // 직무 중심: 대표 직무의 업종에 그 직무(+근무환경)에 맞는 사진이 목록에 있으면 그 업종 그대로(가전 매장 배송 직무 → 배송 업종의 가전 배송 사진). 없을 때만 아래 근무환경 업종.
  const own = categoryForOccupation(job.primaryRoleCode)
  if (own && selectImage(profileFromClass(own, job.primaryRoleCode, pc), MANAGED).image?.group === own) return own
  if (pc?.env && ENV_INDUSTRY[pc.env]) return ENV_INDUSTRY[pc.env]
  return own ?? job.category
}
/** 사진 선택의 입력(업종·대표 직무 코드·근무환경) 한 곳 — 카드·상세 ④·고정 배정 단계가 같은 값을 쓴다. */
export function jobPhotoInputs(job: PhotoJob): { category: string | null | undefined; roleCode: string | null | undefined; env: PhotoEnv | null } {
  return { category: photoCategory(job), roleCode: job.primaryRoleCode ?? job.occupationCode, env: (readPhotoClass(job.photoClass)?.env ?? null) as PhotoEnv | null }
}
/** 공고 쪽 분류(imageMatch) — 저장된 사진 분류만 옮긴다(낱말 판정·Google 종류 합치기 없음: AI가 원문 전체를 읽고 이미 반영, 대표 2026-12-14). */
export function jobPhotoProfile(job: PhotoJob): PhotoProfile {
  return profileFromClass(photoCategory(job), job.primaryRoleCode ?? job.occupationCode, job.photoClass)
}
/** 카드·앱 카드·웹/앱 상세 ④가 같이 쓰는 입력 한 곳(2026-11-27): 사진을 고르는 업종 + 대표 직무 코드 + 저장된 사진 분류. */
export function jobPhotoUrl(job: PhotoJob): string {
  return industryPhotoUrl(photoCategory(job), job.primaryRoleCode ?? job.occupationCode, job.photoClass, job.representativeImageId)
}
