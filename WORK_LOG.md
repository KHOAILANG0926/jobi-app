## 2026-12-10 — 승인 구조 개선 후속: 봇 병합 뒤 지정 SQL 자동 실행이 시작되지 않던 결함 수정 (Claude)
- 확인 [직접 확인]: 읽기 전용 운영 검증 PR #1493은 대표 Approve 0회로 자동 병합(09:05, 리뷰 0건)됐으나 ops-run-sql push 실행이 생기지 않음 — 봇(GITHUB_TOKEN) 병합은 push 워크플로를 띄우지 못함(migrations-apply·검사 5개를 봇이 명시 호출하는 것과 같은 원인).
- 변경: 봇 병합기가 지정 SQL을 바꾼 PR 병합 뒤 `ops-run-sql`을 병합 커밋(sha)과 함께 호출(기존 후속 호출 블록, 실패는 dispatch-fail 기록). ops-run-sql은 sha 호출을 push와 같은 자동 실행으로 처리(형식·master 이력 확인 뒤 그 커밋의 새로·바뀐 파일만, 승인 대조 포함), `ops-sql-approval.mjs`는 RUN_SHA 사용.
- 검증: post-merge-chain(지정 SQL 4경우 추가)·automerge-recovery·bot-required-checks·approval 시험·run-sql-plan.
- 남은 문제: 병합 뒤 읽기 전용 SQL 1개로 대표 개입 0회 자동 실행 실증, 고치기 SQL 실증은 실제 수정 건 때.

## 2026-12-10 — 승인 구조 개선: 운영 지정 SQL 병합 즉시 자동 실행 + 승인 범위 고정 (Claude)
- 요청(대표 12-10): 승인·실행 구조 문제 분석·개선 — 코드와 실제 보호 설정 대조, 승인 범위 고정·자동 확인, 일반 0회·위험 1회·범위 초과 차단·읽기 전용 대표 개입 0회·복수 SQL 일괄.
- 대조 [직접 확인]: Ruleset 27380260 필수 검사 approval-gate·publication-gate, 기존 브랜치 보호 필수 검사 checks·guard·app-screen, 필수 리뷰 규칙 없음(승인은 approval-gate 한 곳), 저장소 auto-merge 꺼짐(봇 병합). 중복·충돌 없음. 병목 = 운영 지정 SQL: 고치기 SQL은 자동 병합되고 실행은 대표가 파일마다 수동(승인과 실행 내용이 묶이지 않음), 읽기 전용 조회도 대표 수동 실행(12-10 조회 1건 약 1시간 대기), #1491은 PR Approve 1회 + 수동 실행 3회.
- 변경: ops-run-sql 병합 즉시 자동 실행(읽기 전용 = 일반 PR, 고치기 = approval-gate 대표 Approve 1회 + 승인 요청에 범위 표시), 실행 직전 승인 커밋 내용·Approve 재확인(`scripts/ci/ops-sql-approval.mjs`), 실행 SQL이 대상 공고·바뀐 칸을 DB 안에서 확인(`run-sql-plan` guard), 여러 파일 순서 실행·실패 시 멈춤. `run-sql-plan.mjs` 보호 경로 추가.
- 검증: run-sql-plan·decision-approval-gate(⑫ 19개)·callpath·approval-scope 시험, 로컬 PostgreSQL 16에서 정상·공개 상태 뒤집힘·다른 공고 3경우(뒤 둘은 전체 취소).
- 남은 문제: 대표 Approve 뒤 운영 실증(읽기 전용 자동 실행·고치기 1회 승인 실행).

