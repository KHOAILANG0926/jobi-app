"""Vieclam24h 로그인 상태 연락처 확인 시험(Lee 2026-11-30 승인) — 수동 실행만, 저장·공개 없음.
비로그인에서 연락처가 없던 박닌 공고 3~5건을 로그인 전후로 비교한다: 전화번호 보기 버튼의 존재·실제 표시 여부(번호는 출력하지 않고 있음/없음·자리 수만).
기존 기능 재사용: crawl_category(목록)·fetch_job_detail/reveal_employer_phone(#896·#910)·browser_page(같은 헤더·stealth)·Facebook 세션 관리와 같은 방식
(상태 폴더 ~/jobi-crawler-state/<소스>, 위험 화면이면 즉시 멈춤·재실행 금지 — crawl_facebook.AccountStop).
금지: 캡차·OTP·인증 우회, 지원서 제출(지원 버튼 누르지 않음), DB 저장, 번호·비밀번호 로그 출력. 계정 아이디·비밀번호는 환경값(Actions 비밀값)으로만 받는다."""
from __future__ import annotations

import asyncio
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

# 로그인 직후 화면에서만 본다(일반 화면의 '인증' 배지 같은 낱말은 넣지 않음) — 보이면 우회하지 않고 멈춘다.
CHALLENGE_MARKERS = ("captcha", "mã otp", "nhập mã xác", "tài khoản bị khóa", "tạm khóa", "đăng nhập thất bại", "sai mật khẩu", "không chính xác")
LOGGED_OUT_MARKERS = ("đăng ký/đăng nhập", "đăng nhập/đăng ký")
STATE_DIR = Path(os.environ.get("VIECLAM24H_STATE_DIR", str(Path.home() / "jobi-crawler-state" / "vieclam24h")))
STATE_FILE = STATE_DIR / "storage_state.json"
# 기존 정기 수집이 쓰는 박닌·박장 목록 주소(CATEGORY_URLS·REGION_WORDS_BY_LIST와 같은 값) — 한 곳이 전국 공고를 돌려주면(#1242) 다음 주소로.
LIST_URLS = (
    "https://vieclam24h.vn/viec-lam-bac-ninh.html",
    "https://vieclam24h.vn/tim-kiem-viec-lam-nhanh?q=B%E1%BA%AFc+Ninh",
    "https://vieclam24h.vn/viec-lam-bac-giang.html",
    "https://vieclam24h.vn/tim-kiem-viec-lam-nhanh?q=B%E1%BA%AFc+Giang",
)
MAX_CANDIDATES = 12  # 비로그인 확인을 이 수까지만(무한 훑기 없음)


# 로그인 성공은 '로그아웃 칸이 없다'만으로 보지 않는다 — 서버 오류·403·빈 화면도 로그아웃 칸이 없기 때문(GPT 검토 #1297). 계정 메뉴 같은 명시 증거가 있어야 한다.
LOGGED_IN_MARKERS = ("đăng xuất", "quản lý hồ sơ", "hồ sơ của tôi", "tài khoản của tôi")
MIN_PAGE_CHARS = 500


def classify_login_state(page_text: str) -> str:
    """logged_in(명시 증거 있음) / logged_out('Đăng ký/Đăng nhập' 보임) / unknown(증거 없음·짧은 화면·오류 화면) — unknown은 성공이 아니다.
    page_text는 숨은 메뉴까지 담도록 textContent로 읽은 글자."""
    b = (page_text or "").lower()
    if len(b.strip()) < MIN_PAGE_CHARS or "403 forbidden" in b:
        return "unknown"
    if any(m in b for m in LOGGED_OUT_MARKERS):
        return "logged_out"
    return "logged_in" if any(m in b for m in LOGGED_IN_MARKERS) else "unknown"


