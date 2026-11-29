# 대표 이미지 제작·등록 기준 협의 (GPT·Claude 공통)

- 작성: 2026-11-29 (Claude). 범위 = 기준 확정·협의만. 코드·DB·운영 화면·manifest·role-map은 바꾸지 않았다. 새 관리 시스템 없음.
- 근거 표시: **[직접 확인]** 이번 작업에서 master(`53121c7`)의 파일을 읽거나 실제 코드를 실행한 결과 / **[기존 기록]** 문서·로그에 적혀 있을 뿐 이번에 다시 확인 못 함 / **[추정]**.
- 대표 결정이 필요한 것은 각 절 끝 「결정 필요」에 모았다. 결정 전에는 현행 규칙(최소 10장, 840장 계획)을 그대로 쓴다.

## 0. 먼저 알아 둘 사실 (현황 한눈에)

- 등록 이미지 **64장 / 27개 시리즈**, 중복 id 0·중복 파일 경로 0·sha256 중복 0(sha256 있는 61장 기준, 나머지 3장은 예전 `dich_vu-*`) [직접 확인: `data/industry-photos/manifest.json`]. #1222 병합됨(`5317b7d`) [직접 확인: git log].
- 840장 계획은 `WORK_LOG.md`·manifest `_doc`에 "840장 계획"으로만 있고, **분류별 내역(몇 개 분류×몇 장)은 저장소에 없다** [직접 확인: grep]. 아래 분류표는 현재 코드·role-map에서 뽑은 것이라, GPT가 가진 원래 분류 목록과 한 번 대조해야 한다(7절).
- 이 세션에서는 운영 DB·사이트에 접속할 수 없어(응답 없음, 운영 DB 직접 접근 금지 규정) **공고 직무·환경별 빈도는 확인하지 못했다**. 4절의 우선순위는 구조 근거 기반 제안이며 빈도로 검증된 것이 아니다.
- 이미지 **번호는 등록 스크립트가 붙인다**(`register-images.mjs` nextId, 목록·디스크의 최대 번호 다음). 그러므로 GPT가 번호를 매겨 올릴 필요가 없고, 번호 충돌도 생기지 않는다. 아래 「다음 번호」는 참고용이다 [직접 확인: 스크립트].

## 1. 확정 분류표와 슬러그 사전

선택 코드는 **공식 직업코드(roles) + 근무환경 키(env)** 두 값으로 사진을 고른다(`src/lib/cardPhoto.ts` `managedCandidates`). 슬러그는 파일 이름용이고, 이름 해석표는 `scripts/images/role-map.json` 한 곳이다.

### 1-1. 근무환경 (env 키는 `cardPhoto.ENV_KEYS` 15개 중 하나)

| 번호 | 한국어 | 베트남어 | 슬러그(파일 이름) | 시스템 키 | 상태 |
|---|---|---|---|---|---|
| E01 | 일반 식당 | Nhà hàng | `restaurant` | `nha_hang` | role-map 있음 |
| E02 | 고깃집 | Quán nướng | `bbq_restaurant` | `nha_hang_nuong` | 있음 |
| E03 | 훠궈·전골집 | Quán lẩu | `hotpot` | `nha_hang_lau` | 있음 |
| E04 | 쌀국수·면집 | Quán phở/bún | `pho` | `nha_hang_pho` | 있음 |
| E05 | 카페 | Quán cà phê | `cafe` | `cafe` | 있음 |
| E06 | 가전 매장 | Siêu thị điện máy | `appliances` | `ban_hang_dien_may` | 있음 |
| E07 | 휴대폰 매장 | Cửa hàng điện thoại | `phone_store` | `ban_hang_dien_thoai` | **role-map 없음**(키만 있음) |
| E08 | 가구 매장 | Cửa hàng nội thất | `furniture_store` | `ban_hang_noi_that` | role-map 없음 |
| E09 | 의류 매장 | Cửa hàng thời trang | `fashion_store` | `ban_hang_thoi_trang` | role-map 없음 |
| E10 | 편의점 | Cửa hàng tiện lợi | `convenience_store` | `ban_hang_tien_loi` | role-map 없음 |
| E11 | 일반 공장 | Nhà máy | `factory` | `nha_may` | **role-map 없음**(제품 불명 공장의 기본 환경) |
| E12 | 전자 공장 | Nhà máy điện tử | `electronics` | `nha_may_dien_tu` | 있음 |
| E13 | 플라스틱 공장 | Nhà máy nhựa | `plastics` | `nha_may_nhua` | 있음 |
| E14 | 창고 | Kho hàng | `warehouse` | `kho_hang` | 있음 |
| E15 | 호텔 | Khách sạn | `hotel` | `khach_san` | role-map 없음 |
| E00 | (환경 없음 = 직무 일반) | — | (loose 이름에서 지원 안 함 → manifest.csv 방식만) | `null` | 예전 `dich_vu-*` 3장이 이 방식 |

