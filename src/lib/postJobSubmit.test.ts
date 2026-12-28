import { addDays, buildJobFields, emptyPostForm, occupationNotice, preferenceText, processText, reviewWebPost, salaryNoteText, validatePostForm, type PostForm, type WebPostState } from './postJobSubmit.ts'
import type { JobConditions } from './jobConditions.ts'
import { assertJobPublishable } from './jobPostingPolicy.mjs'

// jobConditions.ts는 node 시험에서 못 불러오는 import가 있어 필요한 칸(workSchedule)만 가진 값으로 대신한다.
const NO_CONDITIONS = { workSchedule: null } as unknown as JobConditions

function assert(c: unknown, m: string): asserts c { if (!c) throw new Error('FAIL: ' + m) }
const valid = (over: Partial<PostForm> = {}): PostForm => ({
  ...emptyPostForm, title: 'Tuyển công nhân', company: 'Cty A', salaryAmount: '8.000.000', hoursNegotiable: false, timeStart: '08:00', timeEnd: '17:00',
  employmentType: 'full_time', ongoing: true, hires: '5', street: '12 Nguyễn Trãi', ward: 'Phường 1', province: 'Bắc Ninh', work: 'Lắp ráp', employerPhone: '0912 345 678', ...over,
})

// 필수 검사: 순서와 문구는 웹 PostJob과 같다 — 가장 앞에서 걸린 칸 하나만 알려 준다.
const empty = validatePostForm(emptyPostForm, false)
assert(!empty.ok && empty.field === 'title' && empty.message === 'Vui lòng nhập tiêu đề công việc.', '빈 폼은 제목부터')
assert(validatePostForm(valid({ company: '' }), false).ok === false, '회사 필수')
const noSalary = validatePostForm(valid({ salaryAmount: '' }), false)
assert(!noSalary.ok && noSalary.field === 'salary', '급여 필수')
assert(validatePostForm(valid({ salaryAmount: '', salaryNegotiable: true }), false).ok, '급여 Thỏa thuận 허용')
const noTime = validatePostForm(valid({ timeEnd: '' }), false)
assert(!noTime.ok && noTime.field === 'time', '근무시간 필수')
assert(validatePostForm(valid({ timeEnd: '', hoursNegotiable: true }), false).ok, '근무시간 협의 허용')
const noDeadline = validatePostForm(valid({ ongoing: false, applicationDeadline: '' }), false)
assert(!noDeadline.ok && noDeadline.field === 'deadline', '마감일 또는 상시')
assert(validatePostForm(valid({ ongoing: false, applicationDeadline: '' }), true).ok, '빠른 등록(로그인 없음)은 마감일 없이 통과')
const badAge = validatePostForm(valid({ ageMin: '40', ageMax: '20' }), false)
assert(!badAge.ok && badAge.field === 'age', '나이 범위 오류')
const noAddr = validatePostForm(valid({ ward: '' }), false)
assert(!noAddr.ok && noAddr.field === 'street', '주소는 번지·동·성 모두')
const badPhone = validatePostForm(valid({ employerPhone: '123' }), false)
assert(!badPhone.ok && badPhone.field === 'phone', '전화 형식')
const badZalo = validatePostForm(valid({ zaloSameAsPhone: false, zalo: 'abc' }), false)
assert(!badZalo.ok && badZalo.field === 'zalo', 'Zalo 형식')
const hires = validatePostForm(valid({ hires: '' }), false)
assert(!hires.ok && hires.field === 'hires', '인원 필수')
assert(validatePostForm(valid({ hires: '', hiresUndecided: true }), false).ok, '인원 미정 허용')

// 저장 칸: 급여 단위·근무일수→workSchedule·전화 정규화
const ok = validatePostForm(valid({ workDays: ['T2', 'T3', 'T4', 'T5', 'T6'] }), false)
assert(ok.ok, '정상 폼')
if (ok.ok) {
  const f = buildJobFields(valid({ workDays: ['T2', 'T3', 'T4', 'T5', 'T6'] }), NO_CONDITIONS, ok.composed, { imagePaths: [] })
  assert(f.salary === '8.000.000/tháng' && f.salaryPeriod === 'month', '급여 대표 1개+단위')
  assert(f.workSchedule === '5_days', '5일 근무')
  assert(f.employerPhone === '0912345678' && f.zalo === '0912345678', '전화 정규화·Zalo 같음')
  assert(f.location === '12 Nguyễn Trãi, Phường 1, Bắc Ninh' && f.images === undefined && f.imageUrl === undefined, '주소·사진 없음')
  assert(f.hours === '08:00 - 17:00' && f.numHires === '5 người', '근무시간·인원')
}

