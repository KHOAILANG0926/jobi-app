"""payload_save 시험(네트워크·열쇠 없음): 공통 단계(업종·직업분류·공고 정책·연락처) 결과와 저장 안 함 조건."""
import json
import sys
import tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import payload_save as ps
import sites_extract as x
import marketplace_parse as mp
from test_sites_extract import PAGE

# sites_extract 공고 1건 → 등록 입구 값(source_url 포함) → 공통 단계
rec = x.html_record(17, "CareerLink", "https://www.careerlink.vn/tim-viec-lam/cong-nhan-san-xuat/3700001", PAGE)
payload = mp.to_ingest_job({k: v for k, v in rec.items() if not k.startswith("_")})
job, problems = ps.prepare(payload, hidden=True)
assert problems == [], problems
assert job["admin_hidden"] is True and job["active"] is True and job["origin"] == "crawler", job
assert job["category"] and "occupation_code" in job and "occupation_evidence" in job, job
assert job["source_url"].startswith("https://") and job["application_deadline"] == "2026-12-31" and job["employment_type"] == "full_time"
assert ps.prepare(payload)[0]["admin_hidden"] is False

# 저장하지 않는 경우: 연락처 없음 / 원본 식별 칸 없음 / 공고 정책 제외(금융 영업)
assert any("연락처 없음" in p for p in ps.prepare({**payload, "employer_phone": None, "description": "Đứng máy", "source_text": "Đứng máy"})[1])
assert "source_url 없음" in ps.prepare({**payload, "source_url": None})[1]
loan = {**payload, "title": "Nhân viên tư vấn vay tiêu dùng", "description": "Tư vấn khoản vay tín chấp, thu hồi nợ", "company": "Công ty Tài chính Mẫu"}
assert any(p.startswith("posting policy skip") for p in ps.prepare(loan)[1]), ps.prepare(loan)[1]

# 확인 모드(--confirm-write 없음)는 열쇠 없이 끝나고 저장하지 않음
with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
    json.dump(payload, f, ensure_ascii=False)
assert ps.main([f.name]) == 0
assert ps.main([f.name, "--confirm-write"]) == 1  # 열쇠 없음
with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as g:
    json.dump([payload], g)
assert ps.main([g.name]) == 1  # 1건(객체)만

# sites_extract payload 모드는 PAYLOAD_OUT에 source_url 포함 값을 쓰고, 로그에는 원본 주소를 안 찍음
import io, os, contextlib
out = Path(tempfile.mkdtemp()) / "p.json"
os.environ["PAYLOAD_OUT"] = str(out)
x.v.get = lambda url: (200, PAGE)
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    assert x.payload("https://www.careerlink.vn/tim-viec-lam/cong-nhan-san-xuat/3700001") == 0
saved = json.loads(out.read_text(encoding="utf-8"))
assert saved["source_url"].endswith("/3700001") and "careerlink.vn/tim-viec-lam" not in buf.getvalue().split("== payload")[1], buf.getvalue()
print("payload_save: common steps, no-save conditions, artifact file passed")
