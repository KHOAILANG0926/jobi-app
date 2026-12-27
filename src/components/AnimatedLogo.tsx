import { useEffect, useState } from 'react'

/** 머리 줄 로고(PC 대표 2026-12-26 "이 영상 적용", 휴대폰 웹 12-27): 서 있던 파랑이가 앉으며 i에 기대면 도넛이 떨어져 글자를 한 바퀴 굴러 파랑이 앞에 서고, 파랑이가 먹는다. 소리 없음, 약 18초 + 4초 쉼 반복.
 *  멈춘 첫 장면을 먼저 보여 주고, 화면이 다 뜬 뒤 움직이는 그림을 받아 같은 자리에 겹친다. 도넛이 글자 밖으로 도는 만큼 그림 좌우에 여백이 있어(780 중 36씩) siteChrome.css .site-logo가 당겨 맞춘다.
 *  동작 줄이기·데이터 절약을 켠 사람, 그림을 못 받은 때는 멈춘 첫 장면 그대로. */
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
      <img src="/images/logo-donut-still.webp" alt="Việc gần tôi" width="780" height="260" className="header-top__logo" />
      {load && <img src="/images/logo-donut-anim.webp" alt="" width="780" height="260" className="header-top__logo site-logo__anim" onLoad={() => setReady(true)} onError={() => { setLoad(false); setReady(false) }} />}
    </span>
  )
}
