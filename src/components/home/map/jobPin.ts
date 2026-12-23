import type { HomeMapMarker } from './HomeMapTypes'

/** 급여 알약 상자(px). 화면 핀 자리는 아래 가운데가 근무지다. */
export const PAY_PIN = { width: 104, height: 28 } as const

/** 공고 자리 하나의 모양을 채운다: 급여 글자(pay)가 있으면 흰 알약(메인, 대표 2026-12-23 시안), 없으면 빨간 물방울 핀(앱·그 밖). 바깥 상자 크기를 돌려준다. */
export function fillJobPin(element: HTMLElement, group: HomeMapMarker[], selected: boolean): { width: number; height: number } {
  const pin = document.createElement('span')
  const pay = group[0].pay
  if (pay) {
    pin.className = `hme-pay${selected ? ' is-selected' : ''}`
    pin.textContent = group.length > 1 ? `${pay} +${group.length - 1}` : pay
    element.appendChild(pin)
    return PAY_PIN
  }
  pin.className = `hme-pin${selected ? ' is-selected' : ''}${group.some(m => m.kind && m.kind !== 'exact') ? ' hme-pin--representative' : ''}`
  element.appendChild(pin)
  if (group.length > 1) {
    const count = document.createElement('span')
    count.className = 'hme-map__job-count'
    count.textContent = String(group.length)
    element.appendChild(count)
  }
  return selected ? { width: 30, height: 30 } : { width: 24, height: 24 }
}
