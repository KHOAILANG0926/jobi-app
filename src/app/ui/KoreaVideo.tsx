import { useEffect, useRef, useState } from 'react'

/** 앱 첫 화면 한국 일자리 배너의 영상(대표 2026-12-24 "앱에는 동영상을 집어넣어야"). 소리 없이 반복하며,
 *  움직임 줄이기·데이터 절약이거나 자동 재생이 막히면 첫 장면 그림(CSS)만 보인다. */
export default function KoreaVideo() {
  const ref = useRef<HTMLVideoElement>(null)
  const [enabled, setEnabled] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    setEnabled(!saveData && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [])

  useEffect(() => {
    const video = ref.current
    if (!video) return
    video.muted = true
    video.play().catch(() => { /* 첫 장면 그림이 그대로 보인다 */ })
  }, [enabled])

  if (!enabled) return null
  return <video ref={ref} className={'app-kr__video' + (ready ? ' app-kr__video--ready' : '')} src="/images/app-hero-workers.mp4"
    muted loop playsInline autoPlay preload="auto" aria-hidden tabIndex={-1} onPlaying={() => setReady(true)} />
}
