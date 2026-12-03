"""이미 본 공고 상태 파일(VPS ~/jobi-crawler-state, 한 줄 = 'YYYY-MM-DD\t열쇠') — 수집원 공통.
vieclam24h 정기 수집(crawl_topcv, #1325)에서 쓰던 함수를 그대로 옮겨 새 수집원(sites_extract)도 같은 형식·기간으로 쓴다."""
from __future__ import annotations

import os
from datetime import date

SEEN_DAYS = 14  # 이미 본 공고를 다시 수집하지 않는 기간 — 지나면 다시 상세 수집(마감·내용 갱신 반영)


def load_seen_hrefs(path: str, today: date | None = None) -> set[str]:
    """상태 파일(한 줄 = 'YYYY-MM-DD\t주소')에서 최근 SEEN_DAYS일 안에 본 주소만."""
    today = today or date.today()
    out: set[str] = set()
    try:
        for line in open(path, encoding="utf-8"):
            d, _, href = line.rstrip("\n").partition("\t")
            try:
                if href and (today - date.fromisoformat(d)).days <= SEEN_DAYS:
                    out.add(href)
            except ValueError:
                continue
    except FileNotFoundError:
        pass
    return out


def remember_seen_hrefs(path: str, hrefs: list[str], today: date | None = None) -> None:
    """이번에 상세 수집할 주소를 오늘 날짜로 덧붙이고, 기간 지난 줄은 정리한다."""
    today = today or date.today()
    keep = load_seen_hrefs(path, today)
    try:
        old = [l for l in open(path, encoding="utf-8") if l.rstrip("\n").partition("\t")[2] in keep]
    except FileNotFoundError:
        old = []
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.writelines(old)
        f.writelines(f"{today.isoformat()}\t{h}\n" for h in hrefs if h)
