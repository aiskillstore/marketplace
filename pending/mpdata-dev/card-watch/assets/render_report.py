#!/usr/bin/env python3
"""Собирает страницу «Что изменилось в карточках» из снимков, которые записал snapshot.py.

    python3 render_report.py                                 # самопроверка
    python3 render_report.py ozon-wb-skills/cards 123 456    # последняя проверка карточек 123 и 456
    python3 render_report.py ozon-wb-skills/cards 123 456 --own 123    # карточка 123 ваша, остальные конкурентов

Без артикулов берёт все карточки папки. Страница ляжет в ту же папку: 2026-12-28-0930.html.
Данные для неё набирать не нужно: сравнивает снимки differ.py, как и в ответе.
"""
from __future__ import annotations

import sys
from difflib import SequenceMatcher
from pathlib import Path

sys.dont_write_bytecode = True  # папка __pycache__ у продавца не нужна
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "mpdata-api" / "scripts"))

from differ import check_card, read_snapshots, rubles  # noqa: E402
from report_page import moscow, plural, render, russian_day, safe_links, save, with_photos  # noqa: E402

TEMPLATE = Path(__file__).resolve().parent / "report-template.html"
MARKETPLACES = {"wb": "Wildberries", "ozon": "Ozon"}
WORDS_AROUND = 4  # сколько слов показать вокруг правки в описании
LONG_TEXT = 12  # слов: короче показываем целиком
SHORT_TITLE = 32  # знаков названия в заголовке
OTHERS_NAMED = 3  # столько остальных карточек назвать во вводной
PRICES = ("price", "special_price")
OWN, RIVAL = "Ваша карточка", "Конкурент"
# Что вернуть, если правку внёс не продавец.
RESTORED = {
    "title": "название", "description": "описание", "brand": "бренд", "category": "категорию",
    "characteristics": "характеристики", "image_count": "фото", "image_urls": "фото",
}
PROMOTIONS = {
    "sale": "распродажа", "coupon": "купон", "promo_code": "промокод", "quantity": "скидка за количество",
    "club": "скидка клуба", "cashback": "кешбэк", "review_bonus": "деньги за отзыв",
}


def page_view(cards: list[tuple[dict, dict]], folder: Path, own: frozenset[str] = frozenset()) -> dict:
    """Данные шаблона. cards: итог check_card и последняя прочитанная строка товара. own: артикулы продавца, если названы."""
    rows = [_card_row(check, product, own) for check, product in cards]
    rows = safe_links(with_photos(rows, folder))
    changed = sorted((r for r in rows if r["kind"] == "changed"), key=lambda r: (not r["urgent"], r["owner"] != OWN))
    changed = [{**row, "later": n > 0} for n, row in enumerate(changed)]
    same = [r for r in rows if r["kind"] == "same"]
    failed = [r for r in rows if r["kind"] == "failed"]
    checked_at = max(moscow(check["checked_at"]) for check, _ in cards)
    return {
        "readAt": f"{russian_day(checked_at)} {checked_at:%Y, %H:%M}",
        "answer": _answer(changed, len(rows), len(failed), all(c["status"] == "baseline" for c, _ in cards)),
        "lead": _lead(changed, [c for c, _ in cards], len(failed)),
        "first": _first_action(changed, bool(own)),
        "changed": changed,
        "has_same": bool(same),
        "same": same,
        "has_failed": bool(failed),
        "failed": failed,
    }


def _answer(changed: list[dict], total: int, failed: int, first_time: bool) -> str:
    """Что случилось с самой важной карточкой."""
    if first_time:
        return f"Запомнили {plural(total, 'карточку', 'карточки', 'карточек')}"
    if changed:
        whose = "У вашей карточки" if changed[0]["owner"] == OWN else "У карточки"
        return f"{whose} «{changed[0]['short']}» {_events(changed[0])}"
    return "Не удалось проверить ни одной карточки" if failed == total else "В карточках ничего не изменилось"


