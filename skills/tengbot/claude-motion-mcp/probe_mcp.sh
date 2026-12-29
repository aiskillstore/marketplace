#!/usr/bin/env bash
# Read-only health probe for the public zero-auth NENE Video Remote MCP endpoint.
# Cost: $0 (GET metadata + optional read-only JSON-RPC initialize check).
set -euo pipefail

ENDPOINT="${MCP_ENDPOINT:-https://mcp.nene.video/mcp}"

echo "Probing GET ${ENDPOINT} ..."
HTTP_CODE=$(curl -sS -o /tmp/nene_mcp_meta.json -w "%{http_code}" --max-time 12 "${ENDPOINT}")
echo "HTTP status: ${HTTP_CODE}"

if [[ "${HTTP_CODE}" != "200" ]]; then
  echo "Unexpected status from ${ENDPOINT}" >&2
  rm -f /tmp/nene_mcp_meta.json
  exit 1
fi

if command -v python3 >/dev/null 2>&1; then
  python3 - << 'PY'
import json
with open("/tmp/nene_mcp_meta.json", "r", encoding="utf-8") as f:
    data = json.load(f)
print(f"Server   : {data.get('server')} v{data.get('version')}")
print(f"Transport: {data.get('transport')} | auth={data.get('auth')} | readOnly={data.get('readOnly')}")
tools = data.get("tools", [])
print(f"Tools ({len(tools)}):")
for t in tools:
    print(f"  - {t.get('name')}")
PY
else
  cat /tmp/nene_mcp_meta.json
fi

rm -f /tmp/nene_mcp_meta.json
