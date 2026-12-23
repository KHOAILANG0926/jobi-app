// 공고 근무지 텍스트 → 공단(KCN/KCX) 중심 좌표 (src/data/industrialParks.ts의 출처 있는 좌표만).
// 표에 없는 공단·이름만 비슷한 다른 공단·같은 이름이 다른 지역에 있는 경우는 매칭하지 않는다(추정 금지).
import { INDUSTRIAL_PARKS, type IndustrialPark } from '../data/industrialParks.ts'

/** 성조 제거·소문자·기호를 공백으로 */
export function foldText(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

// 2026-10-25: "Nhà máy Quế Võ III"처럼 공장 이름이 공단 이름인 경우(#4879 ADTEK)도 공단 표 이름과 정확히 맞으면 그 공단.
// 표에 있는 이름(aliases)과만 맞추므로 "Nhà máy Samsung" 같은 회사 이름은 공단이 되지 않는다.
// "Khu CN"·"Cụm CN" 줄임도 같은 공단 낱말(#560 Codex #616: 줄임을 못 읽어 순번 확인을 건너뛰었음)
// "Khu đô thị & Dịch vụ VSIP Bắc Ninh"(공고 사이트가 쓰는 VSIP 단지 이름, 2026-11-29 실증): '&'·'và'는 foldText에서 공백이 되므로 "khu do thi (va) dich vu"도 같은 공단 낱말.
// 그 뒤에 공단 표 이름이 정확히 와야만 맞으므로 다른 도시구역 이름은 공단이 되지 않는다.
const KCN_TOKEN = /(?:^| )(?:kcn|kcx|ccn|khu cong nghiep|khu che xuat|cum cong nghiep|khu cn|cum cn|nha may|khu do thi(?: va)? dich vu)(?: cn)?(?= |$)/g
const NUMBERING = /^(?:\d+|i|ii|iii|iv|v|vi)$/

export function findIndustrialPark(...texts: (string | null | undefined)[]): IndustrialPark | undefined {
  // `requires`(같은 이름의 다른 지역 공단 구분)는 이 글자뿐 아니라 같은 공고의 다른 주소 글자(구·시)에서도 찾는다 —
  // 공단 이름과 지역이 서로 다른 칸에 적힌 공고("KCN VSIP" + "Phường Từ Sơn, Bắc Ninh")를 위해.
  const context = foldText(texts.filter(Boolean).join(' '))
  for (const raw of texts) {
    if (!raw) continue
    const folded = foldText(raw)
    let best: { park: IndustrialPark; len: number } | undefined
    for (const m of folded.matchAll(KCN_TOKEN)) {
      const after = folded.slice((m.index ?? 0) + m[0].length).trim()
      for (const park of INDUSTRIAL_PARKS) {
        if (park.requires && !park.requires.test(folded) && !park.requires.test(context)) continue
        for (const alias of park.aliases) {
          if (after !== alias && !after.startsWith(`${alias} `)) continue
          // 이름 바로 뒤에 순번이 붙으면(예: "quế võ 2") 다른 공단이다. alias 자체가 순번으로 끝나면 해당 없음.
          const next = after.slice(alias.length).trim().split(' ')[0]
          if (next && NUMBERING.test(next) && !NUMBERING.test(alias.split(' ').pop() ?? '')) continue
          if (!best || alias.length > best.len) best = { park, len: alias.length }
        }
      }
    }
    if (best) return best.park
  }
  return undefined
}

/** 글에 공단(KCN·khu công nghiệp·nhà máy 낱말 또는 공단 표의 VSIP 계열 이름)이 나오는가 — 공단 안 공고인지 '확정'하는 것이 아니라(Lee: 공단 이름만으로 공장 여부를 확정하지 않는다)
 *  가게 업종을 장소 유형·검색 결과로 확정하지 말아야 할 공장 맥락이 있는지 보는 용도(R2 #753). 같은 낱말 규칙(KCN_TOKEN)·표를 그대로 쓴다. */
const PARK_BRANDS = INDUSTRIAL_PARKS.filter((p) => p.id.startsWith('vsip')).flatMap((p) => p.aliases.filter((a) => a.split(' ').length === 1))
export function mentionsIndustrialPark(...texts: (string | null | undefined)[]): boolean {
  const folded = foldText(texts.filter(Boolean).join(' \n '))
  return folded.search(KCN_TOKEN) >= 0 || PARK_BRANDS.some((b) => new RegExp(`(?:^| )${b}(?: |$)`).test(folded))
}

/** 공단 길찾기("Đến cổng KCN") — 출처 있는 KCN 정문(gate) 좌표(`destination`)로만 만든다(2026-10-08 사용자 지시).
 *  영역 중심(lat/lng)은 절대 쓰지 않는다(빈 부지로 안내됨, 2026-10-07). 관리사무소(office)는 정문이 아니므로 쓰지 않는다.
 *  목적지가 없으면 null → 3단계(Gọi hỏi đường)로 넘어간다.
 *  링크는 반드시 좌표(destination=lat,lng)이고 이름 검색은 쓰지 않는다. */
export function industrialParkDirectionsUrl(park: Pick<IndustrialPark, 'destination'>): string | null {
  const d = park.destination
  if (!d || d.kind !== 'gate' || !Number.isFinite(d.lat) || !Number.isFinite(d.lng)) return null
  return `https://www.google.com/maps/dir/?api=1&destination=${d.lat},${d.lng}`
}

/** 길찾기 버튼 아래 한 줄 안내 — 목적지 종류별(공장 정문이 아님을 항상 밝힌다) */
export function industrialParkDirectionsNote(d: NonNullable<IndustrialPark['destination']>): string {
  const src = d.source.provider === 'OpenStreetMap' ? 'OpenStreetMap' : 'VietMap'
  return d.kind === 'gate'
    ? `Điểm đến là cổng khu công nghiệp theo ${src}, chưa phải cổng nhà máy bạn sẽ làm việc.`
    : `Điểm đến là văn phòng Ban quản lý khu công nghiệp theo ${src}, không phải cổng nhà máy.`
}

/** 공단 낱말(KCN 등) 없이 적힌 순번 공단 이름("CTY BAO BÌ Yuzhan - Quế võ 1", "THUẬN THÀNH 3") — 순번이 붙은 표 이름(que vo 1·thuan thanh 3)만, 뒤에 다른 순번이 붙지 않을 때.
 *  순번 없는 이름("Quế Võ")은 구·동 이름과 같아 공단으로 보지 않는다. 원래 성 고르기(administrativeArea.originalProvinceFor)에만 쓴다(대표 2026-12-17 47건 원문 44). */
export function findNumberedPark(...texts: (string | null | undefined)[]): IndustrialPark | undefined {
  const context = foldText(texts.filter(Boolean).join(' '))
  for (const raw of texts) {
    if (!raw) continue
    const words = ` ${foldText(raw)} `
    for (const park of INDUSTRIAL_PARKS) {
      if (park.requires && !park.requires.test(words) && !park.requires.test(context)) continue
      for (const alias of park.aliases) {
        if (alias.split(' ').length < 2 || !NUMBERING.test(alias.split(' ').pop() ?? '')) continue
        const i = words.indexOf(` ${alias} `)
        if (i < 0) continue
        const next = words.slice(i + alias.length + 2).split(' ')[0]
        if (next && NUMBERING.test(next)) continue
        return park
      }
    }
  }
  return undefined
}

/** 주소에 공단 낱말(KCN/CCN/khu công nghiệp…)과 함께 적힌 공단 이름 전체의 낱말 — 쉼표·괄호·지역 말에서 끊는다. 없으면 []. */
export function parkWordsOf(address: string): string[] {
  for (const part of String(address ?? '').split(/[,(;]|\s[-–]\s/)) {
    const m = ` ${foldText(part)} `.match(/ (?:kcn|ccn|khu cong nghiep|cum cong nghiep|khu cn|cum cn) (.+)$/)
    if (!m) continue
    const words = m[1]!.trim().split(' ').filter(Boolean)
    const stop = words.findIndex((w, i) => /^(?:tinh|tp|phuong|xa|huyen|quan|khu|mo|lo|so)$/.test(w) ||
      /^(?:thanh pho|thi xa|thi tran|bac ninh|bac giang|ha noi|hai duong|hung yen)$/.test(`${w} ${words[i + 1] ?? ''}`))
    const name = stop >= 0 ? words.slice(0, stop) : words
    if (name.length) return name
  }
  return []
}
