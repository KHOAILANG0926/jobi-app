// 공고 원문에서 회사(업체) 이름을 읽는 단 한 곳 — Lee 2026-11-07 "회사 이름 규정"(주소 addressReader·급여 salaryReader와 같은 방식).
// 수집기는 이 함수를 위치 확인 서버를 통해 쓴다(직접 읽지 않음). 잘못 읽은 공고는 companyReader.test.ts에 사례 추가 → 여기 고침.
// 찾는 순서: ① 이름표 줄 "Công ty: …" ② "CÔNG TY/CTY …"로 시작하는 줄 ③ 가게 낱말 바로 뒤 이름(같은 줄 안에서만)
//            ④ "tại + 이름"(Việc làm tại VINAMILK) ⑤ 제목 대시 뒤 ⑥ "… tuyển dụng" 앞(첫 줄들)
// 버림: 구인 글 낱말·숫자·금액·지역·나라·공단 낱말만으로 된 후보, 홍보 문장(!/? 끝), 60자 넘음.
// 못 찾으면 ''(→ 그 공고는 수집하지 않음, Lee 2026-11-07). 소개소(인력 회사)는 그 이름을 회사로 쓰고 agency=true
// (공고 '채용 형태' 칸 recruitment_type='agency' — 화면 "Qua công ty cung ứng". 소개소 판정: 이름 인력 낱말+다른 근무지, 또는 다른 회사를 위해 뽑는 문구,
//  또는 위치 확인 서버가 본 전화번호 기록(같은 번호가 다른 회사 이름으로 쓰임, locationPrecheck.agencyByPhone)).
import { fold } from './jobIdentity'
import { ADMINISTRATIVE_AREAS } from './administrativeArea'

// 구인 글에 늘 나오는 낱말(접은 글자). 이 낱말·숫자만으로 된 후보는 회사 이름이 아니다.
const JOB_WORDS = new Set((
  'tuyen dung gap can them lien tuc nhieu so luong vi tri nhan vien nv lao dong ldpt ld pho thong cong nhan viec lam thoi vu chinh thuc ' +
  'part time parttime partime pasttime fulltime full luong co ban thu nhap trieu tr k vnd d dong ngay thang tuan gio h ca dem sang chieu toi ' +
  'nam nu va hoac cho cua tai o tu den tren duoi voi la co khong ko kg nhan ca nguoi ban anh chi em ae moi cac ' +
  'nhe de don gian lam ngoi phong thuong on dinh lau dai hap dan tot cao hot nong gap thong bao co hoi nganh san xuat ' +
  'dao tao hoc vien hoc chua biet ung vien ung tuyen lien he zalo sdt dt bao an o ho tro phu cap thuong kinh nghiem yeu cau ' +
  'mien phi phi xe dua don ky tuc xa ktx tang ca giu khong nuoi tra tuan quan ly bo phan dong goi boc xep phu xe giao hang ban hang ' +
  'phuc vu tap vu bep ky thuat vien tho cty company truong pho dong doi team doi ngu kiem chung toi minh ho'
).split(/\s+/))
// 나라·공단 낱말(회사 이름이 아니라 소개 글에 붙는 말)
// 가게 종류 낱말만으로는 이름이 아니다("Shop", "Nhà hàng")
// 자기 가게를 부르는 말("nhà mình", "bên em")·'수요 있음' 문구는 이름이 아니다(#633 2026-11-10 dryrun)
const NOT_NAME_PHRASES = ['quan net', 'tiem net', 'nha minh', 'ben minh', 'ben em', 'ben toi', 'chung em', 'hien co nhu cau', 'nhu cau', 'gan tet', 'truoc tet', 'sau tet', 'cuoi nam', 'dau nam', 'khu vuc', 'bang tin', 'thuong hieu', 'he thong', 'cafe', 'ca phe', 'coffee', 'tra sua', 'quan an', 'cua hang', 'nha hang', 'thuong mai', 'dien may', 'sieu thi', 'trung tam', 'khach san', 'shop', 'quan', 'tiem', 'salon', 'hotel', 'xuong', 'spa', 'nha', 'han quoc', 'trung quoc', 'nhat ban', 'nhat', 'dai loan', 'viet nam', 'kcn', 'ccn', 'khu cong nghiep', 'cum cong nghiep', 'thanh pho', 'tp', 'tinh', 'quan', 'huyen', 'phuong', 'xa', 'thi xa', 'thi tran']
const REGION_PHRASES = [...new Set(ADMINISTRATIVE_AREAS.flatMap((a) => a.aliases))].sort((a, b) => b.length - a.length)

