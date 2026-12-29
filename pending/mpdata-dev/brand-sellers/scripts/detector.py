#!/usr/bin/env python3
"""Находит, кто продаёт ваш бренд без вашего ведома и кто дешевле минимальной цены.

    python3 detector.py                                  # самопроверка
    python3 detector.py check brand.json <ответы>        # сверить и сказать, что ещё прочитать
    python3 detector.py save brand.json <ответы>         # то же и сохранить доказательства, один раз в конце
    python3 detector.py report brand.json [--day 2026-12-28]
    python3 detector.py verify brand.json                # не меняли ли файлы доказательств

<ответы>: папка, куда save_answer.py из навыка mpdata-api записал ответы площадки, или отдельные файлы
того же вида. Набранные руками файлы check сверит, а save не примет: доказательство это ответ,
который записала программа.

brand.json описан в assets/brand-template.json. Рядом с ним save дописывает violations.csv и кладёт
ответы в evidence/. Готовые файлы не меняются никогда.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
import tempfile
from collections import defaultdict
from dataclasses import dataclass, field, replace
from enum import Enum
from pathlib import Path

VIOLATIONS_FILE = "violations.csv"
EVIDENCE_DIR = "evidence"
SUMS_FILE = "SHA256SUMS"  # формат команды shasum -c
RECORDED_BY = "save_answer.py"
IN_STOCK = "in_stock"
NEW = "new"
CONDITIONS = {"marked_down": "уценка", "used": "б/у", "refurbished": "восстановленный", "resale": "продаёт частное лицо"}
CONDITION_WORDS = {
    "уцен": "уценка", "б/у": "б/у", "бывш": "б/у", "восстановл": "восстановленный", "refurb": "восстановленный", "витринн": "уценка",
}
LIST_NOT_READ = "список продавцов не прочитан"
FIELDS = [
    "Проверено", "Площадка", "Товар", "Название товара", "Что не так", "Продавец", "Юрлицо", "Номер продавца", "ИНН", "ОГРН",
    "Номер предложения", "Название предложения", "Состояние", "Цена для всех", "Минимальная цена", "Ниже на, ₽", "Ниже на, %",
    "Ссылка", "Откуда продавец", "Откуда цена", "Файл", "SHA-256", "Файл с ценой",
]


class Source(Enum):
    """Откуда взято предложение или цена."""

    OFFERS = "другие продавцы карточки"
    SEARCH = "товары бренда"
    CARD = "карточка предложения"
    PRICES = "цены по номерам"


class Identity(Enum):
    """Тот ли это продавец. Решают номер магазина, ИНН и ОГРН, имя только подсказывает."""

    CONFIRMED = "реквизиты совпали"
    DIFFERENT = "назван как ваш, реквизиты другие"
    UNVERIFIED = "назван как ваш, реквизиты не сверены"
    UNLISTED = "нет в вашем списке"


CERTAINTY = [Identity.UNLISTED, Identity.UNVERIFIED, Identity.DIFFERENT, Identity.CONFIRMED]
BELOW_MIN = "ниже минимальной цены"


@dataclass(frozen=True)
class KnownSeller:
    """Ваш магазин или разрешённый продавец из brand.json."""

    name: str = ""
    legal_name: str = ""
    wb_id: str = ""
    ozon_id: str = ""
    inn: str = ""
    ogrn: str = ""


@dataclass
class BrandInfo:
    """Настройки бренда из brand.json."""

    brand_name: str
    min_price: float | None = None
    own_sellers: list[KnownSeller] = field(default_factory=list)
    authorized_sellers: list[KnownSeller] = field(default_factory=list)
    products: list[dict] = field(default_factory=list)
    brand_ids: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class Offer:
    """Одно предложение продавца."""

    offer_id: str
    marketplace: str
    title: str
    url: str
    available: bool
    price: float | None
    special_price: float | None
    condition: str
    seller_id: str
    seller_name: str
    legal_name: str
    inn: str
    ogrn: str
    source: Source
    price_source: Source
    file: Path
    price_file: Path


# --- Кто продаёт ---


def name_key(value: str) -> str:
    """Имя без кавычек, «ё» и формы: «ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ "Партнёр"» и «ООО Партнер» равны."""
    text = re.sub(r"[«»\"'“”„.,]", " ", value.lower().replace("ё", "е"))
    text = " ".join(text.split())
    person = re.match(r"(?:индивидуальный предприниматель|ип)\s+(.+)", text)
    if person:
        surname, *names = person[1].split()
        return " ".join(["ип", surname, *(name[0] for name in names)])
    return re.sub(r"^(?:общество с ограниченной ответственностью|(?:публичное )?акционерное общество|ооо|оао|пао|ао)\s+", "", text)


def identify(offer: Offer, known: list[KnownSeller]) -> tuple[Identity, list[str]]:
    """Есть ли продавец в списке. Второе значение: какие реквизиты не совпали."""
    names = {name_key(n) for n in (offer.seller_name, offer.legal_name) if n}
    result, differs = Identity.UNLISTED, []
    for seller in known:
        listed_id = seller.wb_id if offer.marketplace == "wb" else seller.ozon_id
        pairs = {"номер магазина": (listed_id, offer.seller_id), "ИНН": (seller.inn, offer.inn), "ОГРН": (seller.ogrn, offer.ogrn)}
        compared = {label: pair for label, pair in pairs.items() if all(pair)}
        if any(listed == found for listed, found in compared.values()):
            return Identity.CONFIRMED, []
        if names & {name_key(n) for n in (seller.name, seller.legal_name) if n} and result is not Identity.DIFFERENT:
            result, differs = (Identity.DIFFERENT, list(compared)) if compared else (Identity.UNVERIFIED, [])
    return result, differs


# --- Чтение ответов ---


def load_brand(path: Path) -> BrandInfo:
    raw = json.loads(path.read_text(encoding="utf-8"))

    def sellers(key: str) -> list[KnownSeller]:
        rows = [{"name": row} if isinstance(row, str) else row for row in raw.get(key) or []]
        return [KnownSeller(**{k: str(v) for k, v in row.items() if k in KnownSeller.__dataclass_fields__ and v}) for row in rows]

    return BrandInfo(
        brand_name=raw["brand_name"],
        min_price=raw.get("min_price"),
        own_sellers=sellers("own_sellers"),
        authorized_sellers=sellers("authorized_sellers"),
        products=raw.get("products") or [],
        brand_ids={k: str(v) for k, v in (raw.get("brand_ids") or {}).items() if v},
    )


def load_records(paths: list[Path]) -> dict[Path, dict]:
    """Ответы по порядку вызовов."""
    files = [f for path in paths for f in (sorted(path.glob("*.json")) if path.is_dir() else [path])]
    return {f: json.loads(f.read_text(encoding="utf-8")) for f in files}


def _checked_at(record: dict) -> str:
    return ((record.get("answer") or {}).get("meta") or {}).get("fetched_at") or record["saved_at"]


def _condition(row: dict) -> str:
    named = row.get("condition")
    if named:
        return "" if named == NEW else CONDITIONS.get(named, named)
    title = (row.get("title") or "").lower()
    return next((label for word, label in CONDITION_WORDS.items() if word in title), "")


def _is_brand_list(record: dict) -> bool:
    return record["source"] == "search" and bool(record["request"].get("brand_ids"))


def _is_ours(record: dict, brand: BrandInfo) -> bool:
    """В том же разговоре могли смотреть и другой бренд."""
    number = brand.brand_ids.get(record["marketplace"])
    return number is None or number in map(str, record["request"]["brand_ids"])


def parse_offers(record: dict, file: Path, source: Source) -> list[Offer]:
    offers = []
    for row in (record.get("answer") or {}).get("products") or []:
        seller = row.get("seller") or {}
        offers.append(
            Offer(
                offer_id=str(row["id"]), marketplace=record["marketplace"], title=row.get("title") or "", url=row.get("url") or "",
                available=row.get("availability", IN_STOCK) == IN_STOCK, price=row.get("price"), special_price=row.get("special_price"),
                condition=_condition(row), seller_id=str(seller.get("id") or ""), seller_name=seller.get("name") or "",
                legal_name=seller.get("legal_name") or "", inn=str(seller.get("inn") or ""), ogrn=str(seller.get("ogrn") or ""),
                source=source, price_source=source, file=file, price_file=file,
            )
        )
    return offers


class Answers:
    """Все ответы одной проверки: списки продавцов, карточки предложений и реквизиты."""

    def __init__(self, records: dict[Path, dict]) -> None:
        self.records = records
        self._details: dict[tuple[str, str], Offer] = {}
        self._sellers: dict[tuple[str, str], dict] = {}
        for file, record in records.items():
            if record["source"] in ("prices", "cards"):
                for row in parse_offers(record, file, Source.CARD if record["source"] == "cards" else Source.PRICES):
                    earlier = self._details.get((row.marketplace, row.offer_id))
                    if earlier is None or row.price is not None or earlier.price is None:
                        self._details[(row.marketplace, row.offer_id)] = row
            if record["source"] == "sellers":
                for seller in (record.get("answer") or {}).get("sellers") or []:
                    self._sellers[(record["marketplace"], str(seller["id"]))] = seller

    def complete(self, offer: Offer) -> Offer:
        """Дописывает цену из карточки и реквизиты, если их нет в самом списке. Прочитанного не меняет."""
        detail = self._details.get((offer.marketplace, offer.offer_id))
        if detail:
            offer = replace(
                offer,
                title=offer.title or detail.title,
                condition=offer.condition or detail.condition,
                seller_id=offer.seller_id or detail.seller_id,
                seller_name=offer.seller_name or detail.seller_name,
                available=offer.available and detail.available,
            )
            if offer.price is None and detail.price is not None:
                offer = replace(offer, price=detail.price, price_source=detail.source, price_file=detail.file)
        seller = self._sellers.get((offer.marketplace, offer.seller_id), {})
        return replace(
            offer,
            legal_name=offer.legal_name or seller.get("legal_name") or "",
            inn=offer.inn or str(seller.get("inn") or ""),
            ogrn=offer.ogrn or str(seller.get("ogrn") or ""),
        )

    def has_requisites(self, offer: Offer) -> bool:
        return bool(offer.inn or offer.ogrn) or (offer.marketplace, offer.seller_id) in self._sellers

    def pages(self, source: str, marketplace: str, product_id: str | None = None) -> dict[Path, dict]:
        """Страницы одного списка."""
        return {
            f: r
            for f, r in self.records.items()
            if r["source"] == source
            and r["marketplace"] == marketplace
            and (_is_brand_list(r) if product_id is None else str(r["request"].get("product_id")) == product_id)
        }


def same_product(title: str, product: dict) -> bool:
    """Название подходит под слова include и exclude. Нет названия (так на Ozon): считаем, что подходит."""
    if not title:
        return True
    lowered = title.lower().replace("ё", "е")
    has = [w.lower().replace("ё", "е") in lowered for w in product.get("include") or []]
    return all(has) and not any(w.lower().replace("ё", "е") in lowered for w in product.get("exclude") or [])


# --- Проверка ---


def _violation(offer: Offer, kind: str, min_price: float | None, note: str = "") -> dict:
    row = {
        "kind": kind, "seller": offer.seller_name or "продавец не прочитан", "seller_id": offer.seller_id, "legal_name": offer.legal_name,
        "inn": offer.inn, "ogrn": offer.ogrn, "offer_id": offer.offer_id, "title": offer.title, "condition": offer.condition,
        "price": offer.price, "special_price": offer.special_price, "url": offer.url, "seller_from": offer.source.value,
        "price_from": offer.price_source.value if offer.price is not None else "", "_file": offer.file, "_price_file": offer.price_file,
    }
    if note:
        row["note"] = note
    if kind == BELOW_MIN:
        below = min_price - offer.price
        row |= {"min_price": min_price, "below_by": round(below, 2), "below_pct": round(100 * below / min_price, 1)}
    return row


def _judge(brand: BrandInfo, answers: Answers, offers: list[Offer], min_price_of) -> dict:
    """Раскладывает предложения: кто не из списка, кто дешевле минимальной, что ещё прочитать."""
    not_in_list, below, read_cards, read_sellers = [], [], [], []
    for offer in offers:
        min_price = min_price_of(offer)
        own, own_differs = identify(offer, brand.own_sellers)
        if own is Identity.CONFIRMED:
            continue
        allowed, allowed_differs = identify(offer, brand.authorized_sellers)
        identity, differs = max((own, own_differs), (allowed, allowed_differs), key=lambda pair: CERTAINTY.index(pair[0]))

        may_be_below = min_price is not None and offer.available and (offer.price is not None or offer.special_price is None or offer.special_price < min_price)
        if may_be_below and offer.price is None:
            read_cards.append(offer.offer_id)
        if may_be_below and offer.price is not None and offer.price < min_price:
            note = "" if identity in (Identity.CONFIRMED, Identity.UNLISTED) else identity.value
            below.append(_violation(offer, BELOW_MIN, min_price, note))

        if identity is not Identity.CONFIRMED:
            not_in_list.append(_violation(offer, identity.value, min_price, f"не совпали: {', '.join(differs)}" if differs else ""))
            if not offer.seller_id and offer.offer_id not in read_cards and (may_be_below or identity is Identity.UNVERIFIED):
                read_cards.append(offer.offer_id)
            if offer.seller_id and not answers.has_requisites(offer):
                read_sellers.append(offer.seller_id)
    return {
        "not_in_list": not_in_list,
        "below_min_price": sorted(below, key=lambda v: -v["below_pct"]),
        "read_cards": read_cards,
        # Сначала те, кто дешевле минимальной: их реквизиты нужнее.
        "read_sellers": sorted(dict.fromkeys(read_sellers), key=lambda number: number not in {v["seller_id"] for v in below}),
    }


def check(brand: BrandInfo, records: dict[Path, dict]) -> list[dict]:
    """Итог по каждой карточке из brand.json и отдельно по товарам бренда."""
    records = {f: r for f, r in records.items() if not _is_brand_list(r) or _is_ours(r, brand)}
    answers = Answers(records)
    result = []

    for product in brand.products:
        marketplace, product_id = product["marketplace"], str(product["id"])
        pages = answers.pages("offers", marketplace, product_id)
        read = {f: r for f, r in pages.items() if "answer" in r}
        head = {"where": Source.OFFERS.value, "marketplace": marketplace, "product_id": product_id, "label": product.get("label", "")}
        if not read:
            last = list(pages.items())[-1:]
            result.append(head | {
                "status": "не прочитано" if pages else "список не запрашивали",
                "error": last[0][1]["error"] if last else None, "_failed": last[0] if last else None,
            })
            continue

        rows = {o.offer_id: o for f, r in read.items() for o in parse_offers(r, f, Source.OFFERS) if o.offer_id != product_id}
        offers = [answers.complete(o) for o in rows.values()]
        min_price = product.get("min_price", brand.min_price)
        result.append(head | {
            "status": "прочитано", "checked_at": _checked_at(list(read.values())[-1]), "offers": len(offers),
            "list_complete": any(r["answer"].get("products_complete") for r in read.values()), "min_price": min_price,
            "other_product": [{"id": o.offer_id, "title": o.title} for o in offers if not same_product(o.title, product)],
            **_judge(brand, answers, [o for o in offers if same_product(o.title, product)], lambda _: min_price),
        })

    for marketplace in ("wb", "ozon"):
        read = {f: r for f, r in answers.pages("search", marketplace).items() if "answer" in r}
        if not read:
            continue
        # Ваши карточки и предложения, уже разобранные в списках продавцов, второй раз не считаем.
        known = {str(p["id"]) for p in brand.products if p["marketplace"] == marketplace}
        for product_id in list(known):
            for f, r in answers.pages("offers", marketplace, product_id).items():
                known |= {o.offer_id for o in parse_offers(r, f, Source.OFFERS)}
        rows = {o.offer_id: o for f, r in read.items() for o in parse_offers(r, f, Source.SEARCH)}
        offers = [answers.complete(o) for o in rows.values() if o.offer_id not in known]
        followed = [p for p in brand.products if p["marketplace"] == marketplace and p.get("include")]

        def min_price_of(offer: Offer) -> float | None:
            match = next((p for p in followed if offer.title and same_product(offer.title, p)), {})
            return match.get("min_price", brand.min_price)

        judged = _judge(brand, answers, offers, min_price_of)
        # Продавца в списке бренда на Ozon не видно. Дочитываем только то, что может быть дешевле минимальной.
        judged["not_in_list"] = [v for v in judged["not_in_list"] if v["seller_id"] or v["legal_name"]]
        result.append({
            "where": Source.SEARCH.value, "marketplace": marketplace, "status": "прочитано", "offers": len(offers),
            "checked_at": _checked_at(list(read.values())[-1]),
            "list_complete": any(r["answer"].get("products_complete") for r in read.values()), **judged,
        })
    return result


# --- Доказательства ---


def keep_evidence(folder: Path, record: dict, raw: bytes) -> tuple[str, str]:
    """Кладёт ответ в evidence/<день>/ и возвращает путь от папки бренда и SHA-256. Готовый файл не перезаписывает."""
    at = _checked_at(record)
    about = record["request"].get("product_id") or ("brand" if _is_brand_list(record) else "list")
    stem = f"{record['marketplace']}_{record['source']}_{about}_{at[11:19].replace(':', '')}"
    day = folder / EVIDENCE_DIR / at[:10]
    day.mkdir(parents=True, exist_ok=True)

    number, path = 1, day / f"{stem}.json"
    while path.exists() and path.read_bytes() != raw:
        number += 1
        path = day / f"{stem}_{number}.json"
    name, digest = path.relative_to(folder).as_posix(), hashlib.sha256(raw).hexdigest()
    if not path.exists():
        path.write_bytes(raw)
        with (folder / EVIDENCE_DIR / SUMS_FILE).open("a", encoding="utf-8") as f:
            f.write(f"{digest}  {name}\n")
    return name, digest


def read_violations(folder: Path) -> list[dict]:
    path = folder / VIOLATIONS_FILE
    if not path.exists():
        return []
    with path.open(newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f, delimiter=";"))


def _cell(value: object) -> object:
    """Имя вида «=ССЫЛКА(…)» Excel выполнил бы как формулу."""
    return f"'{value}" if isinstance(value, str) and value[:1] in ("=", "+", "-", "@") else value


def append_violations(folder: Path, rows: list[dict]) -> None:
    """Дописывает строки. Разделитель «;» и метка UTF-8 нужны русскому Excel."""
    path = folder / VIOLATIONS_FILE
    is_new = not path.exists()
    with path.open("a", newline="", encoding="utf-8-sig" if is_new else "utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS, delimiter=";", restval="")
        if is_new:
            writer.writeheader()
        writer.writerows({key: _cell(value) for key, value in row.items()} for row in rows)


def save(folder: Path, records: dict[Path, dict], result: list[dict]) -> int:
    """Сохраняет ответы и дописывает журнал. Возвращает число новых строк."""
    typed = [f.name for f, r in records.items() if r.get("recorded_by") != RECORDED_BY]
    if typed:
        raise ValueError(f"Доказательств нет: {', '.join(typed)} набраны, а не записаны программой. Сверить их можно командой check")

    kept = {f: keep_evidence(folder, r, f.read_bytes()) for f, r in records.items()}
    rows = []
    for part in result:
        base = {"Площадка": part["marketplace"], "Откуда продавец": part["where"]}
        if part.get("_failed"):
            file, record = part["_failed"]
            rows.append(base | {
                "Проверено": record["saved_at"], "Товар": part["product_id"], "Название товара": part["label"],
                "Что не так": LIST_NOT_READ, "Файл": kept[file][0], "SHA-256": kept[file][1],
            })
        for v in part.get("not_in_list", []) + part.get("below_min_price", []):
            price_file = kept[v["_price_file"]][0] if v["price"] is not None and v["_price_file"] != v["_file"] else ""
            rows.append(base | {
                "Проверено": part["checked_at"], "Товар": part.get("product_id", v["offer_id"]), "Название товара": part.get("label", ""),
                "Что не так": v["kind"], "Продавец": v["seller"], "Юрлицо": v["legal_name"], "Номер продавца": v["seller_id"],
                "ИНН": v["inn"], "ОГРН": v["ogrn"], "Номер предложения": v["offer_id"], "Название предложения": v["title"],
                "Состояние": v["condition"], "Цена для всех": "" if v["price"] is None else v["price"],
                "Минимальная цена": v.get("min_price", ""), "Ниже на, ₽": v.get("below_by", ""), "Ниже на, %": v.get("below_pct", ""),
                "Ссылка": v["url"], "Откуда цена": v["price_from"], "Файл": kept[v["_file"]][0], "SHA-256": kept[v["_file"]][1],
                "Файл с ценой": price_file,
            })

    # Повторный запуск на тех же ответах не удваивает строки.
    key = ("Проверено", "Площадка", "Товар", "Номер предложения", "Что не так")
    seen = {tuple(r[k] for k in key) for r in read_violations(folder)}
    fresh = [r for r in rows if tuple(str(r.get(k, "")) for k in key) not in seen]
    append_violations(folder, fresh)
    return len(fresh)


def report(folder: Path, day: str | None = None) -> str:
    """Записи за день по продавцам и те, кто попадается не в первый день."""
    rows = read_violations(folder)
    if not rows:
        return "Записей пока нет."

    day = day or max(r["Проверено"][:10] for r in rows)
    not_read = [r for r in rows if r["Что не так"] == LIST_NOT_READ and r["Проверено"].startswith(day)]
    names, by_seller, days = {}, defaultdict(list), defaultdict(set)
    for r in rows:
        if r["Что не так"] == LIST_NOT_READ:
            continue
        seller = r["ОГРН"] or r["ИНН"] or r["Номер продавца"] or r["Юрлицо"] or r["Продавец"]
        names[seller] = r["Продавец"]
        days[(seller, r["Площадка"], r["Товар"], r["Что не так"])].add(r["Проверено"][:10])
        if r["Проверено"].startswith(day):
            by_seller[seller].append(r)

    lines = [f"За {day}: продавцов {len(by_seller)}, записей {sum(map(len, by_seller.values()))}"]
    lines += [f"Не прочитано: {r['Площадка']} {r['Товар']}, {LIST_NOT_READ}" for r in not_read]
    for seller, found in sorted(by_seller.items(), key=lambda item: -len(item[1])):
        lines.append(f"\n{names[seller]}")
        for r in found:
            price = f": {r['Цена для всех']} ₽ при минимальной {r['Минимальная цена']} ₽ (−{r['Ниже на, %']}%)" if r["Ниже на, %"] else ""
            condition = f", {r['Состояние']}" if r["Состояние"] else ""
            lines.append(f"  {r['Площадка']} {r['Товар']}, {r['Что не так']}{price}{condition}")
            lines.append(f"    {r['Проверено']}, {r['Файл']}")

    repeated = {key: found for key, found in days.items() if len(found) > 1}
    if repeated:
        lines.append("\nНе в первый раз:")
        for (seller, marketplace, product, kind), found in sorted(repeated.items(), key=lambda item: -len(item[1])):
            lines.append(f"  {names[seller]}, {marketplace} {product}, {kind}: дней {len(found)}, последний {max(found)}")
    return "\n".join(lines)


def verify(folder: Path) -> tuple[int, list[str]]:
    """Сколько файлов доказательств проверено и какие изменены или пропали."""
    sums = folder / EVIDENCE_DIR / SUMS_FILE
    lines = sums.read_text(encoding="utf-8").splitlines() if sums.exists() else []
    expected = {name: digest for digest, name in (line.split("  ", 1) for line in lines)}
    broken = [
        name
        for name, digest in expected.items()
        if not (folder / name).exists() or hashlib.sha256((folder / name).read_bytes()).hexdigest() != digest
    ]
    return len(expected), broken


def printable(result: list[dict]) -> list[dict]:
    """Итог без внутренних ссылок на файлы."""

    def clean(row: dict) -> dict:
        return {k: [clean(v) if isinstance(v, dict) else v for v in value] if isinstance(value, list) else value for k, value in row.items() if not k.startswith("_")}

    return [clean(part) for part in result]


# --- Самопроверка ---


class _TestShop:
    """Папка с ответами одной проверки и настройками бренда."""

    def __init__(self, root: Path, brand: dict) -> None:
        self.folder, self.answers = root / "brand", root / "answers"
        self.folder.mkdir()
        self.answers.mkdir()
        self.brand_file = self.folder / "brand.json"
        self.brand_file.write_text(json.dumps(brand, ensure_ascii=False), encoding="utf-8")
        self.count = 0

    def add(self, source: str, answer: dict | str, day: int = 27, marketplace: str = "wb", **request: object) -> Path:
        self.count += 1
        at = f"2026-12-{day}T09:00:00Z"
        record = {"recorded_by": RECORDED_BY, "saved_at": at, "source": source, "marketplace": marketplace, "request": request}
        record |= {"error": answer} if isinstance(answer, str) else {"answer": {**answer, "meta": {"fetched_at": at}}}
        path = self.answers / f"{self.count:03}.json"
        path.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
        return path

    def check(self) -> list[dict]:
        return check(load_brand(self.brand_file), load_records([self.answers]))

    def save(self) -> list[dict]:
        records = load_records([self.answers])
        result = check(load_brand(self.brand_file), records)
        save(self.folder, records, result)
        return result

    def clear(self) -> None:
        for path in self.answers.glob("*.json"):
            path.unlink()


def _selfcheck() -> None:
    def offer(number: int, seller: dict, title: str = "Плед Пример 150х200", **rest: object) -> dict:
        return {"id": str(number), "title": title, "availability": IN_STOCK, "seller": seller, **rest}

    brand = {
        "brand_name": "Пример", "min_price": 1500,
        "own_sellers": [{"name": "Клетёнка", "wb_id": "10", "inn": "7700000001"}],
        "authorized_sellers": [{"name": "Партнёр", "wb_id": "20", "ogrn": "1200"}, {"name": "ИП Иванов И. И.", "inn": "500100"}],
        "products": [{"marketplace": "wb", "id": "1", "label": "Плед", "exclude": ["чехол"]}], "brand_ids": {"wb": 5},
    }

    def sellers(part: dict, key: str) -> list[tuple[str, str]]:
        return [(v["seller"], v["kind"]) for v in part[key]]

    # 1. имя без «ё», кавычек и формы, полная форма и инициалы
    assert name_key("Клетенка") == name_key("«Клетёнка»")
    assert name_key("ООО «Партнёр Плюс»") == name_key('ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ "ПАРТНЕР ПЛЮС"')
    assert name_key("ИП Иванов И. И.") == name_key("Индивидуальный предприниматель Иванов Иван Иванович") != name_key("ИП Иванов П. И.")

    with tempfile.TemporaryDirectory() as tmp:
        shop = _TestShop(Path(tmp), brand)
        shop.add("offers", {"products_complete": True, "products": [
            offer(1, {"id": "10", "name": "Клетёнка"}, price=900),
            offer(2, {"id": "20", "name": "Партнёр"}, price=1300),
            offer(3, {"id": "30", "name": "Чужой"}, price=990),
            offer(4, {"id": "40", "name": "Клетенка"}, price=890),
            offer(5, {"id": "50", "name": "Иванов", "legal_name": "ИП Иванов Иван Иванович"}, price=1700),
            offer(6, {"id": "60", "name": "Кончился"}, price=500) | {"availability": "sold_out"},
            offer(7, {"id": "70", "name": "Без цены"}),
            offer(8, {"id": "20", "name": "Партнёр"}, special_price=1400),
            offer(9, {"id": "90", "name": "=HYPERLINK(1)"}, price=1200, condition="marked_down"),
            offer(10, {"id": "95", "name": "Другой товар"}, title="Чехол для пледа Пример", price=100),
        ]}, product_id="1")
        part = shop.check()[0]
        # 2. свой магазин узнан по номеру, чужой с тем же именем назван отдельно
        assert ("Клетенка", Identity.DIFFERENT.value) in sellers(part, "not_in_list")
        assert "Партнёр" not in [name for name, _ in sellers(part, "not_in_list")]
        # 3. имя совпало, а реквизитов нет: не сверено, просим прочитать
        assert ("Иванов", Identity.UNVERIFIED.value) in sellers(part, "not_in_list") and "50" in part["read_sellers"]
        # 4. дешевле минимальной: и чужой с вашим именем, но не свой и не проданный
        assert [v["offer_id"] for v in part["below_min_price"]] == ["4", "3", "9", "2"]
        assert part["below_min_price"][0]["note"] == Identity.DIFFERENT.value
        # 5. цены нет совсем или видна только по карте: просим дочитать, и у разрешённого тоже
        assert part["read_cards"] == ["7", "8"]
        # 6. уценка отмечена, чужой товар отложен
        assert part["below_min_price"][2]["condition"] == "уценка" and [o["id"] for o in part["other_product"]] == ["10"]

        # 7. реквизиты прочитаны: ИП с другим ИНН это другой продавец
        shop.add("sellers", {"sellers": [{"id": "50", "inn": "999", "legal_name": "ИП Иванов Иван Иванович"}]}, seller_ids=["50"])
        assert ("Иванов", Identity.DIFFERENT.value) in sellers(shop.check()[0], "not_in_list")

        # 8. цена дочитана из карточки: список не тронут, источник цены назван, verify проходит
        shop.save()
        assert verify(shop.folder) == (2, [])
        before = {p: p.read_bytes() for p in shop.folder.rglob("*.json")}
        shop.add("cards", {"products": [offer(7, {}, price=1550), offer(8, {}, price=1450)]}, product_ids=["7", "8"])
        part = shop.save()[0]
        assert part["read_cards"] == [] and ("8", Source.CARD.value) in [(v["offer_id"], v["price_from"]) for v in part["below_min_price"]]
        assert all(p.read_bytes() == raw for p, raw in before.items()) and verify(shop.folder)[1] == []
        # 9. повторный запуск на тех же ответах строк не удваивает
        rows = len(read_violations(shop.folder))
        shop.save()
        assert len(read_violations(shop.folder)) == rows
        # 10. формула в имени продавца обезврежена
        assert any(r["Продавец"] == "'=HYPERLINK(1)" for r in read_violations(shop.folder))

        # 11. второй день виден как повтор
        shop.clear()
        shop.add("offers", {"products_complete": True, "products": [offer(3, {"id": "30", "name": "Чужой"}, price=990)]}, day=28, product_id="1")
        shop.save()
        text = report(shop.folder)
        assert "За 2026-12-28" in text and "Чужой, wb 1, ниже минимальной цены: дней 2" in text, text

        # 12. список не открылся: продавцов из товаров бренда к карточке не приписываем
        shop.clear()
        shop.add("offers", "timeout", day=29, product_id="1")
        shop.add("search", {"products": [offer(1, {}, price=900), offer(3, {"id": "30", "name": "Чужой"}, price=990)]}, day=29, brand_ids=["5"])
        shop.add("search", {"products": [offer(77, {"id": "31", "name": "Чужой бренд"}, price=1)]}, day=29, brand_ids=["6"])
        card, brand_list = shop.save()
        assert (card["status"], card["error"]) == ("не прочитано", "timeout")
        assert brand_list["where"] == Source.SEARCH.value and [v["offer_id"] for v in brand_list["below_min_price"]] == ["3"]
        saved = [r for r in read_violations(shop.folder) if r["Проверено"].startswith("2026-12-29")]
        assert [(r["Товар"], r["Что не так"]) for r in saved][0] == ("1", LIST_NOT_READ)
        assert {r["Откуда продавец"] for r in saved if r["Товар"] == "3"} == {Source.SEARCH.value}
        assert "Не прочитано: wb 1" in report(shop.folder) and verify(shop.folder)[1] == []

        # 13. набранный руками ответ сверить можно, сохранить нельзя
        path = shop.add("offers", {"products": []}, day=30, product_id="1")
        path.write_text(path.read_text(encoding="utf-8").replace(RECORDED_BY, ""), encoding="utf-8")
        assert shop.check()[0]["status"] == "прочитано"
        try:
            shop.save()
        except ValueError as error:
            assert path.name in str(error)
        else:
            raise AssertionError("набранный ответ сохранён как доказательство")

        # 14. правка файла доказательств видна
        name = read_violations(shop.folder)[0]["Файл"]
        (shop.folder / name).write_text("{}", encoding="utf-8")
        assert verify(shop.folder)[1] == [name]

    print("Самопроверка detector.py: 14 из 14")


def main() -> None:
    parser = argparse.ArgumentParser(description="Кто продаёт ваш бренд на Ozon и Wildberries.")
    commands = parser.add_subparsers(dest="command")
    for name in ("check", "save", "report", "verify"):
        command = commands.add_parser(name)
        command.add_argument("brand", type=Path)
        if name in ("check", "save"):
            command.add_argument("answers", type=Path, nargs="+")
        if name == "report":
            command.add_argument("--day")
    args = parser.parse_args()

    if args.command in ("check", "save"):
        records = load_records(args.answers)
        if not records:
            sys.exit("В папке нет записанных ответов")
        result = check(load_brand(args.brand), records)
        if args.command == "save":
            try:
                added = save(args.brand.parent, records, result)
            except ValueError as error:
                sys.exit(str(error))
            for file in records:
                file.unlink()
            print(f"Новых строк в {VIOLATIONS_FILE}: {added}")
        print(json.dumps(printable(result), ensure_ascii=False, indent=2))
    elif args.command == "report":
        print(report(args.brand.parent, args.day))
    elif args.command == "verify":
        total, broken = verify(args.brand.parent)
        for name in broken:
            print(f"Изменён или пропал: {name}")
        print(f"Проверено файлов: {total}, в порядке: {total - len(broken)}")
        sys.exit(bool(broken))
    else:
        _selfcheck()


if __name__ == "__main__":
    main()
