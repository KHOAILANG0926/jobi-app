// Only normalized public TopCV paths can leave this function. No database client.
const base = 'https://www.topcv.vn'
const detail = /^\/viec-lam\/[a-zA-Z0-9_-]+\/(\d+)\.html$/
let nextRead = 0

async function read(path) {
  if (Date.now() < nextRead) throw Error('busy')
  nextRead = Date.now() + 4000
  const response = await fetch(base + path, {
    redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { 'User-Agent': 'ViecGanBanBot/1.0 (+https://viecganban.vn)' }
  })
  if (!response.ok) throw Error('unavailable')
  let size = 0
  const parts = []
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > 4000000) throw Error('large')
    parts.push(chunk)
  }
  const html = Buffer.concat(parts).toString()
  if (/xác nhận bạn không phải (là )?robot|verify you are human|<title>just a moment/i.test(html)) throw Error('blocked')
  return html
}

function posting(html) {
  for (const [, raw] of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let item
    try { item = JSON.parse(raw) } catch { continue }
    const job = [item['@graph'] || item].flat().find(j => j?.['@type'] === 'JobPosting')
    if (job?.title && job.description) return job
  }
  throw Error('missing')
}

export async function draft(url, seen, get = read) {
  const list = '/tim-viec-lam-moi-nhat'
  let path
  if (url) {
    const parsed = new URL(url)
    if (parsed.origin === base && parsed.pathname === '/viec-lam-tot-nhat') {
      const page = Number(parsed.searchParams.get('page') ?? 1)
      if (!Number.isInteger(page) || page < 1 || page > 1000) throw Error('invalid')
      const root = parsed.pathname
      const html = await get(root + (page === 1 ? '' : '?page='+page))
      const ids = new Set([...html.matchAll(/data-job-id="(\d+)"[^>]*data-box="BoxSearchResult"/g)].map(m=>m[1]))
      const jobs = new Map()
      for (const [,path,id] of html.matchAll(/href=["'](?:https:\/\/www\.topcv\.vn)?(\/viec-lam\/[\w-]+\/(\d+)\.html)[?#"']/gi)) {
        if (ids.has(id)) jobs.set(id,base+path)
      }
      if (!jobs.size) throw Error('missing')
      const next = root+'?page='+(page+1)
      return {jobs:[...jobs],page,next:html.includes(next+'"') || html.includes(next+"'") ? base+next : ''}
    }
    if (parsed.origin !== base || !detail.test(parsed.pathname)) throw Error('invalid')
    path = parsed.pathname
  } else {
    const html = await get(list)
    const paths = [...html.matchAll(/href=["'](?:https:\/\/www\.topcv\.vn)?(\/viec-lam\/[\w-]+\/\d+\.html)[?#"']/gi)]
    path = paths.find(m => !seen.includes(detail.exec(m[1])[1]))?.[1]
    if (!path) throw Error('empty')
    await new Promise(resolve => setTimeout(resolve, 4100))
  }
  const job = posting(await get(path))
  const salary = job.baseSalary
  const amount = salary?.value
  const addresses = [job.jobLocation].flat().map(l => l?.address).filter(Boolean)
  return {
    id: detail.exec(path)[1], title: String(job.title), company: String(job.hiringOrganization?.name || ''),
    salary: [amount?.minValue, amount?.maxValue].filter(Boolean).map(x => Number(x).toLocaleString('vi-VN')).join(' – ')
      + ' ' + (salary?.currency || '') + (amount?.unitText === 'MONTH' ? '/tháng' : ''),
    address: addresses.map(a => [a.streetAddress, a.addressLocality, a.addressRegion].filter(Boolean).join(', ')).join(' · '),
    deadline: String(job.validThrough || '').slice(0,10),
    body: String(job.description).replace(/<br[^>]*>|<\/(?:li|p|div)>/gi,'\n').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').trim()
  }
}

export default async function preview(req,res) {
  if (req.method !== 'POST') return res.status(405).json({})
  const {url,seen} = req.body || {}
  if (typeof url !== 'string' || url.length > 2048 || !Array.isArray(seen) || seen.length > 100) return res.status(400).json({})
  try { return res.status(200).json(await draft(url,seen)) }
  catch (e) {
    const error = ['busy','empty','invalid','missing'].includes(e.message) ? e.message : 'unavailable'
    return res.status(error === 'busy' ? 429 : 422).json({error})
  }
}
