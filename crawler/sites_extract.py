"""
수집원별 실제 공고 추출 시험 — 대표 지정 20개 목록(#872 댓글 7361941744) 번호 그대로(Lee 2026-12-03 "실제 크롤링 및 공고 추출 단계로 전환").
DB 저장·공개 없음. 로그인·키·우회 없음(403·로봇 확인이면 그 곳만 멈추고 다음 곳). 한 번 실행 상세 최대 20건(하루 수집 제한 20건과 같은 선).

추출 방법(곳마다, 기존 함수 재사용):
- HTML 공고 사이트(17 CareerLink·4 Việc Làm Nhà Máy·8 Timviec365·2 Vieclam.net·6 Hoteljob·18 Ybox):
  상세 페이지의 공개 구조 자료 schema.org JobPosting(JSON-LD) → 없으면 화면 글. 요청·차단 판정·링크·사이트 대표 번호는
  vieclamnhamay_probe·sites_probe 그대로.
- 3 Muaban·1 Chợ Tốt: 기존 marketplace_parse(목록·상세 파싱·normalize_*) 그대로. 로그인 칸(phone·contact)은 읽지 않는다.
- 12 CareerViet·16 Glints(스크립트로 그리는 화면): 브라우저로 공개 화면을 그린 뒤 같은 방식. 브라우저 도구가 없으면 그 곳만 '렌더링 도구 없음'.
공통 출력 = marketplace_parse 기록 모양(source·source_id·title·company·salary_text·address·body) → to_ingest_job·route_job(등록 입구 변환·보류 판정)
그대로 + 필수 9칸 중 원문에서 못 찾은 칸. 번호는 끝 3자리만 출력.
"""
import html as htmllib
import json
import random
import re
import sys
import time
import urllib.parse

import marketplace_parse as mp
import sites_probe as sp
import source_fields as sf
import vieclamnhamay_probe as v

TOTAL_DETAILS = 20

HTML_SITES = {  # 번호: (이름, 첫 화면, 박닌·박장 목록(없으면 첫 화면에서 고름))
    17: ("CareerLink", "https://www.careerlink.vn", "https://www.careerlink.vn/tim-viec-lam-tai/bac-ninh/BN"),
    4: ("Việc Làm Nhà Máy", "https://vieclamnhamay.vn", "https://vieclamnhamay.vn/tim-viec-tai-bac-ninh-k20"),
    8: ("Timviec365", "https://timviec365.vn", ""),
    2: ("Vieclam.net", "https://vieclam.net", ""),
    6: ("Hoteljob", "https://hoteljob.vn", "https://hoteljob.vn/tim-viec-tai-bac-giang-k19"),
    18: ("Ybox", "https://ybox.vn", ""),
}
RENDER_SITES = {12: ("CareerViet", "https://careerviet.vn"), 16: ("Glints", "https://glints.com/vn")}
BUDGET = {17: 6, 4: 2, 8: 2, 2: 1, 6: 1, 18: 1, 3: 2, 1: 2, 12: 2, 16: 1}  # 합 20
DEFAULT_ORDER = (17, 4, 8, 2, 6, 18, 3, 1, 12, 16)

HOURS = re.compile(r"(?:thời gian làm việc|giờ làm việc|ca làm việc)\s*[:\-]?\s*([^\n]{3,80})", re.I)
QUANTITY = re.compile(r"(?:số lượng(?: tuyển)?|cần tuyển)\s*[:\-]?\s*(\d{1,4})", re.I)
DEADLINE = re.compile(r"(?:hạn nộp(?: hồ sơ)?|hết hạn|ngày hết hạn)\s*[:\-]?\s*([^\n]{3,40})", re.I)
CONTACT_BLOCK = re.compile(r"(?:thông tin liên hệ|tên liên hệ|liên hệ)\s*[:\-]?", re.I)


def strip_html(s: str) -> str:
    s = re.sub(r"(?i)<br\s*/?>|</p>|</li>|</div>", "\n", s or "")
    s = re.sub(r"<[^>]+>", " ", s)
    return "\n".join(" ".join(x.split()) for x in htmllib.unescape(s).split("\n") if x.strip())


