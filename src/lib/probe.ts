export function parseSalaryAmount(s: string) { const m = /(\d+)\s*tr/i.exec(s); return m ? Number(m[1]) * 1e6 : null }
