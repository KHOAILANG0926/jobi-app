"""
Muaban(muaban.net) 로그인 화면 읽기 시험 — 로그인하지 않음, 계정 정보 없음, DB 저장 없음(Lee 2026-12-08 "로그인기능을넣자").

확인할 것(로그인 기능을 만들기 전): 로그인이 전화번호+비밀번호 방식인지, 문자 인증(OTP)·소셜 로그인만 있는지.
요청은 첫 화면 1번 + 로그인 화면 후보 몇 번, 사이 2~4초. 차단 문구가 보이면 바로 멈춘다(우회 금지).
출력은 입력칸 이름·종류와 낱말 유무뿐(값 없음).
"""

import re
import sys

import muaban_probe as mp

BASE = mp.BASE
CANDIDATES = ["/dang-nhap", "/login", "/account/login", "/dang-ky"]
LOGIN_LINK = re.compile(r'href="([^"]*(?:dang-nhap|login|signin|dang-ky)[^"]*)"', re.I)
INPUT = re.compile(r"<input\b([^>]*)>", re.I)
ATTR = re.compile(r'(type|name|id|placeholder|autocomplete)="([^"]*)"', re.I)
WORDS = ["mật khẩu", "password", "otp", "mã xác thực", "mã xác nhận", "số điện thoại", "google", "facebook", "apple", "zalo", "captcha", "recaptcha"]


def inputs_of(html: str) -> list:
    out = []
    for m in INPUT.finditer(html):
        attrs = {k.lower(): v[:40] for k, v in ATTR.findall(m.group(1))}
        if attrs:
            out.append(attrs)
    return out[:12]


def summarize(html: str) -> dict:
    low = html.lower()
    return {
        "size": len(html),
        "has_next_data": bool(mp.next_data(html)),
        "inputs": inputs_of(html),
        "words": {w: low.count(w) for w in WORDS if low.count(w)},
        "login_links": sorted({u[:80] for u in LOGIN_LINK.findall(html)})[:8],
    }


def main() -> int:
    print("== 1) 첫 화면", BASE)
    st, home = mp.get(BASE + "/")
    print("  상태", st, "크기", len(home))
    if mp.is_blocked(st, home):
        print("::error::첫 화면 차단 — 중단(우회하지 않음)", st, mp.block_phrase(st, home))
        return 2
    s = summarize(home)
    print("  로그인 링크 후보:", s["login_links"] or "없음")
    print("  낱말:", s["words"] or "없음", "| 입력칸", s["inputs"])
    urls = []
    for u in s["login_links"] + CANDIDATES:
        full = u if u.startswith("http") else BASE + (u if u.startswith("/") else "/" + u)
        if full.startswith(BASE) and full not in urls:
            urls.append(full)
    found = False
    for url in urls[:4]:
        mp.pause()
        print("== 2) 로그인 화면 후보", url)
        st, html = mp.get(url)
        print("  상태", st, "크기", len(html))
        if mp.is_blocked(st, html):
            print("::error::차단 — 중단(우회하지 않음)", st, mp.block_phrase(st, html))
            return 2
        if st != 200:
            continue
        r = summarize(html)
        print("  __NEXT_DATA__", "있음" if r["has_next_data"] else "없음", "| 입력칸", r["inputs"])
        print("  낱말:", r["words"] or "없음")
        found = found or bool(r["inputs"])
    print("== 결과:", "로그인 입력칸 읽음" if found else "입력칸 못 찾음(스크립트로 그리는 화면일 수 있음 — 브라우저 시험 필요)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
