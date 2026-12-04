import { parseSalaryInfo } from './salaryParse'
import type { SalaryRange } from './salaryParse'

export function parseSalaryRange(salary: string): SalaryRange | null {
  return parseSalaryInfo(salary.trim()).range
}