def job_posting(page: str) -> dict:
    """공개 구조 자료 schema.org JobPosting(JSON-LD). 없으면 {}."""
    for raw in re.findall(r'(?is)<script[^>]+application/ld\+json[^>]*>(.*?)</script>', page):
        try:
            data = json.loads(raw.strip())
        except json.JSONDecodeError:
            continue
        stack = [data]
        while stack:
            o = stack.pop()
            if isinstance(o, list):
                stack.extend(o)
            elif isinstance(o, dict):
                t = o.get("@type")
                if t == "JobPosting" or (isinstance(t, list) and "JobPosting" in t):
                    return o
                stack.extend(x for x in o.values() if isinstance(x, (dict, list)))
    return {}


def _addr(jp: dict) -> str:
    locs = jp.get("jobLocation") or []
    locs = locs if isinstance(locs, list) else [locs]
    out = []
    for loc in locs:
        a = (loc or {}).get("address") if isinstance(loc, dict) else None
        if isinstance(a, dict):
            s = ", ".join(str(a.get(k)).strip() for k in ("streetAddress", "addressLocality", "addressRegion") if a.get(k))
        else:
            s = str(a or "").strip()
        if s and s not in out:
            out.append(s)
    return " | ".join(out)


def _salary(jp: dict) -> str:
    b = jp.get("baseSalary")
    if not isinstance(b, dict):
        return str(b or "").strip()
    val = b.get("value") if isinstance(b.get("value"), dict) else {"value": b.get("value")}
    lo, hi, one = val.get("minValue"), val.get("maxValue"), val.get("value")
    amount = f"{lo}-{hi}" if lo and hi else str(one or lo or hi or "")
    return " ".join(x for x in (amount, str(b.get("currency") or ""), str(val.get("unitText") or "")) if x and x != "None").strip()


def contact_text(text: str) -> str:
    """화면 글에서 연락 줄 묶음(‘Liên hệ’ 뒤 200자). 본문(description)에 연락처가 따로 빠진 사이트용 — 등록 입구가 본문 번호를 읽게."""
    m = CONTACT_BLOCK.search(text)
    return text[m.start():m.start() + 200] if m else ""


def html_record(num: int, name: str, url: str, page: str) -> dict:
    jp = job_posting(page)
    text = v.visible_text(page)
    org = jp.get("hiringOrganization")
    company = (org.get("name") if isinstance(org, dict) else str(org or "")) or ""
    desc = strip_html(str(jp.get("description") or "")) or text[:4000]
    body = desc + ("\n" + contact_text(text) if contact_text(text) and contact_text(text) not in desc else "")
    title = str(jp.get("title") or "") or v.contact_summary(page)["title"]
    return {
        "source": f"site{num}", "source_id": re.sub(r"\W+", "-", urllib.parse.urlparse(url).path).strip("-")[-60:], "source_url": url,
        "title": htmllib.unescape(title).strip(), "company": htmllib.unescape(str(company)).strip(),
        "salary_text": _salary(jp), "address": _addr(jp), "body": body,
        "_hours": str(jp.get("workHours") or "") or (HOURS.search(text).group(1) if HOURS.search(text) else ""),
        "_deadline": str(jp.get("validThrough") or "")[:10] or (DEADLINE.search(text).group(1) if DEADLINE.search(text) else ""),
        "_employment": str(jp.get("employmentType") or ""), "_quantity": (QUANTITY.search(text).group(1) if QUANTITY.search(text) else ""),
        "_jsonld": bool(jp), "_text": text,
    }


def market_record(rec: dict) -> dict:
    text = rec.get("body") or ""
    rec.update({"_hours": HOURS.search(text).group(1) if HOURS.search(text) else "", "_deadline": "", "_employment": "",
                "_quantity": QUANTITY.search(text).group(1) if QUANTITY.search(text) else "", "_jsonld": False, "_text": text})
    return rec


