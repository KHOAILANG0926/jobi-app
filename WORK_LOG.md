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
## 2026-11-28 — 앱 출시 준비·이미지 자동 등록·기업 지원 차단·크롤링 후보 확인(Claude)
- 요청(Lee 11-28): #1031 (2)~(5) 실제 검증, 이미지 자동 등록 서버 연결, 기업 계정 지원 차단, Android 업로드 키·AAB, 크롤링 후보 확보, 잔여 체크리스트.
- 변경: #1190·#1191 이미지 자동 등록, #1193·#1195·#1197·#1200 앱·지원 E2E, #1198 AI 표시, #1201 U0 원인 제거, #1202 기업 지원 차단(운영 적용), #1205 TWA 최소 버전, #1208·#1209 휴대폰 넘침, #1210 위치 사유 구분, #1171 A단계 설계 댓글.
- 검증 [직접 확인]: 각 PR 필수 검사·deploy-verify 통과, 운영 E2E run 46111182212, AAB 서명 run 46122665160, 근무조건 필터 공개 공고 30건.
- 남은 문제: 검증된 크롤링 후보 0, Google 승인 대기, 운영 권한 미확인 목록(대표 승인 읽기 전용 경로 필요). 상세 = #701 체크리스트 댓글.
## 2026-11-27 밤 — 전달 이미지 ZIP 23장 이미지 목록 등록(Claude)
- 요청(Lee 11-27): JOBI_images_all_2.zip을 #1180 이미지 관리(manifest)에 등록, 중복 제외, 이후 전달분도 같은 방식.
- 변경: data/industry-photos/manifest.json(23건 추가 — id·role·environment·ai·sha256 보존) / public/images/industry/<직무_환경>/ 23장 / scripts/images/register-images.mjs(재사용 등록 스크립트, sha256 검증·중복 건너뜀) / src/lib/managedImages.test.ts.
- 검증 [직접 확인]: 등록 23건·재실행 시 0건·23 건너뜀, ZIP 내·저장소 기존 그림과 해시 중복 0, tsc 0·npm test 148/148·build 통과. 사진 선택·화면 코드 무변경(group이 업종과 달라 선택에 안 쓰임).
- 남은 것: 업종·직무 코드(roles) 연결은 #1180 3단계(대표 승인). 이 브랜치는 #1180(claude/role-image-2) 위에 쌓임 — #1179→#1180 병합 뒤 병합.
## 2026-11-27 저녁 — 직무 중심 분류·대표 이미지 1·2단계(Claude)
- 요청(Lee 11-27): 분류는 실제 모집 직무 기준·category 의미 유지, 복수 직무 검색·중복 표시 금지, 이미지 ①세부 직무+환경 ②세부 직무 ③직무군 ④중립, 이미지 목록(manifest)으로 직무 코드·환경·출처 관리, 고정 배정 전용 칸, AI 표시 시안.
- 변경: #1179(jobRoles — roleCodes·대표 직무, 검색·필터·칩·지도 요약) 병합 / #1180(cardPhoto 선택 ①→④·managedPhoto, manifest v2, 무결성 시험, 깨진 그림 확인, JobDetail 잠금 해시) / #1182(representative_image_id migration+시험+production_check) — 대표 Approve 대기.
- 검증 [직접 확인]: 공개 공고 30건 변경 전·후 비교 27건 그대로·3건 변경(6337·5994·5368), 운영 검색 4개 필터 결과·중복 없음, 로컬 PG16 migration·local·production_check 통과, 로컬 화면 PC·모바일 상세 ④ 그림 확인.
- 남은 것: #1180·#1182 Approve, #1181을 v2 형식으로, 배정 단계·AI 표시·840장 등록(대표 승인·이미지 제작 후).

## 2026-11-27 낮 — Muaban·Chợ Tốt 읽기 시험·#921·#886 안 A 대조(Claude)
- 요청(Lee 11-27): Muaban 실제 읽기 시험, Chợ Tốt 병행, #921·#1071·#701 잔여, #886 안 A, #728 대조. 로그인 키 제공 안 함 확정.
- 변경: #1146·#1150·#1152·#1153·#1154(Muaban 읽기 시험 — 기존 crawl-chotot-probe.yml에 source 선택, 차단 오판·공고 객체·contact 칸 보정), #1149(#921 직무 이름 중간 Full Time 유지·근무기간 Khác가 근무 형태를 가리지 않음), #1119 종료·#916 종료.
- 검증 [직접 확인]: Muaban 실행 45949852814(목록 20건·상세 200·연락처 칸 없음)·Chợ Tốt 45946873966(전화 가려짐), 격리 시험 113개 통과, #921 운영 서버 글자 확인, #5342·#5437·#5368 공개 200·sitemap·검사표 문제 목록에 없음.
- 남은 것: #1071 슬롯 10 판정(10:40 UTC), 고용주·구직자 계정, Facebook 계정 보안 확인, 정기 DB 저장 재개(정상화 뒤).

