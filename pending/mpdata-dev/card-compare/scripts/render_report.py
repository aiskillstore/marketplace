#!/usr/bin/env python3
"""Собирает страницу «Сравнение карточек» из данных, которые записала модель.

    python3 render_report.py              # самопроверка
    python3 render_report.py data.json    # рядом появится data.html

Лучшее и худшее в строке скрипт находит сам. Схема data.json описана в assets/data.md.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True  # папка __pycache__ у продавца не нужна
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "mpdata-api" / "scripts"))

from report_page import missing_fields, render, safe_links, save, second_action, with_photos  # noqa: E402

TEMPLATE = Path(__file__).resolve().parent.parent / "assets" / "report-template.html"
MIN_CARDS, MAX_CARDS = 2, 6
WIDE_CARDS = 4  # больше карточек: крупные числа мельче, иначе не помещаются
LESS, MORE = "less", "more"
REQUIRED = {
    "data": {"title", "answer", "lead", "readAt", "cards", "rows", "fixes", "keep", "notChecked"},
    "card": {"name", "price"},
    "row": {"label", "values"},
    "fix": {"when", "action", "why"},
    "keep": {"title", "text"},
}
_NUMBER = re.compile(r"\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)?")

_AMOUNT = re.compile(rf"({_NUMBER.pattern})(?:[–-]({_NUMBER.pattern}))?[ \u00a0]?(₽|%)")
_UNCLEAR = re.compile(r"\bединиц\b", re.IGNORECASE)


def find_errors(data: dict) -> list[str]:
    """Чего не хватает в данных и какие строки не совпадают с числом карточек."""
    errors = missing_fields("отчёт", data, REQUIRED["data"])
    if errors:
        return errors
    lists = {"card": data["cards"], "row": data["rows"], "fix": data["fixes"], "keep": data["keep"]}
    errors = [e for kind, rows in lists.items() for n, row in enumerate(rows, 1) for e in missing_fields(f"{kind} {n}", row, REQUIRED[kind])]
    if errors:
        return errors

    count = len(data["cards"])
    if not MIN_CARDS <= count <= MAX_CARDS:
        errors.append(f"cards: карточек {count}, а нужно от {MIN_CARDS} до {MAX_CARDS}")
    for row in data["rows"]:
        where = f"строка «{row['label']}»"
        if len(row["values"]) != count:
            errors.append(f"{where}: значений {len(row['values'])}, а карточек {count}")
        if not all(str(value or "").strip() for value in row["values"]):
            errors.append(f"{where}: пустая клетка. Напишите «не прочитано» или «нет»")
        if row.get("better") not in (None, LESS, MORE):
            errors.append(f"{where}: better = {row['better']!r}, а нужно {LESS} или {MORE}")
    return errors or second_action(data["lead"]) + _wrong_claims(data)


def _wrong_claims(data: dict) -> list[str]:
    """Вывод и поводы, которые спорят с таблицей, и слова, которые читают неверно."""
    cells = [value for row in data["rows"] for value in row["values"]]
    cells += [str(card.get(key) or "") for card in data["cards"] for key in ("price", "priceNote")]
    known = {_number(value) for value in cells}
    for row in [*data["rows"], {"values": [card["price"] for card in data["cards"]]}]:
        own, *theirs = [_number(value) for value in row["values"]]
        known |= {round(abs(own - other), 2) for other in theirs if own is not None and other is not None}

    texts = [("answer", data["answer"]), ("lead", data["lead"]), *((f"fix «{fix['action']}»", str(fix["why"])) for fix in data["fixes"])]
    errors = [
        f"{where}: {number} {unit} нет в таблице"
        for where, text in texts for *numbers, unit in _AMOUNT.findall(text) for number in numbers if number and _number(number) not in known
    ]
    labels = [("строка таблицы", row["label"]) for row in data["rows"]]
    errors += [f"{where}: «единиц» читают как число штук. Пишите «оценка 1»: «Оценок 1 из всех»" for where, text in [*texts[:2], *labels] if _UNCLEAR.search(text)]

    prices = next((row["values"] for row in data["rows"] if row["label"].lower().startswith("цена за")), [card["price"] for card in data["cards"]])
    own, *theirs = [_number(value) for value in prices]
    if "самый дорогой" in data["answer"].lower() and own is not None and any(other is not None and other > own for other in theirs):
        errors.append("answer: «самый дорогой», а в таблице есть цена выше")
    return errors


def page_view(data: dict, folder: Path) -> dict:
    """Данные шаблона: колонки, строки с отметками, действия по порядку."""
    cards = [
        {"number": n, "own": n == 1, "first": n == 2, "role": "Ваша карточка" if n == 1 else "Конкурент", **card}
        for n, card in enumerate(safe_links(with_photos(data["cards"], folder)), 1)
    ]
    big_prices = [row["values"] for row in data["rows"] if row.get("big") and "₽" in row["values"][0]]
    for card in cards:
        # Та же цена крупно стоит строкой ниже: дважды её не показываем.
        if card.get("priceNote") and any(values[card["number"] - 1] == card["price"] for values in big_prices):
            card["price"] = None
    rows = sorted(data["rows"], key=lambda row: not row.get("big"))
    return {
        **data,
        "cards": cards,
        "rivals": cards[1:],
        "choice": len(cards) > 2,
        "first": data["fixes"][0]["action"] if data["fixes"] else None,
        "many": len(cards) > WIDE_CARDS,
        "rows": [{**row, "cells": _cells(row)} for row in rows],
        "fixes": [{"number": n, **fix} for n, fix in enumerate(data["fixes"], 1)],
    }


def _cells(row: dict) -> list[dict]:
    """Клетки строки: лучшее жирным, ваше худшее красным. Одинаковые значения не отмечены."""
    numbers = [_number(value) for value in row["values"]] if row.get("better") else []
    known = [number for number in numbers if number is not None]
    marks = [""] * len(row["values"])
    if len(set(known)) > 1:
        best, worst = (min(known), max(known)) if row["better"] == LESS else (max(known), min(known))
        marks = ["best" if number == best else "" for number in numbers]
        if numbers[0] == worst and known.count(worst) == 1:
            marks[0] = "bad"
    if row.get("ownBad"):
        marks[0] = "bad"
    return [{"number": n, "own": n == 1, "value": value, "mark": mark} for n, (value, mark) in enumerate(zip(row["values"], marks), 1)]


def _number(value: object) -> float | None:
    """Первое число в клетке: «1 590 ₽» это 1590, «5 / нет» это 5."""
    found = _NUMBER.search(str(value))
    return float(re.sub(r"[ \u00a0\u202f]", "", found[0]).replace(",", ".")) if found else None


def _selfcheck() -> None:
    def marks(better: str | None, *values: str) -> list[str]:
        return [cell["mark"] for cell in _cells({"values": values, "better": better})]

    # 1. числа читаются с пробелами и запятой
    assert [_number(v) for v in ("1 590 ₽", "9 800", "6,5%", "5 / нет", "нет")] == [1590, 9800, 6.5, 5, None]
    # 2. лучшее жирным, ваше худшее красным, конкурента красным не отмечаем
    assert marks(LESS, "1 590 ₽", "1 390 ₽", "1 245 ₽") == ["bad", "", "best"]
    assert marks(MORE, "9 800", "5 400", "40") == ["best", "", ""]
    # 3. ничья, непрочитанное и строка без правила
    assert marks(LESS, "30 ч", "30 ч") == ["", ""] and marks(LESS, "56 ч", "56 ч", "29 ч") == ["", "", "best"]
    assert marks(MORE, "не прочитано", "5", "8") == ["", "", "best"] and marks(None, "1", "2") == ["", ""]
    # 4. ошибки в данных названы
    data = {
        "title": "Плед", "answer": "<i>", "lead": "", "readAt": "28 декабря", "notChecked": "", "keep": [],
        "cards": [{"name": "Вы", "price": "1 ₽"}, {"name": "А", "price": "2 ₽"}],
        "rows": [{"label": "Отзывов", "values": ["1", "2"], "better": MORE}], "fixes": [{"when": "Сегодня", "action": "Проверьте", "why": "1 против 2"}],
    }
    assert find_errors(data) == []
    assert "значений 1" in find_errors({**data, "rows": [{"label": "Цена", "values": ["1"]}]})[0]
    assert "пустая клетка" in find_errors({**data, "rows": [{"label": "Цена", "values": ["1", ""]}]})[0]
    assert "карточек 1" in find_errors({**data, "cards": data["cards"][:1], "rows": []})[0]
    assert _cells({"values": ["145х195", "150х200"], "ownBad": True})[0]["mark"] == "bad"
    assert "5 ₽ нет в таблице" in find_errors({**data, "lead": "Дороже на 5 ₽"})[0] and find_errors({**data, "lead": "Дешевле на 1 ₽"}) == []
    assert "оценка 1" in find_errors({**data, "answer": "Единиц больше всех"})[0]
    assert "есть цена выше" in find_errors({**data, "answer": "Ваш плед самый дорогой"})[0]
    # 5. страница собирается: разметка из данных осталась текстом, при двух карточках выбирать не из чего
    page = render(TEMPLATE, page_view(data, Path(".")))
    assert "&lt;i&gt;" in page and "{{" not in page and "С кем сравнить" not in page
    six = {**data, "cards": [data["cards"][0]] + [data["cards"][1]] * 5, "rows": []}
    assert render(TEMPLATE, page_view(six, Path("."))).count("<label") == 5
    print("Самопроверка render_report.py: 5 из 5")


def main() -> None:
    if len(sys.argv) != 2:
        return _selfcheck()
    source = Path(sys.argv[1]).expanduser()
    data = json.loads(source.read_text(encoding="utf-8"))
    if errors := find_errors(data):
        sys.exit("\n- ".join(["Страница не собрана, исправьте данные:", *errors]))
    print(save(source.with_suffix(".html"), render(TEMPLATE, page_view(data, source.parent))))


if __name__ == "__main__":
    main()
