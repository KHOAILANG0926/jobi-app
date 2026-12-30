/** 공고 상세·검색 화면을 서버에서 그릴 때 브라우저 전용 저장소(sessionStorage 등)를 읽어 멈추지 않는지(2026-12-25 상세 전체 500). 실행: npm test */
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { gzipSync, brotliCompressSync, constants } from 'node:zlib'

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
try {
  const { render, renderInitialPage } = await server.ssrLoadModule('/src/entry-server.tsx')
  const job = {
    id: 'sb-1', title: 'Nhân viên bán hàng', company: 'Cửa hàng thử', district: 'Bắc Ninh', location: 'Bắc Ninh', salary: '7 triệu', salaryMin: 7000000, salaryMax: 7000000,
    description: 'Bán hàng', shifts: [], tags: [], category: 'ban-hang', categories: [], images: [], benefits: [], requirements: [], workingHours: '', postedAt: '2026-12-25', type: 'full-time',
  }
  const detail = render('/viec-lam/sb-1', [job], false)
  if (!detail.includes('Cửa hàng thử')) throw new Error('상세 화면이 서버에서 그려지지 않음')
  render('/viec-lam/tim-kiem', [job], false)
  render('/viec-lam/khu-vuc', [job], false)
  const jobs = Array.from({ length: 1800 }, (_, i) => ({
    ...job, id: `sb-${i + 1}`, category: 'quan_ly_ban_hang', applicationDeadline: '', employerPhone: '',
    title: `Nhân viên bán hàng ${i + 1}`, description: `Bán hàng ${i + 1} — ` + 'Mô tả công việc và điều kiện làm việc. '.repeat(70),
    descriptionHtml: '<p>Detail only ' + 'Chi tiết công việc. '.repeat(30) + '</p>',
    workPeriod: i % 2 ? 'Ca sáng' : 'Ca tối',
  }))
  const ids = (html: string) => [...html.matchAll(/data-job-id="([^"]+)"/g)].map((match) => match[1])
  const serialize = (appHtml: string, state: unknown) =>
    appHtml + '<script id="__INITIAL_STATE__" type="application/json">' + JSON.stringify(state).replaceAll('<', '\\u003c') + '</script>'
  const measure = (html: string) => {
    const buf = Buffer.from(html)
    return { raw: buf.length, gzip: gzipSync(buf).length, brotli: brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length }
  }
  for (const count of [716, 1800]) {
    const all = jobs.slice(0, count)
    const detailUrl = '/viec-lam/sb-1'
    const detailPage = renderInitialPage(detailUrl, all, false, all[0])
    assert.equal(detailPage.state.jobs.length, 1)
    assert.equal(detailPage.state.jobs[0].descriptionHtml, all[0].descriptionHtml)
    assert.ok(detailPage.appHtml.includes('Cửa hàng thử'))
    assert.equal(render(detailUrl, detailPage.state.jobs, false), detailPage.appHtml)
    const beforeDetail = measure(serialize(render(detailUrl, all, false), { jobs: all, jobsError: false }))
    const afterDetail = measure(serialize(detailPage.appHtml, detailPage.state))
    assert.ok(afterDetail.raw < 100_000)
    console.log(JSON.stringify({ count, route: detailUrl, before: beforeDetail, after: afterDetail }))
    for (const [url, shown] of [
      ['/viec-lam/tim-kiem', 20], ['/viec-lam/tim-kiem?page=2&pageSize=50', 50],
      ['/viec-lam/tim-kiem?pageSize=100', 100], ['/viec-lam/khu-vuc', 20],
      ['/viec-lam/tim-kiem?q=zz_no_matching_job_zz', 0],
    ] as const) {
      const page = renderInitialPage(url, all, false)
      assert.equal(page.state.jobs.length, shown)
      assert.equal(page.state.page?.totalJobs, count)
      assert.equal(page.state.page?.resultCount, shown === 0 ? 0 : count)
      assert.ok(page.state.jobs.every((j: { descriptionHtml?: string }) => j.descriptionHtml === undefined))
      assert.deepEqual(page.state.jobs.map((j: { id: string }) => j.id), ids(page.appHtml))
      const hydrated = render(url, page.state.jobs, false, { page: page.state.page })
      assert.deepEqual(ids(hydrated), ids(page.appHtml))
      assert.ok(hydrated.includes(`Tổng ${shown === 0 ? 0 : count} việc làm`) || hydrated.includes(`Tổng <!-- -->${shown === 0 ? 0 : count}<!-- --> việc làm`))
      const before = measure(serialize(render(url, all, false), { jobs: all, jobsError: false }))
      const after = measure(serialize(page.appHtml, page.state))
      assert.ok(after.raw < 1_000_000, 'SSR response must stay below 1 MB in the load fixture')
      assert.ok(after.raw < before.raw)
      console.log(JSON.stringify({ count, route: url, before, after }))
    }
  }
  console.log('server-rendered job pages and bounded initial state: passed')
} finally {
  await server.close()
}
