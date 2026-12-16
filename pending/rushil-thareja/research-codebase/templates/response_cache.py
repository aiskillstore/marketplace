"""Append-only JSONL cache of paid API responses, keyed by model and request hash."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any


def request_key(model: str, body: Any) -> str:
    """Return the cache key for one request: model plus a hash of the canonical body."""
    blob = json.dumps(body, sort_keys=True, ensure_ascii=False)
    return f"{model}:{hashlib.sha256(blob.encode('utf-8')).hexdigest()}"


class ResponseCache:
    """Responses kept on disk so a rerun never pays for the same call twice."""

    def __init__(self, path: Path):
        self.path = path
        self._data: dict[str, Any] = {}
        if path.exists():
            for line in path.read_text(encoding="utf-8").splitlines():
                if line.strip():
                    row = json.loads(line)
                    self._data[row["key"]] = row["value"]

    def get(self, key: str) -> Any | None:
        """Return the cached response, or None."""
        return self._data.get(key)

    def put(self, key: str, value: Any) -> None:
        """Store a response and append it to the file at once (safe against preemption)."""
        self._data[key] = value
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open("a", encoding="utf-8") as f:
            f.write(json.dumps({"key": key, "value": value}, ensure_ascii=False) + "\n")