/** 회사 이름이 될 수 있는 낱말이 하나라도 남는가(구인 낱말·숫자·지역·나라·공단 낱말 제외). */
export function hasNameWord(candidate: string): boolean {
  let s = ` ${fold(candidate).replace(/[^a-z0-9]+/g, ' ')} `
  for (const p of [...NOT_NAME_PHRASES, ...REGION_PHRASES]) s = s.split(` ${p} `).join(' ')
  return s.split(/\s+/).some((w) => w && !JOB_WORDS.has(w) && !/\d/.test(w) && w.length > 1)
}

const MAX = 60
function clean(c: string): string {
  return c.replace(/\s{2,}/g, ' ').replace(/^[\s\-–•*:|]+|[\s\-–•*:|,.]+$/g, '').trim()
}
function ok(c: string): string {
  const v = clean(c)
  if (!v || v.length > MAX || /[!?]$/.test(v) || !hasNameWord(v) || /^(?:cong ty|cty)(?: (?:tnhh|cp|co phan))?$/.test(fold(v))) return '' // "Công ty"만은 이름이 아니다
  // "CÔNG TY MÌNH"(자기 회사를 부르는 말, #633): 성조 붙은 'mình'만 — 접기 전에 봐야 이름 "Công ty Minh Anh"를 살린다(Codex #663)
  if (/^(?:công ty|cty)\s+mình(?=\s|$)/iu.test(v)) return ''
  if (isPersonName(v)) return '' // 호칭 + 사람 이름은 담당자(2026-12-03)
  return v
}

// 항목 이름표 줄(근무 지역·위치·직무·지원 양식 "Gửi thông tin: Họ tên – SĐT – Cửa hàng làm việc" 등)의 값은 회사 이름 후보로 보지 않는다(#4878 "Khu vực làm việc: siêu thị / trung tâm thương mại …")
const LABEL_LINE = /^(?:khu vực(?: làm việc)?|cửa hàng làm việc|gửi thông tin|cú pháp|địa điểm(?: làm việc)?|địa chỉ|vị trí(?: tuyển dụng)?|công việc|mô tả|yêu cầu|quyền lợi|thời gian|liên hệ)(?:\s*\([^)]*\))?\s*[:：]/iu
const EMOJI = /[\u{1F000}-\u{1FAFF}☀-➿️‍]+/gu
export const KIND = '(?:cửa hàng|quán|nhà hàng|shop|siêu thị|spa|tiệm|salon|trung tâm|khách sạn|hotel|xưởng)'
/** 호칭 + 사람 이름("Chị Cindy", "Ms Hương")은 연락 담당자이지 회사 이름이 아니다(2026-12-03 Vieclam.net 회사 칸, 실행 47127143947).
 *  'anh'·'em'은 상호(예: "Anh Đức")와 겹쳐 넣지 않는다. 가게 종류 낱말이 붙으면("Cô Ba Bakery"처럼 가게 낱말·영문 상호) 사람 이름으로 보지 않는다. */
const PERSON = /^(?:chị|cô|chú|bà|ông|mr|mrs|ms|miss)\.?\s+\p{L}+(?:\s+\p{L}+){0,2}$/iu
export function isPersonName(candidate: string): boolean {
  const v = String(candidate ?? '').trim()
  return PERSON.test(v) && !new RegExp(KIND, 'iu').test(v) && !/\b(?:bakery|coffee|cafe|tea|food|store|mart)\b/i.test(v)
}
const AGENCY = /nhan luc|cung ung|tuyen dung ho|xuat khau lao dong|viec lam|manpower|\bhr\b|headhunt/
const WORKPLACE = /nha may|xuong|kcn|ccn|khu cong nghiep|cum cong nghiep|cong ty [a-z]/
// 다른 회사를 위해 뽑는 문구(Lee 2026-11-07 5번 A): 이름에 인력 낱말이 없어도 소개소로 본다.
const FOR_OTHER = /tuyen (?:\S+ ){0,4}cho (?:cong ty|cty|nha may|xuong|cac|nhieu)|cung (?:cap|ung) (?:lao dong|nhan luc|cong nhan)|(?:cac|nhieu) (?:cong ty|nha may) (?:trong|tai|o) (?:kcn|ccn|khu cong nghiep)/
const FEE = /phi tuyen|thu phi|dat coc|\bcoc\b|le phi|phi ho so|mat phi/
const NO_FEE = /khong (?:thu )?(?:mat )?phi|mien phi|khong (?:dat )?coc|0 ?d phi|free/

