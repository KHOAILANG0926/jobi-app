import { useEffect, useState } from 'react'

/** PC 머리 줄 로고(대표 2026-12-26 "움직이는 로고 적용"): 도넛이 한 바퀴 돌며 떨어지고 파랑이가 먹는다. 소리 없음, 한 번 끝나면 5초 쉬고 다시.
 *  멈춘 로고를 먼저 보여 주고, 화면이 다 뜬 뒤 움직이는 오른쪽 부분(전체 708 가운데 111)만 받아 같은 자리에 겹친다. 모양은 siteChrome.css .site-logo.
 *  동작 줄이기·데이터 절약을 켠 사람, 그림을 못 받은 때는 멈춘 로고 그대로. */
export function AnimatedLogo() {
  const [load, setLoad] = useState(false)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (saveData || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let timer = 0
    const start = () => { timer = window.setTimeout(() => setLoad(true), 800) }
    if (document.readyState === 'complete') start()
    else window.addEventListener('load', start, { once: true })
    return () => { window.clearTimeout(timer); window.removeEventListener('load', start) }
  }, [])
  return (
    <span className={`site-logo${ready ? ' site-logo--moving' : ''}`}>
      <img src="/images/logo-wordmark.webp" alt="Việc gần tôi" width="708" height="260" className="header-top__logo" />
      {load && <img src="/images/logo-donut-anim.webp" alt="" width="111" height="260" className="header-top__logo site-logo__anim" onLoad={() => setReady(true)} onError={() => { setLoad(false); setReady(false) }} />}
    </span>
  )
}
