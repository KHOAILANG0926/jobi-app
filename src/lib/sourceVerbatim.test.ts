// 원문 대조 기준 시험 — 합친 뒤에도 기준이 넓어지지 않았는지(대소문자·공백만 무시).
import { foldSource, inSource } from './sourceVerbatim.ts'
const ok = (c: boolean, name: string) => { if (!c) throw new Error(name) }
const src = 'Địa điểm: Số 5 đường Ngô Gia Tự,\nPhường Kinh Bắc\nLương: 8 - 12 triệu'
ok(inSource('ngô  gia tự', src), '대소문자·공백 무시')
ok(inSource('Ngô Gia Tự, Phường Kinh Bắc', src), '줄바꿈은 공백')
ok(!inSource('Ngo Gia Tu', src), '성조가 다르면 다른 글자')
ok(!inSource('Gia Tự Ngô', src), '낱말 순서가 다르면 다른 글자')
ok(!inSource('8-12 triệu', src), '기호·띄어쓰기 유무는 무시하지 않음')
ok(!inSource('', src) && !inSource('   ', src) && !inSource(null, src), '빈 답은 없음')
ok(foldSource(' Ã \n b ') === foldSource('Ã B'), 'NFC 정규화(같은 글자의 다른 표기)')
console.log('sourceVerbatim: 원문 대조 기준 시험 통과')
