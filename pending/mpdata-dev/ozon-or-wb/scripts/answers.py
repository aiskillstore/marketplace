"""Сохранённые ответы MPData: найти ответ о товаре, достать поле по пути, сверить с ним значение."""

import json
import re
from datetime import date, datetime, timedelta
from pathlib import Path

MOSCOW = timedelta(hours=3)
MONTHS = ("января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря")

TOOL_OF_KIND = {"card": "get_products", "prices": "get_prices", "variants": "get_variants", "reviews": "get_reviews"}

# Цифра внутри слова («XM6») — часть названия, а не число.
NUMBER_RE = re.compile(r"(?<![^\W_])(\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)|\d+)([.,]\d+)?(\s*(?:%|процент)|\s*раза?\b)?")
WORD_RE = re.compile(r"[^\W_]+")
NO_RE = re.compile(r"^\s*(нет|не\b|без|отсутств)", re.IGNORECASE)

# Единица: (величина, во сколько раз больше основной).
UNITS = {
    "мг": ("масса", 0.001), "г": ("масса", 1), "гр": ("масса", 1), "кг": ("масса", 1000),
    "мм": ("длина", 1), "см": ("длина", 10), "м": ("длина", 1000),
    "мл": ("объём", 1), "л": ("объём", 1000),
    "мин": ("время", 1), "ч": ("время", 60), "час": ("время", 60), "часа": ("время", 60), "часов": ("время", 60),
    "мес": ("срок", 1), "месяц": ("срок", 1), "месяца": ("срок", 1), "месяцев": ("срок", 1),
    "год": ("срок", 12), "года": ("срок", 12), "лет": ("срок", 12),
}


def moscow_time(fetched_at):
    """Переводит время ответа MPData в московское."""
    return datetime.fromisoformat(fetched_at[:19]) + MOSCOW


def day(value):
    return f"{value.day} {MONTHS[value.month - 1]}"


def is_delivery_day(cell):
    """Говорит, что значение взято из срока доставки: на странице это всегда день."""
    return str(cell.get("field") or "").startswith("delivery.") and cell["field"] != "delivery.fee"


def is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def numbers(value):
    """Выдаёт числа из текста: само число, что за ним стоит («%» или «раз») и как написано."""
    for whole, fraction, suffix in NUMBER_RE.findall(value):
        number = float(re.sub(r"\s", "", whole) + fraction.replace(",", "."))
        kind = "" if not suffix else "times" if "раз" in suffix else "percent"
        yield number, kind, (whole + fraction + suffix).strip()


def words(value):
    return {w.casefold().replace("ё", "е") for w in WORD_RE.findall(value)}


def resolve(value, path):
    """Возвращает простые значения по пути вида «characteristics.Вес, г» или «delivery.hours»."""
    if isinstance(value, list):
        named = [item["value"] for item in value if isinstance(item, dict) and path and item.get("name") == path]
        return named or [found for item in value for found in resolve(item, path)]
    if not path:
        return [] if value is None or isinstance(value, dict) else [value]
    if not isinstance(value, dict):
        return []
    if path in value:
        return resolve(value[path], "")
    head, _, rest = path.partition(".")
    return resolve(value[head], rest) if rest and head in value else []


def _unit(value):
    known = [w for w in WORD_RE.findall(value.lower()) if w in UNITS]
    return UNITS[known[-1]] if known else None


def _numbers_in(raw, field, unit):
    """Возвращает числа ответа, переведённые в единицу строки."""
    found = [raw] if is_num(raw) else [n for n, _, _ in numbers(str(raw))]
    source, target = _unit(str(raw)) or _unit(field), _unit(unit)
    if source and target:
        return [n * source[1] / target[1] for n in found] if source[0] == target[0] else []
    return found


def matches(value, raws, field="", unit=""):
    """Говорит, следует ли значение со страницы из значений ответа."""
    if isinstance(value, bool):
        return any(raw is value if isinstance(raw, bool) else isinstance(raw, str) and bool(NO_RE.match(raw)) != value for raw in raws)
    if is_num(value):
        return any(abs(n - value) < 0.006 for raw in raws if not isinstance(raw, bool) for n in _numbers_in(raw, field, unit))
    if raws and all(is_num(raw) for raw in raws):
        said = [n for n, _, _ in numbers(value)]
        return bool(said) and all(n in raws for n in said)
    return words(value) <= words(" ".join(map(str, raws)))


class Answers:
    """Ответы MPData одного разговора, прочитанные из папки. Из нескольких ответов о товаре берётся последний."""

    def __init__(self, folder):
        self._saved = []
        for file in Path(folder).glob("*.json"):
            saved = json.loads(file.read_text(encoding="utf-8"))
            self._saved.append((saved["answer"]["meta"]["fetched_at"], file.stat().st_mtime, saved))
        self._saved.sort(key=lambda item: item[:2], reverse=True)

    def _of(self, kind, key):
        """Выдаёт тела ответов и строки товара, новые первыми."""
        market, product_id = key
        for _, _, saved in self._saved:
            if saved["tool"] != TOOL_OF_KIND[kind] or saved["input"].get("marketplace") != market:
                continue
            answer = saved["answer"]
            if kind == "reviews":
                if saved["input"].get("product_id") == product_id:
                    yield answer, answer
            else:
                yield from ((answer, row) for row in answer.get("products", []) if row["id"] == product_id)

    def fields(self, kind, key):
        """Возвращает поля последнего ответа о товаре или None."""
        return next((row for _, row in self._of(kind, key)), None)

    def delivery_day(self, kind, key):
        """Возвращает день первого способа доставки. Часы WB прибавляет ко времени чтения. Срока нет — None."""
        for answer, row in self._of(kind, key):
            way = (row.get("delivery") or [{}])[0]
            if way.get("date"):
                return date.fromisoformat(way["date"])
            if is_num(way.get("hours")):
                return (moscow_time(answer["meta"]["fetched_at"]) + timedelta(hours=way["hours"])).date()
            return None
        return None

    def image_url(self, key):
        """Возвращает адрес главного фото из последнего ответа, где фото прочитаны, или None."""
        for kind in ("card", "prices"):
            for _, row in self._of(kind, key):
                if urls := row.get("image_urls"):
                    return urls[0]
        return None

    def price(self, kind, key, variant=None):
        """Возвращает строку с ценой товара или его варианта и время чтения или None."""
        for answer, row in self._of(kind, key):
            fetched_at = answer["meta"]["fetched_at"]
            if variant is None:
                return row, fetched_at
            for item in row.get("variants", []):
                has_price = "price" in item or "special_price" in item
                if item["variant_id"] == variant and item["id"] == key[1] and has_price:
                    return item, fetched_at
        return None

    def reviews(self, key):
        """Возвращает все прочитанные отзывы о товаре: id отзыва -> отзыв."""
        return {review["id"]: review for answer, _ in self._of("reviews", key) for review in answer.get("reviews", [])}