def _lead(changed: list[dict], checks: list[dict], failed: int) -> str:
    others = changed[1:]
    urgent = sum(row["urgent"] for row in changed)
    dates = sorted({change["compared_with"] for check in checks for change in check.get("changes") or []})
    named = " ".join(f"«{row['seller'] or row['short']}»: {_events(row)}." for row in others[:OTHERS_NAMED])
    parts = [
        f"Есть перемены ещё у {len(others)} {'карточки' if len(others) % 10 == 1 and len(others) % 100 != 11 else 'карточек'}. {named}" if others else "",
        f"Срочно посмотреть: {plural(urgent, 'карточка', 'карточки', 'карточек')}. К сведению: {len(changed) - urgent}." if changed else "",
        f"Сравниваем с {_when(dates[-1])}." if dates else "",
        "Сравнение появится со следующей проверки." if any(check["status"] == "baseline" for check in checks) else "",
        f"Не удалось проверить: {failed}." if failed else "",
    ]
    return " ".join(filter(None, parts))


def _first_action(changed: list[dict], own_named: bool) -> str:
    """Одно действие по самой срочной карточке. Чужую карточку продавец не правит, действия нет."""
    urgent = next((row for row in changed if row["urgent"] and row["owner"] != RIVAL), None)
    if urgent is None:
        return ""
    fields = [change["field"] for change in urgent["raw"] if change["severity"] == "alert"]
    whose = "" if own_named else "Если карточка ваша: "
    if "availability" in fields:
        return whose + f"Проверьте в кабинете остаток и статус «{urgent['short']}»."
    if "seller" in fields:
        return whose + f"Откройте «{urgent['short']}» и проверьте, кто теперь её продаёт."
    restored = list(dict.fromkeys(RESTORED[field] for field in fields))
    listed = " и ".join(filter(None, [", ".join(restored[:-1]), restored[-1]]))
    return whose + f"Если {listed} меняли не вы, откройте «{urgent['short']}» в кабинете и верните как было."


def _events(row: dict) -> str:
    """Две главные перемены карточки словами."""
    events = list(dict.fromkeys(_event(change) for change in row["raw"] if change["field"] != "special_price" or not any(c["field"] == "price" for c in row["raw"])))
    more = f" и ещё {len(events) - 2}" if len(events) > 2 else ""
    return " и ".join(events[:2]) + more if not more else ", ".join(events[:2]) + more


def _event(change: dict) -> str:
    field, was, now = change["field"], change["was"], change["now"]
    if field in PRICES:
        percent = change["note"].split("; ")[0]
        name = change["label"][0].lower() + change["label"][1:]
        moved = "выросла" if percent.startswith("+") else "снизилась"
        return f"{name} {moved} на {percent[1:]}" if percent[:1] in ("+", "-") else f"изменилась {name}"
    if field == "availability":
        return f"товар снова {now}" if now == "можно купить" else f"товар {now}"
    if field == "image_count":
        return "стало меньше фото" if (now or 0) < (was or 0) else "стало больше фото"
    return {
        "title": "сменилось название", "description": "изменилось описание", "brand": "сменился бренд", "category": "сменилась категория",
        "seller": "сменился продавец", "characteristics": "изменились характеристики", "image_urls": "сменились фото",
        "rating": "упал рейтинг", "promotions": "сменились акции",
    }[field]


def _short(title: str) -> str:
    return title if len(title) <= SHORT_TITLE else title[:SHORT_TITLE].rsplit(" ", 1)[0].rstrip(",.") + "…"


def _when(utc: str) -> str:
    at = moscow(utc)
    return f"{russian_day(at)}, {at:%H:%M}"


