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
## 2026-12-04 — 브랜드 채용관 확대 통합 계획: 28업종·관리자·공식 정보 확인·1차 11개 등록·운영 검사 (Claude, 앱 세션)
- 요청(Lee 12-04): 28개 업종 적용·관리자 등록/수정/분류·공식 정보·로고 확보·별칭 충돌 검증·순차 등록·공고 연결·대표 이미지 보호·PC웹/모바일웹/앱·자동화를 하나의 통합 계획·PR 하나로.
- 변경: migration `20261203150000_brand_industry_admin`(업종 CHECK 28개·`admin_upsert_brand(+p_industry)`, 파괴적 문장 포함=대표 승인 기록 필요) + `20261203160000_brand_register_wave1`(1차 11개·로고 그림·별칭, `apply_logo_to_jobs=false`) / 관리자 `AdminBrands` 28업종 직접 선택 / `brand-logo.yml mode=verify`(공식 사이트·로고·별칭 충돌 읽기 전용 확인, VPS 선택) / `brand-hall-check.mjs`를 `deploy-verify.yml`에 연결.
- 검증 [직접 확인]: 후보 96건 점검 오류 0, 공식 사이트 확인 GitHub·VPS 실행(46개 사이트 열림·11개 지점 3곳↑ 확인, 로고 눈 확인), 별칭 충돌 0, 폐기용 PostgreSQL migration 검사. 화면 레이아웃·CSS 변경 0.
- 남은 문제: 후보 67개 중 공식 사이트 접속 불가·매장 목록 미확인분은 candidate 유지, FPT Shop은 VPS에 로고 맞춤 도구(ImageMagick) 필요.
## 2026-12-04 — 브랜드 채용관 업종 선택 영역 확대 PR-A: 27업종 + 유아용품 후보 표시 데이터층 (Claude, 앱 세션)
- 요청(Lee 12-04): 보류 20업종을 기존 채용관 업종 선택 영역에 추가, 디자인·레이아웃 유지, 공고 있는 업종만 자동 노출, PC웹·모바일웹·앱·관리자 동일 적용, 유아용품 추가 후보, #1384 기준 확대.
- 변경: `src/data/brandIndustries.ts` = 업종 ID·vi 글자·표시 순서의 단일 원본(기존 7분류 맨 앞, 새 업종은 대표 번호 순, 유아용품 28번 후보) / `brandDirectory`(타입·글자·`groupBrandsByCategory`가 이 목록을 읽음) / `brandRows`·`BrandsContext`(화면 묶음 = `industry ?? category`) / 관리자 `AdminBrands`·`adminOperations`(DB category 허용 7개만 선택·저장, 새 업종 브랜드는 업종 글자 표시·수정은 DB 변경 뒤) / `data/brand-candidates.json`(보류 category_pending 24건 → candidate, 유아용품 2건, category = 업종의 상위 묶음 family) / `brand-candidates.mjs`(새 업종도 DB 구조 변경 없이 등록 준비, 유아용품 같은 proposed 업종만 DB 변경 승인 전 준비 아님).
- 검증 [직접 확인]: tsc, build, `npm test` 178/178(새 `brandIndustryGrouping.test.ts` 포함), `brand-candidates.test.mjs`·점검 96건 오류 0. 화면 레이아웃·CSS 변경 0(데이터층만).
- 남은 문제: 새 업종 등록은 DB 구조 변경 불필요(category=상위 묶음, industry=업종). 유아용품(28번)만 업종 CHECK 확장 승인 필요. 공식 사이트 검증은 GitHub Actions 경로(컨테이너에서 외부 접속 불가).
## 2026-12-04 — 브랜드 채용관 확대 구현 준비: 공고 이미지 적용 칸·후보 점검 도구 (Claude, 앱 세션)
- 요청(Lee 12-04): 설계 확정 9항 반영 — 27업종 기준, 일반 소매 규칙, 제한 업종 보류, 75개 후보 검증 준비, 기존 7분류·로고·공고 대표 이미지 보존, 공통 엔진 재사용, 디자인 불변, 구현 PR 준비.
- 변경: migration `20261203130000_brand_apply_logo_to_jobs`(`job_brands.apply_logo_to_jobs`, 기존 domain 브랜드 true=표시 보존·새 브랜드 기본 false) + `brandLogo.usesLogoOnJobs` 한 곳(웹·앱·서버 로고 찾기·검사표 공통) + 공급 경로 select 3곳 + 관리자 읽기 전용 칸, `data/brand-candidates.json`(78건: 등록 18·후보 52·보류 26)·`scripts/ops/brand-candidates.mjs`(+시험, pr-checks.yml 한 줄), 설계 `docs/design/brand-hall-expansion.md` v2.
- 검증 [직접 확인]: tsc, build, `npm test` 177/177, `brand-candidates.test.mjs`, 폐기용 PostgreSQL `check-postgres-migrations.sh`(적용 전 칸 없음 확인→UPDATE 8→local·production_check 통과, 공개 상태·위치 변화 없음).
- 후속(Lee 12-04 27업종 목록 수신): migration `20261203140000_brand_industry`(`job_brands.industry`, 27개 값 CHECK·기존 브랜드는 기존 분류와 같은 값=재분류 0, category 허용 목록 불변) + `src/data/brandIndustries.ts`(번호·ID·화면 분류 한 곳) + 후보 96건 업종 배정·`brand-candidates.mjs` 업종 규칙(제한=은행·금융, 화면 분류 없는 20업종·유아용품은 보류, 그 외 후보 52건은 진행). 검증 [직접 확인]: tsc, brand-candidates.test.mjs, 폐기용 PostgreSQL migration 검사 2건 통과. 남은 것: 보류 업종의 화면 묶음 방식 대표 결정(#1384).
## 2026-12-04 — #1031 01·03 운영 실증 결과와 일회용 정리 보강 (Claude, 앱 세션)
- 요청: #1370 병합 뒤 운영 E2E·V3 대조 실행. 결과 [직접 확인] run 47085917154: 신규 기기 이력서 동기화 4건·마법사 비공개 제출 5건(지도 핀 poster_pin 1줄 포함)·노출 감시 전부 통과, 단 **정리 단계가 'location source: use the canonical writer'로 실패해 일회용 계정 2·공고 2가 비공개 상태로 잔존**(위치 원본 직접 삭제가 가드에 막힘).
- 변경: `scripts/ops/e2e-cleanup.mjs` — 위치 원본은 직접 지우지 않고 공고 삭제의 연쇄 삭제에 맡김(가드가 허용하는 유일한 삭제 경로). `supabase/tests/e2e_test_data_cleanup.concurrent.mjs`에 작성자 핀 행 사례 추가(수정 전 같은 오류로 실패 재현 → 수정 후 통과). `app-v3-compare.mjs`는 CV 단계 버튼이 없으면 현재 화면만 대조(운영 d11 오류).
- 결과 [직접 확인]: #1372 병합 뒤 E2E 47087972177 success(잔존 0, 남은 2·2도 정리)·`step=v3` 47087977049 오류 0(13화면, 일치 5·차이 8). 남은 문제: 없음(대표 결정·Console·실기기 항목만).
## 2026-12-04 — #1031 01·02·03 운영 실증 구간 추가: 신규 기기 이력서·마법사 등록·V3 글자 대조 (Claude, 앱 세션)
- 요청(Lee 12-04): 클로드가 직접 할 수 있는 #1031 미완료(이력서 신규 기기 동기화·V3 시안 자동 대조·기업 등록 화면→정식 등록 비공개 시험·Play Console 자료) 마무리.
- 변경: `scripts/ops/employer-seeker-e2e.mjs`에 ① 기기 A 저장→빈 기기 B 로그인 시 서버 CV 내려받기·덮어쓰기 없음 ② 앱 6단계 마법사 실제 제출(요청 한 건에 active=false 강제, 노출 감시, 지도 핀 poster_pin 확인, 정리) 구간 추가. `scripts/ops/app-v3-compare.mjs`(시안 틀 글자 ↔ 운영 앱 글자, 읽기 전용) + `play-review-prep.yml step=v3`.
- 검증 [직접 확인]: 로컬 프리뷰로 V3 대조(비로그인 화면 9개: 일치 5·빠진 글자 4(예시 데이터·조건부·표기 차이·시안 미구현 칩)·오류 0), play-review-prep.test, tsc. 운영 실행은 병합 뒤.
- 남은 문제: 병합 후 `employer-seeker-e2e.yml`·`play-review-prep.yml step=v3` 운영 실행 결과 확인.
## 2026-12-04 — #1031 11 운영 출시 전 점검 결과·오프라인 복구 보강 (Claude, 앱 세션)
- 요청: 출시 전 점검 병합 뒤 운영 실행. 결과 [직접 확인]: `step=final` run 47076854315 26/27(속도·전환·로그인 유지·로그아웃 전부 통과, 오프라인→복구 1건 실패), `step=store` run 47076871682 스크린샷 7/7·홍보 이미지 통과.
- 변경: `public/offline.html`이 'online' 신호가 없거나 빨리 실패해도 3초마다 실제 응답을 확인해 다시 열도록 보강, 점검 스크립트가 복구 실패 시 주소·화면 글자를 기록. 검증 [직접 확인]: 로컬 점검 23/23, resilience 시험 통과.
- 남은 문제: 병합 뒤 `step=final` 재실행으로 운영 복구 확인.
## 2026-12-04 — #1031 11 Google Play 출시 전 최종 점검 (Claude, 앱 세션)
- 요청(Lee 12-04): 속도·빈 화면, 로그인 유지·로그아웃, 오프라인 복구, 전화/Zalo/지도/뒤로 가기, 실기기 목록, 비공개 테스트 12명·14일 준비, 출시 후 오류 감지·복구 절차.
- 변경: `public/offline.html`·`public/sw.js`(오프라인 주소 이동 → 안내 화면 HTTP 200), `app.html` 서비스 워커 등록, `src/app/AppErrorBoundary.tsx`+`chunkError.ts`+`AppRoot.tsx`(화면 조각 실패 시 빈 화면 대신 안내·다시 시도), `scripts/ops/app-resilience-check.mjs`+`play-review-prep.yml step=final`, `app-structure.mjs` 지도 상단 검색줄을 머리로 인식.
- 검증 [직접 확인]: 로컬 빌드+프리뷰에서 점검 23/23(속도·탭 전환·뒤로 가기·오류 경계 복구·오프라인 200·연결 복구·전화/Zalo/지도 링크), `npm test` 177/177, `test:app` 25/25, tsc. 운영 광고 검증 run 47070760586 통과. 로그인 유지 구간은 운영 `step=final`에서만(심사용 비밀번호).
- 남은 문제: 대표 Preview 확인·Approve(앱 .tsx·workflow·sw.js), 병합 뒤 `step=final`·`step=store` 운영 실행, 실기기·Google 신원 확인 항목.
## 2026-12-04 — #1031 11 앱→웹 광고 없음(B안)·스토어 이미지 (Claude, 앱 세션)
- 요청(Lee 12-04): 앱에서 나가는 웹 화면은 광고 없이, 웹사이트 광고는 유지, 광고 스크립트·데이터 전송 차단 검증, 통합 PR 1·Preview 1·Approve 1회, 스토어 스크린샷·1024×500 이미지 병행.
- 변경: `index.html` 광고 로더(앱 세션이면 AdSense 스크립트 미로드), `src/app/webLink.ts`+앱의 웹 링크 9곳(메뉴 6·홈 한국 배너·비밀번호 찾기·포스터·목록 조건 설정) `appWebHref`, `webLink.test.ts`, `web-ad-probe.mjs` 재작성(요청·스크립트·칸·쿠키+대조군), `play-store-assets.mjs`+워크플로 `store`.
- 검증 [직접 확인]: 로컬 빌드+프리뷰에서 앱 링크 13화면 광고 흔적 0·일반 방문 대조군 3곳 광고 스크립트 유지, `npm test` 176/176, tsc.
- 남은 문제: 운영 검증(`step=ads`)·스토어 이미지(`step=store`)는 병합·배포 뒤 실행, 대표 Approve 필요(앱 화면 .tsx).
