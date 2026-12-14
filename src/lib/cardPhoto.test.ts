// 업종 대표 사진 주소(Lee 2026-11-02: 비는 로고 자리만 채움)
import { industryPhotoUrl } from './cardPhoto.ts'
function eq(got: unknown, want: unknown, name: string) { if (got !== want) throw new Error(`${name}: ${got} ≠ ${want}`) }
eq(industryPhotoUrl('am_thuc_do_uong', null, 'Bomunttl tuyển cô rửa bát full time Nhà hàng nướng Ngô Tất Tố'), '/images/industry/nha_hang_nuong.jpg', 'Bomunttl Nhà hàng nướng → grill photo')
eq(industryPhotoUrl('am_thuc_do_uong', null, 'Quán lẩu Thái tuyển phục vụ'), '/images/industry/nha_hang_lau.jpg', 'lẩu → hotpot photo')
eq(industryPhotoUrl('am_thuc_do_uong', null, 'Nhà hàng tuyển phục vụ'), '/images/industry/nha_hang_chung.jpg', 'no type word → plain restaurant')
eq(industryPhotoUrl('am_thuc_do_uong', 'barista', 'Quán cà phê', '', '5132'), '/images/industry/barista_cafe/barista_cafe_001.webp', 'barista → barista photo (job + cafe environment)')
eq(industryPhotoUrl('am_thuc_do_uong', null, 'Highlands Coffee tuyển nhân viên', '', '5132'), '/images/industry/barista_cafe/barista_cafe_001.webp', 'coffee word + barista job → barista photo')
eq(industryPhotoUrl('san_xuat_xay_dung'), '/images/industry/khac.jpg', 'no job and no environment → neutral (never a guessed factory photo)')
// 2026-11-11 Lee "3개 사진이 안 맞는데"(CTY BÁNH KẸO HỮU NGHỊ): 카드 사진도 상세 ④와 같은 공장 그림
eq(industryPhotoUrl('san_xuat_xay_dung', null, 'BÁNH KẸO HỮU NGHỊ CTY BÁNH KẸO HỮU NGHỊ – TUYỂN LIÊN TỤC NAM/NỮ', '', '8212'), '/images/template/07-food-banhkeo.jpg', '11-11 candy factory card = detail candy factory art')
// Lee 2026-11-11 "덧대기": 본문은 보지 않는다 — 회사 이름·제목에 종류가 없으면 업종 기본 사진(본문 'xe máy'·'vai trò'·'ô tô' 걱정 없음)
eq(industryPhotoUrl('san_xuat_xay_dung', null, 'Công ty ABC tuyển công nhân', 'Vai trò: đứng máy ép nhựa. Có xe ô tô đưa đón, xe máy', '8212'), '/images/industry/khac.jpg', 'factory: body never read (no factory kind in company/title → neutral (vai trò·ô tô·xe máy·ép nhựa in body ignored)')
eq(industryPhotoUrl('am_thuc_do_uong', null, 'TRUNG NGUYÊN LEGEND BẮC NINH TUYỂN NHÂN VIÊN PHỤC VỤ', 'Pha chế cà phê, phục vụ khách', '5131'), '/images/industry/ordering_cafe/ordering_cafe_001.webp', 'shop/food kind still reads the body as before (Trung Nguyên cafe)')
eq(industryPhotoUrl('san_xuat_xay_dung', null, 'Công ty nhựa ABC tuyển công nhân ép nhựa', '', '8212'), '/images/template/07-nhua-ep.jpg', 'kind in company/title → that factory art')
eq(industryPhotoUrl('other'), '/images/industry/khac.jpg', 'legacy/unknown → khac')
eq(industryPhotoUrl(undefined), '/images/industry/khac.jpg', 'missing → khac')
console.log('cardPhoto ok')

// 2026-11-03 판매 업종 가게 종류(실제 공고 낱말)
{
  const { industryPhotoUrl: u } = await import('./cardPhoto.ts')
  const ok = (a: string, b: string, n: string) => { if (a !== b) throw new Error(`${n}: ${a}`) }
  ok(u('quan_ly_ban_hang', null, 'Groupe SEB Tefal tuyển PG bán hàng gia dụng'), '/images/industry/ban_hang_dien_may.jpg', 'Groupe SEB 가전')
  ok(u('quan_ly_ban_hang', null, 'Vua Nệm Tuyển dụng nhân viên bán hàng'), '/images/industry/ban_hang_noi_that.jpg', 'Vua Nệm 매트리스')
  ok(u('quan_ly_ban_hang', null, 'Tuyển nhân viên bán hàng'), '/images/industry/quan_ly_ban_hang.jpg', '낱말 없으면 예전 판매 사진')
  ok(u('am_thuc_do_uong', null, 'nhà hàng nướng gia dụng'), '/images/industry/nha_hang_nuong.jpg', '음식 업종은 그대로')
  // 2026-12-08 대표 승인(#7513 Vinamilk 매장 관리자): 본문 우대 문구의 'điện máy / di động'은 근무 매장 종류가 아니다 → 회사·제목에 종류가 없으면 일반 판매 사진
  const vina = 'Vị trí: Quản lý cửa hàng. Ưu tiên ứng viên có kinh nghiệm tại siêu thị, F&B hoặc cửa hàng điện máy / cửa hàng di động.'
  ok(u('quan_ly_ban_hang', null, 'Vinamilk Tuyển quản lý tại Thuận Thành', vina, '5222'), '/images/industry/quan_ly_ban_hang.jpg', 'Vinamilk 본문 우대 문구는 매장 종류 아님')
  ok(u('quan_ly_ban_hang', null, 'Thế Giới Di Động tuyển quản lý cửa hàng', vina, '5222'), '/images/industry/ban_hang_dien_thoai.jpg', '제목에 종류가 있으면 그대로')
  console.log('cardPhoto shop kinds ok')
}

// 2026-11-03 핫팟 식당 공고의 "pha chế" 직무 → 카페가 아니라 핫팟 사진(Joy Thái 같은 꼴, 공고 번호 전용 아님)
{
  const { industryPhotoUrl: u } = await import('./cardPhoto.ts')
  const ok = (a: string, b: string, n: string) => { if (a !== b) throw new Error(`${n}: ${a}`) }
  ok(u('am_thuc_do_uong', null, 'JOY THÁI – THAI CUISINE & HOTPOT tuyển NHÂN VIÊN PHA CHẾ, NHÂN VIÊN BẾP'), '/images/industry/nha_hang_lau.jpg', 'hotpot + pha chế → hotpot')
  ok(u('am_thuc_do_uong', null, 'Nhà hàng tuyển nhân viên pha chế, phục vụ'), '/images/industry/nha_hang_chung.jpg', 'nhà hàng + pha chế → restaurant')
  ok(u('am_thuc_do_uong', null, 'Quán trà sữa tuyển nhân viên pha chế', '', '5132'), '/images/industry/barista_cafe/barista_cafe_001.webp', 'trà sữa pha chế → barista photo')
  console.log('cardPhoto restaurant-before-cafe ok')
}
