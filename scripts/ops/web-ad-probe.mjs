// 앱(/app/) 메뉴에서 웹 페이지로 연결되는 링크가 광고를 보여 주는지 실제 운영 화면에서 관찰한다(#1031 11, 대표 2026-12-03).
// Google Play '광고 포함' 신고·데이터 보안 답변의 근거다. 관찰만 하며 값을 바꾸지 않는다(열쇠·로그인 없음, 읽기 전용 공개 화면).
// 광고 판정 = ① AdSense 스크립트(adsbygoogle.js) 로드 ② 광고 칸(ins.adsbygoogle) ③ 광고 iframe(googlesyndication·doubleclick·google_ads_iframe)
// ④ 직접 만든 광고 칸(.ad-slot). AdSense 자동 광고는 스크립트 로드 뒤 몇 초 안에 ②③을 만들 수 있어 페이지마다 대기한다.
import { chromium } from 'playwright'
import { writeFileSync, mkdirSync } from 'node:fs'

export const AD_SELECTORS = {
  scripts: 'script[src*="adsbygoogle.js"]',
  slots: 'ins.adsbygoogle',
  iframes: 'iframe[src*="googlesyndication"], iframe[src*="doubleclick"], iframe[id^="aswift"], iframe[id^="google_ads_iframe"]',
  houseSlots: '.ad-slot',
}

export function summarize(rows) {
  const withAds = rows.filter((r) => r.slots + r.iframes + r.houseSlots > 0)
  return { checked: rows.length, withAds: withAds.map((r) => r.path), withScriptOnly: rows.filter((r) => r.scripts > 0 && r.slots + r.iframes + r.houseSlots === 0).map((r) => r.path) }
}

async function main() {
  const base = (process.env.BASE_URL || 'https://www.viecganban.vn').replace(/\/$/, '')
  const outDir = process.env.SCREENSHOT_DIR || 'web-ad-probe'
  mkdirSync(outDir, { recursive: true })
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  const rows = []
  try {
    // 앱 메뉴(정적 링크)에서 앱 밖(웹) 주소만 모은다 — /app/ 아래 주소는 앱 입구(app.html)라 광고 코드가 없다(app.html은 광고 스크립트가 없는 별도 입구).
    await page.goto(base + '/app/menu', { waitUntil: 'networkidle', timeout: 60000 })
    const hrefs = await page.$$eval('a.app-menu__row[href]', (as) => as.map((a) => a.getAttribute('href')))
    const webPaths = [...new Set(hrefs.filter((h) => h && h.startsWith('/') && !h.startsWith('/app')))]
    const appPaths = ['/app/', '/app/menu', '/app/ban-do']
    console.log(`메뉴 링크 ${hrefs.length}개 중 웹 주소 ${webPaths.length}개:`, webPaths.join(' '))
    for (const p of [...appPaths, ...webPaths]) {
      const r = await page.goto(base + p, { waitUntil: 'networkidle', timeout: 60000 }).catch((e) => ({ status: () => 0, err: e.message }))
      await page.waitForTimeout(7000)   // 자동 광고가 붙을 시간
      const count = async (sel) => page.locator(sel).count()
      const row = { path: p, web: !p.startsWith('/app'), status: r.status?.() ?? 0, scripts: await count(AD_SELECTORS.scripts), slots: await count(AD_SELECTORS.slots), iframes: await count(AD_SELECTORS.iframes), houseSlots: await count(AD_SELECTORS.houseSlots) }
      rows.push(row)
      console.log(`${row.web ? '웹' : '앱'} ${p} → HTTP ${row.status} · AdSense 스크립트 ${row.scripts} · ins.adsbygoogle ${row.slots} · 광고 iframe ${row.iframes} · 자체 광고 칸 ${row.houseSlots}`)
      await page.screenshot({ path: `${outDir}/${p.replace(/[^a-z0-9]+/gi, '_') || 'root'}.png` })
    }
  } finally { await browser.close() }
  const web = summarize(rows.filter((r) => r.web))
  const app = summarize(rows.filter((r) => !r.web))
  const result = { base, checkedAt: new Date().toISOString(), rows, app, web }
  writeFileSync(`${outDir}/result.json`, JSON.stringify(result, null, 2))
  console.log(`앱 입구 광고 있는 화면: ${app.withAds.length ? app.withAds.join(' ') : '없음'} (검사 ${app.checked}곳)`)
  console.log(`앱 메뉴에서 열리는 웹 화면 광고 있는 곳: ${web.withAds.length ? web.withAds.join(' ') : '없음'} (검사 ${web.checked}곳) · 스크립트만 로드: ${web.withScriptOnly.join(' ') || '없음'}`)
  if (rows.some((r) => r.status === 0 || r.status >= 400)) { console.log('FAILED: 열리지 않은 화면 있음'); process.exit(1) }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.log('FAILED:', e?.message || e); process.exit(1) })
}
