#!/usr/bin/env python3
"""Собирает страницу «Место в поиске» из данных, которые записала модель.

    python3 render_report.py              # самопроверка
    python3 render_report.py data.json    # рядом появится data.html

Сдвиги, доли и счёт запросов скрипт считает сам. Схема data.json описана в assets/data.md.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True  # папка __pycache__ у продавца не нужна
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "mpdata-api" / "scripts"))

from report_page import missing_fields, plural, render, safe_links, save, second_action, with_photos, units  # noqa: E402

TEMPLATE = Path(__file__).resolve().parent.parent / "assets" / "report-template.html"
MARKETPLACES = {"wb": "Wildberries", "ozon": "Ozon"}
FIRST = 20  # считаем первые 20 обычных мест
NOTICEABLE = 3  # сдвиг меньше трёх мест: шум

PLACE, AD, ABSENT, NOT_READ = "place", "ad", "absent", "not_read"
_NUMBER = re.compile(r"\d+(?:[ \u00a0]\d{3})*")
_PLACE_IN_TEXT = re.compile(r"(\d+)-(?:е|го|м|му|й)\b(?! (?:декабр|янв|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр))")
_ALL_ABOVE = re.compile(r"\bвсе (?:трое|они|соседние)?([^.,;]*)", re.IGNORECASE)
CLAIMS = {"дороже": ("price", 1), "дешевле": ("price", -1), "быстрее": ("delivery", -1), "дольше": ("delivery", 1)}
STATES = {PLACE, AD, ABSENT, NOT_READ}
STATE_TAG = {AD: "Реклама", ABSENT: "Нет", NOT_READ: "Сбой"}
REQUIRED = {
    "data": {"title", "answer", "lead", "readAt", "queries", "checks"},
    "query": {"query", "marketplace", "state"},
    "leader": {"query", "priceLabel", "rows"},
    "leader row": {"place", "title", "price", "rating", "reviews", "delivery"},
    "check": {"action", "why"},
    "gone": {"query", "title", "was", "stock", "meaning"},
    "holder": {"name", "places"},
}


def find_errors(data: dict) -> list[str]:
    """Чего не хватает в данных и какие числа не сходятся."""
    errors = missing_fields("отчёт", data, REQUIRED["data"])
    if errors:
        return errors
    lists = {"query": data["queries"], "leader": data.get("leaders") or [], "check": data.get("checks") or [], "gone": data.get("gone") or []}
    lists["leader row"] = [row for leader in lists["leader"] for row in leader.get("rows") or []]
    lists["holder"] = data.get("holders") or []
    errors = [e for kind, rows in lists.items() for n, row in enumerate(rows, 1) for e in missing_fields(f"{kind} {n}", row, REQUIRED[kind])]
    if errors:
        return errors

    for query in data["queries"]:
        where = f"запрос «{query['query']}»"
        if query["marketplace"] not in MARKETPLACES:
            errors.append(f"{where}: marketplace = {query['marketplace']!r}, а нужно wb или ozon")
        if query["state"] not in STATES:
            errors.append(f"{where}: state = {query['state']!r}, а нужно {', '.join(sorted(STATES))}")
        elif query["state"] == PLACE and not query.get("place"):
            errors.append(f"{where}: место видно, а place пустое")
        elif isinstance(query.get("place"), int) and query["place"] > FIRST:
            errors.append(f"{where}: место {query['place']} дальше {FIRST}-го, для него state absent")
    if sum(h["places"] for h in lists["holder"]) > (data.get("placesTotal") or 0):
        errors.append("holders: мест больше, чем placesTotal")
    if not data["checks"]:
        errors.append("checks: нужен хотя бы один шаг, первый встанет на первый экран")
    return errors + second_action(data["lead"]) + _wrong_claims(data)


def _wrong_claims(data: dict) -> list[str]:
    """Вывод, который спорит с таблицами: чужое место, «все трое дороже», запрос назван главным."""
    text = f"{data['answer']} {data['lead']}"
    places = {str(q.get(key)) for q in data["queries"] for key in ("place", "pagePlace", "was")} | {str(FIRST)}
    errors = [f"вывод: {place}-го места нет ни у одного запроса" for place in _PLACE_IN_TEXT.findall(text) if place not in places and not any(place in p for p in places)]
    if re.search(r"главн\w+ запрос", text, re.IGNORECASE):
        errors.append("вывод: «главный запрос» подтвердить нечем, частоты запросов здесь нет")

    rows = (data.get("leaders") or [{"rows": []}])[0]["rows"]
    own = next((row for row in rows if row.get("own")), None)
    for claim in _ALL_ABOVE.findall(text) if own else []:
        for word, (field, sign) in CLAIMS.items():
            if word not in claim:
                continue
            for row in rows:
                theirs, mine = _amount(row, field), _amount(own, field)
                if row is not own and theirs is not None and mine is not None and (theirs - mine) * sign <= 0:
                    errors.append(f"вывод: «все {word}», а у «{row['title']}» {row.get('unitPrice') or row[field] if field == 'price' else row[field]} против ваших {own[field]}")
    return errors


def _amount(row: dict, field: str) -> int | None:
    """Число для сравнения. У комплекта берём цену за штуку, доставку сравниваем только в часах."""
    value = str(row.get("unitPrice") or row[field]) if field == "price" else str(row[field])
    found = _NUMBER.search(value) if field == "price" or "ч" in value else None
    return int(re.sub(r"\D", "", found[0])) if found else None


def page_view(data: dict, folder: Path) -> dict:
    """Данные шаблона: сдвиги, доли и строки таблиц."""
    leaders = data.get("leaders") or []
    pictured = safe_links(with_photos([data, *(row for leader in leaders for row in leader["rows"])], folder))
    head, rows = pictured[0], iter(pictured[1:])
    queries = [_query_row(q, data.get("comparedAt")) for q in data["queries"]]
    holders = data.get("holders") or []
    most = max((h["places"] for h in holders), default=0)
    total = data.get("placesTotal") or 0
    others = total - sum(h["places"] for h in holders)
    small = sum(1 for q in data["queries"] if 0 < abs(_shift(q)) < NOTICEABLE)
    return {
        **head,
        "compared": f"Сравниваем с замером {data['comparedAt']}." if data.get("comparedAt") else "Это первый замер, сравнение появится со следующего раза.",
        "totals": _totals(data["queries"]),
        "queries": queries,
        "moved": [{**q, "tone": "good" if q["up"] else "bad"} for q in queries if q["up"] or q["down"]][:1],
        "has_above": any(q.get("above") for q in data["queries"]),
        "has_leaders": bool(leaders),
        "leaders": [{**leader, "price_low": leader["priceLabel"][0].lower() + leader["priceLabel"][1:], "rows": [{**next(rows), "reviews_text": _reviews(row["reviews"])} for row in leader["rows"]]} for leader in leaders],
        "first": (data.get("checks") or [{}])[0].get("action"),
        "has_checks": bool(data.get("checks")),
        "checks": [{"number": n, **check} for n, check in enumerate(data.get("checks") or [], 1)],
        "has_gone": bool(data.get("gone")),
        "has_holders": bool(holders),
        "holders_text": f"Всего {plural(total, 'место', 'места', 'мест')} по всем запросам вместе." + (f" Показаны самые частые, остальные {others} у других." if others else ""),
        "holders": [{**h, **units(h["places"], h["places"]), "width": max(2, round(100 * h["places"] / most)) if h["places"] else 0, "share": f"{100 * h['places'] / total:.0f}%"} for h in holders],
        "small_moves": f"Сдвигов меньше трёх мест: {small}, они не отмечены стрелкой." if small else "",
        "wb": any(q["marketplace"] == "wb" for q in data["queries"]),
        "ozon": any(q["marketplace"] == "ozon" for q in data["queries"]),
    }


def _shift(query: dict) -> int:
    """На сколько мест поднялись. Место названо промежутком или его не видно: сдвига нет."""
    place, was = query.get("place"), query.get("was")
    return was - place if query["state"] == PLACE and isinstance(place, int) and isinstance(was, int) else 0


def _reviews(count: object) -> str:
    digits = re.sub(r"\D", "", str(count))
    if not digits:
        return str(count)
    return f"{count} {plural(int(digits), 'отзыв', 'отзыва', 'отзывов').split()[1]}"


def _query_row(query: dict, compared_at: str | None = None) -> dict:
    shift = _shift(query)
    state, page_place = query["state"], query.get("pagePlace")
    was = f"{query['was']}-е" if query.get("was") else ""
    since = f", {query['wasAt']}" if query.get("wasAt") else ""
    when = query.get("wasAt") or (compared_at or "раньше").split(",")[0]
    details = {
        PLACE: [
            "Место вместе с рекламой." if query["marketplace"] == "ozon" else "",
            f"Было {was}{since}." if was else "",
            f"На странице {page_place}-е, если считать рекламу." if page_place and query["marketplace"] == "wb" else "",
            f"Ваших товаров среди первых {FIRST}: {query['ownPlaces']}." if (query.get("ownPlaces") or 0) > 1 else "",
        ],
        AD: [f"Реклама на {page_place}-м месте страницы." if page_place else "Вы в рекламе.", f"Обычного места не видно, {when} было {was}." if was else "Обычного места не видно."],
        ABSENT: [f"Среди {query.get('placesRead') or f'первых {FIRST}'} вас нет.", f"Было {was}{since}." if was else ""],
        NOT_READ: ["Не прочитано: площадка не ответила.", f"В последний раз было {was}{since}." if was else ""],
    }
    return {
        **query,
        "marketplace": MARKETPLACES[query["marketplace"]],
        "place": query.get("place") if state == PLACE else None,
        "state_tag": STATE_TAG.get(state),
        "details": " ".join(filter(None, details[state])),
        "up": shift if shift >= NOTICEABLE else None,
        "down": -shift if shift <= -NOTICEABLE else None,
        "above": query.get("above"),
    }


def _totals(queries: list[dict]) -> str:
    """По скольким запросам вас видно. Реклама и непрочитанное названы отдельно."""
    count = {state: sum(q["state"] == state for q in queries) for state in STATES}
    seen = plural(count[PLACE], "запросе", "запросах", "запросах")
    parts = [f"Обычное место видно в {seen} из {len(queries)}."]
    if count[AD]:
        parts.append(f"Ещё в {count[AD]} вы стоите в рекламе.")
    if count[ABSENT]:
        parts.append(f"Нет среди первых {FIRST}: {count[ABSENT]}.")
    if count[NOT_READ]:
        parts.append(f"Не прочитано: {count[NOT_READ]}.")
    return " ".join(parts)


def _selfcheck() -> None:
    def query(state: str = PLACE, **rest: object) -> dict:
        return {"query": "плед", "marketplace": "wb", "state": state, **rest}

    def arrows(**rest: object) -> tuple:
        row = _query_row(query(**rest))
        return row["up"], row["down"]

    # 1. сдвиг от трёх мест виден, меньше: шум, промежуток и реклама не сравниваются
    assert arrows(place=13, was=7) == (None, 6) and arrows(place=7, was=13) == (6, None)
    assert arrows(place=9, was=7) == arrows(place="7–9", was=2) == arrows(state=AD, pagePlace=6, was=2) == (None, None)
    # 2. реклама это не потеря места
    assert "Обычного места не видно" in _query_row(query(AD, pagePlace=6))["details"]
    assert _totals([query(place=1), query(AD), query(NOT_READ)]) == "Обычное место видно в 1 запросе из 3. Ещё в 1 вы стоите в рекламе. Не прочитано: 1."
    # 3. ошибки в данных названы
    data = {"title": "<i>", "answer": "13-е место", "lead": "", "readAt": "28 декабря", "queries": [query(place=13, was=7)], "checks": [{"action": "Повторите замер", "why": "13-е вместо 7-го"}]}
    assert find_errors(data) == [] and "нет поля answer" in find_errors({"title": ""})[0]
    assert "дальше 20-го" in find_errors({**data, "queries": [query(place=25)]})[0]
    assert "place пустое" in find_errors({**data, "queries": [query()]})[0]
    assert "мест больше" in find_errors({**data, "holders": [{"name": "Вы", "places": 3}], "placesTotal": 2})[0]
    # вывод спорит с таблицей: комплект дешевле за штуку, чужое место, «главный запрос»
    own = {"place": 13, "title": "Плед", "price": "1 590 ₽", "rating": "4,5", "reviews": "1 204", "delivery": "56 часов", "own": True}
    pack = {**own, "own": False, "title": "Комплект", "price": "2 490 ₽", "unitPrice": "1 245 ₽ за плед", "delivery": "31 час"}
    shown = {**data, "leaders": [{"query": "плед", "priceLabel": "Цена", "rows": [pack, own]}]}
    assert "«все дороже»" in find_errors({**shown, "lead": "Все трое над вами дороже"})[0]
    assert find_errors({**shown, "lead": "Все трое привозят быстрее, за плед просят меньше"}) == []
    assert "9-го места нет" in find_errors({**data, "answer": "Вы на 9-м месте"})[0]
    assert "подтвердить нечем" in find_errors({**data, "lead": "Это ваш главный запрос"})[0]
    assert _reviews("1 204") == "1 204 отзыва"
    assert "хотя бы один шаг" in find_errors({**data, "checks": []})[0]
    # 4. страница собирается и без необязательных разделов
    page = render(TEMPLATE, page_view(data, Path(".")))
    assert "↓6" in page and "&lt;i&gt;" in page and "{{" not in page and "Кто стоит выше" not in page and "первый замер" in page
    print("Самопроверка render_report.py: 4 из 4")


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
