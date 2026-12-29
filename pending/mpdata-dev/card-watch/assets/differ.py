#!/usr/bin/env python3
"""Сравнивает снимки карточки Ozon или WB и раскладывает изменения по важности.

Те же правила словами лежат в assets/fields.md: если скрипт не запускается, сравнивайте по ним.

    python3 differ.py                       # самопроверка
    python3 differ.py old.json new.json     # снимки одной карточки, от старого к новому
    python3 differ.py ozon-wb-skills/cards  # последняя проверка каждой карточки

Снимок: {"marketplace": "wb", "id": "123", "fetched_at": "...", "product": {строка ответа}}.
Карточка не прочиталась: вместо "product" стоит "error" с кодом. Снимки пишет snapshot.py.

Каждое поле сравнивается с последним снимком, где оно прочитано. Поля, которые сравнить не вышло,
перечислены в not_compared: такая карточка не получает статус same.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

# --- ТРЕВОГА: карточку поменял человек или площадка ---
ALERT_SCALAR = {"title": "Название", "description": "Описание"}
ALERT_NAMED = {"brand": "Бренд", "category": "Категория", "seller": "Продавец"}

# --- ПОРОГ: меняется часто, сообщаем только заметное ---
WATCH_PRICES = {"price": "Цена для всех", "special_price": "Цена по карте или кошельку"}
SPECIAL_PRICES = {"wb_wallet": "Цена с WB Кошельком", "partner_banks": "Цена по карте Ozon Банка или банка-партнёра"}
PRICE_MOVE_PCT = 5.0
RATING_DROP = 0.2

# Всё остальное (остаток, доставка, число отзывов, размеры) меняется само и в отчёт не идёт.
FIELDS = {
    "availability": "Наличие",
    **ALERT_SCALAR,
    **ALERT_NAMED,
    "characteristics": "Характеристики",
    "image_count": "Число фото",
    "image_urls": "Ссылки на фото",
    **WATCH_PRICES,
    "rating": "Рейтинг",
    "promotions": "Акции",
}

IN_STOCK = "in_stock"
NOT_FOUND = "not_found"
AVAILABILITY = {
    IN_STOCK: "можно купить",
    "sold_out": "закончился",
    "not_delivered": "не доставляют в Москву",
    "not_for_sale": "снят с продажи",
    "unavailable": "недоступен, причина не названа",
}
SEVERITY_ORDER = {"alert": 0, "watch": 1}

NOT_READ_NOW = "сегодня не прочитано"
NEVER_READ_BEFORE = "раньше не читалось, сравнивать не с чем"


def cannot_buy(product: dict) -> bool:
    """Площадка сказала, что товар купить нельзя. Наличие не прочитано: это не «нельзя»."""
    return is_read(product, "availability") and product["availability"] != IN_STOCK


def is_read(product: dict, key: str) -> bool:
    """Поле прочитано. Нет в ответе или названо в unknown: не прочитано, а не пусто."""
    if key not in product or key in (product.get("unknown") or {}):
        return False
    # Цены нет только у товара, который нельзя купить. У остальных пустая цена: не прочитана.
    return key != "price" or product[key] is not None or cannot_buy(product)


def _comparable(product: dict, key: str) -> bool:
    """С этим значением можно сравнивать. Цена проданного товара пуста: сравниваем с ценой до того."""
    return is_read(product, key) and not (key in WATCH_PRICES and product[key] is None and cannot_buy(product))


def _name(value: dict | None) -> str | None:
    return (value or {}).get("name")


def rubles(value: float | None) -> str:
    return "нет" if value is None else f"{value:,.0f} ₽".replace(",", " ")


def _label(key: str, product: dict) -> str:
    """Название поля. Цену с условием называем так, как её назвала площадка."""
    return SPECIAL_PRICES.get(product.get("special_price_for"), FIELDS[key]) if key == "special_price" else FIELDS[key]


def _cheapest_size_note(old: dict, new: dict) -> str:
    """Цена «от» могла сдвинуться оттого, что самым дешёвым стал другой размер."""
    if not old.get("price_is_from") and not new.get("price_is_from"):
        return ""
    was, now = old.get("cheapest_variant_value"), new.get("cheapest_variant_value")
    if was and now and was != now:
        return f"самым дешёвым стал другой размер: был {was}, теперь {now}; цена самих размеров могла не меняться"
    if was and was == now:
        return ""
    return "это цена самого дешёвого размера, тот ли это размер, не видно"


def _compare(key: str, old: dict, new: dict) -> list[dict]:
    """Изменения одного поля, которое прочитано в обоих снимках."""
    label, was, now = _label(key, new), old[key], new[key]

    def finding(severity: str, title: str, was: object, now: object, note: str = "") -> list[dict]:
        return [{"severity": severity, "field": key, "label": title, "was": was, "now": now, "note": note}]

    if key == "availability":
        if (was == IN_STOCK) == (now == IN_STOCK):
            return []
        return finding("alert", label, AVAILABILITY.get(was, was), AVAILABILITY.get(now, now))

    if key in WATCH_PRICES:
        if was == now:
            return []
        if not was or not now:
            return finding("watch", label, rubles(was), rubles(now))
        move = 100.0 * (now - was) / was
        if abs(move) < PRICE_MOVE_PCT:
            return []
        note = "; ".join(filter(None, [f"{move:+.1f}%".replace(".", ","), _cheapest_size_note(old, new)]))
        return finding("watch", label, rubles(was), rubles(now), note)

    if key == "rating":
        fell = was and now and round(was - now, 2) >= RATING_DROP
        return finding("watch", label, was, now) if fell else []

    if key == "characteristics":
        was, now = was or {}, now or {}
        names = [name for name in [*was, *(n for n in now if n not in was)] if was.get(name) != now.get(name)]
        return [f for name in names for f in finding("alert", f"Характеристика «{name}»", was.get(name), now.get(name))]

    if key in ALERT_NAMED:
        was, now = _name(was), _name(now)
    if was == now:
        return []
    if key == "image_urls":
        # Число фото сравнивается отдельно, здесь только замена при том же числе.
        same_count = len(was) == len(now)
        return finding("alert", "Фото заменены или переставлены", len(was), len(now), "число то же, ссылки другие") if same_count else []
    return finding("watch" if key == "promotions" else "alert", label, was, now)


def check_card(snapshots: list[dict]) -> dict:
    """Итог последней проверки одной карточки по всем её снимкам, от старых к новым."""
    last = snapshots[-1]
    card = {"marketplace": last.get("marketplace"), "id": last.get("id"), "checked_at": last.get("fetched_at")}
    earlier = [s for s in reversed(snapshots[:-1]) if "product" in s]

    if "product" not in last:
        previous = snapshots[-2] if len(snapshots) > 1 else {}
        gone_twice = last.get("error") == NOT_FOUND and previous.get("error") == NOT_FOUND
        return card | {
            "status": "gone" if gone_twice else "not_read",
            "error": last.get("error"),
            "last_read_at": earlier[0].get("fetched_at") if earlier else None,
        }

    product = last["product"]
    card["title"] = product.get("title")
    # Одно и то же время ответа: это тот же ответ, а не новая проверка.
    if earlier and earlier[0].get("fetched_at") == last.get("fetched_at"):
        return card | {"status": "not_read", "error": "same_answer", "last_read_at": last.get("fetched_at")}

    changes, not_compared = [], []
    for key in FIELDS:
        label = _label(key, product)
        before = next((s for s in earlier if _comparable(s["product"], key)), None)
        if not is_read(product, key):
            gap = {"field": key, "label": label, "why": NOT_READ_NOW}
            if before:
                gap["last_read_at"] = before.get("fetched_at")
                if key in WATCH_PRICES or key == "rating":
                    gap["last_value"] = before["product"][key]
            not_compared.append(gap)
        elif not _comparable(product, key):
            continue
        elif before:
            changes += [f | {"compared_with": before.get("fetched_at")} for f in _compare(key, before["product"], product)]
        elif earlier:
            not_compared.append({"field": key, "label": label, "why": NEVER_READ_BEFORE})

    if not earlier:
        status = "baseline"
    elif changes:
        status = "changed"
    else:
        status = "partly_read" if not_compared else "same"
    changes.sort(key=lambda finding: SEVERITY_ORDER[finding["severity"]])
    return card | {"status": status, "changes": changes, "not_compared": not_compared}


def check_folder(folder: Path) -> list[dict]:
    """Последняя проверка каждой карточки: папка на карточку, в ней снимки с датой в имени."""
    return [check_card(read_snapshots(p)) for p in sorted(folder.iterdir()) if p.is_dir() and any(p.glob("*.json"))]


def read_snapshots(card_dir: Path) -> list[dict]:
    """Все снимки карточки, от старых к новым."""
    return [json.loads(f.read_text(encoding="utf-8")) for f in sorted(card_dir.glob("*.json"))]


def _selfcheck() -> None:
    base = {
        "title": "Плед плюшевый 150х200",
        "brand": {"id": "1", "name": "Пример"},
        "description": "Мягкий плед.",
        "characteristics": {"Состав": "полиэстер 100%", "Плотность": "300 г/м²"},
        "image_urls": [f"https://example.com/{i}.webp" for i in range(7)],
        "image_count": 7,
        "category": {"name": "Пледы"},
        "seller": {"id": "10", "name": "Пример"},
        "availability": IN_STOCK,
        "price": 1000,
        "special_price": 900,
        "price_is_from": False,
        "rating": 4.8,
        "review_count": 1200,
        "stock": 40,
        "delivery": [{"hours": 33}],
        "promotions": [],
    }

    def day(number: int, unread: tuple = (), **changed: object) -> dict:
        product = {k: v for k, v in {**base, **changed}.items() if k not in unread}
        return {"marketplace": "wb", "id": "1", "fetched_at": f"2026-12-{number}T09:00:00Z", "product": product}

    def failed(number: int, error: str = NOT_FOUND) -> dict:
        return {"marketplace": "wb", "id": "1", "fetched_at": f"2026-12-{number}T09:00:00Z", "error": error}

    def fields(*snapshots: dict) -> list[str]:
        return [f["field"] for f in check_card(list(snapshots))["changes"]]

    def gaps(*snapshots: dict) -> list[str]:
        return [g["field"] for g in check_card(list(snapshots))["not_compared"]]

    def status(*snapshots: dict) -> str:
        return check_card(list(snapshots))["status"]

    sold = {"availability": "sold_out", "price": None, "special_price": None}
    prices = ("price", "special_price")

    # 1. одинаковые снимки и шум молчат
    assert status(day(20), day(21)) == "same"
    assert status(day(20), day(21, delivery=[{"hours": 50}], review_count=1207, stock=31)) == "same"
    # 2. пропало фото; фото заменили при том же числе
    assert fields(day(20), day(21, image_urls=base["image_urls"][:6], image_count=6)) == ["image_count"]
    assert fields(day(20), day(21, image_urls=["https://example.com/x.webp", *base["image_urls"][1:]])) == ["image_urls"]
    # 3. переписали название, описание, характеристику, сменился продавец
    assert fields(day(20), day(21, title="Плед")) == ["title"]
    assert fields(day(20), day(21, description=None)) == ["description"]
    assert fields(day(20), day(21, characteristics={"Состав": "полиэстер 100%"})) == ["characteristics"]
    assert fields(day(20), day(21, seller={"id": "99", "name": "Чужой"})) == ["seller"]
    # 4. цена: мелкое молчит, крупное сообщаем, каждый вид цены сравнивается сам с собой
    assert status(day(20), day(21, price=1040)) == "same"
    assert fields(day(20), day(21, price=1100)) == ["price"]
    assert fields(day(20), day(21, special_price=1000)) == ["special_price"]
    assert fields(day(20, unread=("price",)), day(21, unread=("special_price",))) == []
    # 5. кончился: тревога, а пустая цена не считается непрочитанной
    assert fields(day(20), day(21, **sold)) == ["availability"] and gaps(day(20), day(21, **sold)) == []
    # 6. вернулся дороже: сравниваем с ценой до распродажи
    assert fields(day(20), day(21, **sold), day(22, price=1500, special_price=1350)) == ["availability", *prices]
    # 7. сначала тревоги
    mixed = check_card([day(20), day(21, price=700, title="Плед")])["changes"]
    assert [f["severity"] for f in mixed] == ["alert", "watch"]

    # 8. цена не прочитана в обоих снимках: не «без изменений»
    assert status(day(20, unread=("price",)), day(21, unread=("price",))) == "partly_read"
    assert gaps(day(20, unread=("price",)), day(21, unread=("price",))) == ["price"]
    # 9. любое непрочитанное сегодня поле названо, в том числе наличие, рейтинг и акции
    for key in FIELDS:
        assert status(day(20), day(21, unread=(key,))) == "partly_read", key
        assert gaps(day(20), day(21, unread=(key,))) == [key], key
    # 10. непрочитанное, записанное пустым, тоже не прочитано
    assert gaps(day(20), day(21, price=None)) == ["price"]
    assert gaps(day(20), day(21, rating=None, unknown={"rating": "failed"})) == ["rating"]
    # 11. скачок после непрочитанного дня виден, и сравнение названо по дате последнего прочитанного
    jump = [day(20), day(21, unread=prices), day(22, price=1500, special_price=1350)]
    assert fields(*jump) == list(prices)
    assert check_card(jump)["changes"][0]["compared_with"] == "2026-12-20T09:00:00Z"
    assert status(*jump, day(23, price=1500, special_price=1350)) == "same"
    assert check_card(jump[:2])["not_compared"][0]["last_value"] == 1000
    # 12. описание удалили после непрочитанного дня
    assert fields(day(20), day(21, unread=("description",)), day(22, description="")) == ["description"]
    # 13. поле прочитано впервые: сравнивать не с чем, и это сказано
    first = check_card([day(20, unread=("price",)), day(21)])
    assert first["status"] == "partly_read" and first["not_compared"][0]["why"] == NEVER_READ_BEFORE
    # 14. самым дешёвым стал другой размер: есть пометка; размер тот же: пометки нет
    small, large = ({"price_is_from": True, "cheapest_variant_value": v} for v in ("150х200", "200х220"))
    note = check_card([day(20, **small), day(21, **large, price=1500)])["changes"][0]["note"]
    assert note.startswith("+50,0%") and "был 150х200, теперь 200х220" in note
    assert check_card([day(20, **small), day(21, **small, price=1500)])["changes"][0]["note"] == "+50,0%"

    # 15. первый снимок: точка отсчёта, а не «без изменений»; непрочитанное названо
    assert status(day(20)) == "baseline" and gaps(day(20, unread=("price",))) == ["price"]
    # 16. неудачный день пропускаем
    assert status(day(20), failed(21, "upstream_error"), day(22)) == "same"
    # 17. «не найдена» один раз: не прочитана, два раза подряд: пропала
    assert status(day(20), failed(21)) == "not_read" and status(day(20), failed(21), failed(22)) == "gone"
    assert check_card([day(20), failed(21)])["last_read_at"] == "2026-12-20T09:00:00Z"
    # 18. тот же ответ, записанный дважды: не проверка
    assert status(day(20), day(20)) == "not_read"

    print("Самопроверка differ.py: 18 из 18")


def main() -> None:
    paths = [Path(p).expanduser() for p in sys.argv[1:]]
    if not paths:
        _selfcheck()
    elif len(paths) == 1 and paths[0].is_dir():
        print(json.dumps(check_folder(paths[0]), ensure_ascii=False, indent=2))
    else:
        print(json.dumps(check_card([json.loads(p.read_text(encoding="utf-8")) for p in paths]), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
