// 자율 완주(#988) 강제: 작업 중 허락을 구하는 질문으로 턴을 끝내는지 판정한다(Lee 2026-12-06, #1425).
// 판정은 순수 함수 한 곳. Stop 훅(.claude/hooks/stop-gate.mjs)이 마지막 응답 글을 넘겨 부른다.
// 예외: 대표만 정할 수 있는 두 시점(운영 DB 전환 dry-run, 최종 Approve)과 대표 결정이 필요한 변경(규정·화면 모양·돈).
const ASK_END = /(까요|을까요|ㄹ까요|할래요|드릴까요|괜찮을까요|될까요|나요|십니까|하시겠습니까|지켜볼까요)\s*[?？]\s*[\s"'”’)\]*_`]*$/u
const LEE_ONLY = /(approve|dry-?run|운영 DB|마이그레이션|규정 변경|화면 모양|새 열쇠|유료|결제|삭제 범위|대표(님)?(이|께서)? 정해)/iu

export function lastParagraph(text) {
  const parts = String(text ?? '').trim().split(/\n\s*\n/)
  return (parts[parts.length - 1] ?? '').trim()
}

// 마지막 문단이 허락을 구하는 질문이고, 대표 전용 사유가 없으면 true
export function endsWithPermissionAsk(text) {
  const last = lastParagraph(text)
  if (!last) return false
  const lines = last.split('\n').map((l) => l.trim()).filter(Boolean)
  const tail = lines.slice(-3).join('\n')
  if (!ASK_END.test(lines[lines.length - 1])) return false
  return !LEE_ONLY.test(tail)
}

export function lastAssistantText(transcriptJsonl) {
  const rows = String(transcriptJsonl ?? '').split('\n').filter(Boolean)
  for (let i = rows.length - 1; i >= 0; i--) {
    let o
    try { o = JSON.parse(rows[i]) } catch { continue }
    const m = o.message ?? o
    if ((o.type ?? m.role) !== 'assistant' && m.role !== 'assistant') continue
    const c = m.content
    const txt = typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b?.type === 'text').map((b) => b.text).join('\n') : ''
    if (txt.trim()) return txt
  }
  return ''
}
