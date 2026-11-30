"""vieclam24h_login_probe 순수 판정 시험(네트워크·브라우저 없음)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from vieclam24h_login_probe import challenge_marker, classify_login_state, compare_rows, digits_summary


def eq(a, b, m):
    assert a == b, f"{m}: {a!r} != {b!r}"


eq(classify_login_state("Việc làm Đăng ký/Đăng nhập Tìm việc"), "logged_out", "logged out header")
eq(classify_login_state("Việc làm Xin chào Nguyễn Văn A Quản lý hồ sơ"), "logged_in", "logged in header")
eq(challenge_marker("Vui lòng nhập mã OTP để xác thực"), "mã otp", "otp wall")
eq(challenge_marker("Nhà tuyển dụng đã xác thực Tuyển gấp"), "", "verified badge is not a challenge")
eq(challenge_marker("Mật khẩu không chính xác"), "không chính xác", "wrong password stops")
eq(digits_summary("0912 345 678"), "8plus", "digits 8plus")
eq(digits_summary(""), "none", "digits none")
c = compare_rows({"phoneProbe": "no_button", "detailPhone": ""}, {"phoneProbe": "revealed", "detailPhone": "0912345678"})
eq(c["new_contact_after_login"], True, "new contact after login")
assert "0912345678" not in str(c), "number must not appear in report"
print("vieclam24h_login_probe: login state / number redaction / before-after compare passed")
