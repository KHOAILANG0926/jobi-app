// 크롤링 받는 곳 실행부(작업 그룹 #1503 4단계, 대표 2026-12-11 "3분 이내 앱 공개" — 실행 위치 Vercel).
// 판정은 src/lib/intakeEngine.ts, 보관·보류·같은 공고 판정은 src/lib/intakeStore.ts가 한다. 이 파일은 그 둘에 실제 부품을 꽂기만 한다:
//  - AI 판독기 = 크롤러 입구가 노드를 따로 띄워 부르던 것과 같은 함수(scripts/ocr/read-*-ai.mjs)
//  - 위치 확인 = 크롤러 입구가 /api/location-hook으로 부르던 것과 같은 함수(precheckLocation·readLocationOnly)를 같은 실행 안에서
//  - 서버에는 따로 묶어 싣는다(dist/api-intake, vite.api.config.mjs --mode intake) — 위치 확인 서버 묶음(dist/api-lib)은 그대로 둔다
//  - DB = 같은 등록 입구(public.ingest_job)와 같은 비공개 표(research_artifacts)
// 새 판정·새 표는 없다. 원문·열쇠·주소는 로그에 쓰지 않는다.
import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { IntakeEngine, withOverloadRetry } from '../../src/lib/intakeEngine.ts'
import { coreHoldReason, receiveJob, StoreError } from '../../src/lib/intakeStore.ts'
import { readCompanyByAi, readWorkplaceByAi } from '../../scripts/ocr/read-company-ai.mjs'
import { readAddressesByAi } from '../../scripts/ocr/read-address-ai.mjs'
import { readOccupationByAi } from '../../scripts/ocr/read-occupation-ai.mjs'
import { readWorkDaysByAi } from '../../scripts/ocr/read-workdays-ai.mjs'
import { readImageAI } from '../../scripts/ocr/ai-reader.mjs'
import { apiReserve, googlePlacesRequest, goongRequest, precheckLocation, readLocationOnly, vietmapRequest } from './auto-location-runtime.mjs'
import { askJSON, READ_MAX_TOKENS } from '../../scripts/ocr/ai-ask.mjs'

export { StoreError as IntakeStoreError }

// ── 사진 받기(크롤러 입구 http_download_image와 같은 한도) ─────────────────────────────────────────
const IMAGE_BUCKET = 'job-images'
const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

export async function downloadImage(url, fetchImpl = fetch) {
  if (typeof url !== 'string' || !url.startsWith('https://')) return null
  try {
    const res = await fetchImpl(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000) })
    if (!res.ok) return null
    const type = String(res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    if (!(type in IMAGE_TYPES) || Number(res.headers.get('content-length') ?? 0) > MAX_IMAGE_BYTES) return null
    const data = Buffer.from(await res.arrayBuffer())
    return data.length && data.length <= MAX_IMAGE_BYTES ? { data, type } : null
  } catch { return null }
}

/** 포스터 글자 읽기 — 등록 뒤 판독과 같은 판독기(ai-reader.mjs, 교정 시험이 묶여 있어 그대로 쓴다: 파일 경로를 받는다). 실패하면 null. */
export async function readPosterText(url, { download = downloadImage, read = readImageAI } = {}) {
  const got = await download(url)
  if (!got) return null
  let dir
  try {
    dir = await mkdtemp(join(tmpdir(), 'intake-poster-'))
    const file = join(dir, `poster.${IMAGE_TYPES[got.type]}`)
    await writeFile(file, got.data)
    const text = await withOverloadRetry(() => read(file))
    return String(text?.text ?? text ?? '')
  } catch { return null } finally { if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {}) }
}

const isFacebookImage = (url) => {
  if (typeof url !== 'string' || !url.startsWith('https://')) return false
  try { const host = new URL(url).hostname.toLowerCase(); return host === 'fbcdn.net' || host.endsWith('.fbcdn.net') } catch { return false }
}

/** 페이스북 사진(곧 만료되는 주소)을 우리 저장소로 복사 — 크롤러 입구 store_facebook_images와 같다(다른 출처 사이트 그림은 복사하지 않음).
 *  하나라도 실패하면 원래 값 그대로 두고 등록은 계속한다. 복사한 장수를 돌려준다. */
