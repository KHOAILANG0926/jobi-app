# TopCV · Bản thử / 시험판

Chạy `python crawler/topcv.py` trong thư mục gốc để xem thống kê từ dữ liệu giả lập. Không cần tài khoản. Không ghi tin lên website.

저장소 루트에서 `python crawler/topcv.py`를 실행하면 계정 없이 샘플 통계를 확인할 수 있습니다. 웹사이트에는 게시되지 않습니다.

| Kết quả / 결과 | Số lượng / 건수 |
|---|---:|
| Liên kết / 링크 | 8 |
| Tin riêng biệt / 중복 제거 후 | 4 |
| Có liên hệ, cần kiểm tra tiếp / 연락처 있음, 추가 확인 필요 | 1 |
| Thiếu liên hệ / 연락처 누락 | 1 |
| Đã hết hạn / 마감 | 1 |
| Thiếu dữ liệu có cấu trúc / 구조화 데이터 누락 | 1 |

## Thử nghiệm có điều kiện / 허용된 범위에서의 시험

- `python crawler/topcv.py --authorized-public --limit 5` chỉ dùng khi được phép. Đọc một trang danh sách và tối đa 5 trang chi tiết. Quyền đăng lại cần được xác minh riêng. Dừng khi robots.txt không đọc được, bị từ chối hoặc gặp trang xác minh. Đã đọc thử trang danh sách và 4 tin thật ngày 13-12-2026.
- 허용된 경우에만 위 명령으로 목록 한 페이지와 상세 최대 5건을 확인합니다. 재게시 권한은 별도 확인이 필요합니다. robots.txt 확인 실패, 접근 거부 또는 인증 화면에서 중단합니다. 2026-12-13 실제 목록과 상세 4건을 시험했습니다.
- `CRAWL_SEEN_FILE` lưu ngày và mã tin trên máy thu thập để bỏ qua tin đã đọc trong 14 ngày. Chưa theo dõi thay đổi trong khoảng này. / 수집 서버에 날짜와 공고 ID를 기록해 14일간 중복을 건너뜁니다. 이 기간의 수정 사항은 추적하지 않습니다.
- `--check-intake` yêu cầu `INTAKE_URL` và `INTAKE_RECEIVE_KEY` từ môi trường thử. Chỉ gửi `dry_run`, có thể phát sinh phí AI. / 시험 환경에서 두 변수를 설정하면 저장 없이 판정을 요청합니다. AI 비용이 발생할 수 있습니다.
- `python crawler/test_topcv.py` chạy kiểm thử ngoại tuyến. / 오프라인 테스트를 실행합니다.

## Bảng theo dõi / 초안 현황판

Chạy `python crawler/topcv_worker.py` rồi xem http://127.0.0.1:8765 trên máy chạy chương trình. Mặc định là tin giả lập. Nhấn vào từng tin để mở nội dung. Chương trình quét ngay rồi lặp sau 60 phút, tối đa 5 trang chi tiết mỗi lượt. Thay đổi chu kỳ bằng `--minutes 30`. Chương trình dừng quét khi nguồn chặn hoặc lỗi. Bảng vẫn hiển thị kết quả trước đó.

실행한 컴퓨터에서 위 주소를 열고 각 공고를 눌러 내용을 확인합니다. 기본값은 모의 공고입니다. 시작 직후와 이후 60분마다 상세 페이지 최대 5개를 확인합니다. 접근 차단 또는 오류가 발생하면 수집을 중단하고 이전 결과를 유지합니다.

| Chế độ / 모드 | Phạm vi / 범위 |
|---|---|
| Mặc định / 기본 | Mẫu ngoại tuyến / 오프라인 예시 |
| `--folder PATH` | HTML được phép, tên tệp theo ID như 123.html / 사용 가능한 HTML을 공고 번호로 저장한 폴더 |
| `--authorized-public` | Chỉ dùng khi được phép. Đã thử với tin thật / 허용된 경우에만 사용. 실제 공고 표본 확인 |

Dữ liệu chỉ ở RAM trong phiên, mất khi khởi động lại. Tin biến mất khỏi danh sách vẫn giữ trạng thái cũ đến hạn. Không tự đăng. Giới hạn ở trang danh sách đầu tiên và dữ liệu JobPosting. Trạng thái có liên hệ chỉ là bước lọc đầu tiên.

초안은 메모리에만 보관되며 재시작하면 사라집니다. 목록에서 사라진 공고는 마감일까지 기존 상태를 유지합니다. 게시 기능은 꺼져 있습니다. 첫 목록 페이지의 JobPosting만 읽으며 연락처 확인은 예비 분류입니다.

### Theo dõi một tin / 단일 공고 추적

`python crawler/topcv_worker.py --authorized-public --url "URL" --minutes 60`

Thay URL bằng địa chỉ chi tiết https của www.topcv.vn. Chế độ này bỏ tham số theo dõi, không tải danh sách và dùng mã tin để cập nhật một bản nháp trong phiên.

URL 자리에 www.topcv.vn의 HTTPS 상세 주소를 입력합니다. 추적 매개변수를 제거하고 목록을 거치지 않고 공고 번호로 세션 내 초안을 갱신합니다.

### Web thử riêng / 독립 테스트 웹

`python crawler/topcv_preview.py` · port 3000 · `/test`

Chỉ chạy trong môi trường riêng có kiểm soát truy cập. Bản nháp dùng chung trong tiến trình, giữ tối đa 100 tin trong RAM. Không triển khai trực tiếp lên tên miền công khai.

접근이 제한된 개인 환경에서만 실행합니다. 프로세스에서 초안을 공유하고 RAM에 최대 100건을 보관합니다. 공개 도메인에 직접 배포하지 않습니다.
