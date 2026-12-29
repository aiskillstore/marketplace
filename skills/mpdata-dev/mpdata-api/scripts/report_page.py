#!/usr/bin/env python3
"""Собирает страницу отчёта из шаблона: общий вид, фото и текст внутри одного файла, без сети и скриптов.

    python3 report_page.py    # самопроверка

Нужен навыкам review-complaints, search-place, card-compare, card-roast и card-watch: каждый готовит
свои данные в render_report.py и отдаёт их сюда. В шаблоне:

    {{поле}}                 значение, разметка в нём экранируется
    {{#поле}}…{{/поле}}      повторить для каждой строки списка, показать один раз, если поле не пусто
    {{^поле}}…{{/поле}}      показать, если поля нет или оно пусто
"""
from __future__ import annotations

import html
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

from photos import embed

ASSETS = Path(__file__).resolve().parent.parent / "assets"
STYLE_MARK = "/* общий вид */"
MOSCOW = timezone(timedelta(hours=3))
MONTHS = "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split()
NBSP = "\u00a0"
NO_BREAK = "\u2060"

_TAG = re.compile(r"\{\{([#^/]?)(\w+)\}\}")
_SPACE_AFTER_NUMBER = re.compile(r"(?<=\d)[ \u202f](?=\d{3}(?!\d)|₽|(?:янв|февр|мар|апр|ма[йя]|июн|июл|авг|сент|окт|нояб|дек|час|отзыв|дн|день))")
_SHORT_WORD = re.compile(r"(?<![\w-])([а-яё]) (?=\S)", re.IGNORECASE)  # «а», «в», «и» не висят в конце строки
_RATING = re.compile(r"(оцен\w+) (?=\d)", re.IGNORECASE)  # «оценка 1»
_DEGREES = re.compile(r"(\d+) ?(?:°|градус)")
_DID_NOT_HELP = re.compile(r"вс[её] равно|не помог|не прош|не выветр", re.IGNORECASE)
_ONCE = re.compile(r"перв(?:ую|ая|ой) стирк\w*|перв(?:ый|ые) раз\w*", re.IGNORECASE)
_LONG_WORD = re.compile(r"[а-яё]{6,}")
_FIRST_STEP = re.compile(r"\b(?:сначала|первым делом|проверьте|повторите|измерьте|исправьте|посмотрите)\b", re.IGNORECASE)
UNITS_FIT = 30  # клеток в одной строке
ROOT = 6  # букв хватает, чтобы узнать слово в другом падеже
_AFTER_DASH = re.compile(r"(?<=\d[-–])(?=[\dа-яё])")  # «7-го» и «1–3» не рвутся между строками


def fill(template: str, view: dict) -> str:
    """Подставляет значения в шаблон. Скобки внутри самих значений остаются текстом."""
    text, _ = _fill_block(template, 0, [view], None)
    return text


def _fill_block(template: str, start: int, scopes: list[dict], name: str | None) -> tuple[str, int]:
    """Заполняет шаблон от start до закрывающей метки name. Возвращает текст и место после метки."""
    parts, at = [], start
    while tag := _TAG.search(template, at):
        parts.append(template[at : tag.start()])
        kind, key = tag.groups()
        at = tag.end()
        if kind == "/":
            if key != name:
                raise ValueError(f"В шаблоне закрыт раздел {key}, а открыт {name}")
            return "".join(parts), at

        value = next((scope[key] for scope in reversed(scopes) if key in scope), None)
        if not kind:
            parts.append(_text(value))
            continue
        rows = value if isinstance(value, list) else [value] if value else []
        if kind == "^":
            rows = [] if rows else [None]
        end = _skip(template, at, key)
        parts += [_fill_block(template, at, [*scopes, row] if isinstance(row, dict) else scopes, key)[0] for row in rows]
        at = end
    if name:
        raise ValueError(f"В шаблоне не закрыт раздел {name}")
    return "".join([*parts, template[at:]]), len(template)


