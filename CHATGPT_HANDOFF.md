# HANDOFF — 2026-12-03 (Claude) · #1388 덧대기 정리(#1380 D·C)
## 1. 현재 작업
- 이슈 #1388: #1380 덧대기 전수조사의 실행 가능 정리 2건 — D(삭제된 공고 4828 전용 틀 목록 제거), C(성 이름·별칭 이중 관리를 policy 자료 한 곳으로 통합). 결정 0008에 따라 한 PR로 묶되 화면·수집 결과 변화 없음.
## 2. 변경 내용
- D: `src/lib/jobQuyenLoi.ts`의 `ALBAMON_LAYOUT_JOB_IDS` 삭제, `usesAlbamonLayout`은 기준 공고(sb-4824)만 기존 틀, 나머지 전부 4칸 틀(결과 동일). `jobDetailSections.test.ts`는 목록 단언을 빼고 틀 판정 시험(4828→4칸 틀, KDA→기존 틀, 기준 공고 1건뿐, 목록 export 없음)을 추가.
- C: 새 `policy/province-names.json`(provinces 63개 별칭 + listing 29개 성의 이름·중심 좌표·영어 표기 정규식, 값·순서는 기존 그대로). 크롤러는 `crawler/province_names.py`로 읽어 `job_quality.py`의 `LISTING_CITY_KEYWORDS`·`PROVINCE_COORDS`·`_PROVINCE_ALIASES`를 대체, 화면은 `src/lib/provinceNames.mjs`(+d.mts)로 읽어 `administrativeArea.ts`의 `ADMINISTRATIVE_AREAS` 별칭과 `originalProvinceAliases.ts`(통로만 남김)에 연결. 경계·대표점 자료(originalProvinceBoundaries.ts)는 그대로.
- 시험 추가: `crawler/test_job_quality.py test_province_names_single_source`, `administrativeArea.test.ts` 정책 파일 일치 시험, `originalProvinceAliases.test.ts`가 정책 파일 key·aliases와 경계 자료 대조.
## 3. 테스트 결과
- 이 실행에서는 샌드박스 검사 스크립트·python 실행이 권한으로 막혀 tsc/test/build와 Python 시험을 **실행하지 못했다**(미실행). 게시 뒤 CI 필수 검사로 확인해야 한다. 값 옮김은 기존 소스 값과 한 줄씩 대조해 작성함.
## 4. 발견된 문제
- 경계 자료(`originalProvinceBoundaries.ts`, 395KB)에 aliases가 아직 남아 있다(정책 파일과 같은 값인지 시험이 지킴). 파일을 다시 만들지 않으려고 이번 범위에서는 지우지 않음.
- `.claude-out/gen_province.py`는 정책 파일 생성용 임시 스크립트였으나 이 실행에서는 삭제 권한이 없어 남아 있다 — 게시 전 제거 필요.
## 5. 다음 결정사항
- 경계 자료의 aliases 필드까지 지울지(파일 재생성 필요) 대표 판단.
- #1380 나머지 묶음(A/B/U) 정리는 PR 하나씩 계속.
