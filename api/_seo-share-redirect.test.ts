/** #1925 SEO 1단계: 옛 주소(viecganban.vn) → 새 주소 영구 이동과 공유 미리보기(og) 태그. 빌드 결과 없이 도는 시험. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { withPageText, withPageUrl } from './_lib/share-meta.mjs'

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')

// ① 옛 주소 이동: 수집기·DB·운영 검사가 옛 주소의 /api/를 직접 부르므로 /api/는 옮기지 않는다.
const { redirects } = JSON.parse(read('../vercel.json'))
const move = redirects.find((r: { has?: { type: string }[] }) => r.has?.some((h) => h.type === 'host'))
assert.ok(move, '옛 주소 이동 규칙이 있다')
assert.equal(move.permanent, true, '영구 이동(308)')
assert.equal(move.destination, 'https://viecgantoi.vn/:path', '같은 경로로 간다(쿼리는 Vercel이 그대로 붙임)')
const host = new RegExp(`^${move.has[0].value}$`)
for (const h of ['viecganban.vn', 'www.viecganban.vn']) assert.ok(host.test(h), `${h}는 옮긴다`)
for (const h of ['viecgantoi.vn', 'www.viecgantoi.vn', 'jobi-rosy.vercel.app', 'viecganbanxvn', 'viecganban.vn.evil.io']) assert.ok(!host.test(h), `${h}는 옮기지 않는다`)
const source = new RegExp(`^${move.source.replace(':path', '')}$`)
for (const p of ['/', '/viec-lam/sb-4982', '/sitemap.xml', '/app/']) assert.ok(source.test(p), `${p}는 옮긴다`)
for (const p of ['/api/intake', '/api/location-hook', '/api/map-locations', '/api/status-recheck']) assert.ok(!source.test(p), `${p}는 옮기지 않는다`)

// ② 공유 미리보기: 실제 index.html 태그를 바꾼다(태그 모양이 바뀌면 여기서 실패).
const shell = read('../index.html')
const metas = (html: string, key: string) => [...html.matchAll(new RegExp(`<meta (?:property|name)="${key}" content="(.*?)" />`, 'g'))].map((m) => m[1])
for (const key of ['og:title', 'og:description', 'og:image', 'og:type']) assert.equal(metas(shell, key).length, 1, `기본 ${key} 하나`)
assert.match(metas(shell, 'og:image')[0], /^https:\/\/viecgantoi\.vn\//, '그림은 새 주소의 전체 주소')
assert.equal(metas(shell, 'og:url').length, 0, '껍데기에는 og:url이 없다(모든 화면이 메인으로 묶이지 않게)')

const url = 'https://viecgantoi.vn/viec-lam/tim-kiem?cat=a&region=b'
const page = withPageUrl(withPageText(shell, { title: 'Bán "hàng" $& <b>', description: 'Lương 7 triệu & ăn ca' }), url)
assert.ok(page.includes('<title>Bán &quot;hàng&quot; $&amp; &lt;b&gt;</title>'), '글자를 그대로(치환 기호·태그 안전) 넣는다')
assert.deepEqual([metas(page, 'og:title'), metas(page, 'og:description'), metas(page, 'description')], [['Bán &quot;hàng&quot; $&amp; &lt;b&gt;'], ['Lương 7 triệu &amp; ăn ca'], ['Lương 7 triệu &amp; ăn ca']])
assert.equal(metas(page, 'og:url')[0], page.match(/<link rel="canonical" href="(.*?)"/)?.[1], 'og:url = canonical')
assert.match(read('./ssr.js'), /withPageText\(finalHtml, \{ title: publicDescriptionText\(title\), description: publicDescriptionText\(description\) \}\)/, '공고 제목·설명은 전화번호를 지운 값만 내보낸다')
console.log('old domain redirect and share tags: passed')
