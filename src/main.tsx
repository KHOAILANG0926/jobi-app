import './lib/browserEnvInstall' // 브라우저 저장소·이벤트 어댑터를 다른 모듈보다 먼저 끼운다(구조 정리 3번)
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import App from './App'
import type { ServerView } from './context/JobsContext'
import './index.css'
import './components/apply.css'
import './components/home/homeDiscovery.css'
import './components/siteChrome.css'

const rootEl = document.getElementById('root')!

// api/ssr.js가 렌더링한 페이지만 이 태그를 내려준다(SSR을 거치지 않은 일반
// 라우트는 없음 → 항상 일반 클라이언트 렌더로 폴백). 전체 공고가 아니라 그 화면이
// 쓴 값(ServerView)만 들어 있다. 서버와 다른 값으로 hydrate하면 mismatch를 내므로 그대로 넘긴다.
const initialStateEl = document.getElementById('__INITIAL_STATE__')
let initialView: ServerView | undefined
if (initialStateEl?.textContent) {
  try {
    initialView = (JSON.parse(initialStateEl.textContent) as { view?: ServerView }).view
  } catch (e) {
    console.error('Failed to parse __INITIAL_STATE__', e)
  }
}

if (initialView !== undefined) {
  hydrateRoot(
    rootEl,
    <StrictMode>
      <App initialView={initialView} />
    </StrictMode>,
    {
      // hydration mismatch는 React가 자동으로 전체 클라이언트 재렌더로
      // 복구하기 때문에 사용자에게는 안 보이지만, 원인 자체는 실제 버그다
      // (2026-09-22 이 콜백으로 App.tsx의 lazy 라우트 vs entry-server.tsx의
      // 즉시 import 불일치를 실측으로 찾아낸 적 있음) — 조용히 묻히지 않게
      // 콘솔에는 남긴다.
      onRecoverableError: (error, errorInfo) => {
        console.error('React hydration recovered from an error:', error, (errorInfo as { componentStack?: string })?.componentStack)
      },
    },
  )
} else {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
