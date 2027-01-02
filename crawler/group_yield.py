"""그룹별 누적 수율(대표 2026-12-28 "수율 낮은 곳을 또 크롤링하지 않도록 데이터로 쌓아야 한다", #1925).

수집 상태 파일(facebook_seen.json)의 그룹 줄에 회차마다 결과 한 줄(runs)을 더하고, 그 누적으로 정기 수집에서 뺄 그룹·드물게 읽을 그룹을 정한다.
건수만 담는다(글·업체 이름·연락처 없음). 공개 건수는 수집 때 바로 공개된 것만 센다 — 나중에 사람이 푼 공고는 들어가지 않는다."""
from __future__ import annotations

import os
import re
from collections import Counter
from datetime import datetime, timedelta

KEEP_RUNS = 200
HOME = "Bắc Ninh"
HIRING = {"accepted", "review", "money", "policy_excluded", "too_old"}  # 광고·구직 글이 아닌 것으로 읽은 글(too_old는 그 판정 뒤에 정해진다)
REASONS = {"no_location_text": "근무지 없음", "park_unnamed": "근무지 없음", "not_found": "지도 실패", "location_ambiguous": "지도 실패",
           "no_company_text": "회사 이름 없음", "no_company": "회사 이름 없음"}
# 우리 쪽이 지금 확인하지 못한 것만. 근무지가 안 적힘·지도에 없음·채용 글 아님은 그 그룹 글의 성적이라 여기 넣지 않는다
TECHNICAL = re.compile(r"unavailable|quota|timeout|(?:login|map|ai|geocod(?:e|ing)|parser)_failed|provider_failed|poster_read_failed|lookup_failed|store_failed|\berror\b|_error\b")


def result_kind(row: dict) -> str:
    """받는 곳 결과 한 줄(intake_send.job_results)이 어느 칸인가."""
    reason = row.get("reason") or ""
    if row["stage"] == "undelivered" or TECHNICAL.search(" ".join(str(row.get(k, "")) for k in ("reason", "blocking", "status"))):
        return "기술 오류"
    if reason in REASONS:
        return REASONS[reason]
    if row["stage"] == "existing" or row.get("duplicate") in ("suspect", "duplicate"):
        return "중복"
    return "공개" if row["stage"] == "published" else "그 밖"


def run_line(stats: dict, now: datetime | None = None) -> dict:
    """이번 회차 한 줄. 다음에 다시 읽을 글(잘림·시각 모름·오류)은 두 번 세지 않게 넣지 않는다."""
    n = Counter(stats.get("results") or {})
    for d in stats.get("decisions") or []:
        kind = d["decision"]
        if kind in ("parser_error", "login_error", "ai_error", "map_error"):
            n["기술 오류"] += 1
        elif kind == "not_job":
            n["글자 없음" if any("본문 없음" in r for r in d.get("reasons") or []) else "판매·광고·잡담"] += 1
        elif kind == "self_promo":
            n["구직"] += 1
        elif kind in HIRING:
            n["구인"] += 1
    return {"at": (now or datetime.now()).isoformat(timespec="seconds"), "ok": stats.get("state") == "ok", "심사": stats.get("sent", 0), **n}


def totals(runs: list[dict]) -> Counter:
    n = Counter()
    for r in runs:
        n.update({k: v for k, v in r.items() if k not in ("at", "ok")})
        n["회차"] += r["ok"]
    n["글자 있는 글"] = n["구인"] + n["판매·광고·잡담"] + n["구직"]
    n["읽은 글"] = n["글자 있는 글"] + n["글자 없음"]
    return n


def assessment(entry: dict) -> list[dict]:
    """평가에 쓰는 회차: 안 열렸거나 기술 오류가 발생한 회차는 뺀다(원시 통계에는 남음). 30일 뒤 첫 재시험은 새 평가 기간이다."""
    clean = []
    for r in entry.get("runs", []):
        if not r["ok"] or r.get("기술 오류", 0):
            continue
        if clean and datetime.fromisoformat(r["at"]) - datetime.fromisoformat(clean[-1]["at"]) >= timedelta(days=30):
            clean.clear()
        clean.append(r)
    return clean


