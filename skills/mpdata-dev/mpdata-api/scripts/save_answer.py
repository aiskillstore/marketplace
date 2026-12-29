#!/usr/bin/env python3
"""Записывает ответ MPData в файл сразу после вызова, без участия модели.

Claude Code запускает его сам: так настроены hooks в навыках brand-sellers, card-watch и review-complaints.

    python3 save_answer.py                      # самопроверка
    python3 save_answer.py brand-sellers offers cards   # hook: описание вызова приходит в stdin

Первый параметр: чей это навык, дальше какие ответы ему нужны (значения SOURCES). Ответы ложатся во
временную папку этого разговора, её путь скрипт сообщает модели. В папку продавца он ничего не пишет.
"""
from __future__ import annotations

import json
import os
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

RECORDED_BY = "save_answer.py"
SOURCES = {
    "get_other_sellers": "offers",
    "get_products": "cards",
    "get_prices": "prices",
    "search_products": "search",
    "get_sellers": "sellers",
    "get_reviews": "reviews",
    "get_questions": "questions",
}
ANSWER_NOT_JSON = "answer_not_json"


def to_record(event: dict, now: datetime) -> dict | None:
    """Вызов и ответ на него. Не тот метод: None. Вызов не удался: вместо answer стоит error."""
    source = SOURCES.get(event["tool_name"].rsplit("__", 1)[-1])
    if source is None:
        return None

    request = event["tool_input"]
    record = {
        "recorded_by": RECORDED_BY,
        "saved_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": source,
        "marketplace": request.get("marketplace"),
        "request": request,
    }
    if event["hook_event_name"] == "PostToolUseFailure":
        return record | {"error": _error_code(event.get("error", ""))}

    answer = event["tool_response"]
    if isinstance(answer, str):
        try:
            answer = json.loads(answer)
        except json.JSONDecodeError:
            return record | {"error": ANSWER_NOT_JSON}
    return record | {"answer": answer}


def _error_code(text: str) -> str:
    try:
        return json.loads(text)["code"]
    except (json.JSONDecodeError, KeyError, TypeError):
        return text[:200] or "unknown_error"


def save(folder: Path, record: dict, call_id: str) -> None:
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    # Время в имени держит порядок вызовов, номер вызова разводит одновременные.
    path = folder / f"{record['saved_at'].replace(':', '')}-{call_id}.json"
    path.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")


def hook(skill: str, wanted: list[str], event: dict) -> dict | None:
    """Записывает ответ и возвращает подсказку для модели."""
    record = to_record(event, datetime.now(timezone.utc))
    if record is None or record["source"] not in wanted:
        return None

    folder = Path(tempfile.gettempdir()) / f"ozon-wb-skills-{os.getuid()}" / event["session_id"] / skill
    save(folder, record, event["tool_use_id"])
    note = f"Ответ записан для навыка {skill}. Папка записанных ответов: {folder}"
    return {"hookSpecificOutput": {"hookEventName": event["hook_event_name"], "additionalContext": note}}


def _selfcheck() -> None:
    now = datetime(2026, 12, 28, 6, 30, tzinfo=timezone.utc)

    def event(tool: str, **rest: object) -> dict:
        request = {"marketplace": "wb", "product_id": "1"}
        return {"hook_event_name": "PostToolUse", "tool_name": f"mcp__mpdata__{tool}", "tool_input": request, **rest}

    body = {"products": [{"id": "5", "price": 890}], "products_complete": True}
    # 1. ответ записан как пришёл, строкой он или объектом
    for response in (json.dumps(body), body):
        record = to_record(event("get_other_sellers", tool_response=response), now)
        assert (record["source"], record["answer"], "error" in record) == ("offers", body, False)
    # 2. сбой: ответа нет, есть код
    failed = event("get_other_sellers", hook_event_name="PostToolUseFailure", error='{"status": 504, "code": "timeout"}')
    record = to_record(failed, now)
    assert record["error"] == "timeout" and "answer" not in record
    assert to_record({**failed, "error": "connection closed"}, now)["error"] == "connection closed"
    # 3. обрезанный ответ не выдаётся за целый
    assert to_record(event("get_products", tool_response='{"products": [{"id"'), now)["error"] == ANSWER_NOT_JSON
    # 4. чужие методы не записываются
    assert to_record(event("get_filters", tool_response="{}"), now) is None

    with tempfile.TemporaryDirectory() as tmp:
        for call_id in ("a", "b"):
            save(Path(tmp) / "x", record, call_id)
        assert len(list((Path(tmp) / "x").glob("*.json"))) == 2, "одновременные ответы не затирают друг друга"
    print("Самопроверка save_answer.py: 5 из 5")


def main() -> None:
    if len(sys.argv) < 3:
        return _selfcheck()
    result = hook(sys.argv[1], sys.argv[2:], json.load(sys.stdin))
    if result:
        print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
