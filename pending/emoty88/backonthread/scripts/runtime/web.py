"""The monitor only serves an escaped, read-only summary on loopback."""
from html import escape
from http.server import BaseHTTPRequestHandler
from datetime import datetime


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}":
            return self.send_error(403)
        if self.path != "/":
            return self.send_error(404)
        info = self.server.monitor.dispatch({"op": "dashboard"})
        rows = []
        for event in info["events"]:
            fields = [datetime.fromtimestamp(event["at"]).isoformat(timespec="seconds"),
                      event["project"], event["client"], event["kind"], event["path"]]
            rows.append("<tr>" + "".join("<td>" + escape(s) + "</td>" for s in fields) + "</tr>")
        body = f"""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="5">
<title>BackOnThread activity</title><style>
body{{font:16px/1.5 system-ui;color:#183852;margin:4vw auto;max-width:1060px;padding:0 4vw}}
table{{width:100%;border-collapse:collapse;text-align:left}}td,th{{padding:10px;border-bottom:1px solid #dde5eb;overflow-wrap:anywhere}}
th{{background:#e3f4ee}}div{{overflow:auto}}</style><h1>BackOnThread activity</h1>
<p>Uptime {info["uptime_s"]}s · CPU {info["cpu_s"]}s · Peak memory {info["peak_memory_mib"]} MiB</p>
<p>File scan · {escape(info["scan"]["state"])} · Skipped {escape(", ".join(info["scan"].get("skipped", [])) or "none")}</p>
<div><table><tr><th>Time</th><th>Project</th><th>Client</th><th>Activity</th><th>Path</th></tr>
{''.join(rows) or '<tr><td colspan="5">No activity recorded yet.</td></tr>'}</table></div>
<p>Updates every five seconds. An overlap means two sessions targeted the same file.</p></html>""".encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass
