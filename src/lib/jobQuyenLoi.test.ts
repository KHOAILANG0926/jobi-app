import { quyenLoiKeyOf, albamonConditionLines, albamonCompose, needsBonusRole, roleBonusCell, shortAllowanceLine, usesAlbamonLayout, BASELINE_FRAME_JOB_IDS } from './jobQuyenLoi.ts'
import { detailSections } from './jobDetailSections.ts'
function assert(v: unknown, m: string) { if (!v) throw new Error(m) }
// ADTEK(2026-10-29) 원문 줄 모양 그대로 — 4칸 틀: 급여 아래·복리후생에 복사, 상세요강 원문은 그대로
const sections = [
  { key: '01' as const, label: 'Nội dung công việc', lines: ['Ngành nghề: Công nhân'] },
  { key: '02' as const, label: 'Yêu cầu ứng viên', lines: ['Nam/nữ, tuổi từ 18 đến 45', 'Sức khỏe tốt, chịu được ca và tăng ca'] },
  { key: '03' as const, label: 'Thời gian', lines: ['Tăng ca thường xuyên, làm thêm cả Chủ nhật'] },
  { key: '04' as const, label: 'Thu nhập', lines: ['Hình thức trả lương: Theo tháng'] },
  { key: '05' as const, label: 'Phúc lợi', lines: ['Có ký túc xá cho công nhân', 'Chế độ bữa ca: 2 bữa/ca', 'Khích lệ: 6.000.000 VNĐ/6 tháng', 'Đóng BHXH đầy đủ'] },
]
const a = albamonConditionLines(sections)
assert(a.salary.includes('Hình thức trả lương: Theo tháng') && a.salary.includes('Khích lệ: 6.000.000 VNĐ/6 tháng'), 'pay and incentive under salary, verbatim')
assert(a.insurance[0] === 'Đóng BHXH đầy đủ', 'insurance only when source names it')
assert(!a.salary.includes('Tăng ca thường xuyên, làm thêm cả Chủ nhật'), 'overtime without money is a working condition, not a benefit')
assert(quyenLoiKeyOf('Tăng ca 45k/1h') === 'overtime', 'overtime with pay amount is a benefit')
assert(!a.salary.includes('Ngành nghề: Công nhân'), 'job content (01) never copied')
assert(BASELINE_FRAME_JOB_IDS.has('sb-4824') && !usesAlbamonLayout('sb-4824'), 'KDA baseline keeps the approved frame')
assert(usesAlbamonLayout('sb-4879'), 'former Quyền lợi job (ADTEK) uses 4-section frame')
// #5876 ZHAN AN(Lee 2026-11-10 "Mức lương 왜케 지저분해", 글 모형 #647): 급여 칸은 위 금액 반복·제목 줄·대문자 홍보 줄을 빼고 3줄까지
{
  const zhan = detailSections(['Thu nhập', 'LƯƠNG & PHỤ CẤP 7.300.000Đ/THÁNG – CHƯA TÍNH TĂNG CA!', 'THƯỞNG GẮN BÓ ĐẾN 1.000.000Đ', '1. CHẾ ĐỘ LƯƠNG & THƯỞNG',
    'Lương và phụ cấp khi làm đủ công chuẩn: 7.300.000đ/tháng.', 'Tiền tăng ca được tính riêng theo quy định.', 'Thưởng gắn bó dành cho nhân viên mới:',
    'Làm đủ 30 ngày: Thưởng 500.000đ.', 'Làm đủ 90 ngày: Thưởng thêm 1.000.000đ.', 'Tổng thưởng gắn bó: 1.500.000đ (thưởng một lần theo từng mốc).'].join('\n'))
  const c = albamonConditionLines(zhan.sections, '7.300.000Đ/THÁNG')
  assert(JSON.stringify(c.salary) === JSON.stringify(['Làm đủ 30 ngày: Thưởng 500.000đ.', 'Làm đủ 90 ngày: Thưởng thêm 1.000.000đ.', 'Tổng thưởng gắn bó: 1.500.000đ (thưởng một lần theo từng mốc).']), 'salary cell: ' + JSON.stringify(c.salary))
  assert(c.overtimeNote === 'chưa tính tăng ca', 'overtime note from the repeated amount line')
  assert(!zhan.sections.flatMap((x) => x.lines).includes('1. CHẾ ĐỘ LƯƠNG & THƯỞNG'), 'numbered source heading dropped from ④')
  assert(zhan.sections.flatMap((x) => x.lines).includes('THƯỞNG GẮN BÓ ĐẾN 1.000.000Đ'), '④ keeps the source lines')
}
// Codex #653: "không bao gồm tăng ca"(제외)를 "đã gồm tăng ca"로 읽지 않는다
{
  const neg = albamonConditionLines(detailSections('Thu nhập\nLương 7 triệu, không bao gồm tăng ca').sections, '7 triệu')
  assert(neg.overtimeNote === 'chưa tính tăng ca', 'negated overtime: ' + neg.overtimeNote)
  const pos = albamonConditionLines(detailSections('Thu nhập\nLương 7 triệu, đã bao gồm tăng ca').sections, '7 triệu')
  assert(pos.overtimeNote === 'đã gồm tăng ca', 'positive overtime: ' + pos.overtimeNote)
}
// 10-30 확정 구성(Lee 2026-11-10 "세부구성"): 원문 줄을 ①② 확정 자리에 보여 주고, ④에는 위쪽과 겹쳐도 원문 전부(Lee 2026-11-22 "상단내용 포함")
{
  const desc = ['Công việc', '2. CÔNG VIỆC', 'Vận hành, hỗ trợ sản xuất tại bộ phận ép nhựa.', 'Yêu cầu', '3. YÊU CẦU', 'Không yêu cầu kinh nghiệm, được hướng dẫn công việc.', 'Chăm chỉ, có trách nhiệm, nghiêm túc trong công việc.',
    'Thu nhập', 'LƯƠNG & PHỤ CẤP 7.300.000Đ/THÁNG – CHƯA TÍNH TĂNG CA!', 'Tiền tăng ca được tính riêng theo quy định.', 'Làm đủ 30 ngày: Thưởng 500.000đ.',
    'Quyền lợi', 'Tham gia BHXH, BHYT, BHTN theo quy định.', 'Quy trình tuyển dụng', '5. LIÊN HỆ ỨNG TUYỂN', 'Điện thoại: 0969 661 314', 'Email: zhanan@zhan-an.com', 'Các bạn có nhu cầu tìm việc vui lòng liên hệ trực tiếp.',
    'Thông tin khác', 'CÔNG TY TNHH ZHAN AN – TUYỂN DỤNG CÔNG NHÂN SẢN XUẤT', 'Công ty TNHH ZHAN AN cần tuyển công nhân sản xuất làm việc tại khu vực Khắc Niệm.', '4. ĐỊA ĐIỂM LÀM VIỆC', 'CÔNG TY TNHH ZHAN AN', 'Khu vực Khắc Niệm, phường Hạp Lĩnh, Bắc Ninh.'].join('\n')
  const c = albamonCompose(detailSections(desc).sections, { title: 'CÔNG TY TNHH ZHAN AN – TUYỂN DỤNG CÔNG NHÂN SẢN XUẤT', company: 'CÔNG TY TNHH ZHAN AN',
    addresses: ['Khu vực Khắc Niệm, phường Hạp Lĩnh, Bắc Ninh, Bắc Ninh'], salary: '7.300.000Đ/THÁNG', hasHours: false, preference: 'Không yêu cầu kinh nghiệm, được hướng dẫn công việc.' })
  const by = (l: string) => c.detail.find((x) => x.label === l)?.lines ?? []
  assert(JSON.stringify(c.detail.map((x) => x.label)) === JSON.stringify(['Nội dung công việc', 'Yêu cầu ứng viên', 'Tăng ca', 'Thu nhập và phụ cấp', 'Môi trường làm việc', 'Quy trình tuyển dụng', 'Liên hệ']), 'labels ' + JSON.stringify(c.detail.map((x) => x.label)))
  assert(by('Nội dung công việc')[0].startsWith('CÔNG TY TNHH ZHAN AN –') && by('Nội dung công việc').some((l) => l.startsWith('Vận hành')), 'intro then duties')
  assert(by('Tăng ca')[0] === 'Tiền tăng ca được tính riêng theo quy định.', 'overtime line')
  // 대표 2026-12-08: 화면에 전화번호 글자를 두지 않음 — 이름표+번호뿐인 줄은 빠지고 이메일 줄만 남음
  assert(JSON.stringify(by('Liên hệ')) === JSON.stringify(['Email: zhanan@zhan-an.com']), 'contact ' + JSON.stringify(by('Liên hệ')))
  assert(JSON.stringify(c.otherRequirements) === JSON.stringify(['Chăm chỉ, có trách nhiệm, nghiêm túc trong công việc.']), 'other requirements without the preference repeat')
  assert(c.allowance[0] === 'Làm đủ 30 ngày: Thưởng 500.000đ.' && c.overtimeNote === 'chưa tính tăng ca', 'allowance + note')
  assert(by('Môi trường làm việc').includes('Tham gia BHXH, BHYT, BHTN theo quy định.'), 'Codex #653: insurance sentence kept for mobile')
  // Lee 2026-11-22: 위쪽에 나온 줄(회사 이름·주소·급여·자격)도 ④에 원문 그대로 — 원문 줄(소제목 제외)이 ④에 하나도 빠지지 않는다
  const shown = c.detail.flatMap((x) => x.lines)
  for (const l of detailSections(desc).sections.flatMap((x) => x.lines)) assert(shown.includes(l.trim()), '④ keeps source line: ' + l)
}
// 대표 2026-12-28 "짧게 바꾸기": 근무조건 수당·상여 칸은 총액만 짧게, 나눠 주는 내역은 ④에 원문 그대로
{
  const long = ['Thưởng đủ 3 tháng: 6.000.000đ/CNV mới (Tháng 1: 1.000.000đ, Tháng 2: 2.000.000đ, Tháng 3: 3.000.000đ)', 'Thưởng đủ 3 tháng: 9.000.000đ/CNV mới (Tháng 1: 2.000.000đ, Tháng 2: 3.000.000đ, Tháng 3: 4.000.000đ)']
  const c = albamonCompose(detailSections(['Thu nhập', ...long].join('\n')).sections, {})
  assert(JSON.stringify(c.allowance) === JSON.stringify(['Thưởng đủ 3 tháng: 6 triệu/CNV mới', 'Thưởng đủ 3 tháng: 9 triệu/CNV mới']), 'short allowance: ' + JSON.stringify(c.allowance))
  assert(long.every((l) => c.detail.flatMap((x) => x.lines).includes(l)), '④ keeps the full bonus lines')
  for (const [from, to] of [
    ['Tổng thưởng: 1.500.000đ (thưởng một lần theo từng mốc).', 'Tổng thưởng: 1,5 triệu (thưởng một lần theo từng mốc).'],
    ['Phụ cấp (ăn 30.000đ, xăng 200.000đ)', 'Phụ cấp (ăn 30.000đ, xăng 200.000đ)'], // 총액이 괄호 밖에 없으면 그대로
    ['Thưởng 1.000.000 - 2.000.000đ', 'Thưởng 1.000.000 - 2.000.000đ'], // 두 표기를 섞지 않는다
    ['Thưởng 1.234.567đ', 'Thưởng 1.234.567đ'], ['Chuyên cần 300.000đ/tháng', 'Chuyên cần 300.000đ/tháng'],
  ]) assert(shortAllowanceLine(from) === to, from + ' → ' + shortAllowanceLine(from))
}
// 같은 상여가 직무마다 다르면 상여 이름 한 줄 + '직무: 총액'(짝은 role-pay.mjs가 원문에서 찾아 급여 메모 칸에 둔 것만)
{
  const allowance = ['Thưởng đủ 3 tháng: 6 triệu/CNV mới', 'Thưởng đủ 3 tháng: 9 triệu/CNV mới']
  assert(needsBonusRole('Thu nhập\nThưởng đủ 3 tháng: 6.000.000đ/CNV mới\nThưởng đủ 3 tháng: 9.000.000đ/CNV mới'), 'same bonus, two amounts')
  assert(!needsBonusRole('Thưởng đủ 3 tháng: 6.000.000đ\nThưởng đủ 3 tháng: 6.000.000đ\nPhụ cấp: 500.000đ'), 'one amount per bonus')
  const note = 'CÔNG NHÂN SẢN XUẤT: Thưởng đủ 3 tháng: 6.000.000đ/CNV mới\nCÔNG NHÂN KIỂM TRA: Thưởng đủ 3 tháng: 9.000.000đ/CNV mới'
  assert(JSON.stringify(roleBonusCell(allowance, note)) === JSON.stringify(['Thưởng đủ 3 tháng', 'Công nhân sản xuất: 6 triệu/CNV mới', 'Công nhân kiểm tra: 9 triệu/CNV mới']), JSON.stringify(roleBonusCell(allowance, note)))
  assert(roleBonusCell([...allowance, 'Phụ cấp xăng: 500.000đ'], note)[2] === 'Công nhân kiểm tra: 9 triệu/CNV mới +1', '3줄까지, 나머지는 수만')
  for (const other of [undefined, '', 'Phụ cấp·Thưởng: 500k', 'Phục Vụ: 35k/h\nPhụ Bếp: 8.000.000đ']) assert(!roleBonusCell(allowance, other).length, 'not a role bonus note: ' + other)
}
// Codex #653: 위 금액과 같은 금액이 하나 들어 있어도 다른 금액(내역)이 있으면 지우지 않는다
{
  const c = albamonCompose(detailSections('Thu nhập\nLương cơ bản 7 triệu + phụ cấp 1 triệu').sections, { salary: '7 triệu' })
  const all = [...c.allowance, ...c.detail.flatMap((x) => x.lines)].join('|')
  assert(all.includes('phụ cấp 1 triệu'), 'breakdown with extra amount kept: ' + all)
}
// Lee 2026-11-22 "상단내용 포함"(#653 '주소 줄은 ④에서 뺌'을 대체): 위쪽 주소와 같은 줄도 ④에 그대로 둔다.
{
  const desc = ['Thông tin khác', 'HIGHLANDS COFFEE TÌM ĐỒNG ĐỘI', 'Địa điểm:  Số 395 Ngô Gia Tự, Phường Kinh Bắc, Tỉnh Bắc Ninh', 'Địa điểm: Nhà xưởng số 3'].join('\n')
  const c = albamonCompose(detailSections(desc).sections, { title: 'Highlands Coffee tuyển nhân viên', company: 'Highlands Coffee', addresses: ['Số 395 Ngô Gia Tự, Phường Kinh Bắc, Tỉnh Bắc Ninh'] })
  const all = c.detail.flatMap((x) => x.lines)
  assert(all.some((l) => l.includes('Số 395')), 'address line shown above stays in ④: ' + JSON.stringify(all))
  assert(all.includes('Địa điểm: Nhà xưởng số 3'), 'other label line stays')
}
// 대표 2026-12-23(#8235): 근무시간 칸으로 분류된 연차 줄은 ① 근무시간에 넣지 않고 ④ 05에 원문 그대로. 시각·요일이 같이 있는 줄은 근무시간 그대로
{
  const at03 = (...lines: string[]) => albamonCompose([{ key: '03', label: 'Thời gian làm việc', lines }], {})
  for (const l of ['14–16 ngày phép năm', '- 12 ngày phép/năm', 'Nghỉ phép năm 12 ngày']) {
    const c = at03(l)
    assert(c.hours.length === 0 && c.detail.length === 1 && c.detail[0].key === '05' && c.detail[0].lines[0] === l, 'leave is not hours: ' + JSON.stringify(c))
  }
  for (const l of ['8h - 17h, 12 ngày phép năm', 'Nghỉ Chủ nhật, 12 ngày phép năm', 'Tháng nghỉ 4 ngày', 'Ca ngày / Ca đêm'])
    assert(JSON.stringify(at03(l).hours) === JSON.stringify([l]), 'hours line kept: ' + l)
  assert(JSON.stringify(at03('14–16 ngày phép năm', 'Ca ngày 8 tiếng').hours) === JSON.stringify(['Ca ngày 8 tiếng']), 'only the leave line moves')
}
console.log('jobQuyenLoi: verbatim copies, baseline exempt, two frames only')
