## 2026-12-20 — 관리자 중복 의심·처리 필요 화면 미번역 정리 (Claude)
- 요청: 대표 캡처(중복 의심 버튼 3개·상태 배지·사유 혼용) + 같은 화면 미번역·혼용 전수 점검.
- 변경: `src/data/i18n/ko.ts`·`en.ts` 누락 키 44개 추가(중복 의심 버튼·배지·사유 4종·처리 결과 4종, 저장된 선택 목록, 처리 필요 화면 구역·상태), 안 쓰는 옛 키 4개 삭제 · `AdminLinePicks.tsx` 사유 글자와 덧붙임(':코드')을 따로 그림, 공고 제목·원문 줄 translate="no" · `AdminJobs.tsx` 제목·회사 translate="no".
- 검증: tsc·build 통과, i18nLookup 시험 통과, 두 파일 문구 사전 대조 스크립트 누락 0(따옴표 안 조각 1건 제외).
- 추가 전수 대조: 혼용된 사유·관리자 판정 문구를 베트남어 원문으로 정리하고, 펼쳐보기 패널의 제목·회사·OCR·상세요강에 `translate="no"`를 보강. R7 상태 문구·저장 선택 꼬리표 사전 키 추가. 실제 브라우저 확인은 관리자 페이지 로그인 세션 부재로 미완료.

- 추가(대표 졸리비 중복 의심 지적): 사유 `job_unclear`·`location_unclear`·`job_and_location_unclear` 문구를 판정 뜻대로(같은 직무/지점인지 확인 못 함), 중복 카드에 두 공고의 모집 직무(코드+원문 직무 이름)·대표 코드와 실제 이유(한쪽 직무 목록 없음 / 코드 앞 3자리만 같음) 표시 — `api/_lib/admin-users.js`·`AdminLinePicks.tsx`·`api/_admin-duplicates.test.ts`, 판정(DB 함수)은 그대로. 빠졌던 `Khớp`·`Không khớp` 사전 키 복원.
## 2026-12-19 — 관리자 화면 정리: 공고 구역·실제 사용자·브랜드 수정 칸 (Claude)
- 요청: 대표 "관리해야 되는 항목 따로, 완료된 공고 일렬로 둘 필요 없음 / 유저는 실제 유저 / 브랜드 수정 눌러도 뭐 하는 게 없어" → "수정해".
- 변경: `AdminJobs.tsx` 처리 필요(비공개·숨김 아님·마감 전 + 확인할 줄)·운영 중·종료·숨김·직접 등록 구역 · `AdminDashboard.tsx` 등록 양식을 직접 등록 구역으로, 대시보드 숫자 실제 가입자만 · `AdminUsers.tsx` 이메일·전화·최근 로그인, 시험 계정 기본 숨김 · `AdminBrands.tsx` 수정 칸을 누른 줄 아래 · migration `20261219120000_admin_list_users_contact.sql`(+setup·local·production_check) · 선행 PR #1644 검사기(`admin-navigation-check.mjs`) 구역 화면 대응.
- 검증: tsc·npm test 191/191, 시험 PostgreSQL(16) setup→migration→local·production_check 통과(예전 함수로는 local 실패 확인), 관리자 화면 검사 새 화면·master 화면 둘 다 PASS, 화면 캡처 확인.
- 남은 문제: 대표 지시로 정기 실행을 끈 상태(승인 검사·봇 병합만 다시 켬). 처리 필요 구역에는 공개 규정에 막힌 공고 전체가 들어감(비공개 이유는 내용 보기에서).