export async function storeFacebookImages(db, job, { download = downloadImage, baseUrl = '', limit = 5 } = {}) {
  const images = (Array.isArray(job.images) ? job.images : []).filter((x) => typeof x === 'string')
  if (!images.length || !images.every(isFacebookImage)) return 0
  const stored = []
  for (const url of images.slice(0, limit)) {
    const got = await download(url)
    if (!got) return 0
    const path = `facebook/${createHash('sha256').update(got.data).digest('hex').slice(0, 32)}.${IMAGE_TYPES[got.type]}`
    try {
      // 경로가 내용 지문이라 내용이 바뀌지 않는다 — 오래 캐시
      const { error } = await db.storage.from(IMAGE_BUCKET).upload(path, got.data, { contentType: got.type, upsert: true, cacheControl: '31536000' })
      if (error) return 0
    } catch { return 0 }
    stored.push(path)
  }
  job.images = stored
  job.image_url = `${String(baseUrl).replace(/\/+$/, '')}/storage/v1/object/public/${IMAGE_BUCKET}/${stored[0]}`
  return stored.length
}

// ── DB 통로(src/lib/intakeStore.ts IntakeDb) ───────────────────────────────────────────────────────
// 기존 공고 조회 칸 — 크롤러 입구 _LOOKUP_COLUMNS와 같다. 글 한 건마다 조회하므로 수집원 전체 목록은 같은 공고 판정 칸만 읽고(본문 제외), 찾은 한 줄만 전체 칸을 읽는다.
const MATCH_COLUMNS = 'id,title,company,location,source_url'
const LOOKUP_COLUMNS = `${MATCH_COLUMNS},salary,application_deadline,description,active,origin,admin_hidden,occupation_code`
const fail = (error, what) => { if (error) throw Object.assign(new Error(`${what}: ${error.message ?? ''}`.slice(0, 500)), { code: error.code, details: error.details }) }

export function intakeDb(db) {
  const artifacts = () => db.from('research_artifacts')
  return {
    async artifactGet(kind, name) {
      const { data, error } = await artifacts().select('payload,meta').eq('kind', kind).eq('name', name).limit(1)
      fail(error, 'artifact_get')
      const row = Array.isArray(data) ? data[0] : null
      return row ? { payload: row.payload ?? {}, meta: row.meta ?? {} } : null
    },
    async artifactInsertIfAbsent(kind, name, payload, meta) {
      const { error } = await artifacts().upsert({ kind, name, payload, meta }, { onConflict: 'kind,name', ignoreDuplicates: true })
      fail(error, 'artifact_insert')
    },
    async artifactSetMeta(kind, name, meta) {
      const { error } = await artifacts().update({ meta }).eq('kind', kind).eq('name', name)
      fail(error, 'artifact_update')
    },
    async ingest(payload) {
      const { data, error } = await db.rpc('ingest_job', { p: payload })
      fail(error, 'ingest_job')
      const id = Number(data)
      if (!Number.isSafeInteger(id) || id <= 0) throw new Error('ingest_job이 공고 번호를 돌려주지 않음')
      return id
    },
    async existingRows(source, origin) {
      const tagged = await db.from('local_jobs').select(MATCH_COLUMNS).like('description', `%[source:${source}]%`)
      fail(tagged.error, 'existing_rows')
      const rows = [...(tagged.data ?? [])]
      if (origin) {
        const bySite = await db.from('local_jobs').select(MATCH_COLUMNS).like('source_url', `${origin}%`)
        fail(bySite.error, 'existing_rows')
        const seen = new Set(rows.map((r) => r.id))
        rows.push(...(bySite.data ?? []).filter((r) => !seen.has(r.id)))
      }
      return rows
    },
    async existingRow(id) {
      const { data, error } = await db.from('local_jobs').select(LOOKUP_COLUMNS).eq('id', id).limit(1)
      fail(error, 'existing_row')
      return (Array.isArray(data) ? data[0] : null) ?? null
    },
  }
}

// ── 위치 확인(실제 연결) ───────────────────────────────────────────────────────────────────────────
/** /api/location-hook의 precheck·read_address와 같은 함수·같은 한도(Google은 DB 월 한도 안에서만). Goong·Google 열쇠가 없으면 그 단계만 건너뛴다. */
export function liveLocation(db, { vietmap, goong, google }) {
  return {
    precheck: (input) => precheckLocation(db, vietmapRequest(vietmap), input, goong ? goongRequest(goong) : null,
      google ? googlePlacesRequest(google, apiReserve(db, 'google_text_search')) : null),
    readAddress: async (input) => readLocationOnly(input),
  }
}

