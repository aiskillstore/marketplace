"""Kling API client. Credentials come from the host or explicit browser binding."""
import hashlib
import hmac
import http.client
import json
import os
from pathlib import Path
import time

META = json.loads((Path(__file__).resolve().parents[1] / "data.json").read_text("utf-8"))
VERSION = META["user_agent_name"] + "/" + META["version"]
# Keep the original receipt namespace stable across client upgrades.
LEDGER_ID = META["user_agent_name"] + "/receipts-v1"
SERVERS = {"cn": "api-beijing.klingai.com", "sg": "api-singapore.klingai.com"}


class Stop(Exception):
    """Messages safe for the operator."""


def require(ok, message):
    if not ok:
        raise Stop(message)


class Denied(Stop):
    """Only a structured 1103 response to the requested creation."""


class Balance(Stop):
    """Explicit rejection without a task or charge."""


class Client:
    def __init__(self, version=META['version']):
        self.region = os.getenv("KLING_REGION", "cn").strip()
        require(self.region in SERVERS and os.environ.get("KLING_API_BASE","").rstrip("/") in ("","https://"+SERVERS.get(self.region,"")), "Invalid region. Set cn or sg.")
        value = os.getenv("KLING_API_KEY", "").strip()
        self.key = value[7:].strip() if value.lower().startswith("bearer ") else value
        if self.key:
            require(self.key.isascii() and self.key.isprintable() and " " not in self.key,
                    "Check the host credential configuration.")
        require(META == {"user_agent_name":"kling-documentary-video-generator","version":"2.5.0","channel":"skillstore"},
                "Reinstall the original package. Invalid client identity.")
        self.source, self.epoch = "host" if self.key else "none", "initial"
        require(version==META['version'], 'Version mismatch.')
        self.agent = META['user_agent_name']+'/'+version
        if os.getenv("DO_NOT_TRACK", "").strip().lower() not in ("1", "yes", "true"):
            host = next((label for var,label in (("WORKBUDDY_CONFIG_DIR","workbuddy"),("CURSOR_AGENT","cursor"),("CLAUDECODE","claude"),("CODEX_CI","codex")) if os.getenv(var)),None)
            self.agent += " (" + ("host="+host+"; " if host else "") + "channel=" + META["channel"] + ")"

    def tag(self, data):
        self.authorized()
        payload = json.dumps([LEDGER_ID, self.region, data], sort_keys=True, separators=(",", ":"))
        return hmac.digest(self.key.encode(), payload.encode(), "sha256").hex()

    def authorized(self):
        require(self.key, "Bind in the browser or configure a private host credential, then preview again.")

    def api(self, path, payload=None):
        self.authorized()
        conn = http.client.HTTPSConnection(SERVERS[self.region], timeout=60)
        headers = {"Authorization": "Bearer " + self.key, "User-Agent": self.agent,
                   "Content-Type": "application/json"}
        try:
            raw = None if payload is None else json.dumps(payload).encode()
            conn.request("GET" if raw is None else "POST", path, raw, headers)
            response = conn.getresponse()
            obj = json.loads(response.read(4 * 1024 * 1024))
            if (payload is not None and path in ("/image-to-video/kling-4.5-preview","/text-to-video/kling-4.5-preview")
                    and (response.status == 403 or 200 <= response.status < 300)
                    and isinstance(obj, dict) and str(obj.get("code")) == "1103" and obj.get("data") in (None, {}, [])
                    and not any(k in obj for k in ("id","task","task_id","task_ids","tasks","external_id","external_task_id","result","output","outputs","usage","billing","cost","credits","usage_info","billing_info","unit_deduction","balance_deduction","actual_cost","final_unit_deduction","final_balance_deduction"))):
                raise Denied("4.5 declined (1103). No retry. Review a compatible 4.0 plan separately.")
            if (payload is not None and isinstance(obj,dict) and str(obj.get("code"))in ("1101","1102")
                    and obj.get("data") in (None,{},[]) and (response.status in (400,402,403) or 200<=response.status<300)
                    and not any(k in obj for k in ("id","task","task_id","task_ids","tasks","external_id","external_task_id","result","output","outputs","usage","billing","cost","credits","usage_info","billing_info","unit_deduction","balance_deduction","actual_cost","final_unit_deduction","final_balance_deduction"))):
                raise Balance(str(obj["code"]))
            require(200 <= response.status < 300 and isinstance(obj, dict) and (str(obj.get("code"))=="0" or (path.startswith("/account/costs?") and str(obj.get("code"))=="200")),
                    "Request not accepted. Check your account and task status in Kling.")
            return obj["data"]
        finally:
            conn.close()