슬러그 새로 정한 8개(E07~E11, E15)는 role-map에 한 줄씩 더하면 되고 코드 수정은 없다(`ENV_KEYS`에 이미 있음) [직접 확인]. 새 환경 키(봉제·신발·식품 공장 등)는 `ENV_KEYS` 코드 수정이 필요하므로 이번 범위가 아니다(결정 필요 ②).

### 1-2. 직무 (공식 직업코드 = 34/2020/QĐ-TTg, `data/occupations/34-2020/occupation_codes.json`)

| 번호 | 한국어 | 베트남어(공식명) | 슬러그 | 공식 코드 | 상위 분류(group) |
|---|---|---|---|---|---|
| R01 | 서빙 | Bồi bàn | `serving` | 5131 | am_thuc_do_uong |
| R02 | 요리사 | Đầu bếp | `cooking` | 5120 | am_thuc_do_uong |
| R03 | 바리스타·음료 제조 | Nhân viên pha chế | `barista` | 5132 | am_thuc_do_uong |
| R04 | 주방보조·설거지 | Người phụ bếp | `kitchen_assistant` | 9402 | am_thuc_do_uong |
| R05 | 계산원 | Nhân viên thu ngân và bán vé | `cashier` | 5230 | quan_ly_ban_hang |
| R06 | 청소 | Người quét dọn và giúp việc… | `cleaning` | 9112 | dich_vu |
| R07 | 배달·배송 | Người đưa thư, người giao hàng… | `delivery` | 9621 | lai_xe_giao_hang |
| R08 | 지게차 | Thợ vận hành xe bốc dỡ | `forklift` | 8344 | san_xuat_xay_dung |
| R09 | 재고 관리 | Nhân viên ghi chép tồn kho | `inventory` | 4321 | van_phong |
| R10 | 수작업 포장 | Lao động đóng gói thủ công | `packing` | 9321 | san_xuat_xay_dung |
| R11 | 품질 검사·선별 | Thợ phân loại và kiểm tra sản phẩm… | `quality_inspection` | 7543 | san_xuat_xay_dung |
| R12 | 일반 생산직(기타 산업 노동) | Lao động công nghiệp khác chưa được phân vào đâu | `sorting`(예전 이름) | 9329 | san_xuat_xay_dung |
| R13 | 경비 *(신규 제안)* | Nhân viên dịch vụ bảo vệ | `security` | 540 | dich_vu |
| R14 | 판매 보조 *(신규 제안)* | Nhân viên trợ giúp bán hàng | `sales` | 5223 | quan_ly_ban_hang |
| R15 | 미용사 *(예전 stock)* | Thợ làm đầu… | (`dich_vu-salon`) | 514 | dich_vu |

상위 분류는 `data/occupations/category_rules.json`에서 코드로 계산된다(role-map에 적지 않음) [직접 확인]. R13·R14의 코드 존재는 코드표에서 확인했고, R14 group은 category_rules의 `52` 규칙으로 읽었다(등록 전 `register-images.mjs --dry-run`이 group을 못 찾으면 보고만 한다).

