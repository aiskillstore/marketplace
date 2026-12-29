#!/usr/bin/env python3
"""Проверяет compare.json до того, как из него сделают страницу.

Запуск:  python3 scripts/validate_compare.py compare.json <папка с ответами MPData>

Только стандартная библиотека. Любая ОШИБКА даёт код выхода 1, предупреждения проверку не валят.
Каждое сообщение называет поле и что в нём исправить.

Ограничения и есть суть навыка. Шесть товаров — это уже каталог, а не выбор. Цифра, которой нет в
ответе MPData, — догадка. Цена без времени чтения устарела сразу. Цена «от» относится к другому
размеру. Поля с одинаковым названием на Ozon и Wildberries не всегда значат одно и то же.
"""
import json
import re
import sys
from datetime import date, datetime, timedelta
from itertools import combinations
from pathlib import Path

from answers import (
    NO_RE,
    UNITS,
    Answers,
    day,
    is_delivery_day,
    is_num,
    matches,
    numbers,
    resolve,
    words,
)
from comparison import (
    CARD_PRICE,
    PRICE,
    PRICE_ROWS,
    YOUR_PRICE,
    Comparison,
    bare_name,
    product_key,
)
from photos import is_marketplace_image

FETCHED_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$")
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}$")
KINDS = ("card", "prices", "variants", "reviews", "user")
PRICE_KINDS = ("card", "prices", "variants")
MARKET_OF_CARD = {"partner_banks": "ozon", "wb_wallet": "wb"}
BETTER = ("higher", "lower")
MAX_PRICE_AGE = timedelta(days=1)
MIN_SAME_SIGNS = 2
BUT_RE = re.compile(r"^Но\s")
CARD_CONDITION_RE = re.compile(r"(?<!без )(?<!нет )\b(?:карт(?:а|ы|е|у|ой)\b(?! памяти)|кошел[её]?к\w*)", re.IGNORECASE)

# Поля, по которым нельзя назвать победителя: число есть, а смысл у него разный.
NEVER_RANKED = {
    "stock": "остаток бывает точным, примерным и «не меньше N»",
    "review_count": "на WB это отзывы одного цвета или всех, площадка не говорит. Возьмите summary.family_review_count из отзывов",
    "family_review_count": "много отзывов — ещё не лучше",
}
RANKED_WITHIN_ONE_MARKET = {
    "rating": "возьмите summary.rating из отзывов: там на обеих площадках оценка всех вариантов товара",
    "seller": "Ozon и WB считают оценку продавца по-своему",
    "delivery": "Ozon называет день, а WB часы",
}
PRICE_FIELDS = {"price", "special_price", "old_price", "last_price"}
REVIEW_FIELDS = {"summary", "reviews"}

MODEL_FIELD_RE = re.compile(r"модел|поколени|артикул производител|партномер", re.IGNORECASE)
# Одно такое слово в названии меняет товар: «Лайт» и «Лайт Про».
VERSION_WORDS = {"pro", "про", "max", "макс", "plus", "плюс", "mini", "мини", "lite", "лайт", "ultra", "ультра", "se", "fe", "air", "эйр"}
YES_NO = {"да", "нет", "есть"}
SAME_WORDS_RE = re.compile(r"(?<!не )\b(?:тот|та|то|те|ту|того|той|тех|этот|эти) же\b|(?<!не )\bтак(?:ой|ая|ое|ие) же\b|\bидентичн", re.IGNORECASE)
SUPERLATIVE_RE = re.compile(r"\b\w+(?:ее|ей|ше|же|че) всех\b|(?<!не )\bсам(?:ый|ая|ое|ые|ого|ую|ых)\s+\w+", re.IGNORECASE)
CHEAPEST_RE = re.compile(r"\b(?:дешевле|выгоднее) всех\b|(?<!не )\bсам\w+\s+(?:деш[её]в|выгодн|недорог|низк\w+ цен)", re.IGNORECASE)


def text(value):
    return value.strip() if isinstance(value, str) else ""


def split_groups(shown):
    """«15 256» бывает и одним числом, и двумя: «iPhone 15 256 ГБ». Возвращает части, если они есть."""
    parts = shown.split()
    return {float(part) for part in parts} if len(parts) > 1 and all(part.isdigit() for part in parts) else set()


