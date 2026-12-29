#!/usr/bin/env python3
"""Считает жалобы по прочитанным отзывам, проверяет разбор и собирает страницу отчёта.

    python3 render_report.py                      # самопроверка
    python3 render_report.py data.json <ответы>   # посчитать по записанным ответам
    python3 render_report.py data.json            # ответы не записаны: проверить числа из data.json

<ответы>: папка, куда save_answer.py из навыка mpdata-api записал ответы площадки. В data.json у темы
стоят номера отзывов, а сколько их, из скольких и насколько срочно, считает скрипт.
Рядом появится data.html, а числа допишутся в data.json. Поправили тему: запустите ещё раз.

Схема data.json описана в assets/data.md.
"""
from __future__ import annotations

import json
import re
import sys
import tempfile
from datetime import date
from pathlib import Path

sys.dont_write_bytecode = True  # папка __pycache__ у продавца не нужна
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "mpdata-api" / "scripts"))

from report_page import advice_to_recheck, moscow, plural, refuted_advice, render, safe_links, save, second_action, with_photos, units  # noqa: E402

TEMPLATE = Path(__file__).resolve().parent.parent / "assets" / "report-template.html"

ALLOWED = {
    "priority": {"high", "medium", "low"},
    "status": {"missing", "partial", "present"},
    "effort": {"small", "medium", "large"},
    "trend": {"persistent", "recent", "unknown"},
}
REQUIRED = {
    "meta": {"title", "subtitle", "answer", "lead", "readAt"},
    "read": {"name", "title", "url", "reviewsRead", "lowRead", "questionsRead", "complete"},
    "finding": {"id", "theme", "title", "description", "mentions", "quotes", "steps", "where", *ALLOWED},
}
NUMBERS = ("reviewsRead", "lowRead", "questionsRead", "aboutDelivery", "reviewCount", "rating")

LOW_RATING = 3
REPEATED = 3  # столько плохих отзывов об одном нужно, чтобы это стало выводом
ENOUGH_LOW = 10  # меньше плохих отзывов: данных мало, срочных тем нет
RECENT_DAYS, OLD_DAYS = 30, 60
NOT_ABOUT_PRODUCT = {"about_delivery", "not_this_product"}

FIRST_ROWS = 10  # остальные жалобы и правки лежат под раскрытием
SHORT_NAMES_FROM = 2  # товаров больше: в узкой таблице «Конкурент А» становится «А»
STATUS_TEXT = {"missing": "на карточке об этом ни слова", "partial": "на карточке есть, но незаметно", "present": "на карточке сказано ясно"}
EFFORT_TEXT = {"small": "меньше часа", "medium": "нужны фото или новый текст", "large": "нужно менять сам товар"}
THE_PRODUCT = "сам товар"
CARD_EDIT = re.compile(r"(?:дописать|добавить|указать|написать|предупредить|вынести|поднять|исправить (?:название|описание))\b", re.IGNORECASE)
NO_SUBJECT = re.compile(r"(?:дописать|добавить|написать|вписать|исправить|изменить)(?: (?:в|на) \w+| \w+)?", re.IGNORECASE)
NOT_AT_RIVALS = re.compile(r"(?:такой жалобы|такого|этого) нет|не встретил", re.IGNORECASE)
TREND_TEXT = {"persistent": "Жалуются давно.", "recent": "Жалобы появились недавно.", "unknown": ""}


# --- Счёт по записанным ответам ---