def _skip(template: str, at: int, name: str) -> int:
    """Место сразу после метки, которая закрывает раздел name."""
    depth = 1
    for tag in _TAG.finditer(template, at):
        if tag[2] == name and tag[1]:
            depth += -1 if tag[1] == "/" else 1
            if not depth:
                return tag.end()
    raise ValueError(f"В шаблоне не закрыт раздел {name}")


def _text(value: object) -> str:
    if value is None:
        return ""
    text = str(value)
    if not text.startswith(("https://", "data:")):
        text = _AFTER_DASH.sub(NO_BREAK, _SPACE_AFTER_NUMBER.sub(NBSP, text))
        text = _RATING.sub(rf"\1{NBSP}", text)
        text = _SHORT_WORD.sub(rf"\1{NBSP}", text)
    return html.escape(text)


def render(template: Path, view: dict) -> str:
    """Готовая страница: шаблон с общим видом и данными."""
    style = "".join((ASSETS / name).read_text(encoding="utf-8") for name in ("fonts.css", "report.css"))
    return fill(template.read_text(encoding="utf-8").replace(STYLE_MARK, style), view)


def save(page: Path, text: str) -> str:
    """Записывает страницу и возвращает, что о ней сказать модели."""
    page.write_text(text, encoding="utf-8")
    empty = text.count('<div class="photo"></div>')
    missing = f" Мест без фото: {empty}, картинка не нашлась или не открылась." if empty else ""
    return f"{page}\nФото и шрифт внутри файла, страница открывается без интернета.{missing}"


def with_photos(rows: list[dict], folder: Path) -> list[dict]:
    """Те же строки, где в photo вместо адреса лежит сама картинка. Не открылась: None, на странице будет заглушка."""
    pictures = embed([row.get("photo") for row in rows], folder)
    return [{**row, "photo": picture} for row, picture in zip(rows, pictures)]


def safe_links(rows: list[dict]) -> list[dict]:
    """Те же строки, где в url остались только адреса https: чужой текст не станет командой в ссылке."""
    return [{**row, "url": row["url"] if str(row.get("url") or "").startswith("https://") else None} for row in rows]


def russian_day(at: datetime) -> str:
    """28 декабря"""
    return f"{at.day} {MONTHS[at.month - 1]}"


