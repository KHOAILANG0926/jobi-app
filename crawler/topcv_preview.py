"""Isolated test UI. Only TopCV reads and volatile draft operations."""
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from topcv_worker import Monitor, single_reader, t

monitor = Monitor("public")
lock = threading.Lock()
last = 0


class Handler(BaseHTTPRequestHandler):
    def reply(self, data, code=200, html=False):
        body = data if html else json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", ("text/html" if html else "application/json") + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Robots-Tag", "noindex, nofollow")
        self.send_header("Content-Security-Policy", "default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?")[0] in ("/", "/test", "/test/"):
            return self.reply(Path(__file__).with_name("topcv_preview.html").read_bytes(), html=True)
        if self.path == "/test/drafts":
            return self.reply(monitor.rows.copy())
        self.reply({}, 404)

    def do_POST(self):
        global last
        if self.path != "/test/read" or self.headers.get("X-Preview") != "1":
            return self.reply({}, 403)
        if not lock.acquire(False):
            return self.reply({"error": "busy"}, 409)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 4096:
                return self.reply({"error": "size"}, 400)
            url = json.loads(self.rfile.read(size))["url"].strip()
            if time.monotonic() - last < 4:
                return self.reply({"error": "busy"}, 429)
            last = time.monotonic()
            before = monitor.rows.copy()
            read = single_reader(url) if url else t.public_reader()
            stats = monitor.scan(read, 1)
            key = t.DETAIL.fullmatch(t.parse.urlsplit(url).path)[1] if url else max(monitor.last, key=monitor.last.get)
            if len(monitor.rows) > 100:
                oldest = next(iter(monitor.rows))
                monitor.rows.pop(oldest)
            self.reply(dict(rows=monitor.rows, key=key, stats=stats, duplicate=key in before))
        except t.Stop as exc:
            self.reply({"error": str(exc)}, 422)
        except (ValueError, TypeError, AttributeError, KeyError, OSError, RecursionError):
            self.reply({"error": "input_error"}, 400)
        finally:
            lock.release()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 3000), Handler).serve_forever()
