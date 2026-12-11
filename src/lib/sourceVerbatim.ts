// AI 답의 원문 대조 한 곳(작업 그룹 #1503 3-2) — "원문에 글자 그대로 있어야 인정"(지어낸 값 차단)의 비교 기준.
// 주소(locationPrecheck)·근무일(read-workdays-ai)·고치기 제안(jobRepair)이 같은 줄을 각자 적어 두던 것을 합쳤다.
// 기준은 그대로다: 대소문자·공백(줄바꿈 포함)만 무시한다. 성조·글자·낱말 순서가 다르면 다른 글자다 — 넓히려면 대표 결정이 필요하다.
// 합치지 않은 곳:
//  - 급여·근무시간(read-pay-time-ai): 기준은 같다. 그 파일은 급여·근무시간 다시 읽기 지문(scripts/ocr/fill-scope.mjs fillStamps)에 들어 있어
//    한 줄만 바꿔도 기존 공고를 AI로 다시 읽는다 — 기존 공고를 바꾸지 않으려고 그대로 둔다.
//  아래 두 곳은 기준이 달라 합치면 느슨해지거나 어긋난다:
//  - 회사 이름(companyReader.checkAiCompany): 낱말 경계까지 본다("AN" ⊂ "BAN" 불인정) — 더 엄격한 기준이라 그대로 둔다.
//  - 직업분류 근거(read-occupation-ai): DB 공개 게이트(R8)와 같은 기준(공백도 그대로)이라 그대로 둔다.
export const foldSource = (s: unknown): string => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()

/** answer가 source에 글자 그대로(대소문자·공백만 무시) 있는가. 빈 답은 없음. */
export const inSource = (answer: unknown, source: unknown): boolean => {
  const k = foldSource(answer)
  return !!k && foldSource(source).includes(k)
}