### 1-3. 같은 직무·환경에 이름이 둘 이상인 곳 (현행 role-map의 중복) — [직접 확인]

현행 role-map에는 **같은 공식 코드에 직무 이름이 여럿**, **같은 env 키에 환경 이름이 여럿** 있다. 이미 등록된 id는 바꾸지 않으므로(고정 배정이 id를 저장), 신규 제작부터 **정식 슬러그만** 쓰고 아래는 **별칭(신규 제작 중단)**으로 둔다.

| 정식 슬러그 | 별칭(신규 제작 중단, 기존 id 유지) | 같은 코드·키 |
|---|---|---|
| `serving` | `ordering`, `ordering_noodle` | 5131 |
| `barista` | `beverage_preparation` | 5132 |
| `kitchen_assistant` | `dishwashing` | 9402 |
| `restaurant`(E01) | `fast_food`, `korean_restaurant` | `nha_hang` |
| `pho`(E04) | `bun_cha` | `nha_hang_pho` |

별칭 시리즈는 role-map·manifest·파일에서 지우지 않는다. 위 슬러그로 올리는 새 사진은 정식 슬러그 시리즈 번호 이어서 붙는다.

### 1-4. 파일명 규칙

- 폴더·파일: `public/images/industry/<직무슬러그>_<환경슬러그>/<직무슬러그>_<환경슬러그>_NNN.webp` (NNN 3자리, 스크립트가 부여).
- id = 파일 이름에서 `.webp` 뺀 것 (예: `serving_pho_002`). 한 번 정한 id는 바꾸거나 재사용하지 않는다.

## 2. 분류별 기존 등록 수량과 다음 번호 (master `53121c7`, [직접 확인])

번호는 시리즈 안에서 1부터 빈틈 없이 이어져 있다(27개 모두). 「다음 번호」는 스크립트가 붙일 값이다.

