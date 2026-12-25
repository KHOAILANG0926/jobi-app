import { useState } from 'react'
import { useBrandsOptional } from '../../context/BrandsContext'
import { AiPhotoBadge } from '../../lib/AiPhotoBadge'
import { brandLogoFor } from '../../lib/brandLogo'
import { brandBackdropColor, jobSubPhotoUrl } from '../../lib/companyLogo'
import type { Job } from '../../types/job'

/** 메인 카드의 업무·매장 사진 한 곳(지도 목록·핀 말풍선·오늘 신규·B등급). 고르는 규칙은 상세와 같다(companyLogo):
 *  사업장·브랜드 전용 사진 → 같은 직무 공용 사진('Minh họa' 표시), 전용 사진 없는 프랜차이즈는 브랜드 색 배경 + 로고. */
export default function JobPhoto({ job, className = '', showLogo = true, src }: { job: Job; className?: string; showLogo?: boolean; src?: string }) {
  const brands = useBrandsOptional()
  const [failed, setFailed] = useState(false)
  const logo = brandLogoFor(job, brands)
  const color = brandBackdropColor(job, brands, logo)
  if (color) return <span className={`job-photo job-photo--brand ${className}`} style={{ backgroundColor: color }}>{showLogo && logo && !failed && <img src={logo} alt="" loading="lazy" onError={() => setFailed(true)} />}</span>
  const photo = src ?? jobSubPhotoUrl(job, brands, logo)   // src = 칸이 미리 고른 사진(주목할 기업)
  return <span className={`job-photo ${className}`}><img src={photo} alt="" loading="lazy" /><AiPhotoBadge url={photo} variant="corner" /></span>
}