def _card_row(check: dict, product: dict, own: frozenset[str]) -> dict:
    status = check["status"]
    dates = [change["compared_with"] for change in check.get("changes") or []]
    changes = [_change_row(change, max(dates)) for change in check.get("changes") or []]
    gaps = " ".join(_gap_text(gap) for gap in check.get("not_compared") or [])
    texts = {
        "baseline": "Запомнили, сравнить пока не с чем.",
        "same": "Всё как было.",
        "partly_read": "В том, что прочиталось, изменений нет.",
        "gone": "Площадка второй раз подряд не находит карточку.",
        "not_read": "Не прочиталась. Это не значит, что товар сняли с продажи.",
    }
    last_read = f" Прошлая удачная проверка: {_when(check['last_read_at'])}." if check.get("last_read_at") else ""
    return {
        "kind": {"changed": "changed", "gone": "failed", "not_read": "failed"}.get(status, "same"),
        "id": check["id"],
        "marketplace": MARKETPLACES.get(check["marketplace"], ""),
        "title": product.get("title") or f"Карточка {check['id']}",
        "short": _short(product.get("title") or str(check["id"])),
        "owner": (OWN if str(check["id"]) in own else RIVAL) if own else "",
        "raw": check.get("changes") or [],
        "url": product.get("url"),
        "photo": next(iter(product.get("image_urls") or []), None),
        "seller": (product.get("seller") or {}).get("name"),
        "urgent": any(change["severity"] == "alert" for change in check.get("changes") or []),
        "changes": changes,
        "gaps": gaps,
        "status": " ".join(filter(None, [texts.get(status, "") + last_read, gaps if status != "changed" else ""])),
    }


def _change_row(change: dict, usual_date: str) -> dict:
    was, now = _shown(change["field"], change["was"]), _shown(change["field"], change["now"])
    note, percent = change["note"], ""
    if change["field"] == "description":
        was, now = _changed_part(was, now)
    if change["field"] in PRICES and note[:1] in ("+", "-"):
        percent, _, note = note.partition("; ")
    older = f"сравниваем с {_when(change['compared_with'])}" if change["compared_with"] != usual_date else ""
    return {"label": change["label"], "was": was, "now": now, "percent": percent.replace("-", "−"), "note": "; ".join(filter(None, [note, older]))}


def _shown(field: str, value: object) -> str:
    if value in (None, "", []):
        return "нет"
    if field == "promotions":
        return ", ".join(_promotion(promotion) for promotion in value)
    return str(value).replace(".", ",") if isinstance(value, float) else str(value)


def _promotion(promotion: dict) -> str:
    name = promotion.get("text") or PROMOTIONS.get(promotion.get("kind"), "акция")
    percent = f" −{promotion['discount_percent']}%" if promotion.get("discount_percent") else ""
    pieces = f" от {promotion['min_quantity']} шт." if promotion.get("min_quantity") else ""
    return name + percent + pieces


def _gap_text(gap: dict) -> str:
    last = gap.get("last_value")
    shown = rubles(last) if gap["field"] in PRICES else str(last).replace(".", ",")
    before = f", {_when(gap['last_read_at'])} было {shown}" if last is not None else ""
    return f"{gap['label']}: {gap['why']}{before}."


def _changed_part(was: str, now: str) -> tuple[str, str]:
    """Кусок описания, который изменился, с соседними словами. Короткое описание целиком."""
    old, new = was.split(), now.split()
    if max(len(old), len(new)) <= LONG_TEXT:
        return was, now
    edits = [edit for edit in SequenceMatcher(None, old, new, autojunk=False).get_opcodes() if edit[0] != "equal"]
    if not edits:  # изменились только пробелы и переносы
        return "те же слова", "другие пробелы или переносы строк"

    def cut(words: list[str], start: int, end: int) -> str:
        first, last = max(0, start - WORDS_AROUND), end + WORDS_AROUND
        return ("…" if first else "") + " ".join(words[first:last]) + ("…" if last < len(words) else "")

    return cut(old, edits[0][1], edits[-1][2]), cut(new, edits[0][3], edits[-1][4])