class ProductReviews:
    """Все прочитанные отзывы и вопросы одного товара, без повторов."""

    def __init__(self, item: dict, records: list[dict]) -> None:
        key = (item.get("marketplace"), str(item.get("product_id")))
        own = [r for r in records if (r["marketplace"], str(r["request"].get("product_id"))) == key]
        pages = [r for r in own if r["source"] == "reviews"]
        questions = [r["answer"] for r in own if r["source"] == "questions" and "answer" in r]
        cards = [p for r in records if r["source"] == "cards" and r["marketplace"] == key[0] and "answer" in r for p in r["answer"]["products"]]

        self.item = item
        self.errors = [r["error"] for r in pages if "error" in r]
        self.answers = [r["answer"] for r in pages if "answer" in r]
        self.card = next((p for p in cards if str(p["id"]) == key[1]), {})
        self.questions = len({q["id"] for a in questions for q in a["questions"]}) if questions else None
        self.all = {review["id"]: review for answer in self.answers for review in answer["reviews"]}
        self.worded = {i: r for i, r in self.all.items() if any(r.get(k) for k in ("text", "pros", "cons"))}
        self.low = {i: r for i, r in self.worded.items() if r["rating"] and r["rating"] <= LOW_RATING}

    def find(self, short_id: str) -> str:
        """Полный номер отзыва по его началу."""
        found = [i for i in self.all if i.startswith(short_id)]
        if len(found) != 1:
            raise ValueError(f"отзыв {short_id}: {'таких несколько, допишите номер' if found else 'нет среди прочитанных'}")
        return found[0]

    def complaint(self, short_id: str) -> str:
        """Номер плохого отзыва о товаре."""
        full = self.find(short_id)
        if full not in self.low:
            raise ValueError(f"отзыв {short_id}: оценка {self.all[full]['rating']}, жалобы считаем по оценкам 1–{LOW_RATING} со словами")
        if self.low[full].get("not_in_rating") in NOT_ABOUT_PRODUCT:
            raise ValueError(f"отзыв {short_id}: площадка отметила, что он не о товаре. Место ему в delivery")
        return full

    def quoted(self, short_id: str, text: str) -> dict:
        """Отзыв, из которого взята цитата. Слова должны стоять в нём дословно."""
        review = self.all[self.find(short_id)]
        words = " ".join(" ".join(str(review.get(k) or "") for k in ("text", "pros", "cons")).split()).lower()
        if " ".join(text.split()).lower() not in words:
            raise ValueError(f"цитаты «{text}» нет в отзыве {short_id}")
        return review

    def summary(self, delivery: set[str]) -> dict:
        """Строка read: сколько прочитано и что посчитала площадка."""
        counted = self.answers[-1]["summary"]
        dates = sorted(r["date"] for r in self.low.values() if r.get("date"))
        flagged = {i for i, r in self.low.items() if r.get("not_in_rating") in NOT_ABOUT_PRODUCT}
        return {
            **self.item,
            "title": self.card.get("title") or self.item.get("title", ""),
            "url": self.card.get("url") or self.item.get("url", ""),
            "photo": next(iter(self.card.get("image_urls") or []), self.item.get("photo")),
            "rating": counted.get("rating"),
            "reviewCount": counted.get("family_review_count"),
            "byRating": counted.get("by_rating"),
            "reviewsRead": len(self.worded),
            "lowRead": len(self.low),
            "aboutDelivery": len(flagged | delivery),
            "questionsRead": self.questions,
            "period": [dates[0], dates[-1]] if dates else [],
            "complete": len(self.all) >= (counted.get("family_review_count") or float("inf")),
        }


def count_reviews(data: dict, records: list[dict]) -> tuple[dict, list[str], list[str]]:
    """Ставит числа вместо номеров отзывов. Возвращает разбор, ошибки и заметки: какие отзывы остались без темы."""
    products = {item["name"]: ProductReviews(item, records) for item in data["read"]}
    errors = [f"«{name}»: отзывы не прочитаны ({', '.join(p.errors) or 'их не запрашивали'})" for name, p in products.items() if not p.answers]
    if errors:
        return data, errors, []

    def resolve(where: str, ids_by_name: dict, pick) -> dict[str, set[str]]:
        result = {}
        for name, ids in ids_by_name.items():
            result[name] = set()
            for short_id in ids:
                try:
                    result[name].add(pick(products[name], short_id))
                except KeyError:
                    errors.append(f"{where}: товара «{name}» нет в read")
                except ValueError as error:
                    errors.append(f"{where}, «{name}»: {error}")
        return result

    delivery = resolve("delivery", data.get("delivery") or {}, ProductReviews.find)
    themed: dict[str, set[str]] = {name: set(delivery.get(name, ())) for name in products}
    findings = []
    for finding in data["findings"]:
        where = f"тема «{finding.get('title')}»"
        mentions = resolve(where, finding["reviews"], ProductReviews.complaint)
        for name, ids in mentions.items():
            themed.setdefault(name, set()).update(ids)

        quotes = []
        for quote in finding.get("quotes") or []:
            name = quote.get("name")
            try:
                review = products[name].quoted(quote["review"], quote["text"])
            except (KeyError, ValueError) as error:
                errors.append(f"{where}, цитата: {error}")
                continue
            cite = [name, f"{review['rating']}★", _russian_date(review["date"]), review.get("label")]
            quotes.append({**quote, "cite": ", ".join(filter(None, cite))})

        dates = [products[name].low[i]["date"] for name, ids in mentions.items() for i in ids]
        read_dates = [r["date"] for p in products.values() for r in p.low.values()]
        findings.append({**finding, "mentions": {n: len(ids) for n, ids in mentions.items()}, "quotes": quotes, "trend": _trend(dates, read_dates)})

    read_at = max(a["meta"]["fetched_at"] for p in products.values() for a in p.answers)
    result = {
        **data,
        "meta": {**data["meta"], "readAt": f"{moscow(read_at):%d.%m.%Y, %H:%M}"},
        "read": [p.summary(delivery.get(name, set())) for name, p in products.items()],
        "findings": findings,
    }
    notes = []
    for name, p in products.items():
        left = [i for i, r in p.low.items() if i not in themed[name] and r.get("not_in_rating") not in NOT_ABOUT_PRODUCT]
        if left:
            notes.append(f"«{name}», без темы {len(left)}: {', '.join(i[:10] for i in left)}")
    return result, errors, notes


