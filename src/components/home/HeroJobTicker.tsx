import { useEffect, useState } from 'react'
import { useLang } from '../../lib/i18n'
import { KOREA_SITE_URL } from '../../lib/koreaSite'

// 데모용: 2026-12-24 저녁 한국 사이트(/jobs)에 실제로 올라와 있던 공고. 운영 반영 때는 한국 사이트의 지금 공고를 받아 오도록 바꾼다(고정 목록을 운영에 올리지 않음).
type Txt = { vi: string; ko: string; en: string }
const HOUR: Txt = { vi: '/giờ', ko: '/시간', en: '/hour' }
const MONTH: Txt = { vi: '/tháng', ko: '/월', en: '/month' }
const VIEW: Txt = { vi: 'Xem việc này', ko: '이 일자리 보기', en: 'View this job' }
const SERVE: Txt = { vi: 'Phục vụ quán ăn', ko: '식당 서빙', en: 'Restaurant server' }
const COOK: Txt = { vi: 'Làm bếp', ko: '주방', en: 'Kitchen' }
const JOBS: { id: string; pay: number; unit: Txt; role: Txt; place: Txt }[] = [
  { id: '6c2a4757-022d-4174-98e9-12470f684ca8', pay: 13500, unit: HOUR, role: SERVE, place: { vi: 'Gần ga Sinpung', ko: '신풍역 근처', en: 'Near Sinpung Station' } },
  { id: '75f1b903-2493-4eb7-9af4-ae1547cdbd8e', pay: 3000000, unit: MONTH, role: { vi: 'Công nhân nhà máy', ko: '공장 생산직', en: 'Factory worker' }, place: { vi: 'Hwaseong, Gyeonggi', ko: '경기 화성', en: 'Hwaseong, Gyeonggi' } },
  { id: '7dab4981-c220-472e-813c-c32855b464b1', pay: 12000, unit: HOUR, role: SERVE, place: { vi: 'Gần ga Migeum', ko: '미금역 근처', en: 'Near Migeum Station' } },
  { id: 'f09932dc-1d2b-4840-844a-0fb8dd715750', pay: 2900000, unit: MONTH, role: COOK, place: { vi: 'Gần ga Jangji', ko: '장지역 근처', en: 'Near Jangji Station' } },
  { id: '53b1881c-f25b-48b2-a95e-c6ca3716a5d9', pay: 12000, unit: HOUR, role: { vi: 'Phụ bếp, rửa bát', ko: '주방 보조·설거지', en: 'Kitchen helper' }, place: { vi: 'Gwangmyeong, Gyeonggi', ko: '경기 광명', en: 'Gwangmyeong, Gyeonggi' } },
  { id: '2edb78dd-ebd2-4dc8-b455-852605c10ec3', pay: 12500, unit: HOUR, role: SERVE, place: { vi: 'Gangnam, Seoul', ko: '서울 강남', en: 'Gangnam, Seoul' } },
]

/** PC 메인 배너의 한국 일자리 한 줄(대표 2026-12-24 "클릭을 하게 할 수 있는 유도 장치"). 배너 전체가 지금 보이는 공고로 가는 링크 하나다. 4초마다 바뀌고, 마우스를 올리거나 키보드로 고르면 멈춘다. */
export default function HeroJobTicker() {
  const { lang } = useLang()
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => setIndex(i => (i + 1) % JOBS.length), 4000)
    return () => clearInterval(timer)
  }, [paused])

  const job = JOBS[index]
  const pay = job.pay.toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')
  return (
    <a className={`home-hero-job home-hero-job--${lang}`} href={`${KOREA_SITE_URL}/jobs/${job.id}`}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <span className="home-hero-job__line" key={job.id}>
        <strong>{pay}{lang === 'ko' ? '원' : ' won'}<small>{job.unit[lang]}</small></strong>
        <span className="home-hero-job__what">{job.role[lang]} · {job.place[lang]}</span>
      </span>
      <span className="home-hero-job__go">{VIEW[lang]}<i aria-hidden>→</i></span>
    </a>
  )
}