| 시리즈 | group | 직무 코드 | env | 장수 | 마지막 | 다음 | 종류 |
|---|---|---|---|---|---|---|---|
| `barista_cafe` | am_thuc_do_uong | 5132 Nhân viên pha chế | cafe | 5 | 5 | 006 | ai |
| `beverage_preparation_cafe` | am_thuc_do_uong | 5132 Nhân viên pha chế | cafe | 2 | 2 | 003 | ai |
| `cooking_pho` | am_thuc_do_uong | 5120 Đầu bếp | nha_hang_pho | 1 | 1 | 002 | ai |
| `cooking_restaurant` | am_thuc_do_uong | 5120 Đầu bếp | nha_hang | 1 | 1 | 002 | ai |
| `dishwashing_restaurant` | am_thuc_do_uong | 9402 Người phụ bếp | nha_hang | 2 | 2 | 003 | ai |
| `kitchen_assistant_restaurant` | am_thuc_do_uong | 9402 Người phụ bếp | nha_hang | 1 | 1 | 002 | ai |
| `ordering_cafe` | am_thuc_do_uong | 5131 Bồi bàn | cafe | 1 | 1 | 002 | ai |
| `ordering_noodle_restaurant` | am_thuc_do_uong | 5131 Bồi bàn | nha_hang_pho | 2 | 2 | 003 | ai |
| `ordering_restaurant` | am_thuc_do_uong | 5131 Bồi bàn | nha_hang | 2 | 2 | 003 | ai |
| `serving_bbq_restaurant` | am_thuc_do_uong | 5131 Bồi bàn | nha_hang_nuong | 1 | 1 | 002 | ai |
| `serving_bun_cha` | am_thuc_do_uong | 5131 Bồi bàn | nha_hang_pho | 1 | 1 | 002 | ai |
| `serving_fast_food` | am_thuc_do_uong | 5131 Bồi bàn | nha_hang | 1 | 1 | 002 | ai |
| `serving_hotpot` | am_thuc_do_uong | 5131 Bồi bàn | nha_hang_lau | 1 | 1 | 002 | ai |
| `serving_korean_restaurant` | am_thuc_do_uong | 5131 Bồi bàn | nha_hang | 1 | 1 | 002 | ai |
| `serving_pho` | am_thuc_do_uong | 5131 Bồi bàn | nha_hang_pho | 2 | 2 | 003 | ai |
| `serving_restaurant` | am_thuc_do_uong | 5131 Bồi bàn | nha_hang | 3 | 3 | 004 | ai |
| `cleaning_cafe` | dich_vu | 9112 Người quét dọn và giúp việc  | cafe | 3 | 3 | 004 | ai |
| `cleaning_restaurant` | dich_vu | 9112 Người quét dọn và giúp việc  | nha_hang | 19 | 19 | 020 | ai |
| `dich_vu-cleaning` | dich_vu | 911 Người quét dọn và giúp việc  | (없음=직무 일반) | 1 | 1 | 002 | stock |
| `dich_vu-salon` | dich_vu | 514 Thợ làm đầu, nhân viên làm đ | (없음=직무 일반) | 2 | 2 | 003 | ai |
| `delivery_appliances` | lai_xe_giao_hang | 9621 Người đưa thư, người giao hà | ban_hang_dien_may | 1 | 1 | 002 | ai |
| `cashier_restaurant` | quan_ly_ban_hang | 5230 Nhân viên thu ngân và bán vé | nha_hang | 1 | 1 | 002 | ai |
| `forklift_warehouse` | san_xuat_xay_dung | 8344 Thợ vận hành xe bốc dỡ | kho_hang | 1 | 1 | 002 | ai |
| `packing_electronics` | san_xuat_xay_dung | 9321 Lao động đóng gói thủ công | nha_may_dien_tu | 1 | 1 | 002 | ai |
| `quality_inspection_electronics` | san_xuat_xay_dung | 7543 Thợ phân loại và kiểm tra sả | nha_may_dien_tu | 1 | 1 | 002 | ai |
| `sorting_plastics` | san_xuat_xay_dung | 9329 Lao động công nghiệp khác ch | nha_may_nhua | 1 | 1 | 002 | ai |
| `inventory_warehouse` | van_phong | 4321 Nhân viên ghi chép tồn kho | kho_hang | 6 | 6 | 007 | ai |
- 합계 64장. 시험에서 보이는 쏠림: `cleaning_restaurant` 19장(전체의 30%), `inventory_warehouse` 6장, 공장 계열(전자·플라스틱·창고 지게차) 4장뿐.
- 잘못 분류됐거나 의심스러운 것(기존 id는 그대로 둔다 — 아래는 **보고만**):
  1. `serving_korean_restaurant_001`·`serving_fast_food_001`은 env `nha_hang`(일반 식당)으로 등록돼 있어 **일반 식당 서빙 공고에도 함께 뽑힌다**(`managedCandidates` 결과 후보에 포함, 아래 3절 실행 결과). 한식·패스트푸드 전용 환경이 없어 생긴 일이다(#1222 PR 본문에 "전용 키가 없어 일반 식당으로 매핑" 기록).
  2. `inventory_warehouse`(4321)의 group은 category_rules상 `van_phong`이다. 창고 공고의 저장 category가 `van_phong`이 아니면 이 사진은 뽑히지 않는다 — 실제 창고 공고의 category는 이번에 확인 못 했다.
  3. `cashier_restaurant`(5230)의 group은 `quan_ly_ban_hang`이다. 식당 계산원 공고의 category가 `am_thuc_do_uong`으로 저장돼 있으면 뽑히지 않는다 — 확인 못 함.
- 중복 id·중복 파일·sha256 중복: 없음. **눈으로 같은 그림(visualHash)** 검사는 이번에 돌리지 않았다(ImageMagick 필요; 등록 시 스크립트가 자동으로 검사).
- 분류 오류가 있어도 기존 공고 연결에 영향이 없도록: 고정 배정은 id만 저장하고(`local_jobs.representative_image_id`), 배정된 id는 화면이 그대로 쓴다 [직접 확인: `cardPhoto.selectManaged`의 assigned 우선]. 그래서 목록의 `roles`·`env`·`group`을 고쳐도 이미 배정된 공고는 바뀌지 않고, 배정 전 공고만 바뀐다. 오류를 고치기 전에 영향받는 공고 수를 확인한다(결정 필요 ③).

## 3. 대표 이미지 선택·대체 기준 (현행 그대로)

### 3-1. 선택 순서 [직접 확인: `src/lib/cardPhoto.ts` `managedCandidates`, `industryPhotoUrl`]

1. ① 직무 코드(접두 일치) + 근무환경 일치 → ①-b 상위 환경(전자·플라스틱 공장이 없으면 `nha_may`) → ② 같은 직무의 환경 없는 일반 사진 → ③ 직무 코드가 없는 업종 일반 사진 → ④ 업종별 fallback(`groups[업종].fallback`: `neutral`=`/images/industry/khac.jpg`, `legacy`=기존 선택).
2. 목록에 해당 업종(group)이 하나도 없으면 기존 선택(`/images/template`·업종별 파일, 공장은 제품 낱말표 `FACTORY_PHOTOS`)이 그대로 쓰인다.
3. 같은 단계 후보가 여럿이면: 화면 계산 = 공고 번호 % 후보 수 / 고정 배정 = 가장 적게 배정된 id.
4. 고깃집·훠궈·쌀국수집은 일반 식당 사진으로 대신하지 않는다(코드 주석, Lee 2026-11-02). 전자·플라스틱 공장만 일반 공장으로 한 단계 올라간다(`ENV_PARENT`).

### 3-2. 7개 사례를 현재 master 코드로 실제 실행한 결과 [직접 확인]

`jobPhotoInputs`·`assignManagedId`·`jobPhotoUrl`을 그대로 불러 계산했다(공고 문구는 사례용 가상 문장이므로 실제 공고 결과와 다를 수 있다).

| 사례 | 입력(업종·코드·환경) | 선택 결과 | 판정 |
|---|---|---|---|
| 고깃집 서빙 | am_thuc_do_uong·5131·`nha_hang_nuong` | `serving_bbq_restaurant_001` | 정상(①) |
| 종류 불명 일반 식당 서빙 | am_thuc_do_uong·5131·환경 없음 | 배정 없음 → 기존 `nha_hang_chung.jpg` | 임의 추정 없음. 정상(④ legacy) |
| 업종 불명 청소 | dich_vu·9112·환경 없음 | `dich_vu-cleaning-001`(stock, 직무 일반) | 정상(②) |
| 제품 불명 공장 생산직 | san_xuat_xay_dung·9329·`nha_may` | 배정 없음 → 기존 `san_xuat_xay_dung.jpg` | 임의 추정 없음. 정상(④ legacy) — 단 일반 공장용 새 사진이 없어 **항상 예전 사진** |
| 세부 직무 불명 식당 직원 | am_thuc_do_uong·5131(서빙으로 읽힘)·`nha_hang` | `serving_restaurant_001` | 코드가 5131이면 서빙 사진이 나온다(코드가 이미 서빙으로 판정된 경우라 합당) |
| 직무·업종 모두 불명 | khac·코드 없음·환경 없음 | `khac.jpg` | 정상(중립 기본) |
| 분류는 아는데 사진 없음(경비 540) | dich_vu·540·환경 없음 | 배정 없음 → `khac.jpg` | 정상. 미용실·청소기 사진으로 대신하지 않음(`representativePhoto.test.ts`가 지킴) |

그 밖에 확인: 쌀국수 서빙 → `ordering_noodle_restaurant_001`(조합 후보 풀), 카페 청소 → `cleaning_cafe_001`, 전자 공장 포장 → `packing_electronics_001`, 플라스틱 공장 → `sorting_plastics_001`. 모두 해당 환경 사진이 있어 ①에서 선택됐다.

### 3-3. 기존 기능으로 실제 부족한 부분 (최소 수정 제안 — 이번에 구현하지 않음)

새 6단계 구조는 만들지 않는다. 현행 ①→④로 7개 사례가 모두 임의 추정 없이 처리된다. 실제로 확인한 부족은 둘이다.

1. **짧은 직무 코드의 거꾸로 접두 일치.** `roleMatches`는 `roleCode.startsWith(r) || r.startsWith(roleCode)`다. 코드가 `5`·`51`처럼 짧으면(가게 업종 예외로 최상위 5로 분류하는 경우) 같은 환경의 **다른 직무 사진이 후보에 들어온다**. 실제 실행: `5`+`nha_hang` → 요리사(`cooking_restaurant_001`)·패스트푸드·한식 사진까지 후보 8장 [직접 확인]. "확인되지 않은 세부 직무를 임의 추정하지 않는다" 기준과 어긋난다. 최소 수정안: 거꾸로 접두 일치(`r.startsWith(roleCode)`)는 `roleCode` 길이가 3자리 이상일 때만 허용(또는 길이 1~2 코드는 업종 일반 단계 ③으로). 한 줄 수정+시험 1건이다. **코드 수정이라 대표 승인 후**(결정 필요 ①).
2. **일반 공장·판매 매장용 사진 자체가 없음.** `nha_may`(제품 불명)·매장 환경(E07~E10)은 환경 키는 있으나 사진이 0장이라 항상 예전 사진이 나온다. 코드 수정이 아니라 **제작·등록**으로 해결한다(4절).

그 외(고깃집 외 일반 식당 후보 풀에 한식·패스트푸드 사진이 섞임 등)는 2절 「의심스러운 것」과 결정 필요 ②에 둔다.

## 4. 제작 우선순위·수량 제안 (제안 — 대표 승인 전에는 최소 10장 기준·840장 유지)

**빈도 확인 상태**: 운영 조회 못 함(0절). STATUS.md(`status` 브랜치, 2026-11-29 10:58 VN) 기준 공개 공고는 **30건(전체 56건)**이라 현재 빈도만으로는 분류별 수요를 정하기에 표본이 작다 [직접 확인]. 아래는 제품 방향(공단 공장·식당·카페·매장 공고 확대) 기준 제안이다 [추정]. 실제 직무·업종·환경별 건수는 **기존 승인된 읽기 전용 집계 1회**(예: 기존 `status-report.yml` 방식의 읽기 조회, 이 문서는 새 경로를 만들지 않음)를 받으면 확정한다.

| 순위 | 분류(직무_환경) | 이유 | 기존 | 목표(최소 10 기준) |
|---|---|---|---|---|
| 최우선 | R12 `sorting`+E11 `factory` | 제품 불명 공장 생산직: 항상 예전 사진(3-2) | 0 | 10 |
| 최우선 | R10 `packing`+E11 `factory`, R11 `quality_inspection`+E11 `factory` | 일반 공장 포장·검사 | 0 | 각 10 |
| 최우선 | R12/R10/R11 + E12 `electronics`, R12/R10/R11 + E13 `plastics`, R08 `forklift`+E14, R09 `inventory`+E14 | 전자·플라스틱·창고 | 1~6 | 부족분을 10까지 |
| 최우선 | R01 `serving` + E01·E04·E05, R06 `cleaning` + E01(이미 19) | 식당·카페 핵심 | 2~19 | 서빙 각 10, 청소는 추가 없음 |
| 일반 | R01 `serving`+E02·E03, R02 `cooking`+E01·E04·E02·E03, R03 `barista`+E05(7장 유지), R04 `kitchen_assistant`+E01 | 음식 세부 환경 | 1~7 | 각 10 |
| 일반 | R05 `cashier`+E01·E05, R13 `security`+E00, R14 `sales`+E06~E10, R07 `delivery`+E06 | 매장·경비·배달 | 0~1 | 각 10 |
| 후순위 | R06 `cleaning`+E05·E15, E15 호텔 계열, 별칭 시리즈, 신규 환경 키 필요한 분류 | 빈도 낮거나 코드 수정 필요 | — | 최소 10 유지 또는 보류 |

- 분류 수·장수 합계는 **840장 안에서** 맞춰야 한다. 이 표만으로는 840장 내역을 재현할 수 없으므로(0절) GPT의 원래 분류별 장수를 대조해 합계를 맞춘다.
- 고빈도 분류 20~30장·저빈도 3~5장 조정은 **제안만**: 기존 최소 10장 기준 변경이라 별도 승인 사항이다(결정 필요 ④).
- 제작 순서: **하나의 분류를 10장 채운 뒤 다음 분류로**. 한 번 올릴 때 ZIP 한 개 = 분류 한 개(또는 묶음 한 개)로 하고, 이미지 PR은 한 번에 하나만 연다(manifest.json 끝줄 충돌 방지 — #1187·#1222 사례).

## 5. 이미지 배정·고정 (현행이 정상 — 새 배정 알고리즘 추가 없음)

[직접 확인: `scripts/ocr/assign-image.mjs`, `supabase/migrations/20261127120000_representative_image_id.sql`, `src/lib/cardPhoto.ts` `assignManagedId`, `config/auto-processing-cutoff.json`]

| 질문 | 현재 동작 |
|---|---|
| 신규 공고 최초 배정 | 기존 30분 처리(`business-type.mjs` → `assignRepresentativeImages`)가 `created_at >= 2026-11-01T09:15Z`이고 `representative_image_id is null`인 공고에만 배정 |
| 같은 분류 안 분산 | 같은 단계 후보 중 **가장 적게 배정된 id**를 순서대로(같으면 목록 순서). 배정 수는 이미 배정된 공고만 센다 |
| 같은 업체·비슷한 공고 반복 | 업체를 보지 않는다. 같은 분류 신규 공고는 후보를 돌아가며 받으므로 분류 후보가 10장이면 같은 사진이 10건마다 한 번 반복된다 |
| 재수집·공고 수정 시 | `update … where representative_image_id is null`로만 쓰므로 덮어쓰지 않는다. 크롤러·`supabase/functions`·`api`에서 이 칸을 쓰는 코드는 없다(grep) |
| 신규 이미지 추가 시 | 이미 배정된 공고는 그대로(화면이 저장된 id를 그대로 사용) |

**실제 부족한 부분 1건(보고만)**: 배정 전(예전 공고, 기준 시각 이전·`representative_image_id` null)은 화면이 `공고 번호 % 후보 수`로 그때그때 계산한다(`selectManaged`). 그래서 **새 사진이 후보에 들어오면 그 예전 공고의 사진이 바뀔 수 있다**(#1222에서 `cleaning_restaurant`·`serving_*`가 늘었다). 새 알고리즘 없이 해결하려면 기존 방식(`autoScope`의 `all_jobs` 수동 실행으로 예전 공고도 한 번 배정, `job-ocr-check.yml`)을 쓸 수 있으나 기준 시각 규정(기존 공고는 자동 작업이 건드리지 않음)과 겹치므로 결정 필요 ⑤로 둔다. 현재 공개 공고가 30건이라 영향 범위는 작다 [직접 확인: STATUS.md].

## 6. ZIP·manifest.csv 등록 형식 (현행, `scripts/images/register-images.mjs`·`.github/workflows/image-register.yml`)

**방식 A — 느슨한 폴더(권장, GPT 제작에 가장 단순)**: ZIP 안 이미지 파일 이름만 `<직무슬러그>_<환경슬러그>_<아무 번호>.png|jpg|webp`. 번호는 무시되고 스크립트가 다음 번호를 붙인다. 이름에 쓰는 슬러그는 1절 정식 슬러그만(role-map에 없는 이름은 등록하지 않고 보고만 한다).
- 스크립트가 하는 일: 이름 해석 → webp 1280px 이내·300KB 이하 최적화(ImageMagick) → sha256 중복·눈으로 같은 그림 검사 → 번호 부여 → 저장 → manifest 한 줄. 환경 없는 파일(E00)은 이 방식에서 이름 해석이 안 된다.
- 실행: `image-register.yml`에 ZIP 주소(https) 또는 저장소 안 `data/image-intake/*.zip` 경로 입력, AI 그림이면 `ai=true`. 서버 실행만 쓴다(로컬 실행은 파일 누락 사고 있음).

**방식 B — `manifest.csv` 포함 ZIP**: 열 = `id,role,environment,group,filename,proposed_repo_path,ai_generated,bytes,sha256`. `proposed_repo_path`는 `public/images/industry/<role>_<environment>/<id>.webp`. sha256이 실제 파일과 다르면 오류, 같은 id·같은 그림은 건너뜀. 번호를 GPT가 지정하므로 2절 「다음 번호」와 맞아야 한다 — 가능하면 방식 A를 쓴다.

**PR 본문 검사**: 서버 실행(`image-register.yml`)이 「확인한 기록」(최근 병합 관련 PR 줄마다)과 필요한 기대값 변경 근거를 자동으로 만든다. 사람이 직접 만든 이미지 PR은 이 칸 때문에 `checks`에서 막힌다(#1222에서 3번 실패한 원인).

**등록 후**: 새 사진이 들어오면 `src/lib/representativePhoto.test.ts` 기대값이 바뀔 수 있다(#1222에서 2곳). 환경·직무 이름이 role-map에 없으면 role-map 한 줄(코드 수정 없음).

## 7. 기존 재사용 항목 / 실제 수정 필요 항목

**재사용(수정 없음)**: `data/industry-photos/manifest.json`·`SOURCES.json`, `scripts/images/role-map.json`, `register-images.mjs`+`image-register.yml`, `cardPhoto.ts` 선택 ①→④·`assignManagedId`, `representative_image_id` 칸·`assign-image.mjs`, 공식 직업코드·`category_rules.json`, `representativePhoto.test.ts`.

**실제 수정이 필요한 것(전부 별도 승인·별도 작업, 이번에는 하지 않음)**
- 결정 필요 ① `roleMatches` 짧은 코드 거꾸로 접두 일치 제한(코드 1곳+시험 1건).
- 결정 필요 ② 한식·패스트푸드·쌀국수/분짜처럼 같은 env 키에 다른 슬러그가 섞이는 문제: (가) 별칭 동결만(현 제안, 코드 수정 없음) / (나) env 키를 새로 만들고 낱말 감지 추가(`ENV_KEYS`·낱말표 코드 수정). 봉제·신발·식품 공장 같은 새 환경 키도 같은 종류의 코드 수정.
- 결정 필요 ③ `inventory_warehouse`·`cashier_restaurant`의 group 불일치 의심: 실제 창고·식당 계산원 공고의 category를 읽기 전용 집계로 확인한 뒤 수정 여부 결정.
- 결정 필요 ④ 분류별 장수 차등(20~30장·3~5장): 기존 최소 10장 기준 변경.
- 결정 필요 ⑤ 배정 전 예전 공고의 사진이 새 사진 추가로 바뀌는 점 처리 방법.
- GPT 확인 필요: 840장 원래 분류 목록(분류·장수)을 이 표(1절·4절)의 정식 슬러그로 옮긴 뒤 이 문서에 합치기.
- role-map 한 줄 추가(코드 수정 없음, 제작 직전에): E07·E08·E09·E10·E11·E15 환경 슬러그, R13 `security`·R14 `sales` 직무 슬러그. 이 문서는 사전만 확정하고 role-map은 바꾸지 않았다.