def report(num: int, rec: dict, site: set[str]) -> tuple[str, bool]:
    """한 줄 요약 + 업체 연락처 여부. 연락처 = 본문·연락 줄의 번호에서 사이트 대표 번호를 뺀 것(끝 3자리)."""
    job = mp.to_ingest_job({k: val for k, val in rec.items() if not k.startswith("_")})
    route, why = mp.route_job(rec)
    phones = sorted({v.tail3(p) for p in v.PHONE.findall(rec.get("body") or "")} - site)
    employment = job.get("employment_type") or rec["_employment"]
    missing = [label for label, val in (("급여", rec.get("salary_text")), ("근무시간", rec["_hours"]), ("고용형태", employment),
                                        ("모집마감", rec["_deadline"]), ("모집인원", rec["_quantity"]), ("주소", rec.get("address")),
                                        ("업무내용", len(rec.get("body") or "") > 80), ("연락처", phones)) if not val]
    line = (f"   · [{num}] {rec['title'][:60]} | 회사 {rec.get('company')[:40] or '없음'} | 연락처 {phones or '없음'}"
            f"{' (' + job['contact_name'][:20] + ')' if job.get('contact_name') else ''} | 주소 {(rec.get('address') or '없음')[:60]}"
            f" | 급여 {(rec.get('salary_text') or '없음')[:30]} | 시간 {rec['_hours'][:30] or '없음'} | 형태 {employment or '없음'}"
            f" | 마감 {rec['_deadline'][:20] or '없음'} | 인원 {rec['_quantity'] or '없음'} | 구조자료 {'JSON-LD' if rec['_jsonld'] else '화면 글'}"
            f" | 입구 판정 {route}{'(' + why + ')' if why else ''} | 원문에서 못 찾은 칸 {missing or '없음'}")
    return line, bool(phones)


def run_html(num: int, budget: int) -> list[tuple[str, bool]]:
    name, base, lst = HTML_SITES[num]
    v._count, v.MAX_REQUESTS = 0, budget + 2
    s, home = v.get(base + "/")
    if v.blocked(s, home) or s != 200:
        raise RuntimeError(f"첫 화면 접근 제한·실패({v.blocked(s, home) or s})")
    site = v.site_numbers(home)
    urls = v.links(home, base)
    if lst:
        time.sleep(random.uniform(2, 4))
        s2, pg = v.get(lst)
        if v.blocked(s2, pg):
            raise RuntimeError(f"목록 접근 제한({s2})")
        urls = v.links(pg, base) + [u for u in urls if u not in v.links(pg, base)]
    det = sp.detail_links(urls)
    if num == 18:
        det = [u for u in det if "/tuyen-dung/" in u]
    out = []
    for u in det:
        if len(out) >= budget or v._count >= v.MAX_REQUESTS:
            break
        time.sleep(random.uniform(2, 4))
        s3, pg = v.get(u)
        if v.blocked(s3, pg):
            out.append((f"   · [{num}] 상세 접근 제한({s3}) — 멈춤", False))
            break
        if s3 == 200:
            out.append(report(num, html_record(num, name, u, pg), site))
    return out


def run_muaban(budget: int) -> list[tuple[str, bool]]:
    import muaban_probe as mb
    s, page = mb.get(mb.LIST_URL)
    if mb.is_blocked(s, page):
        raise RuntimeError(f"목록 차단({s})")
    out = []
    for url in mb.detail_links(page)[:budget]:
        time.sleep(random.uniform(2, 4))
        s2, pg = mb.get(url)
        if mb.is_blocked(s2, pg):
            out.append(("   · [3] 상세 차단 — 멈춤", False))
            break
        ad = mp.parse_muaban_detail(pg, mb.url_ad_id(url))
        if ad:
            out.append(report(3, market_record(mp.normalize_muaban(ad)), set()))
    return out


def run_chotot(budget: int) -> list[tuple[str, bool]]:
    import chotot_probe as ct
    out = []
    s, body = ct.get(f"{ct.GATEWAY}?limit=30&o=0&cg=13000&q={urllib.parse.quote(ct.CONTACT_QUERIES[0])}")
    if s == 403 or ct.WARN.search(body[:3000]):
        raise RuntimeError(f"gateway 차단({s})")
    local = [a for a in mp.parse_chotot_list(body) if re.search(r"Bắc Ninh|Bắc Giang", f"{a.get('region_name', '')} {a.get('area_name', '')}")]
    for a in local[:budget]:
        time.sleep(random.uniform(2, 4))
        s2, b2 = ct.get(f"{ct.GATEWAY}/{a['list_id']}")
        ad = mp.parse_chotot_detail(b2) if s2 == 200 else None
        if ad:
            out.append(report(1, market_record(mp.normalize_chotot(ad)), set()))
    return out


