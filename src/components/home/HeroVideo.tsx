import { useEffect, useRef, useState } from 'react'

/** PC 메인 배너 영상(대표 2026-12-24). 소리 없이 반복하며, 휴대폰 폭·움직임 줄이기·데이터 절약에서는 받지 않고 첫 장면 그림(CSS)만 보인다. */
export default function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null)
  const [enabled, setEnabled] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    setEnabled(!saveData
      && window.matchMedia('(min-width: 769px)').matches
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [])

  useEffect(() => {
    const video = ref.current
    if (!video) return
    video.muted = true
    video.play().catch(() => { /* 자동 재생이 막히면 첫 장면 그림이 그대로 보인다 */ })
  }, [enabled])

  if (!enabled) return null
  return (
    <video ref={ref} className={`home-brand-hero__video${ready ? ' is-ready' : ''}`} src="/images/home-hero-workers.mp4"
      muted loop playsInline autoPlay preload="auto" aria-hidden tabIndex={-1} onPlaying={() => setReady(true)} />
  )
}
