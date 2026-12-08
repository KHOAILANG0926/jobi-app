"""
Muaban 채용 전용 사이트(congty.muaban.net 후보) 읽기 시험 — 로그인하지 않음, 저장 없음(Lee 2026-12-08 "무어반은 채용페이지는 따로 뺐잖아").

확인할 것: 이 사이트가 채용 공고 사이트인가 / 목록·상세가 로그인 없이 읽히는가 / 전화번호가 보이는가 / 로그인 화면은 어디인가.
요청은 몇 번만, 사이 2~4초. 차단 문구가 보이면 멈춘다(우회 금지). 번호는 끝 3자리만.
"""

import re
import sys

import muaban_probe as mp

BASE = "https://congty.muaban.net"
LINK = re.compile(r'href="(/[^"#?]{3,120})"', re.I)


def title(html: str) -> str:
    m = re.search(r"<title>(.*?)</title>", html, re.S)
    return re.sub(r"\s+", " ", m.group(1)).strip()[:120] if m else ""


def main() -> int:
    print("== 1) 첫 화면", BASE)
    st, html = mp.get(BASE + "/")
    print("  상태", st, "크기", len(html), "| 제목", title(html))
    if st == 0:
        print("  연결 오류:", html[:200])
    if mp.is_blocked(st, html):
        print("::error::차단 — 중단(우회하지 않음)", st, mp.block_phrase(st, html))
        return 2
    nd = mp.next_data(html)
    print("  __NEXT_DATA__", "있음" if nd else "없음")
    links = []
    for u in LINK.findall(html):
        if u not in links and not re.search(r"\.(js|css|png|jpg|svg|ico|webp)$", u):
            links.append(u)
    print("  링크 예:", links[:25])
    print("  낱말:", {w: html.lower().count(w) for w in ("tuyển dụng", "việc làm", "đăng nhập", "nhà tuyển dụng", "ứng viên", "doanh nghiệp") if w in html.lower()})
    ads: list = []
    if nd:
        mp.find_ads(nd, ads)
    print("  공고 객체", len(ads), "건 |", [str(a.get("id")) + ":" + str(a.get("title") or a.get("subject"))[:40] for a in ads[:5]])
    tels = sorted(set(re.findall(r'href="tel:([^"]+)"', html)))
    print("  tel: 링크", len(tels), "개 | 본문 속 번호", [mp.mask(x) for x in re.findall(r"0\d{9,10}", html)[:3]])
    jobs = [u for u in links if re.search(r"viec-lam|tuyen|job|cong-viec|-id\d+", u, re.I)][:2]
    for u in jobs:
        mp.pause()
        print("== 2) 후보 화면", BASE + u)
        st2, h2 = mp.get(BASE + u)
        print("  상태", st2, "크기", len(h2), "| 제목", title(h2))
        if mp.is_blocked(st2, h2):
            print("::error::차단 — 중단(우회하지 않음)", st2)
            return 2
        s = mp.summarize_detail(h2, mp.url_ad_id(BASE + u))
        print("  공고 객체", "찾음" if s["matched"] else "못 찾음", "| 제목", s["title"], "| 회사", s["company"] or "없음", "| 주소", s["address"] or "없음")
        print("  phone", s["phone"], "| 본문 속 번호", s["body_phone"], "| tel 링크", s["page_tel_links"])
    print("== 결과: 읽기 끝")
    return 0


if __name__ == "__main__":
    sys.exit(main())