def status(entry: dict, now: datetime | None = None) -> str:
    runs = assessment(entry)
    n = totals(runs)
    if n["회차"] >= 3 and n["읽은 글"] >= 100:
        if not n["공개"]:
            until = datetime.fromisoformat(runs[-1]["at"]) + timedelta(days=30)
            return "재평가" if (now or datetime.now()) >= until else "30일 일시 중지"
        if n["공개"] < 0.02 * n["읽은 글"]:
            return "주 1회"
    if n["회차"] >= 2 and n["글자 있는 글"] >= 60 and n["구인"] < 0.3 * n["글자 있는 글"]:
        return "저효율 후보(관찰)"
    return ""


def eligible(daily: list[dict], state: dict, now: datetime | None = None) -> list[dict]:
    """정기 수집 목록에서 지금 읽어도 되는 그룹. 일시 중지 만료 후 다시 읽는다."""
    now = now or datetime.now()

    def usable(t: dict) -> bool:
        entry = state.get(t["url"], {})
        s = status(entry, now)
        if s == "주 1회":
            return datetime.fromisoformat(entry["runs"][-1]["at"]) <= now - timedelta(days=7)
        return s != "30일 일시 중지"

    left = [t for t in daily if usable(t)]
    # 기존 박닌 최소 한 곳 규칙은 유지한다. 나머지 그룹에는 30일 중지를 적용한다.
    home = [t for t in daily if t["location"] == HOME]
    if home and not any(t["location"] == HOME for t in left):
        def rank(t: dict) -> tuple:
            n = totals(assessment(state[t["url"]]))
            return n["공개"] / max(1, n["읽은 글"]), n["구인"]
        left.append(max(home, key=rank))
    return left


COLUMNS = ("회차", "읽은 글", "구인", "판매·광고·잡담", "구직", "글자 없음", "심사", "공개", "중복", "근무지 없음", "지도 실패", "회사 이름 없음", "그 밖")


def report(state: dict, targets: list[dict]) -> str:
    """그룹별 누적표(마크다운). 기록이 있는 그룹만."""
    rows = []
    now = datetime.now()
    selected = eligible([t for t in targets if t.get("daily")], state, now)
    for t in targets:
        entry = state.get(t["url"], {})
        if not entry.get("runs"):
            continue
        n = totals(entry["runs"])
        valid = totals(assessment(entry))
        pct = lambda a, b: f"{100 * a / b:.0f}%" if b else "-"
        label = status(entry, now) or "정기"
        waiting = label == "주 1회" and datetime.fromisoformat(entry["runs"][-1]["at"]) > now - timedelta(days=7)
        if t in selected and (label == "30일 일시 중지" or waiting):
            label = "박닌 최소 1곳 유지"
        rows.append([t["location"], t["url"].rstrip("/").rsplit("/", 1)[-1], *(str(n[c]) for c in COLUMNS),
                     pct(n["구인"], n["글자 있는 글"]), pct(n["판매·광고·잡담"], n["글자 있는 글"]), str(n["회차"] - valid["회차"]), str(valid["공개"]), str(valid["읽은 글"]), pct(valid["공개"], valid["읽은 글"]), label])
    if not rows:
        return ""
    head = ["지역", "그룹", *COLUMNS, "구인 비율", "광고·잡담 비율", "평가 제외(성공 회차 중)", "평가 순증 공개", "평가 글", "순증 공개율", "자리"]
    return "\n".join(["### 그룹별 누적 수율 (신규 즉시 공개 기준, 기존·중복 및 사후 공개 제외)", "", "| " + " | ".join(head) + " |", "|" + "---|" * len(head), *("| " + " | ".join(r) + " |" for r in rows)])


def publish_report(state: dict, targets: list[dict]) -> None:
    text = report(state, targets)
    if not text:
        return
    print(text)
    path = os.getenv("GITHUB_STEP_SUMMARY")
    if path:
        try:
            with open(path, "a", encoding="utf-8") as f:
                f.write("\n" + text + "\n")
        except OSError:
            pass  # 요약을 못 써도 실행 기록에 같은 표가 남는다
