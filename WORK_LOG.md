## 2026-12-01 — #1171 앱↔API 호출 계약·06 무비용 격리 복구 드릴(Claude)
- 요청(Lee 12-01): 02↔04 연결 계약의 실제 부족분만 보완, 06은 기존 서버·CI로 무비용 격리 복구 절차 확정(운영 DB 변경·개인정보 반출 금지).
- 변경: `blocks.ts`·`blocks.test.ts`(브라우저 코드의 /api 호출은 실제 api 함수가 있어야, 앱은 목록에 없는 서버 함수 직접 호출 금지), `scripts/ci/restore-drill.sh`(격리 DB 덤프→새 DB 복원→구조 지문·행 수 대조), `isolated-stack-e2e.yml`에 드릴 단계·경로 조건, blocks.md.
- 검증 [직접 확인]: blocks.test 통과(호출 5곳), 임시 위반 2종(앱 직접 호출·없는 함수) 검출, tsc. 드릴은 PR의 isolated-stack-e2e 실행으로 확인.
- 남은 문제: 운영 데이터 복원(Supabase 백업)은 대표 결정, 04·09·11은 B단계 조건 유지.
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
## 2026-11-30 밤(2) — #1171 B0 확인 기록·운영 구조 대조(Claude)
- 요청(Lee 11-30): 대표 확인 백업 결과와 ops-run-sql 2건을 기존 기준선과 대조, B0 충족 판정, #1307 확인.
- 변경: `docs/architecture/blocks.md` 기준선 절에 B0 확인·판정 기록, HANDOFF 대기 줄 갱신(문서만).
- 검증 [직접 확인]: run 46480258497·46480276904 입력이 각각 schema-catalog-read·schema-function-lines-read, 11-26 지문 대비 운영에만 0(추가·변경은 11-27~11-30 migration으로 설명), 격리 대조 run 46481223124에서 새 이탈 0. #1307 deploy-verify 통과.
- 남은 문제: PITR 없음·복구 시험 없음(데이터 변경 때 추가 조건), 크롤링 개선 진행 중이라 보호 잠금 유지.
## 2026-11-30 밤 — #1171 블록화 규격서를 확정 결정에 맞춤(Claude)
- 요청(Lee 11-30 후속 지시): blocks.md와 기존 합의의 불일치 수정, B0·구조 지문 확인 경로 조사, 크롤링 완료 여부 확인.
- 변경: `docs/architecture/blocks.md`(06 FK 표기를 확정 결정대로 3표 재검토·알림 CASCADE 비대상, 소유 원칙 절 추가, B단계를 '확정 실행 항목이 아님·착수 조건 충족 시 개별 검토'로 정정), HANDOFF.
- 검증 [직접 확인]: 문서 변경만. ops-run-sql 최근 12회에 schema-catalog-read 없음(마지막 지문 11-26), ops-run-sql·isolated-stack은 Lee 계정 수동 실행 전용(코드의 actor 조건).
- 남은 문제: B0(Supabase 백업/PITR 확인)·구조 지문 재확인은 대표 조치. 크롤링 개선은 #1173(Draft)·#1306 열려 있어 미완료 — 보호 경로 변경 없음.
## 2026-11-30 — #1171 블록화 착수: 규격서·지도 타입·한국 경계(Claude)
- 요청(Lee 11-30): 12블록 관리 규격서, 지도 타입 역방향 의존 제거, 한국 경계 정리, 읽기 전용 기준선. 크롤링 보호 경로는 변경 금지.
- 변경: `docs/architecture/blocks.md` 신규, `src/types/homeMap.ts` 신규(MapPoint·HomeMapViewport), `HomeMapTypes.ts` 재수출, `mapR1.ts` import, `layers.test.ts` KNOWN 1건 삭제, `koreaJobFormat.koreaMapView`+시험, `KoreaJobDetail.tsx`가 jobCoords 대신 사용. 이전 HANDOFF 상단(#1268 P-BRANCH 크롤러 중복·격리 스냅샷)은 git 이력에 있다.
- 검증 [직접 확인]: tsc, layers·boundary·mapParity·koreaJobFormat 시험 통과. #1296 병합 후 운영 approval-gate 차단·통과·비제한·해제 라벨 시험(#1298·#1299·#1300).
- 남은 문제: #1298 Approve 해제 시험(대표), 운영 구조 지문·B0(대표), B단계는 크롤링 개선 완료 뒤.
## 2026-11-29 — #1171 A단계 설계 완료·B단계 착수 조건 기록(Claude)
- 요청(Lee 11-29): 직접 UPDATE·migration 불일치 읽기 전용 판정, FK 재검토 기준, B단계 착수 조건 기록.
- 변경: 코드·DB·권한·FK 변경 없음. #1171 댓글 3개(마감 보완·착수 조건·함수 본문 차이 반영)와 이 두 문서만.
- 검증 [직접 확인]: 운영 지문(11-26)·격리 대조 run 46115985352·저장소 migration 대조, 실제 결함 0건, 함수 본문 5건은 주석 차이.
- 남은 문제: 운영 최신 구조 지문·함수 본문 5건은 대표의 `ops-run-sql` 2회 실행 뒤 대조.
## 2026-11-28 밤(추가) — 운영 설정 확인 마무리·#1172·#1177 병합(Claude)
- 요청(Lee 11-28): Google 키 보안 검증 마무리, #1172 큐 종료·#1177 이미지 최적화 충돌 해결 후 병합·운영 검증.
- 변경: #1172(Closes 지시 한 줄) 병합, #1177(카드 썸네일 작은 사본) master 병합 충돌(test-jobcard-integrity.mjs 두 검사 모두 유지) 해결·병합, `read-write-boundary-check.sql` 기대 트리거 11→10 정정.
- 검증 [직접 확인]: 운영 번들 109개 Google 키 0건, business-search-compare 2건(run 46160905370·46160998861) 서버 키 오류 0, #1172·#1177 필수 검사·deploy-verify 통과.
- 남은 문제: 대표 = Google Play 승인·#1173 결정·`jobi-ops` 확인. 외부 = 실제 공고 원문·수집원 후보·신규 사진·실제 기업 공고.
