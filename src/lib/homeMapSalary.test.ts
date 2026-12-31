import { matchesSalary, SALARY_OPTIONS } from './homeMapFilters.ts'
import type { Job } from '../types/job.ts'
const job=(salary:string,extra:Partial<Job>={}):Job=>({id:'salary-test',salary,...extra} as Job)
function check(value:boolean,message:string){if(!value)throw Error(message)}
check(!matchesSalary(job('Lương cơ bản 8 triệu/tháng',{salaryNote:'Thu nhập tối đa 15 triệu/tháng'}),10000000,false),'total maximum must not replace monthly basic pay')
check(matchesSalary(job('Lương cơ bản 8 triệu/tháng',{salaryNote:'Thu nhập tối đa 15 triệu/tháng'}),8000000,false),'use explicit 8M monthly basic pay')
check(matchesSalary(job('5.500.000đ/tháng',{description:'Lương và phúc lợi\n- Lương cơ bản: 5.500.000đ/tháng.'}),5000000,false),'current monthly posting has a source-backed basic salary')
check(!matchesSalary(job('5.500.000đ/tháng',{description:'- Lương cơ bản: 5.500.000đ/tháng.'}),6000000,false),'basic 5.5M does not meet the first 6M option')
check(matchesSalary(job('8 triệu/tháng',{salaryBasis:'base'}),8000000,false),'structured base salary is valid')
check(matchesSalary(job('15 triệu/tháng',{salaryBasis:'total_with_overtime'}),15000000,false),'explicit monthly total is searchable as monthly salary')
check(matchesSalary(job('Thu nhập tối đa 15 triệu/tháng'),15000000,false),'explicit advertised monthly amount is searchable')
check(matchesSalary(job('8 triệu/tháng'),8000000,false),'monthly salary does not require a basic-pay label')
check(matchesSalary(job('Thỏa thuận; lương cơ bản 12 triệu/tháng'),12000000,false),'negotiable wording does not discard explicit basic pay')
check(matchesSalary(job('Lương cơ bản 9 - 15 triệu/tháng'),8000000,false),'basic range meets threshold at its guaranteed lower endpoint')
check(!matchesSalary(job('Lương cơ bản 9 - 15 triệu/tháng'),10000000,false),'do not present the upper endpoint as guaranteed basic pay')
check(matchesSalary(job('8 triệu',{salaryPeriod:'month',salaryBasis:'base'}),8000000,false),'explicit monthly period plus base classification')
check(!matchesSalary(job('Lương cơ bản 8 triệu'),6000000,false),'missing pay period is not assumed monthly')
check(!matchesSalary(job('310k/11h ca ngày, 360k/11h ca đêm',{salaryPeriod:'day'}),6000000,false),'do not convert current daily posting to monthly pay')
check(!matchesSalary(job('Lương cơ bản 8 triệu/tháng; thưởng 30 triệu'),10000000,false),'bonus is not basic pay')
check(!matchesSalary(job('Lương cơ bản 8 triệu/tháng',{salaryNote:'Phụ cấp 30 triệu/tháng'}),10000000,false),'allowances are not basic pay')
check(!matchesSalary(job('Lương cơ bản 8 triệu/tháng, 26 ngày công'),10000000,false),'workday counts do not become wage amounts')
check(!matchesSalary(job('Lương cơ bản 1000 USD/tháng'),6000000,false),'no currency conversion')
check(matchesSalary(job('Thỏa thuận'),null,false),'all keeps amount-unknown postings')
check(JSON.stringify(SALARY_OPTIONS)===JSON.stringify([6000000,8000000,10000000,12000000,15000000]),'Lee-approved basic salary thresholds')
console.log('homeMapSalary: stated monthly pay and separate daily/hourly and negotiable filters passed')