export interface CompanyRead { name: string; agency: boolean; fee: boolean }

/** 게시글 본문만: 수집기가 붙여 온 댓글(줄 "댓글"/"Bình luận"/"Comments" 아래)은 다른 사람 글이라 읽지 않는다(#560 2026-11-09 실측 3건). */
export function postBody(text: string): string {
  const lines = String(text ?? '').split('\n')
  const cut = lines.findIndex((l) => /^\s*(?:댓글|bình luận|comments?)\s*$/iu.test(l))
  return (cut >= 0 ? lines.slice(0, cut) : lines).join('\n')
}
// 가게 낱말 뒤가 이름이 아니라 위치 설명("quán cạnh ngã 6", "Hotel 06 Ngô Tất Tố")이면 버린다(#560).
// 위치 설명 = 위치 낱말 + 장소 낱말·번호("cạnh ngã 6", "gần chợ", "đối diện trường", "số 12"). 위치 낱말만으로는 버리지 않는다("Nhà hàng Bên Sông", "Snail" — Codex #616).
const NOT_NAME_START = /^(?:(?:cạnh|gần|đối diện|sát|ngay|bên|trước|sau|trong|ở|tại)\s+(?:ngã|cổng|chợ|trường|bệnh viện|siêu thị|ngõ|đường|phố|công viên|ủy ban|ubnd|kcn|ccn|cây xăng|bến|cầu|nhà|quán|tòa|khu|số|\d)|(?:số|sn)\s*\d)/iu
// 숫자로 시작하는 뒤말은 주소 근거가 있을 때만 주소로 본다("Hotel 06 Ngô Tất Tố, Võ Cường, Bắc Ninh"). "Nhà hàng 5 Sao, Bắc Ninh"은 상호(Codex #616).
const isAddressAfter = (rest: string) => /^\d/.test(rest) &&
  (/^\d+\p{L}?(?:[\/-]\d+)*\s+(?:đường|đ\.|phố|ngõ|ngách|hẻm|kiệt)(?=\s|$)/iu.test(rest) || (rest.match(/,/g) ?? []).length >= 2)

