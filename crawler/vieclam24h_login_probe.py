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
LIST_URL = "https://vieclam24h.vn/viec-lam-bac-ninh.html"


def classify_login_state(body_text: str) -> str:
    """logged_in / logged_out — 화면 머리의 'Đăng ký/Đăng nhập'가 보이면 로그아웃 상태(번호·계정 값은 보지 않음)."""
    b = (body_text or "").lower()
    return "logged_out" if any(m in b for m in LOGGED_OUT_MARKERS) else "logged_in"


def challenge_marker(body_text: str) -> str:
    b = (body_text or "").lower()
    return next((m for m in CHALLENGE_MARKERS if m in b), "")


def digits_summary(phone: str) -> str:
    """번호 자체는 남기지 않고 자리 수 종류만."""
    n = len(re.sub(r"\D", "", phone or ""))
    return "none" if n == 0 else ("8plus" if n >= 8 else "short")


def compare_rows(before: dict, after: dict) -> dict:
    return {
        "button_before": before.get("phoneProbe", ""),
        "button_after": after.get("phoneProbe", ""),
        "shown_before": digits_summary(before.get("detailPhone", "")),
        "shown_after": digits_summary(after.get("detailPhone", "")),
        "new_contact_after_login": digits_summary(before.get("detailPhone", "")) == "none" and digits_summary(after.get("detailPhone", "")) == "8plus",
    }


async def login(page, user: str, password: str) -> str:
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
        btns = await page.evaluate("""() => [...document.querySelectorAll('[role=dialog] button, [role=dialog] a, .modal button, .modal a')]
          .map(e => (e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ')).filter(t => t && t.length < 40).slice(0, 10)""")
        return "no_password_form:" + " | ".join(btns)
    idf = page.locator("input[type=email]:visible, input[type=tel]:visible, input[type=text]:visible").first
    await idf.fill(user)
    await pw.fill(password)
    await page.keyboard.press("Enter")
    await page.wait_for_timeout(4000)
    body = await page.locator("body").inner_text(timeout=5000)
    if challenge_marker(body):
        return f"challenge:{challenge_marker(body)}"
    return "ok" if classify_login_state(body) == "logged_in" else "still_logged_out"


async def run(limit: int) -> int:
    from crawl_topcv import browser_page, crawl_category, fetch_job_detail, region_cards
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    user, password = os.environ.get("VIECLAM24H_ID", ""), os.environ.get("VIECLAM24H_PW", "")
    rows: list[dict] = []
    urls: list[str] = []
    async with browser_page() as page:
        cards = region_cards(LIST_URL, await crawl_category(page, LIST_URL))
        urls = [c["href"] for c in cards][:limit]
        if not urls:
            print("::error::목록에서 박닌·박장 공고를 받지 못함(차단 화면이면 우회하지 않음)")
            return 4
        print(f"대상 {len(urls)}건(박닌·박장 목록 앞쪽, 비로그인 화면 기준)")
        for u in urls:
            d = await fetch_job_detail(page, u)
            rows.append({"phoneProbe": d.get("phoneProbe", ""), "detailPhone": d.get("detailPhone", "")})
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
        ls = classify_login_state(await page.locator("body").inner_text(timeout=5000))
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