// 직업분류(Lee 2026-12-09): 입력 중 안내(occupationNotice)는 표시용이고, 저장 칸에는 키워드 결과를 보내지 않는다 — 최종 판정은 저장 뒤 AI 한 곳(occupation-fill).
{
  const form = valid({ category: 'am_thuc_do_uong', subcategory: 'phuc_vu_ban', title: 'Tuyển nhân viên phục vụ', work: 'Phục vụ khách tại quán' })
  const v = validatePostForm(form, false)
  assert(v.ok, '정상 폼(업직종 선택)')
  if (v.ok) {
    const f = buildJobFields(form, NO_CONDITIONS, v.composed, { imagePaths: [] })
    assert(!('occupationCode' in f) && !('occupationEvidence' in f), '저장 칸에 직업코드·근거를 보내지 않는다(AI가 채움): ' + Object.keys(f).filter((k) => /occupation/i.test(k)).join())
  }
  assert(occupationNotice(form) === 'Nghề phù hợp: Bồi bàn (5131) · xác nhận theo nội dung công việc', '안내 줄(근거 있음): ' + occupationNotice(form))
  assert(occupationNotice(valid({ category: 'am_thuc_do_uong', subcategory: 'nha_hang', title: 'Tuyển gấp' })) === 'Sẽ được kiểm tra sau khi đăng', '안내 줄(못 정함)')
  assert(occupationNotice(emptyPostForm) === null, '업직종 고르기 전엔 줄 없음')
}

// 목록에 없는 업종·동을 직접 쓴 글(대표 2026-12-26): 업종은 업무 내용 첫 줄, 동은 주소에 그대로
{
  const v = validatePostForm(valid({ customJob: 'Thợ sửa khóa', ward: 'Phường Võ Cường' }), false)
  assert(v.ok && v.composed.description.startsWith('Nội dung công việc\nNgành nghề: Thợ sửa khóa\n'), '직접 쓴 업종은 업무 내용 첫 줄')
  assert(v.ok && v.composed.location.includes('Phường Võ Cường'), '직접 쓴 동은 주소에')
  const empty = validatePostForm(valid({ customJob: 'Thợ sửa khóa', work: '' }), false)
  assert(!empty.ok && empty.field === 'description', '업종만 쓰고 업무 내용이 비면 그대로 막는다')
}

