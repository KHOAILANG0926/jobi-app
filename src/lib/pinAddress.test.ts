// 지도에서 누른 자리의 주소를 입력칸에 채우기(대표 2026-12-28)
import { VN_PROVINCES } from '../data/vnProvinces'
import { VN_WARDS_BY_PROVINCE } from '../data/vnWards'
import { fillFromPin, sameName, type PinAddress } from './pinAddress'

const eq = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`FAIL: ${m} — ${JSON.stringify(a)}`) }
const bn = VN_PROVINCES.find((p) => /Bắc Ninh$/.test(p))!, hcm = VN_PROVINCES.find((p) => /Hồ Chí Minh$/.test(p))!
const kb: PinAddress = { street: '33 Lý Thái Tổ', ward: 'Phường Kinh Bắc', province: 'Tỉnh Bắc Ninh' }
const blank: PinAddress = { street: '', ward: '', province: '' }
const fill = (now: PinAddress, last: PinAddress | null, got: PinAddress) => fillFromPin(now, last, got, VN_PROVINCES, VN_WARDS_BY_PROVINCE)
const vals = (a: PinAddress) => [a.street, a.ward, a.province]

eq(sameName('Thành Phố Hồ Chí Minh', VN_PROVINCES), hcm, '지도 표기의 큰 글자')
eq(sameName('Tỉnh Bắc Ninh', VN_PROVINCES), bn, '성 앞말만 다름')
eq(sameName('Xã A', ['Phường A', 'Đặc khu A']), '', '앞말만 다른 곳이 둘이면 고르지 않음')
eq(sameName('Tỉnh Không Có', VN_PROVINCES), '', '목록에 없음')
const first = fill(blank, null, kb)
eq(vals(first.next), ['33 Lý Thái Tổ', 'Phường Kinh Bắc', bn], '빈 칸은 모두 채움')
const second = fill(first.next, first.auto, { ...kb, street: '5 Nguyễn Trãi', ward: 'Phường Võ Cường' })
eq(vals(second.next), ['5 Nguyễn Trãi', 'Phường Võ Cường', bn], '다시 누르면 새 자리로')
const typed = fill({ ...first.next, street: 'Lô A1' }, first.auto, { ...kb, ward: 'Phường Võ Cường' })
eq(vals(typed.next), ['Lô A1', 'Phường Võ Cường', bn], '직접 쓴 주소는 그대로')
eq(fill(typed.next, typed.auto, kb).next.street, 'Lô A1', '그다음에 눌러도 그대로')
eq(vals(fill({ ...blank, province: hcm }, null, kb).next), ['', '', hcm], '직접 고른 성과 다른 곳이면 채우지 않음')
eq(vals(fill(first.next, first.auto, { ...kb, street: '' }).next), ['', 'Phường Kinh Bắc', bn], '번지를 모르면 지난 자리 번지를 남기지 않음')
console.log('pinAddress tests passed')
