"""Private in-memory draft monitor. Never writes jobs or calls production."""
import argparse
from collections import Counter
from datetime import datetime, timezone
from html import escape
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
from pathlib import Path
from threading import Thread, Event

import topcv as t
from job_criteria import today_vn


def single_reader(url, factory=t.public_reader):
    """Only accept the public numeric detail route. Drop tracking parameters."""
    parsed = t.parse.urlsplit(url)
    if (parsed.scheme != "https" or parsed.netloc != "www.topcv.vn"
            or not t.DETAIL.fullmatch(parsed.path)):
        raise t.Stop("invalid_topcv_url")
    read = factory()
    return lambda target: f'<a href="{parsed.path}"></a>' if target == t.LIST else read(target)


def snapshots(folder):
    """Trusted, permitted exports named after the numeric TopCV posting ID."""
    files = {p.stem: p for p in folder.glob("*.html")
             if p.stem.isascii() and p.stem.isdigit() and not p.is_symlink()}
    links = ''.join(f'<a href="/viec-lam/import/{code}.html"></a>' for code in files)

    def read(url):
        if url == t.LIST:
            return links
        path = files[t.DETAIL.fullmatch(t.parse.urlsplit(url).path)[1]]
        with path.open("rb") as stream:
            raw = stream.read(t.MAX_BYTES + 1)
        if len(raw) > t.MAX_BYTES:
            raise t.Stop("oversized_input")
        return raw.decode("utf8", "replace")
    return read


class Monitor:
    def __init__(self, mode):
        self.mode = mode
        self.rows = {}
        self.last = {}
        self.round = 0
        self.report = b""

    def scan(self, read, limit=5, today=None):
        self.round += 1
        changes = Counter()
        today = today or today_vn()
        for row in self.rows.values():
            if t.deadline_passed(row["deadline"], today):
                row["status"] = "expired"

        def observe(rec):
            code = rec["source_id"]
            route, _ = t.mp.route_job(rec)
            status = "draft" if route == t.mp.ROUTE_INGEST else "review"
            if t.deadline_passed(rec["application_deadline"], today):
                status = "expired"
            row = dict(title=rec["title"], company=rec["company"], address=rec["address"],
                       salary=rec["salary_text"], body=rec["body"], deadline=rec["application_deadline"],
                       status=status, employment=rec["employment_type"])
            old = self.rows.get(code)
            changes["new" if old is None else "unchanged" if old == row else "updated"] += 1
            self.rows[code] = row

        def fetch(url):
            raw = read(url)
            if url != t.LIST:
                code = t.DETAIL.fullmatch(t.parse.urlsplit(url).path)[1]
                self.last[code] = self.round
            return raw

        # Revisit old listings, including those whose markup previously failed.
        counts = t.collect(fetch, limit, observe=observe, priority=lambda code: self.last.get(code, 0))
        if counts["invalid"] == counts["opened"]:
            raise t.Stop("no_structured_jobs")
        return dict(counts, **changes)

    def tick(self, factory, limit):
        try:
            stats = self.scan(factory(), limit)
        except t.Stop as exc:
            stats = {"stop": str(exc)}
        except (OSError, ValueError, TypeError, KeyError, AttributeError, RecursionError):
            stats = {"stop": "input_error"}
        self.report = render(self.mode, stats, self.rows)
        print(json.dumps(dict(at=datetime.now(timezone.utc).isoformat(), **stats, published=0)), flush=True)
        return "stop" not in stats


def render(mode, stats, rows):
    labels = {"draft": "Có liên hệ · 연락처 있음", "review": "Thiếu liên hệ · 연락처 누락", "expired": "Đã hết hạn · 마감"}
    counts = Counter(row["status"] for row in rows.values())
    cards = ''.join(f'<section>{label}<b>{counts[k]}</b></section>' for k, label in labels.items())
    items = []
    for code, row in rows.items():
        title, company, address, salary, deadline, body, employment = (
            escape(str(row[k] or "—")) for k in ("title", "company", "address", "salary", "deadline", "body", "employment"))
        items.append(f"""<details><summary><small>{labels[row['status']]}</small>#{escape(code)} · {title}
        <p>{company} · {address}</p></summary><strong>{salary} · {employment}</strong>
        <p>Hạn nộp / 마감일 {deadline}</p><pre>{body}</pre></details>""")
    banner = {"demo": "DỮ LIỆU MẪU · 모의 데이터", "files": "HTML · 파일", "public": "TopCV · 웹"}[mode]
    return f"""<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
    <meta http-equiv="refresh" content="60"><title>Việc Gần Bạn · TopCV</title>
    <style>body{{background:#f3f6f6;color:#143448;font:16px/1.6 system-ui;margin:5vh auto;padding:0 4%;max-width:940px}}
    header,small{{color:#006c61;font-weight:700}}article{{display:flex;gap:12px;flex-wrap:wrap;margin:24px 0}}
    section,details{{background:white;padding:20px;border-radius:12px;border:1px solid #dbe6e8}}
    section{{flex:1;min-width:150px}}b{{display:block;font-size:32px}}summary{{cursor:pointer;font-weight:600}}
    p{{font-weight:400;margin:.5em 0}}small{{float:right}}details{{margin-bottom:10px}}pre{{white-space:pre-wrap;font:inherit}}
    body{{overflow-wrap:anywhere}}</style><header>VIỆC GẦN BẠN / TOPCV · {banner}</header>
    <h1>Bản nháp tuyển dụng · 채용공고 초안</h1>Chưa đăng · 미게시 · {datetime.now(timezone.utc):%Y-%m-%d %H:%M UTC}
    <article>{cards}</article><p>Lượt gần nhất / 최근 실행 · {escape(str(stats))}</p>
    {''.join(items)}</html>""".encode()


def run(monitor, factory, limit, seconds, wait):
    while monitor.tick(factory, limit):
        if not seconds or wait(seconds):
            return True
    return False  # stop on blocks, source failures or changed markup


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sources = parser.add_mutually_exclusive_group()
    sources.add_argument("--folder", type=Path)
    sources.add_argument("--authorized-public", action="store_true")
    parser.add_argument("--url", help="Monitor one public job with --authorized-public")
    parser.add_argument("--minutes", type=int, default=60)
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    if args.url and not args.authorized_public:
        parser.error("--url requires --authorized-public")
    if args.minutes < 15:
        parser.error("minimum interval 15 minutes")
    if args.authorized_public and t.seen_state.CAP_ENABLED:
        parser.error("use the shared daily quota runner")
    mode = "files" if args.folder else "public" if args.authorized_public else "demo"
    factory = {"files": lambda: snapshots(args.folder), "public": t.public_reader,
               "demo": lambda: t.demo().__getitem__}[mode]
    if args.url:
        factory = lambda: single_reader(args.url)
    monitor = Monitor(mode)

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path != "/" or self.headers.get("Host") not in (f"localhost:{args.port}", f"127.0.0.1:{args.port}"):
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
            self.end_headers()
            self.wfile.write(monitor.report or b"Loading...")
        def log_message(self, *args):
            pass

    with HTTPServer(("127.0.0.1", args.port), Handler) as server:
        Thread(target=run, args=(monitor, factory, 5, args.minutes * 60, Event().wait), daemon=True).start()
        server.serve_forever()


if __name__ == "__main__":
    main()