def installed_chromium() -> str:
    """실행기에 이미 받아 둔 크로미움 실행 파일(정기 수집이 받아 둔 것). 없으면 ''."""
    import glob
    import os
    found = sorted(glob.glob(os.path.expanduser("~/.cache/ms-playwright/chromium*/chrome-*/chrome*")), reverse=True)
    return next((f for f in found if os.path.isfile(f) and os.access(f, os.X_OK) and os.path.basename(f) in ("chrome", "headless_shell", "chrome-headless-shell")), "")


def run_render(num: int, budget: int) -> list[tuple[str, bool]]:
    """스크립트로 그리는 공개 화면을 브라우저로 그린 뒤 같은 방식으로 읽는다(로그인·우회 없음)."""
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        raise RuntimeError("렌더링 도구 없음(이 실행 환경에 playwright 미설치) — 추출 기술 문제")
    name, base = RENDER_SITES[num]
    out = []
    with sync_playwright() as p:
        try:
            b = p.chromium.launch()
        except Exception:  # noqa: BLE001 — 이 실행 환경의 playwright 판과 받아 둔 브라우저 판이 다를 때: 이미 받아 둔 크로미움을 그대로 씀(새로 받지 않음)
            exe = installed_chromium()
            if not exe:
                raise
            b = p.chromium.launch(executable_path=exe)
        pg = b.new_page(user_agent=v.UA, locale="vi-VN")
        resp = pg.goto(base + "/", wait_until="networkidle", timeout=45000)
        home = pg.content()
        if v.blocked(resp.status if resp else 0, home) or (resp and resp.status != 200):
            b.close()
            raise RuntimeError(f"첫 화면 접근 제한·실패({resp.status if resp else '-'})")
        site = v.site_numbers(home)
        det = sp.detail_links(v.links(home, base))
        if not det:
            out.append((f"   · [{num}] 그린 화면에서도 상세 링크 0 (화면 링크 {len(v.links(home, base))}개)", False))
        for u in det[:budget]:
            time.sleep(random.uniform(2, 4))
            r = pg.goto(u, wait_until="networkidle", timeout=45000)
            html = pg.content()
            if v.blocked(r.status if r else 0, html):
                out.append((f"   · [{num}] 상세 접근 제한 — 멈춤", False))
                break
            out.append(report(num, html_record(num, name, u, html), site))
        b.close()
    return out


NAMES = {**{k: x[0] for k, x in HTML_SITES.items()}, **{k: x[0] for k, x in RENDER_SITES.items()}, 3: "Muaban", 1: "Việc Làm Tốt (Chợ Tốt)"}


def selected(raw: str) -> list[int]:
    nums = [int(x) for x in re.findall(r"\d+", raw or "")]
    return [n for n in (nums or DEFAULT_ORDER) if n in BUDGET]


def main(raw: str = "") -> int:
    left = TOTAL_DETAILS
    for num in selected(raw):
        budget = min(BUDGET[num], left)
        if budget <= 0:
            print(f"== {num}. {NAMES[num]} | 건너뜀: 이번 실행 상세 상한 {TOTAL_DETAILS}건 도달")
            continue
        try:
            if num in HTML_SITES:
                rows = run_html(num, budget)
            elif num in RENDER_SITES:
                rows = run_render(num, budget)
            else:
                rows = run_muaban(budget) if num == 3 else run_chotot(budget)
            left -= len(rows)
            print(f"== {num}. {NAMES[num]} | 추출 {len(rows)}건 | 업체 연락처 있음 {sum(1 for _, c in rows if c)}건")
            for line, _ in rows:
                print(line)
        except Exception as exc:  # noqa: BLE001 — 한 곳이 실패해도 다음 곳 계속
            print(f"== {num}. {NAMES[num]} | 멈춤: {str(exc)[:160] or type(exc).__name__}")
        time.sleep(random.uniform(2, 4))
    return 0


if __name__ == "__main__":
    sys.exit(main(" ".join(sys.argv[1:])))
