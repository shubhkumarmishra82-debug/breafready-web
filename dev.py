"""Runs the website on a laptop: python dev.py   then open http://127.0.0.1:3000

It follows the routes in vercel.json, so pages behave as they do online. /api goes to the backend on port 8000.
No packages are needed.
"""
import json
import mimetypes
import os
import re
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "public"
BACKEND = os.getenv("BACKEND_URL", "http://127.0.0.1:8000")
PORT = int(os.getenv("PORT", "3000"))
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("text/javascript", ".js")


class Site(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def answer(self, status, body, headers):
        self.send_response(status)
        for k, v in headers:
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def handle_any(self):
        path, extra, status = self.path.split("?")[0], {}, 200
        for route in json.loads((ROOT / "vercel.json").read_text())["routes"]:
            if route.get("handle"):
                if (PUBLIC / path.lstrip("/")).is_file():
                    break
                if path == "/":
                    path = "/index.html"
                    break
                continue
            m = re.fullmatch(route["src"], path)
            if not m:
                continue
            extra.update(route.get("headers", {}))
            if route.get("continue"):
                continue
            if route.get("transforms"):
                return self.to_backend(extra)
            path, status = re.sub(r"\$(\d)", lambda g: m.group(int(g[1])), route["dest"]), route.get("status", 200)
            break
        file = (PUBLIC / path.lstrip("/")).resolve()
        if not file.is_relative_to(PUBLIC) or not file.is_file():
            return self.answer(404, b"Not found", [("Content-Type", "text/plain")])
        self.answer(status, file.read_bytes(), [("Content-Type", mimetypes.guess_type(file.name)[0] or "text/plain"), ("Cache-Control", "no-cache")] + [(k, v) for k, v in extra.items() if k != "Cache-Control"])

    def to_backend(self, extra):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0)) or None
        headers = {k: v for k in ("Cookie", "Content-Type", "Sec-Fetch-Site") if (v := self.headers.get(k))}
        headers |= {"X-Real-IP": self.client_address[0], "X-Proxy-Key": os.getenv("PROXY_KEY", "")}
        try:
            r = urllib.request.urlopen(urllib.request.Request(BACKEND + self.path, body, headers, method=self.command), timeout=30)
        except urllib.error.HTTPError as err:
            r = err
        except OSError:
            return self.answer(502, b'{"detail": "The backend is not running. Start it on port 8000 first."}', [("Content-Type", "application/json")])
        self.answer(r.status, r.read(), [(k, v) for k, v in r.headers.items() if k.lower() in ("content-type", "set-cookie", "cache-control")] + list(extra.items()))

    do_GET = do_POST = do_PUT = do_DELETE = handle_any

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"BriefReady is on http://127.0.0.1:{PORT}")
    ThreadingHTTPServer(("127.0.0.1", PORT), Site).serve_forever()
