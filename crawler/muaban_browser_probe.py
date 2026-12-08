"""
Muaban 브라우저 로그인 시험 — 실제 화면으로 1번 로그인하고, 로그인 요청과 연락처 보기 요청이 어떻게 오가는지 본다.
(Lee 2026-12-08: 요청 주소를 코드에서 못 찾아 로그인 요청이 404 — 브라우저가 실제로 보내는 요청을 읽는다.) DB 저장 없음.

규칙: 로그인은 이 실행에서 딱 1번(실패해도 다시 시도하지 않음 — 계정 잠김 방지). 캡차·인증번호 화면이 나오면 우회하지 않고 멈춘다.
계정 값은 환경값(MUABAN_PHONE·MUABAN_PASSWORD)에서만 읽고, 출력에는 요청 주소·상태·칸 이름·번호 끝 3자리만 남긴다(값·토큰 없음).
"""

import asyncio
import json
import os
import re
import sys
from urllib.parse import urlsplit

BASE = "https://muaban.net"
CHALLENGE = ("captcha", "mã otp", "nhập mã xác", "mã xác thực", "tài khoản bị khóa", "tạm khóa")
INTEREST = re.compile(r"/v1/users|login|phone|contact|reveal|show-phone|get-phone", re.I)


def keys_of(txt: str):
    try:
        j = json.loads(txt)
    except ValueError:
        return "JSON 아님"
    if isinstance(j, dict):
        d = j.get("data")
        return {"top": sorted(j.keys())[:10], "data": sorted(d.keys())[:14] if isinstance(d, dict) else type(d).__name__}
    return type(j).__name__


def mask_digits(t: str) -> list:
    last3 = [re.sub(r"\D", "", m)[-3:] for m in re.findall(r"0\d[\d .]{8,11}", t)]
    return ["…" + x for x in last3][:3]


async def main() -> int:
    phone = os.environ.get("MUABAN_PHONE", "").strip()
    pw = os.environ.get("MUABAN_PASSWORD", "").strip()
    print("== 0) 계정 값:", {"MUABAN_PHONE": bool(phone), "MUABAN_PASSWORD": bool(pw)})
    if not (phone and pw):
        print("::error::계정 값 없음 — 중단")
        return 1
    try:
        from playwright.async_api import async_playwright
    except ImportError as e:
        print("::error::playwright 없음:", e)
        return 1
    seen: list = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-setuid-sandbox"])
        ctx = await browser.new_context(locale="vi-VN", viewport={"width": 1280, "height": 900})
        page = await ctx.new_page()

        async def on_resp(r):
            u = r.url
            if r.request.resource_type not in ("xhr", "fetch") or not INTEREST.search(u):
                return
            try:
                body = await r.text()
            except Exception:  # noqa: BLE001
                body = ""
            req_keys = ""
            try:
                pd = r.request.post_data
                if pd:
                    j = json.loads(pd)
                    req_keys = sorted(j.keys()) if isinstance(j, dict) else type(j).__name__
            except Exception:  # noqa: BLE001
                req_keys = "본문 읽기 실패"
            sp = urlsplit(u)
            seen.append((r.request.method, sp.netloc + sp.path, r.status, req_keys, keys_of(body), mask_digits(body)))

        page.on("response", on_resp)
        print("== 1) 로그인 화면")
        await page.goto(BASE + "/account/login", wait_until="domcontentloaded", timeout=45000)
        await page.wait_for_timeout(3000)
        try:
            await page.fill('input[name="phone"]', phone, timeout=10000)
            await page.fill('input[name="password"]', pw, timeout=10000)
        except Exception as e:  # noqa: BLE001
            print("::error::입력칸 못 찾음:", type(e).__name__)
            await browser.close()
            return 1
        btn = page.locator('button[type="submit"], button:has-text("Đăng nhập")').first
        await btn.click(timeout=10000)
        await page.wait_for_timeout(6000)
        html = (await page.content()).lower()
        hit = [w for w in CHALLENGE if w in html]
        print("  로그인 뒤 주소:", urlsplit(page.url).netloc + urlsplit(page.url).path)
        print("  인증 화면 낱말:", hit or "없음")
        print("  쿠키 이름:", sorted({c["name"] for c in await ctx.cookies() if re.search(r"token|sess|auth|user", c["name"], re.I)}))
        for s in seen:
            print("  요청:", s)
        if hit:
            print("::warning::인증 화면 — 우회하지 않고 멈춤")
            await browser.close()
            return 2
        seen.clear()
        print("== 2) 로그인 상태로 채용 목록·상세 1건")
        await page.goto(BASE + "/viec-lam/bac-ninh", wait_until="domcontentloaded", timeout=45000)
        await page.wait_for_timeout(2500)
        link = await page.evaluate("""() => { const a=[...document.querySelectorAll('a[href]')].map(x=>x.getAttribute('href')).find(h=>/-id\\d+$/.test(h)); return a||''; }""")
        print("  상세 링크:", link or "없음")
        if link:
            await page.goto(BASE + link if link.startswith("/") else link, wait_until="domcontentloaded", timeout=45000)
            await page.wait_for_timeout(3000)
            body = await page.inner_text("body")
            print("  본문 속 번호:", mask_digits(body))
            reveal = page.locator('button:has-text("Hiện số"), button:has-text("Bấm để hiện"), a:has-text("Hiện số"), [class*="phone"] button').first
            try:
                n = await reveal.count()
            except Exception:  # noqa: BLE001
                n = 0
            print("  번호 보기 버튼:", n)
            if n:
                try:
                    await reveal.click(timeout=8000)
                    await page.wait_for_timeout(3000)
                    print("  클릭 뒤 번호:", mask_digits(await page.inner_text("body")))
                except Exception as e:  # noqa: BLE001
                    print("  버튼 클릭 실패:", type(e).__name__)
            for s in seen:
                print("  요청:", s)
        await browser.close()
    print("== 결과: 끝")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
