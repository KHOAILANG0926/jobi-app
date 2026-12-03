## 2026-12-03 — 덧대기 방지 보완: 검출 확대·복제 차단·크롤러 직접 쓰기 차단·검토 필요 구분 (Claude, 크롤링 세션)
- 요청(Lee 12-03): #1380 34건 검증 결과 기준 보완 6항 승인(파이썬·SQL 공고 번호 예외, 회사·직종·지역 예외, 엔진 복제, 크롤러 DB 직접 등록, 엔진 우회 점검, `.exec()` 오탐). 기존 blocks.test·policy-registry·check-pr-ready·approval-gate 재사용, 자동 판정 불가는 검토 필요로 구분.
- 변경: `policy-registry.mjs` 검출기 한 곳 확장(파이썬·번호 목록·SQL·워크플로, `isNameExceptionLine` — 변수 이름 또는 정책 자료 성 별칭·회사 표지 값) / `check-pr-ready.mjs` `copyProblems`(6줄·240자 연속 복제 차단, 짧은 함수 본문 복제 검토)·`nameExceptionNotes`·`engineBypassNotes`(검토 필요 경고·요약) / `decision-approval-gate.mjs` 회사·직종·지역 값 비교 → 대표 확인, `.exec(`·`$eval(` 오탐 제거 / `blocks.ts` REST 직접 쓰기(requests·httpx·axios·method=) / 결정 0008 ko·en 강제 표·자동 판정 불가 범위, P-PATCH gap.
- 검증 [직접 확인]: tsc, build, `npm test` 178/178, pr-checks 스크립트 시험 전부, 34건 재실행(차단·검토·통과표는 #1380 댓글), 최근 master 병합 60건 재생(새 검출 오탐 0, 실제 복제 1건 #1345).
- 남은 문제: 일반 변수 글자 비교(`v === 'SAIGON RETRO'`)·정규식 안 회사 이름·이름 규칙 밖 별도 판독 함수는 자동 판정 불가(검토 의견 담당). 시험 브랜치 2개 삭제는 대표.
## 2026-12-04 — 브랜드 채용관 업종 선택 영역 확대 PR-A: 27업종 + 유아용품 후보 표시 데이터층 (Claude, 앱 세션)
- 요청(Lee 12-04): 보류 20업종을 기존 채용관 업종 선택 영역에 추가, 디자인·레이아웃 유지, 공고 있는 업종만 자동 노출, PC웹·모바일웹·앱·관리자 동일 적용, 유아용품 추가 후보, #1384 기준 확대.
- 변경: `src/data/brandIndustries.ts` = 업종 ID·vi 글자·표시 순서의 단일 원본(기존 7분류 맨 앞, 새 업종은 대표 번호 순, 유아용품 28번 후보) / `brandDirectory`(타입·글자·`groupBrandsByCategory`가 이 목록을 읽음) / `brandRows`·`BrandsContext`(화면 묶음 = `industry ?? category`) / 관리자 `AdminBrands`·`adminOperations`(DB category 허용 7개만 선택·저장, 새 업종 브랜드는 업종 글자 표시·수정은 DB 변경 뒤) / `data/brand-candidates.json`(보류 category_pending 24건 → candidate, 유아용품 2건, category = 업종의 상위 묶음 family) / `brand-candidates.mjs`(새 업종도 DB 구조 변경 없이 등록 준비, 유아용품 같은 proposed 업종만 DB 변경 승인 전 준비 아님).
- 검증 [직접 확인]: tsc, build, `npm test` 178/178(새 `brandIndustryGrouping.test.ts` 포함), `brand-candidates.test.mjs`·점검 96건 오류 0. 화면 레이아웃·CSS 변경 0(데이터층만).
- 남은 문제: 새 업종 등록은 DB 구조 변경 불필요(category=상위 묶음, industry=업종). 유아용품(28번)만 업종 CHECK 확장 승인 필요. 공식 사이트 검증은 GitHub Actions 경로(컨테이너에서 외부 접속 불가).
## 2026-12-03 — 덧대기 관리 강제(결정 0008)·전수조사 #1380 묶음 1~4·크롤링 추출 정확도 수정 (Claude, 크롤링 세션)
- 요청(Lee 12-03): 덧대기 관리 최종 확정 지시(경로·메타데이터·승인), #1380 묶음 순차 누적, 크롤링·블록화 병행.
- 변경: #1381 결정 0008 + 정책 색인 `exceptions` 등록부·EX 번호 검사(check-pr-ready·policy-registry)·코드 예외 대표 승인(approval-gate) / #1382 성 중심 좌표 낡은 주석 정정+회귀 시험 / #1385 사이트 회사 칸 호칭+사람 이름(담당자)은 회사 아님(companyReader.isPersonName, precheckCompany).
- 검증 [직접 확인]: 세 PR 필수 검사 통과·병합, deploy-verify 47126740327·47130844856 success(#1385는 아래 운영 검사 링크).
- 남은 문제: #1380 C(성 목록 파이썬·TS 이중 관리, 모집지역 라벨 꼬리 2회 반복=방법 변경 대표 판단)·D(vieclam24h 로그인 시험 제거 — 고권한 환경·보호 경로라 대표 승인 필요). 저장 실행 2건·#1173 대표 대기.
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
