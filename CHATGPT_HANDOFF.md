# HANDOFF — 2026-12-01 (Claude) · #1171 JOBI 블록화 B단계
## 현재 작업
- #1171 블록화(12블록·4계층): 규격서 `docs/architecture/blocks.md` 등록, 지도 타입 역방향 의존 제거(`src/types/homeMap.ts`), 한국 상세 지도를 한국 영역(`koreaJobFormat.koreaMapView`)으로 분리(예전엔 베트남 전용 함수가 한국 좌표를 항상 버려 좌표 있는 공고 상세에서 오류 가능).
- 크롤링 우선: #1296 병합(approval-gate가 블록화 PR의 `crawler/`·`scripts/ocr|ops/`·`supabase/migrations/`·`.github/workflows/`·공고 공통 쓰기 변경 차단). **해제됨**: 대표 12-02 지시로 #1171에 `crawl-lock-released` 라벨 추가(2026-12-02T01:18Z, 잠금 코드는 삭제·원복 없이 유지) — 해제 뒤 #1327 판정에 잠금 사유 없이 일반 승인 흐름(approval-gate: 워크플로 트리거 변경 → Lee Approve)만 남음 [직접 확인]. 검증용 #1298~#1300·#1326은 병합하지 않고 종료(#1326: `checks`가 앱→웹·공고 표 경계 위반을 막음 확인). 블록 경계·연결 계약·쓰기 입구 단일화는 그대로. 앱 개발 체크리스트 01~12 통합 진행표 = #1031 본문(12-02).
- #1171 블록 경계 2차: 급여 해석을 `src/lib/salaryParse.ts`로 분리(08↔10), 상대 시간 4벌을 `src/lib/timeAgo.ts`로 통합. 남은 후보(앱 `.tsx`·잠금 경로)는 #1171 기록.
- #1171 상세요강 강조 로직(웹·앱 `DetailRich.emphasize`)을 `lib/detailRich.richEmphasis` 하나로 통합 — 화면 HTML 동일(18개 경우 대조), 앱 화면 파일이라 대표 Preview Approve 대상.
- #1171 구조적 완료 작업: 12블록 소유·허용 방향·연결 계약·쓰기 입구를 `src/archtest/blocks.ts`+`blocks.test.ts`로 강제, `run-tests.mjs --block=NN`, 문의·지원자 메모 쓰기를 10 데이터 모듈로. 블록별 C1~C7 판정은 #1171.
- #1171 01 웹 쓰기 입구: 공고 내리기·관리자 사진 올리기를 기존 공통 쓰기 함수로 — 브라우저 코드의 표 직접 쓰기 예외 0.
- #1171 앱↔서버 API 호출 계약(blocks.test)·06 무비용 격리 복구 드릴(isolated-stack-e2e + scripts/ci/restore-drill.sh).
- #1171 B단계(대표 12-01 지시): 판정 칸(ocr_check·ocr_text·admin_hidden·검사 공개 여부) 쓰기 입구 `public.job_judgment_write` migration(20261201100000) — 새 표·트리거·권한 완화 없음, service_role만. PR-B(#1323): 판정 기록 4곳·기계 배정 3곳(회사 코드·대표 사진·AI 복리후생)·수집기 숨김 2곳을 이 함수로, `blocks.test` 서버·도구 쓰기 입구 규칙(`serverJobWriters`), 안 쓰는 직접 쓰기 도구 삭제(옛 운영 SQL 4·reclassify_db·조사 SQL 2). 남은 직접 쓰기 = detail-fill(원문 없는 공고 상세요강 입구 결정)·admin-users(R7 결함, 대표 결정).
- #1171 B단계 2차: 판정 칸 입구 확장(20261201120000: description·hours·shift_type·rotating_shifts·benefit_tags), detail-fill 전환, 관리자 복리후생 선택은 job_ai_suggestions 기록 → ai-classify(lee-benefit-picks.mjs) 반영(R7 그대로). 남은 서버·도구 직접 쓰기 = 워크플로가 실행하지 않는 수동·1회용 도구 2곳(reclassify_node.mjs·bn_apply_chotot_rest.py, 12-01 시험 보완으로 찾음, 크롤링 보호 경로라 코드 그대로).
- #1171 수동 블록 단독 시험 `.github/workflows/block-test.yml`(Actions 화면 버튼, 블록 번호 선택, `run-tests.mjs --block=NN` 그대로). 필수 검사 아님.
- 12-02(Claude, 앱 세션): #1327 병합·블록 02 단독 시험 초록불(run 46804180494). 30분 처리 파이프라인 조사 — 이미 즉시 구조(DB 신호 30초 디바운스+`workflow_run`+봇 병합 뒤 호출, 30분은 예비). `ai-classify.mjs:70` 문법 오류(#1324 유입, 12-01 07:48Z~)를 #1331로 수정·기존 정적 시험(`api/_workflow-ts-import-register.test.ts`)에 `node --check` 추가, 병합 직후 운영 실행 46818615017에서 AI 판정 단계 복구 확인. 승인 직후 병합 6분 대기→1분(승인·커밋 3분 안 approval-gate 대기만, 60분 상한·병합 직전 재검증 불변)과 이미지 목록(`manifest.json`) 변경 병합 직후 배정 시작(`job-ocr-check` push.paths)은 #1333(대표 Approve 대기). 2분 간격 에코 실행(전체 호출의 약 절반)은 파이프라인이 감시 칸 `active`를 쓰는 탓(`job-inspect-write.mjs:8`·`ocr-check-write.mjs:16`)이고 처리량 0·비용 0이라 제거하지 않음 — 제거하려면 DB 트리거 함수 본문 교체+파이프라인 DB 역할 확인(`ops-run-sql` 읽기)이 필요해 안전 근거 부족.
- 12-03(Claude, 앱 세션): 운영 일회용 E2E에 비공개 시험 공고 등록·비노출·지원 거부 + 승인된 정리 절차 병합(#1357)·운영 실행 통과(run 47056092564, 잔존 0). 지원 성공·기업 접수·대화·면접은 공개 공고가 있어야 해 격리 E2E(run 47047502378)가 담당. 개인정보처리방침 보완 #1353, 승인 검사 장애 fallback #1351(approval-checks가 `PR 검사` workflow_run으로도 생성). 11 Play: 수동 워크플로 `play-review-prep.yml`(accounts·ads·store), AAB 빌드 검증 단계(targetSdk≥36·서명·manifest) 병합(#1359) — 심사용 계정 2개 생성·실제 로그인 검증 완료(run 47060401811), AAB 검증 완료(47058883374, 만료 12-17). 광고 관찰 결과 앱→웹 6곳에 AdSense 광고가 떠 대표가 B안 결정(12-04): 앱의 웹 링크는 `src/app/webLink.ts appWebHref`로 `?src=app`을 붙이고 `index.html` 광고 로더가 앱 세션이면 AdSense 스크립트를 불러오지 않음(일반 웹 광고 유지, `src/app/webLink.test.ts`·`scripts/ops/web-ad-probe.mjs`). 스토어 스크린샷·1024×500 홍보 이미지는 `play-review-prep.yml step=store`(`play-store-assets.mjs`).
- 12-04(Claude, 앱 세션): #1364 병합·배포 뒤 운영 광고 검증 통과(run 47070760586: 앱 링크 13곳 광고 흔적 0·일반 웹 대조 3곳 광고 유지). 스토어 이미지 run 47070773627은 지도 화면만 '머리 줄 없음'으로 실패 — 전체화면 지도의 상단 검색줄을 머리로 인식하게 `app-structure.mjs` 보완(앱 결함 아님). 출시 전 점검: 오프라인 안내 화면(`public/offline.html`·`sw.js` 오프라인 200, TWA 품질 기준)·앱 입구 서비스 워커 등록·`AppErrorBoundary`(빈 화면 방지)·`scripts/ops/app-resilience-check.mjs`+`play-review-prep.yml step=final`.
- 12-04(Claude, 앱 세션, 2차): #1031 01·02·03 운영 실증 완료 — 운영 E2E 47087972177 success(신규 기기 이력서 동기화·마법사 비공개 제출·지도 핀·정리 잔존 0; 첫 실행의 정리 결함은 #1372로 수정), V3 글자 대조 `play-review-prep.yml step=v3` 47087977049(13화면 일치 5·차이 8·오류 0, 신규 기능 차이는 대표 결정). Play Console 입력 표는 #1031 댓글 7374820985. 대표 잔여: Google 신원·Console 입력·실기기·테스터·V3 차이 결정.
- 12-04(Claude, 앱 세션, 3차): 브랜드 채용관 확대 구현 준비 — `job_brands.apply_logo_to_jobs`(새 브랜드는 공고 대표 이미지 불변, 기존 domain 브랜드 true)·`data/brand-candidates.json` 78건·`scripts/ops/brand-candidates.mjs` 점검/등록 SQL 초안(설계 `docs/design/brand-hall-expansion.md` v2). 27업종 목록 수신·반영(`job_brands.industry`·`src/data/brandIndustries.ts`·후보 업종 배정, 기존 7분류 재분류 0). 보류 업종의 화면 묶음 방식은 대표 결정(#1384).
## 다음 할 일 3개
1. (실행 가능) 출시 전 점검 PR 병합·배포 뒤: `play-review-prep.yml step=final`(운영 점검, 로그인 유지 포함)·`step=store`(지도 화면 재생성) 실행 → 결과를 #1031 11 행에 반영, 광고 '아니요'·데이터 보안 답변 확정 기록.
2. (실행 가능) 크롤링은 별도 세션이 맡음 — 보호 경로 후보(미사용 크롤러 CLI 삭제·판정 칸 쓰기 정리)는 같은 파일 충돌이 실제로 있을 때만 순서 조정, 필요하면 #1171 범위·선행조건대로 기존 ai-task 큐로 올린다.
3. (실행 가능) blocks.md가 확정 결정(7241197108·7250344307·7250377386)과 어긋나지 않게 유지.
- 대기: 대표 = 브랜드 채용관 구현 PR #1383 Approve(DB 구조 2건)·보류 업종 화면 묶음 방식 결정(#1384) / 대표 = #1333 Approve / 운영 앱 화면 확인(02)·사진 공급과 `all_jobs` 승인·`dich_vu` 카페 후보 규칙 결정(06)·Google 개발자 신원 확인(11, AAB 만료 12-12 07:47 UTC). 한국 일자리 신규 설계는 별도 세션, 크롤링은 크롤링 세션. 외부 = 실제 기업 공개 공고(08~10 운영 실증). B단계는 확정 실행 항목이 아니라 착수 조건 충족 시 개별 검토.
## 필수 규칙
- CLAUDE.md 「지점별 독립 공고」「위치 확인 우선순위」「운영 DB 직접 접근 금지」 그대로. 블록화 PR 제목·본문에 #1171 명시, 강제 차단을 우회·해제하지 않는다.

## (이전 스냅샷 — 참고)
## 1. 현재 상태
- 11-28(Claude): 앱 /app 운영 E2E 확인(#1031 (2)~(5) 닫음: 기업 로그인→/app/biz·탭 4개·구직자 차단·웹/앱 지도 일치 시험·한국 일자리 칸·상세 하단 고정 바) / 웹 휴대폰 가로 넘침 #1208(+ 운영 검사 #1209) / 격리 스택 U0 간헐 실패 원인 제거 #1201 / 기업 계정 구직 지원 차단 #1202(운영 적용·production_check 통과) / 위치 못 찾은 이유 구분 #1210.
- 이미지: 시스템 개발 종료. `scripts/images/register-images.mjs`(CSV 또는 `<직무>_<환경>_번호` 파일 이름) + `image-register.yml`(ZIP 주소 입력 → 등록 → 기존 게시 단계 이미지 모드로 PR → 필수 검사 → 봇 병합 → 30분 배정). 중립 기본 이미지·AI 표시(#1198) 적용. 신규 사진 묶음 실제 유입 실증만 남음.
- Android: 업로드 키는 ops-keys에 저장, AAB 빌드·서명 검증 완료(run 46122665160, 아티팩트 만료 2026-12-12 07:47 UTC — 만료 시 `android-twa-build.yml` 재실행). Google 신원 확인 승인 대기 → 그 뒤 Play 앱 생성·AAB 업로드·서명 지문→assetlinks.json·실기기 시험.
- 크롤링: 검증된 단건 후보 0건(Vieclam24h 3회 30/30 연락처 없음, Facebook 보류, Muaban 로그인 필요, Chợ Tốt는 현재 접근 환경·공개 연락처 기준에서 부적합 기록 — 11-29 VPS 읽기 시험 5건 모두 본문 번호 없음·phone 칸 가려짐, 웹 화면 403, 실행 46272173041; 123job·Indeed·bacninhwork도 연락처 확보 0곳). Foster 보류 원인 중 이름 비교(`Điện Tử` 앞머리)는 공통 함수에서 수정. Foster는 Google 후보 1곳(Foster Electric)이 번지·공단 불일치(`park_mismatch`)로 탈락 — 11-23 정책(Google 같은 이름 1곳 추가 검증 없이 채택)과 구현 불일치를 공통 `pickCompanyPlace`에서 바로잡음(#701). 정기 저장 중단 유지(#1173 Draft), 보류함 15건(registered 7·rejected 8·unfound 15)은 저장 재개 때 자동 재확인. #1207 프로브는 회사 이름을 아는 1건 확인용.
- 설계: #1171 A단계 종결(최종 설계안 댓글 7237415156 + 대표 결정 3건 기록 댓글 7241197108: 공통 규격 소유=데이터 관리 영역·서비스 필수 CI 통과 / `jobi-ops`=레거시·보조, 현행 운영은 `jobi-app` 단일화 / 백업·PITR 확인은 B단계 착수 직전 필수) — B단계(스키마·역할·FK·키 재배치)는 미구현·별도 승인. 잔여 체크리스트 최신 = #701 댓글 7240572804.
- 운영 DB 권한·구조 일부는 저장소로 확인 불가(미확인 목록은 #1171 설계안 9절).
- 11-28 밤 추가(Claude): Google 키 설정·서버 위치 검색 시험 완료(#701 댓글 7241649459, 운영 번들 Google 키 0건) / #1172(큐 PR 병합 시 이슈 자동 종료) 병합·운영 검사 통과 / #1177(카드 썸네일 작은 사본, 전송량 −95%) 병합·운영 검사 통과 / 큐 종료 실증은 #1218(큐가 '바꾼 파일 없음'으로 끝나 직접 PR로 처리)에서 확인.
- 11-29(Claude): #1171 A단계 설계 완료(마감 보완 댓글 7250344307, 착수 조건 기록 7250377386, 함수 본문 차이 반영 7250387446). 직접 UPDATE·migration 불일치 실제 결함 0건. B단계 착수 조건 = 독립 운영·인계 필요 / 영역 결합으로 실제 장애·배포 충돌 / 권한·무결성 실제 결함 중 하나 이상(검토 개시 조건일 뿐, 분리 작업은 대표 승인 뒤). FK는 유지, 재검토 대상은 applications·message_threads·interviews → local_jobs 3건뿐(B5의 FK 제거 전제 폐기).
- 11-29(Claude, 일괄 승인 개발): 큐 `ai-task` #1223 앱 브랜드 상세(#1228 병합)·#1224 인기 지역(#1231)·#1227 Muaban·Chợ Tốt 수집기(#1229, 대표 Approve 대기)·#1225 인기 검색어·#1226 지원자 메모(DB 구조 변경, 착수 대기). 이미지 등록 #1222 병합(이후 이미지 작업은 다른 창). S-11 실증: #1228 병합 직후 #1223이 봇(#1220)으로 자동 종료됨 [직접 확인]. 큐가 만든 PR은 이 파일을 작업 메모로 덮어쓰므로 병합 전에 이 스냅샷을 되살린다.
- 11-29(Claude): 큐 #1225 인기 검색어 집계(PR #1232, 새 표 2개+함수 2개, DB 구조 변경 — 대표 Approve 대상, migration 경로 `20261129000000_search_term_counts`).
- 11-29(Claude): 큐 #1226 기업 앱 지원자 메모 — 새 표 `application_notes`(RLS: 해당 지원서의 기업 본인만)·앱 지원자 화면 메모 편집·격리 스택 E2E R1~R3. 큐가 못 옮긴 migration 부분은 사람 세션에서 구현(큐 PR #1234는 메모만 있어 이 PR로 대체).
- 11-29(Claude, 이슈 #1269 P-CONTACT-HOLD): Vieclam24h(TopCV) 수집이 정책 review 판정 새 공고를 건너뛰던 것을 기존 `ingest_gateway.hold_job`(review, 비공개)로 보관하도록 `crawler/crawl_topcv.py upsert_job_record`에서 고침(보관 실패는 오류로 올려 처리 완료로 세지 않음, exclude·기존 공고는 종전대로 종결). 회귀 시험 `crawler/test_job_posting_policy.py`. 시험은 이 실행에서 샌드박스 실행이 권한으로 막혀 **미실행**(게시 뒤 CI 확인 필요).
## 2. 다음 할 일 3개
1. (실행 가능) 새 후보·새 사진·공개 기업 공고가 생기면 해당 대기 항목(#701 체크리스트)을 풀어 실제 결과만 확인.
2. (실행 가능) 대표 결정이 나온 항목 처리: 보안 조사 후속 수정 PR(채팅 보고 기준, 승인 뒤), #1173 정기 저장 재개.
3. (실행 가능) AAB 만료 전(12-12) Google 승인이 안 나면 재빌드 일정만 확인.
- 대기: 대표 = 운영 구조 지문 재확인(`ops-run-sql` `schema-catalog-read`·`schema-function-lines-read` 2회, 그 뒤 대조는 Claude) / Google 신원 확인 승인·#1173 승인(단건 게시·운영 검증 뒤)·B단계 착수 직전 Supabase 백업/PITR 확인. `GH_SECRETS_TOKEN` 삭제는 `jobi-ops` 사용처 확인 불가라 보류. 외부 = 연락처 있는 후보(실제 공고 원문 제공 시 기존 등록 경로로 단건 사전 검증)·Facebook 계정 정상화·실제 사진 묶음.
## 3. 필수 규칙
- CLAUDE.md·.claude/RULES_CORE.md 먼저(「지점별 독립 공고」「위치 확인 우선순위」「지도 위치 절대 원칙」「운영 DB 직접 접근 금지」「자율 완주 및 승인 게이트 원칙」). 확인한 것만 [직접 확인]/[기존 기록]/[추정].
- 운영 DB 변경은 migration + production_check 경로만, 위치 줄은 write_location만, 새 공고는 ingest_job만. 데이터 삭제 금지.
