// 회사 이름 AI 읽기(Lee 2026-12-07 "회사 이름은 AI가 읽는다") — 등록 입구(crawler/ingest_gateway.py)가 원문에서 이름을 읽어야 하는 공고(Facebook 등)에 위치 확인보다 먼저 부른다.
// 이름은 AI가 정한다(규칙 순서를 강제하지 않는다). 지어낸 이름만 막는다: 답이 원문 글자 그대로 있어야 인정(companyReader.checkAiCompany 한 곳).
// 입력(stdin JSON): {"text": "<원문(+포스터 글자)>"}. 출력(stdout JSON): {"name","reason"} — name이 ''이면 이름 없음(reason: ai_none | ai_not_in_source).
// 오류(열쇠 없음·HTTP·잘림·JSON 깨짐)면 판정하지 않고 종료 코드 1 → 입구는 '지금 확인 못 함'으로 보류(다음 수집 때 다시). 오류를 '이름 없음'으로 세지 않는다.
// 실행: node --experimental-strip-types --import ./scripts/ts-extensionless-register.mjs scripts/ocr/read-company-ai.mjs < input.json
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { askJSON } from './ai-ask.mjs'
import { checkAiCompany } from '../../src/lib/companyReader.ts'

// #887 3차(v3) 지시문 그대로 — 예시 이름은 평가 사례에 없는 지어낸 이름(과적합 방지). 답은 이름 또는 null만.
export const PROMPT = (text) => `From the Vietnamese job post below, copy the name of the employer exactly as it is written in the text.
The employer is the company, shop, brand or recruitment agency that is hiring (if an agency posts, the agency).
Rules:
- Copy characters exactly from the text. Do not translate, correct, expand, or join words from different places. Do not use outside knowledge.
- If a business-type word is written as part of the name, keep it as written (e.g. "Nhà hàng Hoa Sen", "Công ty ABC Vina").
- Do not answer: a workplace location only (a mall, industrial park, street address) when the post does not say that place is the employer; a client or partner the employer works for; a slogan, greeting, headline or job title; salary words.
- Answer null only if no specific employer name is written anywhere in the text.
Answer only JSON: {"company": "<exact text>" or null}

Post:
"""
${text}
"""`

/** AI 한 번 → 원문 대조. ask는 시험에서 바꿔 넣는다. 오류는 그대로 던진다(판정하지 않음). */
export async function readCompanyByAi({ text }, ask = (p) => askJSON(p, { maxTokens: 1024, strict: true })) {
  const src = String(text ?? '').slice(0, 20000)
  const a = await ask(PROMPT(src))
  const c = a?.company
  if (c !== null && c !== undefined && typeof c !== 'string') throw new Error('bad_answer')
  return checkAiCompany(c ?? null, src)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const input = JSON.parse(readFileSync(0, 'utf8'))
    process.stdout.write(JSON.stringify(await readCompanyByAi(input)))
  } catch (e) {
    // 원문·열쇠는 출력하지 않는다. 오류 종류만.
    console.error('company_ai_unavailable', String(e?.message ?? '').slice(0, 80))
    process.exit(1)
  }
}