// 웹 등록 판정 한 곳(대표 2026-12-28 "초록색 표시가 뜨면 안되지. 다뜨고 나서 문제라고 하면 어떻게"): 모두 ✓이면 등록 버튼도, 저장 직전 정책 검사(assertJobPublishable)도 거절하지 않는다.
{
  const base: WebPostState = { quickGuestMode: false, email: null, pin: { lat: 21.18, lng: 106.07 }, mapDown: false }
  const look = (over: Partial<PostForm>, state: Partial<WebPostState> = {}) => {
    const form = valid({ category: 'am_thuc_do_uong', ...over })
    const r = reviewWebPost(form, { ...base, ...state })
    const undone = Object.entries(r.rows).filter(([, x]) => !x.done).map(([k]) => k).join()
    // 원칙 대조: 막는 이유가 없을 때만 값이 나오고, 그 값으로 만든 저장 칸은 정책 검사를 통과한다. 막히면 그 이유가 ✓ 아닌 줄에 있다.
    assert(!!r.composed === !r.first, '값과 막는 이유는 함께 있을 수 없다')
    if (r.composed) assertJobPublishable(buildJobFields(form, NO_CONDITIONS, r.composed, { imagePaths: [] }))
    else assert(Object.values(r.rows).some((x) => !x.done && x.problem === r.first!.message), '막는 이유가 줄에 보인다: ' + r.first!.message)
    return { ...r, undone }
  }
  assert(look({}).undone === '' && !!look({}).composed, '정상 베트남어: 모두 ✓이고 등록 가능')

  for (const [over, row, state] of [
    [{ title: '  ' }, 'title'], [{ employmentType: '' }, 'employment'], [{ hires: '0' }, 'hires'], [{ ageMin: '40', ageMax: '20' }, 'demographics'],
    [{ timeEnd: '' }, 'time'], [{ salaryAmount: '' }, 'salary'], [{ street: '' }, 'address'], [{ ward: '' }, 'region'], [{ province: '' }, 'region'], [{ company: '' }, 'company'],
    [{ ongoing: false }, 'deadline'], [{ employerPhone: '123' }, 'phone'], [{ zaloSameAsPhone: false, zalo: 'abc' }, 'phone'], [{ work: '' }, 'description'],
    // 쓰긴 썼는데 안 되는 것 — 예전에는 ✓가 뜬 뒤 등록에서만 거절됐다.
    [{ title: 'ㄹㅇㄹㄴㅇ' }, 'title'], [{ title: '한국어 제목' }, 'title'], [{ title: 'Tuyển nhân viên' }, 'title'], [{ work: '한국어 업무 내용' }, 'description'],
    [{ title: 'Nhân viên thu hồi nợ' }, 'title'], [{ title: 'Nhân viên tín dụng' }, 'title'],
    [{ title: 'Chuyên viên kinh doanh', work: 'Tư vấn, hoa hồng cao, thu nhập 50 triệu' }, 'description'],
    [{ title: 'Nhân viên kinh doanh', work: 'Chăm sóc đại lý, đi tham nhà phân phối' }, 'description'],
    [{ street: 'fdfsfsffs' }, 'address', { pin: null }], [{ ongoing: false, applicationDeadline: '2020-01-01' }, 'deadline'],
    [{}, 'email', { email: '' }], [{}, 'email', { email: 'abc' }],
  ] as [Partial<PostForm>, string, Partial<WebPostState>?][]) {
    const r = look(over, state)
    assert(r.undone === row && !r.composed, `${JSON.stringify([over, state])} → ${row}만 ✓ 아님·등록 막음: ${r.undone}`)
  }
  assert(look({ title: '한국어' }).first!.message.startsWith('Vui lòng viết tiêu đề bằng tiếng Việt') && look({ title: '한국어' }).rows.title.live, '한글 제목은 등록 전에 바로 안내')
  assert(look({ title: 'Tuyển nhân viên' }).first!.message.startsWith('Vui lòng ghi rõ công việc'), '모호한 제목 안내')
  assert(look({ title: 'Tuyển nhân viên bán hàng' }).undone === '', '안내 문구의 예시 제목은 통과한다')
  assert(!look({ title: '' }).rows.title.live && !look({ street: '' }, { pin: null }).rows.address.live, '아직 안 쓴 칸은 등록을 누르기 전에는 조용하다')
  assert(look({ title: '한국어', work: '' }).undone === 'title,description', '업무 내용이 비어도 제목 이유는 보인다')
  assert(look({ street: 'fdfsfsffs' }, { pin: null, mapDown: true }).undone === '', '지도를 못 불러오면 핀 없이도 등록할 수 있다')
  assert(look({}, { email: 'a@b.vn' }).undone === '' && look({ ongoing: false }, { quickGuestMode: true }).undone === '', '이메일 등록·빠른 등록(마감 7일)')
  assert(look({ category: 'khac' }).undone === 'category' && !!look({ category: 'khac' }).composed, '업직종은 ✓만 늦추고 등록은 막지 않는다(예전 그대로)')
  assert(look({ category: 'khac', customJob: 'Thợ sửa khóa' }).undone === '', '직접 쓴 업종도 고른 것')
  assert(look({ salaryAmount: '', salaryNegotiable: true, timeStart: '', timeEnd: '', hoursNegotiable: true, hires: '', hiresUndecided: true }).undone === '', '협의·미정도 완료')
  // 앱 등록(validatePostForm)은 핀·정책 안내 없이 예전 그대로다.
  assert(validatePostForm(valid({ title: '한국어' }), false).ok, '앱 검사는 바뀌지 않음')
}

// 기존 칸에 넣는 글
assert(preferenceText(valid({ beginner: true, prefPicks: ['Ở gần'], preference: 'Siêng' })) === 'Không cần kinh nghiệm, Ở gần, Siêng', '우대 글')
assert(processText(valid({ process: 'Phỏng vấn', contactName: 'Lan' })) === 'Phỏng vấn\nCách ứng tuyển: Gọi điện, Nhắn Zalo\nNgười liên hệ: Lan', '채용 절차 글')
assert(salaryNoteText(valid({ allowance: '500k', probation: true, payMethod: 'Chuyển khoản' })) === 'Phụ cấp·Thưởng: 500k; Có thời gian thử việc; Trả lương: Chuyển khoản', '급여 비고 글')
assert(/^\d{4}-\d{2}-\d{2}$/.test(addDays(7)), '날짜 형식')
console.log('postJobSubmit: 필수 검사 순서·문구·저장 칸·웹 판정 한 곳·기존 칸 글 통과')
