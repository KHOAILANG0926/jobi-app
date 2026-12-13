# 2026-12-13 · TopCV worker · test-feature

## 현재 상태
- test-feature 목록 입력은 /viec-lam-tot-nhat 20건씩 진행, 정지·계속 가능. Cloud 실제 첫 목록 46건 및 다음 페이지 링크 확인, 상세 2건 초안 확인. PR #1546은 단건 버전. 게시 없음.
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