class KnownNumbers:
    """Числа, которым есть откуда взяться: прочитанные, их разница, доля в процентах и отношение."""

    def __init__(self):
        self._known = {"": set(), "percent": set(), "times": set()}

    def add_text(self, value):
        for number, kind, shown in numbers(value):
            self._known[kind].update({number, *split_groups(shown)})

    def add_comparable(self, values):
        self._known[""].update(round(v, 2) for v in values)
        for a, b in combinations(values, 2):
            low, high = sorted((abs(a), abs(b)))
            self._known[""].add(round(high - low, 2))
            if low > 0:
                self._known["times"].add(round(high / low, 1))
                for share in ((high - low) / low * 100, (high - low) / high * 100):
                    self._known["percent"].update((int(share), round(share)))

    def missing_in(self, value, extra=()):
        """Возвращает числа текста, которых нет ни среди известных, ни в дополнительных значениях."""
        also = {(n, kind) for raw in extra for n, kind, _ in numbers(str(raw))}
        return [shown for number, kind, shown in numbers(value)
                if round(number, 2) not in self._known[kind] and (number, kind) not in also
                and not (split_groups(shown) and split_groups(shown) <= self._known[kind])]


class Checker:
    """Проверяет сравнение по частям и копит ошибки. Смысл проверяется, только когда вид данных верный."""

    def __init__(self, doc, answers):
        self.doc, self.answers = doc, answers
        self.errors, self.warnings = [], []
        self.sources, self.products, self.rows, self.key_of = {}, {}, {}, {}

    def run(self):
        self.check_heading()
        self.check_sources()
        self.check_products()
        self.check_rows()
        self.check_verdict_shape()
        if self.errors:
            return
        self.comparison = Comparison(self.doc["products"], self.doc["rows"], self.doc.get("cards", []))
        self.check_priorities()
        self.check_verdict()
        self.check_twins()
        self.check_written()

    def error(self, message):
        self.errors.append(message)

    def short(self, where, value, cap, required=True):
        if not len(text(value)) <= cap or required and not text(value):
            self.error(f"{where}: {'1' if required else '0'}–{cap} знаков")

    def items(self, holder, field, cap, where=""):
        """Возвращает список из поля. Не список или слишком длинный — ошибка и пустой список."""
        found = holder.get(field, [])
        if not isinstance(found, list) or len(found) > cap:
            self.error(f"{where}{field}: список, не больше {cap}")
            return []
        return found

    def check_heading(self):
        try:
            self.today = date.fromisoformat(text(self.doc.get("date")))
        except ValueError:
            self.today = None
            self.error("date: сегодняшняя дата, ГГГГ-ММ-ДД")
        self.short("title", self.doc.get("title"), 60)
        if not all(c in MARKET_OF_CARD for c in self.items(self.doc, "cards", 2)):
            self.error(f"cards: что есть у покупателя, список из {', '.join(MARKET_OF_CARD)}")
        for field, cap, length in (("assumptions", 3, 160), ("sources_missing", 8, 160), ("ask", 4, 120)):
            for i, line in enumerate(self.items(self.doc, field, cap)):
                self.short(f"{field}[{i}]", line, length)

    def check_sources(self):
        """Сначала источники: на них ссылается всё остальное."""
        for i, s in enumerate(self.items(self.doc, "sources", 20)):
            where = f"sources[{i}]"
            if not isinstance(s, dict) or not ID_RE.match(text(s.get("id"))) or s.get("kind") not in KINDS:
                self.error(f"{where}: объект {{id, title, kind, url}}, id латиницей, kind одно из {', '.join(KINDS)}")
                continue
            if s["id"] in self.sources:
                self.error(f"{where}.id: «{s['id']}» уже есть")
            self.sources[s["id"]] = s
            self.short(f"{where}.title", s.get("title"), 80)
            if s["kind"] == "user":
                continue
            key = product_key(s.get("url"))
            if key is None:
                self.error(f"{where}.url: страница товара на ozon.ru или wildberries.ru, которую прочитали")
            elif self.answers.fields(s["kind"], key) is None:
                self.error(f"{where}: сохранённого ответа MPData о товаре {key[1]} на {key[0]} нет. Прочитайте его или уберите источник")

    def cite(self, where, sid, pid, kinds=KINDS):
        """Возвращает источник, если он подходит этому товару, иначе записывает ошибку и возвращает None."""
        source = self.sources.get(text(sid))
        if source is None:
            self.error(f"{where}: источника «{sid}» нет в sources. Нет источника — нет цифры")
        elif source["kind"] not in kinds:
            self.error(f"{where}: источник «{sid}» вида {source['kind']}, нужен {' или '.join(kinds)}")
        elif source["kind"] != "user" and product_key(source.get("url")) != self.key_of[pid]:
            self.error(f"{where}: источник «{sid}» — страница другого товара")
        else:
            return source
        return None

    def raws(self, source, path):
        """Возвращает значения поля из сохранённого ответа."""
        return resolve(self.answers.fields(source["kind"], product_key(source["url"])) or {}, text(path))

    def check_products(self):
        products = self.items(self.doc, "products", 5)
        if len(products) < 2:
            self.error("products: от 2 до 5. Один сравнивать не с чем, шесть — это каталог")
        for i, p in enumerate(products):
            where = f"products[{i}]"
            if not isinstance(p, dict) or not ID_RE.match(text(p.get("id"))) or product_key(p.get("url")) is None:
                self.error(f"{where}: объект с id латиницей и url товара на ozon.ru или wildberries.ru с артикулом")
                continue
            pid = p["id"]
            if pid in self.products:
                self.error(f"{where}.id: «{pid}» уже есть")
            self.products[pid], self.key_of[pid] = p, product_key(p["url"])
            self.short(f"{where}.name", p.get("name"), 40)
            self.short(f"{where}.tagline", p.get("tagline"), 80, required=False)
            self.check_identity(where, p)
            self.check_photo(where, pid)
            for field in ("pros", "cons"):
                for j, item in enumerate(self.items(p, field, 3, f"{where}.")):
                    self.check_point(f"{where}.{field}[{j}]", item, pid)
            if p.get("price") is None:
                self.short(f"{where}.price_note", p.get("price_note"), 80)
            elif isinstance(p["price"], dict):
                self.check_price(f"{where}.price", p["price"], pid)
            else:
                self.error(f"{where}.price: объект {{amount, card_amount?, card_for?, delivery_fee, as_of, source}} или null")

    def check_identity(self, where, product):
        """Сверяет название и продавца с карточкой."""
        read = [self.answers.fields(kind, self.key_of[product["id"]]) for kind in PRICE_KINDS]
        read = [row for row in read if row]
        if not read:
            return self.error(f"{where}: сохранённого ответа MPData об этом товаре нет. Прочитайте карточку")
        said = " ".join(str(v) for row in read for v in [row["title"], row.get("label"), *(row.get("characteristics") or {}).values()])
        if strange := [shown for n, _, shown in numbers(text(product.get("name"))) if n not in {m for m, _, _ in numbers(said)}]:
            self.error(f"{where}.name: чисел {', '.join(strange)} нет в карточке")
        sellers = {(row.get("seller") or {}).get("name") for row in read}
        if product.get("seller") and product["seller"] not in sellers:
            self.error(f"{where}.seller: в ответе MPData другой продавец: {', '.join(filter(None, sellers)) or 'не указан'}")

    def check_photo(self, where, pid):
        """Адрес фото берётся прямо из ответа MPData. Без фото страница получится, но товар на ней не узнать."""
        url = self.answers.image_url(self.key_of[pid])
        if url is None:
            self.warnings.append(f"{where}: в ответе нет фото. Прочитайте карточку с include: [\"image_urls\"]")
        elif not is_marketplace_image(url):
            self.warnings.append(f"{where}: фото лежит не на адресах Ozon и WB, на страницу оно не попадёт")

    def check_point(self, where, point, pid):
        """Плюс или минус: строка о том, что есть на странице, или пункт с источником."""
        if isinstance(point, str):
            return self.short(where, point, 90)
        if not isinstance(point, dict):
            return self.error(f"{where}: строка или {{text, source, reviews | field}}")
        self.short(f"{where}.text", point.get("text"), 90)
        self.short(f"{where}.instead", point.get("instead"), 140, required=False)
        source = self.cite(f"{where}.source", point.get("source"), pid)
        if source and source["kind"] == "reviews":
            read = self.answers.reviews(self.key_of[pid])
            cited = point.get("reviews")
            if not isinstance(cited, list) or not cited or len(set(cited)) < len(cited):
                self.error(f"{where}.reviews: id отзывов, где об этом сказано, без повторов. Сколько их и из скольких, страница напишет сама")
            elif unread := [r for r in cited if r not in read]:
                self.error(f"{where}.reviews: отзывов {', '.join(map(str, unread))} нет в ответе MPData")
        elif source and source["kind"] != "user" and not self.raws(source, point.get("field")):
            self.error(f"{where}.field: поля «{point.get('field')}» в ответе нет")

    def check_price(self, where, price, pid):
        """Сверяет обе цены, доплаты и время с ответом. Цену для всех и по карте перепутать нельзя."""
        market = self.key_of[pid][0]
        amount, by_card = price.get("amount"), price.get("card_amount")
        if amount is None and by_card is None:
            self.error(f"{where}: нет ни одной цены. Поставьте price: null и причину в price_note")
        if by_card is not None and MARKET_OF_CARD.get(price.get("card_for")) != market:
            self.error(f"{where}.card_for: на {market} это {next(c for c, m in MARKET_OF_CARD.items() if m == market)}")
        if is_num(amount) and is_num(by_card) and by_card > amount:
            self.error(f"{where}: цена по карте выше цены для всех. amount — это price, card_amount — special_price")
        self.short(f"{where}.note", price.get("note"), 60, required=amount is None or price.get("from") is True or "variant" in price)

        source = self.cite(f"{where}.source", price.get("source"), pid, PRICE_KINDS)
        found = source and self.answers.price(source["kind"], self.key_of[pid], price.get("variant"))
        if not found:
            if source:
                self.error(f"{where}.variant: цены варианта «{price.get('variant')}» в ответе нет, нужен variant_id")
            return
        row, fetched_at = found
        if row.get("availability") != "in_stock":
            self.error(f"{where}: товар сейчас не купить ({row.get('availability')}). Поставьте price: null и причину в price_note")
        ways = row.get("delivery") or [{}]
        expected = {
            "amount": row.get("price"), "card_amount": row.get("special_price"),
            "card_for": row.get("special_price_for") if row.get("special_price") else None,
            "delivery_fee": ways[0].get("fee"), "customs_fee": row.get("customs_fee"),
            "from": row.get("price_is_from") or None, "as_of": fetched_at,
        }
        for field, value in expected.items():
            said = (price.get(field) or None) if field == "from" else price.get(field)
            if said != value:
                shown = json.dumps(value, ensure_ascii=False)
                self.error(f"{where}.{field}: на странице {json.dumps(said, ensure_ascii=False)}, в ответе MPData {shown}")
        if FETCHED_RE.match(fetched_at) and self.today:
            read_on = datetime.fromisoformat(fetched_at[:19]).date()
            if abs(self.today - read_on) > MAX_PRICE_AGE:
                self.error(f"{where}.as_of: цена прочитана {read_on}, а сегодня {self.today}. Прочитайте её заново")
        said = [row.get("label"), row.get("cheapest_variant_value"), row.get("min_quantity"), row.get("title")]
        if strange := KnownNumbers().missing_in(text(price.get("note")), filter(None, said)):
            self.error(f"{where}.note: чисел {', '.join(strange)} нет в ответе MPData")

    def check_rows(self):
        rows = self.items(self.doc, "rows", 20)
        if len(rows) < 3:
            self.error("rows: от 3 до 20. Оставьте то, чем товары отличаются и что важно покупателю")
        same = 0
        for i, r in enumerate(rows):
            where = f"rows[{i}]"
            if not isinstance(r, dict) or not isinstance(r.get("values"), dict):
                self.error(f"{where}: объект {{key, label, group, unit?, better?, same?, values}}")
                continue
            key = text(r.get("key"))
            if not ID_RE.match(key) or key in PRICE_ROWS or key in self.rows:
                self.error(f"{where}.key: латиницей, без повторов. {', '.join(PRICE_ROWS)} заняты: строки цен страница строит сама")
            self.rows[key] = r
            self.short(f"{where}.label", r.get("label"), 40)
            self.short(f"{where}.group", r.get("group"), 40)
            self.short(f"{where}.same", r.get("same"), 160, required=False)
            if r.get("better") not in (None, *BETTER):
                self.error(f"{where}.better: higher, lower или уберите")
            if set(r["values"]) != set(self.products):
                self.error(f"{where}.values: по значению на каждый товар: {', '.join(self.products)}. Неизвестно — {{\"v\": null, \"note\": \"в карточке нет\"}}")
                continue
            for pid, cell in r["values"].items():
                self.check_cell(f"{where}.values.{pid}", r, cell, pid)
            known = [c for c in r["values"].values() if isinstance(c, dict) and c.get("v") is not None]
            self.check_meaning(where, r, known)
            same += len(known) == len(self.products) and len({json.dumps(c["v"]) for c in known}) == 1
        if same > 3:
            self.warnings.append(f"{same} строк одинаковы у всех товаров. Уберите те, о которых не спрашивали")

    def check_cell(self, where, row, cell, pid):
        """Сверяет значение с полем сохранённого ответа об этом же товаре."""
        if not isinstance(cell, dict) or "v" not in cell:
            return self.error(f"{where}: объект {{v, field, source, note?}}")
        v = cell["v"]
        self.short(f"{where}.note", cell.get("note"), 120, required=v is None)
        if v is None:
            return None
        if not (is_num(v) or isinstance(v, bool) or 0 < len(text(v)) <= 60):
            self.error(f"{where}.v: число, true/false, текст до 60 знаков или null")
        if row.get("better") and not is_num(v):
            self.error(f"{where}.v: в строке есть better, значит нужны числа или null")
        source = self.cite(f"{where}.source", cell.get("source"), pid)
        if source is None or source["kind"] == "user":
            return None
        raws, unit = self.raws(source, cell.get("field")), text(row.get("unit"))
        if not raws:
            return self.error(f"{where}.field: поля «{cell.get('field')}» в ответе нет. Путь как в ответе: «characteristics.Вес, г», «summary.rating»")
        if "per" in cell:
            return self.check_per_unit(where, cell, source, raws)
        if is_delivery_day(cell):
            return self.check_delivery_day(where, cell, source)
        if not matches(v, raws, cell["field"], unit):
            self.error(f"{where}.v: на странице {json.dumps(v, ensure_ascii=False)} {unit}, в ответе MPData {json.dumps(raws, ensure_ascii=False)}. Возьмите значение оттуда")
        return None

    def check_delivery_day(self, where, cell, source):
        """Срок пишут датой на обеих площадках, иначе «Завтра» и «Через 31 час» не сравнить."""
        expected = self.answers.delivery_day(source["kind"], product_key(source["url"]))
        if expected is None:
            self.error(f"{where}.v: срока первого способа доставки в ответе нет. Поставьте null и причину в note")
        elif cell["v"] != expected.isoformat():
            self.error(f"{where}.v: срок доставки пишите датой, по ответу MPData и московскому времени это {expected}")

    def check_per_unit(self, where, cell, source, raws):
        """Цена за штуку или 100 г: цена товара делится на количество из карточки."""
        per = cell["per"] if isinstance(cell["per"], dict) else {}
        counts = [n for raw in self.raws(source, per.get("field")) for n, _, _ in numbers(str(raw)) if n]
        share = per.get("of", 1)
        if not is_num(cell["v"]) or not is_num(share) or not any(abs(raws[0] / n * share - cell["v"]) <= 0.5 for n in counts):
            self.error(f"{where}.per: {{field, of}}: цена, делённая на число из field и умноженная на of, не даёт {cell['v']}")

    def check_meaning(self, where, row, cells):
        """Не пускает в одну строку поля с разным смыслом."""
        fields = {text(c.get("field")) for c in cells if text(c.get("field"))}
        if len(fields) > 1 and not text(row.get("same")):
            self.error(f"{where}: в строке разные поля ({', '.join(sorted(fields))}). Если смысл один, объясните в same, "
                       "если нет, разведите по разным строкам или уберите")
        bases = {f.split(".")[0] for f in fields}
        if not all("per" in c for c in cells):
            for base in sorted(bases & PRICE_FIELDS):
                self.error(f"{where}: {base} не строка сравнения. Цены страница покажет сама, а зачёркнутую назначает продавец")
        if row.get("better") is None:
            return
        for base in sorted(bases & NEVER_RANKED.keys()):
            self.error(f"{where}.better: уберите, {base} не сравнивают: {NEVER_RANKED[base]}")
        if len({key[0] for key in self.key_of.values()}) > 1:
            for base in sorted(bases & RANKED_WITHIN_ONE_MARKET.keys()):
                self.error(f"{where}.better: уберите, {base} на Ozon и WB не одно и то же: {RANKED_WITHIN_ONE_MARKET[base]}")

    def check_verdict_shape(self):
        v = self.verdict = self.doc.get("verdict")
        if not isinstance(v, dict):
            self.verdict = {}
            return self.error("verdict: обязательно {pick, headline, why, but, because, runner_up?, best_for?}")
        if v.get("pick") not in self.products:
            self.error(f"verdict.pick: товара «{v.get('pick')}» нет")
        elif not self.products[v["pick"]].get("price"):
            self.error("verdict.pick: у этого товара нет цены. Советовать можно только то, что продаётся сейчас")
        self.short("verdict.headline", v.get("headline"), 90)
        self.short("verdict.why", v.get("why"), 160)
        self.short("verdict.but", v.get("but"), 100)
        if text(v.get("but")) and not BUT_RE.match(v["but"]):
            self.error("verdict.but: уступка одной фразой, начинается с «Но»: «Но гул в транспорте слышно»")
        if not 1 <= len(self.items(v, "because", 4, "verdict.")):
            self.error("verdict.because: от 1 до 4 строк, которые решили выбор")
        runner_up = v.get("runner_up")
        if runner_up is not None:
            if not isinstance(runner_up, dict) or runner_up.get("id") not in self.products or runner_up["id"] == v.get("pick"):
                self.error("verdict.runner_up: {id, when}, другой товар, а не тот же самый")
            else:
                self.short("verdict.runner_up.when", runner_up.get("when"), 120)
                self.check_card_condition(runner_up)
        for i, b in enumerate(self.items(v, "best_for", 3, "verdict.")):
            if not isinstance(b, dict) or b.get("id") not in self.products:
                self.error(f"verdict.best_for[{i}]: {{label, id, row}}, id из products")
            else:
                self.short(f"verdict.best_for[{i}].label", b.get("label"), 24)
        for i, pr in enumerate(self.items(self.doc, "priorities", 4)):
            if not isinstance(pr, dict) or not text(pr.get("label")):
                self.error(f"priorities[{i}]: {{label, row}}, подпись словами покупателя")
        for i, twin in enumerate(self.items(self.doc, "twins", 5)):
            if not isinstance(twin, dict) or len(set(twin.get("products", [])) & set(self.products)) != 2 \
                    or not isinstance(twin.get("same"), bool) or not isinstance(twin.get("signs", []), list):
                self.error(f"twins[{i}]: {{products: [id, id], same: true/false, signs: [{{label, fields}}], note?}}")
            elif not twin["same"]:
                self.short(f"twins[{i}].note", twin.get("note"), 120)
        return None

    def check_card_condition(self, runner_up):
        """Условие «если есть карта» обещает цену по карте, значит она и должна стоять в ссылке."""
        price, card = self.products[runner_up["id"]].get("price") or {}, runner_up.get("card")
        if card is not None:
            if price.get("card_amount") is None or card != price.get("card_for"):
                self.error("verdict.runner_up.card: у этого товара нет такой цены по карте. Возьмите card_for из его price или уберите")
        elif price.get("card_for") and price["card_for"] not in self.doc.get("cards", []) and CARD_CONDITION_RE.search(text(runner_up.get("when"))):
            self.error(f"verdict.runner_up.card: условие про карту, поставьте \"card\": \"{price['card_for']}\", тогда в ссылке будет цена по карте")

    def check_row_key(self, where, key):
        """Говорит, есть ли на странице такая строка и можно ли на неё опираться."""
        if key not in [*self.comparison.price_keys(), *self.rows]:
            self.error(f"{where}: строки «{key}» на странице нет")
        elif key in (PRICE, CARD_PRICE) and self.comparison.cards:
            self.error(f"{where}: у покупателя есть карта или кошелёк, его цена в строке «{YOUR_PRICE}»")
        else:
            return True
        return False

    def check_priorities(self):
        for i, pr in enumerate(self.doc.get("priorities", [])):
            self.check_row_key(f"priorities[{i}].row", pr.get("row"))

    def check_verdict(self):
        pick = self.verdict["pick"]
        for key in self.verdict["because"]:
            if self.check_row_key("verdict.because", key) and (won := self.comparison.winners(key)) and pick not in won:
                self.warnings.append(f"verdict.because: по строке «{key}» совет проигрывает. Точно ли это довод за него?")
        labels = set()
        for i, b in enumerate(self.verdict.get("best_for", [])):
            where = f"verdict.best_for[{i}]"
            if b["label"].lower() in labels:
                self.error(f"{where}: подпись «{b['label']}» уже есть")
            labels.add(b["label"].lower())
            if not self.check_row_key(f"{where}.row", b.get("row")):
                continue
            won = self.comparison.winners(b["row"])
            if not won:
                self.error(f"{where}: в строке «{b['row']}» нет победителя: ничья, неизвестное значение, цена «от», разные условия или нет better")
            elif b["id"] not in won:
                self.error(f"{where}: «{b['id']}» не лучший в строке «{b['row']}». Подпись нужно заслужить")
        self.check_superlatives("verdict.headline", self.verdict["headline"], pick)
        for i, p in enumerate(self.doc["products"]):
            self.check_superlatives(f"products[{i}].tagline", text(p.get("tagline")), p["id"])

    def check_superlatives(self, where, line, pid):
        """«Дешевле всех» и «самый лёгкий» должны быть правдой по таблице."""
        if CHEAPEST_RE.search(line) and not any(pid in self.comparison.cheapest(key) for key in self.comparison.price_keys()):
            self.error(f"{where}: «{line}», но этот товар не самый дешёвый ни в одной строке цен")
        elif len(SUPERLATIVE_RE.findall(line)) > len(self.comparison.rows_won(pid)):
            self.error(f"{where}: «{line}», но этот товар лучше всего в {len(self.comparison.rows_won(pid))} строках")

    def check_twins(self):
        """«Тот же товар» можно писать, только если совпали бренд, модель и характеристики."""
        declared = {}
        for i, twin in enumerate(self.doc.get("twins", [])):
            declared[frozenset(twin["products"])] = twin["same"]
            if twin["same"] and (reason := self.why_not_same(twin)):
                self.error(f"twins[{i}]: {reason}. Поставьте same: false и напишите в note, что не сошлось")
        for a, b in combinations(self.products.values(), 2):
            names = [words(bare_name(p)) for p in (a, b)]
            if names[0] == names[1] and frozenset((a["id"], b["id"])) not in declared:
                self.error(f"twins: у «{a['name']}» и «{b['name']}» одно название. Добавьте пару в twins: тот же это товар или похожий")
        if not any(declared.values()):
            for where, line, _ in self.written():
                if found := SAME_WORDS_RE.search(line):
                    self.error(f"{where}: «{found[0]}» — не подтверждено, что товар тот же. Напишите «похожий» или докажите в twins")

    def why_not_same(self, twin):
        """Возвращает, чего не хватает, чтобы назвать два товара одним, или None."""
        pair = twin["products"]
        cards = {pid: self.answers.fields("card", self.key_of[pid]) for pid in pair}
        if None in cards.values():
            return "нужны карточки обоих товаров"
        brands = [words((card.get("brand") or {}).get("name") or "") for card in cards.values()]
        if not brands[0] or brands[0] != brands[1]:
            return "бренд в карточках разный или не указан"
        model = words(bare_name(self.products[pair[0]]))
        if any(not model <= words(f"{card['title']} {card.get('label') or ''}") for card in cards.values()):
            return "модель из name есть не в обоих названиях"
        if len({frozenset(VERSION_WORDS & words(card["title"])) for card in cards.values()}) > 1:
            return "в названиях разные версии модели"
        models = [{words_key(v) for k, v in (card.get("characteristics") or {}).items() if MODEL_FIELD_RE.search(k)} for card in cards.values()]
        if all(models) and not any(a in b or b in a for a in models[0] for b in models[1]):
            return "модель или артикул производителя в карточках разные"
        for row in self.rows.values():
            cells = [row["values"][pid] for pid in pair]
            if all(text(c.get("field")).startswith("characteristics.") for c in cells) and None not in [c["v"] for c in cells] and cells[0]["v"] != cells[1]["v"]:
                return f"в строке «{row['label']}» значения разные"
        proven = 0
        for sign in twin.get("signs", []):
            raws = [resolve(cards[pid], (sign.get("fields") or {}).get(pid, "")) for pid in pair]
            if not all(raws) or not same_value(raws, [sign["fields"][pid] for pid in pair]):
                return f"признак «{sign.get('label')}» в карточках не совпал"
            proven += 1
        if proven < MIN_SAME_SIGNS:
            return f"нужно хотя бы {MIN_SAME_SIGNS} совпавшие характеристики в signs"
        return None

    def written(self):
        """Выдаёт всё, что написала модель: где, текст и значения, из которых могли взяться числа."""
        v = self.verdict
        yield "verdict.headline", v["headline"], ()
        yield "verdict.why", v["why"], ()
        yield "verdict.but", v["but"], ()
        yield "verdict.runner_up.when", (v.get("runner_up") or {}).get("when", ""), ()
        for i, b in enumerate(v.get("best_for", [])):
            yield f"verdict.best_for[{i}].label", b["label"], ()
        for i, twin in enumerate(self.doc.get("twins", [])):
            fields = [self.answers.fields("card", self.key_of[pid]) or {} for pid in twin["products"]]
            yield f"twins[{i}].note", text(twin.get("note")), [r for f in fields for r in resolve(list((f.get("characteristics") or {}).values()), "")]
        for i, p in enumerate(self.doc["products"]):
            yield f"products[{i}].tagline", text(p.get("tagline")), ()
            yield f"products[{i}].price_note", text(p.get("price_note")), ()
            for field in ("pros", "cons"):
                for j, point in enumerate(p.get(field, [])):
                    where = f"products[{i}].{field}[{j}]"
                    if isinstance(point, str):
                        yield where, point, ()
                        continue
                    yield where, point["text"], self.point_values(point, p["id"])
                    yield f"{where}.instead", text(point.get("instead")), ()
        for i, r in enumerate(self.doc["rows"]):
            for pid, c in r["values"].items():
                source = self.sources.get(c.get("source"))
                raws = self.raws(source, c.get("field")) if source and source["kind"] != "user" else ()
                yield f"rows[{i}].values.{pid}.note", text(c.get("note")), raws

    def point_values(self, point, pid):
        source = self.sources[point["source"]]
        if source["kind"] == "reviews":
            read = self.answers.reviews(self.key_of[pid])
            return [read[r].get(part) or "" for r in point["reviews"] for part in ("text", "pros", "cons")]
        return self.raws(source, point.get("field")) if source["kind"] != "user" else [point["text"]]

    def check_written(self):
        """Текст пишет модель, поэтому и в нём каждая цифра должна быть с этой же страницы."""
        known = KnownNumbers()
        for told in [self.doc["title"], *self.doc.get("assumptions", []), *(pr["label"] for pr in self.doc.get("priorities", []))]:
            known.add_text(told)
        amounts = []
        for pid, p in self.products.items():
            known.add_text(p["name"])
            if price := p.get("price"):
                fees = (price.get("delivery_fee") or 0) + (price.get("customs_fee") or 0)
                amounts += [a + extra for a in (price.get("amount"), price.get("card_amount")) if a for extra in {0, fees}]
                known.add_text(text(price.get("note")))
                known.add_comparable([f for f in (price.get("delivery_fee"), price.get("customs_fee")) if f])
            if any(isinstance(point, dict) and "reviews" in point for point in [*p.get("pros", []), *p.get("cons", [])]):
                known.add_text(str(len(self.answers.reviews(self.key_of[pid]))))
        known.add_comparable(amounts)
        for r in self.rows.values():
            values = [c["v"] for c in r["values"].values() if c["v"] is not None]
            known.add_comparable(list(filter(is_num, values)))
            for cell in filter(lambda c: c["v"] is not None, r["values"].values()):
                v = cell["v"]
                known.add_text(day(date.fromisoformat(v)) if is_delivery_day(cell) else f"{v}%" if r.get("unit") == "%" else text(v))
        for where, line, extra in self.written():
            if missing := known.missing_in(line, extra):
                self.error(f"{where}: чисел {', '.join(missing)} нет ни в ценах, ни в строках. Нет источника — нет цифры: "
                           "добавьте строку, уберите число или укажите в пункте source и field")