## 2026-12-17 — 크롤링 판정 구조 개선 3건 (Claude)
- 요청: 대표 「JOBI 크롤링 판정 구조 개선 최종 지시서」 ① 주소·좌표 연결을 근무지 번호로 ② 다중 업체 분리 ③ 넓은 지역 오핀·비채용 광고 차단 + 47건 무저장 검증.
- 변경: `intakeEngine.ts`(`workplacesOf` 근무지 번호·확정 좌표 묶기, `employerSegments`·`decideParts` 업체별 판정, `not_job_posting`) · `intake-store.ts` `buildPayload`(주소 글자 대조 제거 → `intakePoint`) · `read-company-ai.mjs`(같은 호출에 업체 목록·시작 구절) · `read-occupation-ai.mjs`(같은 호출에 채용 글 여부) · `intake-runtime.mjs`(`readOnlyDb` 쓰기 차단·`workplaceCheck` 근무지별 대조, 무저장 재판정이 buildPayload까지) · `intake_manual.py`(근무지 대조·막은 쓰기 표시).
- 검증: tsc·npm test 189/189 로컬 통과. 47건 재판정은 병합 뒤.
- 보완(대표 #1624 승인 보류 지적): 근무지 번호를 위치 확인 단계(precheckJob·resolver)에서 붙여 결과에 달고 옴 — 엔진의 주소 글자 짝짓기·branchStores 삭제 · 업체별 공고 원본 식별자 #e2…·branch_location · 무저장 재판정은 월 한도 예약을 운영과 같이 거침 · 처음 확정 대 저장 전달 번호별 대조(workplaceAudit, 유실 포함).
- 남은 문제: 넓은 지역 오핀 — 핀은 이미 exact/gate만(area는 못 찾음), 공단 정문(gate)은 11-06 규정상 인정이라 그대로(재판정에서 종류 표시).

## 2026-12-17 — 보관 원문 다시 판정(저장 없음) (Claude)
- 요청: 대표 "기존 Facebook 원문으로 수정 전후 비교" → 대표 "1"(기존 워크플로에 저장 없는 재판정) → 보완 5건(미등록 원문·같은 원문 1번·AI/지도 실제 호출 수·Facebook 원문 전체·등록 가능 판정과 실제 공개 구분).
- 변경: `api/intake.js`(시험 실행에 `replay_list`·`replay_name`) · `api/_lib/intake-runtime.mjs` `replaySources`(원문 보관함 crawl-source의 원래 글 줄 목록 — 수집원·공고 번호로, 이름·지문·공고 번호만)·`replayOne`(줄 하나를 지금 `decide`로, 저장된 공고(실제 공개)와 나란히)·`countingCalls`(받는 곳별 실제 요청 수) · `crawler/intake_send.py`·`crawler/intake_manual.py`(입력 `replay_source`·`replay_job_ids`, 같은 지문은 1번, 합계) · `intake-manual.yml` 입력.
- 검증: `api/_intake.test.ts`·`crawler/test_intake_manual.py` 통과, tsc·build·정책 검사.
- 남은 문제: 병합 뒤 `replay_source=facebook` 실행으로 비교. 호출 수는 같은 함수 인스턴스에 다른 요청이 겹치면 섞일 수 있음.

## 2026-12-16 — 크롤링 개발 마무리: 공통 결함 5건 (Claude)
- 요청: 대표 "추가 조사 종료, 기존 결과로 5개 공통 결함 수정·통합 검증, 한 PR".
- 변경: `read-occupation-ai.mjs`(직무 이름을 세부 코드와 따로 돌려줌·판독기 판 OCCUPATION_READ_VERSION) · `intakeEngine.ts`(제목 분리·주소 제목은 근거 구절·판 다른 코드 다시 읽기·확정 주소 근무지 줄) · `intake-runtime.mjs`·`intake-store.ts`(판 전달·보류 줄 표지) · `occupation-fill.mjs`(분류 불가 공유) · `businessType.ts`·`business-type.mjs`(같은 글 지점 업종 공유) · CLAUDE.md 2절·RULES_CORE.
- 검증: 새 시험이 master 엔진에서 실패 확인 → 수정 뒤 tsc·npm test 189/189·build·정책 검사(로컬) 통과. 격리 DB·화면 검사는 CI.
- 후속(대표 확인 2건): occupation-fill DB 재사용에 판독기 판(v) 조건 추가(판 없는 예전 판정 전파 차단), 목록 줄 매장 분리는 주소 지시문·원문 대조 시험 추가(실제 AI 동작은 운영 미검증).
- 남은 문제: BOSCH 원문 미확인(원인 미확인 — 수정 안 함), 위치 보완 10분 창은 유실 미확인으로 그대로, 기존 공고(7802~7811) 그대로.

## 2026-12-16 — 크롤링 독립 감사 F1~F7 수정 (Claude)
- 요청: 대표(GPT 지시문) "Codex 감사 공통 결함 F1~F7 수정해 크롤링 개발 마무리, 실전 크롤링은 별도 지시".
- 변경: `api/_lib/intake-store.ts`(holdName 지점 꼬리·matchExisting 다른 원문 제외·registerNew 분리·discoverNewBranches가 새 공고 판정 재사용) · `src/lib/intakeEngine.ts`(branch_location이면 AI 주소 판독 생략·새 공고 지점 분리·기존 보완만 keep_site_rows) · `api/_lib/auto-location-runtime.mjs`(multiSite는 keep_site_rows일 때만) · `crawler/ingest_gateway.py`(같은 두 판정) · `scripts/ops/inspect-scope.mjs`·`job-inspect.mjs`(F7 재시도 자격) · CLAUDE.md 3곳.
- 검증: 수정 전 master 사본에서 새 시험 F1~F6 실패·F7 옛 조건 false 재현 → 수정 뒤 tsc·npm test 189/189·build·fill-scope(PGlite)·CI 파이썬 시험 통과. 미검증: Supabase 격리 DB 시험·정책 검사(CI에서).
- 남은 문제: 이미 '비공개' 상세로 기록된 기존 공고(#7109 등)는 일괄 재처리 금지로 그대로.

## 2026-12-15 — 번역 2단계 운영 재검증·검사기 구조 수정 (Claude)
- 요청: 대표 "운영 배포만 완료 — 품질·버린 줄·화면·캐시·자동 처리·비용 검증과 결함 수정까지".
- 검증(운영): 전체 실행 49667291596(53건·AI 52회·물은 줄 959·재사용 175·버림 60·$0.084), 자동 실행(workflow_run) 49668222216(버린 줄만 33줄 다시 물음·32건 변화 없음·AI 21회) — 다시 묻기·한도 별도 집계(anthropic_translate 한 곳) 정상. 버린 60줄 원문 대조 → 전부 검사기 결함(Thu nhập·Thu ngân=목요일, CN 지점=일요일, tháng thứ 3=화요일). 품질 대조: #7854 다른 줄 상표 'LG' 섞임, 'ép nhựa' 미번역, 출처 표식 열쇠. 화면 스캔(PC·모바일 운영): 지도 핀 글자·모바일 근무조건 줄 미번역.
- 변경: `jobTranslation.ts`(원문/번역 각자 표기만 읽는 numberTokens(side), 출처 표식 지운 열쇠, 카드 짝에 회사 이름, tr-v3) · `job-translate.mjs` 지시문(줄마다 따로·이름 밖 낱말 번역·thu nhập) · JobDetail 근무조건 줄 tr() · 시험(운영 실패 원문 그대로 10a~g·11, 핀 글자 4a·b, 지시문, P-FRAME 회귀) · 데스크톱 기준값.
- 검증: tsc·npm test·데스크톱 기준값.
- 후속(대표 "검사 약화 확인"): 첫 수정이 일요일을 세지 않고 요일을 일반 숫자로 바꿔 일요일 누락·추가, 'Thứ 2'→'2'·'2 ca'→Monday를 통과시킴 → 요일 표지(D2~D8) 복원, 원문 서수 thứ·지점 CN 구분, 영어 이름 글자 경계(\b가 'Thuận'을 Thu로 읽음). 운영 저장 번역 2,218줄 재검사 오거부 0.
- 남은 문제: 병합 뒤 tr-v3 전체 번역 → 2번째 실행 AI 0회 → 화면 재검사. 별건: 상세 카드 강조가 '393 Trần'을 '393 Tr'(금액)로 끊음(#7543, 번역과 무관·기존 화면).

## 2026-12-15 — 번역 2단계 검증·결함 수정 (Claude)
- 요청: 대표 "운영 배포만 완료된 상태 — 기능·품질·비용 검증과 결함 수정까지".
- 검증(운영 공개 조회): 최초 20건 원문↔번역 대조, 버린 9줄 원인(요일 Thứ 2→월요일·달 tháng 12→December를 숫자로 비교, 버린 줄은 원문 지문이 같아 다시 묻지 않음 — AI 원답은 저장되지 않아 미확인), 화면 스캔(PC·모바일 카드·상세·검색: 급여 단위·직무별 요약 조각·지도 목록 제목·다른 공고 제목 미번역), 매시 예약 0회 실행, 한도·비용 기록 없음.
- 변경: `jobTranslation.ts`(tr-v2·요일/달 표지 검사·사유 코드·조각/요약/카드 열쇠·shift_type 제외) · `job-translate.mjs`(지시문 단위·요일·달, 공고 사이 재사용, 사전이 바꾸는 글 제외, failed 3번, external_api_reserve, 토큰/비용·상태 요약, card 짝) · `i18nLookup.ts`(사전 찾기 분리 + 공고 짝 올림·급여 금액 단위·끝 부호/+N) · `useJobTranslation.ts`(짝 올림·목록 card 읽기) · JobDetail 다른 공고 제목 · 사전 6줄 · migration `20261215200000`(version·failed·card 칸, 'anthropic_translate' 월 1,500) · job-translate.yml(job-ocr-check 끝날 때 + 매시).
- 검증: tsc·build·npm test·시험 DB(migration+local+production_check)·정책 검사 모의·로컬 미리보기 화면 스캔(카드 급여 전부 번역).
- 남은 문제: 병합·적용 뒤 전체 번역 실행과 운영 재검증(품질·버린 줄·2번째 실행 0줄·비용·화면).

## 2026-12-15 — 웹 번역 2단계: 공고 글 AI 번역(Haiku) (Claude)
- 요청: 대표 "베트남 사이트 번역이 일부만 됨" → "번역은 같이해, 베트남 사이트는 하이쿠"(한국 앱은 Opus, 별도).
- 변경: 1단계 데모(고정 사전) 합침 · 번역 표 migration(`20261215160000_job_translations`, RLS = local_job_is_visible) · 번역 실행기 `scripts/translate/job-translate.mjs`+`job-translate.yml` · 열쇠 규칙 `src/lib/jobTranslation.ts` · 화면 `useJobTranslation.ts`(상세 제목·상세요강 줄·조건 칸·직무 제목, 카드 제목) · 안내 줄 'AI 번역'.
- 검증: tsc·build·npm test 188/188 · 시험 DB(Postgres 16)에서 migration+local+production_check · 카드 무결성 브라우저 시험 · 실제 공고 3건 가짜 번역 대입 PC/모바일 줄 일치(#4982 모바일 조건 요약 2줄만 원문).
- 남은 문제: 실제 번역 품질은 병합·첫 실행 뒤 확인. 조건 요약(계산된 베트남어 문구)·지도 창 등은 1단계 사전 범위.

## 2026-12-14 — 사진 분류 영구 강제 (Claude)
- 요청: 대표 12-14 "일회성이 아니라 시스템에서 영구 강제" — 크롤링 AI가 근무환경·생산 제품을 분류·저장, 사진 배정은 저장된 분류만, 낱말 재판정 제거, 누락 시 임의 배정 금지, 기존 공고도 같은 체계, 위반 시 기존 검사 실패.
- 변경: DB `local_jobs.photo_class`+판정 쓰기 함수 허용 칸(STRICT, 대표 Approve) · `photoClass.mjs`·직업분류 AI 둘째 호출에 포함+단독 호출 · 받는 곳·기존 공고 보완·`fillPhotoClasses` · `cardPhoto`/`albamonTemplate`/배정기/점검이 저장된 분류만 사용(낱말표·Google 종류 재판정 삭제) · 정책 색인 P-PHOTO-CLASS.
- 검증: tsc·build·`npm test` 188/188(관련 시험 개정·추가). 폐기용 DB migration 시험은 CI.
- 남은 문제: 병합 뒤 `job-ocr-check`(all_jobs)로 기존 공고 분류 채우기 → 배정 dry-run/적용 → 운영 검사.
## 2026-12-14 — 크롤링 2·3·4단계(AI 판독 통합·다중 지점·직업분류·보안 열쇠·잔재) (Claude, 통합 가지 group/1503-stage2-4)
- 요청: 대표 12-14 "2·3·4단계를 중단 없이 연속 진행" + A안(사무 제외 = AI 대분류 2·3·4, 지점 상한 없음, 키링 공통 모듈).
- 변경: #1583 AI 판독 결과 재사용(저장 뒤 보충이 같은 원문을 다시 묻지 않음)·직업 대분류 근거 채택 · #1584 검사 기록 전용 경로 · #1585 지점 상한 제거·한도 넘은 지점만 보류 · #1586 사무·전문직 제외를 AI 분류로 · #1587 직무 머리글 인식 · #1588 keyring · #1589 동 중심 경로 삭제.
- 검증: 각 가지 `tsc`·`npm test` 전부 통과, 크롤러 `python -I` 시험 통과, 저장소 정책 검사(로컬) 통과. 실제 AI·실제 수집 검증은 5단계(별도 지시).
- commit·deploy: 미병합(app-screen 기준 검사기가 #1579 대기, #1587은 교정 실행 대기).
- 남은 문제: 지점별 상세요강에 다른 지점 주소 줄(대표 결정 필요) · SSR JSON-LD 설명에 전화번호(sb-7809, 확인 필요) · 사무 대분류 판정이 위치 확인 뒤라 사무 공고도 지도 호출 1회 사용.
