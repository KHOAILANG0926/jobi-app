// 공고 내용 번역 2단계(대표 2026-12-15) 시험 — 번역기와 화면이 같은 열쇠를 쓰는지, 번호·숫자가 바뀐 번역을 버리는지.
import { translatableTexts, translationLookup, acceptTranslation, trKey, withoutPhones } from './jobTranslation.ts'
function assert(ok: boolean, name: string) { if (!ok) throw new Error(name) }

const job = {
  title: 'CTY KDA tuyển nam, nữ làm linh kiện tai nghe tại KCN Yên Phong', company: 'KDA',
  description: '- Lương: 8.000.000 - 10.000.000đ/tháng\nLiên hệ: 0912 345 678 (chị Mai)\n\n- Làm 6 ngày/tuần\n2024',
  hours: '7h30 - 17h00', work_days: null,
}
const texts = translatableTexts(job)
// 1) 열쇠: 글머리 기호·빈 줄 없음, 숫자뿐인 줄 없음, 전화번호는 지운 글자
assert(texts.includes('Lương: 8.000.000 - 10.000.000đ/tháng'), '1a 글머리 뗀 열쇠')
assert(!texts.some((t) => /0912/.test(t)), '1b 번호를 번역에 보내지 않음')
assert(texts.includes('Liên hệ: (chị Mai)') || texts.some((t) => t.startsWith('Liên hệ')), '1c 번호 지운 줄은 남김')
assert(!texts.includes('2024'), '1d 숫자뿐인 줄 뺌')
assert(new Set(texts).size === texts.length, '1f 중복 없음')
// 2) 화면 찾기: 글머리·공백이 달라도, 번호가 남아 있어도 같은 번역
const pairs: Record<string, string> = { 'Lương: 8.000.000 - 10.000.000đ/tháng': '급여: 8.000.000 - 10.000.000동/월' }
const look = translationLookup(pairs)
assert(look('•  Lương: 8.000.000 - 10.000.000đ/tháng ') === '급여: 8.000.000 - 10.000.000동/월', '2a 글머리·공백')
assert(look('Không có') === null && translationLookup(null)('x') === null, '2b 없으면 null')
const phoneKey = trKey(withoutPhones('Liên hệ: 0912 345 678 (chị Mai)'))
assert(translationLookup({ [phoneKey]: '연락: (Mai 씨)' })('Liên hệ: 0912 345 678 (chị Mai)') === '연락: (Mai 씨)', '2c 번호가 남은 화면 줄도 번호 없는 번역')
// 3) 받을 번역: 숫자 묶음이 같아야 함, 전화번호 모양 금지, 빈 답·문자 아님 금지
assert(acceptTranslation('Lương 8.000.000đ', '급여 8.000.000동'), '3a 같은 숫자')
assert(!acceptTranslation('Lương 8.000.000đ', '급여 800만 동'), '3b 숫자 바뀜 거부')
assert(!acceptTranslation('Liên hệ chị Mai', '연락 0912345678'), '3c 번호 추가 거부')
assert(!acceptTranslation('Làm ca đêm', '') && !acceptTranslation('Làm ca đêm', null), '3d 빈 답 거부')
assert(acceptTranslation('Làm ca đêm', '야간 근무'), '3e 숫자 없는 줄')
assert(!acceptTranslation('Ca đêm', 'x'.repeat(200)), '3f 지나치게 긴 답 거부')
// 4) 제목: 카드 제목·상세 제목·원래 제목이 모두 열쇠에 있음
assert(texts.includes(trKey(job.title)), '4a 원래 제목')
// 5) 여러 직무 줄: 화면이 나눠 보여 주는 직무 제목·내용도 열쇠(실제 공고 #4982 모양)
const multi = translatableTexts({ title: 'Tuyển', company: 'X', description: 'NHÂN VIÊN NAM/NỮ CHẠY BÀN PART TIME — Yêu cầu: nhanh nhẹn, dễ hòa nhập' })
assert(multi.includes('NHÂN VIÊN NAM/NỮ CHẠY BÀN PART TIME') && multi.includes('Yêu cầu: nhanh nhẹn, dễ hòa nhập'), '5 직무 줄 나눔')
console.log('jobTranslation: 시험 통과')