def _russian_date(value: str) -> str:
    return f"{date.fromisoformat(value):%d.%m.%Y}"


def _trend(mentioned: list[str], read: list[str]) -> str:
    """Давно ли жалуются. Недавно: все за последние 30 дней, а прочитано глубже 60."""
    if not mentioned:
        return "unknown"
    last = max(map(date.fromisoformat, read))
    ages = [(last - date.fromisoformat(d)).days for d in mentioned]
    if max(ages) > OLD_DAYS >= min(ages):
        return "persistent"
    read_deep = (last - min(map(date.fromisoformat, read))).days > OLD_DAYS
    return "recent" if max(ages) <= RECENT_DAYS and read_deep else "unknown"


def priority(finding: dict, read: list[dict]) -> str:
    """Срочность темы. Первый товар в read: тот, который разбираем."""
    own, *neighbours = read
    mine = finding["mentions"].get(own["name"], 0)
    if mine >= REPEATED and own["lowRead"] >= ENOUGH_LOW and finding["status"] != "present":
        return "high"
    theirs = max((finding["mentions"].get(n["name"], 0) for n in neighbours), default=0)
    return "medium" if mine >= 2 or theirs >= REPEATED else "low"


# --- Проверка готового разбора ---


def find_errors(data: dict) -> list[str]:
    """Что не так с разбором: пропуски, неизвестные значения, числа, которые не сходятся."""
    missing = [f"нет раздела {key}" for key in ("meta", "read", "strong", "findings") if not isinstance(data.get(key), dict if key == "meta" else list)]
    if missing or not data["read"]:
        return missing or ["read: нет ни одного товара"]

    errors = [f"meta: нет поля {key}" for key in sorted(REQUIRED["meta"] - data["meta"].keys())]
    for item in data["read"]:
        where = f"read «{item.get('name')}»"
        errors += [f"{where}: нет поля {key}" for key in sorted(REQUIRED["read"] - item.keys())]
        errors += [f"{where}: {key} = {item[key]!r}, а нужно число" for key in NUMBERS if not isinstance(item.get(key), (int, float, type(None)))]
    if errors:
        return errors

    for item in data["read"]:
        where = f"read «{item['name']}»"
        if item["lowRead"] > item["reviewsRead"]:
            errors.append(f"{where}: плохих {item['lowRead']}, а всего прочитано {item['reviewsRead']}")
        if item["complete"] and item.get("reviewCount") and item["reviewsRead"] < item["reviewCount"]:
            errors.append(f"{where}: complete стоит, а прочитано {item['reviewsRead']} из {item['reviewCount']}")

    low = {item["name"]: item["lowRead"] for item in data["read"]}
    seen: set[str] = set()
    for finding in data["findings"]:
        where = f"тема «{finding.get('title')}»"
        absent = sorted(REQUIRED["finding"] - finding.keys())
        if absent:
            errors.append(f"{where}: нет полей {', '.join(absent)}")
            continue

        errors += [f"{where}: {key} = {finding[key]!r}" for key, allowed in ALLOWED.items() if finding[key] not in allowed]
        if finding["id"] in seen:
            errors.append(f"{where}: id {finding['id']} уже занят")
        seen.add(finding["id"])

        for name, count in finding["mentions"].items():
            if name not in low:
                errors.append(f"{where}: товара «{name}» нет в read")
            elif not isinstance(count, int):
                errors.append(f"{where}: «{name}» = {count!r}, а нужно число")
            elif not 0 <= count <= low[name]:
                errors.append(f"{where}: «{name}» {count} из {low[name]} прочитанных плохих")
    return errors or _wrong_counts(data) + second_action(data["meta"]["lead"]) + _bad_advice(data)