/** 원문(여러 줄)에서 회사 이름. 못 찾으면 name=''. */
export function readCompany(text: string): CompanyRead {
  const src = postBody(String(text ?? '').normalize('NFC'))
  const lines = src.split('\n').map((l) => clean(l.replace(EMOJI, ' '))).filter(Boolean)
  const pick = (): string => {
    // ⓪ 첫 줄이 이름만 있는 짧은 줄(#4982 "Bomunttl" — 다음 줄 "Nhà hàng nướng"): 구인 낱말·가게 종류뿐이 아니고 4낱말 이하.
    //    "상호 한 낱말 – 장소"(#633 "KHVATEC – DO NHA, QUẾ VÕ 1")면 대시 앞 한 낱말만 본다.
    //    대시 앞 낱말이 이름이 아니면("COFFEE - MỘC") 첫 줄 전체를 그대로 본다.
    const l0 = lines[0] ?? ''
    const dashed = l0.replace(/^(\p{L}[\p{L}\d&.]{2,30})\s+[–-]{1,2}\s+\S.*$/u, '$1')
    const first = [dashed, l0].find((c) => c && c.split(/\s+/).length <= 4 && ok(c))
    if (first && !/[:：!?]/.test(l0)) return ok(first)
    // ① 이름표 줄
    for (const l of lines) {
      const m = l.match(/^(?:tên )?(?:công ty|cty|đơn vị|nhà tuyển dụng|doanh nghiệp)\s*[:：]\s*(.+)$/iu)
      if (m && ok(m[1])) return ok(m[1])
    }
    // ② "CÔNG TY/CTY …"로 시작하는 줄(앞 8줄) — 뒤에 붙은 "– TUYỂN …"·"tuyển …"·주소는 뗀다
    for (const l of lines) {
      if (!/^(?:công ty|cty)\b/iu.test(l) || /^(?:công ty|cty)\s+(?:có|hỗ trợ|được|sẽ|luôn|cam kết)(?=\s|$)/iu.test(l)) continue
      // "CTY - FUSHAN THƯỞNG 14.000.000Đ", "CTY ChunQiu khu cn hoà phú": 상호 뒤 상여·급여·공단·장소 말은 뗀다(#560).
      const c = l.replace(/^((?:công ty|cty))\s*[-–:]\s*/iu, '$1 ')
        .replace(/\s*[-–|]?\s*(?:(?:đang|vẫn|liên tục|luôn|thường xuyên)\s+)*(?:cần tuyển|tuyển dụng|tuyển gấp|tuyển|tuyen)\b.*$/iu, '') // "Cty JMT QV2 vẫn liên tục tuyển …": 구인 앞 부사도 뗀다(#872 39건 Muaban)
        .replace(/\s*[-–]\s*(?:số|sn)?\s*\d.*$/iu, '')
        .replace(/\s+(?:thưởng|lương|thu nhập)\s*[:：]?\s*\d.*$/iu, '') // 금액이 바로 따라올 때만(“Công ty Lương thực …”은 이름, Codex #616)
        .replace(/\s+(?:khu cn|khu công nghiệp|cụm cn|cụm công nghiệp|kcn|ccn|tại|ở)(?=\s|$).*$/iu, '')
      if (ok(c)) return ok(c)
    }
    // ③ 가게 낱말 바로 뒤 이름(같은 줄 안)
    for (const l of lines) {
      // 이름표 줄은 건너뛰되 "Địa chỉ: Nhà hàng Seoseo Galbi"처럼 주소 이름표 값이 가게 이름이면 읽는다(#560).
      const value = l.match(/^(?:địa chỉ|địa điểm(?: làm việc)?)\s*[:：]\s*(.+)$/iu)?.[1]
      if (LABEL_LINE.test(l) && !value) continue
      // 주소 이름표 값은 가게 낱말로 시작할 때만(주소 속 "cạnh nhà hàng ABC" 같은 주변 업체는 아님, Codex #616)
      if (value !== undefined && !new RegExp(`^${KIND}\\s`, 'iu').test(value.trim())) continue
      const m = (value ?? l).match(new RegExp(`(${KIND})\\s+([^,.!?:\\n]{2,60})`, 'iu'))
      if (!m || NOT_NAME_START.test(m[2].trim()) || isAddressAfter((value ?? l).slice((m.index ?? 0) + m[1].length).trim())) continue
      // "tại các cửa hàng ăn nhanh tại Bắc Ninh": 여러 가게를 묶어 부르는 말 뒤는 이름이 아니라 업종 설명(#872 39건 Muaban)
      if (/(?:^|\s)(?:các|những|nhiều|chuỗi)\s*$/iu.test((value ?? l).slice(0, m.index ?? 0))) continue
      const c = m[2].replace(/\s*[-–]?\s*(?:đang\s+)?(?:cần tuyển|cần|tuyển dụng|tuyển|tìm|mới khai trương)(?=\s|[:：!–-]|$).*$/iu, '')
        .replace(/\s+khu vực(?=\s|$).*$/iu, '') // "cửa hàng WinMart+ khu vực Bắc Ninh": 뒤 지역 말은 이름이 아니다(②의 공단·장소 말 떼기와 같은 규칙, #633)
        .replace(/\s+\d{1,4}\p{L}?(?:\/\d+)*\s+\p{Lu}\p{Ll}*\s+\p{Lu}.*$/u, '') // "Jollibee 393 Trần Hưng Đạo": 상호 뒤 번지·거리는 주소(#633)
      if (ok(c) && ok(`${m[1]} ${c}`)) return ok(`${m[1]} ${c}`)
    }
    // ④ "tại + 이름"(Việc làm tại VINAMILK - BẮC NINH)
    for (const l of lines.slice(0, 3)) {
      const m = l.match(/(?:việc làm|làm việc|tuyển dụng|cơ hội)\s+tại\s+([^,.!?\n]{2,60})/iu)
      if (!m) continue
      const c = m[1].replace(new RegExp(`^${KIND}\\s*[:：]\\s*`, 'iu'), '').replace(/\s*[-–]\s*.*$/u, '')
      if (/^(?:các|những|nhiều|chuỗi)\s/iu.test(c)) continue // ③과 같은 규칙: 여러 가게를 묶어 부르는 말은 이름이 아니다
      if (ok(c)) return ok(c)
    }
    // ⑤ 제목 대시 뒤("TUYỂN NHÂN VIÊN PHỤC VỤ – TRUNG NGUYÊN LEGEND BẮC NINH", "BẢNG TIN TUYỂN DỤNG THÁNG 11 – HIGHLANDS COFFEE")
    for (const l of lines.slice(0, 2)) {
      const m = l.match(/^([^–-]{0,20}\s)?(?:tuyển|tuyen|tuyển dụng|tuyển gấp|cần tuyển)\b.*?\s[–-]\s+(.{3,80})$/iu)
      // 앞말이 이름이면("FUTURE GROUP TUYỂN DỤNG – CHUYÊN VIÊN…") 대시 뒤는 직무다 → ⑥에서 앞말을 읽는다. 앞말이 "BẢNG TIN"처럼 이름이 아닐 때만 대시 뒤.
      if (m && !(m[1] && ok(m[1])) && ok(m[2])) return ok(m[2])
    }
    // ⑥ "… TUYỂN DỤNG" 앞(첫 4줄)
    for (const l of lines.slice(0, 4)) {
      if (!/tuyển dụng|cần tuyển|tuyển\b|tìm đồng đội|tìm kiếm|bổ sung nhân sự/iu.test(l)) continue
      const c = l.replace(/\s*[-–]?\s*(?:đang\s+)?(?:mở\s+(?:đợt\s+)?)?(?:cần tuyển|tuyển dụng|tuyển gấp|tuyển|tìm đồng đội|tìm kiếm|bổ sung nhân sự)(?=\s|[:：!–-]|$).*$/iu, '').replace(/\s*thông báo\s*$/iu, '')
        .replace(/\s+(?:ở|tại)\s.*$/iu, '') // "CÔNG TY MÌNH Ở KHÚC XUYÊN CẦN TUYỂN": 뒤 장소 말은 이름이 아니다(②와 같은 규칙, #633)
      // "[Kinh Bắc - Bắc Ninh] Trang sức Huy Thanh"(#560): 대괄호는 장소 → 뒤가 이름. 뒤가 비면 대괄호 안이 이름("[ HAIDILAO VINCOM BẮC NINH ] TUYỂN DỤNG", #633)
      const bracket = c.match(/^\[([^\]]{0,40})\]\s*/u)
      if (bracket && ok(c.slice(bracket[0].length))) return ok(c.slice(bracket[0].length))
      if (bracket && !c.slice(bracket[0].length).trim() && ok(bracket[1])) return ok(bracket[1])
      if (!bracket && ok(c)) return ok(c)
    }
    return ''
  }
  const name = pick()
  const all = fold(src)
  const agency = !!name && ((AGENCY.test(fold(name)) && WORKPLACE.test(all.replace(fold(name), ' '))) || FOR_OTHER.test(all))
  const fee = FEE.test(all) && !NO_FEE.test(all)
  return { name, agency, fee }
}

