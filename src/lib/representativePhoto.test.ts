import { assignManagedId, photoManifestData, jobPhotoInputs, photoCategory, jobPhotoUrl, industryPhotoUrl, managedPhoto, managedPhotoKind, isAiPhoto, photoEnvironment } from './cardPhoto.ts'
import { managedCandidates } from './cardPhoto.ts'   // 환경 일반(A-2) 시험용 — 기존 import 줄은 그대로 둠
import { detailLook } from './albamonTemplate.ts'
import { jobRoleInfo } from './jobRoles.ts'
import { rowToJob } from './jobRows.ts'

// 직무 중심 대표 이미지 선택(2026-11-27 Lee 승인): 실제 모집 직무 우선, 근무환경 보조, 직무에 맞는 사진이 없으면 중립 기본 사진.
// 운영 공개 공고 30건을 바꾸기 전·후 코드로 계산해 비교하면 27건은 카드·상세 ④ 사진이 그대로이고 6337·5994·5368만 바뀐다(PR 본문 [직접 확인]).
const eq = (a: unknown, b: unknown, note: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${note}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`) }
const D6337 = "Công việc\nVỊ TRÍ:\n3 Nam & Nữ Phục Vụ : 7tr5~ 12tr\n2 Nữ oder : 8tr~11tr + tip\n1 Nam Làm Bếp : 8tr5 ~ 14tr\n2 Cô Tạp Vụ : 7 - 8tr\n+500k phụ cấp\nQuyền lợi\nHỖ TRỢ ĂN Ở ( phòng riêng,đầy đủ điều hòa nóng lạnh)\nQuy trình tuyển dụng\nSdt: 0833.210.308\nThông tin khác\nMỲ CAY YAGAMI ĐANG TUYỂN NHÂN VIÊN\nĐịa chỉ : Lê Đức Thọ - Nam Từ Liêm - Hà Nội"
const D5994 = "Công việc\nCác vị trí tuyển dụng:\n1. Quản lý giao hàng lắp đặt\n2. Nhân viên giao hàng kiêm lắp đặt sản phẩm\n3. Nhân viên Bảo hành\n4. Nhân viên lái xe\n5. Nhân viên bán hàng\nYêu cầu chung:\nNam/Nữ, từ 18 tuổi trở lên\nThu nhập\nThu nhập hấp dẫn, từ 10–15 triệu/tháng tùy vị trí và năng lực\nQuyền lợi\nHưởng đầy đủ BHXH, BHYT, BHTN theo quy định\nQuy trình tuyển dụng\nMs. Hải Anh – 037 261 9126\nHai Anh Anh\nThông tin khác\nHỆ THỐNG SIÊU THỊ ĐIỆN MÁY MEDIAMART TUYỂN DỤNG – KHU VỰC BẮC NINH\nLàm việc tại các trung tâm:\n- CN Bắc Ninh: Số 37 Đường Lý Thái Tổ, P. Võ Cường, TP. Bắc Ninh\n- CN Từ Sơn: Đường Trần Phú, Phường Từ Sơn, Thành phố Bắc Ninh, Việt Nam\n- Quế Võ: Khu phố Mao Dộc, Phường Phương Liễu , Tỉnh B"
const D5368 = "Công việc\nVỊ TRÍ CÔNG VIỆC: Nhân viên bảo vệ (Kho, nhà máy, văn phòng, công trình, trung tâm thương mại,...)\nYêu cầu\nNam / Nữ độ tuổi từ 18 – 60 tuổi.\nCó sức khỏe tốt, trung thực, trách nhiệm.\nKHÔNG yêu cầu kinh nghiệm – Nhận việc sẽ được đào tạo nghiệp vụ bài bản từ đầu.\nHồ sơ đơn giản: Sơ yếu lý lịch, CCCD công chứng, Giấy khám sức khỏe, Bằng cấp/chứng chỉ (nếu có).\nThời gian làm việc\nTHỜI GIAN "
const make = (o: { category: string; code: string; company: string; title: string; description: string }) => {
  const info = jobRoleInfo({ description: o.description, occupationCode: o.code })
  return { category: o.category, company: o.company, title: o.title, description: o.description, occupationCode: o.code, ...info }
}
const yagami = make({ category: 'dich_vu', code: '9112', company: 'MỲ CAY YAGAMI', title: 'MỲ CAY YAGAMI ĐANG TUYỂN NHÂN VIÊN', description: D6337 })
const mediamart = make({ category: 'lai_xe_giao_hang', code: '8322', company: 'SIÊU THỊ ĐIỆN MÁY MEDIAMART', title: 'HỆ THỐNG SIÊU THỊ ĐIỆN MÁY MEDIAMART TUYỂN DỤNG – KHU VỰC BẮC NINH', description: D5994 })
const guard = make({ category: 'dich_vu', code: '540', company: 'Công ty Cổ phần Dịch vụ Bảo vệ Bảo An VCC', title: 'Tuyển gấp 200 nhân viên bảo vệ tại Bắc Ninh', description: D5368 })

// 식당 복수 직무(서빙·주문·주방·잡일) → 대표 직무(서빙)의 업종 = 음식 → 식당 그림. 청소 직무는 검색에는 남는다(jobRoles.test).
eq(photoCategory(yagami), 'am_thuc_do_uong', '6337 representative role decides the photo group')
eq(jobPhotoUrl(yagami), '/images/industry/ordering_noodle_restaurant/ordering_noodle_restaurant_001.webp', '6337 card = noodle-restaurant ordering picture (role 5131 + env pho)')
// 카드·상세 ④는 저장된 고정 배정 번호를 같이 쓰므로 같은 사진이다(배정 전 계산값은 목록에 같은 직무·환경 사진이 여럿이면 갈릴 수 있어 이 시험은 배정된 경우로 확인한다).
for (const assigned of ['ordering_noodle_restaurant_001', 'serving_pho_001']) {
  eq(detailLook(photoCategory(yagami), 6337, null, 'MỲ CAY YAGAMI', 'MỲ CAY YAGAMI ' + D6337, null, yagami.primaryRoleCode, assigned).photo, jobPhotoUrl({ ...yagami, representativeImageId: assigned }), '6337 detail = same picture as the card when assigned (' + assigned + ')')
}
// 가전 마트의 배송·운전·판매 복수 직무 → 직무들을 포괄하는 근무환경(가전 매장).
eq(photoCategory(mediamart), 'lai_xe_giao_hang', '5994 role-first: delivery group has an appliance-delivery picture for the primary role + environment')
eq(jobPhotoUrl(mediamart), '/images/industry/delivery_appliances/delivery_appliances_001.webp', '5994 card = appliance delivery picture')
// 단일 직무 경비원 → 경비 직무 사진이 아직 없으므로 서비스 업종의 미용실·청소기 사진을 쓰지 않고 기본 사진.
eq(jobPhotoUrl(guard), '/images/industry/khac.jpg', '5368 guard: no salon, no vacuum')
eq(detailLook(photoCategory(guard), 5368, null, 'x', 'x', null, guard.primaryRoleCode).photo, '/images/industry/khac.jpg', '5368 detail same as card')
// 직무가 맞는 사진은 카드·상세가 같다: 청소원 → 청소 사진, 미용사 → 미용실 사진.
eq(industryPhotoUrl('dich_vu', null, 'x', 'x', '9112'), '/images/industry/dich_vu.jpg', 'cleaner → cleaning photo')
eq(detailLook('dich_vu', 1, null, 'x', 'x', null, '9112').photo, '/images/industry/dich_vu.jpg', 'cleaner detail = card')
eq(managedPhoto('dich_vu', '5141', 1)?.startsWith('/images/template/04'), true, 'hairdresser → salon photo')
// 목록에 없는 업종은 기존 선택 그대로(음식·판매·공장 등 27건 회귀 없음).
eq(managedPhoto('khac', '5131', 1), undefined, 'groups not in the list use the existing selection')
eq(managedPhoto('am_thuc_do_uong', '5131', 1, 'nha_hang_nuong'), '/images/industry/serving_bbq_restaurant/serving_bbq_restaurant_001.webp', 'BBQ restaurant serving role uses its own BBQ picture (registered 2026-11-29; no generic restaurant picture)')
eq(managedPhoto('am_thuc_do_uong', '5131', 1, 'cafe')?.includes('ordering_cafe'), true, 'cafe ordering picture')
eq(photoCategory({ category: 'am_thuc_do_uong', occupationCode: '5131', roleCodes: ['5131', '9402'] }), 'am_thuc_do_uong', 'same-group multi-role unchanged')
eq(photoCategory({ category: 'am_thuc_do_uong', occupationCode: '5', roleCodes: ['5'] }), 'am_thuc_do_uong', "code '5' unchanged")
eq(managedPhotoKind('/images/template/04-dich-vu.jpg'), 'ai', 'AI picture is marked')
eq(managedPhotoKind('/images/industry/dich_vu.jpg'), 'stock', 'stock photo is marked')
// AI 표시(대표 2026-11-28): AI 그림에만. 실제 사진·기업이 올린 사진·브랜드 로고·빈 값에는 없다. 중립 기본 이미지(khac)도 표시 대상이 아니다.
eq([isAiPhoto('/images/template/04-dich-vu.jpg'), isAiPhoto('/images/industry/dich_vu.jpg'), isAiPhoto('https://x.supabase.co/storage/v1/object/public/job-images/a.jpg'), isAiPhoto('/brand-logos/x.png'), isAiPhoto(undefined), isAiPhoto('/images/industry/khac.jpg')], [true, false, false, false, false, false], 'AI badge only on AI pictures')
// 고정 배정: 저장된 이미지 번호가 있으면 이미지가 추가돼도 그 이미지 그대로(번호만 목록에 있으면 된다).
eq(managedPhoto('dich_vu', '9112', 7, null, 'dich_vu-salon-002'), '/images/template/04b-dich-vu.jpg', 'assigned id is honoured')
eq(managedPhoto('dich_vu', '5141', 1, null, 'no-such-id'), managedPhoto('dich_vu', '5141', 1), 'unknown assigned id falls back to computed pick')
eq(jobPhotoUrl({ ...guard, representativeImageId: 'dich_vu-cleaning-001' }), '/images/industry/dich_vu.jpg', 'assigned id wins in jobPhotoUrl')
// 근무환경 낱말은 기존 낱말표 그대로.
eq(photoEnvironment('Nhà hàng nướng Ngô Tất Tố'), 'nha_hang_nuong', 'bbq restaurant')
eq(photoEnvironment('Highlands Coffee'), 'cafe', 'cafe')
eq(photoEnvironment('SIÊU THỊ ĐIỆN MÁY MEDIAMART', 'SIÊU THỊ ĐIỆN MÁY MEDIAMART'), 'ban_hang_dien_may', 'electronics store')
eq(photoEnvironment('Tuyển bảo vệ cho khu công nghiệp VSIP'), 'nha_may', 'industrial park')
eq(photoEnvironment('Tuyển nhân viên kho hàng Bắc Ninh'), 'kho_hang', 'warehouse')
eq(photoEnvironment('Công việc không khó, kho hàng'), 'kho_hang', 'khó (hard) is not kho')
eq(photoEnvironment('Công việc không khó'), null, 'hard is not a warehouse')
eq(photoEnvironment('Quán phở Hà Nội tuyển phục vụ'), 'nha_hang_pho', 'noodle shop')
eq(photoEnvironment('MỲ CAY YAGAMI'), 'nha_hang_pho', 'spicy noodle shop')
eq(photoEnvironment('Tuyển công nhân', 'Công ty điện tử Samsung'), 'nha_may_dien_tu', 'electronics factory from company name')
eq(photoEnvironment('Công ty nhựa ABC tuyển công nhân ép nhựa', 'Công ty nhựa ABC'), 'nha_may_nhua', 'plastics factory')
eq(photoEnvironment('Công ty bánh kẹo Hữu Nghị', 'Công ty bánh kẹo Hữu Nghị'), 'nha_may', 'other factory kinds stay generic factory')
eq(photoEnvironment('Tuyển nhân viên'), null, 'unknown environment')
// 저장된 배정 번호는 DB 행에서 그대로 화면까지: rowToJob이 representative_image_id를 읽고, 사진 선택이 그 이미지를 쓴다.
const stored = rowToJob({ id: 9001, title: 'Tuyển bảo vệ', company: 'Công ty X', category: 'dich_vu', occupation_code: '540', description: 'Công việc\nBảo vệ', representative_image_id: 'dich_vu-salon-002' })
eq(stored.representativeImageId, 'dich_vu-salon-002', 'rowToJob maps representative_image_id')
eq(jobPhotoUrl(stored), '/images/template/04b-dich-vu.jpg', 'stored assignment wins over the computed pick')
eq(rowToJob({ id: 9002, title: 't', company: 'c', category: 'dich_vu', occupation_code: '540', description: 'd' }).representativeImageId, undefined, 'null column = not assigned')
// 고정 배정기도 같은 입력(jobPhotoInputs)을 쓰므로 5994 유형은 이제 배정 후보가 있다(이미 배정된 공고는 assignedId가 그대로 이긴다).
const mi = jobPhotoInputs(mediamart)
eq(assignManagedId(photoManifestData, new Map(), mi.category, mi.roleCode, mi.env), 'delivery_appliances_001', 'assigner finds the appliance delivery picture')
// 일반 사례: 직무 중심 — 복수 직무 매장 공고라도 대표 직무·환경에 맞는 사진이 목록에 없으면 기존처럼 근무환경 업종(매장).
eq(photoCategory({ category: 'lai_xe_giao_hang', company: 'Siêu thị điện máy X', title: 'Tuyển nhân viên', description: 'bán hàng, lái xe', occupationCode: '8322', roleCodes: ['8322', '5223'], primaryRoleCode: '8322' }), 'quan_ly_ban_hang', 'no photo for the primary role → environment group')
// 공장 판정이 가게 낱말보다 먼저: 공장 글의 가게 종류 낱말(điện thoại)이 매장 환경으로 읽히지 않는다. 매장 글은 그대로 매장.
eq(photoEnvironment('Tuyển công nhân lắp ráp phụ kiện điện thoại KCN Yên Phong', 'Công ty TNHH phụ kiện điện thoại KCN Yên Phong'), 'nha_may', 'phone-parts factory in an industrial park is a factory')
eq(photoEnvironment('Tuyển công nhân linh kiện điện thoại', 'Nhà máy linh kiện điện thoại ABC'), 'nha_may', 'factory word in the name beats the shop word')
eq(photoEnvironment('Cửa hàng điện thoại Hoàng Hà tuyển nhân viên', 'Cửa hàng điện thoại Hoàng Hà'), 'ban_hang_dien_thoai', 'phone store stays a store')
// ── 환경 일반 사진(대표 2026-12-02 A-2): 직무가 맞지 않는 사진을 무조건 배정하지 않고, 앞 단계가 모두 비었을 때만 같은 근무환경의 '환경 일반'(직무 미지정) 사진을 쓴다.
type T = Parameters<typeof managedCandidates>[0]
const img = (id: string, group: string, roles: string[], env: string | null) => ({ id, file: '/' + id, group, roles, env, kind: 'ai' as const, origin: 'test' })
const a2: T = { groups: { dich_vu: { fallback: 'neutral' as const } }, images: [
  img('dv-clean-cafe', 'dich_vu', ['9112'], 'cafe'), img('am-barista-cafe', 'am_thuc_do_uong', ['5132'], 'cafe'),
  img('am-general-cafe', 'am_thuc_do_uong', [], 'cafe'), img('am-general-resto', 'am_thuc_do_uong', [], 'nha_hang'), img('dv-salon', 'dich_vu', ['514'], null)] } as unknown as T
const ids = (c: ReturnType<typeof managedCandidates>) => c === undefined ? undefined : c.list.map((m) => m.id)
// 업종 dich_vu·직무 4221(여행 상담원으로 분류된 카페 공고) + 카페 환경: 직무가 정해진 사진(청소·바리스타)은 후보가 아니고 환경 일반만 후보
eq(ids(managedCandidates(a2, 'dich_vu', '4221', 'cafe')), ['am-general-cafe'], 'A-2: cafe job with unmatched role gets only the cafe general photo')
eq(ids(managedCandidates(a2, 'dich_vu', '4221', 'nha_hang')), ['am-general-resto'], 'A-2: same rule for another environment')
eq(managedCandidates(a2, 'dich_vu', '4221', null), { list: [], neutral: true }, 'A-2 never applies without a specific environment')
eq(managedCandidates(a2, 'dich_vu', '4221', 'ban_hang_dien_may'), { list: [], neutral: true }, 'A-2: no general photo for that environment → neutral photo as before')
eq(ids(managedCandidates(a2, 'dich_vu', '9112', 'cafe')), ['dv-clean-cafe'], 'role+environment match still wins over the general photo')
eq(managedCandidates(a2, 'khong_co_nhom', '4221', 'cafe'), undefined, 'category absent from the list keeps the old selection')
// ③ 업종 일반은 같은 환경일 때만(다른 환경 공고에 섞이지 않음), 같은 업종 안의 환경 일반이 다른 업종의 것보다 먼저
const a2b: T = { ...a2, images: [...(a2 as unknown as { images: unknown[] }).images, img('dv-general-cafe', 'dich_vu', [], 'cafe')] } as unknown as T
eq(ids(managedCandidates(a2b, 'dich_vu', '4221', 'cafe')), ['dv-general-cafe'], 'same-group general photo for the same environment comes first')
eq(ids(managedCandidates(a2b, 'dich_vu', '4221', 'nha_hang')), ['am-general-resto'], 'a general photo of another environment is not used (tier ③ respects the environment)')
// 고정 배정은 같은 단계 후보 중 가장 적게 쓰인 것, 이미 배정된 번호는 호출자가 건드리지 않는다
eq(assignManagedId(a2b, new Map([['dv-general-cafe', 3]]), 'dich_vu', '4221', 'cafe'), 'dv-general-cafe', 'assignment uses the environment-general candidate')
eq(assignManagedId(a2, new Map(), 'dich_vu', '4221', null), null, 'no candidate without environment → no assignment (neutral photo shown)')
console.log('representativePhoto: environment-general (A-2) checks passed')
console.log('representativePhoto: role-first selection checks passed')