def _wrong_counts(data: dict) -> list[str]:
    """«9 из 30» в тексте должно совпадать с посчитанным. Хорошие отзывы по темам не считаются, их только 30."""
    themes = {(f["mentions"].get(i["name"]), i["lowRead"]) for f in data["findings"] for i in data["read"]}
    themes |= {(i.get("aboutDelivery"), i["lowRead"]) for i in data["read"]}
    low_totals = {i["lowRead"] for i in data["read"]}
    good_totals = {i["reviewsRead"] - i["lowRead"] for i in data["read"]} | {i["reviewsRead"] for i in data["read"]} | {len(data["read"])}

    texts = [("meta", f"{data['meta']['answer']} {data['meta']['lead']}")]
    texts += [(f"strong «{s['title']}»", f"{s['title']} {s['text']}") for s in data["strong"]]
    texts += [(f"тема «{f['title']}»", f["description"]) for f in data["findings"]]
    errors = []
    for where, text in texts:
        for part, total in re.findall(r"(\d+) из (\d+)", text):
            pair = (int(part), int(total))
            if pair not in themes and (pair[1] in low_totals - good_totals or pair[1] not in low_totals | good_totals):
                errors.append(f"{where}: «{part} из {total}» не сходится со счётом")
    return errors


def _bad_advice(data: dict) -> list[str]:
    """Советы, которые спорят с жалобой, с местом правки или друг с другом."""
    own, *rivals = data["read"]
    mine = _by_urgency(data["findings"], own)
    errors, heads = [], set()
    for finding in mine:
        where, steps = f"тема «{finding['title']}»", finding["steps"]
        evidence = [finding["description"], *(quote["text"] for quote in finding["quotes"])]
        errors += refuted_advice(where, " ".join(steps), evidence)
        if [place.lower() for place in finding["where"]] == [THE_PRODUCT] and finding["effort"] != "large":
            errors.append(f"{where}: чинить сам товар, а effort = {finding['effort']}. Нужно large")
        if not steps:
            continue
        head = steps[0].partition(": «")[0].strip()
        if NO_SUBJECT.fullmatch(head):
            errors.append(f"{where}: первый шаг «{head}» не говорит, что менять. Назовите предмет: «Указать плотность в начале описания»")
        if head.lower() in heads:
            errors.append(f"{where}: шаг «{head}» уже есть у другой темы, назовите их по-разному")
        if finding["effort"] == "large" and CARD_EDIT.match(head):
            errors.append(f"{where}: дело в товаре, а первый шаг правит карточку. Первым поставьте проверку товара, текст для карточки вторым")
        heads.add(head.lower())

    claims = NOT_AT_RIVALS.search(f"{data['meta']['answer']} {data['meta']['lead']}")
    named = [r["name"] for r in rivals if mine and _count(mine[0], r)]
    if claims and named:
        errors.append(f"meta: сказано «{claims[0]}», а на «{mine[0]['title']}» жалуются и у {', '.join(named)}")
    return errors


def _by_urgency(findings: list[dict], own: dict) -> list[dict]:
    """Жалобы на разбираемый товар: срочные первыми, потом по числу отзывов."""
    return sorted((f for f in findings if _count(f, own)), key=lambda f: (f["priority"] != "high", -_count(f, own)))


def build(data: dict, records: list[dict] | None) -> tuple[dict, list[str]]:
    """Готовый разбор и заметки к нему.

    Raises:
        ValueError: разбор неверный, в тексте все причины.
    """
    errors, notes = [], []
    if records is not None:
        errors = [f"нет раздела {key}" for key in ("meta", "read", "findings") if not data.get(key)]
        errors += [f"тема «{f.get('title')}»: в reviews нужны номера отзывов" for f in data.get("findings") or [] if not isinstance(f.get("reviews"), dict)]
        if not errors:
            data, errors, notes = count_reviews(data, records)
    if not errors and data.get("read"):
        known = all(isinstance(i.get("lowRead"), int) for i in data["read"])
        if known:
            data = {**data, "findings": [_with_priority(f, data["read"]) for f in data.get("findings") or []]}
        errors = find_errors(data)
    if not errors:
        for f in data["findings"]:
            notes += advice_to_recheck(f"«{f['title']}»", " ".join(f["steps"]), [q["text"] for q in f["quotes"]])
    if errors:
        raise ValueError("\n- ".join(["Отчёт не собран, исправьте данные:", *errors]))
    return data, notes


def _with_priority(finding: dict, read: list[dict]) -> dict:
    counted = all(isinstance(v, int) for v in finding.get("mentions", {}).values())
    return {"trend": "unknown", **finding, "priority": priority(finding, read)} if counted and "status" in finding else finding


# --- Страница ---


