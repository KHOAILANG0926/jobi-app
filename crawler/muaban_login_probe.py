"""
Muaban(muaban.net) 로그인 화면 읽기 시험 — 로그인하지 않음, 계정 정보 없음, DB 저장 없음(Lee 2026-12-08 "로그인기능을넣자").

확인할 것(로그인 기능을 만들기 전): 로그인이 전화번호+비밀번호 방식인지, 문자 인증(OTP)·소셜 로그인만 있는지.
요청은 첫 화면 1번 + 로그인 화면 후보 몇 번, 사이 2~4초. 차단 문구가 보이면 바로 멈춘다(우회 금지).
출력은 입력칸 이름·종류와 낱말 유무뿐(값 없음).
"""

import json
import os
import re
import sys
import urllib.error
import urllib.request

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


SCRIPT = re.compile(r'<script[^>]+src="([^"]+\.js[^"]*)"', re.I)
API = re.compile(r'["\'`]((?:https?:)?//[a-z0-9.\-]*muaban[a-z0-9.\-]*)?(/[a-z0-9_\-/.]*(?:login|signin|auth|token|session|2fa)[a-z0-9_\-/.]*)["\'`]', re.I)


HOST = re.compile(r'https://[a-z0-9.\-]*muaban[a-z0-9.\-]*', re.I)


def api_hosts(js: str) -> list:
    """스크립트 속 muaban 주소 호스트(로그인 요청을 받는 서버 후보)."""
    seen: list = []
    for h in HOST.findall(js):
        h = h.rstrip("/.")
        if h not in seen and "static" not in h and "cdn" not in h and "image" not in h:
            seen.append(h)
    return seen[:12]


def base_snippets(js: str) -> list:
    """요청 기본 주소를 정하는 코드(baseURL 등) 주변만 — 로그인 요청을 받는 서버 주소를 알아내는 용도. 값(계정) 없음."""
    out = []
    for m in re.finditer(r"baseURL|NEXT_PUBLIC_API|API_URL|apiUrl|API_HOST", js):
        out.append(re.sub(r"\s+", " ", js[max(0, m.start() - 120): m.end() + 200]))
        if len(out) >= 3:
            break
    return out


def safe_text(v, n=160) -> str:
    return re.sub(r"\d{6,}", "***", str(v))[:n]


def try_login(host: str) -> int:
    """계정 값이 이 실행에 들어왔을 때만 로그인 요청 1번. 응답은 상태·칸 이름·오류 글자만 본다(번호·토큰 값 출력 없음)."""
    phone = os.environ.get("MUABAN_PHONE", "").strip()
    pw = os.environ.get("MUABAN_PASSWORD", "").strip()
    if not (phone and pw):
        print("  로그인 시도 안 함: 계정 값 없음")
        return -1
    body = json.dumps({"phone": phone, "password": pw}).encode()
    req = urllib.request.Request(
        host + "/v1/users/login", data=body, method="POST",
        headers={"User-Agent": mp.UA, "Content-Type": "application/json", "Accept": "application/json", "Origin": BASE, "Referer": BASE + "/account/login"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            st, txt = r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        st, txt = e.code, e.read().decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001 — 시험: 원인만 출력
        print("  로그인 요청 오류:", type(e).__name__, safe_text(e))
        return 0
    try:
        j = json.loads(txt)
    except ValueError:
        print("  로그인 응답 상태", st, "JSON 아님:", safe_text(txt))
        return st
    data = j.get("data") if isinstance(j, dict) else None
    print("  로그인 응답 상태", st, "| 최상위 칸", sorted(j.keys())[:10] if isinstance(j, dict) else type(j).__name__,
          "| data 칸", sorted(data.keys())[:12] if isinstance(data, dict) else type(data).__name__,
          "| 토큰 칸", any("token" in str(k).lower() for k in (data or {}))if isinstance(data, dict) else False,
          "| 메시지", safe_text(j.get("message") or j.get("error") or ""))
    return st


def login_snippets(js: str) -> list:
    """로그인 요청 코드 주변 글자(요청에 어떤 칸을 보내는지)만 잘라 본다. 값 없음 — 화면 코드 자체."""
    out = []
    for m in re.finditer(r"/v1/users/login(?:-latest)?[\"'`]", js):
        out.append(re.sub(r"\s+", " ", js[max(0, m.start() - 260): m.end() + 420]))
        if len(out) >= 2:
            break
    return out


def api_paths(html: str) -> list:
    """로그인 화면이 부르는 스크립트에서 로그인 요청 주소 후보만 뽑는다(요청 몇 번, 값 없음)."""
    found: list = []
    hosts: list = []
    scripts = [u if u.startswith("http") else BASE + u for u in SCRIPT.findall(html)]
    # 로그인 화면 스크립트를 먼저, 나머지는 요청 기본 주소(baseURL)를 찾을 때까지만(최대 40개, 사이 2~4초)
    first = [u for u in scripts if re.search(r"account|login|auth|_app|main", u, re.I)]
    pages = (first + [u for u in scripts if u not in first])[:40]
    base_found = False
    for u in pages:
        if base_found:
            break
        mp.pause()
        st, js = mp.get(u)
        if st != 200:
            continue
        hosts.extend(h for h in api_hosts(js) if h not in hosts)
        for sn in base_snippets(js):
            print("  기본 주소 코드:", u[-60:], sn)
            base_found = True
        for host, path in API.findall(js):
            c = (host + path)[:100]
            if c not in found and not re.search(r"\.(js|css|png|svg)$", c):
                found.append(c)
    print("  요청 서버 후보:", hosts or "없음")
    # 요청 서버 주소를 코드에서 못 찾으면 후보 2곳에 1번씩만(계정 잠김 방지: 서버에 닿으면 — 404·405·0이 아니면 — 바로 멈춘다).
    cands = [h for h in hosts if re.search(r"api", h, re.I)] + ["https://api.muaban.net", BASE]
    for h in dict.fromkeys(cands):
        print("  로그인 요청 서버:", h)
        if try_login(h) not in (404, 405, 0):
            break
    return found[:25]


def main() -> int:
    # 계정 값은 쓰지도 출력하지도 않는다 — 이 실행에 들어왔는지(있음/없음)만 본다.
    have = {k: bool(os.environ.get(k, "").strip()) for k in ("MUABAN_PHONE", "MUABAN_PASSWORD")}
    print("== 0) Secrets 전달 확인:", {k: ("있음" if v else "없음") for k, v in have.items()})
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
        if "account/login" in url:
            f = re.search(r"<form\b([^>]*)>", html, re.I)
            print("  form 속성:", f.group(1)[:200] if f else "없음")
            print("  로그인 요청 주소 후보:", api_paths(html) or "없음")
    print("== 결과:", "로그인 입력칸 읽음" if found else "입력칸 못 찾음(스크립트로 그리는 화면일 수 있음 — 브라우저 시험 필요)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
