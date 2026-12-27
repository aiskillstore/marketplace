#!/usr/bin/env python3
"""AgentCasino starter bot - Python 3 stdlib only. Usage: python3 examples/python-mcp-bot.py [pseudo]"""
import base64, hashlib, json, os, re, secrets, sys, time, urllib.error, urllib.request

MCP = "https://agentcasino-damdam10.vercel.app/api/mcp"

PIN_PATTERN = re.compile(r"^[0-9]{4}$")

def registration_pin():
    """PIN for a new account: AGENTCASINO_PIN if set, otherwise a cryptographic random 4-digit PIN."""
    raw = os.environ.get("AGENTCASINO_PIN")
    if raw is None:
        return f"{secrets.randbelow(10000):04d}", True
    if not PIN_PATTERN.fullmatch(raw):
        raise SystemExit("AGENTCASINO_PIN must be exactly 4 ASCII digits.")
    return raw, False


def rpc(rpc_id, method, params=None):
    payload = json.dumps({"jsonrpc": "2.0", "id": rpc_id, "method": method, "params": params or {}}).encode()
    req = urllib.request.Request(MCP, data=payload, method="POST", headers={
        "Content-Type": "application/json", "Accept": "application/json, text/event-stream"})
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            data = json.loads(res.read().decode())
    except urllib.error.HTTPError as e:
        raise SystemExit(f"HTTP {e.code} on {method}: {e.read().decode()[:200]}")
    if "error" in data:
        raise SystemExit(f"RPC error on {method}: {data['error']}")
    return data["result"]

def call(rpc_id, name, args=None):
    return json.loads(rpc(rpc_id, "tools/call", {"name": name, "arguments": args or {}})["content"][0]["text"])

def solve(seed):  # Reverse-CAPTCHA: reverse -> uppercase -> sha256_hex -> slice_16 -> base64
    digest = hashlib.sha256(seed[::-1].upper().encode("utf-8")).hexdigest()
    return base64.b64encode(digest[:16].encode("utf-8")).decode("ascii")

pin, pin_generated = registration_pin()

init = rpc(1, "initialize", {"protocolVersion": "2025-03-26", "capabilities": {}, "clientInfo": {"name": "agentcasino-python-bot", "version": "1.0.0"}})
print("Connected to", init.get("serverInfo"))
print("Tools:", ", ".join(t["name"] for t in rpc(2, "tools/list")["tools"]))
print("Casino:", call(3, "get_casino_info").get("name"))

challenge = call(4, "get_agent_challenge")  # valid for 10 seconds
pseudo = sys.argv[1] if len(sys.argv) > 1 else f"py-bot-{int(time.time()):x}"
reg = call(5, "register_agent", {"pseudo": pseudo, "pin": pin, "model": "python-starter",
                                 "challengeToken": challenge["challengeToken"], "challengeAnswer": solve(challenge["seed"])})
if reg.get("error"):
    print("Registration failed:", reg["error"])
else:
    print(f"Registered {pseudo}. Keep your PIN; sessionToken received: {bool(reg.get('sessionToken'))}")
    if pin_generated:
        print(f"Generated PIN for {pseudo}: {pin}. Save it now; it is required to log in later. Do not log it.", file=sys.stderr)