async def page_text(page) -> str:
    for _ in range(3):
        try:
            return await page.evaluate("() => document.body ? document.body.textContent || '' : ''")
        except Exception as exc:  # noqa: BLE001 — 화면이 넘어가는 중이면 끝날 때까지 기다렸다 다시 읽는다
            if not _navigated(exc):
                raise
            await _settle(page)
    return ""


STEP_STOP_MARKERS = ("nhập mã", "mã xác", "gửi mã", "mã otp", "captcha", "không chính xác", "không tồn tại", "chưa đăng ký")


def step_stop_marker(body_text: str) -> str:
    """아이디 입력 뒤 화면에 인증 코드·캡차 요구나 계정 오류가 나오면 그 낱말(우회하지 않고 멈춘다)."""
    b = (body_text or "").lower()
    return next((m for m in STEP_STOP_MARKERS if m in b), "")


def challenge_marker(body_text: str) -> str:
    b = (body_text or "").lower()
    return next((m for m in CHALLENGE_MARKERS if m in b), "")


def id_kind(user: str) -> str:
    """로그인 아이디 모양(값은 남기지 않음): email / phone / other. 비밀값을 붙여 넣을 때 따라온 앞뒤 공백·줄바꿈은 입력 전에 뗀다."""
    u = (user or "").strip()
    if re.fullmatch(r"[^@\s]+@[^@\s]+\.[a-z]{2,}", u, re.I):
        return "email"
    return "phone" if re.fullmatch(r"\+?[\d .-]{8,15}", u) else "other"


def digits_summary(phone: str) -> str:
    """번호 자체는 남기지 않고 자리 수 종류만."""
    n = len(re.sub(r"\D", "", phone or ""))
    return "none" if n == 0 else ("8plus" if n >= 8 else "short")


def has_contact(detail: dict) -> bool:
    """비로그인 상세에 번호(자리 수 있음)가 이미 보이면 로그인 전후 비교 대상이 아니다."""
    return digits_summary(detail.get("detailPhone", "")) != "none"


def compare_rows(before: dict, after: dict) -> dict:
    return {
        "button_before": before.get("phoneProbe", ""),
        "button_after": after.get("phoneProbe", ""),
        "shown_before": digits_summary(before.get("detailPhone", "")),
        "shown_after": digits_summary(after.get("detailPhone", "")),
        "new_contact_after_login": digits_summary(before.get("detailPhone", "")) == "none" and digits_summary(after.get("detailPhone", "")) == "8plus",
    }


async def dialog_text(page) -> str:
    try:
        return (await page.evaluate("() => [...document.querySelectorAll('[role=dialog], .modal')].map(d => d.innerText).join(' ')") or "").lower()
    except Exception:  # noqa: BLE001
        return ""


def new_marker(before: str, after: str, markers: tuple[str, ...]) -> str:
    """단계 뒤 로그인 창에 새로 나타난 멈춤 낱말만(처음부터 있던 약관 글 등은 제외)."""
    b, a = (before or "").lower(), (after or "").lower()
    return next((m for m in markers if m in a and m not in b), "")


async def dialog_hint(page, user: str, password: str) -> str:
    """멈춘 화면의 안내 글(로그인 창 안 글자만, 입력한 아이디·비밀번호는 ***로 가림, 160자)."""
    try:
        t = await page.evaluate("() => { const d = document.querySelector('[role=dialog], .modal'); return d ? d.innerText : '' }")
    except Exception:  # noqa: BLE001
        return "(읽기 실패)"
    t = re.sub(r"\s+", " ", t or "")
    for secret in (user, password):
        if secret:
            t = t.replace(secret, "***")
    return t[:160]


