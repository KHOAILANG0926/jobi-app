// 간편공고 등록(대표 2026-12-28 "간편하게 올리면 우리가 가공만 하면 되잖아") — 누구나 보내는 글·사진을 새 입구·새 표 없이 기존 보류함(location-hold)에 넣고,
// 기존 다시 확인(retryHeld → receiveJob)이 수집 글과 똑같이 판정·등록·공개한다. 이어서 처리하다 끊겨도 다음 수집 때 같은 줄을 다시 확인한다.
// 여기서 정하는 것은 받을 모양·보내는 횟수 제한뿐이다. 회사·주소·직업분류·중복·공개는 정하지 않는다.
import { createHmac } from 'node:crypto'
import type { IntakeJob } from '../../src/lib/intakeEngine.ts'
import { readTextFields } from '../../src/lib/posterSource.ts'
import { phonesIn } from '../../src/lib/jobDetailSections.ts'

export const QUICK_SOURCE = 'dang_nhanh'
export const QUICK_REASON = 'quick_post'
export const QUICK_MAX = { text: 5000, photos: 4 }
/** 보내는 횟수 상한: 한 곳(접속 주소)에서 한 시간·하루, 사이트 전체 하루 — AI·지도 비용과 장난 방지. */
export const QUICK_LIMITS = { senderHour: 10, senderDay: 30, siteDay: 200 }
const SITE = 'https://viecgantoi.vn'
const INLINE_JPEG = /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/

export type QuickInput = { text: string; phone: string; photos: string[]; pin: { lat: number; lng: number } | null }

/** 받은 묶음의 모양만 본다. 틀리면 null. */
export function readQuick(raw: unknown): QuickInput | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const text = typeof r.text === 'string' ? r.text.normalize('NFC').trim() : ''
  const phone = typeof r.phone === 'string' ? r.phone.trim() : ''
  const photos = Array.isArray(r.photos) ? r.photos : []
  if (text.length > QUICK_MAX.text || phone.length > 60 || photos.length > QUICK_MAX.photos) return null
  if (!photos.every((p): p is string => typeof p === 'string' && INLINE_JPEG.test(p))) return null
  if (!text && !photos.length) return null
  let pin: QuickInput['pin'] = null
  if (r.pin != null) {
    const { lat, lng } = r.pin as Record<string, unknown>
    if (typeof lat !== 'number' || typeof lng !== 'number' || !(lat >= 8 && lat <= 24 && lng >= 102 && lng <= 110)) return null
    pin = { lat, lng }
  }
  return { text, phone, photos, pin }
}

/** 연락처가 글에도 번호 칸에도 없고 글이 있으면 다시 묻는다. 사진만 보낸 글은 사진에서 읽는다. */
export const needsPhone = (q: QuickInput) => !!q.text && !phonesIn(`${q.text}\n${q.phone}`).length

/** 보류함에 넣을 공고 묶음 — 수집기가 보내는 것과 같은 칸. 같은 날 같은 내용은 같은 글이다(두 번 눌러도 한 줄). */
export function quickJob(q: QuickInput, key: string, day: string): IntakeJob {
  // 따로 적은 번호는 보낸 사람이 준 원문이다 — 원문 끝에 붙여 글에서 읽는 것과 같은 길로 읽는다.
  const text = [q.text, q.phone && !q.text.includes(q.phone) ? `Liên hệ: ${q.phone}` : ''].filter(Boolean).join('\n')
  const id = createHmac('sha256', key).update(JSON.stringify([day, q])).digest('hex').slice(0, 32)
  return {
    title: text.split('\n').map((l) => l.trim()).find(Boolean)?.slice(0, 150) ?? '', company: '', location: '',
    ...readTextFields({}, text),
    source: QUICK_SOURCE, source_url: `${SITE}/dang-nhanh?tin=${id}`, source_text: text, description: `[source:${QUICK_SOURCE}] ${text}`,
    active: true, origin: 'crawler', admin_hidden: false, source_posted_on: day,
    ...(q.photos.length ? { images: q.photos } : {}),
    _company_from_text: true,
    ...(q.pin ? { _given_pin: `${q.pin.lat.toFixed(6)}, ${q.pin.lng.toFixed(6)}` } : {}),
  } as IntakeJob
}

/** 접속 주소는 그대로 남기지 않는다 — 열쇠로 섞은 값만. */
export const senderOf = (ip: string, key: string) => createHmac('sha256', key).update(`quick-sender|${ip}`).digest('hex').slice(0, 24)

export function overLimit(n: { senderHour: number; senderDay: number; siteDay: number }): boolean {
  return n.senderHour >= QUICK_LIMITS.senderHour || n.senderDay >= QUICK_LIMITS.senderDay || n.siteDay >= QUICK_LIMITS.siteDay
}

/** 보낸 사람에게 알려 주는 결과 — 안쪽 사유 글자는 내보내지 않는다. */
export function quickResult(done: { status: string; reason: string } | null, job: { id: number; active: boolean } | null) {
  if (job?.active) return { status: 'published', job_id: job.id }
  if (done?.reason === 'no_contact') return { status: 'need_phone' }
  if (done && ['no_location_text', 'no_company_text', 'no_company', 'approximate_only', 'not_found', 'park_unnamed'].includes(done.reason)) return { status: 'need_place' }
  if (done && ['agency_fee', 'not_job_posting'].includes(done.reason)) return { status: 'not_accepted' }
  return { status: 'waiting' }
}

type Answer = { code: number; body: Record<string, unknown> }
const HOUR = 3600e3
const vnDay = (at: number) => new Date(at + 7 * HOUR).toISOString().slice(0, 10)

/** 보내기: 모양 → 연락처 → 횟수 → 사진 저장 → 보류함 한 줄. 저장이 끝난 뒤에만 '받았습니다'로 답한다. */
export async function receiveQuick(raw: unknown, opt: { ip: string; key: string; at?: number
  counts(sender: string, hourAgo: string, dayAgo: string): Promise<{ senderHour: number; senderDay: number; siteDay: number }>
  storeImages(job: IntakeJob): Promise<number>
  insert(name: string, payload: Record<string, unknown>, meta: Record<string, unknown>): Promise<void>
  nameOf(job: IntakeJob): Promise<string>; stored(job: IntakeJob): Record<string, unknown> }): Promise<Answer> {
  const q = readQuick(raw)
  if (!q) return { code: 400, body: { error: 'invalid' } }
  if (needsPhone(q)) return { code: 400, body: { error: 'need_phone' } }
  const at = opt.at ?? Date.now(), sender = senderOf(opt.ip, opt.key)
  if (overLimit(await opt.counts(sender, new Date(at - HOUR).toISOString(), new Date(at - 24 * HOUR).toISOString()))) return { code: 429, body: { error: 'too_many' } }
  const job = quickJob(q, opt.key, vnDay(at))
  // 사진은 우리 저장소에 올린 뒤 경로만 남긴다. 한 장이라도 못 올리면 받지 않은 것으로 답한다(사진을 잃지 않게)
  if (q.photos.length && (await opt.storeImages(job)) !== q.photos.length) return { code: 503, body: { error: 'unavailable' } }
  const name = await opt.nameOf(job), now = new Date(at).toISOString()
  await opt.insert(name, opt.stored(job), { status: 'held', reason: QUICK_REASON, held_at: now, attempts: 0, next_at: now, read_at: now, sender })
  return { code: 200, body: { received: true, id: name } }
}
