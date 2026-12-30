/** 공고 상세·검색 화면을 서버에서 그릴 때 브라우저 전용 저장소(sessionStorage 등)를 읽어 멈추지 않는지(2026-12-25 상세 전체 500). 실행: npm test */
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
try {
  const { render, renderPage } = await server.ssrLoadModule('/src/entry-server.tsx')
  const job = {
    id: 'sb-1', title: 'Nhân viên bán hàng', company: 'Cửa hàng thử', district: 'Bắc Ninh', location: 'Bắc Ninh', salary: '7 triệu', salaryMin: 7000000, salaryMax: 7000000,
    description: 'Bán hàng', shifts: [], tags: [], category: 'ban-hang', categories: [], images: [], benefits: [], requirements: [], workingHours: '', postedAt: '2026-12-25', type: 'full-time',
  }
  const detail = render('/viec-lam/sb-1', [job], false)
  if (!detail.includes('Cửa hàng thử')) throw new Error('상세 화면이 서버에서 그려지지 않음')
  render('/viec-lam/tim-kiem', [job], false)
  render('/viec-lam/khu-vuc', [job], false)

  // 대표 2026-12-30 페이지 과부하: HTML에 전체 공고를 싣지 않는다 — 공고가 늘어도 한 화면이 내려보내는 양은 그대로다.
  const many = Array.from({ length: 400 }, (_, i) => ({ ...job, id: `sb-${i + 1}`, title: `Nhân viên ${i + 1}`, company: `Cửa hàng ${i % 200}`, description: 'Bán hàng '.repeat(100), workLocations: [] }))
  const stateOf = (url: string, jobs: unknown[]) => { const { html, state } = renderPage(url, jobs, false); return { html, state, text: JSON.stringify(state) } }
  const one = stateOf('/viec-lam/sb-7', many)
  const oneView = one.state.view.data as { job: { id: string }; others: { id: string }[] }
  if (oneView.job.id !== 'sb-7' || oneView.others.map((o) => o.id).join() !== 'sb-207') throw new Error('상세: 이 공고 한 건과 같은 회사 다른 공고 제목만 싣는다')
  if ((one.text.match(/Bán hàng Bán hàng/g) ?? []).length === 0 || one.text.includes('"sb-8"')) throw new Error('상세: 다른 공고 내용이 실림')
  if (stateOf('/viec-lam/sb-9999', many).state.view.data.job !== null) throw new Error('없는 공고는 없다고 알려야 한다')
  const list = stateOf('/viec-lam/tim-kiem?page=2', many)
  const listView = list.state.view.data as { visible: { id: string }[]; total: number }
  if (listView.visible.length !== 20 || listView.total !== 400 || !list.html.includes('Tổng <!-- -->400')) throw new Error('검색: 한 쪽 20건과 전체 건수만 싣는다')
  const area = stateOf('/viec-lam/khu-vuc', many)
  if ((area.state.view.data as { visible: unknown[] }).visible.length !== 20) throw new Error('지역별: 보이는 20건만 싣는다')
  for (const url of ['/viec-lam/sb-7', '/viec-lam/tim-kiem', '/viec-lam/khu-vuc']) {
    const small = stateOf(url, many.slice(0, 210)).text.length, big = stateOf(url, many).text.length
    if (big > small * 1.1) throw new Error(`${url}: 공고가 늘면 HTML에 싣는 양도 늘어난다 (${small} → ${big})`)
  }
  console.log('server-rendered job pages: passed')
} finally {
  await server.close()
}
