// 실제 앱 화면 자동 검사 (배포 강제 규칙 DR3, 2026-10-15 사용자 지시).
// 사용: BASE_URL=https://viecganban.vn node scripts/ops/app-smoke.mjs
//   PC(1366×900)·모바일(390×844) 두 화면에서 메인과 공고 상세를 실제 브라우저로 열어 확인한다.
//   - 메인: 페이지 오류 없음, 탐색 영역(.hme) 표시, 지도 영역까지 스크롤하면 지도(또는 대체 지도)가 뜸
//   - 상세: 공개 공고 1건(DB 공개 조회로 고름)을 열어 제목이 보이고 페이지 오류가 없음
//   - 앱(/app, 구조 정리 2026-11-26): 앱 홈(탭바)과 같은 공고의 앱 상세(제목 칸)를 열고, 두 화면 모두 가로 넘침(칸 밀림)이 없어야 함. 웹 검사와 같은 입구라 PR·운영 검사 모두에서 돈다.
// 결과는 app-smoke-result.json 과 GitHub Summary에 남기고, 하나라도 실패하면 exit 1.
// 키는 쓰지 않는다: Supabase URL·anon 키는 사이트 번들에 이미 공개된 값(src/lib/supabase.ts)을 읽는다.
import { chromium } from 'playwright'
import { appendFileSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const BASE_URL = (process.env.BASE_URL || '').replace(/\/$/, '')
if (!BASE_URL) { console.error('BASE_URL 필요'); process.exit(2) }

const src = readFileSync(new URL('../../src/lib/supabase.ts', import.meta.url), 'utf8')
const SUPABASE_URL = src.match(/https:\/\/[a-z0-9]+\.supabase\.co/)?.[0]
const ANON = src.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/)?.[0]

async function pickPublicJob() {
  if (!SUPABASE_URL || !ANON) return null
  const res = await fetch(`${SUPABASE_URL}/rest/v1/local_jobs?select=id,title&active=eq.true&admin_hidden=eq.false&order=id.desc&limit=1`,
    { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } })
  if (!res.ok) throw new Error(`공개 공고 조회 실패 HTTP ${res.status}`)
  return (await res.json())[0] ?? null
}

const VIEWPORTS = [
  { name: 'PC', viewport: { width: 1366, height: 900 } },
  { name: '모바일', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
]

const shotName = (path) => (path === '/ho-so' ? 'cv' : path === '/cong-dong' ? 'community' : path === '/' ? 'home' : path === '/app/' ? 'app-home' : path.startsWith('/app/') ? 'app-detail' : 'detail')
// 화면이 가로로 넘치면(칸 밀림·잘림) 실패 — 앱·웹 공통 기본 검사
const noHorizontalOverflow = async (page) => {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
  if (o.sw > o.cw + 1) throw new Error(`가로 넘침(scrollWidth ${o.sw} > ${o.cw})`)
}

async function checkPage(context, path, assertions, device) {
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e.message || e)))
  const res = await page.goto(BASE_URL + path, { waitUntil: 'domcontentloaded', timeout: 60_000 })
  const status = res?.status() ?? 0
  const notes = []
  if (status >= 400 || status === 0) notes.push(`HTTP ${status}`)
  try { await assertions(page, notes) } catch (e) { notes.push(String(e.message || e).split('\n')[0]) }
  if (errors.length) notes.push(`페이지 오류: ${errors.slice(0, 3).join(' | ').slice(0, 300)}`)
  mkdirSync('app-smoke-screens', {recursive:true})
  await page.screenshot({path:`app-smoke-screens/${device === 'PC' ? 'pc' : 'mobile'}-${shotName(path)}.png`})
  await page.close()
  return { path, status, ok: notes.length === 0, notes }
}