## 2026-12-10 — 근무일 AI: 한 줄에 섞인 다른 내용까지 옮기던 판독 수정 + Jollibee 3건 원복 SQL (Claude)
- 요청(대표 12-10): 근무일 추출 오류 재발 여부 확인, 실제 문제면 공통 원인 수정.
- 확인 [직접 확인]: 운영 원문 다시 읽기(company-reread workdays 48485327397, 27건·AI 17번·재사용 10번): #5595·#5931·#7444는 지금 기준 '근무일 없음'(수정 확인). 남은 결함 — 근무일과 다른 내용이 한 줄에 섞이면 줄 전체를 옮김: 현재 값 #7543~#7545 "… / làm được ca xoay và cuối tuần"(우대 조건), 지금 기준 AI #7109 "… tăng ca … ( tính 200%)"(연장근무 수당).
- 변경: `read-workdays-ai.mjs` 지시문 — 가장 짧은 구절, 한 줄에 섞이면 근무일 부분만, 연장근무·교대 가능 조건은 근무일 아님. 시험에 지시문 확인 추가. `revert-workdays-{7543,7544,7545}-20261210.sql`(근무일 부분 "làm 6 ngày/tuần"만 남김, 확인 줄 포함, 미실행).
- 검증: read-workdays-ai 시험, run-sql-plan 3개, PGlite 실제 입구 본문으로 3개 실행 → work_days만 바뀜.
- 남은 문제: 병합 뒤 다시 읽기 재실행으로 #7109·#7543 계열 확인, 원복 SQL 6개는 대표 ops-run-sql.

## 2026-12-10 — 근무일 AI 운영 원문 다시 읽기(읽기 전용) (Claude)
- 요청(대표 12-10): 근무일 추출 오류 재발 여부를 실제로 확인. 크롤링 없이.
- 변경: 기존 '다시 읽기' 워크플로(company-reread.yml)에 `workdays` 칸 추가 → `scripts/ops/workdays-reread.mjs`(근무일이 채워진 공고를 지금 기준 AI로 다시 읽어 차이만 표시, DB 읽기 전용 트랜잭션, 원문 미출력). AI 열쇠는 workdays 선택 때만.
- 추가: `read-job-7579-origin.sql`을 `read-recent-job-origin.sql`(최근 24시간 공고·원문 기록·입구 단계·관리자 감사 기록, 읽기 전용)로 대체 — 크롤링 OFF인데 #7579(05:14)·#7580(05:47) 신규 등록, 같은 시간 GitHub 크롤링·등록 실행 없음.
- 남은 문제: 대표 Approve(워크플로 비밀값) 뒤 실행 — 원복 SQL보다 먼저 돌려야 #5931·#7444 원문이 대상에 들어감.

## 2026-12-10 — #1488 후속: 근무일 원복 SQL 안전 확인 줄·#7579 등록 경로 조회 (Claude)
- 요청(대표 12-10): 원복 SQL 3개가 work_days 외를 바꾸지 않는지 확인, #7579 등록 경로 확인, AI 근무일 정확성·자기 신호 방지는 미검증 유지.
- 확인 [직접 확인]: 입구 `ingest_job`은 update_fields로 칸을 work_days 하나로 좁혀 UPDATE(원문은 job_ingest_raw에 원복 사유 줄 1개·job_ingest_log만 추가). 수정 때 도는 트리거(공개 게이트·R8·검사 대기·카테고리)는 work_days를 읽지 않아 같은 값으로 다시 계산. 신호 트리거는 work_days를 보지 않아 신호 없음.
- 변경: 원복 SQL 3개에 확인 줄(근무일 null + 공개·직업분류·카테고리가 2026-12-10 공개 API 값과 같지 않으면 0 나누기 오류 → 전체 취소), `read-job-7579-origin.sql`(읽기 전용).
- 검증: run-sql-plan 4개 통과, PGlite(실제 ingest_job 본문+write_guard)에서 3개 파일 실행 → work_days만 null·다른 칸 동일, 공개가 바뀌는 상황 흉내 → 오류·전체 취소.
- 남은 문제: #7579 경로는 대표 ops-run-sql 실행 뒤 확인, 근무일 AI 정확성·자기 신호 방지 효과는 운영 실행으로 미검증(#1479).

