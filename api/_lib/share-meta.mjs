// 검색·공유 미리보기에 쓰는 화면 제목·설명 한 곳(api/ssr.js, 이슈 #1925 SEO 1단계).
// index.html의 기본 og 태그를 그 화면 값으로 바꾼다. og:url은 상세·목록의 canonical과 같은 값만 넣는다 —
// index.html은 모든 화면이 같이 쓰는 껍데기라 거기에 고정 주소를 적으면 Facebook이 다른 화면도 메인으로 묶는다.
export function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** <title>·description과 og:title·og:description을 같은 값으로 바꾼다. */
export function withPageText(html, { title, description }) {
  const t = escapeHtml(title)
  const d = escapeHtml(description)
  return html
    .replace(/<title>.*?<\/title>/, () => `<title>${t}</title>`)
    .replace(/<meta name="description" content=".*?" \/>/, () => `<meta name="description" content="${d}" />`)
    .replace(/<meta property="og:title" content=".*?" \/>/, () => `<meta property="og:title" content="${t}" />`)
    .replace(/<meta property="og:description" content=".*?" \/>/, () => `<meta property="og:description" content="${d}" />`)
}

/** canonical과 og:url은 늘 같은 주소다. */
export function withPageUrl(html, url) {
  const u = escapeHtml(url)
  return html.replace('</head>', () => `<link rel="canonical" href="${u}" /><meta property="og:url" content="${u}" /></head>`)
}