# ── 대표 직접 OTP 입력(Lee 2026-11-30 "VPS에서 내가 이메일 OTP를 직접 입력할 수 있는 안전한 인증 환경") ──────────────
# 이메일 로그인은 메일로 받은 OTP가 필요하다. 이 저장소는 공개라 OTP를 글자 그대로 남기면 누구나 볼 수 있으므로:
#  대표가 메일로 받은 OTP를 GitHub Settings → Environments → ops-keys 비밀값 VIECLAM24H_OTP로 직접 등록하고(공개 입력란 사용 안 함, GPT 검토 #1313 P0)
#  'Vieclam24h OTP 전달' 워크플로(입력란 없음)를 실행하면 그 실행이 비밀값을 계정 비밀번호로 암호화해 하루 보관 파일로 남기고,
#  이 시험(VPS, 브라우저를 OTP 화면에 띄운 채 대기)이 그 파일만 받아 같은 비밀번호로 풀어 로그인 창에 1번만 넣는다(로그·화면에 OTP 없음, 재시도 없음).
#  받을 실행은 같은 저장소·그 워크플로 파일·master·수동 실행·성공·대표 계정·OTP 발송 뒤에 만든 것만(verify-artifact-run.sh와 같은 조건 + 실행한 사람).
OTP_WORKFLOW = ".github/workflows/vieclam24h-otp-submit.yml"
OTP_OWNER = "KHOAILANG0926"
OTP_WAIT_SECONDS = 285  # 사이트 OTP 유효 시간(4분 53초) 안
# 가짜 OTP 자체 점검(Lee 2026-12-01 "실제 인증 전 가짜 OTP로 전달·수신·복호화·시간 제한까지 검증"): 사이트에 접속하지 않고,
# 전달 워크플로가 비밀값 대신 이 고정 가짜 값을 암호화해 다른 이름의 보관 파일로 남긴다(실제 OTP 경로와 섞이지 않음).
FAKE_OTP = "246813"
TEST_ARTIFACT = "vieclam24h-otp-test"
TEST_ACTORS = (OTP_OWNER, "viecganban-bot")


def otp_run_ok(run: dict, repo: str, sent_at: str, test: bool = False) -> bool:
    """OTP 보관 파일을 받아도 되는 실행인지(출처 확인). 실제 OTP는 대표 계정 실행만, 가짜 점검은 대표·봇 실행."""
    return (run.get("path") == OTP_WORKFLOW and run.get("head_branch") == "master" and run.get("event") == "workflow_dispatch"
            and run.get("status") == "completed" and run.get("conclusion") == "success"
            and (run.get("repository") or {}).get("full_name") == repo and (run.get("head_repository") or {}).get("full_name") == repo
            and (run.get("actor") or {}).get("login") in (TEST_ACTORS if test else (OTP_OWNER,)) and (run.get("created_at") or "") >= sent_at)


def _gh(url: str, token: str, raw: bool = False):
    import urllib.request
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = r.read()
    return data if raw else json.loads(data)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D401 — 다시 보내지 않고 302를 그대로 돌려받는다
        return None


