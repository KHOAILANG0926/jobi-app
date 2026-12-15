// 상세 ④ 모양(#563 데모, Lee 2026-11-10): 공장은 만드는 것으로 사진을 고르고, 색은 업종마다 하나, 모양은 'box'.
import { detailLook, factoryPhotos } from './albamonTemplate.ts'
const eq = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`) }
eq(factoryPhotos('CTY BÁNH KẸO HỮU NGHỊ – TUYỂN LIÊN TỤC NAM/NỮ'), ['07-food-banhkeo'], 'candy')
eq(factoryPhotos('Sửa chữa máy'), null, 'sửa chữa is repair, not dairy')
eq(factoryPhotos('Sữa chua Vinamilk'), ['07-food-sua'], 'dairy')
eq(factoryPhotos('Công ty giấy in'), null, 'paper is not shoes')
eq(factoryPhotos('Máy móc công nghiệp'), null, 'machine is not garment')
eq(factoryPhotos('Samsung linh kiện điện tử'), ['07-dientu', '07-san-xuat', '07b-san-xuat'], 'electronics')
eq(factoryPhotos('Linh kiện ô tô Hyundai'), ['07-oto-phutung'], 'auto parts before electronics')
eq(factoryPhotos('Tuyển thợ hàn TIG'), ['07-han'], 'welding')
eq(factoryPhotos('Việc làm Hàn Quốc'), null, 'Hàn Quốc is Korea, not welding')
eq(factoryPhotos('Công ty nhựa ép phun'), ['07-nhua-ep'], 'plastic')
eq(factoryPhotos('Gia công CNC'), ['07-co-khi'], 'CNC')
eq(factoryPhotos('Xưởng đồ gỗ nội thất'), ['07-go-noithat'], 'wood')
eq(factoryPhotos('Công ty bao bì in ấn'), ['07-baobi-in'], 'printing')
// Lee 2026-11-22 sb-6309 GOERTEK "이공고는 사진안맞아": 종류를 모르는 공장은 카드와 같은 공장 업종 사진(사무실 기본 그림 아님)
if (detailLook('san_xuat_xay_dung', 1, null, 'Công ty TNHH Hojeong').photo !== industryPhotoUrl('san_xuat_xay_dung', null, 'Công ty TNHH Hojeong')) throw new Error('unknown factory → same photo as card')
if (detailLook('san_xuat_xay_dung', 6309, null, 'GOERTEK VIỆT NAM TUYỂN DỤNG NAM/NỮ').photo !== '/images/industry/khac.jpg') throw new Error('sb-6309 GOERTEK → no factory evidence in the name → neutral, never a guessed factory photo')
const a = detailLook('am_thuc_do_uong', 1), b = detailLook('am_thuc_do_uong', 2)
eq([a.bar, a.style], [b.bar, 'box'], 'same industry → same color, box style')
if (detailLook('am_thuc_do_uong', 1).bar === detailLook('san_xuat_xay_dung', 1).bar) throw new Error('different industries → different colors')
// 2026-11-11: 공장 ④ 그림 = 카드 사진(같은 한 장, 공고 번호로 바뀌지 않음)
import { industryPhotoUrl } from './cardPhoto.ts'
// 고정 배정 번호가 있으면 카드·상세가 같은 한 장(같은 환경 후보가 여럿이어도 공고 번호로 바뀌지 않음)
for (const seed of [1, 2, 3]) eq(detailLook('san_xuat_xay_dung', seed, null, 'Samsung linh kiện điện tử', '', null, '8212', 'template-07-dientu').photo, industryPhotoUrl('san_xuat_xay_dung', null, 'Samsung linh kiện điện tử', undefined, '8212', 'template-07-dientu'), `factory detail = card photo when assigned (seed ${seed})`)
// Codex #683: 주소의 phố는 쌀국수(phở)가 아니다
if (detailLook('am_thuc_do_uong', 1, null, '', 'Nhà hàng tuyển phục vụ. Địa chỉ: Thành phố Bắc Ninh').photo.includes('02c')) throw new Error('Thành phố is not phở')
if (!detailLook('am_thuc_do_uong', 1, null, '', 'Quán phở Hà Nội tuyển phục vụ nhà hàng').photo.includes('02c')) throw new Error('phở shop → noodle kitchen art')
console.log('albamonTemplate: factory photos, industry color, box style passed')

// 2026-11-11 Lee "사진 안 맞는다": 상세 ④ 그림도 카드 사진과 같은 가게·식당 종류(cardPhoto.photoKind)
{
  const { detailLook: d } = await import('./albamonTemplate.ts')
  const ph = (cat: string, kindText: string, sub: string | null = null, seed = 1, role = '5131') => d(cat, seed, null, kindText, '', sub, role).photo  // text = 회사 이름·제목(가게 종류는 여기서만 읽음, 대표 2026-12-08)
  eq(ph('am_thuc_do_uong', 'TRUNG NGUYÊN LEGEND BẮC NINH TUYỂN NHÂN VIÊN PHỤC VỤ cà phê'), '/images/industry/ordering_cafe/ordering_cafe_001.webp', 'Trung Nguyên coffee → cafe photo, not pho kitchen')
  eq(ph('quan_ly_ban_hang', 'Vua Nệm Tuyển dụng nhân viên bán hàng', null, 1, '5223'), '/images/industry/ban_hang_noi_that.jpg', 'Vua Nệm → furniture store photo, not grocery')
  eq(ph('am_thuc_do_uong', 'Nhà hàng nướng Bomunttl'), '/images/industry/serving_bbq_restaurant/serving_bbq_restaurant_001.webp', 'grill restaurant')
  for (const seed of [1, 2, 3, 4]) if (ph('am_thuc_do_uong', 'Nhà hàng tuyển phục vụ', null, seed) === '/images/template/02c-an-uong.jpg') throw new Error('plain restaurant never gets the pho kitchen')
  eq(ph('am_thuc_do_uong', 'Quán phở Thìn tuyển phục vụ'), '/images/industry/ordering_noodle_restaurant/ordering_noodle_restaurant_002.webp', 'pho shop → noodle restaurant photo')
  eq(ph('quan_ly_ban_hang', 'Tuyển nhân viên bán hàng', null, 0, '5223'), '/images/industry/quan_ly_ban_hang.jpg', 'unknown shop kind → general sales photo of the same industry')
  eq(d('san_xuat_xay_dung', 1, null, 'Công ty may mặc', 'Công ty may mặc', null, '8212').photo, '/images/template/07-may.jpg', 'factory unchanged')
}
