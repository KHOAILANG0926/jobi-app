# HANDOFF — 2026-11-29 (Claude) · 이슈 #1227 Muaban·Chợ Tốt 파싱·정규화·변환 (로그인 없이 가능한 부분)
## 1. 현재 작업
- #1227: `crawler/`에 Muaban·Chợ Tốt 목록·상세 파싱 → 공통 칸 정규화 → 기존 등록 입구(`ingest_gateway.py`)용 job 변환 → 중복 키. 네트워크·DB·로그인 없음, 정기 실행·저장·새 워크플로 없음(수집 재개는 #1173 Draft 유지).
## 2. 변경 내용
- 새 `crawler/marketplace_parse.py`(순수 함수), 새 `crawler/test_marketplace_parse.py`, 새 `crawler/fixtures/`(Muaban 목록·상세 3종, Chợ Tốt 목록·상세 3종, 번호는 가짜).
- 연락처: 로그인 칸(phone·contact)은 읽지 않고, 고용주가 본문에 적은 휴대폰 번호(기존 `extract_phones`)만 쓴다. 없으면 `hold_review`(no_contact) → 기존 보류함 규칙. 회사·주소·급여는 기존 한 곳 읽기(companyReader·addressReader·salaryReader)에 맡김. 중복 키 = (원문 식별자, 정규화 주소) 쌍.
## 3. 테스트 결과
- [미실행] 이 실행 환경에서 `python3`·`sandbox-run.sh`가 권한 승인에 막혀 시험·tsc·test·build를 하나도 실행하지 못했다. 통과 주장 없음 — 게시 단계·PR 필수 검사에서 확인 필요.
## 4. 발견된 문제
- 시험을 `crawler/` 묶음에 연결하려면 `.github/workflows/crawler-cli-tests.yml`의 '수집기 단위 시험' 목록에 `python crawler/test_marketplace_parse.py` 한 줄이 필요하나 `.github/`는 이 실행이 못 고친다(사람 세션 대상) → 미연결.
- Chợ Tốt `source_url` 모양(`/<list_id>.htm`)과 급여 칸 이름은 픽스처 기준 가정이다(실제 응답으로 미검증).
## 5. 다음 결정사항
- 사람 세션: `crawler-cli-tests.yml`에 위 시험 한 줄 추가(자동 병합 대상 일반 워크플로 수정).
- 실제 공고 응답으로 필드 이름·본문 번호 사용 범위(본문에 적힌 번호를 연락처로 쓰는 것)를 대표가 확인하면 수집기 연결(#1173) 진행.
