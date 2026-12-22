## 2026-12-22 — 메인 지도 위치 저장 방식 변경 #1691: 브라우저 저장 삭제, 로그인 계정에 지역 이름만 (Claude)
- 요청: 대표 "위치를 PC 브라우저 localStorage에 저장하면 안 됩니다. 로그인 사용자가 직접 고른 지역만 서버의 계정 설정에 저장, GPS 좌표는 저장·전송 금지, 비로그인은 기억 안 해도 됨".
- 변경: `user_profiles.map_region` 칸 하나 추가(`20261222120000_user_map_region.sql`, 숫자=좌표 거부, 본인 줄만). PC·모바일 웹 지도가 `useAccountMapRegion.ts`로 저장·복원. 예전부터 있던 지도 화면 자리 저장(`vgb:map-r1:viewport`)도 같은 이유로 삭제 — 같은 방문 안에서만 메모리로 유지. 핀 검사기는 주소 `?map=위도,경도,확대`로 자리를 엶. 개인정보처리방침에 한 문장 추가.
- user_metadata를 안 쓴 이유: 로그인 세션 사본이 localStorage에 남아 지역 이름이 같이 저장됨.
- 검증: tsc·build·npm test 193/193, 모바일 홈 검사(PC·모바일 × 로그인·비로그인: 저장소에 위치 없음, GPS 미전송, 복원), 격리 핀 검사, 실제 PostgreSQL에서 migration·권한 시험.
- 남은 문제: 대표 승인 → 병합 → migration 적용 → 운영 확인. 예전 방문자의 브라우저에 이미 남은 값은 읽지 않지만 지우지도 않음.

