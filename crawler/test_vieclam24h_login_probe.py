"""vieclam24h_login_probe 순수 판정 시험(네트워크·브라우저 없음)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from vieclam24h_login_probe import challenge_marker, classify_login_state, compare_rows, digits_summary, has_contact, id_kind, new_marker, step_stop_marker, STEP_STOP_MARKERS


def eq(a, b, m):
    assert a == b, f"{m}: {a!r} != {b!r}"


LONG = " nội dung tìm việc " * 40
eq(classify_login_state("Việc làm Đăng ký/Đăng nhập Tìm việc" + LONG), "logged_out", "logged out header")
eq(classify_login_state("Xin chào Nguyễn Văn A Quản lý hồ sơ Đăng xuất" + LONG), "logged_in", "account menu evidence")
eq(classify_login_state("Việc làm Tìm việc" + LONG), "unknown", "no evidence is not logged in")
eq(classify_login_state("403 Forbidden"), "unknown", "403 page")
eq(classify_login_state(""), "unknown", "empty page")
eq(classify_login_state("Đăng xuất"), "unknown", "short page is not trusted")
eq(challenge_marker("Vui lòng nhập mã OTP để xác thực"), "mã otp", "otp wall")
eq(challenge_marker("Nhà tuyển dụng đã xác thực Tuyển gấp"), "", "verified badge is not a challenge")
eq(challenge_marker("Mật khẩu không chính xác"), "không chính xác", "wrong password stops")
eq(digits_summary("0912 345 678"), "8plus", "digits 8plus")
eq(digits_summary(""), "none", "digits none")
c = compare_rows({"phoneProbe": "no_button", "detailPhone": ""}, {"phoneProbe": "revealed", "detailPhone": "0912345678"})
eq(c["new_contact_after_login"], True, "new contact after login")
assert "0912345678" not in str(c), "number must not appear in report"
eq(has_contact({"detailPhone": "0912345678"}), True, "contact already visible logged out -> excluded")
eq(has_contact({"detailPhone": ""}), False, "no contact -> compared")
eq(step_stop_marker("Nhập mã xác thực đã gửi tới email"), "nhập mã", "otp step stops")
eq(step_stop_marker("Nhập mật khẩu Đăng nhập"), "", "password step continues")
eq(id_kind(" a@b.com\n"), "email", "email with pasted whitespace")
eq(id_kind("0912 345 678"), "phone", "phone id")
eq(id_kind("user name"), "other", "other id")
eq(new_marker("điều khoản thông tin không chính xác", "điều khoản thông tin không chính xác nhập mật khẩu", STEP_STOP_MARKERS), "", "text already there is not a new stop")
eq(new_marker("vui lòng nhập email", "email không chính xác", STEP_STOP_MARKERS), "không chính xác", "new error after step stops")
print("vieclam24h_login_probe: login state / number redaction / before-after compare passed")
