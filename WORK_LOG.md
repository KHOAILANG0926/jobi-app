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
## 2026-12-05 — 수집 원본 보존: crawl-source 보관·수집 직후 보관 잡·관리자 조회 (Claude, 크롤링 세션)
- 요청(Lee 12-05): 수집 원본 보존 문제만 — 기존 39건 원문·원본 주소·번호를 임시 파일 만료 전 보존, 수집 성공 즉시 서버 보존, 등록 결과와 무관하게 원본·처리 이력 유지, 임시 파일 만료와 분리, 관리자 조회, 39건 대조 목록. 신규 저장소·중복 엔진·신규 크롤링·#1173 재개 없음.
- 변경: `ingest_gateway.archive_source`·`source_stored`(research_artifacts 종류 crawl-source, 줄 이름 = 보류함과 같은 열쇠), `payload_save` 저장 결과마다 이력·`--archive-only`, `crawl-chotot-probe.yml` archive 잡, `api/_lib/admin-crawl-source.js`(관리자 읽기 전용).
- 검증 [직접 확인]: crawler/test_payload_save.py·test_ingest_gateway.py, api/_admin-crawl-source.test.ts, tsc, build 통과.
- 남은 문제: 서버 보존은 PR 병합(대표 Approve) 뒤 archive_run_ids 실행으로만 — 12-10 만료 전. 관리자 화면(UI)은 화면 변경이라 대표 결정.
## 2026-12-05 — #872 기존 39건 원문 전수 대조·유형별 공통 수정 (Claude, 크롤링 세션)
- 요청(Lee 12-05): 신규 크롤링 중단, 기존 39건 원문↔추출 전수 대조, 사이트별 개별 수정 없이 공통 엔진·기존 어댑터에서 근본 원인 수정, 등록 기준 완화 금지, #872 통합 기록.
- 변경(#1415): sites_extract audit 모드·연락처 블록 이름표 형태·주소 중복 성 제거·고용형태 따옴표·상세 주소 query 중복 / marketplace_parse Muaban 칸·HTML 본문·Chợ Tốt 회사 첫 줄·보류 판정 이메일 인정 / job_quality 000000 가린 번호 / vieclamnhamay_probe 로봇 확인 / companyReader 부사·'các cửa hàng'.
- 검증 [직접 확인]: 크롤러 시험·companyReader 등 TS 시험·tsc 통과, 필수 검사 전부 success, 수정 코드로 39건 재계산.
- 남은 문제: CareerLink 3건·Hoteljob 2건 접근 제한(우회 안 함), LF 저장 대표 실행, 직업분류 판정 규칙(대표 결정), 기존 DB의 가린 번호 여부 조회.
## 2026-12-04 — #1389 D·C 덧대기 정리: 로그인·OTP 시험 제거, 모집지역 라벨 꼬리 판독을 서버 주소 읽기 한 곳으로 (Claude, 크롤링 세션)
- 요청(Lee 12-04): D = 현재 크롤링 영향 확인 뒤 종료된 로그인·OTP 시험 코드·참조 제거 / C = 기존 주소 판독 경로 재사용, 원문 주소 보존, 정상 공고 누락 검증(실제 수집 원문 대조 필수).
- 변경: D — `vieclam24h_login_probe.py`·시험·워크플로 2개·CODEOWNERS·protected-paths 줄 삭제, `crawl_topcv.browser_page` storage_state 인자 삭제, 보관 자료 받기 함수는 `seen_state_check.py`로 이동. C — 크롤러 파이썬 꼬리 규칙(`without_label_tail`·`clean_label_tails`) 삭제, `addressReader.readSiteAddresses`(수집기가 합친 줄로 표시한 것만 꼬리 뗌)·위치 확인 응답 `addresses`를 근무지 줄에 씀, 보류함 원문 줄 불변.
- 검증 [직접 확인]: tsc, `npm test` 178/178, 크롤러 시험(실패 3건은 master와 같은 기존 실패), 보관 자료(vieclam24h-details 2026-12-02 등) 실제 수집분 24무리·28줄 기존 결과와 일치 — 첫 판에서 따로 된 동 라벨 5줄이 잘리는 회귀를 이 대조로 찾아 수정.
- 남은 문제: 보관 자료 35건 중 내려받기 가능 2건만 대조(나머지는 이 세션 받기 차단). 비밀값 VIECLAM24H_ID·PW·OTP 삭제는 대표(GitHub 설정).
## 2026-12-04 — 덧대기 방지 보완 2: 예외 등록부 개별 예외 단위·공통 엔진 우회를 승인 게이트에 연결 (Claude, 크롤링 세션)
- 요청(Lee 12-04): Codex 독립 검증 P1 2건 — ① 공통 엔진 우회 경고를 기존 승인 게이트와 연결 ② EX 등록부 검증을 파일 단위가 아닌 개별 예외 단위로. 새 검사기·게이트 없이 기존 체계 수정.
- 변경: `policy-registry.mjs` = 등록 항목 `match`(예외 줄 표시) 필수·중복·코드 대조, `exceptionsCovering(…, 줄)` 줄 단위, 엔진 우회 판정(`engineDef`·`engineOwners`·`engineOwnersFromDisk`·`engineBypassHits`·옮기기 제외) 한 곳 / `check-pr-ready` 예외 줄 전부 검사·엔진 우회 경고가 같은 판정 사용 / `decision-approval-gate` `contentRisks`가 엔진 우회 의심을 대표 확인으로(소유 파일은 신뢰 master 사본, 못 읽으면 닫힌 방향) / `approval-checks` 소유 파일 전달·sparse 확대 / 결정 0008 ko·en 보완 2 행 / P-PATCH gap·추적 이슈 #1389.
- 검증 [직접 확인]: 관련 시험 전부·`npm test` 178/178, 하네스 42건(기존 35건 판정 유지 + P1·P2 7건 기대대로), 최근 master 병합 80건 재생(엔진 우회 검토 1건 = #1384 brand-candidates 별도 회사 판독, 옮기기 오탐 1건은 수정).
- 남은 문제: #1389 D·C는 #1411로 병합. 자동 판정 불가 3종은 그대로 검토 의견 담당.