## 2026-12-22 — PC 메인 지도 시안 배치 #1691: master 충돌·모바일 홈 검사 정리 (Claude)
- 요청: 대표 "이거 왜 그대로지?"(승인한 #1691이 운영에 안 보임) → "진행".
- 원인: 승인 전에 #1692가 병합돼 `test-desktop-baseline.mjs` 기록 줄이 충돌. #1696이 검사기 4개를 새 화면에 맞췄지만 `test-mobile-home.mjs`의 PC 폭 확인은 빠짐.
- 변경: 충돌은 양쪽 줄 유지. `scripts/test-mobile-home.mjs` — PC 폭은 위쪽 필터 한 줄·목록 40%/지도 60%·위치 선택 확인, 새로고침 뒤 위치 기억 확인 추가. 화면은 PC 지도 목록의 공고 그림만 84×70 → 70×70(`index.css`, 모든 공고 카드 그림 70×70 검사 기준).
- 검증: tsc·build·npm test 193개, 모바일 홈·WebGL 없음·메뉴·카드·머리·반경·기준값 검사 통과(로컬).
- 남은 문제: 대표 재승인 뒤 병합·운영 확인. `map-pin-fit-check`(수동 검사)는 로컬에서 시간 초과(지도 타일 접속이 막힌 환경) — 미확인.
## 2026-12-20 — 관리자 중복 의심·처리 필요 화면 미번역 정리 (Claude)
- 요청: 대표 캡처(중복 의심 버튼 3개·상태 배지·사유 혼용) + 같은 화면 미번역·혼용 전수 점검.
- 변경: `src/data/i18n/ko.ts`·`en.ts` 누락 키 44개 추가(중복 의심 버튼·배지·사유 4종·처리 결과 4종, 저장된 선택 목록, 처리 필요 화면 구역·상태), 안 쓰는 옛 키 4개 삭제 · `AdminLinePicks.tsx` 사유 글자와 덧붙임(':코드')을 따로 그림, 공고 제목·원문 줄 translate="no" · `AdminJobs.tsx` 제목·회사 translate="no".
- 검증: tsc·build 통과, i18nLookup 시험 통과, 두 파일 문구 사전 대조 스크립트 누락 0(따옴표 안 조각 1건 제외).
- 추가 전수 대조: 혼용된 사유·관리자 판정 문구를 베트남어 원문으로 정리하고, 펼쳐보기 패널의 제목·회사·OCR·상세요강에 `translate="no"`를 보강. R7 상태 문구·저장 선택 꼬리표 사전 키 추가. 실제 브라우저 확인은 관리자 페이지 로그인 세션 부재로 미완료.

- 추가(대표 졸리비 중복 의심 지적): 사유 `job_unclear`·`location_unclear`·`job_and_location_unclear` 문구를 판정 뜻대로(같은 직무/지점인지 확인 못 함), 중복 카드에 두 공고의 모집 직무(코드+원문 직무 이름)·대표 코드와 실제 이유(한쪽 직무 목록 없음 / 코드 앞 3자리만 같음) 표시 — `api/_lib/admin-users.js`·`AdminLinePicks.tsx`·`api/_admin-duplicates.test.ts`, 판정(DB 함수)은 그대로. 빠졌던 `Khớp`·`Không khớp` 사전 키 복원.

## 2026-12-22 — 지도 운영 검사기: 막힌 설명 칸 대신 공개 글 함수로 읽기 (Claude, #1701)
- 요청: 대표 "#1692 운영 적용·배포·노출 차단 확인".
- 확인: migration은 적용됐고 운영 점검은 #1698 뒤 통과. deploy-verify는 #1698에서 지도·메뉴 검사를 건너뛰어 성공했고, #1700에서 처음 돌아 `permission denied for table local_jobs`로 실패.
- 변경: `scripts/ops/map-summary-check.mjs` — 공개 공고의 설명을 `public_job_texts`로 읽음(판정 기준은 그대로). 같은 PR에 고용주 화면 가입 시험 추가(`isolated-stack-e2e.mjs` S1~S4, #1681).
- 검증: tsc·build. 비로그인 열쇠로 운영에 실행해 공개 공고 56건의 원본·메인·상세 핀이 모두 일치(통과). `public-contact-check.mjs` 운영 실행 번호 0건.
- 남은 문제: 시험 브라우저는 `tel:` 이동 몇 초 뒤의 첫 클릭을 삼켜 연락처 검사의 Zalo 항목이 가끔 거짓 실패함(우리 코드 없는 빈 페이지에서도 재현, Zalo 단독 클릭은 정상).

## 2026-12-22 — 공개 응답 연락처 노출 차단(중대 장애, Claude, #1692)
- 요청: 대표 "페이지 소스·API 응답에서 전화·Zalo·담당자·번호 든 원문이 나오지 않게, 화면에서만 숨기지 말고, 버튼을 누른 뒤에만 연락, 관리자 화면 유지, 시험 전 배포 금지".
- 확인: 운영 공개 공고 56건 전부 번호 노출(전화 56·Zalo 9·담당자 9·설명 54), 번역 표에 담당자 8건, 로그인만 하면 같은 칸을 읽을 수 있었음.
- 변경: migration `20261221160000_public_contact_hide.sql`(anon·authenticated 칸 조회 회수, 함수 4개) · `JobContactLink`(웹·앱 전화·Zalo 단추, 누를 때 한 건) · 본인·관리자 읽기는 `withPrivateFields` · 번역 짝은 함수로 · 등록 직후 화면은 방금 올린 값 사용.
- 함께 고침: 휴대폰 웹 상세의 전화·Zalo 막대가 아래 메뉴에 완전히 가려 누를 수 없던 것(운영 확인) → 메뉴 바로 위로(`homeDiscovery.css` 한 줄).
- 검증: 운영 공개 공고 56건 원문을 시험 DB에 넣어 번호·담당자 0건, 연락 줄 말고는 글자 그대로. npm test·tsc·build·pglite. 격리 실제 스택 `public-contact-e2e.mjs`.
- 남은 문제: 연락 함수는 공고 번호를 차례로 불러 한 건씩 모을 수 있음(버튼이 있는 한 완전히 막을 수 없음, 횟수 제한은 없음). 포스터 사진 속 번호는 범위 밖.

## 2026-12-21 — 관리자 고르기 E2E: 이미지 대조 작업이 꺼져 있으면 상세 반영만 건너뜀 (Claude)
- 요청: 대표 "이미지 대조 자동 작업은 다시 켜지 말고, 꺼져 있으면 상세 반영 확인만 건너뛰고 저장 검사는 계속, 켜져 있으면 기존 검사도 수행".
- 변경: `scripts/ops/admin-line-pick-detail.mjs`(작업 상태 조회·상세 반영 확인), `admin-line-pick-e2e.mjs`의 확인 반복문을 옮김. 상태를 읽지 못하면 건너뛰지 않는다. 워크플로·권한 변경 없음.
- 검증: `api/_admin-line-pick-detail.test.ts`(꺼짐·켜짐·모름). 병합 뒤 운영 E2E 실행으로 꺼짐 상태 확인.
- 후속(#1694 병합 뒤 운영 실행에서 발견): 앞 단계 실패에 가려져 있던 '원문 자동 채우기'가 관리자 화면 정리(#1645) 뒤 옛 위치에서 양식을 찾아 실패 → '직접 등록' 구역을 먼저 누르게 고침.
- 남은 문제: 작업이 꺼진 동안 관리자 선택은 저장되지만 상세에는 자동 반영되지 않음.

## 2026-12-21 — AMA 사무실 이름 대조 되돌림 (Claude, #1681 3단계)
- 요청: 대표 "되돌려" — #1683의 'Văn phòng' 일반어 처리만. 다시 판정 답의 거절 장소·AI 직무 기록은 그대로.
- 변경: `companyPlaceSearch.ts` GENERIC_HEAD에서 'van phong' 뺌, 시험을 '사무실을 근무지로 잡지 않음'으로 바꿈.
- 검증: npm test·tsc·build. Chợ Tốt 보관 원문 무저장 재판정은 Google 한도 회복을 확인한 뒤에만(대표 2026-12-21).
- 남은 문제: 없음(두 공장 공고는 예전처럼 위치 못 찾음).

## 2026-12-21 — 다시 판정에서 고른 원문만·지도 한도 안 풀리면 멈춤 (Claude, #1681)
- 요청: 대표 "Chợ Tốt은 Google 429가 풀린 것을 확인한 뒤 미확인 12~13건만 같은 표본으로 무저장 재판정, 안 풀렸으면 추가 호출 말 것".
- 변경: `crawler/intake_manual.py` 입력 `replay_source`에 `chotot@3,5,7-15`(이전 보고의 원문 번호) — 고른 원문만 다시 판정, 고른 원문이 지도 한도(google_quota·provider_quota)로 보류되면 나머지는 부르지 않고 멈춘 줄을 남김. 워크플로·받는 곳은 그대로.
- 검증: test_intake_manual 통과(고른 번호·잘못된 번호·한도 멈춤).
- 남은 문제: 병합 뒤 Chợ Tốt 미확인 원문만 실행.

## 2026-12-21 — #1681 3단계 대표 결정: 2025 통합 성·같은 이름 여러 곳 보류·직업분류 판정 불일치 (Claude)
- 요청: 대표 결정 — 새 박닌으로 통합된 옛 박장 지역도 박닌 안, 같은 이름 장소 여러 곳은 자동 확정 말고 보류 / 직업분류는 공식 코드로만, 대분류 3 제외 유지·5·9 그대로, 같은 원문이 실행마다 다른 코드면 판정 불일치로 기록.
- 변경: `administrativeArea.originalProvincesFor` — 원문에 합쳐 들어온 옛 성의 동·군 이름이 있을 때만 그 옛 성 땅 포함(공식 대응표에서 만든 `src/data/vnMergedWards.ts`, 생성 `scripts/data/gen-merged-wards.mjs`, 성 이름만이면 안 넓힘 — OK MOKCHANG 다른 지점 방지) · `intakeEngine` 같은 이름 여러 곳 → 판단 보류 `location_ambiguous`, 지난 판정과 대분류가 다르면 `occupation_inconsistent`(review, 자동 재판정 없음) · 다시 판정은 저장 공고와 대분류 비교 · CLAUDE.md·RULES_CORE·정책 색인.
- 검증: administrativeArea·intakeEngine·_intake·_intake-store·test_intake_manual 통과, tsc·build, test:changed 191/191.
- 남은 문제: 판단 보류 줄을 관리자가 골라 확정하는 화면은 없음(보류함 줄만 남음). 처음 들어온 글은 비교할 지난 판정이 없어 불일치 검사 없음. CLAUDE.md 변경이라 대표 Approve.

## 2026-12-21 — 성 밖 Google 후보 뒤 VietMap·Goong 이어 찾기 · 번지 뒤 쉼표 주소 (Claude, #1681 3단계)
- 요청: 대표 "OK MOKCHANG과 Yakult 오류 수정 2건 바로 진행. DMX·AMA·RRD·직업분류 기준은 건드리지 말 것".
- 변경: `autoLocationResolver.ts` 원래 성 안 검사를 끝의 한 번에서 단계마다 같은 검사 하나(`inside`)로 옮김 — 성 밖이면 그 단계 '못 찾음'으로 다음 검색어·VietMap·Goong 진행(기존 규정 그대로) · `addressParse.joinHouseNumber` 번지 뒤 쉼표 처리 한 곳, `companyPlaceSearch`의 따로 있던 쉼표 처리는 지움.
- 검증: 원문 두 사례 시험이 수정 전 코드로 실패·수정 뒤 통과, npm test 191/191, tsc·build.
- 남은 문제: 병합 뒤 Facebook·CareerLink 보관 원문 무저장 재판정으로 전후 비교.