def build(folder: Path, only: frozenset[str], own: frozenset[str]) -> str:
    """Пишет страницу по последним снимкам и возвращает, что о ней сказать модели.

    Raises:
        ValueError: в папке нет снимков этих карточек.
    """
    cards, sample = [], False
    for card_dir in sorted(path for path in folder.iterdir() if path.is_dir()):
        snapshots = read_snapshots(card_dir)
        if not snapshots or (only and str(snapshots[-1]["id"]) not in only):
            continue
        product = next((s["product"] for s in reversed(snapshots) if "product" in s), {})
        cards.append((check_card(snapshots), product))
        sample = sample or snapshots[-1].get("sample", False)  # снимки из examples/, цифры в них выдуманы
    if not cards:
        raise ValueError("В папке нет снимков этих карточек")
    if unknown := own - {str(check["id"]) for check, _ in cards}:
        raise ValueError(f"После --own стоят карточки, которых нет в этой проверке: {', '.join(sorted(unknown))}")

    checked_at = max(moscow(check["checked_at"]) for check, _ in cards)
    page = folder / f"{checked_at:%Y-%m-%d-%H%M}.html"
    return save(page, render(TEMPLATE, {**page_view(cards, folder, own), "sample": sample}))


def _selfcheck() -> None:
    base = {"title": "Плед <b>", "price": 1590, "availability": "in_stock", "image_count": 5, "description": "один " * 20 + "два", "unknown": {}}

    def day(number: int, **changed: object) -> dict:
        return {"marketplace": "wb", "id": "1", "fetched_at": f"2026-12-{number}T06:30:00Z", "product": {**base, **changed}}

    def page_of(*snapshots: dict, own: frozenset[str] = frozenset()) -> str:
        product = next((s["product"] for s in reversed(snapshots) if "product" in s), {})
        return render(TEMPLATE, page_view([(check_card(list(snapshots)), product)], Path("."), own))

    # 1. заголовок называет карточку и перемену, счёт идёт по карточкам, действие только для своей
    changed = (day(27), day(28, image_count=4, price=1390))
    page = page_of(*changed, own=frozenset("1"))
    assert "У\u00a0вашей карточки «Плед &lt;b&gt;» стало меньше фото" in page and "{{" not in page
    assert "Срочно посмотреть: 1 карточка. К\u00a0сведению: 0." in page and "Сравниваем с\u00a027\u00a0декабря, 09:30" in page
    assert "Если фото меняли не вы" in page and "Ваша карточка" in page and "−12,6%" in page
    assert "Что сделать сначала" not in page_of(*changed, own=frozenset("2")) and "Если карточка ваша" in page_of(*changed)
    assert "товар закончился" in page_of(day(27), day(28, availability="sold_out", price=None))
    assert _short("Плед плюшевый 150х200 покрывало накидка на кровать") == "Плед плюшевый 150х200 покрывало…"
    # 2. ничего не изменилось, первый запуск, карточка не прочиталась
    assert "В\u00a0карточках ничего не изменилось" in page_of(day(27), day(28))
    assert "Запомнили 1 карточку" in page_of(day(28))
    broken = {"marketplace": "wb", "id": "1", "fetched_at": "2026-12-28T06:30:00Z", "error": "timeout"}
    assert "Не удалось проверить ни одной карточки" in page_of(day(27), broken)
    # 3. цена не прочиталась: сказано, какой она была
    assert "сегодня не прочитано, 27\u00a0декабря, 09:" in page_of(day(27), day(28, unknown={"price": "failed"}))
    # 4. в длинном описании виден изменённый кусок
    assert _changed_part("а " * 20 + "старое", "а " * 20 + "новое") == ("…а а а а старое", "…а а а а новое")
    assert _shown("promotions", [{"kind": "quantity", "discount_percent": 5, "min_quantity": 2}]) == "скидка за количество −5% от 2 шт."
    print("Самопроверка render_report.py: 4 из 4")


def main() -> None:
    if len(sys.argv) < 2:
        return _selfcheck()
    try:
        folder, *ids = sys.argv[1:]
        cut = ids.index("--own") if "--own" in ids else len(ids)
        print(build(Path(folder).expanduser(), frozenset(ids[:cut]), frozenset(ids[cut + 1 :])))
    except ValueError as error:
        sys.exit(str(error))


if __name__ == "__main__":
    main()