def page_view(data: dict, folder: Path) -> dict:
    """Данные шаблона: жалобы по порядку, что сделать, сравнение с конкурентами."""
    read = safe_links(with_photos(data["read"], folder))
    own = read[0]
    mine = _by_urgency(data["findings"], own)
    theirs = sorted((f for f in data["findings"] if not _count(f, own) and _most(f, read)), key=lambda f: -_most(f, read))
    rows = [_complaint_row(f, read, max(_count(m, own) for m in mine)) for f in mine]
    if rows:
        rows[0]["open"] = True

    actions = [{"number": n, **_action(f, own)} for n, f in enumerate((f for f in mine if f["steps"]), 1)]
    ready = sum(not row["early"] and bool(row["steps"]) for row in rows)
    return {
        **data["meta"],
        "photo": own["photo"],
        "url": own["url"],
        "first": _first_action(actions, ready, own),
        "top": [{**row, "title_low": row["title"][0].lower() + row["title"][1:]} for row in rows[:1]],
        "strong": data["strong"],
        "based_on": f"Число справа: сколько из {own['lowRead']} прочитанных плохих отзывов говорят об этом. Всего прочитано {plural(own['reviewsRead'], 'отзыв', 'отзыва', 'отзывов')}.",
        "few_reviews": _few_reviews(own),
        "has_own": bool(mine),
        "groups": _split(rows, FIRST_ROWS, "жалоба", "жалобы", "жалоб"),
        "empty_title": "Повторяющихся жалоб нет" if own["lowRead"] else "Плохих отзывов нет",
        "empty_text": f"Прочитано {plural(own['lowRead'], 'плохой отзыв', 'плохих отзыва', 'плохих отзывов')}.",
        "has_actions": bool(actions),
        "actions": _split(actions, min(FIRST_ROWS, max(1, ready)), "правка", "правки", "правок"),
        "has_rivals": len(read) > 1 and bool(data["findings"]),
        "has_theirs": bool(theirs),
        "theirs": [_their_row(f, read) for f in theirs],
        "products": [{**item, "read_text": _read_text(item), "short": _short_name(item, read)} for item in read],
        "shortened": any(_short_name(item, read) != item["name"] for item in read),
        "versus": [{"title": f["title"], "cells": [{"value": _count(f, item)} for item in read]} for f in [*mine, *theirs]],
        "has_strong": bool(data["strong"]),
        "ratings": _rating_rows(read),
    }


def _first_action(actions: list[dict], ready: int, own: dict) -> str:
    """Одно действие для первого экрана. Мало отзывов: об этом говорит отдельная строка."""
    if own["lowRead"] < ENOUGH_LOW or not actions:
        return ""
    return actions[0]["action"] if ready else f"Пока ничего не менять: ни об одном не написали хотя бы {REPEATED} раза."


def _short_name(item: dict, read: list[dict]) -> str:
    return item["name"].removeprefix("Конкурент ") if len(read) > SHORT_NAMES_FROM else item["name"]


def _split(rows: list[dict], first: int, *words: str) -> list[dict]:
    """Первые строки видно сразу, остальные лежат под раскрытием «Ещё 20 жалоб»."""
    groups = [{"more": "", "rows": rows[:first]}, {"more": f"Ещё {plural(len(rows) - first, *words)}", "rows": rows[first:]}]
    return [group for group in groups if group["rows"]]


def _count(finding: dict, item: dict) -> int:
    return finding["mentions"].get(item["name"], 0)


def _most(finding: dict, read: list[dict]) -> int:
    return max(_count(finding, item) for item in read)


def _few_reviews(own: dict) -> str:
    if not 0 < own["lowRead"] < ENOUGH_LOW:
        return ""
    read = plural(own["lowRead"], "плохой отзыв", "плохих отзыва", "плохих отзывов")
    return f"Прочитано только {read}, а для вывода нужно хотя бы {ENOUGH_LOW}. Следите, повторятся ли эти жалобы."


def _verdict(finding: dict, own: dict) -> str:
    """Пора ли чинить. Те же правила, что у срочности в priority()."""
    if own["lowRead"] < ENOUGH_LOW:
        return "Рано, мало отзывов"
    if _count(finding, own) < REPEATED:
        return "Рано, мало жалоб"
    return "Да, сам товар" if finding["status"] == "present" else "Да"


def _complaint_row(finding: dict, read: list[dict], most: int) -> dict:
    own, *rivals = read
    count, verdict = _count(finding, own), _verdict(finding, own)
    early = verdict.startswith("Рано")
    status = finding.get("status_text") or STATUS_TEXT[finding["status"]]
    others = [f"{r['name']}: {_count(finding, r)} из {r['lowRead']}." for r in rivals if _count(finding, r)]
    facts = ["" if early else f"Работа: {EFFORT_TEXT[finding['effort']]}.", TREND_TEXT[finding["trend"]], *others]
    return {
        **finding,
        "status": status[0].upper() + status[1:],
        "count": f"{count} из {own['lowRead']}",
        "width": max(2, round(100 * count / most)),
        **units(count, own["lowRead"]),
        "few": early,
        "early": early,
        "open": False,
        "verdict": verdict,
        **_quotes(finding),
        "facts": " ".join(filter(None, facts)),
    }


