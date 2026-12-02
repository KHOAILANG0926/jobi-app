"""vieclam24h_login_probe 순수 판정 시험(네트워크·브라우저 없음)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from vieclam24h_login_probe import otp_run_ok, challenge_marker, classify_login_state, compare_rows, digits_summary, has_contact, id_kind, new_marker, step_stop_marker, STEP_STOP_MARKERS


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
R = "KHOAILANG0926/jobi-app"
ok_run = {"path": ".github/workflows/vieclam24h-otp-submit.yml", "head_branch": "master", "event": "workflow_dispatch", "status": "completed",
          "conclusion": "success", "repository": {"full_name": R}, "head_repository": {"full_name": R}, "actor": {"login": "KHOAILANG0926"},
          "created_at": "2026-11-30T19:00:10Z"}
eq(otp_run_ok(ok_run, R, "2026-11-30T19:00:00Z"), True, "owner master run after OTP sent")
eq(otp_run_ok({**ok_run, "actor": {"login": "someone"}}, R, "2026-11-30T19:00:00Z"), False, "other actor rejected")
eq(otp_run_ok({**ok_run, "head_branch": "feature"}, R, "2026-11-30T19:00:00Z"), False, "branch run rejected")
eq(otp_run_ok({**ok_run, "head_repository": {"full_name": "fork/jobi-app"}}, R, "2026-11-30T19:00:00Z"), False, "fork rejected")
eq(otp_run_ok(ok_run, R, "2026-11-30T19:05:00Z"), False, "run before OTP sent rejected")
eq(otp_run_ok({**ok_run, "actor": {"login": "viecganban-bot"}}, R, "2026-11-30T19:00:00Z"), False, "bot run never accepted for real OTP")
eq(otp_run_ok({**ok_run, "actor": {"login": "viecganban-bot"}}, R, "2026-11-30T19:00:00Z", test=True), True, "bot run accepted only for fake OTP self-test")
import os as _os, subprocess as _sp
_c = _sp.run(["openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-iter", "200000", "-salt", "-a", "-A", "-pass", "env:P"], input=b"123456", capture_output=True, env={"P": "pw-test", "PATH": _os.environ["PATH"]}, check=True).stdout
from vieclam24h_login_probe import decrypt_otp
eq(decrypt_otp(_c, "pw-test"), "123456", "relay encryption round trip (same openssl command as workflow)")
# GPT 검토 #1313 P0 회귀: OTP 전달 워크플로는 공개 실행 입력란을 갖지 않고 ops-keys 비밀값에서만 OTP를 읽는다.
_wf_text = (Path(__file__).parent.parent / ".github/workflows/vieclam24h-otp-submit.yml").read_text(encoding="utf-8")
_code = "\n".join(l for l in _wf_text.splitlines() if not l.lstrip().startswith("#"))
import re as _re
eq(_re.findall(r"inputs\.(\w+)", _code) and set(_re.findall(r"inputs\.(\w+)", _code)) <= {"self_test"}, True, "relay reads only the self_test switch, no OTP input")
eq("type: string" in _code or "GITHUB_EVENT_PATH" in _code, False, "relay has no text input and never reads event payload")
eq("secrets.VIECLAM24H_OTP" in _code, True, "relay reads OTP from ops-keys secret")
eq("environment: ops-keys" in _code, True, "relay uses ops-keys environment")
# 실행 #11(46580864479) 회귀: 보관 파일 주소는 302로 blob 서명 주소를 돌려주고, blob 쪽은 GitHub 열쇠(Authorization)가 붙으면 거절한다.
import http.server as _hs, threading as _th
from vieclam24h_login_probe import download_artifact
_os.environ["NO_PROXY"] = _os.environ["no_proxy"] = "127.0.0.1,localhost"
class _H(_hs.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path == "/zip":
            self.send_response(302); self.send_header("Location", f"http://127.0.0.1:{self.server.server_port}/blob?sig=x"); self.end_headers()
        elif self.path.startswith("/blob"):
            if self.headers.get("Authorization"):
                self.send_response(400); self.end_headers(); self.wfile.write(b"auth not allowed")
            else:
                self.send_response(200); self.end_headers(); self.wfile.write(b"ZIPDATA")
_srv = _hs.HTTPServer(("127.0.0.1", 0), _H); _th.Thread(target=_srv.serve_forever, daemon=True).start()
eq(download_artifact(f"http://127.0.0.1:{_srv.server_port}/zip", "tok"), b"ZIPDATA", "artifact redirect followed without GitHub token")
_srv.shutdown()
# 실행 #15(46787869009) 회귀: OTP를 넣자마자 사이트가 스스로 제출해 화면이 넘어가면 다음 버튼 확인이
# "Execution context was destroyed"로 끝났다 — 이것은 실패가 아니라 화면 전환이므로 enter_otp가 오류 없이 넘어가야 한다(브라우저 없는 가짜 화면).
import asyncio as _aio
from vieclam24h_login_probe import enter_otp, _navigated
class _Loc:
    def __init__(self, n=1, boom=False): self.n, self.boom = n, boom
    @property
    def first(self): return self
    @property
    def last(self): return self
    async def count(self):
        if self.boom: raise RuntimeError("Locator.count: Execution context was destroyed, most likely because of a navigation")
        return self.n
    async def click(self, timeout=0): pass
    async def is_enabled(self): return True
class _Kb:
    async def type(self, text, delay=0): pass
class _Page:
    keyboard = _Kb()
    def locator(self, sel, has_text=None): return _Loc(boom=sel.startswith("button"))
    async def wait_for_timeout(self, ms): pass
    async def wait_for_load_state(self, state, timeout=0): pass
_aio.run(enter_otp(_Page(), "246813"))
eq(_navigated(RuntimeError("Execution context was destroyed")), True, "navigation error recognised")
eq(_navigated(RuntimeError("Timeout 5000ms exceeded")), False, "other errors still raise")
print("vieclam24h_login_probe: login state / number redaction / before-after compare passed")
