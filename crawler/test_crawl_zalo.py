"""가짜 그룹 화면에서 실제 브라우저 판독 → 기존 접수 요청까지. 외부 요청 없음."""
import argparse
import json
import shutil
import sys
from crawl_zalo import invite_url, jobs, read_group, sync_playwright, intake_send


def sample_requests():
    url = "https://zalo.me/g/example"
    assert invite_url(url) == url
    for invalid in ["https://zalo.me.example/g/test", url + "?next=other", url + "/../other"]:
        try:
            invite_url(invalid)
            raise AssertionError("invalid invite")
        except argparse.ArgumentTypeError:
            pass
    messages = "".join(f"""<div class="chat-item" data-message-id="{i}">
      <time datetime="2026-12-17"></time>
      <div class="quote"><div class="text-message">IN QUOTE</div></div>
      <div class="text-message">Tuyển công nhân lắp ráp tại nhà máy ABC, Bắc Ninh, lương 10 triệu. Ca {i}</div>
      <div class="image-message"><img src="https://photo.zadn.vn/{i}.jpg"></div>
    </div>""" for i in range(20))
    html = f"""<div id="header-title">Test</div><div id="messageView">{messages}
      <div class="chat-item" id="other"><div class="text-message">Xin chào</div></div>
      <div class="chat-item" id="short"><div class="text-message">Tuyển công nhân…</div></div>
      </div>"""
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page()
        page.route("**/*", lambda route: route.fulfill(content_type="text/html; charset=utf-8", body=html)
                   if route.request.resource_type == "document" else route.abort())
        page.goto("https://chat.zalo.me/")
        try:
            read_group(page, "Other")
            raise AssertionError("wrong group")
        except ValueError:
            pass
        rows = read_group(page, "Test")
        page.set_content(f'<main id="chatViewContainer"><div-b18 class="header-title">'
                         f'⚡Test&nbsp;Group</div-b18><div id="messageView">{messages}</div></main>')
        assert len(read_group(page, "⚡Test Group")) == 20
        try:
            read_group(page, "⚡Test Group 2")
            raise AssertionError("similar group")
        except ValueError as exc:
            assert str(exc) == "group_or_layout_mismatch"
        browser.close()
    batch = list(jobs(rows + [rows[0]], "Test"))
    assert len(batch) == len({j["source_id"] for j in batch}) == 20
    assert len(list(jobs(rows + [dict(rows[0], id="extra")], "Test"))) == 20
    assert not list(jobs([dict(rows[0], id="")], "Test"))
    sent = []
    for job in batch:
        assert job["source"] == "zalo" and not job.get("source_url")
        assert job["description"].startswith("[source:zalo] ") and not job["company"]
        assert "IN QUOTE" not in job["source_text"] and job["source_posted_on"] == "2026-12-17"
        assert len(job["images"]) == 1
        intake_send.ask(job, dry_run=True, post=lambda body: sent.append(body))
    assert all(b["dry_run"] and b["job"]["_company_from_text"] for b in sent)
    return sent


def test_group():
    assert len(sample_requests()) == 20


if __name__ == "__main__":
    bodies = sample_requests()
    print(f"Zalo fixture: {len(bodies)} dry-run requests")
    if "--json" in sys.argv:
        print(json.dumps(bodies))
