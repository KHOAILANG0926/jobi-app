// 수집 원본 관리자 조회 실증(Lee 2026-12-05): 운영 api/admin?action=crawl-source(기존 관리자 인증 api/admin.js)로 원본 한 줄을 실제로 읽는다.
// 기존 계정만 쓴다 — 관리자 = ADMIN_E2E_EMAIL/PASSWORD(관리자 E2E와 같은 계정), 관리자 아님 = Play 심사용 구직자(vgb-review-seeker, PLAY_REVIEW_PASSWORD).
// 로그인은 사이트와 같은 Supabase 비밀번호 로그인(공개 anon 키, src/lib/supabase.ts). 새 인증·새 계정 없음, 읽기만.
// 공개 로그에는 일치 여부·글자 수만 — 원문·원본 주소·토큰은 찍지 않는다(공개 저장소). 기대값은 원문·원본 주소의 sha256(되살릴 수 없는 값).
// 사용: CHECK_NAME=<줄 이름 64자> EXPECT_TEXT_SHA=<64자> EXPECT_URL_SHA=<64자> node scripts/ops/crawl-source-admin-check.mjs
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const BASE = process.env.BASE_URL || 'https://www.viecganban.vn'
const SUPABASE_URL = 'https://edhuesdnuxlbcfephutq.supabase.co'
const ANON = readFileSync(new URL('../../src/lib/supabase.ts', import.meta.url), 'utf8').match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/)?.[0]
const { CHECK_NAME = '', EXPECT_TEXT_SHA = '', EXPECT_URL_SHA = '', ADMIN_E2E_EMAIL, ADMIN_E2E_PASSWORD, PLAY_REVIEW_PASSWORD } = process.env
const sha = (t) => createHash('sha256').update(String(t ?? ''), 'utf8').digest('hex')
const hex64 = /^[0-9a-f]{64}$/
let failed = 0
const result = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}: ${msg}`); if (!ok) failed++ }

export async function login(email, password, fetcher = fetch) {
  const r = await fetcher(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
  const j = await r.json().catch(() => ({}))
  if (!j.access_token) throw Error(`로그인 실패(HTTP ${r.status})`)
  return j.access_token
}

export async function read(query, token, fetcher = fetch) {
  const r = await fetcher(`${BASE}/api/admin?action=crawl-source&${query}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  return { status: r.status, body: await r.json().catch(() => ({})) }
}

async function main() {
  if (![CHECK_NAME, EXPECT_TEXT_SHA, EXPECT_URL_SHA].every((v) => hex64.test(v))) throw Error('CHECK_NAME·EXPECT_TEXT_SHA·EXPECT_URL_SHA는 64자 16진수')
  if (!ANON || !ADMIN_E2E_EMAIL || !ADMIN_E2E_PASSWORD || !PLAY_REVIEW_PASSWORD) throw Error('비밀값 없음(ADMIN_E2E_EMAIL·ADMIN_E2E_PASSWORD·PLAY_REVIEW_PASSWORD) 또는 anon 키 못 읽음')
  const q = `name=${CHECK_NAME}`
  // 1) 로그인 없음 → 401
  const anon = await read(q, '')
  result(anon.status === 401 && !JSON.stringify(anon.body).includes('source_text'), `로그인 없이 조회 차단(HTTP ${anon.status})`)
  // 2) 관리자 아닌 실제 계정(구직자) → 403
  const seeker = await read(q, await login('vgb-review-seeker@example.invalid', PLAY_REVIEW_PASSWORD))
  result(seeker.status === 403 && !JSON.stringify(seeker.body).includes('source_text'), `관리자 아닌 계정(구직자) 조회 차단(HTTP ${seeker.status})`)
  // 3) 관리자 → 원문 전문·원본 주소
  const adminToken = await login(ADMIN_E2E_EMAIL, ADMIN_E2E_PASSWORD)
  const one = await read(q, adminToken)
  const p = one.body?.item?.payload || {}
  result(one.status === 200, `관리자 조회(HTTP ${one.status})`)
  result(sha(p.source_text) === EXPECT_TEXT_SHA, `원문 전문 일치 — ${String(p.source_text || '').length}자, sha256 ${sha(p.source_text).slice(0, 12)}`)
  result(sha(p.source_url) === EXPECT_URL_SHA, `원본 주소 일치 — sha256 ${sha(p.source_url).slice(0, 12)}`)
  result(sha(p.source_url) === CHECK_NAME || sha(`${p.source_url}|${p.branch_location || ''}`) === CHECK_NAME, '줄 이름 = 원본 주소(+지점) 해시')
  const versions = one.body?.item?.meta?.versions || []
  console.log(`정보: 공고 ${p.source}:${p.source_id ?? ''} · 회사 ${String(p.company || '').slice(0, 40)} · 원문 판 ${versions.length || 1} · 처리 이력 ${(one.body?.item?.meta?.history || []).length}줄`)
  // 4) 관리자 목록은 요약만(원문 전문·원본 주소 없음)
  const list = await read('limit=1000', adminToken)
  const listText = JSON.stringify(list.body)
  result(list.status === 200 && Array.isArray(list.body.items) && list.body.items.some((i) => i.name === CHECK_NAME) && !listText.includes('source_text') && !listText.includes('"source_url"'),
    `관리자 목록 ${list.body?.items?.length ?? 0}줄(요약만, 원문·원본 주소 없음)`)
  if (failed) process.exitCode = 1
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.log(`FAIL: ${e.message}`); process.exitCode = 1 })
