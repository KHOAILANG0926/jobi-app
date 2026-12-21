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

## 2026-12-21 — #1681 3단계: AMA 사무실 이름·다시 판정 답에 거절 장소·AI 직무 (Claude)
- 요청: 대표 "3단계에서 승인 없이 가능한 작업부터" — AMA 이름 대조에 'Văn phòng' 일반어, 다시 판정 결과에 거절된 Google 장소·AI 직무·근거(개인정보·번호 제외). RRD·DMX 약칭·현장 영업 기준은 그대로.
- 변경: `companyPlaceSearch.ts` 앞머리 일반어에 'van phong'(문구점 'văn phòng phẩm' 제외) · `autoLocationResolver.ts` 원래 성 밖 거절 근거에 장소 좌표 한 줄 · `auto-location-runtime.mjs locationTracePlace`가 거절 장소의 이름·주소·좌표 · `intake-runtime.mjs replayCheck` 답에만 google_place·occupation(6자리 이상 숫자 가림, 보류함 기록은 그대로) · `intake_manual.py` 실행 요약 두 줄.
- 검증: companyPlaceSearch·autoLocationResolver·_intake·auto-location-runtime·test_intake_manual 통과, tsc·build, test:changed 191/191, 승인 판정기(로컬 변경 목록) 자동.
- 후속(#1683 병합 뒤 다시 판정에서 발견): 실행 요약의 Google 장소 이름표 — 좌표가 있을 때만 '원래 성 밖이라 따르지 않은', 없으면 '판정 기록의'(채택된 장소에 '따르지 않은'이 붙던 결함).
- 남은 문제: 병합 뒤 같은 표본 다시 판정으로 성 경계(Facebook·site8)·직업분류(Zalo·Muaban) 원인 확인. RRD·DMX 약칭과 현장 영업 분류는 대표 결정.

## 2026-12-21 — 베트남 상용화 작업 그룹 #1681·이슈 1단계 정리·거짓 경보 수정 (Claude)
- 요청: 대표 상용화 범위·완료 조건 확정 → #1681 등록 → 1단계 이슈 분류(읽기만) → "권고대로 진행".
- 변경: 이슈 39건 닫음(거짓 경보 14·대체된 경보 13·해결 기록 4·#1508·#1681로 합침 6, 근거 댓글) · 작업 중 표시 6건 뗌 · 저녁 8시 보고(admin-location-evening-report) 다시 켬 · `deploy-success-pickup.sh` 작업 큐가 꺼져 있으면 부르지 않고 성공으로 끝냄(조회 실패도 부르지 않음) + 시험 `automerge-recovery.test.mjs` 4a.
- 검증: tsc·build 통과, automerge-recovery·work-group 시험 통과, 고치기 전 코드로 4a 실패 재현.
- 남은 문제: 등록 뒤 보충(job-ocr-check)은 2단계 시험 수집과 함께 켬. 작업 중 표시를 뗀 ai-task 이슈 6건은 작업 큐를 다시 켜면 다시 집힘.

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