def words_key(value):
    return "".join(ch for ch in str(value).casefold() if ch.isalnum())


def is_quantity(value):
    """Число с единицей или без. «WH-1000» — артикул: у двух артикулов общее число ничего не доказывает."""
    return bool(list(numbers(value))) and all(w.isdigit() or w in UNITS for w in words(value))


def same_value(raws, fields):
    """Говорит, одно ли значение в двух карточках: «250» в поле «Вес, г» и «0,25 кг» — одно."""
    first, second = str(raws[0][0]), str(raws[1][0])
    if is_quantity(first) and is_quantity(second):
        return all(matches(number, raws[1], fields[1], f"{fields[0]} {first}") for number, _, _ in numbers(first))
    if YES_NO & words(first) and YES_NO & words(second):
        return bool(NO_RE.match(first)) == bool(NO_RE.match(second))
    first, second = words_key(first), words_key(second)
    return first in second or second in first


def main(path, answers_dir):
    try:
        doc = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"ОШИБКА: не читается {path}: {exc}")
        return 1
    if not isinstance(doc, dict):
        print("ОШИБКА: compare.json должен быть объектом JSON")
        return 1

    checker = Checker(doc, Answers(answers_dir))
    checker.run()
    for w in checker.warnings:
        print("ПРЕДУПРЕЖДЕНИЕ:", w)
    for e in checker.errors:
        print("ОШИБКА:", e)
    if checker.errors:
        print(f"Ошибок: {len(checker.errors)}. Исправьте compare.json и запустите проверку снова.")
        return 1
    print(f"Цифры сошлись с ответами MPData: товаров {len(checker.products)}, строк {len(checker.rows)}, источников {len(checker.sources)}.")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("Запуск: python3 scripts/validate_compare.py compare.json <папка с ответами MPData>")
        raise SystemExit(2)
    raise SystemExit(main(*sys.argv[1:]))
