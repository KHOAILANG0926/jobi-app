"""#872 기존 39건 대체 해결 방법 실증(시험 전용 — 병합하지 않는 시험 브랜치, 대표 2026-12-05 허용).

기존 수집·저장 경로를 쓰지 않는다: DB 쓰기·상태 기록·공고 저장 없음. 지정한 기존 공고 주소와 회사 이름만 읽는다.
A1 같은 사이트의 고용주 소개 화면(공고 화면의 회사 링크·JSON-LD hiringOrganization.sameAs)에서 전화·이메일
A2 회사 공식 사이트(소개 화면·JSON-LD의 회사 사이트 주소) 첫 화면·연락 화면에서 전화·이메일
A3 공개 기업 정보(masothue.com 회사 검색)에서 회사명·주소·전화 — 회사 실재·이름 대조용
차단(403·429·로봇 확인)된 사이트는 그 실행에서 다시 요청하지 않는다(우회 없음). 결과 번호는 기록·출력 모두 끝 3자리만.
입력(PROBE_URLS): "alt <공고 주소> … q=<회사 이름(띄어쓰기는 +)> …"
"""
from __future__ import annotations

import json
import os
import random
import re
import time
import urllib.parse

import vieclamnhamay_probe as v
from job_quality import ascii_key

SEP2 = r"(?:[.\-]\s?|\s)?"
PHONE = re.compile(rf"(?<!\d)(0[35789](?:{SEP2}\d){{8}}|02[2-9](?:{SEP2}\d){{8}})(?![\s.\-]?\d)")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
SOCIAL = re.compile(r"online\.gov\.vn|dmca|facebook|zalo|youtube|tiktok|linkedin|instagram|twitter|google|apple|gstatic|cloudflare|schema\.org|w3\.org", re.I)
PROFILE = re.compile(r"/(?:nha-tuyen-dung|cong-ty|viec-lam-cua|company|employer|ntd)/", re.I)
stopped: set[str] = set()
site_nums: dict[str, set] = {}
render = None  # careerviet·glints: 기존 audit와 같은 받아 둔 크로미움


def tail(p: str) -> str:
    return "…" + re.sub(r"\D", "", p)[-3:]


def contacts(text: str) -> dict:
    phones = sorted({tail(m) for m in PHONE.findall(text) if not re.sub(r"\D", "", m).endswith("000000")})
    emails = sorted({e.split("@")[1] for e in EMAIL.findall(text) if not e.lower().endswith((".png", ".jpg", ".webp"))})
    return {"phones": phones, "email_domains": emails}


def fetch(url: str) -> tuple[int, str]:
    host = urllib.parse.urlparse(url).netloc.removeprefix("www.")
    if host in stopped:
        return -2, ""
    time.sleep(random.uniform(2, 4))
    s, page = v.get(url)
    if v.blocked(s, page):
        stopped.add(host)
    return s, page


def rfetch(url: str) -> tuple[int, str]:
    global render
    host = urllib.parse.urlparse(url).netloc.removeprefix("www.")
    if host in stopped:
        return -2, ""
    if render is None:
        from playwright.sync_api import sync_playwright
        from sites_extract import installed_chromium
        p = sync_playwright().start()
        try:
            b = p.chromium.launch()
        except Exception:  # noqa: BLE001
            b = p.chromium.launch(executable_path=installed_chromium())
        render = b.new_page(user_agent=v.UA, locale="vi-VN")
    time.sleep(random.uniform(2, 4))
    v._count += 1
    r = render.goto(url, wait_until="networkidle", timeout=45000)
    s, page = (r.status if r else 0), render.content()
    if v.blocked(s, page):
        stopped.add(host)
    return s, page


def jsonld_org(page: str) -> dict:
    for blob in re.findall(r'(?is)<script[^>]+application/ld\+json[^>]*>(.*?)</script>', page):
        try:
            d = json.loads(blob.strip())
        except Exception:  # noqa: BLE001
            continue
        for x in d if isinstance(d, list) else [d]:
            if isinstance(x, dict) and x.get("@type") == "JobPosting" and isinstance(x.get("hiringOrganization"), dict):
                return x["hiringOrganization"]
    return {}


def ext_sites(page: str, own_host: str) -> list[str]:
    out = []
    for href in re.findall(r"""href=["'](https?://[^"'#]+)["']""", page):
        h = urllib.parse.urlparse(href).netloc.removeprefix("www.")
        if h and own_host not in h and not SOCIAL.search(h) and "careerlink" not in h and href not in out:
            out.append(href)
    return out