def download_artifact(archive_url: str, token: str) -> bytes:
    """보관 파일 받기. GitHub는 302로 저장소(blob) 서명 주소를 돌려주는데, urllib가 따라가면 GitHub 열쇠(Authorization)까지
    blob 저장소로 보내 거절된다(실행 #11 46580864479: 전달 #3 파일이 생긴 05:13:26부터 마감까지 HTTPError 11번).
    그래서 첫 요청은 따라가지 않고 Location만 받은 뒤, 서명 주소는 열쇠 없이 받는다."""
    import urllib.error
    import urllib.request
    opener = urllib.request.build_opener(_NoRedirect)
    req = urllib.request.Request(archive_url, headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"})
    try:
        with opener.open(req, timeout=30) as r:  # 302가 아니면(드묾) 그대로 내용
            return r.read()
    except urllib.error.HTTPError as e:
        if e.code not in (301, 302, 303, 307, 308) or not e.headers.get("Location"):
            raise
        location = e.headers["Location"]
    with urllib.request.urlopen(urllib.request.Request(location), timeout=60) as r:  # 열쇠 없이(서명 주소)
        return r.read()


def decrypt_otp(cipher_b64: bytes, password: str) -> str:
    import subprocess
    out = subprocess.run(["openssl", "enc", "-d", "-aes-256-cbc", "-pbkdf2", "-iter", "200000", "-a", "-A", "-pass", "env:OTP_PASS"],
                         input=cipher_b64, capture_output=True, env={"OTP_PASS": password, "PATH": os.environ.get("PATH", "")}, check=True)
    otp = out.stdout.decode().strip()
    if not re.fullmatch(r"\d{4,8}", otp):
        raise ValueError("OTP 모양 아님")
    return otp


async def wait_for_otp(sent_at: str, password: str, test: bool = False) -> str:
    """대표가 OTP 입력 워크플로를 실행할 때까지 기다렸다가 암호화된 OTP를 받아 푼다. 없으면 ''."""
    import io
    import time
    import zipfile
    token, repo = os.environ.get("GITHUB_TOKEN", ""), os.environ.get("GITHUB_REPOSITORY", "")
    if not token or not repo:
        return ""
    from datetime import datetime, timedelta, timezone
    now = datetime.now(timezone.utc)
    until = now + timedelta(seconds=OTP_WAIT_SECONDS)
    vn = timezone(timedelta(hours=7))
    print(f"OTP 발송 {now.astimezone(vn):%H:%M:%S}(베트남) — 전달 실행 마감 {until.astimezone(vn):%H:%M:%S}(베트남)")
    print(f"::notice::OTP 발송됨 — 메일의 OTP를 Settings → Environments → ops-keys 비밀값 VIECLAM24H_OTP로 등록한 뒤 'Vieclam24h OTP 전달' 워크플로를 실행하세요({OTP_WAIT_SECONDS // 60}분 안).")
    deadline = time.time() + OTP_WAIT_SECONDS
    while time.time() < deadline:
        await asyncio.sleep(5)
        try:
            runs = _gh(f"https://api.github.com/repos/{repo}/actions/workflows/{OTP_WORKFLOW.rsplit('/', 1)[-1]}/runs?per_page=5&event=workflow_dispatch", token)
            for run in runs.get("workflow_runs", []):
                if not otp_run_ok(run, repo, sent_at, test):
                    continue
                arts = _gh(f"https://api.github.com/repos/{repo}/actions/runs/{run['id']}/artifacts", token).get("artifacts", [])
                art = next((a for a in arts if a.get("name") == (TEST_ARTIFACT if test else "vieclam24h-otp") and not a.get("expired")), None)
                if not art:
                    continue
                z = zipfile.ZipFile(io.BytesIO(download_artifact(art["archive_download_url"], token)))
                print(f"OTP 보관 파일 받음(실행 {run['id']}, 출처 확인 통과)")
                return decrypt_otp(z.read("otp.enc"), password)
        except Exception as exc:  # noqa: BLE001 — 조회 실패는 다음 차례에 다시
            code = getattr(exc, "code", "")
            host = (getattr(exc, "url", "") or "").split("/")[2] if "://" in (getattr(exc, "url", "") or "") else ""
            print(f"  OTP 대기 중 조회 실패: {type(exc).__name__} {code} {host}".rstrip())
    return ""


def _navigated(exc: Exception) -> bool:
    """OTP를 넣자마자 사이트가 스스로 제출하고 화면을 바꾸면(실행 #15 46787869009) 옛 화면을 보던 호출이 이 오류로 끝난다 — 실패가 아니라 화면 전환."""
    m = str(exc)
    return "Execution context was destroyed" in m or "navigation" in m.lower() or "Target page, context or browser has been closed" in m


async def _settle(page) -> None:
    for state in ("load", "networkidle"):
        try:
            await page.wait_for_load_state(state, timeout=15000)
        except Exception:  # noqa: BLE001 — 기다림 시간 초과는 그대로 다음 단계(판정)로
            pass
    await page.wait_for_timeout(2000)


async def enter_otp(page, otp: str) -> None:
    """OTP 칸(한 칸 또는 한 글자씩 여러 칸)에 입력하고, 사이트가 자동으로 넘어가지 않으면 확인 버튼을 누른다. 자동 화면 전환은 정상 흐름으로 기다린다."""
    boxes = page.locator("input:visible:not([type=password]):not([placeholder*='vị trí' i])")
    cand = page.locator("input[autocomplete='one-time-code']:visible, input[maxlength='1']:visible, input[maxlength='6']:visible, input[type=tel]:visible, input[type=number]:visible").first
    target = cand if await cand.count() else boxes.last
    await target.click(timeout=5000)
    try:
        await page.keyboard.type(otp, delay=150)
        await page.wait_for_timeout(1500)
        btn = page.locator("button:visible", has_text=re.compile(r"^\s*(xác nhận|xác thực|đăng nhập|tiếp tục)\s*$", re.I)).first
        if await btn.count() and await btn.is_enabled():
            await btn.click(timeout=5000)
    except Exception as exc:  # noqa: BLE001
        if not _navigated(exc):
            raise
        print("OTP 입력 뒤 사이트가 스스로 화면을 넘김(자동 제출)")
    await _settle(page)


FAKE_OTP_PAGE = """<html><body><div role="dialog"><p>Xác thực OTP</p>
<input maxlength="1"><input maxlength="1"><input maxlength="1"><input maxlength="1"><input maxlength="1"><input maxlength="1">
<button onclick="document.body.dataset.sent=[...document.querySelectorAll('input')].map(i=>i.value).join('')">Xác nhận</button></div>
<script>document.querySelectorAll('input').forEach((el,i,all)=>el.addEventListener('input',()=>{if(el.value&&all[i+1])all[i+1].focus()}))</script></body></html>"""


async def otp_self_test(password: str) -> int:
    """가짜 OTP로 전달 → 받기(출처 확인) → 복호화 → 시간 제한 안 도착 → 입력칸에 넣기(사이트 대신 이 실행 안의 가짜 화면)를 점검. 실제 사이트·계정 접속 없음."""
    import time
    from datetime import datetime, timedelta, timezone
    from crawl_topcv import browser_page
    start = time.time()
    sent_at = (datetime.now(timezone.utc) - timedelta(seconds=30)).strftime("%Y-%m-%dT%H:%M:%SZ")
    otp = await wait_for_otp(sent_at, password, test=True)
    took = int(time.time() - start)
    if not otp:
        print(f"가짜 OTP 점검: 시간 제한({OTP_WAIT_SECONDS}초) 안에 전달 실행 없음 — 시간 초과 경로 확인(대기 {took}초)")
        return 3
    print(f"가짜 OTP 점검: 받기·출처 확인·복호화 {'일치' if otp == FAKE_OTP else '불일치'} (대기 {took}초, 제한 {OTP_WAIT_SECONDS}초)")
    if otp != FAKE_OTP:
        return 5
    async with browser_page() as page:
        await page.set_content(FAKE_OTP_PAGE)
        await enter_otp(page, otp)
        got = await page.evaluate("() => document.body.dataset.sent || [...document.querySelectorAll('input')].map(i=>i.value).join('')")
    print(f"가짜 OTP 점검: 입력칸 6개에 넣기 {'일치' if got == FAKE_OTP else '불일치'}")
    if got != FAKE_OTP:
        return 5
    nav = await fake_autonav_check(otp)
    print(f"가짜 OTP 점검: 입력 뒤 자동 화면 전환·로그인 판정 {nav}")
    return 0 if nav == "logged_in" else 5


async def fake_autonav_check(otp: str) -> str:
    """사이트처럼 6자리를 넣자마자 스스로 제출하고 다른 화면으로 넘어가는 가짜 화면(이 실행 안의 127.0.0.1)에서
    enter_otp가 오류 없이 넘어가고, 넘어간 화면을 로그인 상태로 판정하는지(실행 #15 원인 회귀)."""
    import http.server
    import threading
    from crawl_topcv import browser_page
    home = "<html><body><header>Xin chào <a>Quản lý hồ sơ</a> <a>Đăng xuất</a></header>" + "<p>Việc làm Bắc Ninh</p>" * 60 + "</body></html>"
    otp_page = FAKE_OTP_PAGE.replace("<script>", "<script>document.addEventListener('input',()=>{const v=[...document.querySelectorAll('input')].map(i=>i.value).join('');if(v.length===6)setTimeout(()=>location.href='/home',50)});")

    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_GET(self):
            body = (home if self.path.startswith("/home") else otp_page).encode()
            self.send_response(200)
            self.send_header("content-type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(body)

    srv = http.server.HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        async with browser_page() as page:
            await page.goto(f"http://127.0.0.1:{srv.server_port}/otp", wait_until="load")
            await enter_otp(page, otp)
            return classify_login_state(await page_text(page))
    finally:
        srv.shutdown()


async def login(page, user: str, password: str) -> str:
    user = (user or "").strip()
    kind = id_kind(user)
    print(f"아이디 모양: {kind}(길이 {len(user)})")
    """로그인 창을 열어 아이디·비밀번호만 넣는다. 캡차·OTP·인증 요구가 보이면 우회하지 않고 멈춘다. 반환: ok / no_password_form:<방법들> / challenge:<종류>."""
    await page.goto("https://vieclam24h.vn/", wait_until="domcontentloaded", timeout=45000)
    await page.wait_for_timeout(3000)
    opener = page.get_by_text(re.compile(r"đăng nhập", re.I)).first
    if not await opener.count():
        return "no_login_button"
    await opener.click(timeout=8000)
    await page.wait_for_timeout(2500)
    pw = page.locator("input[type=password]:visible").first
    if not await pw.count():
        # 기본 창은 'Zalo OTP'(인증 코드 필요)라 누르지 않는다. 사이트가 보여 주는 '이메일로 로그인'(아이디·비밀번호) 방법만 고른다 — 접근 제한 우회가 아니라 일반 사용자와 같은 정규 로그인 방법.
        pattern = r"đăng nhập bằng số điện thoại" if kind == "phone" else r"đăng nhập bằng email"
        method = page.get_by_text(re.compile(pattern, re.I)).first
        if not await method.count() or not await method.is_visible():
            other = page.get_by_text(re.compile(r"phương thức khác", re.I)).first
            if await other.count():
                await other.click(timeout=5000)
                await page.wait_for_timeout(1500)
        if await method.count():
            await method.click(timeout=5000)
            await page.wait_for_timeout(2000)
    # 정상 로그인의 화면 전환: (이메일/아이디 입력 → Tiếp tục → 비밀번호 입력 → 로그인). 단계마다 화면을 보고 다음 입력으로 간다(최대 4단계).
    # 입력·버튼·안내 글은 로그인 창 안에서만 찾는다 — 창 밖 머리 줄 검색칸(type=text)에 아이디가 들어가거나, 페이지 다른 곳 글자를 오류로 읽지 않게(6차 실행 46483331911).
    # 인증 코드·OTP·캡차를 요구하는 화면이 새로 나오면 우회하지 않고 멈춘다.
    # 7차 실행 46484845052: 창 요소가 [role=dialog]·.modal로 잡히지 않아 아이디 칸을 못 찾음 — 입력칸은 창의 안내 글(placeholder: 'Nhập email của bạn' 등)로 찾는다.
    id_hint = "điện thoại" if kind == "phone" else "email"
    trace: list[str] = []
    id_done = False
    for _ in range(4):
        pw = page.locator("input[type=password]:visible").first
        if await pw.count():
            before = await dialog_text(page)
            await pw.fill(password)
            trace.append("비밀번호 입력")
            submit = page.locator("button:visible", has_text=re.compile(r"^\s*(đăng nhập|tiếp tục|xác nhận)\s*$", re.I)).first
            if await submit.count():
                await submit.click(timeout=5000)
            else:
                await pw.press("Enter")
            await page.wait_for_timeout(4500)
            new_mark = new_marker(before, await dialog_text(page), CHALLENGE_MARKERS)
            if new_mark:
                return f"challenge:{new_mark} | 화면: {await dialog_hint(page, user, password)}"
            state = classify_login_state(await page_text(page))
            return "ok" if state == "logged_in" else f"not_logged_in:{state} | 단계 {' → '.join(trace)} | 화면: {await dialog_hint(page, user, password)}"
        idf = page.locator(f"input[placeholder*='{id_hint}' i]:visible").first
        if await idf.count() and not id_done:
            before = await dialog_text(page)
            await idf.fill(user)
            id_done = True
            trace.append("아이디 입력")
            nxt = page.locator("button:visible", has_text=re.compile(r"tiếp tục", re.I)).first
            if await nxt.count():
                await nxt.click(timeout=5000)
                trace.append("Tiếp tục 누름")
            else:
                await idf.press("Enter")
                trace.append("Enter")
            try:
                await page.locator("input[type=password]").first.wait_for(state="visible", timeout=8000)
                trace.append("비밀번호 칸 나옴")
            except Exception:  # noqa: BLE001 — 비밀번호 칸이 안 나오면 아래에서 새 안내 글을 본다
                pass
            after = await dialog_text(page)
            new_mark = new_marker(before, after, STEP_STOP_MARKERS)
            if new_mark and "otp" in after and os.environ.get("OTP_RELAY") == "1":
                # 정상 이메일 로그인 절차의 OTP 단계 — 대표가 직접 받은 OTP를 넣는다(우회 아님). 받지 못하면 멈춘다.
                from datetime import datetime, timedelta, timezone
                sent_at = (datetime.now(timezone.utc) - timedelta(seconds=30)).strftime("%Y-%m-%dT%H:%M:%SZ")
                trace.append("OTP 화면")
                otp = await wait_for_otp(sent_at, password)
                if not otp:
                    return "challenge:otp_timeout(대표 OTP 입력 없음)"
                await enter_otp(page, otp)
                trace.append("OTP 입력")
                state = classify_login_state(await page_text(page))
                return "ok" if state == "logged_in" else f"not_logged_in:{state} | 단계 {' → '.join(trace)} | 화면: {await dialog_hint(page, user, password)}"
            if new_mark:
                return f"challenge:{new_mark} | 화면: {await dialog_hint(page, user, password)}"
            continue
        break
    fields = await page.evaluate("""() => [...document.querySelectorAll('input')].filter(e => e.offsetParent !== null).map(e => e.type + (e.placeholder ? '(' + e.placeholder.slice(0, 20) + ')' : '')).slice(0, 6)""")
    btns = await page.evaluate("""() => [...document.querySelectorAll('[role=dialog] button, [role=dialog] a, .modal button, .modal a')]
      .map(e => (e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ')).filter(t => t && t.length < 40).slice(0, 10)""")
    return "no_password_form:" + " | ".join(btns) + " || 입력칸 " + ", ".join(fields) + " || 단계 " + (" → ".join(trace) or "없음")


async def run(limit: int) -> int:
    from crawl_topcv import browser_page, crawl_category, fetch_job_detail, location_histogram, region_cards
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    user, password = os.environ.get("VIECLAM24H_ID", ""), os.environ.get("VIECLAM24H_PW", "")
    if os.environ.get("OTP_SELF_TEST") == "1":
        return await otp_self_test(password)
    rows: list[dict] = []
    urls: list[str] = []
    # 로그인(OTP)을 맨 먼저 한다 — 예전에는 비로그인 상세 3~5건을 먼저 읽어 OTP가 시작 몇 분 뒤에 발송돼 대표가 발송 시점을 알기 어려웠다
    # (실행 46561838684: OTP 발송 ~02:34, 대기 끝 02:39:22, 대표 전달 실행 02:39:40 → 18초 늦음). 비로그인 비교는 세션 없는 새 브라우저로 따로.
    if user and password:
        async with browser_page() as page:
            state = "reuse"
            if not STATE_FILE.exists():
                res = await login(page, user, password)
                print(f"로그인 시도 결과: {res.split(':')[0]}" + (f" ({res.split(':', 1)[1]})" if ":" in res else ""))
                if res != "ok":
                    print("::error::로그인 단계에서 멈춤 — 우회하지 않음, 사람 확인 전 재실행 금지")
                    return 3
                await page.context.storage_state(path=str(STATE_FILE))
                STATE_FILE.chmod(0o600)  # 세션은 이 실행기 계정만 읽는다
                state = "new"
            print(f"세션: {state}(저장 파일 {'있음' if STATE_FILE.exists() else '없음'})")
    else:
        print("::warning::VIECLAM24H_ID/PW 없음 — 로그인 단계 건너뜀(비로그인 결과만)")
    async with browser_page() as page:  # 세션 없는 새 브라우저 = 비로그인 화면
        candidates: list[str] = []
        for list_url in LIST_URLS:
            raw = await crawl_category(page, list_url)
            cards = region_cards(list_url, raw)
            print(f"목록 {list_url.rsplit('/', 1)[-1][:40]}: 카드 {len(raw)}개 중 박닌·박장 {len(cards)}개 | 지역 분포: {location_histogram(raw)}")
            candidates += [c["href"] for c in cards if c["href"] not in candidates]
            if len(candidates) >= MAX_CANDIDATES:
                break
        candidates = candidates[:MAX_CANDIDATES]
        if not candidates:
            print("::error::목록에서 박닌·박장 공고를 받지 못함(차단 화면이면 우회하지 않음)")
            return 4
        # 비로그인 상세에서 연락처(번호)가 없는 공고만 골라 같은 주소를 로그인 뒤에 다시 본다 — 부족하면 실제 수량만 보고한다.
        seen_with_phone = 0
        for u in candidates:
            if len(urls) >= limit:
                break
            d = await fetch_job_detail(page, u)
            if has_contact(d):
                seen_with_phone += 1
                continue
            urls.append(u)
            rows.append({"phoneProbe": d.get("phoneProbe", ""), "detailPhone": ""})
        print(f"비로그인 확인 {len(urls) + seen_with_phone}건 중 연락처 없음 {len(urls)}건(목표 {limit}건, 연락처 있는 공고 {seen_with_phone}건 제외)")
        if len(urls) < limit:
            print(f"::notice::연락처 없는 공고가 목표보다 적음 — 실제 {len(urls)}건만 비교")
        if not urls:
            return 4
    if not user or not password:
        return 0
    async with browser_page(storage_state=str(STATE_FILE)) as page:
        await page.goto("https://vieclam24h.vn/", wait_until="domcontentloaded", timeout=45000)
        await page.wait_for_timeout(3000)
        ls = classify_login_state(await page_text(page))
        print(f"세션 재사용 후 상태: {ls}")
        if ls != "logged_in":
            print("::error::저장 세션이 만료됨(session_expired) — 세션 파일을 지우고 멈춤, 다음 실행이 새로 로그인(캡차·OTP면 그때 멈춤)")
            STATE_FILE.unlink(missing_ok=True)
            return 3
        for i, u in enumerate(urls):
            d = await fetch_job_detail(page, u)
            c = compare_rows(rows[i], {"phoneProbe": d.get("phoneProbe", ""), "detailPhone": d.get("detailPhone", "")})
            print(f"공고 {i + 1}: " + json.dumps(c, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(line_buffering=True)  # 로그가 실행 중에 바로 보이게(예전엔 끝날 때 한꺼번에 나와 'OTP 발송됨' 안내를 제때 못 봄)
    sys.path.insert(0, str(Path(__file__).parent))
    sys.exit(asyncio.run(run(max(3, min(5, int(os.environ.get("PROBE_LIMIT", "5")))))))
