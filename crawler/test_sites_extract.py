"""sites_extract 시험(네트워크 없음): JSON-LD JobPosting 읽기·연락 줄·등록 입구 변환·못 찾은 칸·선택·상한."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import sites_extract as x

PAGE = """<html><head><title>Công nhân - CareerLink</title>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"BreadcrumbList"},
{"@type":"JobPosting","title":"[Bắc Ninh] Công Nhân Sản Xuất","hiringOrganization":{"@type":"Organization","name":"Công Ty TNHH Mẫu Việt Nam"},
"jobLocation":{"@type":"Place","address":{"@type":"PostalAddress","streetAddress":"Lô A1 KCN Quế Võ","addressLocality":"Quế Võ","addressRegion":"Bắc Ninh"}},
"baseSalary":{"@type":"MonetaryAmount","currency":"VND","value":{"@type":"QuantitativeValue","minValue":8000000,"maxValue":10000000,"unitText":"MONTH"}},
"employmentType":"FULL_TIME","validThrough":"2026-12-31T00:00:00+07:00","description":"<p>Đứng máy, kiểm hàng.</p><p>Làm toàn thời gian, ca ngày 8h-17h, có tăng ca, đóng BHXH đầy đủ theo quy định.</p>"}]}
</script></head><body><h1>Công Nhân</h1><p>Số lượng tuyển: 20</p><div>Thông tin liên hệ Tên liên hệ: Phòng Nhân Sự 0912 345 300</div>
<footer>Hotline 1900 1234</footer></body></html>"""

jp = x.job_posting(PAGE)
assert jp["title"].startswith("[Bắc Ninh]"), jp
rec = x.html_record(17, "CareerLink", "https://www.careerlink.vn/tim-viec-lam/cong-nhan-san-xuat/3700001", PAGE)
assert rec["company"] == "Công Ty TNHH Mẫu Việt Nam" and rec["address"] == "Lô A1 KCN Quế Võ, Quế Võ, Bắc Ninh", rec
assert rec["salary_text"] == "8000000-10000000 VND MONTH" and rec["_deadline"] == "2026-12-31" and rec["_quantity"] == "20", rec
assert "0912 345 300" in rec["body"] and rec["_jsonld"], rec["body"]
line, has_contact = x.report(17, rec, set())
assert has_contact and "…300" in line and "0912" not in line and "입구 판정 ingest" in line, line
assert "원문에서 못 찾은 칸 ['근무시간']" in line, line  # 시간은 본문 문장 안에만 있고 이름표 줄이 없음 → 못 찾음으로 정직하게 표시

# 사이트 대표 번호는 업체 연락처가 아님
_, c2 = x.report(17, rec, {"…300"})
assert not c2

# JSON-LD 없으면 화면 글
rec2 = x.html_record(8, "Timviec365", "https://timviec365.vn/a-p123456.html", "<title>Thợ hàn</title><p>Thời gian làm việc: 8h-17h</p>")
assert not rec2["_jsonld"] and rec2["_hours"].startswith("8h-17h") and rec2["title"] == "Thợ hàn", rec2

assert x.selected("") == list(x.DEFAULT_ORDER) and x.selected(" 17,4") == [17, 4] and x.selected("99") == []
assert sum(x.BUDGET.values()) == x.TOTAL_DETAILS == 20
assert isinstance(x.installed_chromium(), str)
print("sites_extract: JSON-LD, contact block, ingest conversion, missing fields, budget passed")