def moscow(utc: str) -> datetime:
    """Время ответа площадки по Москве."""
    return datetime.strptime(utc[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc).astimezone(MOSCOW)


def plural(number: int, one: str, few: str, many: str) -> str:
    """«1 отзыв», «3 отзыва», «30 отзывов»"""
    tens, ones = number % 100, number % 10
    word = many if 11 <= tens <= 14 else one if ones == 1 else few if 2 <= ones <= 4 else many
    return f"{number} {word}"


def units(on: int, total: int) -> dict:
    """Клетки «9 из 30»: одна клетка это один отзыв или одно место. Не помещаются: шаблон рисует полосу."""
    return {"has_units": 0 < total <= UNITS_FIT, "units": [{"on": n < on} for n in range(total)] if total <= UNITS_FIT else []}


def second_action(lead: str) -> list[str]:
    """Действие на первом экране одно, и его ставит скрипт. Во вводной второго быть не должно."""
    found = _FIRST_STEP.search(lead)
    return [f"lead: «{found[0]}» это уже действие. Во вводной только факты: первое действие страница покажет сама"] if found else []


def refuted_advice(where: str, advice: str, evidence: list[str]) -> list[str]:
    """Совет, который покупатель уже выполнил, и не помогло. evidence: цитаты и описание жалобы по одной."""
    errors = []
    for quote in evidence:
        same = sorted(set(_DEGREES.findall(advice)) & set(_DEGREES.findall(quote)))
        errors += [f"{where}: советуете {degree}°, а в отзыве при {degree}° не помогло: «{quote}»" for degree in same]
        if _DID_NOT_HELP.search(quote) and _ONCE.search(advice) and _roots(advice) & _roots(quote):
            errors.append(f"{where}: советуете «{_ONCE.search(advice)[0]}», а покупателю не помогло и несколько раз: «{quote}»")
    return errors


def advice_to_recheck(where: str, advice: str, evidence: list[str]) -> list[str]:
    """Совет о том же, что покупателю уже не помогло: обещать результат нельзя."""
    return [
        f"{where}: проверьте совет. Покупателю похожее не помогло: «{quote}». Предупредить можно, обещать результат нельзя"
        for quote in evidence if _DID_NOT_HELP.search(quote) and _roots(advice) & _roots(quote)
    ]


def _roots(text: str) -> set[str]:
    return {word[:ROOT] for word in _LONG_WORD.findall(text.lower())}


def missing_fields(where: str, row: object, needed: set[str]) -> list[str]:
    """Каких обязательных полей нет в строке данных."""
    if not isinstance(row, dict):
        return [f"{where}: нужен объект с полями {', '.join(sorted(needed))}"]
    return [f"{where}: нет поля {key}" for key in sorted(needed - row.keys())]


def _selfcheck() -> None:
    row = {"name": "<b>Плед</b> {{name}}", "price": "1 590 ₽", "tags": []}
    # 1. разметка и скобки в данных остаются текстом, пробел в цене неразрывный
    assert fill("{{name}}|{{price}}|{{none}}", row) == f"&lt;b&gt;Плед&lt;/b&gt; {{{{name}}}}|1{NBSP}590{NBSP}₽|"
    assert fill("{{url}} {{place}}", {"url": "https://www.ozon.ru/product/pled-2-180/", "place": "7-го"}) == f"https://www.ozon.ru/product/pled-2-180/ 7-{NO_BREAK}го"
    assert fill("{{t}}", {"t": "бельё, а карточка"}) == f"бельё, а{NBSP}карточка" and fill("{{t}}", {"t": "29 часов"}) == f"29{NBSP}часов"
    # 2. списки, вложенные разделы с тем же именем, внешнее поле внутри строки
    rows = {"unit": "₽", "rows": [{"n": 1, "rows": [{"n": 2}]}, {"n": 3, "rows": []}]}
    assert fill("{{#rows}}[{{n}}{{unit}}{{#rows}}<{{n}}>{{/rows}}{{^rows}}-{{/rows}}]{{/rows}}", rows) == "[1₽<2>][3₽-]"
    # 3. ошибка в шаблоне видна сразу
    for broken in ("{{#a}}", "{{/a}}", "{{#a}}{{/b}}"):
        try:
            fill(broken, {"a": True})
        except ValueError:
            continue
        raise AssertionError(broken)
    # 4. картинки только с площадок, ссылки только https
    foreign = [{"photo": "https://example.com/a.jpg"}, {"photo": "http://127.0.0.1/a.jpg"}, {"photo": "нет.jpg"}, {}]
    assert [r["photo"] for r in with_photos(foreign, Path("."))] == [None] * 4
    assert [r["url"] for r in safe_links([{"url": "javascript:alert(1)"}, {"url": "https://www.ozon.ru/"}])] == [None, "https://www.ozon.ru/"]
    # 5. второе действие во вводной и совет, который уже не помог
    assert second_action("Ещё проверьте размер") and not second_action("Вы стоите в рекламе")
    assert refuted_advice("А", "Стирка при 30°", ["красит на 30 градусах"]) and not refuted_advice("А", "при 40°", ["при 30°"])
    tried = ["Стирала отдельно три раза, вода всё равно красная"]
    assert "первую стирку" in refuted_advice("А", "первую стирку делайте отдельно", tried)[0]
    assert refuted_advice("А", "Может окрасить, стирайте отдельно", tried) == [] and advice_to_recheck("А", "стирайте отдельно", tried)
    assert advice_to_recheck("А", "Снимите бордовый плед", ["Бордовый красивый"]) == []
    print("Самопроверка report_page.py: 5 из 5")


if __name__ == "__main__":
    _selfcheck()
