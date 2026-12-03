## 2026-12-04 — 브랜드 채용관 확대 구현 준비: 공고 이미지 적용 칸·후보 점검 도구 (Claude, 앱 세션)
- 요청(Lee 12-04): 설계 확정 9항 반영 — 27업종 기준, 일반 소매 규칙, 제한 업종 보류, 75개 후보 검증 준비, 기존 7분류·로고·공고 대표 이미지 보존, 공통 엔진 재사용, 디자인 불변, 구현 PR 준비.
- 변경: migration `20261203130000_brand_apply_logo_to_jobs`(`job_brands.apply_logo_to_jobs`, 기존 domain 브랜드 true=표시 보존·새 브랜드 기본 false) + `brandLogo.usesLogoOnJobs` 한 곳(웹·앱·서버 로고 찾기·검사표 공통) + 공급 경로 select 3곳 + 관리자 읽기 전용 칸, `data/brand-candidates.json`(78건: 등록 18·후보 52·보류 26)·`scripts/ops/brand-candidates.mjs`(+시험, pr-checks.yml 한 줄), 설계 `docs/design/brand-hall-expansion.md` v2.
- 검증 [직접 확인]: tsc, build, `npm test` 177/177, `brand-candidates.test.mjs`, 폐기용 PostgreSQL `check-postgres-migrations.sh`(적용 전 칸 없음 확인→UPDATE 8→local·production_check 통과, 공개 상태·위치 변화 없음).
- 후속(Lee 12-04 27업종 목록 수신): migration `20261203140000_brand_industry`(`job_brands.industry`, 27개 값 CHECK·기존 브랜드는 기존 분류와 같은 값=재분류 0, category 허용 목록 불변) + `src/data/brandIndustries.ts`(번호·ID·화면 분류 한 곳) + 후보 96건 업종 배정·`brand-candidates.mjs` 업종 규칙(제한=은행·금융, 화면 분류 없는 20업종·유아용품은 보류, 그 외 후보 52건은 진행). 검증 [직접 확인]: tsc, brand-candidates.test.mjs, 폐기용 PostgreSQL migration 검사 2건 통과. 남은 것: 보류 업종의 화면 묶음 방식 대표 결정(#1384).
## 2026-12-04 — #1031 02 V3 시안↔운영 앱 최종 차이 정리 (Claude, 앱 세션)
- 요청(Lee 12-04): 시안과 운영 화면을 글자·배치·간격·색까지 항목별 대조, 재사용으로 풀리는 것만 통합 PR 1·Preview 1·Approve 1회, DB·판정 기준 필요 항목은 구분, 완료된 운영 실증 반복 금지.
- 변경: `TabBar.tsx` 개인 탭 Gợi ý 아이콘 Star(시안), `CvScreen.tsx` 사진 칸을 `.app-upload` 점선 상자로(시안, #1337 재사용), `app-v3-compare.mjs`에 요소별 계산 스타일 대조·`FAKE_SESSION`(로컬 가짜 로그인) 추가, 정리표 `docs/design/app-v3-final-diff.md`(재사용 2·대표 결정 5·신규 기능/DB 1묶음·표본 차이).
- 검증 [직접 확인]: tsc, `npm run build`, `npm run test:app` 25/25, 로컬 프리뷰 나란히 대조(이력서 1단계·탭 바).
- 남은 문제: 대표 Preview 확인·Approve, 대표 결정 5건(문서 ②).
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
## 2026-12-03 — #1031 08~10 운영 E2E·11 Play 준비 (Claude, 앱 세션)
- 요청(Lee 12-03): 08~10 운영 실증을 기업 가입 없이 기존 E2E로, 11 남은 작업(심사용 계정·앱→웹 광고·데이터 보안·AAB 검증·체크리스트).
- 변경: #1357(운영 일회용 E2E에 비공개 시험 공고 등록·비노출·지원 거부·승인된 정리) 병합. `play-review-prep.yml`+`scripts/ops/play-review-accounts.mjs`·`web-ad-probe.mjs`(수동, 공고 생성 없음)·시험, `android-twa-build.yml` AAB 검증 단계(구조·manifest·targetSdk≥36·서명), protected-paths·CODEOWNERS·pr-checks 연결.
- 검증 [직접 확인]: 운영 E2E run 47056092564 전 단계 PASS·잔존 0 / 로컬 시험·secret-isolation·approval-scope 통과. 계정·광고 관찰·AAB 검증 단계는 병합 뒤 master 실행으로 확인.
- 남은 문제: 대표가 ops-keys에 PLAY_REVIEW_PASSWORD 입력 필요, Google 신원 확인 대기.
## 2026-12-01 — #1171 앱↔API 호출 계약·06 무비용 격리 복구 드릴(Claude)
- 요청(Lee 12-01): 02↔04 연결 계약의 실제 부족분만 보완, 06은 기존 서버·CI로 무비용 격리 복구 절차 확정(운영 DB 변경·개인정보 반출 금지).
- 변경: `blocks.ts`·`blocks.test.ts`(브라우저 코드의 /api 호출은 실제 api 함수가 있어야, 앱은 목록에 없는 서버 함수 직접 호출 금지), `scripts/ci/restore-drill.sh`(격리 DB 덤프→새 DB 복원→구조 지문·행 수 대조), `isolated-stack-e2e.yml`에 드릴 단계·경로 조건, blocks.md.
- 검증 [직접 확인]: blocks.test 통과(호출 5곳), 임시 위반 2종(앱 직접 호출·없는 함수) 검출, tsc. 드릴은 PR의 isolated-stack-e2e 실행으로 확인.
- 남은 문제: 운영 데이터 복원(Supabase 백업)은 대표 결정, 04·09·11은 B단계 조건 유지.
## 2026-12-01 Claude · #1171 B단계 2차(04·09 마지막 직접 쓰기)
- 변경: migration 20261201120000(판정 칸 입구 칸 확장)+시험, detail-fill·admin-users·ai-classify(lee-benefit-picks.mjs), blocks.ts 알려진 직접 쓰기 0.
- 검증: 폐기용 PG16 새 5개·기존 10개 경우, md5 JS=DB 확인, _admin-line-picks·_lee-benefit-picks 시험.
- 남은 문제: 대표 Approve·운영 적용 뒤 #1171 최종 판정표.

## 2026-12-01 Claude · #1171 B단계 판정 칸 쓰기 전환 1차(PR-B)
- 변경: business-type·job-repair·detail-read·job-inspect 보정 쓰기 → `job_judgment_write`, `blocks.ts`/`blocks.test.ts` 서버 쓰기 입구 규칙, 옛 운영 SQL 4개 삭제, PGlite 시험에 새 함수 적용.
- 검증: blocks.test·tsc·test:changed 170/170, ocr_inspect_republish·ocr_check_merge PGlite 통과.
- 남은 문제: 알려진 직접 쓰기 10곳, admin-users 복리후생 줄 고르기 R7 결함(대표 결정).

## 2026-12-01 Claude · #1171 B단계 판정 칸 쓰기 입구
- 요청: 04·05·09·11 DB 쓰기 경로 통합(기존 DB 함수 우선, DB 변경은 격리 검증·승인 절차).
- 변경: `supabase/migrations/20261201100000_job_judgment_write.sql`(판정 칸 단일 쓰기 함수) + setup/local/production_check 시험.
- 검증: 폐기용 PG16에서 9개 경우 통과(합치기·지우기·null 유지·칸 값·공개 중만·내용 해시·거부·빈 요청·공개 보호 트리거 유지·권한).
- 남은 문제: 적용 뒤 직접 쓰기 코드 전환(PR-B).

## 2026-12-01 — #1171 01 웹 쓰기 입구 마무리(Claude)
- 요청(Lee 12-01): 크롤링 완료를 기다리지 말고 실제 충돌 파일만 보류하며 블록화 계속.
- 변경: `JobsContext.deleteJob`을 `checkedLocalJobUpdate`로, `AdminDashboard` 공고 사진 올리기를 `uploadJobPhotos`로, `blocks.ts` `KNOWN_DIRECT_WRITERS` 비움, blocks.md 문구.
- 검증 [직접 확인]: 크롤링 세션 현재 파일(crawler/vieclam24h_login_probe 등)과 겹침 없음, tsc·build·test:changed·blocks.test 통과.
- 남은 문제: 공고 쓰기 공통 함수 파일이라 #1296 잠금 — 대표 현재 커밋 Approve로 병합.
## 2026-12-01 — #1171 블록 경계 강제(소유·방향·계약·쓰기 입구)·블록 단위 시험(Claude)
- 요청(Lee 12-01): 완료 판정 정정, 12블록 C1~C7 구조적 완료 기준으로 재판정·실제 구조화.
- 변경: `src/archtest/blocks.ts`(블록 소유 `blockOf`·`ALLOWED_DEPS`·`CONTRACTS`·쓰기 입구 규칙)+`blocks.test.ts`(자체 시험 포함), `scripts/run-tests.mjs --block=NN`, `src/lib/supportInquiries.ts`(웹 문의 화면 2곳 직접 쓰기 이전), `src/lib/applicationNotesStorage.ts`(앱 지원자 메모 직접 쓰기 이전 — 앱 화면 import는 그대로), blocks.md 인계 체크리스트.
- 검증 [직접 확인]: blocks.test 통과(소유 누락 0·방향/계약 위반 0·쓰기 예외 2곳은 잠금 대상), 12블록 `--block` 실행 전부 통과, test:changed 169/169, tsc·build. 되돌리기 드릴(#1301·#1302·#1314·#1315): 코드 충돌 0·tsc 통과·기능 시험 통과, 경계 시험이 되살아난 옛 의존을 잡음.
- 남은 문제: 공고 쓰기 경로 2곳·크롤링·처리·자동화 블록은 잠금 해제 뒤, DB 복구 시험 미실시.
## 2026-12-01 — #1171 상세요강 강조 로직 웹·앱 통합(Claude)
- 요청(Lee 12-01): `DetailRich.emphasize` 중복 제거, 기존 화면 유지·공통 로직만 통합, 필수 검사 뒤 Preview 승인 링크.
- 변경: `src/lib/detailRich.ts`에 `richEmphasis`(글머리 제거·이름표 분리·금액 조각) + 시험, `src/components/DetailRich.tsx`·`src/app/detail/DetailRich.tsx`는 클래스만 입혀 렌더(각자 jd2-rich·app-rich 그대로).
- 검증 [직접 확인]: 옛/새 렌더 HTML 18개 경우 동일, tsc·build, test:changed 168/168, detailRich·layers·boundary 시험 통과.
- 남은 문제: 앱 화면 파일이라 대표 Preview 확인·현재 커밋 Approve 뒤 병합.
## 2026-11-30 밤(3) — #1171 블록 경계 2차: 급여 해석 분리·상대 시간 통합(Claude)
- 요청(Lee 11-30): 12블록 실제 코드 전수 대조, 크롤링 보호 밖 개선 코드 즉시 수정·검사·병합.
- 변경: `src/lib/salaryParse.ts`(recommendStorage에서 급여 해석·급여순 묶기 그대로 이동, recommendStorage는 다시 내보냄), homeMapFilters·jobSearch가 salaryParse 사용, `src/lib/timeAgo.ts`+시험(웹 Community·CommunityPostDetail·NotificationBell·앱 communityView 4벌 통합), lib-roles.md 재생성, blocks.md 반영.
- 검증 [직접 확인]: tsc·build 통과, test:changed 168/168, salary-fill.test.mjs(옛 경로)·recommendStorage·homeMapFilters·jobSearchMenu·communityView·timeAgo·layers·boundary·mapParity 통과.
- 남은 문제: 앱 `.tsx` 중복(`DetailRich.emphasize`)·저장소 직접 접근(PostJob 등 잠금·앱 화면)은 승인·잠금 해제 뒤.