def _quotes(finding: dict) -> dict:
    quotes = [{**quote, "text": quote["text"].strip("«»")} for quote in finding["quotes"]]
    return {"has_quotes": bool(quotes), "quotes": quotes}


def _action(finding: dict, own: dict) -> dict:
    """Первый шаг становится заголовком, готовый текст в кавычках уходит под него."""
    first, *rest = finding["steps"]
    action, colon, quote = first.partition(": «")
    how = [f"«{quote}"] if colon else []
    work = "" if _verdict(finding, own).startswith("Рано") else f" Работа: {EFFORT_TEXT[finding['effort']]}."
    return {
        "action": action,
        "why": f"{finding['title']}: {_count(finding, own)} из {own['lowRead']} плохих отзывов",
        "how": [{"text": text} for text in [*how, *rest]],
        "where": f"Где: {', '.join(place[0].lower() + place[1:] for place in finding['where'] if place)}.{work}",
    }


def _their_row(finding: dict, read: list[dict]) -> dict:
    counts = [f"{item['name']}: {_count(finding, item)} из {item['lowRead']}" for item in read if _count(finding, item)]
    return {**finding, "count": ", ".join(counts), **_quotes(finding), "steps": [{"text": step} for step in finding["steps"]]}


def _rating_rows(read: list[dict]) -> list[dict]:
    def share(item: dict, stars: int) -> str:
        counts = item.get("byRating") or {}
        total = sum(counts.values())
        return f"{100 * counts.get(str(stars), 0) / total:.1f}%".replace(".", ",") if total else "—"

    def number(value: float | None) -> str:
        return "—" if value is None else f"{value:,}".replace(",", " ").replace(".", ",")

    rows = [("Рейтинг", lambda i: number(i.get("rating"))), ("Всего отзывов", lambda i: number(i.get("reviewCount")))]
    rows += [(f"Оценка {stars}", lambda i, stars=stars: share(i, stars)) for stars in (5, 4, 3, 2, 1)]
    return [{"title": title, "cells": [{"value": value(item)} for item in read]} for title, value in rows]


def _read_text(item: dict) -> str:
    parts = [
        f"Прочитано {plural(item['reviewsRead'], 'отзыв', 'отзыва', 'отзывов')}{', это все' if item['complete'] else ''}, из них с оценкой 1–3: {item['lowRead']}.",
        "Вопросы не прочитаны." if item["questionsRead"] is None else f"Вопросов: {item['questionsRead']}.",
        f"О доставке {item['aboutDelivery']} из {item['lowRead']} плохих." if item.get("aboutDelivery") else "",
        f"Плохие отзывы с {_russian_date(item['period'][0])} по {_russian_date(item['period'][1])}." if item.get("period") else "",
        item.get("note") or "",
    ]
    return " ".join(filter(None, parts))


