## 2026-12-15 — 번역 2단계 검증·결함 수정 (Claude)
- 요청: 대표 "운영 배포만 완료된 상태 — 기능·품질·비용 검증과 결함 수정까지".
- 검증(운영 공개 조회): 최초 20건 원문↔번역 대조, 버린 9줄 원인(요일 Thứ 2→월요일·달 tháng 12→December를 숫자로 비교, 버린 줄은 원문 지문이 같아 다시 묻지 않음 — AI 원답은 저장되지 않아 미확인), 화면 스캔(PC·모바일 카드·상세·검색: 급여 단위·직무별 요약 조각·지도 목록 제목·다른 공고 제목 미번역), 매시 예약 0회 실행, 한도·비용 기록 없음.
- 변경: `jobTranslation.ts`(tr-v2·요일/달 표지 검사·사유 코드·조각/요약/카드 열쇠·shift_type 제외) · `job-translate.mjs`(지시문 단위·요일·달, 공고 사이 재사용, 사전이 바꾸는 글 제외, failed 3번, external_api_reserve, 토큰/비용·상태 요약, card 짝) · `i18nLookup.ts`(사전 찾기 분리 + 공고 짝 올림·급여 금액 단위·끝 부호/+N) · `useJobTranslation.ts`(짝 올림·목록 card 읽기) · JobDetail 다른 공고 제목 · 사전 6줄 · migration `20261215200000`(version·failed·card 칸, 'anthropic_translate' 월 1,500) · job-translate.yml(job-ocr-check 끝날 때 + 매시).
- 검증: tsc·build·npm test·시험 DB(migration+local+production_check)·정책 검사 모의·로컬 미리보기 화면 스캔(카드 급여 전부 번역).
- 남은 문제: 병합·적용 뒤 전체 번역 실행과 운영 재검증(품질·버린 줄·2번째 실행 0줄·비용·화면).