def job(url: str) -> dict:
    host = urllib.parse.urlparse(url).netloc.removeprefix("www.")
    row = {"url": url, "host": host}
    if host not in site_nums:
        hs, hp = fetch(f"https://{urllib.parse.urlparse(url).netloc}/")
        site_nums[host] = set(contacts(v.visible_text(hp))["phones"]) if hs == 200 else set()
    s, page = fetch(url) if host not in ("careerviet.vn", "glints.com") else rfetch(url)
    row["job_status"] = s
    if s != 200 or v.blocked(s, page):
        row["stop"] = v.blocked(s, page) or str(s)
        return row
    org = jsonld_org(page)
    company = (org.get("name") or "").strip()
    row["company"] = company
    cands = []
    for key in ("sameAs", "url"):
        if isinstance(org.get(key), str):
            cands.append(urllib.parse.urljoin(url, org[key]))
    for href, label in re.findall(r"""<a[^>]+href=["']([^"'#]+)["'][^>]*>(.*?)</a>""", page, re.S):
        u = urllib.parse.urljoin(url, href)
        lab = ascii_key(re.sub(r"<[^>]+>", " ", label))
        if urllib.parse.urlparse(u).netloc.removeprefix("www.") == host and PROFILE.search(u) and company and lab and lab == ascii_key(company):
            cands.append(u)
    words = [w for w in ascii_key(company).split() if w not in {"cong", "ty", "tnhh", "co", "phan", "cp", "mot", "thanh", "vien", "viet", "nam", "chuoi", "cua", "hang"}]
    for href in re.findall(r"""href=["']([^"'#]+)["']""", page):
        u = urllib.parse.urljoin(url, href)
        slug = ascii_key(urllib.parse.urlparse(u).path.replace("-", " "))
        if urllib.parse.urlparse(u).netloc.removeprefix("www.") == host and PROFILE.search(u) and words and all(w in slug for w in words[:2]):
            cands.append(u)
    prof = next((c for c in cands if urllib.parse.urlparse(c).netloc.removeprefix("www.") == host and c != url and urllib.parse.urlparse(c).path not in ("", "/")), "")
    row["profile"] = bool(prof)
    sites = [c for c in cands if urllib.parse.urlparse(c).netloc.removeprefix("www.") != host]
    if prof:
        s2, p2 = fetch(prof) if host not in ("careerviet.vn", "glints.com") else rfetch(prof)
        row["profile_status"] = s2
        if s2 == 200 and not v.blocked(s2, p2):
            c1 = contacts(v.visible_text(p2))
            row["A1"] = {**c1, "phones": [p for p in c1["phones"] if p not in site_nums.get(host, set())], "site_numbers_removed": sorted(site_nums.get(host, set()))}
            sites += ext_sites(p2, host)
    if sites:
        home = sites[0]
        row["A2_site_host"] = urllib.parse.urlparse(home).netloc.removeprefix("www.")
        s3, p3 = fetch(home)
        row["A2_status"] = s3
        if s3 == 200:
            c = contacts(v.visible_text(p3))
            contact_link = next((urllib.parse.urljoin(home, h) for h in re.findall(r"""href=["']([^"'#]+)["']""", p3)
                                 if re.search(r"lien-he|contact", h, re.I)), "")
            if contact_link:
                s4, p4 = fetch(contact_link)
                if s4 == 200:
                    c4 = contacts(v.visible_text(p4))
                    c = {k: sorted(set(c[k]) | set(c4[k])) for k in c}
            row["A2"] = c
    return row


REGISTRIES = ["https://masothue.com/Search/?q={q}&type=auto", "https://thongtindoanhnghiep.co/tim-kiem?kwd={q}", "https://hsctvn.com/search?key={q}"]


def registry(name: str) -> dict:
    row = {"query": name}
    url = next((r.format(q=urllib.parse.quote(name)) for r in REGISTRIES if urllib.parse.urlparse(r).netloc not in stopped), "")
    if not url:
        return {**row, "stop": "all registries blocked"}
    row["registry"] = urllib.parse.urlparse(url).netloc
    s, page = fetch(url)
    row["status"] = s
    if s != 200 or v.blocked(s, page):
        row["stop"] = v.blocked(s, page) or str(s)
        return row
    text = v.visible_text(page)
    m = re.search(r'(?is)<h1[^>]*>(.*?)</h1>', page)
    row["title"] = re.sub(r"<[^>]+>|\s+", " ", m.group(1)).strip()[:120] if m else ""
    first = re.search(r"""href=["']((?:https?://[^"']+)?/\d{10}(?:-\d{3})?-[^"']+|[^"']*/[^"']*-\d{10}(?:-\d{3})?[^"']*)["']""", page)
    if first and "Mã số thuế" not in text[:3000]:
        s2, p2 = fetch(urllib.parse.urljoin(url, first.group(1)))
        row["detail_status"] = s2
        if s2 == 200:
            page, text = p2, v.visible_text(p2)
            m = re.search(r'(?is)<h1[^>]*>(.*?)</h1>', page)
            row["title"] = re.sub(r"<[^>]+>|\s+", " ", m.group(1)).strip()[:120] if m else ""
    addr = re.search(r"Địa chỉ\s*(?:Thuế)?\s*[:：]?\s*(.{10,160}?)(?:Người đại diện|Điện thoại|Ngày hoạt động|Quản lý bởi)", text)
    row["address"] = addr.group(1).strip() if addr else ""
    row["name_match"] = bool(row.get("title")) and ascii_key(name) in ascii_key(row["title"])
    row.update(contacts(text[:6000]))
    return row


def main(raw: str) -> int:
    toks = [t for t in re.split(r"\s+", raw.strip()) if t]
    urls = [t for t in toks if t.startswith("http")][:20]
    names = [t[2:].replace("+", " ") for t in toks if t.startswith("q=")][:12]
    v._count, v.MAX_REQUESTS = 0, 120
    out = {"alt": {"jobs": [], "registry": []}}
    for u in urls:
        try:
            r = job(u)
        except Exception as exc:  # noqa: BLE001
            r = {"url": u, "error": f"{type(exc).__name__}"}
        out["alt"]["jobs"].append(r)
        print("   ·", {k: r.get(k) for k in ("host", "job_status", "stop", "company", "profile", "A1", "A2_site_host", "A2")})
    for n in names:
        try:
            r = registry(n)
        except Exception as exc:  # noqa: BLE001
            r = {"query": n, "error": f"{type(exc).__name__}"}
        out["alt"]["registry"].append(r)
        print("   · 공개 기업 정보", {k: r.get(k) for k in ("query", "status", "stop", "title", "name_match", "address", "phones")})
    print(f"== 요청 {v._count}건, 차단으로 멈춘 곳 {sorted(stopped)}")
    path = os.environ.get("PAYLOAD_OUT", "")
    if path:
        json.dump(out, open(path, "w", encoding="utf-8"), ensure_ascii=False)
    return 0
