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
    return await page.evaluate("() => document.body ? document.body.textContent || '' : ''")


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
            new_mark = new_marker(before, await dialog_text(page), STEP_STOP_MARKERS)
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
    rows: list[dict] = []
    urls: list[str] = []
    async with browser_page() as page:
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
            print("::warning::VIECLAM24H_ID/PW 없음 — 로그인 단계 건너뜀(비로그인 결과만)")
            return 0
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
    sys.path.insert(0, str(Path(__file__).parent))
    sys.exit(asyncio.run(run(max(3, min(5, int(os.environ.get("PROBE_LIMIT", "5")))))))