def _selfcheck() -> None:
    def review(number: int, rating: int, text: str | None, day: str = "2026-12-20", **rest: object) -> dict:
        return {"id": f"r_{number:04}", "rating": rating, "text": text, "date": day, "label": "бордовый", "not_in_rating": None, **rest}

    low = [review(i, 1, "Окрасил весь белый пододеяльник") for i in range(9)]
    low += [review(9, 2, "Тонкий, просвечивает", "2026-10-01"), review(10, 1, "Курьер потерял", not_in_rating="about_delivery")]
    good = [review(20, 5, "Мягкий"), review(21, 1, None), low[0]]
    page = {"summary": {"rating": 4.5, "family_review_count": 1204, "by_rating": {"1": 78}}, "meta": {"fetched_at": "2026-12-28T06:30:00Z"}}

    def record(source: str, answer: dict | None, **request: object) -> dict:
        body = {"answer": answer} if answer else {"error": "timeout"}
        return {"source": source, "marketplace": "wb", "request": request, **body}

    records = [
        record("cards", {"products": [{"id": "7", "title": "Плед", "url": "https://example.com"}]}, product_ids=["7"]),
        record("reviews", {**page, "reviews": low}, product_id="7"),
        record("reviews", {**page, "reviews": good}, product_id="7"),
        record("questions", {"questions": [{"id": "q_1"}]}, product_id="7"),
    ]
    color = {
        "id": "krasit", "theme": "Стирка", "title": "Красит", "description": "</script>", "status": "missing", "effort": "small",
        "reviews": {"Вы": [f"r_000{i}" for i in range(9)]}, "quotes": [{"name": "Вы", "review": "r_0001", "text": "Окрасил  весь белый"}],
        "steps": ["Указать, как стирать"], "where": ["Описание"],
    }
    thin = {**color, "id": "tonkiy", "title": "Тонкий", "description": "", "reviews": {"Вы": ["r_0009"]}, "quotes": [], "steps": ["Указать плотность"]}
    draft = {
        "meta": {"title": "Плед", "subtitle": "Проба", "answer": "Красит", "lead": "9 из 11 прочитанных плохих"}, "read": [{"name": "Вы", "marketplace": "wb", "product_id": "7"}],
        "strong": [{"title": "Хвалят за мягкость", "text": "С этого начните описание."}], "findings": [color, thin],
    }

    def rejected(data: dict, answers: list[dict] | None, expected: str) -> None:
        try:
            build(data, answers)
        except ValueError as error:
            assert expected in str(error), (expected, str(error))
        else:
            raise AssertionError(f"пропущено: {expected}")

    def with_color(**changed: object) -> dict:
        return {**draft, "findings": [{**color, **changed}, thin]}

    silent = {**draft["meta"], "lead": ""}

    # 1. счёт: повтор на двух страницах и отзыв без слов не считаются, доставка в знаменателе и отдельной строкой
    done, notes = build(draft, records)
    own = done["read"][0]
    assert (own["reviewsRead"], own["lowRead"], own["aboutDelivery"], own["questionsRead"], own["complete"]) == (12, 11, 1, 1, False)
    assert done["findings"][0]["mentions"] == {"Вы": 9} and notes == []
    assert own["reviewCount"] == 1204
    # 2. срочность и давность посчитаны, цитата подписана
    assert [(f["priority"], f["trend"]) for f in done["findings"]] == [("high", "recent"), ("low", "unknown")]
    assert done["findings"][0]["quotes"][0]["cite"] == "Вы, 1★, 20.12.2026, бордовый"
    # 3. один отзыв, названный дважды, это одно упоминание
    assert build(with_color(reviews={"Вы": ["r_0001", "r_0001"]}) | {"meta": silent}, records)[0]["findings"][0]["mentions"] == {"Вы": 1}
    # 4. забытые отзывы названы
    assert "без темы 1: r_0009" in build({**draft, "findings": [color]}, records)[1][0]
    # 5. чужой номер, хорошая оценка, отзыв о доставке, выдуманная цитата, число в тексте
    rejected(with_color(reviews={"Вы": ["r_9999"]}), records, "нет среди прочитанных")
    rejected(with_color(reviews={"Вы": ["r_0020"]}), records, "оценка 5")
    rejected(with_color(reviews={"Вы": ["r_0010"]}), records, "не о товаре")
    rejected(with_color(quotes=[{"name": "Вы", "review": "r_0001", "text": "Ужас"}]), records, "нет в отзыве")
    rejected({**draft, "meta": {**silent, "lead": "8 из 11"}}, records, "не сходится")
    rejected({**draft, "meta": {"title": "Плед", "subtitle": "Проба", "lead": ""}}, records, "нет поля answer")
    # совет спорит с отзывом, с местом правки, с другим советом; у конкурента та же жалоба
    rejected(with_color(description="Красит и при 30°", steps=["Стирать при 30°"]), records, "при 30° не помогло")
    rejected(with_color(effort="large", steps=["Предупредить о стирке"]), records, "дело в товаре")
    rejected(with_color(where=["Сам товар"]), records, "Нужно large")
    rejected(with_color(steps=["Дописать в описание: «Текст»"]), records, "не говорит, что менять")
    rejected({**draft, "findings": [color, {**thin, "steps": color["steps"]}]}, records, "уже есть у другой темы")
    rejected({**draft, "meta": {**silent, "lead": "Ещё проверьте размер"}}, records, "это уже действие")
    both = {**done, "read": [own, {**own, "name": "Ворсунья"}], "findings": [{**done["findings"][0], "mentions": {"Вы": 9, "Ворсунья": 2}}]}
    rejected({**both, "meta": {**done["meta"], "lead": "У конкурентов такой жалобы нет"}}, None, "жалуются и у Ворсунья")
    # 6. отзывы не прочитались
    rejected(draft, [record("reviews", None, product_id="7")], "timeout")
    # 7. плохих отзывов меньше десяти: срочных тем нет
    few = [record("reviews", {**page, "reviews": low[:5]}, product_id="7")]
    small = with_color(reviews={"Вы": ["r_0001", "r_0002", "r_0003"]}) | {"meta": silent}
    assert build({**small, "findings": small["findings"][:1]}, few)[0]["findings"][0]["priority"] == "medium"

    # 8. ответы не записаны: числа из файла проверяются
    def typed(**changed: object) -> dict:
        return {**done, "read": [{**own, **changed}]}

    assert build(done, None)[0] == done
    rejected(typed(lowRead=60), None, "плохих 60, а всего прочитано 12")
    rejected(typed(complete=True), None, "complete стоит")
    rejected(typed(lowRead="11"), None, "нужно число")
    rejected({k: v for k, v in done.items() if k != "meta"}, None, "нет раздела meta")
    rejected({**done, "findings": [{**done["findings"][0], "mentions": {"Вы": 12}}]}, None, "12 из 11")
    rejected({**done, "findings": [done["findings"][0]] * 2}, None, "уже занят")

    # 9. страница: числа из счёта, чужая разметка осталась текстом, первая жалоба раскрыта
    page = render(TEMPLATE, page_view(done, Path(".")))
    assert "9 из 11" in page and "&lt;/script&gt;" in page and "</script>" not in page and "{{" not in page
    assert page.count('<details class="fold" open>') == 1 and "Рано, мало жалоб" in page
    few_page = render(TEMPLATE, page_view(build({**small, "findings": small["findings"][:1]}, few)[0], Path(".")))
    assert "Прочитано только 5 плохих отзывов" in few_page and "Рано, мало отзывов" in few_page
    # 10. жалоб нет; жалуются только у конкурента; тридцать тем не выталкивают остальное
    assert "Повторяющихся жалоб нет" in render(TEMPLATE, page_view({**done, "findings": []}, Path(".")))
    rival = {**done["read"][0], "name": "Конкурент А"}
    theirs = {**done["findings"][0], "mentions": {"Конкурент А": 3}}
    view = page_view({**done, "read": [own, rival], "findings": [theirs]}, Path("."))
    assert not view["has_own"] and view["theirs"][0]["count"] == "Конкурент А: 3 из 11"
    crowd = page_view({**done, "findings": [{**done["findings"][0], "id": str(i)} for i in range(30)]}, Path("."))
    assert [g["more"] for g in crowd["groups"] + crowd["actions"]] == ["", "Ещё 20 жалоб", "", "Ещё 20 правок"]

    # 11. весь путь через файлы: числа встали в data.json, второй запуск даёт то же
    with tempfile.TemporaryDirectory() as tmp:
        source, inbox = Path(tmp) / "data.json", Path(tmp) / "inbox"
        inbox.mkdir()
        source.write_text(json.dumps(draft, ensure_ascii=False), encoding="utf-8")
        for number, r in enumerate(records):
            (inbox / f"{number}.json").write_text(json.dumps(r, ensure_ascii=False), encoding="utf-8")
        for _ in range(2):
            run(source, inbox)
            assert json.loads(source.read_text(encoding="utf-8")) == done and source.with_suffix(".html").exists()
    print("Самопроверка render_report.py: 11 из 11")