## 2026-12-10 — #1487 병합 뒤 결함 3건 수정: 근무일 AI 오판·결과 쓰기 자기 신호·AI 호출 기록 (Claude)
- 요청(대표 12-10): 근무일 AI가 급여·우대 줄을 근무일로 넣음(#5595·#5931·#7444), 03:59:12 자기 재실행 신호, 직업분류 AI 호출·재사용 운영 기록.
- 원인 [직접 확인]: ① 근무일 프롬프트가 급여·우대 조건을 근무일에서 빼라고 말하지 않음 ② 운영 실행 48468312700의 `alignSiblingCodes`→`ingest_job` 쓰기(03:59:12)가 `job:result_by_other` 신호 — 트리거가 application_name만 보는데 운영 연결에서 그 이름이 DB 세션에 닿지 않음 ③ 운영 로그에 시험 출력이 섞여 AI 횟수를 구분 못 함.
- 변경: `read-workdays-ai.mjs` 프롬프트(급여·일당·우대·복지 등은 근무일 아님), `ocr-check-write.mjs` `asResultWriter`(트랜잭션 표지 `jobi.result_writer`)를 `occupation-fill`·`business-type` 결과 쓰기에 적용, migration 20261210120000(신호 함수가 표지도 봄), job-ocr-check 시험 출력 숨김, AI 호출/재사용 횟수 로그, 원복 SQL 3개(`scripts/ops/jobs/revert-workdays-*-20261210.sql`, 미실행).
- 검증: tsc, read-workdays-ai·occupation-fill(⑨ 표지)·fill-scope·businessType·run-sql-plan 시험, PGlite job_signal_dispatch·occupation_publication·ocr_inspect_republish, 새 migration(setup→적용 2번→local→production_check), 옛 함수에 새 local 시험 → 실패 재현.
- 남은 문제: 대표 Approve·병합 뒤 원복 SQL 3개 ops-run-sql 수동 실행, 운영 실행 로그로 신호·호출 수 확인.

## 2026-12-10 — 공고 처리 구조·기존 4건 정상화 후속: 6개 항목 (Claude)
- 요청(대표 12-10): PR #1486 이후 검증에서 나온 6개 — ① 보류 공고 반복 검사 ② 검사 대상 선별 ③ 직업분류 일관성 ④ 근무일 판독 누락 ⑤ 업종 반복 확인 ⑥ DB 신호 자기 호출.
- 원인 [직접 확인]: ① `job-inspect.mjs` 건너뛰기 조건의 `!job.hold`(보류 공고 7건 매 실행 재기록) ② `settledSql`이 통과(ok)·공개를 요구해 ok=false로 저장된 공개 공고·비공개 공고가 매 실행 조회(공개 중이면 `publishDecision`이 내리지 않으므로 ok 무관) ③ #7543~#7545는 12-09 10:10 `occupation-fill`이 지점마다 AI를 따로 부름(로그 `호출 2번`×3, #1482 결과 공유는 15:37 병합) + 공유 키가 원문 전체 지문이라 #7545처럼 원문이 조금 다르면 공유 안 됨 ④ 근무일을 읽는 단계가 Facebook·저장 뒤 경로에 없었음(TopCV 크롤러만 읽음) ⑤ `business-type`은 대상 건수에 '이미 판정한 공고'를 세고 건너뜀(실제 반복 아님) + 오류로 끝난 판정도 영구 완료로 기록 ⑥ 신호 트리거가 occupation_code·category를 입력으로 봄(후처리가 쓴 값이 자기 호출).
- 변경: `inspect-scope.mjs`(settledSql 공개 중=ok 무관, `canSkipRecord`)·`job-inspect.mjs`(정리 안 된 이유 로그), `occupation-fill.mjs`(제목|본문 묶음 공유·근거 구절 확인·`alignSiblingCodes` 갈린 형제 맞춤·AI 판독/재사용 횟수 로그), `read-workdays-ai.mjs`(근무일 AI 읽기 — 원문 전체 문맥·원문 글자 그대로만 인정, 규칙 없음)+`ingest_gateway.ai_work_days`(등록 전)+`detail-fill.mjs`(저장 뒤 같은 읽기로 빈칸 채움)+migration `20261210100000`(판정 칸 입구 work_days), `business-type.mjs`·`businessType.ts`(조회 단계 제외·일시 오류 최대 3번 재시도), migration `20261210110000`(신호 자기 호출 제거 + `last_source` 기록)·워크플로 `PGAPPNAME`·실행 첫 단계 신호 대기표 로그.
- 검증: fill-scope·occupation-fill·businessType·jobDescriptionExtract 시험, PGlite 신호 시험(job_signal_dispatch, CI에 새로 연결), migration 시험(PGlite로 setup→적용 2번→local→production_check), tsc.
- 남은 문제: 운영 반영 후 실제 실행 시간·건수 실측, #7543~#7545 맞춤은 병합 뒤 첫 실행에서 확인(기존 재처리 경로 = `occupation-fill` 맞춤 단계).

## 2026-12-09 — 공고 처리 구조 정상화: 기존 공고 수에 비례하던 재처리 제거 (Claude)
- 요청(대표 12-09): 하루 100건 이상 처리 구조, 기존 공고 1,000·10,000건이어도 신규 처리 비용이 늘지 않게. 급여 읽기 구조·AI 병렬화는 제외.
- 원인 [직접 확인]: `detail-fill`의 FILL_VERSION에 번호표(`detail_line_kinds`) 전체가 들어 줄 하나만 늘어도 대상 공고 전부 재처리(12-09 로그 54·57건) / 검사표·AI 칸 판정이 대상 공고 전부를 매번 읽음 / 대상 밖 읽기 전용 검사가 기존 공고 전부를 매 실행 읽음 / 준비 단계가 매번 psql 설치(평균 11초) / `workflow_run`이 저장 0건 실행에서도 후처리를 시작(12-09 12:56~58 3번)하고 DB 신호(`job_signal_dispatch`, 12-08·09 viecganban-bot 시작 확인)와 겹침. 앞선 보고의 "후처리는 모두 수동"은 틀림(#7520은 신호가 36초 뒤 시작).
- 변경: `scripts/ocr/fill-scope.mjs`(공고마다 내용 지문·기능별 규칙 지문 build/salary/hours·쓴 줄 키와 칸 번호표를 기록해 바뀐 공고만 고름), `detail-fill.mjs`(단계별 재처리), `ai-classify.mjs`(대상 SQL 선별), `job-inspect.mjs`+`inspect-scope.mjs`(정리된 공고는 새 공고 실행에서 건너뜀, 대상 밖 읽기 전용 검사는 규칙 변경·하루 안전망에서만), `job-ocr-check.yml`(workflow_run·psql 설치 제거, INSPECT_FULL). 시험 `fill-scope.test.mjs`(PGlite 1,000·10,000건) + 실제 `detail-fill.mjs`를 폐기용 DB에 돌린 전후 비교.
- 남은 문제: 후보 선별 스캔 자체는 대상 범위 공고 수에 선형(PGlite 10,000건 약 0.65초, 처리 건수는 비례하지 않음) · 신호가 결과 칸(occupation_code·category) 변경으로 자기 자신을 한 번 더 부름(DB migration, 별도 승인) · 신규 실공고 수집~공개 실증은 별도 승인 요청.

## 2026-12-09 — 공통 수집 구조 4건: 직업분류 AI 우선·지도 검색 정상화·기존 공고 보완·마감 연장 (Claude, 크롤링 세션)
- 변경: 입구 `ai_occupation`(+`read-occupation-ai.mjs`, 코드·근거 2단 검증·AI 장애는 `occupation_ai_unavailable` 보류), 수집기의 키워드 직업코드 부여 제거, 위치 못 찾음 때 실제 근무 매장 이름 AI 판독(`readWorkplaceByAi`)→검색어, VietMap 검색 조건(번지 없어도 회사+공단/동·구·성), `stores_not_found` 기록, `refresh_known`(더 충분한 정보·상세 주소·연장 마감만 보완, `compute_job_updates` 빈 값 무시).
- 검증 [직접 확인]: crawler test_*.py(기존 실패 test_detail_section_parser_dom 제외) 통과, tsc, 위치·AI 노드 시험 통과. AI 비용·시간은 열쇠 없어 시험 대역으로만 계측(실측 미완료).
- 남은 문제: 새 지점이 나중에 추가된 기존 글은 known_job이 위치 확인보다 먼저라 신규 지점 등록 안 됨(12-05 규정과 충돌, 대표 결정) · crawl 워크플로 ANTHROPIC 열쇠 ops-keys 존재 미확인 · `occupation-r8-apply`는 키워드 분류 유지(기존 공고 일괄 재분류 금지).

## 2026-12-09 — #1421 후속: Muaban 근무지 주소 누락 구조 결함 수정 (Claude, 크롤링 세션)
- 원인 [직접 확인]: 주소 후보 1개 선택(구체성 비교 없음)·사이트 칸이 있으면 본문 읽기·지점 분리 생략·번지 표지 없는 줄 탈락·"Làm việc tại" 머리말 미제거 → Jollibee 4곳·Vinamilk Ninh Xá 누락.
- 변경: `addressReader.readWorkplaces`(전체 읽기→지역만 줄 제외→같은 곳 구체성 비교→다른 곳 개별, 5곳 상한 초과는 overflow 반환), `locationPrecheck.precheckWorkplaces`, `auto-location-runtime`(overflow 응답·사이트 칸 있어도 본문 근무지 판정), `ingest_gateway`(분리 조건·단일 근무지 대체·`stores_over_limit` 기록). 실제 원문 4건 `addressWorkplaces.cases.json`.
- 검증 [직접 확인]: run-tests 179/179, tsc 통과, 수집기 시험(playwright 설치 venv) payload_save·address_pipeline 57/57·facebook 31/31·work_location_protection·geocode·ingest_gateway 통과. 운영 재저장·화면 확인은 미완료(병합·배포 뒤 대표 승인 후).

## 2026-12-08 — Muaban 수집·저장·게시 검증: #7513 공개 (Claude, 크롤링 세션)
- 요청(Lee 12-08): 무반 공고 저장 뒤 확정 핀이 안 생기는 원인을 운영 DB·로그 읽기 전용으로 확인, 확인된 결함만 수정, 이미 저장된 #7513·#7520으로 검증, 게시·운영 화면 확인까지.
- 원인 [직접 확인]: 근무지 줄 쓰기가 `refresh_cache`로 deferred 줄(updated_at=now)을 만들고 `map_r1_claim_job_v2`가 1시간 거부 → 위치 훅이 못 돌고 매시 15분 재시도가 처리(#7513은 11:15에 Goong 확정 핀). 별도로 검사표 식사 낱말 오탐("đảm bảo an toàn"→bao an)으로 #7513 복리후생 실패.
- 변경: #1470 `mealBenefit.MEAL_HINT`·`inspectReading.MEAL_WORDS`에 `(?! toan)`+시험(병합). 위치 대기 줄 문제는 코드 미수정(DB 함수, 대표 승인) — #1468 기록.
- 결과 [직접 확인]: #7513 `active=true`·화면 대조 ok, 운영 상세 PC·모바일 200·화면 대조 확정 오류 0(detail-read 48050869322). #7520 비공개(핀 12:15 재시도 대기·직업코드 없음).
- 남은 문제: 대표 결정 = ① `refresh_cache` 새 줄 `updated_at` 변경(훅 즉시 처리) 진행 여부 ② `occupation_rules.json`에 포장(bao bì) 규칙 추가 여부(#7520). 토큰 재시험 2회 예약. 대표 삭제 권장 = 브랜치 `claude/muaban-login-read`·`claude/muaban-cookie`, Secrets `MUABAN_PHONE`·`MUABAN_PASSWORD`.

## 2026-12-08 — Muaban 비로그인 수집 확인·로그인 시험 정리 (Claude, 크롤링 세션)
- 요청(Lee 12-08): Muaban 자동 로그인 실패로 수집원을 포기하지 말고 비로그인 수집 결과 확인 → 기준 충족 공고만 기존 경로로 등록, 로그인 필요 공고 구분(캡차 우회 금지), Playwright 영향 확인, 시험 코드·브랜치 정리.
- 결과 [직접 확인]: 기존 `sites_extract` 번호 3(run 47979921466) 박닌 20건 — 회사 17·연락처 0(본문 전화·Zalo 번호·이메일 모두 0, "Zalo로 문의·CV 보내기"만) → 입구 판정 hold_review(no_contact) 20/20, 등록 기준 충족 0건이라 저장하지 않음. 연락처는 로그인 뒤에만(`phone_enc`) 보이고 로그인은 캡차가 가로막아 자동화 불가(run 47972259444, 우회 안 함).
- Playwright: 수집 서버의 Facebook 수집기는 Python 3.12 도구 폴더(1.44.0, 로그 확인)라 영향 없음. 내가 바꾼 것은 시스템 Python 3.10 사용자 폴더(1.64.1→1.44.0, 저장소 고정 버전)이며 브라우저 읽기는 정상(run 47980323596).
- 변경: `muaban_login_probe.py`·시험·워크플로 선택지·시험 줄 삭제(#1454에서 넣은 것). 브랜치 `claude/muaban-login-read` 삭제.
- 남은 문제: 대표 = Secrets `MUABAN_PHONE`·`MUABAN_PASSWORD` 삭제 권장(쓰지 않음). 박닌 목록 첫 20건만 확인(하루 상한 20) — 다른 지역·쪽은 미확인.
## 2026-12-07 — 원문 회사 이름 AI 먼저 읽기(결정 0010) (Claude, 크롤링 세션)
- 요청(Lee 12-07): 추가 1건 저장이 3번 거절(회사 이름 오독) → "규정이 AI를 어떤 방향으로 가게 하면 필요 없다, 간결하게" → 프로세스 변경 진행.
- 변경: `companyReader.checkAiCompany`(원문 글자 대조만), `read-company-ai.mjs` 1회 호출, `ingest_gateway.ai_company`(위치 확인 앞), `agreeCompany`·`confirm_company` 삭제, CLAUDE.md·RULES_CORE 회사 이름 규정 교체, 결정 0010 ko/en, 정책 색인 P-COMPANY.
- 검증 [직접 확인]: companyReader·read-company-ai 시험·tsc·crawler 시험(master 기준선과 동일 실패만) 통과. AI 실제 답은 키 없어 미확인.
- 남은 문제: 대표 Approve → 병합 뒤 3건·신규 글 실제 수집으로 확인.
## 2026-12-07 — 복리후생 AI 판정의 낱말표 거부권 제거 + 크롤링 Facebook 첫 1건 통과 (Claude, 크롤링 세션)
- 요청(Lee 12-07): Facebook 쿠키 확인·박닌 1건 통과(새 계정 쿠키 대표 등록, 미리 보기 14:59 UTC → 저장 7485 → 공개 15:30), 공고 7485 식사·숙소 아이콘 회색 → 같은 종류 2번째 실패라 방법 변경 "수정해".
- 변경: `aiClassifyGuard.appliedFlags`(옛 ruleConfirmedFlags) — AI 판정이 원문 근거·부정문·복수직무 식사 제외 검사를 통과하면 낱말표에 없어도 공고 칸을 켠다. 기숙사만 금액 붙은 현금 지원·제공 낱말 없는 "Hỗ trợ ăn ở"는 제안으로 남김(Codex #737 결정 유지). `ai-classify.mjs` 호출·`MEAL_RULE_VERSION`을 올려 기준 시각 이후 공고 한 번 다시 판정(7485 포함). 시험: 7485 사례 추가, AI-only 셔틀 기대값 변경(기존 정책 변경 — 대표 지시).
- 검증 [직접 확인]: `run-tests.mjs --changed` 179/179·tsc·build 통과.
- 남은 문제: PR 대표 Approve(정답 시험 변경) → 병합 뒤 ai-classify 재판정으로 7485 아이콘 확인. 기존(기준 시각 이전) 공고 일괄 재판정은 `job-ocr-check.yml all_jobs` 대표 지시 필요. 급여·근무시간 등 다른 항목의 같은 충돌은 미확인.
## 2026-12-06 — 크롤링 후보 공고 전체 삭제(한 번만) (Claude, 크롤링 세션)
- 요청(Lee 12-06 대표 결정): 등록·공개 안 된 후보 공고 전체(LF 포함 39건·보류함 전체) 삭제, 중복 확인용 기록만 남김, 공개 공고 그대로, 삭제 전후 건수 대조. 답변: 한 번만·기록만 남김.
- 변경: migration 20261206120000_purge_crawl_candidates(+setup·local·production_check), 읽기 조회 scripts/ops/jobs/read-crawl-candidate-counts.sql, 승인 기록 PR #1422.
- 검증 [직접 확인]: 로컬 PostgreSQL 16에서 scripts/ci/check-postgres-migrations.sh 통과(삭제 6→0, 기록 5, 재실행 그대로, 다른 종류 그대로).
- 남은 문제: #1422·삭제 PR 대표 Approve, 운영 적용 뒤 건수 대조.
## 2026-12-06 — 2단계 주소 판독·위치 검색 정상화 (Claude, 크롤링 세션)
- 요청(Lee 12-06 [2단계]): 주소 고르기(근무지>면접, 11-07 폐기)·찾아갈 곳 이름·약칭 검색·못 찾음 재판독 1회 뒤 제외·기술 장애 상한·LF 우선.
- 변경: addressReader(이름표·면접·본사 제외·fullestOf·coversPlace·visitPlaceName), locationPrecheck(포스터 글자 포함), companyPlaceSearch(companyShortName·이름 여러 개), autoLocationResolver(검색어 3개·GOOGLE_CALLS_PER_STORE 3·후보 기록), ingest_gateway(reread_once·location_record·rejected·TECH_FAILURE_LIMIT 3·RETRY_ERROR_LIMIT 3), 규정 문서·정책 색인.
- 검증 [직접 확인]: tsc·build·npm test 통과, crawler/test_ingest_gateway.py 통과(LF 사례는 단위 시험 고정값).
- 남은 문제: 대표 Approve → 운영 배포 → 보류 재검증 probe·LF 등록(12-10 전).
## 2026-12-05 — 기존 DB 중복 검사를 연락처보다 먼저(등록 입구 한 곳)·LF 직업분류 공통 규칙·39건 DB 중복 조회 SQL (Claude, 크롤링 세션)
- 요청(Lee 12-05): 39건 DB 중복 조회 PR+대표 실행 링크, 기존 중복 판정 함수 재사용으로 모든 수집 경로 동일 적용(지점별 기준 유지·공고마다 DB 조회 반복 금지), LF 실제 업무(라벨 팀장) 기준 직업분류 대조·공통 기준 수정, 등록 조건 충족 뒤 단건 실증, 그 전 #1173 재개 금지.
- 변경: ingest_gateway(canonical_source_url·existing_branch_key·match_existing_row·load_existing_lookup_maps 이동, known_job·remember_registered, AlreadyRegistered/existing_job), crawl_topcv(같은 함수 재사용), payload_save(저장 실행 기존 중복 먼저), crawl_facebook(기존 대조 → 필수 정보 순서), source_fields(existing_job), data/occupations 규칙·사례(3122), scripts/ops/jobs/read-new-source-candidate-dup.sql.
- 검증 [직접 확인]: crawler 시험 파일별 실행 통과(환경 패키지 없는 3개 제외), occupationReader.test.ts 통과, LF prepare → 3122 "Trưởng Nhóm Dán Nhãn".
- 남은 문제: 39건 DB 조회·LF 저장은 대표 실행.
## 2026-12-05 — #1418 후속: 통과 9건 연락처 대조·사이트 자체 연락처를 등록 판정에서도 제외 (Claude, 크롤링 세션)
- 요청(Lee 12-05): 통과 9건 원문·추출 연락처 전수 대조, 채용 담당자·기업 대표번호·수집 사이트 번호·중개업체 구분, 모든 수집원 대표번호 오인 가능성 확인, 공통 엔진 수정, 39건 전후 검증·자동 검사.
- 변경: vieclamnhamay_probe.site_contacts(첫 화면 번호·tel·이메일, site_numbers는 표시용), sites_extract.home_contacts·contact_text(사이트 연락처만 든 연락 줄 제외)·html_record/report/payload/render/audit 공통, marketplace_parse.body_contact(사이트 번호 제외), 정책 색인 P-CONTACT.
- 검증 [직접 확인]: crawler 시험(환경 패키지 없는 3개 제외) 통과, 39건 화면 글 기준 전후 판정 동일(9/30).
- 남은 문제: Việc Làm Nhà Máy 기업 대표번호 인정·CareerLink 상담원 번호 처리(대표 결정), LF 단건 저장(대표 실행).
## 2026-12-05 — 크롤링 공통 규정: 핵심 정보 사전 검사를 위치 확인·AI·등록 전 한 곳에서 (Claude, 크롤링 세션)
- 요청(Lee 12-05, #872 댓글 7438323406): 신규·정기·시험 경로 같은 규정, 연락처·마감 등 핵심정보 우선 검사, 적합 공고만 상세·AI·위치·등록으로, 연락처 없으면 기존 보류, 실적 제외, 공통 엔진 재사용, 자동 검사로 강제, 39건 원본 검증.
- 변경: job_criteria(has_contact·core_hold_reason), ingest_gateway(새 공고 마감→연락처 판정 뒤에만 위치 확인·등록, NoContact, retry_held 연락처 없으면 review), crawl_topcv(두 빌더 위치 조회 전 판정·수집 요약), crawl_facebook·marketplace_parse·payload_save 연락처 판정을 공통 함수로, source_fields no_contact 규칙 코드, 정책 색인 P-CONTACT-HOLD.
- 검증 [직접 확인]: 크롤러 시험 전부 통과, 39건 원문 30 no_contact·9 통과(#29 이메일만 = 기존 이메일 기준).
- 남은 문제: 검증 저장(#884 B안)은 저장 0건이 됨 — 대표 결정. sites_extract의 본문 사이트 번호 판정은 미검증.
## 2026-12-05 — 원본 보존 후속: 원문 판·이력 접기·입구 유실 경로·수집 직후 보관·관리자 조회 실증 (Claude, 크롤링 세션)
- 요청(Lee 12-05): 전체 크롤링 경로 원본 보존, 최초·변경 원문 유실 0, 같은 원문 중복 보관 방지, 등록 거부·실패 원본 보존, 관리자 실제 조회(2번 7-Eleven, 비관리자 차단), 신규 인증·화면 없음.
- 변경: ingest_gateway(archive_source versions·_fold_event, _archive_lost, 숨김 검증 저장 보관), crawl_topcv(keep_source: 정책 제외·파이프라인 실패·상세 처리 실패·제외·마감 지난 기존 공고), payload_save(_archive_items_of: 상세·Facebook 미리 보기), crawl.yml·crawl-facebook-one archive 잡, crawl-chotot-probe admin-check 잡 + scripts/ops/crawl-source-admin-check.mjs.
- 검증 [직접 확인]: test_ingest_gateway(결과별 원본 시험)·test_payload_save·test_job_error_isolation·test_job_posting_policy 통과, crawler-cli-tests 목록 전부(로컬 패키지 없는 2개는 master도 같음).
- 남은 문제: 관리자 실제 조회는 병합 뒤 admin_check 실행으로.
