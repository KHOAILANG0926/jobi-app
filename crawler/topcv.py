"""TopCV pilot. Offline by default. No publishing or database credentials."""
import argparse
from collections import Counter
import json
import os
import re
import time
from urllib import error, parse, request, robotparser

import intake_send
import marketplace_parse as mp
import payload_save
import seen_state
import sites_extract as sites
import vieclamnhamay_probe as web
from job_criteria import deadline_passed

BASE = "https://www.topcv.vn"
LIST = BASE + "/tim-viec-lam-moi-nhat"
DETAIL = re.compile(r"/viec-lam/[\w-]+/([0-9]+)\.html")
AGENT = "ViecGanBanBot"
MAX_BYTES = 4_000_000


class Stop(Exception):
    """Safe reason for logs. Never include raw pages, headers or personal data."""


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def download(url):
    req = request.Request(url, headers={"User-Agent": AGENT + "/1.0 (+https://viecganban.vn)"})
    try:
        with request.build_opener(NoRedirect).open(req, timeout=20) as res:
            raw = res.read(MAX_BYTES + 1)
            if res.status != 200 or len(raw) > MAX_BYTES:
                raise Stop("unexpected_response")
            return raw.decode("utf-8", "replace")
    except error.HTTPError as exc:
        raise Stop(f"http_{exc.code}") from None
    except (OSError, error.URLError):
        raise Stop("network_error") from None


def public_reader():
    rules = robotparser.RobotFileParser()
    raw = download(BASE + "/robots.txt")
    if web.blocked(200, raw) or not re.search(r"(?im)^\s*user-agent\s*:", raw):
        raise Stop("robots_unavailable")
    rules.parse(raw.splitlines())
    delay = max(4, rules.crawl_delay(AGENT) or 0)
    rate = rules.request_rate(AGENT)
    if rate and rate.requests:
        delay = max(delay, rate.seconds / rate.requests)

    def read(url):
        if not rules.can_fetch(AGENT, url):
            raise Stop("robots_denied")
        time.sleep(delay)
        return download(url)
    return read


def discover(page):
    # Collapse tracking parameters and renamed slugs before opening any detail.
    jobs = {}
    for href in web.links(page, BASE):
        url = parse.urlsplit(href)
        match = DETAIL.fullmatch(url.path)
        if match and url.scheme == "https" and url.netloc in ("www.topcv.vn", "topcv.vn"):
            jobs.setdefault(match[1], BASE + url.path)
    return jobs


def extract(code, url, page):
    posting = sites.job_posting(page)
    # Only use employer-provided structured text, never menu/footer support numbers.
    if not all(isinstance(posting.get(k), str) and posting[k].strip() for k in ("title", "description")):
        return None
    if not mp.strip_html(posting["description"]):
        return None
    data = json.dumps(posting, ensure_ascii=False).replace("<", r"\u003c")
    rec = sites.html_record(11, "TopCV", url, f'<script type="application/ld+json">{data}</script>')
    rec.update(source="topcv", source_id=code)
    return rec


def prepare(rec):
    job = mp.to_ingest_job(rec)
    if rec["address"]:
        job["work_locations"] = [{"raw_address": a} for a in rec["address"].split(" | ")]
    ready = payload_save.prepare(job)
    if job.get("_company_from_text"):
        ready["_company_from_text"] = True
    return ready


def preview(job):
    status, result = intake_send.ask(job, dry_run=True)
    if status != 200:
        raise Stop(f"intake_{status}")
    if not isinstance(result, dict) or result.get("status") != "dry_run" or not re.fullmatch(
            r"[a-z_]{1,32}", str(result.get("kind", ""))):
        raise Stop("invalid_intake_reply")
    return result["kind"]


def collect(read, limit, check=None, state=None, *, observe=None, priority=None):
    def page(url):
        raw = read(url)
        if web.blocked(200, raw):
            raise Stop("blocked")
        return raw

    jobs = discover(page(LIST))
    if not jobs:
        raise Stop("no_detail_links")
    counts = Counter(unique=len(jobs), opened=0, expired=0, review=0, eligible=0, invalid=0)
    seen = seen_state.load_seen_hrefs(state) if state else set()
    order = sorted(jobs, key=priority) if priority else jobs
    for code in order:
        url = jobs[code]
        key = ("topcv:check:" if check else "topcv:scan:") + code
        if key in seen:
            counts["seen"] += 1
            continue
        if counts["opened"] >= limit:
            break
        detail = page(url)
        counts["opened"] += 1
        rec = extract(code, url, detail)
        if not rec:
            counts["invalid"] += 1
            continue
        if observe:
            observe(rec)
        if deadline_passed(rec["application_deadline"]):
            counts["expired"] += 1
        else:
            job = prepare(rec)
            route, _ = mp.route_job(rec)
            counts["eligible" if route == mp.ROUTE_INGEST else "review"] += 1
            if check:
                counts["intake_" + check(job)] += 1
        if state:
            seen_state.remember_seen_hrefs(state, [key])
    return counts


def demo():
    """Synthetic JobPosting records, never sent to intake."""
    pages = {LIST: ""}
    for i in range(1, 5):
        path = f"/viec-lam/mau/{i}.html"
        pages[LIST] += f'<a href="{path}">Mẫu</a><a href="{path}?utm_source=test">Mẫu</a>'
        job = {"@type": "JobPosting", "title": "Nhân viên kho",
               "hiringOrganization": {"name": "Công ty minh họa"},
               "jobLocation": {"address": {"streetAddress": "KCN Quế Võ", "addressRegion": "Bắc Ninh"}},
               "description": "Kiểm hàng." + (" Liên hệ kho@example.org" if i == 1 else ""),
               "validThrough": "2020-01-01" if i == 3 else "2099-12-31"}
        pages[BASE + path] = f'<script type="application/ld+json">{json.dumps(job)}</script>' if i != 4 else "<html></html>"
    return pages


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--authorized-public", action="store_true", help="Only for permitted collection")
    parser.add_argument("--check-intake", action="store_true", help="Optional authenticated dry run, may incur AI costs")
    parser.add_argument("--limit", type=int, choices=range(1, sites.TOTAL_DETAILS + 1), default=5)
    args = parser.parse_args()
    if args.check_intake and not (args.authorized_public and os.getenv("INTAKE_RECEIVE_KEY") and os.getenv("INTAKE_URL")):
        parser.error("Requires --authorized-public, INTAKE_URL and INTAKE_RECEIVE_KEY")
    try:
        if args.authorized_public:
            state = os.path.expanduser(os.environ.get("CRAWL_SEEN_FILE", ""))
            if seen_state.CAP_ENABLED and not state:
                raise Stop("missing_seen_file")
            limit = min(args.limit, seen_state.daily_allowance("sites", sites.SITES_SHARE))
            if limit == 0:
                raise Stop("daily_limit")
            counts = collect(public_reader(), limit, preview if args.check_intake else None, state)
        else:
            counts = collect(demo().__getitem__, args.limit)
    except Stop as exc:
        print(json.dumps({"stop": str(exc)}))
        return 1
    print(json.dumps({"mode": "public" if args.authorized_public else "demo", **counts, "published": 0}))
    return int(counts["opened"] > 0 and counts["invalid"] == counts["opened"])


if __name__ == "__main__":
    raise SystemExit(main())