// ── 엔진 부품(src/lib/intakeEngine.ts IntakeDeps) ──────────────────────────────────────────────────
/** AI 읽기 한 번: 과부하(529)는 잠깐 뒤 다시(withOverloadRetry), 그 밖의 오류(열쇠 없음·한도·잘림)는 '지금 못 부름'(null) — 엔진이 보류 사유로 바꾼다. */
const unavailableAsNull = (call) => withOverloadRetry(call).catch(() => null)

/** precheck·readAddress는 위치 확인 실행부(auto-location-runtime)의 함수를 받는다 — 닿지 못하면 크롤러 입구(_post_hook)와 같은 사유로 답한다. */
/** ask = 판독기가 AI를 부르는 함수를 바꿔 넣을 때만(저장 없는 시험 실행의 모델 비교). 안 주면 판독기 기본값(운영과 같은 부르기). */
export function intakeDeps({ precheck, readAddress, readers = {}, readPoster = readPosterText, ask }) {
  const r = { readCompanyByAi, readWorkplaceByAi, readAddressesByAi, readOccupationByAi, readWorkDaysByAi, ...readers }
  return {
    readCompany: (text) => unavailableAsNull(() => r.readCompanyByAi({ text }, ask)),
    readWorkplace: (text, company) => unavailableAsNull(() => r.readWorkplaceByAi({ text, company }, ask)),
    readAddresses: (text, site) => unavailableAsNull(() => r.readAddressesByAi({ text, site }, ask)),
    readOccupation: (title, text) => unavailableAsNull(() => r.readOccupationByAi({ title, text }, ask)),
    readWorkDays: (text) => unavailableAsNull(() => r.readWorkDaysByAi({ text }, ask)),
    readPoster,
    readAddress: async (input) => { try { return (await readAddress(input)) ?? {} } catch { return { reason: 'precheck_unavailable' } } },
    precheck: async (input) => { try { return (await precheck(input)) ?? { findable: false, reason: 'precheck_unavailable' } } catch { return { findable: false, reason: 'precheck_unavailable' } } },
  }
}

/** 받은 원문 1건 처리. 요청 하나가 엔진 하나를 쓴다(같은 원문을 AI에 두 번 묻지 않음 — 지점 여러 개·다시 판독). */
export async function receiveOne(db, job, { precheck, readAddress, times = {}, baseUrl = '', readers, readPoster, download } = {}) {
  const engine = new IntakeEngine(intakeDeps({ precheck, readAddress, readers, readPoster }))
  return receiveJob(intakeDb(db), engine, job, {
    times,
    // 사진 복사 실패는 등록을 막지 않는다(크롤러 입구와 같음)
    beforeSave: async (branch) => { try { await storeFacebookImages(db, branch, { baseUrl, ...(download ? { download } : {}) }) } catch { /* 원래 값 그대로 */ } },
  })
}

/** 저장 없는 시험 실행(#1503 3-5): 같은 판정을 끝까지 하되 원본 보관·보류함·등록 입구를 부르지 않는다. 답은 판정 종류·사유·걸린 시간뿐(원문·주소·회사 이름 없음).
 *  위치 확인은 평소 확인과 같아서 지도 조회 결과 저장·월 한도 차감은 그대로 일어난다. model = 판독 모델만 바꿔 같은 원문을 비교할 때. */
export async function tryOne(job, { precheck, readAddress, readers, readPoster, model } = {}) {
  const started = Date.now()
  const done = (kind, reason = '', more = {}) => ({ status: 'dry_run', kind, reason, ...more, ms: Date.now() - started })
  const core = coreHoldReason(job)  // 마감 지남(제외)·연락처 없음(검토 보류) — 받는 곳과 같은 순서로 먼저 본다
  if (core) return done(core.startsWith('deadline_expired') ? 'rejected' : 'review', core.split(':')[0])
  const ask = model ? (p, o = {}) => askJSON(p, { maxTokens: READ_MAX_TOKENS, strict: true, ...o, model }) : undefined
  const decided = await new IntakeEngine(intakeDeps({ precheck, readAddress, readers, readPoster, ask })).decide(job)
  if (decided.kind !== 'register') return done(decided.kind, decided.reason)
  return done('register', '', { branches: decided.jobs.length, unfound: decided.unfound.length, overflow: decided.overflow.length,
    occupation: decided.jobs.filter((j) => j.occupation_code).length, work_days: decided.jobs.filter((j) => j.work_days).length })
}