check(matchesSalary(job('310k/11h ca ngày, 360k/11h ca đêm',{salaryPeriod:'day'}),null,false,'daily_hourly'),'daily jobs have their own filter')
check(!matchesSalary(job('8 triệu/tháng'),null,false,'daily_hourly'),'daily filter excludes monthly jobs')
check(matchesSalary(job('25k/giờ'),null,false,'daily_hourly'),'hourly filter uses explicit hourly pay')
check(matchesSalary(job('Thỏa thuận'),null,false,'negotiable'),'negotiable jobs have their own filter')
check(!matchesSalary(job('8 triệu/tháng'),null,false,'negotiable'),'negotiable filter excludes stated amounts')
{ // 대표 2026-12-31: 운영 공고에서 월급 필터·월급순이 놓치던 표기. 화면 글자는 그대로, 읽기만.
  const { monthlySalaryAmount } = await import('./homeMapFilters.ts')
  const { groupJobsForSalarySort, jobSalaryInfo, parseSalaryInfo } = await import('./salaryParse.ts')
  const MULTI = 'Theo vị trí — xem chi tiết'
  const j = (id: string, salary: string, extra: object = {}) => ({ id, salary, rawSalary: salary, description: '', ...extra }) as never as Parameters<typeof jobSalaryInfo>[0] & Parameters<typeof monthlySalaryAmount>[0]
  const same = (got: unknown, want: unknown, label: string) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${label}: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`) }
  for (const [text, want] of [
    ['8.000.000 – 10.000.000 VNĐ/tháng', 8_000_000], ['15-30tr/tháng', 15_000_000], ['12-16TR/ THÁNG', 12_000_000], ['8tr5/tháng', 8_500_000],
    ['6tr850/tháng', 6_850_000], ['20 – 35+ Triệu/tháng', 20_000_000], ['8.000.000/tháng', 8_000_000], ['từ 8 đến 12 triệu/tháng', 8_000_000],
    ['25k/giờ', null], ['15 - 40 triệu', null], ['Thỏa thuận', null], ['$ 800-1,000 /tháng', null],
  ] as const) same(monthlySalaryAmount(j('x', text)), want, text)

  const note = 'Quản lý (Full-time): 20.000.000 – 30.000.000 VNĐ/tháng\nPhục vụ: 9.000.000 VNĐ/tháng\nPart-time: 27k/giờ'
  const roles = j('roles', MULTI, { salaryNote: note })
  same(monthlySalaryAmount(roles), 9_000_000, '직무별 급여: 월급인 직무 중 가장 낮은 시작 금액')
  same(jobSalaryInfo(roles), { range: { min: 9_000_000, max: 30_000_000 }, isNegotiable: false, currency: 'VND', period: 'month' }, '월급끼리만 최소~최대, 시급은 섞지 않음')
  same(monthlySalaryAmount(j('n', MULTI, { salaryPeriod: 'month', salaryNote: 'A: 8 triệu\nB: 10 triệu' })), null, '직무 급여에 단위가 없으면 월급으로 보지 않음')
  same(jobSalaryInfo(j('h', MULTI, { salaryNote: 'A: 25k/giờ\nB: 30k/giờ' })).period, 'hour', '모두 시급이면 시급')
  same([monthlySalaryAmount(j('m', MULTI)), jobSalaryInfo(j('m', MULTI)).range], [null, null], '직무별 급여가 없으면 모름')

  same(parseSalaryInfo('299.000đ / 8 giờ').range, { min: 299_000, max: 299_000 }, '근무시간은 금액이 아님')
  same(parseSalaryInfo('Hoa hồng cao 50 đến 80%').range, null, '비율은 금액이 아님')
  const sorted = groupJobsForSalarySort([j('a', '8 triệu/tháng'), j('b', '15-30tr/tháng'), roles, j('p', '12 triệu', { salaryPeriod: 'month' }), j('none', MULTI)])
  same([sorted.groups.map((g) => [g.key, g.jobs.map((x) => x.id)]), sorted.unpriced.map((x) => x.id)], [[['VND:month', ['b', 'roles', 'p', 'a']]], ['none']], '월급순 한 줄로')
  console.log('homeMapSalary: VNĐ·tr·직무별 급여·월급순 passed')
}
