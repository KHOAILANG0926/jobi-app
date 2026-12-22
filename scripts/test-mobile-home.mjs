// Read-only public screenshots + browser-only fixtures. Never writes to a service.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

const base = (process.env.BASE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '')
const out = process.env.SCREENSHOT_DIR || '/tmp/jobi-mobile-home'
await mkdir(out, { recursive: true })
const browser = await chromium.launch()
const results = []
async function ready(page) {
  await page.locator('[data-testid="home-map-job-counts"]').waitFor({ state: 'attached', timeout: 45000 })
  if (page.viewportSize().width > 760) {
    await page.getByText('Đang tải việc làm…', { exact: true }).waitFor({ state: 'hidden', timeout: 45000 })
  } else {
    await page.locator('[data-testid="home-map-job-counts"][data-loading="false"]').waitFor({ state: 'attached', timeout: 45000 })
  }
}
async function noOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(overflow <= 0, `horizontal overflow: ${overflow}px`)
  // 폰에서는 내용이 화면보다 넓으면 브라우저가 화면 자체(innerWidth)를 넓혀 축소해 보인다 — 위 비교로는 안 잡힘(#1601: 넘김 점 17개 = 437px)
  const layout = await page.evaluate(() => innerWidth)
  assert.equal(layout, page.viewportSize().width, `layout widened to ${layout}px on a ${page.viewportSize().width}px screen`)
}
const fixtures = Array.from({ length: 7 }, (_, i) => ({
  id: 900000 + i, title: `TEST ONLY — Công việc kiểm tra ${i + 1}`, company: 'TEST ONLY',
  category: 'san_xuat_xay_dung', occupation_code: '8211', salary: i % 2 ? '11 triệu/tháng' : '15 triệu/tháng', salary_period: 'month', salary_basis: 'base',
  location: i < 2 ? 'Bắc Ninh' : 'Hà Nội', active: true, admin_hidden: false,
  source: 'manual', description: 'TEST ONLY', employer_phone: '', posted_at: '2026-10-16',
  shift_type: i < 3 ? 'day' : null, urgent: i === 0, recruitment_type: 'direct',
}))
try {
  for (const width of [360, 390, 412, 1366]) {
    const context = await browser.newContext({ viewport: { width, height: width === 1366 ? 900 : 844 }, isMobile: width < 760, hasTouch: width < 760, serviceWorkers: 'block' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(base, { waitUntil: 'domcontentloaded' })
    await ready(page)
    assert.equal(await page.locator('.home-jobs-error').count(), 0, 'public jobs must load, not fail silently')
    await noOverflow(page)
    await page.screenshot({ path: `${out}/live-home-${width}.jpg` })
    if (width < 760) {
      assert.equal(await page.locator('.mobile-bottom-nav a:visible').count(), 4)
      assert.equal(await page.locator('.home-brand-hero').isVisible(), true, 'original Korea hero restored')
      assert.match(await page.locator('.home-brand-hero').evaluate(el => getComputedStyle(el).backgroundImage), /korea-hero-mobile.webp/)
      assert.equal(await page.locator('.home-korea-slot').count(), 0, 'compact replacement removed')
      await page.getByRole('button', { name: 'Mở tất cả danh mục', exact: true }).click()
      await page.getByRole('dialog', { name: 'Tất cả danh mục' }).waitFor()
      await page.screenshot({ path: `${out}/live-menu-${width}.jpg` })
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Mức lương', exact: true }).click()
      await page.getByRole('dialog', { name: 'Bộ lọc việc làm' }).waitFor()
      await noOverflow(page)
      await page.screenshot({ path: `${out}/live-filters-${width}.jpg` })
      await page.keyboard.press('Escape')
      assert.equal(await page.evaluate(() => document.body.style.overflow), '')
      await page.getByRole('button', { name: 'Danh sách', exact: true }).click()
      assert.equal(await page.locator('.hme__map').isVisible(), false)
      await page.screenshot({ path: `${out}/live-list-${width}.jpg` })
      await page.getByRole('button', { name: 'Bản đồ', exact: true }).click()
      assert.equal(await page.locator('.hme__map').isVisible(), true)
    } else {
      assert.equal(await page.locator('.layout__header').isVisible(), true)
      assert.equal(await page.locator('.home-brand-hero').isVisible(), true)
      // 대표 2026-12-21 PC 시안: 왼쪽 필터 칸·지도 요약 대신 위쪽 필터 한 줄 + 왼쪽 공고 목록 + 오른쪽 지도.
      assert.equal(await page.locator('.hmx-bar').isVisible(), true)
      assert.equal(await page.locator('.home-location-notice').isVisible(), false, 'desktop added notice removed')
      assert.equal((await page.locator('.home-brand-hero__lead').innerText()).trim(), 'Hàng nghìn cơ hội việc làm tốt đang chờ bạn')
      assert.equal((await page.locator('.hmx-head__title').innerText()).startsWith('Việc làm gần bạn'), true)
      const [list, map] = await Promise.all(['.hmx .hme__panel', '.hmx-mapcard'].map(q => page.locator(q).boundingBox()))
      assert.ok(list.x + list.width <= map.x + 1 && Math.abs(map.width / (list.width + map.width) - 0.6) < 0.02, `PC 목록 40% · 지도 60%: ${list.width} / ${map.width}`)
      assert.equal(await page.getByRole('combobox', { name: 'Vị trí', exact: true }).inputValue(), 'Hà Nội')
    }
    assert.deepEqual(errors, [], 'no uncaught page errors')
    results.push({ kind: 'public-live', width, ok: true })
    await context.close()
  }

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
  let rows = fixtures
  let queryFailed = false
  await context.route('**/rest/v1/**', route => {
    const table = new URL(route.request().url()).pathname.split('/').pop()
    const payload = table === 'local_jobs' ? rows : []
    return route.fulfill({ status: table === 'local_jobs' && queryFailed ? 503 : 200, contentType: 'application/json', body: JSON.stringify(payload) })
  })
  await context.route('**/api/map-locations?**', route => route.fulfill({ json: { points: {} } }))
  await context.addInitScript(() => {
    window.__geoCalls = 0
    navigator.geolocation.getCurrentPosition = (success, error) => {
      window.__geoCalls += 1
      if (window.__allowGeo) success({ coords: { latitude: 21.0285, longitude: 105.8542, accuracy: 10 } })
      else error({ code: 1, message: 'test permission denied' })
    }
  })
  const page = await context.newPage()
  await page.goto(base)
  await ready(page)
  assert.equal(await page.evaluate(() => window.__geoCalls), 0, 'no unsolicited GPS permission request')
  assert.equal(await page.locator('.discovery-carousel__page').count(), 3)
  await page.getByRole('button', { name: 'Nhóm công việc tiếp theo', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('.discovery-carousel__paging > span')?.textContent === '2/3')
  await page.getByRole('button', { name: 'Mức lương', exact: true }).click()
  await page.getByRole('button', { name: '12M+', exact: true }).click()
  await page.getByRole('dialog', { name: 'Bộ lọc việc làm' }).getByRole('button', { name: /Xem 4 việc làm/ }).click()
  assert.equal(await page.locator('[data-section="all"] .discovery-job').count(), 4, 'salary filters feed carousel and list')
  await page.getByRole('button', { name: 'Đặt lại', exact: true }).click()
  assert.equal(await page.locator('[data-section="all"] .discovery-job').count(), 7)
  await page.locator('.home-mobile-header__location').click()
  assert.equal(await page.locator('#hme-region').inputValue(), '')
  await page.locator('#hme-region').selectOption({ label: 'Hà Nội' })
  await page.getByRole('dialog', { name: 'Bộ lọc việc làm' }).getByRole('button', { name: /Xem 5 việc làm/ }).waitFor()
  await page.locator('.hme-loc__current').click()
  await page.locator('#hme-region').selectOption({ label: 'Bắc Ninh' })
  await page.getByRole('dialog', { name: 'Bộ lọc việc làm' }).getByRole('button', { name: /Xem 2 việc làm/ }).click()
  assert.equal(await page.locator('[data-section="all"] .discovery-job').count(), 2)
  assert.match(await page.locator('.home-mobile-header__location').innerText(), /Bắc Ninh/)
  await page.getByRole('button', { name: 'Đặt lại', exact: true }).click()
  await page.getByRole('button', { name: 'Dùng vị trí hiện tại', exact: true }).click()
  await page.locator('.home-discovery-status').filter({ hasText: 'Không lấy được vị trí' }).waitFor()
  assert.equal(await page.evaluate(() => window.__geoCalls), 1)
  await page.evaluate(() => { window.__allowGeo = true })
  await page.locator('.home-mobile-header__location').click()
  await page.locator('.hme-loc__menu').getByRole('button', { name: 'Gần tôi', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('[data-testid="home-map-job-counts"]')?.getAttribute('data-radius-active') === 'true')
  await page.getByRole('button', { name: 'Đóng bộ lọc', exact: true }).click()
  assert.match(await page.locator('.home-mobile-header__location').innerText(), /Vị trí hiện tại/)
  results.push({ kind: 'browser-only-fixture', case: 'carousel/filter/reset/manual-region/GPS-allow-deny', ok: true })

  // 대표 2026-12-22: 현재 위치(GPS)는 방문 간 기억하지 않는다 — 새로고침하면 처음 상태로.
  await page.reload()
  await ready(page)
  assert.doesNotMatch(await page.locator('.home-mobile-header__location').innerText(), /Vị trí hiện tại/, 'GPS is not remembered')

  for (const count of [0, 1, 2, 3, 4]) {
    rows = fixtures.slice(0, count)
    await page.reload()
    await ready(page)
    assert.equal(await page.locator('.discovery-carousel__page').count(), Math.ceil(count / 3))
    assert.equal(await page.locator('.discovery-carousel .discovery-job').count(), count)
    assert.equal(await page.locator('.home-discovery-empty').isVisible(), count === 0)
    await noOverflow(page)
    results.push({ kind: 'browser-only-fixture', case: `record-count-${count}`, ok: true })
  }
  rows = [{ ...fixtures[0], salary: 'Thỏa thuận' }]
  await page.reload()
  await ready(page)
  assert.match(await page.locator('.hme__panel').innerText(), /TEST ONLY — Công việc kiểm tra 1/, 'negotiable jobs remain in map results')
  results.push({ kind: 'browser-only-fixture', case: 'negotiable-salary-preserved', ok: true })
  queryFailed = true
  await page.reload()
  await ready(page)
  assert.equal(await page.locator('.home-jobs-error').isVisible(), true)
  assert.equal(await page.locator('.home-discovery-empty').isVisible(), false, 'query error is not an empty result')
  results.push({ kind: 'browser-only-fixture', case: 'API-error-distinct-from-empty', ok: true })
  await context.close()
  // 대표 2026-12-22: 위치는 브라우저 저장소에 두지 않고, 로그인 사용자가 직접 고른 지역 '이름'만 계정(user_profiles.map_region)에 저장해 다음 방문 때 되살린다.
  // 현재 위치(GPS) 좌표는 저장하지도 보내지도 않는다(지도 그림 회사의 타일 요청은 우리 서버가 아니라 제외). 비로그인은 계정에 아무것도 보내지 않는다. 서버 응답은 가짜다(운영 쓰기 없음).
  for (const mobile of [true, false]) for (const signedIn of [true, false]) {
    const label = `${mobile ? 'mobile' : 'desktop'}-${signedIn ? 'signed-in' : 'guest'}`
    const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', geolocation: { latitude: 21.123457, longitude: 105.987653 }, permissions: ['geolocation'] })
    const uid = '00000000-0000-4000-8000-0000000000a1'
    let account = null  // 계정 줄(없음에서 시작 — 프로필을 아직 안 쓴 계정)
    const writes = []
    const sent = []
    ctx.on('request', r => { if (/supabase\.co|\/api\//.test(r.url())) sent.push(decodeURIComponent(r.url()) + ' ' + (r.postData() ?? '')) })
    if (signedIn) await ctx.addInitScript(id => {
      const b64 = v => btoa(JSON.stringify(v)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
      const exp = Math.floor(Date.now() / 1000) + 3600
      const user = { id, aud: 'authenticated', role: 'authenticated', email: 'test-only@example.com', app_metadata: {}, user_metadata: { name: 'TEST ONLY', role: 'seeker' }, created_at: '2026-12-22T00:00:00Z' }
      localStorage.setItem('sb-edhuesdnuxlbcfephutq-auth-token', JSON.stringify({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', exp })}.dGVzdA`, refresh_token: 'test-only', token_type: 'bearer', expires_in: 3600, expires_at: exp, user }))
    }, uid)
    await ctx.addInitScript(() => {
      window.__stored = []
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (k, v) { window.__stored.push(`${k}=${v}`); return set.call(this, k, v) }
    })
    await ctx.route('**/auth/v1/**', route => route.fulfill({ json: {} }))
    await ctx.route('**/rest/v1/**', route => {
      const req = route.request(), table = new URL(req.url()).pathname.split('/').pop(), single = /pgrst\.object/.test(req.headers().accept ?? '')
      if (table !== 'user_profiles') return route.fulfill({ json: table === 'local_jobs' ? fixtures : single ? null : [] })
      if (req.method() === 'GET') return single && !account ? route.fulfill({ status: 200, json: [] }) : route.fulfill({ json: single ? account : account ? [account] : [] })
      const body = JSON.parse(req.postData()); writes.push(body)
      if (req.method() === 'PATCH' && !account) return route.fulfill({ json: [] })
      account = { ...account, ...body }
      return route.fulfill({ status: req.method() === 'POST' ? 201 : 200, json: [{ user_id: uid }] })
    })
    await ctx.route('**/api/map-locations?**', route => route.fulfill({ json: { points: {} } }))
    const p = await ctx.newPage()
    const where = () => mobile ? p.locator('.home-mobile-header__location').innerText() : p.getByRole('combobox', { name: 'Vị trí', exact: true }).evaluate(el => el.selectedOptions[0].textContent)
    const showing = async re => { for (let i = 0; i < 50 && !re.test(await where()); i++) await p.waitForTimeout(200); assert.match(await where(), re, label) }
    await p.goto(base); await ready(p)
    // ① 현재 위치를 써도 저장·전송 없음
    if (mobile) { await p.locator('.home-mobile-header__location').click(); await p.locator('.hme-loc__menu').getByRole('button', { name: 'Gần tôi', exact: true }).click(); await p.getByRole('button', { name: 'Đóng bộ lọc', exact: true }).click() }
    else await p.getByRole('combobox', { name: 'Vị trí', exact: true }).selectOption('__user')
    await showing(/Vị trí hiện tại/)
    await p.waitForTimeout(1500)
    assert.deepEqual(writes, [], `${label}: GPS writes nothing to the account`)
    // ② 지역을 직접 고르면 로그인일 때만 이름이 계정에
    if (mobile) { await p.locator('.home-mobile-header__location').click(); await p.locator('#hme-region').selectOption({ label: 'Bắc Ninh' }); await p.getByRole('dialog', { name: 'Bộ lọc việc làm' }).getByRole('button', { name: /Xem 2 việc làm/ }).click() }
    else await p.getByRole('combobox', { name: 'Vị trí', exact: true }).selectOption({ label: 'Bắc Ninh' })
    await showing(/Bắc Ninh/)
    for (let i = 0; i < 25 && signedIn && !account; i++) await p.waitForTimeout(200)
    await p.waitForTimeout(500)
    assert.ok(writes.every(w => JSON.stringify(Object.keys(w).filter(k => k !== 'user_id')) === '["map_region"]' && w.map_region === 'Bắc Ninh'), `${label}: only the region name is sent ${JSON.stringify(writes)}`)
    assert.equal(account?.map_region ?? null, signedIn ? 'Bắc Ninh' : null, `${label}: account region`)
    // ③ 다음 방문: 로그인은 계정에서 복원(다시 저장하지 않음), 비로그인은 처음 상태
    const before = writes.length
    const stored = await p.evaluate(() => window.__stored)
    await p.reload(); await ready(p)
    if (signedIn) await showing(/Bắc Ninh/)
    else { await p.waitForTimeout(1500); assert.match(await where(), mobile ? /Chọn khu vực/ : /Hà Nội/, `${label}: not remembered`) }
    assert.equal(writes.length, before, `${label}: restoring does not write`)
    // ④ 브라우저 저장소·우리 서버 요청에 위치가 없음
    stored.push(...await p.evaluate(() => [...window.__stored, ...[localStorage, sessionStorage].flatMap(s => Object.entries(s).map(e => e.join('=')))]))
    assert.deepEqual(stored.filter(v => /Bắc Ninh|viewport|mapOrigin|21\.12\d|105\.98\d/.test(v)), [], `${label}: no location in browser storage`)
    assert.deepEqual(sent.filter(v => /21\.12\d|105\.98\d/.test(v)), [], `${label}: GPS never sent to our servers`)
    results.push({ kind: 'browser-only-fixture', case: `map-region-account-${label}`, ok: true })
    await ctx.close()
  }
  const desktopContext = await browser.newContext({ viewport: { width: 1366, height: 900 } })
  await desktopContext.route('**/rest/v1/**', route => route.fulfill({ json: new URL(route.request().url()).pathname.endsWith('/local_jobs') ? fixtures : [] }))
  await desktopContext.route('**/api/map-locations?**', route => route.fulfill({ json: { points: {} } }))
  const desktopPage = await desktopContext.newPage()
  await desktopPage.goto(`${base}/?q=NO_MATCH_DESKTOP_TEST`)
  await ready(desktopPage)
  assert.equal(await desktopPage.locator('[data-testid="home-map-job-counts"]').getAttribute('data-loaded'), '7', 'desktop map retains previous independent job source')
  await desktopPage.getByRole('combobox', { name: 'Vị trí', exact: true }).selectOption({ label: 'Bắc Ninh' })
  assert.equal(await desktopPage.locator('[data-testid="home-map-job-counts"]').getAttribute('data-loaded'), '7', 'desktop region restores previous camera-only behavior')
  results.push({ kind: 'browser-only-fixture', case: 'desktop-previous-copy-notice-region-search-scope', ok: true })
  await desktopContext.close()
  const noGpuContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await noGpuContext.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind.startsWith('webgl') ? null : getContext.call(this, kind, ...args)
    }
  })
  const noGpuPage = await noGpuContext.newPage()
  await noGpuPage.goto(base)
  await ready(noGpuPage)
  await noGpuPage.locator('.hme__map').scrollIntoViewIfNeeded()
  // 2026-11-05 이후 WebGL이 없으면 안내 대신 WebGL 없는 대체 지도(raster)를 그린다(GeoapifyMapCanvas → RasterMapCanvas).
  // 안내(.hme-map__notice)는 바탕 그림(타일)을 못 받을 때만 나오므로 네트워크에 따라 달라진다 → 대체 지도가 보이는지로 검사(#559).
  await noGpuPage.locator('.hme-map[data-map-provider="raster"]').waitFor({ state: 'visible', timeout: 45000 })
  assert.equal(await noGpuPage.locator('.home-mobile-header').isVisible(), true, 'map GPU failure must not remove the home page')
  await noGpuPage.screenshot({ path: `${out}/no-webgl-home.jpg` })
  results.push({ kind: 'browser-only-fixture', case: 'WebGL-unavailable-raster-map-preserves-home', ok: true })
  await noGpuContext.close()
} finally {
  await browser.close()
  await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2))
  console.log(JSON.stringify(results, null, 2))
}
