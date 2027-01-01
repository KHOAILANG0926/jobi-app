import { rankSalary, readPay, regionTotal, salaryRows } from './salaryRank.ts'
import type { Job } from '../types/job'
const same = (a: unknown, b: unknown, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`) }
const job = (id: string, salary: string, extra: Partial<Job> = {}) => ({ id, title: id, company: id, salary, rawSalary: salary, location: 'Bắc Ninh', description: '', occupationCode: '8', ...extra }) as Job
const jobs = [job('a', '7 triệu/tháng'), job('b', '9 - 12 triệu/tháng'), job('same', '8 triệu/tháng'), job('up', 'Đến 20 triệu/tháng'), job('hour', '30k/giờ'), job('hn', '15 triệu/tháng', { location: 'Hà Nội' }),
  job('role', 'Theo vị trí — xem chi tiết', { salaryNote: 'Quản lý: 15 triệu/tháng\nPhục vụ: 10 triệu/tháng', occupationCode: '5' })]
const rows = salaryRows(jobs, 'bacninh')
same(rows.map((r) => [r.job.id, r.from, r.to]), [['a', 7e6, 7e6], ['b', 9e6, 12e6], ['same', 8e6, 8e6], ['role', 10e6, 15e6]], '최대만·시급·다른 지역은 뺀다')
const r = rankSalary(rows, 8e6)
same([r.total, r.position, r.higher.map((x) => x.job.id)], [4, 3, ['role', 'b']], '같은 금액은 더 주는 곳이 아님')
same(rankSalary(rows, 8e6, 'factory').higher.map((x) => x.job.id), ['b'])
same([regionTotal(jobs, 'bacninh'), regionTotal(jobs, 'bacninh', 'factory'), regionTotal(jobs, 'bacninh', 'service')], [6, 5, 1], '월급이 안 적힌 공고까지 센 전체 수')
same(['8', '8,5', '8.500.000', '8500000', '0', 'abc', '8tr'].map(readPay), [8e6, 8.5e6, 8.5e6, 8.5e6, null, null, null])
console.log('salaryRank: all assertions passed')