## 2026-11-27 — 연락처 판정·슬롯 실증·위치 재사용 로그·#1119 분석(Claude)
- 요청(Lee 11-27): ① vieclam24h 연락처 판정 대조 ② #1071 즉시 검증 ③ #1086 호출 횟수 확인 수단 ④ #1119 자동 재공개 관계 ⑤ 예약 지연 확인, Muaban·Chợ Tốt 조사, #701 갱신.
- 변경: #1134(precheck trace·수집 로그 한 줄, crawler 시험의 details.json 생성 제거) / #1136(수집 요약 연락처·지원경로 판정 표기, 지연·자정·시간대 시험 42항목) / #701 현행본 갱신 — 대표 Approve 대기.
- 검증 [직접 확인]: 수집 30건 모두 전화 없음·#6699·#6700 공개 404, 검증 저장은 연락처 있는 공고를 설계상 거부(필터 오류 아님·표기 결함만), 운영 슬롯 실증 45925174754 수집·45925195797 crawl skipped, 예약 지연 관측 최대 10h18m, #1119 재공개 경로 job-inspect.mjs 한 곳(수단 없음 → 보류 유지).
- 남은 것: #1134·#1136 Approve·병합·배포, 예약 실행 제목 확인, #1086 운영 실증, 연락처 있는 공고 검증(수집원 필요), 대표 SQL 실행.

## 2026-11-27 새벽 — #1124 병합·#1086 병합·검증 저장 2회(Claude)
- 요청(Lee 11-26): #1086 병합·운영 확인, 외부 호출 0건·다른 지점 미혼용 실증, vieclam24h 소량 수집·비공개 저장 검증, #1124 하루 20건 상한 재확인, #701 갱신.
- 변경: #1124 병합(자리 판정 crawl-slot.sh·조회 실패 닫힌 방향) / #1086 병합(54871b3, migrations-apply 45912997269·deploy-verify 45913293940 성공) / #1129(검증 저장 제목 분리)·#1130(위치 기억 운영 실증 조회) 대표 Approve 대기 / #1119 브랜치에 원문 전부 대조 시험 추가 / #1086 충돌 해소.
- 검증 [직접 확인]: 보충 호출 2번은 서로 다른 자리(위치 0·10), 동시 호출은 진행 중 실행을 보고 건너뜀 / 검증 저장 45912439934(저장 2·숨김)·45913548456(저장 0) 공개 0 / 오늘 수집이 자리마다 한 번 더 돈 것은 병합 전 실행 제목에 위치가 없던 일회성.
- 남은 것: #1130 실행(대표)·#1129 Approve·다음 예약 제목 확인(#1071)·Chợ Tốt/Muaban 수집기 없음(새 설계 필요)·지점별 8건 조회(대표).

## 2026-11-26 — 우리 사업장 위치 기억(Claude): 같은 공장을 Google에 다시 묻지 않기
- 요청(Lee 11-26 "진행하자"): Google로 확정된 위치도 회사 위치 기억으로 재사용, 성조·띄어쓰기·지역 꼬리만 다른 주소도 같은 사업장으로.
- 변경: migration 20261126090000_location_site_memory(public.location_site_memory, 확정 줄만 읽기·same_site_address 재사용) / autoLocationResolver ⓪(기억 → Google·VietMap·Goong, 300m 넘게 어긋나면 안 씀, 원래 출처 유지) / auto-location-runtime siteMemory·로고 찾기 장소 번호 재사용 / CLAUDE.md 「공고 위치 확인 프로세스」5번 ①-2·RULES_CORE.
- 검증 [직접 확인]: 로컬 PostgreSQL 16에서 CI 순서(fixture→reference→setup→migration→local→production_check→전후 대조 '변화 없음'), siteMemory.test·_logo-lookup.test·autoLocationResolver·googleQuotaCache·locationPrecheck·api 위치 시험, tsc.
- 남은 것: 11-10 이전 Google 줄 출처 표시 정정(데이터 전환, dry-run 뒤 Lee 확인).

