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
## 2026-12-13 — 구조 정리 1~4차: 옛 경로·끝난 실험·형식·중복 검사 삭제 (Claude, 통합 가지 group/1503-cleanup)
- 요청(대표 12-13 "남아 있는 옛 경로와 불필요한 검사·판정·차단 장치를 제거하고, 동일한 목적의 장치는 하나로 통합 … 구조 정리를 먼저 완료하고 실제 크롤링 통합 시험은 그다음").
- 변경: 1차(#1537) 실행 경로 없는 옛 코드·끝난 실험 워크플로 9개 삭제 · 2차(#1537) 형식·중복·폐지 검사 삭제(규칙 요약 맞추기 검사, 브랜드 이름 검사, Codex 검토 게이트, Vercel 함수 개수, 병합 출처, R7 자체 시험 단계, 허락 질문 차단, 정답 수정의 PR 설명 문구 요구) · 3차(#1538) 옛 지점 등록 `ingest_branches`, 쓰이지 않던 사진 복사, 전환 스위치 파일, Vieclam24h 수동 쓰기 모드, 관리자 원본 조회 실증, 화면 검사의 끝난 이관 분기, 중복 시험 실행 삭제.
- 4차: `payload_save.py`의 옛 '저장 전 확인' 모드(check_batch·summary·인자 없는 실행)와 결과를 아무도 쓰지 않던 필수 칸·공고 정책 재판정 삭제 — 남은 것은 원본 보관(--archive-only)과 받는 곳 앞 업종 분류(prepare)뿐.
- 검증: tsc·`npm test` 185/185·수집기 시험·승인 판정·통합 가지·정책 색인 시험 통과.
- 남은 문제: 통합 가지 → master 최종 PR 대표 Approve 1회. 그 뒤 Anthropic 크레딧 충전(대표)이 끝나면 실제 크롤링 통합 시험(5→20건).
## 2026-12-13 — 형식 위주 강제 검사 제거 (Claude, 통합 가지 group/1503)
- 요청(대표 12-13 "PR 본문 형식, 필수 문구, 제목 낱말 일치 같은 형식 위주 강제 검사와 중복·실효성 없는 검사는 … 제거·통합 … 운영 보안, 데이터 보호, 실제 공고 수집→판독→위치→저장→공개 작동 검증만 유지").
- 변경: `scripts/check-pr-ready.mjs`(본문 칸·검증 SHA 표·READY 줄·변경 파일 선언·지운 것/합친 것·확인한 기록 제목 낱말·작업 그룹 줄·예외 근거 줄·복제 차단)와 그 봇 증명 줄(`pr-bot-proof.mjs`)·작업 그룹 줄 검사(`groupLinkProblems`)·정책 확인 줄(`policyConfirmProblems`)·새 절 색인 강제(`newSectionProblems`) 삭제. 보호 시험(STATUS·파괴적 migration·비밀값·원문 URL·정답 시험)은 `scripts/check-repository-policy.test.mjs`로 그대로 옮김. 규정 문서·PR 템플릿·결정 0008에서 해당 문장 정리.
- 검증: tsc·`npm test` 186/186·정책 색인·승인 판정·작업 그룹·게시 단계 시험 통과.
## 2026-12-13 — 8단계 2차: 옛 수동 등록·사진 완료 판정·보류 시험 삭제 (Claude, 통합 가지 group/1503)
- 요청(대표 12-13 "#1530 및 8단계 기존 구조 정리를 신속하게 마무리 … 중복·실효 없는 검사기·워크플로 제거").
- 변경: `ops-insert-job.yml`·`ingest-sql.mjs`·공고 JSON 15개, `photo-process*`·`logo-check*`(PR 검사·화면 검사의 사진 단계), `hold-precheck-probe.yml`·`hold_precheck_probe.py`, `bomunttl-postgres.sh` 삭제. 보호 목록·CODEOWNERS·CLAUDE.md·RULES_CORE·정책 색인(P-PHOTO-VERIFY) 정리.
- 검증: tsc·`npm test` 186/186·워크플로가 돌리는 수집기 시험 전부·통합 가지 시험·승인 범위 검사 통과.
- 남은 문제: master 최종 PR 대표 승인 1회, 그 뒤 실제 크롤링·3분 공개 검증.
## 2026-12-12 — 크롤링 재구축 8단계: 받는 곳으로 대체된 파이썬 등록·저장 경로 삭제 (Claude)
- 요청(대표 12-12 "다음 작업은 8단계 기존 경로 제거 … 대체된 파이썬 등록·저장·보충 코드와 워크플로를 정리·삭제").
- 변경: 옛 입구의 새 공고 판정·등록, TopCV 검증 저장·단건 일반 등록, 묶음 저장, Facebook 옛 저장, 워크플로 잡 2개(`crawl.yml verify-save`·`crawl-chotot-probe.yml save`), `read-poster.mjs` 삭제. 새 공고는 받는 곳만 처리(열쇠 없으면 저장 안 함). 기존 공고 고치기·보류함·판단 보류 다시 판정·관리자 재처리는 유지, 종결 줄 숨김 복구는 받는 곳으로 이관.
- 수정 파일: `crawler/ingest_gateway.py`·`crawl_topcv.py`·`crawl_facebook.py`·`payload_save.py`와 시험 6개, `api/_lib/intake-store.ts`·`intake-runtime.mjs`, `.github/workflows/crawl.yml`·`crawl-chotot-probe.yml`, `policy/repository-policies.json`, `CLAUDE.md`·`.claude/RULES_CORE.md`(옛 입구를 가리키던 문장만), 의존 관계 문서.
- 검증: 수집기 시험·`npm test`·tsc·빌드(결과는 PR 본문). 실제 크롤링·3분 공개 검증은 마지막 단계(자동 크롤링 꺼진 그대로).
- 남은 문제: 보호 목록에 든 `hold-precheck-probe.yml`·`ops-insert-job.yml` 삭제는 대표 결정, 8-3·8-4(DB 트리거·공개 쓰기 경로 통합)는 STRICT.
## 2026-12-12 — 크롤링 재구축: 보류 재확인·공개 조회 시각·집계·나머지 수집원 전환 (Claude)
- 요청(대표 12-12 "기존 #1503 체크리스트 전체를 작업 범위로 확정 … 다음 단계로 자동 진행", "3분 프로세스 완성과 기존 경로 제거에 집중").
- 변경: 받는 곳이 글을 받을 때마다 보류 줄 하나를 다시 확인(#1526) · 공개 직후 비로그인 공개 조회로 `listed_at` 기록(#1528) · 저녁 8시 보고에 처리 집계(#1527, `scripts/ci/intake-flow-report.mjs`) · 스위치에 `crawler_chotot`·`crawler_topcv`·`crawler_other` 추가(이 PR).
- 수정 파일(이 PR): `policy/intake-sources.json`, `crawler/test_address_pipeline_integration.py`(옛 입구 시험을 스위치 꺼진 상태로 고정), 이 문서·HANDOFF.
- 검증: 파이썬 수집기 시험 전부·`npm test` 186/186 통과. 실제 크롤링 검증은 하지 않음(대표 지시 — 전체 프로세스 완성 뒤).
- 남은 문제: 실제 크롤링 1차·2차 검증, 옛 경로 삭제(7-5·8단계), 한국 Facebook(7-6)·체인 매장 규정은 대표 결정.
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

## 2026-12-13 — TopCV 시험 전 인계 원문

# HANDOFF — 2026-12-06 (Claude) · 크롤링 후보 공고 전체 삭제 · 주소 판독·위치 검색 2단계(병합) · #1171 블록화 B단계
## 현재 작업
- 12-13(Claude, 크롤링 세션) 구조 정리(대표 "구조 정리 먼저, 크롤링 시험은 그다음"): 통합 가지 `group/1503-cleanup`에 #1537(옛 코드·끝난 실험·형식·중복 검사 삭제)과 #1538(옛 지점 등록·전환 스위치 파일·Vieclam24h 수동 쓰기 모드·끝난 실증·죽은 화면 분기 삭제)을 모은 뒤 master 최종 PR 1건으로 대표 Approve 1회. 베트남 수집원은 모두 받는 곳(판정 = 한국 제외 한 줄). 자동 크롤링은 꺼진 그대로이고, 실제 크롤링 시험은 구조 정리와 Anthropic 크레딧 충전(대표, Muaban 2차 16건 전부 AI 판독 불가 보류의 원인) 뒤에 한다.
- 12-13(Claude, 크롤링 세션): 통합 가지 구조(#1532 병합) 위에서 #1503 8단계 마무리 — `group/1503`에 #1530(옛 파이썬 새 공고 등록 삭제)과 2차 정리(옛 수동 등록 `ops-insert-job`·사진 완료 판정 `photo-process*`·`logo-check*`·보류 시험 `hold-precheck-probe`·`bomunttl-postgres.sh` 삭제)를 모은 뒤 master 최종 PR 1건으로 대표 Approve 1회. 8-3·8-4는 통합하지 않음(맡는 범위가 다름). 자동 크롤링은 꺼진 그대로이며, 승인·병합 뒤 실제 크롤링·3분 공개 검증.
- 12-12(Claude, 크롤링 세션): #1503 8단계 — 받는 곳으로 대체된 파이썬 등록·저장 경로 삭제(옛 입구의 새 공고 판정·등록, TopCV 검증 저장·단건 등록, 묶음 저장, Facebook 옛 저장, `crawl.yml verify-save`·`crawl-chotot-probe.yml save` 잡, `read-poster.mjs`). 새 공고는 받는 곳만 처리하고 `crawler/ingest_gateway.py`에는 기존 공고 고치기·보류함·판단 보류 다시 판정·원본 보관·관리자 재처리용 지점 등록만 남는다. 지우지 못한 것: 보호 목록에 든 `hold-precheck-probe.yml`·옛 수동 등록 `ops-insert-job.yml`(승인 구조 파일을 고쳐야 해서 대표 결정). 결과 정리 = `docs/plans/2026-12-12-old-crawl-path-dependencies.md` 끝 절. 자동 크롤링은 꺼진 그대로.
- 12-12(Claude, 크롤링 세션): #1503 후속 — 보류함 다시 확인을 받는 곳으로 이음(#1526 병합·운영 검사 성공) · 공개 조회에 처음 나온 시각 `listed_at` 기록(#1528 병합) · 저녁 8시 보고에 받는 곳 처리 집계 ①~⑥·수집원별·누락(#1527 병합) · 나머지 베트남 수집원 전환: `policy/intake-sources.json`에 `crawler_chotot`·`crawler_topcv`·`crawler_other`(일반 사이트·Vieclam24h) 추가 — 이제 베트남 수집원의 새 공고는 모두 받는 곳만 처리한다(한국은 제외 그대로). 자동 크롤링은 꺼진 그대로이며 실제 크롤링 검증·옛 경로 삭제(7-4·7-5·8단계)는 대표의 재개 결정 뒤. 삭제 전 의존 관계는 `docs/plans/2026-12-12-old-crawl-path-dependencies.md`(그 문서의 '받는 곳에는 보류함 다시 확인이 없다'는 #1526으로 해소).
- 12-12(Claude, 크롤링 세션): 대표 제공 글을 3분 경로로(대표 "입구는 api/intake 하나") — 수동 실행 `intake-manual.yml`(`crawler/intake_manual.py`, 입력: 본문·글 주소·사진 주소·출처·dry_run)이 Facebook 수집기와 같은 변환·같은 보내기로 받는 곳에 1건을 보낸다(출처 "대표 제공(원문 Facebook 등)", 입력은 실행 이벤트 파일에서만 읽어 실행 기록에 남지 않음). `policy/intake-sources.json`에 `crawler_facebook` 추가(옛 입구는 Facebook 새 공고를 더 처리하지 않음). 회사 코드표의 지점 값: 회사 이름에 지점명이 없으면 지점 주소(`addressReader.companyBranch` — 등록 때·회사 코드 붙이기 공통, #7687·#7691이 지점 번호 2220 하나로 묶인 원인). 병합 뒤: 대표가 줄 공고 1건으로 실제 실행 → 받은 시각부터 앱 공개까지 실측 보고. ANTA #7687·#7691(비공개·핀 없음, 사유 미확인) 갱신과 다른 회사의 같은 건물 위치 재사용은 이번 범위 밖(대표 12-12). 옛 수동 등록 절차(공고 파일 + PR + `ops-insert-job`)는 새 공고에 쓰지 않는다.
- 12-12(Claude, 크롤링 세션): 대표 제공 Facebook 글 2건 — ① JoyThai(10-25 글)는 이미 #5342로 공개 중(같은 원문, 새 등록 없음) ② ANTA Bắc Ninh(10-14 글, 매장 2곳)는 지점별 공고 파일 2개(`fb-anta-vincom-bacninh-20261212`·`fb-anta-nguyen-gia-thieu-20261212`), 수동 등록 변환기(`scripts/ops/ingest-sql.mjs`)가 지점 식별 칸 `branch_location`을 입구로 넘김(입구는 11-24부터 지원). 병합 뒤 `ops-insert-job` 자동 등록 → 위치·직업분류·공개는 입구·저장 뒤 보완이 판정. 사진 처리 미완료(매장 사진 파일을 세션이 받지 못함). 첫 등록은 R3(출처 근거 없음)로 거절돼 출처 기록 `Lee 확인(원문 Facebook, 작성자 …)`을 넣음 — 봇 병합은 `ops-insert-job`을 자동으로 부르지 않으므로 병합 뒤 수동 실행(파일 이름 지정).
- 12-12(Claude, 크롤링 세션): Muaban 1차 5건 원문 대조(조회 `read-intake-outcomes`·`read-intake-source-compare`·`read-map-search-recent`, 실행 48928681542·48935910421·48937598746) — 수집·회사·급여·직업분류·중복·공개는 원문과 일치, 어긋난 곳은 위치 판정. 수정 1: 행정구역만 적힌 주소는 사업장 위치 기억을 묻지 않음(`autoLocationResolver` ⓪ + `addressReader.areaOnly`, #7667 사례 `siteMemory.test.ts` 6번, CLAUDE.md 「공고 위치 확인 프로세스」 5 ①-2). 남은 것: 체인 매장 규정(행정구역뿐 주소 + 지도에 같은 이름 1곳 — 대표 결정 가/나)·71435723 장애 원인 기록·받는 곳 보류 재확인·제외 사유 기록(`locationRecord`)·공개 중 #7667·#7513 핀(대표 결정). Facebook 미리 보기는 12-08 로그인 만료·계정 잠금 그대로 — 대표 캡처로 실제 사례 확보 예정(저장 없는 시험 실행으로 대조).
- 12-11(Claude, 크롤링 세션): 크롤링 재구축 #1503(공고 1건 읽은 뒤 3분 안 앱 공개, 대표 결정 7건은 이슈 본문) 3·4단계(#1504) — 처리 엔진(`src/lib/intakeEngine.ts`, 입구의 새 공고 판정을 그대로 옮김·AI 읽기 동시 실행·529만 재시도), 원문 대조 한 곳(`sourceVerbatim.ts`), 받는 곳 `/api/intake`(받기 전용 열쇠 `INTAKE_RECEIVE_KEYS`, `api/_lib/intake-runtime.mjs`·`intake-store.ts` — 보류함·수집 원본·같은 공고 판정을 파이썬 입구와 같은 줄 모양으로, 서버 묶음 `dist/api-intake`), 저장 없는 시험 실행 `intake-shadow.yml`. 급여·근무시간 AI 판독기(`read-pay-time-ai.mjs`)는 고치지 않음(고치면 기존 공고를 다시 읽음). #1504는 12-11 병합. 저장 즉시 공개(5-1)와 공개 뒤 화면 감사·자동 비공개(5-2)는 PR #1507 하나(대표 Approve 대기 — DB 함수 `job_intake_publish`·R7 좁힘·규정 문서 「크롤링 받는 곳·저장 즉시 공개」·감사 내림 판정 `screenAudit.auditTakedown`, 검사표 규칙 파일·다시 읽기 지문 파일은 master 그대로라 기존 공고 재검사 없음). #1507은 12-11 병합·운영 DB 적용·운영 검사 성공. 받기 전용 열쇠 2곳 등록(대표)·저장 없는 시험 실행 통과(3-5, 결과는 #1503 댓글). 5-4(받는 곳이 끝낸 공고를 등록 뒤 보충이 다시 판독하지 않게 — `intake-finish.doneMarks`가 보충의 지문을 같이 남김)는 PR 진행 중. 연결 검증 `scripts/ops/intake-audit-e2e.mjs`(격리 스택 21/21: 전화번호 노출·상세 안 뜸만 자동 비공개, 조회 장애 때는 내리지 않음), 5-2 이력은 브랜치 `claude/intake-stage5-1503`에도 보존. **수집기는 아직 연결 안 함**(7단계), 자동 크롤링 OFF 그대로, 파이썬 입구·보류함 재확인은 그대로. 승인 판정기 오판정(검사기 목록 못 읽음) #1506.
- 12-10(Claude): 강제 작동 판정 PR — 승인 판정기가 정책 데이터 값 줄 추가·변경·삭제와 비밀키 범위 확대(새 열쇠·다른 단계/잡·SERVICE_ROLE)는 대표 Approve, AI 지시문 수정·이미 쓰던 같은 열쇠 재참조는 자동으로 판정(시험 ⑭ 23경우, 대표 정정: 정책 낱말 추가·같은 단계 명령 변경도 승인). E2E 시험 공고(원문 주소 = `scripts/ops/*-e2e.mjs#표시`)는 자동 처리 대상(`auto-cutoff.mjs`)에서 뺌(fill-scope 시험). 대표 Approve 대기.
- 12-10(Claude): 승인 구조 개선 — 운영 지정 SQL(`scripts/ops/jobs/*.sql`) 병합 즉시 자동 실행: 읽기 전용 조회는 대표 개입 0회, 고치기는 approval-gate 대표 Approve 1회(승인 요청에 대상 행·칸·값·SQL), 실행 직전 승인 커밋 내용 재확인·대상 공고/바뀐 칸 DB 확인으로 범위 초과 시 전체 취소. 근무일 원복 6건 운영 반영 완료(ops-run-sql 48490099727~48490213428), #7579·#7580은 E2E 시험 공고(크롤링 아님). 자동 크롤링 OFF 유지.
- 12-09(Claude): 공고 처리 구조 정상화 PR — 상세요강 보충·AI 칸 판정·검사표가 '바뀐 공고만' 고르고(`scripts/ocr/fill-scope.mjs`·`inspect-scope.mjs`), 기존 공고 전체를 읽던 대상 밖 읽기 전용 검사는 규칙 변경·하루 안전망에서만, `job-ocr-check.yml`의 중복 `workflow_run` 트리거·psql 설치 제거(DB 신호가 후처리 시작). 상세는 WORK_LOG 최상단.
- 12-10(Claude): 구조 정상화 후속 6항목 PR — 보류 공고 반복 검사·검사 대상 선별(`inspect-scope.mjs`)·직업분류 공유 키(제목|본문)·갈린 형제 맞춤·근무일 AI 읽기(`read-workdays-ai.mjs`)·업종 오류 재시도·DB 신호 자기 호출 제거(migration 2건, 승인 뒤 적용). 병합 뒤 운영 로그로 실측 비교.
- 크롤링 후보 공고 전체 삭제(대표 결정 12-06, 한 번만): research_artifacts의 location-hold(전부)·crawl-source 줄 삭제 migration `20261206120000_purge_crawl_candidates`, 같은 열쇠의 crawl-dedup 줄(출처·원문 주소·지점·원문 해시·원래 상태)만 남김(수집기는 읽지 않음, 규정 그대로). 순서 = 승인 기록 PR #1422 → 삭제 PR → 자동 적용. 삭제 전 건수 = `ops-run-sql.yml` name=read-crawl-candidate-counts(대표 실행), 전후 = migration NOTICE·운영 점검. LF 실증은 완료 조건에서 뺌.
- 2단계 주소 판독·위치 검색(Lee 12-06, #1421 병합): 주소 = '여기로 오라'고 한 곳(근무지 이름표 줄 → 면접 장소, 본사·연락처 줄 제외, 같은 곳이면 빠진 정보 없는 줄), Google 검색어 ① 회사+주소 → ② 찾아갈 곳 이름(Kho Maersk→Maersk) → ③ 회사 약칭(매장당 최대 3번, 판정 pickCompanyPlace 하나), 못 찾음은 원문(+포스터) 1회 재판독·새 근거일 때만 1회 재검색 뒤 제외(rejected, 원문·실패 단계·지도 후보 기록), 기술 장애 상한(한도 14일·그 밖 3번·등록 오류 3번). 규정 문서(CLAUDE/AGENTS/RULES_CORE) 같은 PR.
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
- 12-04(Claude, 앱 세션, 3차): 브랜드 채용관 확대 구현 준비 — `job_brands.apply_logo_to_jobs`(새 브랜드는 공고 대표 이미지 불변, 기존 domain 브랜드 true)·`data/brand-candidates.json` 78건·`scripts/ops/brand-candidates.mjs` 점검/등록 SQL 초안(설계 `docs/design/brand-hall-expansion.md` v2). 27업종 목록 수신·반영(`job_brands.industry`·`src/data/brandIndustries.ts`·후보 업종 배정, 기존 7분류 재분류 0). 28업종(유아용품 포함)·관리자 업종 직접 선택·공식 사이트/로고/별칭 충돌 확인 도구(`brand-logo.yml mode=verify`)·1차 11개 등록 migration·운영 검사(`brand-hall-check`)를 통합 PR 하나로 처리(#1384) — 새 업종 화면 묶음은 `industry`(상위 묶음 `category`는 DB 호환), 디자인 변경 0. → **12-09 대표 결정으로 '새 브랜드 기본 꺼짐' 폐기**(로고 등록 브랜드는 기존·신규 공고 모두 자동 적용, #1436).
- 12-03(Claude, 크롤링 세션): 덧대기 관리 결정 0008 시행(#1381 — 예외는 정책 색인 `exceptions` 등록부에 EX 번호·원인·범위·삭제 조건, 코드 예외는 대표 Approve). 전수조사 #1380 묶음 1~4 누적, 정리 PR #1382. 크롤링 시험 기간(하루 상한 해제) 추출 계속, 회사 칸 담당자 이름 오판 #1385 수정. 저장·공개는 대표 승인 실행(save_run_id)만.
- 12-03(Claude, 크롤링 세션, 2차): 덧대기 방지 보완(대표 승인) — 공고 번호 예외 검출을 파이썬 get("id")·SQL migration·워크플로까지, 기존 코드 연속 복제 차단, 크롤러 REST 직접 쓰기 차단(blocks.test), 회사·직종·지역 값 비교·짧은 복제·엔진 우회 의심은 '검토 필요'(checks 경고+approval-gate 대표 확인), gate `.exec(`·`$eval(` 오탐 제거. #1380 34건 재검증·최근 병합 60건 재생(오탐 0, 실제 복제 1)은 #1380 댓글. 시험 PR #1398·#1399는 닫힘, 시험 브랜치 2개는 프록시가 삭제 거부(대표 GitHub 화면에서 삭제).
- 12-04(Claude, 크롤링 세션): Codex P1 2건 보완 — 예외 등록부 개별 예외 단위(`match`, 예외 줄마다 등록·지운 예외의 남은 등록 차단), 공통 엔진 우회 의심을 approval-gate 대표 확인에 연결(신뢰 master 사본의 판독 함수 소유 파일, approval-checks sparse에 src·crawler·api·policy). 42건 하네스·최근 병합 80건 재생은 #1380 댓글.
- 12-04(Claude, 크롤링 세션): #1389 D·C 정리 PR — 로그인·OTP 시험 코드·워크플로 제거(대표 Approve 대상), 모집지역 라벨 꼬리는 서버 `addressReader.readSiteAddresses` 한 곳(수집기 `label_merged` 표시 줄만), 실제 수집분 대조로 회귀 1건 찾아 수정. #1411 병합·실제 원문 Artifact 35개 대조 이상 없음·비밀값 삭제(대표)로 #1389·덧대기 방지 작업 종료.
- 12-05(Claude, 크롤링 세션): 신규 크롤링 중단(대표 12-05) 상태에서 기존 39건 원문 전수 대조 — audit 재추출(저장 없음) 47470361730·47470570246·47471933401, 공통 엔진·기존 어댑터 수정 PR #1415(연락처 블록·가린 번호·주소 중복·Muaban/Chợ Tốt 칸·이메일 연락처 보류 판정·로봇 확인·회사 이름), 대조표·등록 판정은 #872 댓글 7430906217(가능 1 LF·후보 1·불가 37).
- 12-05(Claude, 크롤링 세션, 2차): 수집 원본 보존 — 기존 비공개 `research_artifacts`에 종류 `crawl-source`(보류함과 달리 재확인 대기열 아님)로 원본 전문·원본 주소·처리 이력(수집·등록·보류·저장 안 함·거부)을 보관(`ingest_gateway.archive_source`), `crawl-chotot-probe.yml` archive 잡(수집 직후·지난 실행 `archive_run_ids`), 관리자 조회 `api/admin?action=crawl-source`. 기존 39건은 master 실행 4개(47109207730·47109906414·47110497746·47111570996, 임시 파일 만료 12-10)에 모두 있음 — PR 병합 뒤 대표가 archive_run_ids로 1회 실행해야 서버 보존.
- 12-05(Claude, 크롤링 세션, 3차): #1416 병합·39건 보관(run 47496351075, 39/39 일치) 뒤 후속 — 원문 판(versions: 최초는 payload, 바뀐 원문은 한 번씩)·같은 사건 접기, 등록 입구가 예외로 끝나 DB가 원문 기록(job_ingest_raw)까지 되돌리는 경로·숨김 검증 저장·vieclam24h 정책 제외/처리 실패를 crawl-source에 보관, crawl.yml·crawl-facebook-one 수집 직후 archive 잡, 관리자 조회 실증 잡(`crawl-chotot-probe` admin_check, 기존 관리자·구직자 계정).
- 12-05(Claude, 크롤링 세션, 4차): 크롤링 공통 규정(#872 댓글 7438323406) — 핵심 정보 사전 검사(마감→연락처, `job_criteria.core_hold_reason`·`has_contact` 한 곳)를 등록 입구 `ingest_job`이 위치 확인·AI·등록 전에 실행(연락처 없음 = 보류함 review·no_contact, 시험 예외 없음), Vieclam24h/VietnamWorks 수집기는 위치 조회 전에 같은 판정, payload_save는 분류 전에, 보류 재확인(retry_held)도 연락처 없으면 등록 안 함, 수집 요약은 연락처 있는 공고만 유효 실적. 기존 39건 원문: 30 no_contact 보류·9 통과(#29 이메일). 검증 저장(#884 B안)은 이제 아무것도 저장 안 함 — 존폐는 대표 결정.
- 12-05(Claude, 크롤링 세션, 5차): #1418 후속 연락처 유효성 — 통과 9건 전수 대조(CareerLink 7 = 사이트 헤드헌팅 상담원 번호, 회사 감춤이라 회사 판정에서 보류 / LF = 인사팀 번호 / Phú Thái = 회사 도메인 이메일). 사이트 자체 연락처(첫 화면 대표·상담 번호·이메일)를 표시만 빼고 등록 판정에는 안 빼던 것을 `vieclamnhamay_probe.site_contacts`→`marketplace_parse.body_contact`·`sites_extract.contact_text` 한 경로로(정기·브라우저·단건 payload·원문 대조 공통). 39건 전후 판정 동일(9 통과). Việc Làm Nhà Máy 5건은 채용 담당 번호가 로그인 가림, 회사 정보 칸에 기업 대표번호 공개 — 인정 여부 대표 결정. 단건 후보 = LF(마감 12-10, save_run_id 47109207730 대표 실행).
- 12-05(Claude, 크롤링 세션, 6차): 기존 DB 중복 검사를 연락처보다 먼저 — Vieclam24h 수집기의 기존 공고 대조(load_existing_lookup_maps·match_existing_row)를 등록 입구로 옮겨 `ingest_gateway.known_job`이 마감·연락처 검사 전에 실행(같은 원본 글+같은 지점만 같은 공고, 실행당 수집원별 조회 1번, 규칙 코드 existing_job), payload_save 저장 실행·Facebook 저장도 같은 순서. 직업분류 공통 규칙에 생산 감독(3122 Giám sát viên sản xuất: 팀장·조장·감독 + 라벨·포장·생산·라인) 추가 — LF가 경력 줄 "Đóng gói"로 9321이 되던 것 해소. 39건 DB 중복 조회 SQL `scripts/ops/jobs/read-new-source-candidate-dup.sql`(병합 뒤 대표 ops-run-sql 실행). LF 단건 저장은 그 뒤 대표 실행(save_run_id 47109207730, 12-10 만료), #1173은 실증 전 재개 안 함.
- 12-07(Claude, 크롤링 세션): Facebook 새 계정 쿠키(대표 등록)로 박닌 그룹 읽기 성공·1건 저장(7485 Bún Chả Bà Vạn, 위치 Google)·공개 확인. 7485 아이콘 문제 = AI는 맞게 읽었으나 낱말표가 거부(2번째, 5421에 이어) → `appliedFlags`로 방법 변경(PR 대표 Approve 대기). 다른 항목(급여·근무시간 등)의 AI↔낱말 규칙 충돌은 미확인. Facebook 쿠키는 새 계정이라 제한 이력(신원 확인 팝업) 있음 — 접속 최소화.
- 12-07(Claude, 크롤링 세션, 2차): #1449 병합·운영 확인(7485 기숙사·식사 켜짐). 추가 1건 저장 시도 3번 모두 거절(Haidilao·Cơm Thố·JANGWON — 규칙이 먼저 읽은 틀린 회사 이름으로 위치 검색, 저장 0). 방법 변경(결정 0010, 대표 지시): 원문에서 읽는 회사 이름은 AI가 원문 전체로 먼저 읽고 규칙·3회 동의 제거, 원문 글자 대조만 유지. PR 대표 Approve 대기 → 병합 뒤 `crawl-facebook-one.yml` 미리 보기→저장으로 1건씩 실증(키 ANTHROPIC_API_KEY는 ops-keys 필요).
- 12-08(Claude, 크롤링 세션): #1452 병합·운영 검사 성공. Facebook 미리 보기는 로그인 쿠키 만료로 막힘(대표 쿠키 재등록 대기). Muaban 비로그인 20건 모두 연락처 없음(hold_review no_contact, 등록 0건), 로그인은 캡차로 자동화 불가 → 시험 코드 정리. 다음 수집원 순서는 대표 지시.
- 12-08(Claude, 크롤링 세션, 2차): Muaban 연락처 자동 확보(#1462)·주소 같은 곳 비교(#1464). 저장→게시 검증: 공고 #7513(Vinamilk)이 검사표 통과·화면 대조 ok·**공개**(https://viecganban.vn/viec-lam/sb-7513, 운영 PC·모바일 200, detail-read 48050869322). 막힌 원인 2개 — ① 근무지 줄을 같이 등록하면 `refresh_cache`가 만든 deferred 줄을 `map_r1_claim_job_v2`가 1시간 거부해 핀이 매시 15분 재시도(최대 1~2시간 뒤)로만 생김(미수정, DB 함수 변경이라 대표 승인 대상, #1468) ② 검사표 식사 낱말표가 "đảm bảo an toàn"을 오탐(#1470 수정·병합). #7520(Yuzhan)은 비공개: 핀 12:15 재시도 대기 + 직업코드 없음(규칙에 포장·bao bì 없음 — 규칙 변경은 별도 지시, 대표 결정). 정기 크롤링 재개 안 함. SPX는 #1466. 토큰 재시험 2회(12-08 11:12Z 1차 실행 48047465261·12-09 07:12Z)는 예약 그대로.
## 다음 할 일 3개
0. (실행 가능) #1503 8-2 덧대기 등록부 정리 → 8-3 겹치는 DB 트리거·8-4 공개 쓰기 경로 통합 검토(STRICT — migration PR·대표 Approve) → 마지막에 실제 크롤링·3분 공개 검증(대표 재개 결정, 자동 크롤링 OFF 유지).
0. (실행 가능) #1503 7단계: Muaban 전환 병합·운영 검사 성공(#1515). 나머지 수집기 연결(스위치 분리 `intake_sources`·Vieclam24h·Facebook 저장 단계 넘기기·한국 수집원 제외·저장 워크플로 열쇠 줄)은 묶음 PR(대표 Approve 대기) — 스위치 값은 Muaban뿐. 다음 = Muaban 1차 5건 실행(대표 승인, `crawl-chotot-probe.yml` `source=sites` `urls="extract seen 3 budget=5"`) → 7-4·7-5 판정 → 수집원별 전환(Chợ Tốt `crawler_chotot` → 일반 사이트 `intake_sources: ["site"]` → Vieclam24h → Facebook). 8단계 전 필요: 받는 곳 보류 줄 다시 확인 이관(의존 관계 `docs/plans/2026-12-12-old-crawl-path-dependencies.md`). 자동 크롤링 OFF 유지. #1510은 닫을 대상.
0. (삭제 PR 병합 뒤) migrations-apply 실행 기록의 삭제 전·후 건수와 운영 점검 결과를 대조해 보고.
1. (실행 가능) 2단계 PR(#1421 병합됨) 운영 검사(deploy-verify) 확인. LF 실증은 완료 조건에서 뺌(대표 결정 12-06 크롤링 후보 공고 전체 삭제, #1423).
1. (실행 가능) 출시 전 점검 PR 병합·배포 뒤: `play-review-prep.yml step=final`(운영 점검, 로그인 유지 포함)·`step=store`(지도 화면 재생성) 실행 → 결과를 #1031 11 행에 반영, 광고 '아니요'·데이터 보안 답변 확정 기록.
2. (실행 가능) 크롤링은 별도 세션이 맡음 — 보호 경로 후보(미사용 크롤러 CLI 삭제·판정 칸 쓰기 정리)는 같은 파일 충돌이 실제로 있을 때만 순서 조정, 필요하면 #1171 범위·선행조건대로 기존 ai-task 큐로 올린다.
3. (실행 가능) blocks.md가 확정 결정(7241197108·7250344307·7250377386)과 어긋나지 않게 유지.
- 대기: 대표 = LF 단건 저장 실행(save_run_id 47109207730, 12-10 전)·Việc Làm Nhà Máy 기업 대표번호 인정 여부·CareerLink 상담원 번호 처리 / #884 검증 저장은 #1173 재개·안정화 뒤 존폐 / 대표 = #1415 `@codex review`·LF 저장 실행(save_run_id 47109207730, 마감 12-10 전)·신규 크롤링 재개 결정·직업분류 본문 낱말 판정 규칙 결정 / 대표 = 크롤링 저장 실행(47111570996)·#1173 재개 결정 / 대표 = 브랜드 채용관 통합 PR Approve(DB 구조 2건 + 워크플로 + 업종 CHECK 정리의 파괴적 문장 승인 기록 `.github/approved-migrations.json`)·FPT Shop 등 나머지 후보는 공식 사이트 접속 가능한 실행기에서 재확인(#1384) / 대표 = #1333 Approve / 운영 앱 화면 확인(02)·사진 공급과 `all_jobs` 승인·`dich_vu` 카페 후보 규칙 결정(06)·Google 개발자 신원 확인(11, AAB 만료 12-12 07:47 UTC). 한국 일자리 신규 설계는 별도 세션, 크롤링은 크롤링 세션. 외부 = 실제 기업 공개 공고(08~10 운영 실증). B단계는 확정 실행 항목이 아니라 착수 조건 충족 시 개별 검토.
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
0. (병합 뒤) 근무일 원복 SQL 3개(`scripts/ops/jobs/revert-workdays-{5595,5931,7444}-20261210.sql`)는 대표가 ops-run-sql로 실행 → 다음 job-ocr-check 로그에서 자기 신호 0·AI 호출/재사용 횟수 확인.
1. (실행 가능) 새 후보·새 사진·공개 기업 공고가 생기면 해당 대기 항목(#701 체크리스트)을 풀어 실제 결과만 확인.
2. (실행 가능) 대표 결정이 나온 항목 처리: 보안 조사 후속 수정 PR(채팅 보고 기준, 승인 뒤), #1173 정기 저장 재개.
3. (실행 가능) AAB 만료 전(12-12) Google 승인이 안 나면 재빌드 일정만 확인.
- 대기: 대표 = 운영 구조 지문 재확인(`ops-run-sql` `schema-catalog-read`·`schema-function-lines-read` 2회, 그 뒤 대조는 Claude) / Google 신원 확인 승인·#1173 승인(단건 게시·운영 검증 뒤)·B단계 착수 직전 Supabase 백업/PITR 확인. `GH_SECRETS_TOKEN` 삭제는 `jobi-ops` 사용처 확인 불가라 보류. 외부 = 연락처 있는 후보(실제 공고 원문 제공 시 기존 등록 경로로 단건 사전 검증)·Facebook 계정 정상화·실제 사진 묶음.
## 3. 필수 규칙
- CLAUDE.md·.claude/RULES_CORE.md 먼저(「지점별 독립 공고」「위치 확인 우선순위」「지도 위치 절대 원칙」「운영 DB 직접 접근 금지」「자율 완주 및 승인 게이트 원칙」). 확인한 것만 [직접 확인]/[기존 기록]/[추정].
- 운영 DB 변경은 migration + production_check 경로만, 위치 줄은 write_location만, 새 공고는 ingest_job만. 데이터 삭제 금지.

## 2026-12-13 · TopCV pilot snapshot

# 2026-12-13 · TopCV · test-feature

## 현재 상태
- GitHub test-feature에서만 시험. 운영·DB·예약 작업 변경 없음. 이전 인계 전문은 WORK_LOG.md에 보관.
- crawler/topcv.py는 기존 sites_extract, marketplace_parse, payload_save, seen_state, intake_send를 사용한다. crawl_topcv.py는 기존 Vieclam24h 수집기다.
- python crawler/topcv.py 기본값은 모의 자료다. 링크 8개 → 4건 중 연락처 있음 1, 검토 1, 마감 1, 구조 자료 없음 1. 실측 수율이 아니다.
- TopCV robots.txt 접속은 네트워크 터널 403. 실제 페이지 구조·수집 및 재게시 허용 범위 미확인. 실제 수집·등록·배포 0건.

## 다음 할 일 3개
1. TopCV 수집·재사용 허용 범위 또는 기업 제공 자료 확보.
2. 허용된 표본에서 URL·JSON-LD·연락처·근무지 정확도와 중복률 확인.
3. 사용자 검토 후 별도 시험 환경에서 저장·갱신·마감 처리와 운영 전환 여부 결정.

## 필수 규칙
- 사용자 승인 전 master 병합·운영 반영 금지. 운영 DB 직접 접근 금지. 비밀값·원문 로그 금지.
- 접근 제한 시 중단. 기존 공고 틀·지점별 판정·지원 연락처 기준 유지. 원본 채용사이트 연결 금지.

## 2026-12-13 · TopCV worker snapshot

# 2026-12-13 · TopCV worker · test-feature

## 현재 상태
- crawler/topcv_worker.py 로컬 초안 현황판과 주기 실행 구현. RAM 보관, 모의 자료 및 허용 HTML 시험. 11개 시험 통과. 실제 상시 실행은 미활성.
- GitHub test-feature에서만 시험. 운영·DB·예약 작업 변경 없음. 이전 인계 전문은 WORK_LOG.md에 보관.
- crawler/topcv.py는 기존 sites_extract, marketplace_parse, payload_save, seen_state, intake_send를 사용한다. crawl_topcv.py는 기존 Vieclam24h 수집기다.
- python crawler/topcv.py 기본값은 모의 자료다. 링크 8개 → 4건 중 연락처 있음 1, 검토 1, 마감 1, 구조 자료 없음 1. 실측 수율이 아니다.
- TopCV robots.txt 접속은 네트워크 터널 403. 실제 페이지 구조·수집 및 재게시 허용 범위 미확인. 실제 수집·등록·배포 0건.

## 다음 할 일 3개
1. TopCV 수집·재사용 허용 범위 또는 기업 제공 자료 확보.
2. 허용된 표본에서 URL·JSON-LD·연락처·근무지 정확도와 중복률 확인.
3. 사용자 검토 후 별도 시험 환경에서 저장·갱신·마감 처리와 운영 전환 여부 결정.

## 필수 규칙
- 사용자 승인 전 master 병합·운영 반영 금지. 운영 DB 직접 접근 금지. 비밀값·원문 로그 금지.
- 접근 제한 시 중단. 기존 공고 틀·지점별 판정·지원 연락처 기준 유지. 원본 채용사이트 연결 금지.

## 2026-12-13 · TopCV single URL snapshot

# 2026-12-13 · TopCV worker · test-feature

## 현재 상태
- crawler/topcv_worker.py 로컬 초안 현황판과 주기 실행 구현. RAM 보관, 모의 자료 및 허용 HTML 시험. 12개 시험 통과. 실제 상시 실행은 미활성.
- GitHub test-feature에서만 시험. 운영·DB·예약 작업 변경 없음. 이전 인계 전문은 WORK_LOG.md에 보관.
- crawler/topcv.py는 기존 sites_extract, marketplace_parse, payload_save, seen_state, intake_send를 사용한다. crawl_topcv.py는 기존 Vieclam24h 수집기다.
- python crawler/topcv.py 기본값은 모의 자료다. 링크 8개 → 4건 중 연락처 있음 1, 검토 1, 마감 1, 구조 자료 없음 1. 실측 수율이 아니다.
- www.topcv.vn 접근 적용. robots.txt HTTP 200. 첫 목록 42개 ID, 2회에 상세 4건 확인. 별도 URL 1건 포함 5건 모두 직접 연락처 미검출. 재게시 권한 미확인. 게시 0건.

## 다음 할 일 3개
1. TopCV 수집·재사용 허용 범위 또는 기업 제공 자료 확보.
2. 직접 지원 경로가 없는 자료 처리 방침 확정.
3. 사용자 검토 후 별도 시험 환경에서 저장·갱신·마감 처리와 운영 전환 여부 결정.

## 필수 규칙
- 사용자 승인 전 master 병합·운영 반영 금지. 운영 DB 직접 접근 금지. 비밀값·원문 로그 금지.
- 접근 제한 시 중단. 기존 공고 틀·지점별 판정·지원 연락처 기준 유지. 원본 채용사이트 연결 금지.

## 2026-12-13 · cloud preview snapshot

# 2026-12-13 · TopCV worker · test-feature

## 현재 상태
- test-feature 전용 crawler/topcv_preview.py 포트 3000 /test. 운영 도메인 연결 없음. RAM 초안, 운영 API와 DB 쓰기 없음.
- crawler/topcv_worker.py 로컬 초안 현황판과 주기 실행 구현. RAM 보관, 모의 자료 및 허용 HTML 시험. 12개 시험 통과. 실제 상시 실행은 미활성.
- GitHub test-feature에서만 시험. 운영·DB·예약 작업 변경 없음. 이전 인계 전문은 WORK_LOG.md에 보관.
- crawler/topcv.py는 기존 sites_extract, marketplace_parse, payload_save, seen_state, intake_send를 사용한다. crawl_topcv.py는 기존 Vieclam24h 수집기다.
- python crawler/topcv.py 기본값은 모의 자료다. 링크 8개 → 4건 중 연락처 있음 1, 검토 1, 마감 1, 구조 자료 없음 1. 실측 수율이 아니다.
- www.topcv.vn 접근 적용. robots.txt HTTP 200. 첫 목록 42개 ID, 2회에 상세 4건 확인. 별도 URL 1건 포함 5건 모두 직접 연락처 미검출. 재게시 권한 미확인. 게시 0건.

## 다음 할 일 3개
1. TopCV 수집·재사용 허용 범위 또는 기업 제공 자료 확보.
2. 직접 지원 경로가 없는 자료 처리 방침 확정.
3. 사용자 검토 후 별도 시험 환경에서 저장·갱신·마감 처리와 운영 전환 여부 결정.

## 필수 규칙
- 사용자 승인 전 master 병합·운영 반영 금지. 운영 DB 직접 접근 금지. 비밀값·원문 로그 금지.
- 접근 제한 시 중단. 기존 공고 틀·지점별 판정·지원 연락처 기준 유지. 원본 채용사이트 연결 금지.
# 2026-12-13 · TopCV worker · test-feature

## 현재 상태
- 운영용 /test는 별도 release/topcv-admin-preview에서 관리자 인증 후 메모리에서만 처리. 병합과 실제 반영은 GitHub 확인 필요.
- test-feature 전용 crawler/topcv_preview.py 포트 3000 /test. 운영 도메인 연결 없음. RAM 초안, 운영 API와 DB 쓰기 없음.
- crawler/topcv_worker.py 로컬 초안 현황판과 주기 실행 구현. RAM 보관, 모의 자료 및 허용 HTML 시험. 12개 시험 통과. 실제 상시 실행은 미활성.
- GitHub test-feature에서만 시험. 운영·DB·예약 작업 변경 없음. 이전 인계 전문은 WORK_LOG.md에 보관.
- crawler/topcv.py는 기존 sites_extract, marketplace_parse, payload_save, seen_state, intake_send를 사용한다. crawl_topcv.py는 기존 Vieclam24h 수집기다.
- python crawler/topcv.py 기본값은 모의 자료다. 링크 8개 → 4건 중 연락처 있음 1, 검토 1, 마감 1, 구조 자료 없음 1. 실측 수율이 아니다.
- www.topcv.vn 접근 적용. robots.txt HTTP 200. 첫 목록 42개 ID, 2회에 상세 4건 확인. 별도 URL 1건 포함 5건 모두 직접 연락처 미검출. 재게시 권한 미확인. 게시 0건.

## 다음 할 일 3개
1. TopCV 수집·재사용 허용 범위 또는 기업 제공 자료 확보.
2. 직접 지원 경로가 없는 자료 처리 방침 확정.
3. 사용자 검토 후 별도 시험 환경에서 저장·갱신·마감 처리와 운영 전환 여부 결정.

## 필수 규칙
- 사용자 승인 전 master 병합·운영 반영 금지. 운영 DB 직접 접근 금지. 비밀값·원문 로그 금지.
- 접근 제한 시 중단. 기존 공고 틀·지점별 판정·지원 연락처 기준 유지. 원본 채용사이트 연결 금지.