const results = []
const browser = await chromium.launch()
let job = null
try { job = await pickPublicJob() } catch (e) { results.push({ device: '-', path: 'DB', ok: false, notes: [String(e.message)] }) }
for (const v of VIEWPORTS) {
  const context = await browser.newContext({ viewport: v.viewport, isMobile: v.isMobile, hasTouch: v.hasTouch })
  results.push({ device: v.name, ...(await checkPage(context, '/', async (page) => {
    await page.locator('.hme').first().waitFor({ state: 'visible', timeout: 30_000 })
    await page.locator('.hme__map').first().scrollIntoViewIfNeeded()
    // 지도 캔버스(VietMap·대체 지도) 또는 지도 그리기 영역이 생겨야 한다. 계속 "Đang tải bản đồ…"만이면 실패.
    await page.locator('.hme__map canvas, .hme__map .hme-map__canvas, .hme__map [data-map-provider]').first()
      .waitFor({ state: 'attached', timeout: 45_000 })
  }, v.name)) })
  if (job) {
    results.push({ device: v.name, ...(await checkPage(context, `/viec-lam/sb-${job.id}`, async (page) => {
      await page.getByRole('heading', { level: 1 }).first().waitFor({ state: 'visible', timeout: 30_000 })
      const h1 = (await page.getByRole('heading', { level: 1 }).first().innerText()).trim()
      if (!h1) throw new Error('상세 제목이 비어 있음')
    }, v.name)) })
  }
  // 이력서(CV) PDF 내려받기(웹 /ho-so, 로그인 없이 열림): 'Tải xuống PDF'를 누르면 실제 PDF 파일이 받아져야 한다. PDF 도구(jspdf·html2canvas)는 이 단추에서 따로 불러오는 묶음이라
  // 빌드 설정(청크 분리)이 바뀌어도 깨지지 않는지 운영에서 확인한다(#1147).
  if (v.name === 'PC') results.push({ device: v.name, ...(await checkPage(context, '/ho-so', async (page) => {
    const btn = page.getByRole('button', { name: 'Tải xuống PDF' })
    await btn.waitFor({ state: 'visible', timeout: 30_000 })
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), btn.click()])
    const file = await download.path()
    const bytes = readFileSync(file)
    if (bytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('내려받은 파일이 PDF가 아님')
    if (bytes.length < 5_000) throw new Error(`PDF가 너무 작음(${bytes.length}바이트)`)
  }, v.name)) })
  // 웹 휴대폰 화면 가로 넘침(#1208, 2026-11-28): /cong-dong 목록 표와 /ho-so 이력서 만들기(미리보기 포함)가 화면보다 넓어 옆으로 밀리던 것의 재발 방지 — 운영에서 매 배포 확인.
  if (v.name !== 'PC') {
    results.push({ device: v.name, ...(await checkPage(context, '/cong-dong', async (page) => {
      await page.locator('.community-table').first().waitFor({ state: 'visible', timeout: 30_000 })
      await noHorizontalOverflow(page)
    }, v.name)) })
    results.push({ device: v.name, ...(await checkPage(context, '/ho-so', async (page) => {
      await page.locator('.cv-builder__preview-wrap').first().waitFor({ state: 'attached', timeout: 30_000 })
      await noHorizontalOverflow(page)
    }, v.name)) })
  }
  // 앱(/app): 같은 데이터가 앱 화면에서도 열려야 한다(웹과 독립 운영, 공통 데이터 규격 확인)
  results.push({ device: v.name, ...(await checkPage(context, '/app/', async (page) => {
    await page.locator('[data-testid="app-tabbar"]').first().waitFor({ state: 'visible', timeout: 30_000 })
    await noHorizontalOverflow(page)
  }, v.name)) })
  // 브랜드 상세(#1223): 없는 브랜드 키여도 같은 화면 틀(app-brand)이 열리고 '찾을 수 없음' 안내가 나온다(운영 브랜드 데이터에 의존하지 않음)
  results.push({ device: v.name, ...(await checkPage(context, '/app/thuong-hieu/smoke-check', async (page) => {
    await page.locator('[data-testid="app-brand"]').first().waitFor({ state: 'visible', timeout: 30_000 })
    await noHorizontalOverflow(page)
  }, v.name)) })
  if (job) {
    results.push({ device: v.name, ...(await checkPage(context, `/app/viec-lam/sb-${job.id}`, async (page) => {
      // data-job-id는 공고가 실제로 열렸을 때만 붙는다(없는 공고 안내 화면과 구분)
      await page.locator('[data-testid="app-detail"][data-job-id]').first().waitFor({ state: 'visible', timeout: 30_000 })
      const title = (await page.locator('.app-dcard__title').first().innerText()).trim()
      if (!title) throw new Error('앱 상세 제목이 비어 있음')
      await noHorizontalOverflow(page)
    }, v.name)) })
  }
  await context.close()
}
await browser.close()

const ok = results.every((r) => r.ok)
const summary = { base: BASE_URL, checkedAt: new Date().toISOString(), job: job ? `sb-${job.id}` : '공개 공고 없음(상세 검사 생략)', ok, results }
writeFileSync('app-smoke-result.json', JSON.stringify(summary, null, 2))
const lines = [`## 실제 화면 자동 검사: ${ok ? '통과' : '실패'}`, `- 대상: ${BASE_URL} · 상세 공고: ${summary.job}`,
  ...results.map((r) => `- ${r.ok ? '✅' : '❌'} ${r.device} ${r.path}${r.notes?.length ? ' — ' + r.notes.join('; ') : ''}`)]
console.log(lines.join('\n'))
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n')
if (!ok) { for (const r of results.filter((x) => !x.ok)) console.log(`::error::${r.device} ${r.path}: ${r.notes.join('; ')}`); process.exit(1) }