// 소개소 공고의 실제 근무 공장·공단(Lee 2026-11-07 "3번가자"): 중복 판정에만 쓰는 비교 열쇠(접은 글자). 화면에는 쓰지 않는다.
// 순서: ① "làm (việc) tại / cho / tuyển … cho" + 공장·회사 낱말 + 이름 ② 공단 이름(KCN/CCN/Khu công nghiệp). 못 찾으면 ''(→ 중복 판정은 애매로).
const PLANT_WORD = '(?:nhà máy|công ty|cty|xưởng)'
const STOP = /\s+(?:tại|ở|o|thuộc|khu|kcn|ccn|với|lương|thu nhập|tuyển|cần|làm|ca|giờ|liên hệ)(?=\s|$).*$/iu
export function readWorkplace(text: string): string {
  const src = String(text ?? '').normalize('NFC').replace(EMOJI, ' ')
  const key = (s: string) => fold(s).replace(/[^a-z0-9]+/g, ' ').trim()
  const plant = src.match(new RegExp(`(?:làm việc|làm|đi làm|cho)\\s+(?:tại\\s+)?${PLANT_WORD}\\s+(?:tnhh\\s+|cp\\s+)?([^\\n,.;:!?()–-]{2,60})`, 'iu'))
  if (plant) {
    const name = plant[1].replace(STOP, '').trim()
    if (name && hasNameWord(name)) return key(name)
  }
  const park = src.match(/(?:kcn|ccn|khu công nghiệp|cụm công nghiệp)\s+([^\n,.;:!?()–-]{2,40})/iu)
  if (park) {
    const name = park[1].replace(/\s+(?:mở rộng|bắc ninh|bac ninh|tỉnh|thành phố|tp)(?=\s|$).*$/iu, (m) => (/mở rộng/i.test(m) ? ' mo rong' : '')).trim()
    if (name) return 'kcn ' + key(name)
  }
  return ''
}

