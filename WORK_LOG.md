## 2026-12-14 — 사진 분류 영구 강제 (Claude)
- 요청: 대표 12-14 "일회성이 아니라 시스템에서 영구 강제" — 크롤링 AI가 근무환경·생산 제품을 분류·저장, 사진 배정은 저장된 분류만, 낱말 재판정 제거, 누락 시 임의 배정 금지, 기존 공고도 같은 체계, 위반 시 기존 검사 실패.
- 변경: DB `local_jobs.photo_class`+판정 쓰기 함수 허용 칸(STRICT, 대표 Approve) · `photoClass.mjs`·직업분류 AI 둘째 호출에 포함+단독 호출 · 받는 곳·기존 공고 보완·`fillPhotoClasses` · `cardPhoto`/`albamonTemplate`/배정기/점검이 저장된 분류만 사용(낱말표·Google 종류 재판정 삭제) · 정책 색인 P-PHOTO-CLASS.
- 검증: tsc·build·`npm test` 188/188(관련 시험 개정·추가). 폐기용 DB migration 시험은 CI.
- 남은 문제: 병합 뒤 `job-ocr-check`(all_jobs)로 기존 공고 분류 채우기 → 배정 dry-run/적용 → 운영 검사.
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
