"""Offline tests. No HTTP, AI or database."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import topcv as t
import topcv_worker as w


class TopCV(unittest.TestCase):
    def setUp(self):
        self.pages = t.demo()
        self.url = t.BASE + "/viec-lam/mau/1.html"

    def test_summary(self):
        self.assertEqual(t.collect(self.pages.__getitem__, 5),
                         dict(unique=4, opened=4, eligible=1, review=1, expired=1, invalid=1))

    def test_exact_host_numeric_id_and_no_tracking(self):
        links = [self.url + "?ref=demo", self.url.replace("mau", "new"),
                 "https://evilwww.topcv.vn/viec-lam/x/2.html",
                 "https://www.topcv.vn@other.test/viec-lam/x/3.html", "/cong-ty/foo/5.html"]
        self.assertEqual(t.discover("".join(f'<a href="{u}">x</a>' for u in links)), {"1": self.url})

    def test_deadline_and_multiple_locations(self):
        posting = {"@type": "JobPosting", "title": "Kho", "description": "<p>Kiểm hàng</p>",
                   "validThrough": "31/12/2099", "jobLocation": [
                       {"address": {"streetAddress": a}} for a in ("Kho A", "Kho B")]}
        page = f'<script type="application/ld+json">{json.dumps({"@graph":[posting]})}</script>'
        job = t.prepare(t.extract("1", self.url, page + "<footer>Liên hệ: support@example.org</footer>"))
        self.assertEqual(job["application_deadline"], "2099-12-31")
        self.assertEqual(job["source"], "topcv")
        self.assertEqual(job["source_id"], "1")
        self.assertEqual(job["work_locations"], [{"raw_address": "Kho A"}, {"raw_address": "Kho B"}])
        self.assertNotIn("support@", job["source_text"])
        self.assertTrue(job["_company_from_text"])

    def test_retry_and_limit(self):
        with tempfile.TemporaryDirectory() as folder:
            state = str(Path(folder) / "seen_hrefs.tsv")
            read = self.pages.__getitem__
            with patch.object(t.intake_send, "ask", return_value=(503, {})):
                with self.assertRaisesRegex(t.Stop, "intake_503"):
                    t.collect(read, 1, t.preview, state)
            self.assertFalse(Path(state).exists())
            with patch.object(t.intake_send, "ask", return_value=(200, {"status":"dry_run", "kind":"review"})) as ask:
                counts = t.collect(read, 1, t.preview, state)
                self.assertEqual(counts["intake_review"], 1)
                self.assertEqual(ask.call_args.kwargs, {"dry_run": True})
                self.assertEqual(ask.call_args.args[0]["source_id"], "1")
            again = t.collect(read, 5, lambda job: "review", state)
            self.assertEqual((again["seen"], again["opened"]), (1, 3))
            self.assertNotIn("example.org", Path(state).read_text())

    def test_challenge(self):
        self.pages[self.url] = "Xác nhận bạn không phải robot"
        with self.assertRaisesRegex(t.Stop, "blocked"):
            t.collect(self.pages.__getitem__, 5)

    def test_robots(self):
        with patch.object(t, "download", return_value="User-agent: *\nDisallow: /viec-lam/") as fetch:
            with self.assertRaisesRegex(t.Stop, "robots_denied"):
                t.public_reader()(self.url)
            fetch.assert_called_once_with(t.BASE + "/robots.txt")

    def test_schedule_and_rotation(self):
        monitor = w.Monitor("demo")
        waits = []
        def wait(seconds):
            waits.append(seconds)
            return len(waits) == 2
        self.assertTrue(w.run(monitor, lambda: self.pages.__getitem__, 2, 3600, wait))
        self.assertEqual(waits, [3600, 3600])
        self.assertEqual(set(monitor.rows), {"1", "2", "3"})
        self.assertEqual(monitor.rows["2"]["status"], "review")
        self.assertEqual(monitor.rows["3"]["status"], "expired")
        self.assertEqual(monitor.scan(self.pages.__getitem__)["unchanged"], 3)

    def test_revision_and_expiry(self):
        monitor = w.Monitor("demo")
        monitor.scan(self.pages.__getitem__)
        self.pages[self.url] = self.pages[self.url].replace("2099-12-31", "2031-01-03")
        self.assertEqual(monitor.scan(self.pages.__getitem__, today="2031-01-03")["updated"], 1)
        self.assertEqual(monitor.rows["1"]["status"], "draft")
        monitor.scan(self.pages.__getitem__, today="2031-01-04")
        self.assertEqual(monitor.rows["1"]["status"], "expired")

    def test_stop_retains_previous_results(self):
        monitor = w.Monitor("demo")
        monitor.scan(self.pages.__getitem__)
        self.assertFalse(w.run(monitor, lambda: lambda url: "verify you are human", 5, 3600, self.fail))
        self.assertIn(b"blocked", monitor.report)
        self.assertEqual(len(monitor.rows), 3)

    def test_import_and_escape(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)
            (path / "19.html").write_text(self.pages[self.url].replace("Nh", "<img onerror=alert(1)>Nh"))
            monitor = w.Monitor("files")
            self.assertTrue(monitor.tick(lambda: w.snapshots(path), 5))
            self.assertIn("19", monitor.rows)
            self.assertNotIn(b"<img", monitor.report)

    def test_single_link(self):
        monitor = w.Monitor("public")
        read = w.single_reader(self.url + "?ta_source=x", lambda: self.pages.__getitem__)
        self.assertEqual(monitor.scan(read)["new"], 1)
        self.assertEqual(monitor.scan(read)["unchanged"], 1)
        with self.assertRaisesRegex(t.Stop, "invalid_topcv_url"):
            w.single_reader(self.url.replace("www.", "other."))

    def test_missing_list(self):
        with self.assertRaisesRegex(t.Stop, "no_detail_links"):
            t.collect(lambda url: "<p>empty</p>", 1)


if __name__ == "__main__":
    unittest.main()