// ── 회사 이름 동의 확정(Lee 2026-11-17 #872 R 트랙, #887 평가 결과) ──────────────────────────────
// #887 3차 평가: AI 혼자는 쓸 수 없다(공단 이름 오인식 "Công ty KCN ĐÌNH TRÁM" 3/3, 같은 글에 답이 매번 다름).
// 그래서 AI는 이름을 '정하지' 않고 규칙(readCompany) 결과를 '확인'만 한다. 원문에서 회사 이름을 읽는 곳은 여전히 이 파일 한 곳.
// 확정 = 규칙 이름과 AI 3회 답(모두 오류 없이 같은 답)이 ① 정확히 같거나 ② 한쪽이 다른 쪽을 품고, 짧은 이름이 원문에서 따로 쓰였고
//        규칙의 이름 조건(ok)을 통과할 때(그때는 짧은 이름으로 확정). 그 밖은 확정하지 않는다 → 수집기는 기존 보류·재시도 경로로.
// 낱말 목록·사례별 예외는 두지 않는다(이름 조건은 기존 ok 그대로).
export type CompanyAgreeReason = 'exact' | 'contained' | 'ai_incomplete' | 'ai_split' | 'no_rule' | 'ai_none' | 'ai_not_in_source' | 'short_not_standalone' | 'disagree'
export interface CompanyAgreement { name: string; agreed: boolean; reason: CompanyAgreeReason }

// 비교는 대소문자·공백·구분 기호(- – — : | • *)만 무시한다("CTY - FUSHAN" = "CTY FUSHAN": 규칙의 ② 단계가 지우는 그 기호). 글자는 그대로.
const SEP = /[\s\-–—:|•*]+/g
const flat = (s: string) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim()
const key = (s: string) => flat(s).toLowerCase().replace(SEP, ' ').trim()
const same = (a: string, b: string) => key(a) === key(b)
const escapeRx = (s: string) => key(s).split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s\\-–—:|•*]+')
// 낱말 경계: 앞뒤가 글자·숫자가 아니어야 한다("AN" ⊂ "BAN" 같은 낱말 속 일치는 이름이 아님).
const wordRx = (s: string) => new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${escapeRx(s)}(?![\\p{L}\\p{N}\\p{M}])`, 'giu')

/** 원문에서 이름이 쓰인 자리(시작, 끝) 목록. 대소문자·공백·구분 기호만 무시, 글자는 그대로. */
function spans(text: string, name: string): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (const m of text.matchAll(wordRx(name))) out.push([m.index ?? 0, (m.index ?? 0) + m[0].length])
  return out
}

/** 규칙 이름(rule)과 AI 3회 답(answers: 이름 또는 null — 오류 난 실행은 넣지 말고 호출하지 않는다)으로 회사 이름을 확정한다. */
export function agreeCompany(rule: string, answers: Array<string | null>, text: string): CompanyAgreement {
  const hold = (reason: CompanyAgreeReason): CompanyAgreement => ({ name: '', agreed: false, reason })
  if (!Array.isArray(answers) || answers.length !== 3) return hold('ai_incomplete')
  const ai = answers.map((a) => (typeof a === 'string' && key(a) && key(a) !== 'null' ? flat(a) : ''))
  if (!ai.every((a) => same(a, ai[0]))) return hold('ai_split') // 3번 답이 하나라도 다르면 근거 부족
  const ruleName = ok(rule)
  if (!ruleName) return hold('no_rule')
  if (!ai[0]) return hold('ai_none')
  const src = flat(postBody(String(text ?? '').normalize('NFC')))
  const aiSpans = spans(src, ai[0])
  if (!aiSpans.length) return hold('ai_not_in_source') // 원문에 글자 그대로 없는 답(지어낸 이름)은 쓰지 않는다
  if (same(ruleName, ai[0])) return { name: ruleName, agreed: true, reason: 'exact' }
  const [short, long] = key(ruleName).length <= key(ai[0]).length ? [flat(ruleName), ai[0]] : [ai[0], flat(ruleName)]
  if (!wordRx(short).test(key(long))) return hold('disagree')
  // 짧은 이름이 긴 이름 안에서만 나오면(예: 'EAGLEON'은 'Công ty EAGLEON' 안에만) 따로 쓰인 회사 이름으로 확인되지 않는다.
  const longSpans = spans(src, long)
  const standalone = spans(src, short).find(([s, e]) => !longSpans.some(([ls, le]) => ls <= s && e <= le))
  if (!standalone) return hold('short_not_standalone')
  const name = ok(src.slice(standalone[0], standalone[1]))
  return name ? { name, agreed: true, reason: 'contained' } : hold('short_not_standalone')
}