def run(source: Path, inbox: Path | None) -> str:
    """Собирает страницу и возвращает, что сказать модели."""
    files = sorted(inbox.glob("*.json")) if inbox else []
    if inbox and not files:
        raise ValueError("В папке нет записанных ответов")
    records = [json.loads(f.read_text(encoding="utf-8")) for f in files] if inbox else None
    data, notes = build(json.loads(source.read_text(encoding="utf-8")), records)

    saved = save(source.with_suffix(".html"), render(TEMPLATE, page_view(data, source.parent)))
    source.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    lines = [saved, "Числа для ответа:"]
    for item in data["read"]:
        delivery = f", из них о доставке {item['aboutDelivery']}" if item.get("aboutDelivery") else ""
        lines.append(f"  {item['name']}: плохих прочитано {item['lowRead']}{delivery}, всего {item['reviewsRead']} из {item.get('reviewCount')}")
    for finding in data["findings"]:
        counts = ", ".join(f"{n['name']} {finding['mentions'].get(n['name'], 0)} из {n['lowRead']}" for n in data["read"])
        lines.append(f"  {finding['title']}: {counts}; {finding['priority']}")
    return "\n".join(lines + notes)


def main() -> None:
    if len(sys.argv) not in (2, 3):
        return _selfcheck()
    source, *inbox = (Path(p).expanduser() for p in sys.argv[1:])
    try:
        print(run(source, inbox[0] if inbox else None))
    except ValueError as error:
        sys.exit(str(error))


if __name__ == "__main__":
    main()
