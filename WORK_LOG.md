## 2026-12-12 — 대표 제공 글을 받는 곳(api/intake)으로: 수동 실행·Facebook 전환·지점 번호 (Claude)
- 요청(대표 12-12 "새 입구를 만들지 말 것. 입구는 api/intake 하나", "GitHub Secrets에 이미 있는 받기 전용 열쇠를 쓰는 실행을 하나 만들어", "Facebook 전환 한 줄", "회사 이름에 지점명이 없으면 지점 주소를 지점 값으로"): 대표 제공 글의 3분 경로 등록.
- 변경: `.github/workflows/intake-manual.yml`(수동, ops-keys·master만, 입력은 이벤트 파일에서만 읽음) + `crawler/intake_manual.py`(수집기 `parse_post`·`to_db_payload`·`intake_send` 재사용, 판정 없음, 답의 처리 결과·공고 번호·사유 종류·시각만 출력) · `intake_send.ask`(답 그대로·dry_run) · `policy/intake-sources.json`에 `crawler_facebook` · 지점 값 `addressReader.companyBranch`(`applyDuplicateVerdict`·`company-code-assign.mjs` 공통) · 보호 경로 목록·CODEOWNERS·CLAUDE.md·RULES_CORE·정책 색인.
- 원인(2220): 지점 번호의 지점 값은 주소가 아니라 회사 이름의 브랜드 뒤 글자였다 — "ANTA"뿐인 두 매장은 빈 값 하나로 묶임. 지점 분리(공고 2개·근무지 각각)와 중복 판정은 지점 번호와 무관.
- 검증: `crawler/test_intake_manual.py`(기준 사례 = 실제 변환 결과, 기록에 입력 없음) · `api/_intake.test.ts`(실제 요청 처리 + 실제 전환 스위치가 같은 묶음을 거절하지 않음) · `addressReader.test.ts`·`api/auto-location-runtime.test.ts`(지점 값) · 수집기 시험 전부 · 격리 E2E `intake-flow-e2e.mjs` 7번(등록·공개·출처·지점 번호 분리 — PR 검사에서 실행).
- 남은 문제: 운영 받는 곳에 실제로 보내는 시험은 병합 전에는 못 한다(받기 전용 열쇠는 master 실행에만 주어짐) → 병합 뒤 첫 실행에서 확인. 이미 저장된 공고의 지점 번호는 그대로(회사 코드 붙이기를 적용 실행할 때 다시 붙음). 채팅에 붙인 캡처는 실행에 넘길 수 없어 사진은 주소로만.
## 2026-12-12 — 대표 제공 Facebook 글 2건: ANTA 지점별 공고 파일 2개(수동 등록) (Claude)
- 요청(대표 12-12 "일단 두개 등록" — Facebook 글 2건 원문·사진 제공): 수동 공고 등록 절차.
- 확인: ① JoyThai 글은 `fb-joythai-20261103.json`과 같은 원문이고 #5342가 공개 중(운영 상세 200·핀 확인) → 새 등록 없음. ② ANTA 글은 근무지 2곳(L1 TTTM Vincom Bắc Ninh / 255 Nguyễn Gia Thiều) → 지점별 독립 공고.
- 변경: 공고 파일 2개, `scripts/ops/ingest-sql.mjs`가 `branch_location`(그 파일의 location과 같은 글자만)을 입구로 넘김 — 없으면 같은 원문의 두 번째 지점이 중복으로 막힘(입구 해시 = 번호·회사·원문[+지점]).
- 검증: `scripts/ops/photo-process.test.mjs`(지점 칸 통과·다른 칸은 거절 그대로), 변환 출력 확인. 실제 DB 등록은 병합 뒤.
- 남은 문제: 사진 처리 미완료(첨부 그림을 파일로 받지 못함, 공식 로고 검색 실패). 글이 10월 것이라 모집이 끝났을 수 있음(마감일 원문 미기재). 원문 글 주소 없음(source_url 미기재). 첫 등록 실행 48953619227은 입구 R3(출처 주소·사진·대표 확인 기록 모두 없음)로 거절 → 두 파일에 출처 기록 `Lee 확인(원문 Facebook, 작성자 …)` 추가(대표가 채팅으로 직접 준 글, CLAUDE.md 「Lee 제공 공고」 R3). 봇 병합은 `ops-insert-job`의 push 자동 실행을 일으키지 않아(GITHUB_TOKEN 병합) 수동 실행이 필요했다.
## 2026-12-12 — 1차 5건 원문 대조와 사업장 위치 기억 보완 (Claude)
- 요청(대표 12-12 "5건 전체의 원문과 시스템 처리 결과를 대조해라", "개선 방안을 찾아줘", "페북 크롤링 기준으로 진행하자"): Muaban 1차 5건의 정상 제외/시스템 오류 구분과 개선.
- 확인: 읽기 전용 조회 3개(#1518·#1519·#1520, 실행 48928681542·48935910421·48937598746). 정보 부족 정상 제외 3건(회사 이름 없음 1·마을 단위 주소뿐 2), 장애 보류 1건(71435723, 원인 기록 없음), 공개 1건(#7667 — 위치만 문제: 지도 검색 0번, #7513 좌표 재사용).
- 변경: 행정구역만 적힌 주소(`addressReader.areaOnly`)는 사업장 위치 기억을 묻지 않고 기존 지도 검색 순서로(`src/lib/autoLocationResolver.ts` ⓪). CLAUDE.md·RULES_CORE 해당 줄.
- 검증: `siteMemory.test.ts`(6번 #7667 사례·공단 주소는 그대로 기억 사용)·`autoLocationResolver.test.ts`·`locationPrecheck.test.ts`·`api/auto-location-runtime.test.ts`·`addressReader.test.ts`.
- 남은 문제: 이 수정만으로 #7667 결과가 바뀌지는 않을 수 있음(기억을 건너뛰어도 저장된 Goong 결과가 같은 매장 1곳 → 채택). 체인 매장 규정은 대표 결정 대기. DB 함수 `location_site_memory` 자체는 그대로(호출부에서 거름). Facebook 미리 보기는 로그인 만료(12-08)로 불가 — 대표 캡처 대기.
## 2026-12-12 — Muaban 1차 5건 실증 실행과 수집 요약 보완 (Claude)
- 요청(대표 12-12 "그래, 시작해보자" — Muaban 1차 5건 실행 승인): `crawl-chotot-probe.yml` `source=sites` `urls="extract seen 3 budget=5"` 실행 48899986615.
- 결과: 로그인 세션 유효(5건 모두 업체 연락처 확보), 5건 모두 받는 곳이 처리 끝(받지 않음 0·못 보냄 0), 옛 저장 잡은 돌지 않음(save·archive skipped). 공개 화면에서 확인한 새 공개 공고 1건(sb-7667). 나머지 4건의 판정(보류·제외·비공개 등록)은 로그에 건별 결과가 없어 확인 못 함(운영 DB 직접 조회 금지).
- 변경: 수집 요약에 건별 받는 곳 판정 종류·걸린 초를 남김(`sites_extract` `HANDED_DETAIL`, 원문·번호 없음) — 다음 실행부터 건별 결과와 3분 기준을 로그로 판정.
- 검증: `test_sites_extract.py`·`test_intake_send.py`.
- 남은 문제: 1차의 건별 판정·3분 기준은 미확인. 2차 20건은 이 보완 병합 뒤 대표 승인으로.
## 2026-12-12 — 크롤링 재구축 7단계: 나머지 수집기를 받는 곳 넘기기에 연결(전환 스위치는 그대로) (Claude)
- 요청(대표 12-12 "스위치 분리·Chợ Tốt/일반 사이트·Vieclam24h·베트남 Facebook 2대 연결·한국 Facebook 준비·제거 예정 코드 의존 관계 확인 — 코드와 시험까지, 실제 수집·등록과 자동 크롤링 재개는 승인 전까지 실행 금지"): #1503 7단계.
- 변경: ① 스위치 파일에 `intake_sources`(수집원 이름 앞머리) — `crawler_other`로 묶이던 일반 사이트(`site…`)와 Vieclam24h를 따로 전환(옛 입구 `uses_intake`·받는 곳 `usesIntake`가 같은 값). ② Vieclam24h(`crawl_topcv.upsert_job_record`)·Facebook(`crawl_facebook.save_to_supabase`, 정기 실행과 선택 저장이 같은 함수) 저장 단계: 전환한 수집원의 새 공고는 옛 입구 대신 `intake_send.send`로 넘김(수집원 이름 칸을 붙여 보냄, 닿지 못한 글은 처리 완료로 세지 않음 `NotDelivered`, 검증 저장은 보내지 않음). ③ `korea`로 시작하는 수집원은 베트남 받는 곳 전환 대상에서 제외(한국 모듈 분리). ④ 저장 단계 워크플로(`crawl.yml` 2곳·`crawl-facebook-one.yml` 1곳)에 받기 전용 열쇠 줄. ⑤ 의존 관계 기록 `docs/plans/2026-12-12-old-crawl-path-dependencies.md`.
- 검증: `test_job_error_isolation.py`(HandOffToIntake 4개 포함 125개)·`test_sites_extract.py`(Chợ Tốt·일반 사이트 따로 전환)·`test_ingest_gateway.py`·`test_korea_fb_survey.py`·`api/_intake.test.ts`·npm test 186개·tsc. 실제 받는 곳 호출·수집·등록 없음(가짜 응답).
- 남은 문제: 스위치 값은 Muaban뿐(다른 수집원 전환은 Muaban 실증 뒤 수집원별로). Vieclam24h·Facebook은 읽자마자가 아니라 저장 단계에서 넘어감(읽은 시각부터 3분 기준은 전환 실증 때 측정). VPS 정기 실행(`run_daily.sh`)은 VPS 실행 환경에 받기 전용 열쇠가 있어야 받는 곳으로 감(저장소 밖). 받는 곳이 쓴 보류 줄의 다시 확인은 아직 옛 입구(`retry_held`)뿐 — 옛 경로 삭제(8단계) 전 이관 필요. 한국 Facebook은 등록 수집기가 없고 조사 스크립트뿐(7-6 대표 결정 대기).
## 2026-12-12 — 크롤링 재구축 7단계: Muaban을 받는 곳으로 전환(스위치·수집기 열쇠 연결) (Claude)
- 요청(대표 12-11 "전환 전에 인증키와 실행 환경을 확인하고 Muaban → 일반 채용 사이트 → 베트남 Facebook → 한국 Facebook 순서로", 자동 크롤링은 승인 전까지 OFF): #1503 7단계 첫 수집원.
- 확인: 다시 보낼 글이 쌓이는 곳 = 사이트 수집기가 도는 self-hosted 실행기(AZDIGI VPS)의 `~/jobi-crawler-state/intake-spool`(이미 본 공고 상태 폴더와 같은 곳, 회사 PC 아님). 받기 전용 열쇠 `INTAKE_RECEIVE_KEY`는 수집기 실행 잡과 같은 `ops-keys` 환경에 이미 있음(3-5 시험 실행에 쓴 것).
- 변경: 스위치 `policy/intake-sources.json`에 `crawler_muaban` 한 줄, `crawl-chotot-probe.yml` 읽기 단계에 받기 전용 열쇠 한 줄(정기 운영 모드 "extract seen …"에서 전환한 수집원 글만 보냄). 옛 입구 시험(`test_ingest_gateway.py`)은 옛 입구 판정을 보는 시험이라 '전환한 수집원 없음'으로 두고 스위치는 `run_intake_switch`가 그대로 봄.
- 검증: 수집기 시험 전부·npm test 186개.
- 남은 문제: 대표 Approve(워크플로 비밀값 단계 추가). 병합만으로는 글이 들어오지 않음 — 1차 5건 실행(`source=sites`, `urls="extract seen 3 budget=5"`)은 대표 승인 뒤. `MUABAN_SESSION` 유효 여부 미확인(마지막 동작 기록 12-08). 일반 사이트 차례에는 스위치 단위를 나눠야 함(`crawler_other`에 Vieclam24h가 같이 묶임).
## 2026-12-11 — 크롤링 재구축 7-2(1차): 사이트 수집기가 글 1건마다 받는 곳으로 넘김 (Claude)
- 요청(#1503 7-2): 수집기가 공고를 한 건 읽을 때마다 바로 넘김, 실패 시 로컬에 쌓았다 재전송(봇 회피 장치 유지).
- 변경: 새 모듈 `crawler/intake_send.py`(받기 전용 열쇠 `INTAKE_RECEIVE_KEY`로 `/api/intake`에 1건 보내기 · 못 보낸 글은 상태 폴더 `intake-spool`에 이 PC만 읽는 파일로 쌓고 다음 실행 첫머리에 다시 보냄 · 받는 곳이 받지 않겠다고 한 글 400·409는 쌓지 않음). 사이트 수집기 `sites_extract.report`(Muaban·Chợ Tốt·일반 사이트가 모두 지나는 한 곳)가 정기 운영 모드 + 전환한 수집원 + 열쇠가 있을 때만 받는 곳으로 넘기고 옛 저장 준비 목록에는 넣지 않음(한쪽만). 업종 분류는 옛 저장 단계와 같은 `payload_save.prepare`로 붙여 보냄. 수집원 요청 간격·상한·이미 본 공고 기록은 그대로.
- 검증: `crawler/test_intake_send.py`(켜짐 조건·보낸 묶음·쌓기 파일 권한·다시 보내기·실행당 상한·수집기 연결 한쪽만), 기존 수집기 시험, npm test 186개.
- 남은 문제: 지금은 전환한 수집원 0곳이라 동작 변화 없음. 사이트 수집기를 정기 실행하는 곳(이 저장소 워크플로에는 없음)에 받기 전용 열쇠를 넣는 일은 전환 때 필요. Vieclam24h(`crawl_topcv`)·Facebook 수집기 연결은 그 수집원 전환 차례에 따로. 전환 전 옛 입구가 보류해 둔 줄은 옛 입구가 그대로 다시 확인.
## 2026-12-11 — 크롤링 재구축 7-1: 수집원 전환 스위치 (Claude)
- 요청(#1503 7-1): 수집원 전환 스위치 1개 — 옛 처리·새 처리가 같은 스위치를 보고 한쪽만 돌게.
- 변경: 스위치 파일 `policy/intake-sources.json`(`intake_channels`, 지금은 빈 목록 — 운영 동작 변화 없음). 받는 곳 `api/intake.js`는 전환한 수집원의 글만 저장 처리(그 밖은 409 `source_not_switched`, 저장 없는 시험 실행은 그대로), 옛 등록 입구 `crawler/ingest_gateway.py ingest_job`은 전환한 수집원의 새 공고를 처리하지 않음(`SwitchedToIntake`, DB 호출 0번·규칙 거부로 세지 않음). 경로 이름은 양쪽 기존 `channel_for`/`channelFor`.
- 검증: `api/_intake.test.ts`(전환 전 409·전환 뒤 처리·스위치 못 읽으면 거부·시험 실행 허용·파일 그대로), `crawler/test_ingest_gateway.py run_intake_switch`, npm test 186개·tsc·build.
- 남은 문제: 대표 Approve(`api/` 함수). 옛 입구의 보류함 다시 확인(`retry_held`)과 기존 공고 고치기는 스위치와 무관하게 그대로 — 전환 전에 옛 입구가 보류해 둔 줄을 누가 이어받을지는 7-2에서 정리. 수집기가 받는 곳으로 보내는 부분은 7-2.
## 2026-12-11 — 크롤링 재구축 6단계: 웹 공고 캐시 30초·앱 공고 목록 60초 다시 받기 (Claude)
- 요청(#1503 6-1·6-2, 대표 12-11 결정 "앱 60초 재조회·실시간 안 씀, 웹 캐시 30초"): 작업 큐가 올린 Draft #1510이 master와 충돌(CHATGPT_HANDOFF.md)해 같은 코드 변경을 이 브랜치로 가져와 검증.
- 변경: 웹 공고 화면 캐시 `ssrCacheControl` s-maxage 120→15·stale-while-revalidate 600→15(최대 30초, 404 no-store 그대로). 앱 `AppProviders`가 `JobsProvider autoRefresh`를 켬 — 화면이 보이는 동안 60초마다, 숨겼다 돌아오면 60초 넘었을 때 바로 조용히 다시 받기(`src/lib/jobsRefresh.ts`, 실패하면 보이던 목록 유지). 웹 화면은 켜지 않음.
- 검증: npm test 186개·tsc·build, 실제 브라우저 70초 관찰(앱은 60초에 목록 재요청, 웹은 재요청 없음).
- 남은 문제: 앱 화면 파일 변경이라 대표 Preview 확인·Approve. 다시 받기는 새 공고만이 아니라 목록 전체(내려간 공고가 목록에서 빠지는 것도 같이 반영) — 부하는 열린 앱 수 × 분당 1회. #1510은 같은 변경이라 이 PR 병합 뒤 닫을 대상.
## 2026-12-11 — 크롤링 재구축 5-3: 받는 곳 종단 시험 + 저장 직후 핀 누락 원인 수정 (Claude)
- 요청(대표 12-11 "핀 누락은 반드시 해결 — 기존 위치 처리 경로에서 원인을 확인하고 같은 원인으로 실패한 7개 시험을 한 번에 해결, 새 검사·우회 경로 없음"): #1503 5-3.
- 변경: 종단 시험 `scripts/ops/intake-flow-e2e.mjs`(가짜 원문 1건·지점 3곳 중 1곳 못 찾음 → 받는 곳 요청 처리 → 위치 확인 → 등록 → 공개 → 비로그인 공개 조회 → 앱 화면, 걸린 시간) + 격리 스택 워크플로 단계. 원인 수정 migration `20261211130000_map_r1_placeholder_claim.sql`: 등록 순간 위치 원본 트리거가 만든 위치 대기 자리표(state deferred, 찾은 적 없음)가 처리권의 '미뤄진 줄 1시간 대기'에 걸려 저장 직후 위치 찾기가 건너뛰어지던 것 — 그 조건을 실제로 미뤄진 줄(provider_result 있음)에만 걸리게 한 줄 변경(처리권 두 함수). 받는 곳 코드·위치 판정·한도는 그대로.
- 검증: 실제 Supabase 격리 스택(수정 전, 실행 48797800213)에서 같은 현상 재현(위치 대기 줄 deferred/호출 0 → 핀 없음 → 공개 안 됨, 7개 항목 실패). 로컬 대역 DB에 migration 적용 뒤 16/16(핀 2개 Google 확정 좌표·공개·앱 화면), migration 시험(자리표는 바로 잡힘·실제 미뤄진 줄 1시간 대기 유지·끝난 줄 재처리 없음).
- 남은 문제: 운영 DB에서 같은 현상인지는 직접 조회하지 않아 미확인(구조 지문은 격리 스택과 같음). 수정 뒤 실제 스택 결과는 PR의 isolated-stack 실행으로 확인. 걸린 시간은 가짜 AI·가짜 지도 기준(실제 바깥 응답 시간은 3-5 시험 실행 기록).
