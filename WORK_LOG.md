## 2026-12-11 — 웹 `/viec-han-quoc*` 진입을 새 한국 사이트로 전환 (Claude)
- 요청(대표 12-11): 앱은 새 사이트, 웹은 옛 한국 페이지로 갈리는 불일치 해소(옛 페이지는 버리기로 함).
- 변경: `App.tsx` `/viec-han-quoc`·`/tim-viec`·`/:id` 경로 3개 → `/viec-han-quoc/*` 한 경로가 `KOREA_SITE_URL`로 이동(`ExternalRedirect`). 웹의 진입 링크 8곳은 모두 이 경로를 거치므로 한 번에 새 사이트로 감. 옛 한국 페이지 파일·한국 공고 데이터는 지우지 않음(삭제는 별도 결정).
- 검증: tsc·build·전체 시험 179/179(블록 경계 시험이 앱→한국 일자리 의존을 막아 앱·웹 주소 상수는 각자 둠).
- 남은 문제: 병합·운영 확인, 옛 페이지 코드·한국 공고 데이터 정리 시점.

## 2026-12-11 — 앱 한국 일자리 연결을 새 한국 사이트(korea-site)로 (Claude)
- 요청(대표 12-11): 앱의 한국 일자리 링크가 예전 화면으로 가므로, 지금 만드는 새 한국 사이트와 먼저 연결.
- 변경: 앱 홈 한국 일자리 카드·메뉴 항목 → `KOREA_SITE_URL`(새 사이트) 외부 링크. 웹 쪽 `/viec-han-quoc` 화면·링크·데이터는 그대로.
- 검증: tsc·build·webLink.test 통과(앱→웹 링크 하한 10→8, 운영 광고 점검 web-ad-probe의 한국 링크 의존 제거·하한 7→6).
- 남은 문제: 대표 Approve(앱 화면 변경) 뒤 병합·운영 확인. 웹 쪽 진입점 8곳은 이번 범위 밖.

## 2026-12-10 — 강제 작동 판정: 정책 변경·비밀키 범위는 승인, 프롬프트·같은 열쇠는 자동 + 시험 공고 분리 (Claude)
- 요청(대표 12-10): 문서만이 아니라 기존 승인 판정기·공고 처리 코드가 규칙대로 작동하고, 정상·위반 사례를 기존 필수 검사 시험으로 증명.
- 변경: `decision-approval-gate.mjs` — 정책 데이터 값 줄 추가·변경·삭제 = 대표 승인(note만 자동), 같은 열쇠 단순 재참조만 자동(코드: 기준 사본·지운/문맥 줄, 워크플로: 같은 단계 env 참조 줄 — 실행 명령 변경은 승인), 새 열쇠·단계/잡 확대·SERVICE_ROLE 승인. `auto-cutoff.mjs` — E2E 시험 스크립트 원문 주소 공고만 자동 처리 대상에서 뺌(상세 채우기는 포함, AI 안 부름).
- 검증: decision-approval-gate ⑭ 23경우(대표 정정 반영)·fill-scope 시험 공고 8행(PGlite), 논리 되돌림 6가지 모두 시험 실패 확인.
- 남은 문제: 대표 Approve(판정기·규칙 문서) 뒤 병합·운영 검사.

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