## 2026-12-15 — 웹 번역 2단계: 공고 글 AI 번역(Haiku) (Claude)
- 요청: 대표 "베트남 사이트 번역이 일부만 됨" → "번역은 같이해, 베트남 사이트는 하이쿠"(한국 앱은 Opus, 별도).
- 변경: 1단계 데모(고정 사전) 합침 · 번역 표 migration(`20261215160000_job_translations`, RLS = local_job_is_visible) · 번역 실행기 `scripts/translate/job-translate.mjs`+`job-translate.yml` · 열쇠 규칙 `src/lib/jobTranslation.ts` · 화면 `useJobTranslation.ts`(상세 제목·상세요강 줄·조건 칸·직무 제목, 카드 제목) · 안내 줄 'AI 번역'.
- 검증: tsc·build·npm test 188/188 · 시험 DB(Postgres 16)에서 migration+local+production_check · 카드 무결성 브라우저 시험 · 실제 공고 3건 가짜 번역 대입 PC/모바일 줄 일치(#4982 모바일 조건 요약 2줄만 원문).
- 남은 문제: 실제 번역 품질은 병합·첫 실행 뒤 확인. 조건 요약(계산된 베트남어 문구)·지도 창 등은 1단계 사전 범위.

## 2026-12-14 — 사진 분류 영구 강제 (Claude)
- 요청: 대표 12-14 "일회성이 아니라 시스템에서 영구 강제" — 크롤링 AI가 근무환경·생산 제품을 분류·저장, 사진 배정은 저장된 분류만, 낱말 재판정 제거, 누락 시 임의 배정 금지, 기존 공고도 같은 체계, 위반 시 기존 검사 실패.
- 변경: DB `local_jobs.photo_class`+판정 쓰기 함수 허용 칸(STRICT, 대표 Approve) · `photoClass.mjs`·직업분류 AI 둘째 호출에 포함+단독 호출 · 받는 곳·기존 공고 보완·`fillPhotoClasses` · `cardPhoto`/`albamonTemplate`/배정기/점검이 저장된 분류만 사용(낱말표·Google 종류 재판정 삭제) · 정책 색인 P-PHOTO-CLASS.
- 검증: tsc·build·`npm test` 188/188(관련 시험 개정·추가). 폐기용 DB migration 시험은 CI.
- 남은 문제: 병합 뒤 `job-ocr-check`(all_jobs)로 기존 공고 분류 채우기 → 배정 dry-run/적용 → 운영 검사.
## 2026-12-14 — 크롤링 2·3·4단계(AI 판독 통합·다중 지점·직업분류·보안 열쇠·잔재) (Claude, 통합 가지 group/1503-stage2-4)
- 요청: 대표 12-14 "2·3·4단계를 중단 없이 연속 진행" + A안(사무 제외 = AI 대분류 2·3·4, 지점 상한 없음, 키링 공통 모듈).
- 변경: #1583 AI 판독 결과 재사용(저장 뒤 보충이 같은 원문을 다시 묻지 않음)·직업 대분류 근거 채택 · #1584 검사 기록 전용 경로 · #1585 지점 상한 제거·한도 넘은 지점만 보류 · #1586 사무·전문직 제외를 AI 분류로 · #1587 직무 머리글 인식 · #1588 keyring · #1589 동 중심 경로 삭제.
- 검증: 각 가지 `tsc`·`npm test` 전부 통과, 크롤러 `python -I` 시험 통과, 저장소 정책 검사(로컬) 통과. 실제 AI·실제 수집 검증은 5단계(별도 지시).
- commit·deploy: 미병합(app-screen 기준 검사기가 #1579 대기, #1587은 교정 실행 대기).
- 남은 문제: 지점별 상세요강에 다른 지점 주소 줄(대표 결정 필요) · SSR JSON-LD 설명에 전화번호(sb-7809, 확인 필요) · 사무 대분류 판정이 위치 확인 뒤라 사무 공고도 지도 호출 1회 사용.
## 2026-12-14 — 처리 결과 진단·미리보기 후보 상태·상세요강 교대 줄 (Claude)
- 요청: 대표 지시 ①②③ 분리 수정(실제 수집·저장 금지).
- 변경: ① #1568 받는 곳 공고별 결과·실패 진단 코드(원문·번호 없음), 막는 항목 판정 공통화 ③ #1566 `payload_save.py` 미리보기 후보 상태 표 ② #1567 `jobDescriptionBuild.keepListBlocks` 시각 줄 묶기.
- 검증: npm test 185/185·tsc·build·수집기 시험·#7780 같은 실패 격리 재현(별도 SQL 없이 junk:empty_label 확인).
- 남은 문제: #1567 AI 판독 교정 실행(사람 수동) 필요, 실제 Facebook 실행 미검증.
## 2026-12-14 — Facebook 실전 검증 1단계 (Claude)
- 요청(대표 12-14 「Facebook 크롤링 최종 실전 검증」, (나)안 격리 수정 포함).
- 변경: #1560 받는 곳·수집기 `new_only`(수동 1건 저장은 같은 공고면 기존 공고 변경 없이 existing, 보류함 다시 확인 없음). 읽기 전용 조회 #1561~#1564.
- 검증: tsc·`npm test` 185/185·크롤러 시험 통과, #1560 운영 검사 성공. 실전: 미리 보기 26건(기존 등록 0·이전 미리 보기 보관 4) → 1단계 공고 7780 저장(받음→저장 28.5초), 공개 실패 inspect_failed(junk: 교대 줄 이동으로 빈 이름표 — 로컬 재현). 기존 보류 재처리 0(이력 확인).
- 남은 문제: 상세요강 교대 줄 배치 결함(공통 `jobDescriptionBuild`), 2단계 10건 미실시(대표 결정 대기).
## 2026-12-14 — 크롤링 개선 1단계 ①~⑥·잔재 정리 (Claude)
- 요청(대표 12-14 "기존 크롤링 구조 정리와 개선안 1단계 ①~⑥ 모두 진행", Codex 추가 결함 3건 포함).
- 변경: #1557(crawler/·api/_lib/intake-*·auto-location-runtime·intakeEngine) 1단계 ①~⑥·보류함 0건 복구·HOLD_ONLY `{retry_held,company}`·시험 전용 함수 7개 삭제 · #1558(대표 승인) ops-publish-jobs.yml 삭제·고아 함수 7개 drop migration(+setup/local/production_check)·claude-auto 주석.
- 검증: tsc·`npm test` 185/185·build·크롤러 시험 전부·DOM 시험 16/16(CI crawl-install 성공)·폐기용 PG16 migration 시험.
- 남은 문제: Geoapify(TopCV 좌표 실제 사용, VPS 열쇠 미확인)·R7 글자 없는 사진(정책)·실제 수집 시험(대표 지시 뒤).
## 2026-12-14 — 크롤링 최종 구조 정리·필수 결함 수정 (Claude)
- 요청(대표 12-14 「JOBI 크롤링 시스템 최종 구조 정리 및 필수 결함 수정」, Codex 최종 전수점검 보고서 C-01~12·A·B·D~H).
- 변경: #1552 수집기(C-01·02·03·10·11, B-01·04, A-01~03, C-09·12 수집기 쪽) · #1553 받는 곳(C-04~09, B-02·04·05) · #1555 승인분(C-12 워크플로·저녁 보고 origin·집계 원문별·화면 감사 placement 번호 빠짐 제거·잔재 삭제, #1554 합침).
- 검증: tsc·`npm test` 185/185·수집기 시험(브라우저 DOM 시험은 CI)·정책 검사. 공개 실행 기록 점검: 49139816422에 원문 번호 1건·글 제목 번호 1건 노출 확인.
- commit·deploy: #1552·#1553 병합, deploy-verify 49183257365·49183487553 성공. #1555 대표 Approve 대기.
- 남은 문제: 실제 운영 수집·저장 시험 미실시(대표 승인 뒤), 글자 없는 사진 공고 자동 공개 불가(R7, 정책 결정), 파이썬 load_existing_lookup_maps 1000줄 상한.
## 2026-12-13 — 닿지 못한 원문 보류함 충돌 결함 수정 (Claude)
- 요청(대표 12-13 "④ 충돌 처리 결함 1건 — hold_job ignore_duplicates로 새 원문이 버려지고 send가 KEPT를 돌려줌 … 기존 줄 상태·일정·관리자 결과는 덮지 않음, 기존 보류함·retryHeld 재사용").
- 변경: `ingest_gateway.hold_job(undelivered=True)` — 닿지 못한 글은 같은 공고 줄 열쇠+읽은 시각+원문 지문으로 만든 자기 줄(`_undelivered_name`)에 넣어 기존 줄과 겹치지 않게 하고, 넣은 뒤 그 줄에 이 원문이 있는지 다시 읽어 확인(못 하면 HoldStoreError → `send`는 kept가 아니라 retry). `intake_send.send`가 이 모드로 부름.
- 검증: 충돌 시험(기존 registered 줄 그대로·새 원문 held 줄 보존·같은 읽기는 한 줄·보존 미확인이면 retry)·`retryHeld`가 새 줄을 이어받고 기존 줄 불변(TS)·크롤러 시험 전부·`npm test` 185/185. 새 파이썬 시험은 수정 전 코드에서 실패 확인.
## 2026-12-13 — 독립 재검증 잔여 2개 결함 수정 (Claude)
- 요청(대표 12-13 "6개 중 ①④만 남음 — ① 상세 접근 실패 공고의 이미 본 기록 ④ GitHub 실행 종료 시 재전송 대기 파일 소실 … 기존 서버 측 영속 보관·재전송 수단 재사용, 새 표·워크플로·재전송 체계 금지").
- 변경: ① `sites_extract.py` Muaban·Chợ Tốt·Muaban 세션 — 원문을 실제로 읽은(200·차단 아님) 공고만 '본 공고'(seen_state)로, 차단·HTTP 오류는 다음 실행에 다시 ④ `intake_send.send(client=)` — DB 연결이 있는 저장 단계(Facebook 선택 저장·Vieclam24h 저장, GitHub 실행)는 닿지 못한 글을 기존 서버 보류함(location-hold, held, 사유 intake_undelivered)에 원문 읽은 시각(meta.read_at)과 함께 넣고, 받는 곳의 기존 보류함 다시 확인(`retryHeld`)이 그 시각을 그대로 써서 이어받는다. DB 연결 없는 VPS 실행은 기존 상태 폴더 쌓아 두기 그대로.
- 검증: 크롤러 시험 전부(DOM 시험은 브라우저 없음으로 제외)·`npm test` 185/185·tsc. ①·④ 새 시험은 수정 전 코드에서 실패 확인.
## 2026-12-13 — Codex 독립 검증 6개 결함 수정 (Claude)
- 요청(대표 12-13 "Codex 독립 검증에서 발견된 6개 항목만 실제 코드와 대조하여 수정 … 새 그물망·검사·규정 추가 금지, 실제 크롤링 보류").
- 변경: ① 사이트 수집기(Muaban·Chợ Tốt·Muaban 세션)가 상세를 열기 전에 고른 주소 전부를 '본 공고'로 기록하던 것을 실제로 연 주소만 기록(`sites_extract.py`) ② Facebook 저장 단계의 기존 공고 전체 조회·중복 거름·필수 조건 재검사를 지움 — 판정은 읽을 때(judge_parsed_job), 같은 공고·기존 공고 보완은 받는 곳(`crawl_facebook.py`) ③ 받는 곳에 보내는 시각을 원문을 읽은 시각으로(Facebook·Vieclam24h 상세 결과 `read_at`·사이트 수집기) ④ 받기 전용 열쇠가 없으면 보내지 않고 쌓아 두는 기존 재전송 경로로(`intake_send.py` — 열쇠 생기면 다음 실행 첫머리에 보냄) ⑤ Facebook이 받는 곳 등록 결과(job_ids)를 저장 결과로 돌려줌(0건 표시 해소) ⑥ 사이트 수집기 `report`가 `route_job`을 두 번 부르던 것을 한 번으로.
- 검증: 크롤러 시험 전부(브라우저 필요한 DOM 시험 1개는 이 환경에서 원래 실패)·`npm test` 185/185. ①은 수정 전 코드에서 새 시험이 실패함을 확인.
- 남은 문제: 실제 크롤링 통합 시험은 대표 지시대로 보류.
