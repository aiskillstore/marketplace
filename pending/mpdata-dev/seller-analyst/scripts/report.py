"""Собирает из разбора страницу, которую можно открыть в браузере и переслать.

Числа берёт из расчёта: decompose.py или ozon_sales.py с ключом --save кладёт его
в ~/seller-analyst. Слова приходят строками в stdin, поля описаны в references/report.md:

    report.py wb <<'END'
    было: 9–15 ноября
    стало: 16–22 ноября
    вывод: Плед стали реже заказывать
    коротко: У магазина заказали [на 141 057 ₽ меньше | деньги].
    уверенность: причина не найдена | цена, остаток и реклама прежние
    сделать: Открыть карточку как покупатель
    помогло: Снова 12 корзин на 100 переходов
    END

Страница лежит рядом с расчётом и работает без интернета. Скрипт скачивает только фото товаров,
с адресов картинок Ozon и Wildberries. Рисует страницу page.py.
"""

import argparse
import json
import re
import sys
from datetime import date

from page import MARKETPLACES, MONEY_PROOF, REFERENCE, build_page, collect_proofs, is_own
from photos import embed
from snapshots import FOLDER, calculation_path

# Поля со словами. Списочные можно повторять: каждая строка становится отдельным пунктом.
REQUIRED = ("было", "стало", "вывод", "коротко", "уверенность", "сделать", "помогло")
SINGLE = ("было", "стало", "вывод", "коротко", "помогло", "дело не в", "магазин", "пометка")
LISTS = ("сделать", "не причина", "не проверено")
CAUSE, PHOTO, CONFIDENCE = "причина", "фото", "уверенность"
NOTE, NOT_CAUSE = "пояснение", "дело не в"
TABLE, TABLE_ROW = "таблица", "|"
CONFIDENCE_LEVELS = {
    "высокая": "Уверенность высокая",
    "средняя": "Уверенность средняя",
    "низкая": "Уверенность низкая",
    "причина не найдена": "Причина не найдена",
    "поломки нет": "Поломки не видно",
}
# Об одном и том же продавец читает разными словами: «дешевле» и «цена».
TOPICS = {
    "цена": re.compile(r"\bцен|дешев|дорож", re.IGNORECASE),
    "остаток": re.compile(r"остат|налич|склад|запас", re.IGNORECASE),
    "реклама": re.compile(r"реклам|клик", re.IGNORECASE),
}
NAMED_CAUSE = re.compile(r"причин", re.IGNORECASE)
UNKNOWN_CAUSE = re.compile(r"не (видн|наш|найд|назв|ясн)|неизвестн", re.IGNORECASE)

MIN_CHECKED_MONEY = 10_000
MONEY_TOLERANCE = 0.01
MONEY = re.compile(r"(\d[\d\s\u00a0\u202f]*)\s*₽")
DAILY = re.compile(r"\b(день|дня|дней|сутки)\b", re.IGNORECASE)


# --- Слова ---


def read_words(lines):
    """Разбирает строки «поле: текст». Строки таблицы начинаются с «|» и идут сразу за её названием."""
    words = {name: [] for name in LISTS} | {
        "причины": {},
        "фото": {},
        "пояснения": {},
        "таблицы": [],
    }
    for line in filter(None, map(str.strip, lines)):
        if line.startswith(TABLE_ROW):
            if not words["таблицы"]:
                raise ValueError(f"перед строкой таблицы нужно «{TABLE}: название»: {line}")
            words["таблицы"][-1][1].append(
                [cell.strip() for cell in line.strip(TABLE_ROW).split(TABLE_ROW)]
            )
            continue

        name, _, value = (part.strip() for part in line.partition(":"))
        if name in LISTS:
            words[name].append(value)
        elif name in SINGLE:
            words[name] = value
        elif name == CAUSE:
            product, _, reason = (part.strip() for part in value.rpartition(TABLE_ROW))
            words["причины"][product] = reason
        elif name == PHOTO:
            product, _, url = (part.strip() for part in value.rpartition(TABLE_ROW))
            words["фото"][product] = url
        elif name == CONFIDENCE:
            level, _, reason = (part.strip() for part in value.partition(TABLE_ROW))
            words[CONFIDENCE] = (CONFIDENCE_LEVELS.get(level.lower()), reason)
        elif name == TABLE:
            words["таблицы"].append((value, []))
        elif name == NOTE:
            if not words["таблицы"]:
                raise ValueError(f"перед «{NOTE}» нужна таблица: {line}")
            words["пояснения"][words["таблицы"][-1][0]] = value
        else:
            raise ValueError(f"незнакомое поле: {line}")
    return words


def all_numbers(value):
    """Все числа расчёта на любой глубине."""
    if isinstance(value, dict):
        value = list(value.values())
    if isinstance(value, list):
        return [found for item in value for found in all_numbers(item)]
    return [abs(value)] if isinstance(value, (int, float)) else []


def find_wrong_money(words, calculation):
    """Крупные суммы в выводе, которых нет в расчёте. Суммы за день считает не он."""
    known = all_numbers(calculation)
    wrong = []
    short = REFERENCE.sub(r"\1", words["коротко"])
    for sentence in re.split(r"(?<=[.!?;])\s|\n", f"{words['вывод']}\n{short}"):
        if DAILY.search(sentence):
            continue
        for found in MONEY.findall(sentence):
            value = int(re.sub(r"\s", "", found))
            matches = any(abs(value - other) <= other * MONEY_TOLERANCE for other in known)
            if value >= MIN_CHECKED_MONEY and not matches:
                wrong.append(f"суммы {found.strip()} ₽ нет в расчёте")
    return wrong


def find_wrong_references(words, calculation):
    """Сноски абзаца, которые никуда не ведут, и абзац без сноски на деньги."""
    known = collect_proofs(calculation, words, photos={})
    named = [found[1].strip().lower() for found in REFERENCE.findall(words["коротко"])]
    wrong = [
        f"сноска «{name}»: такого доказательства нет, есть {', '.join(known)}"
        for name in named
        if name not in known
    ]
    if MONEY_PROOF not in named:
        wrong.append(f"в «коротко» нет сноски на деньги: [на 1 000 ₽ меньше | {MONEY_PROOF}]")
    return wrong


def find_contradictions(words):
    """Причина, которую ниже сами же и отвели, и своя цена без объяснения."""
    sentences = re.split(r"(?<=[.!?])\s", REFERENCE.sub(r"\1", words["коротко"]))
    named = [
        each for each in sentences if NAMED_CAUSE.search(each) and not UNKNOWN_CAUSE.search(each)
    ]
    cause = " ".join([*named, *words["причины"].values()])
    wrong = [
        f"причина и «{NOT_CAUSE}» спорят, и там и там {topic}: убери это из «{NOT_CAUSE}»"
        for topic, pattern in TOPICS.items()
        if pattern.search(cause) and pattern.search(words.get(NOT_CAUSE, ""))
    ]
    wrong += [
        f"таблица «{title}»: нужно «{NOTE}», почему ваша цена тут не та, что в кабинете"
        for title, rows in words["таблицы"]
        if title not in words["пояснения"]
        and any(is_own(row[0]) and "₽" in "".join(row) for row in rows)
    ]
    return wrong


def find_errors(words, calculation):
    """Что не так со словами: пропуски, чужие товары и суммы."""
    errors = [f"нет поля «{name}»" for name in REQUIRED if not words.get(name)]
    if errors:
        return errors

    if not all(words[CONFIDENCE]):
        levels = ", ".join(CONFIDENCE_LEVELS)
        errors.append(f"уверенность: одно из «{levels}», потом «|» и почему")

    broken_tables = [
        f"таблица «{title}»: нужны заголовок и строки с одинаковым числом ячеек, от двух"
        for title, rows in words["таблицы"]
        if len(rows) < 2 or len({len(row) for row in rows}) > 1 or len(rows[0]) < 2
    ]

    titles = {row["название"] for row in calculation["кто упал и кто вырос"]}
    errors += [
        f"причина: товара «{name}» нет в расчёте" for name in words["причины"] if name not in titles
    ]
    named = titles | {row[0] for _, rows in words["таблицы"] for row in rows}
    errors += [
        f"фото: «{name}» нет ни в расчёте, ни в таблицах"
        for name in words["фото"]
        if name not in named
    ]
    # С кривой таблицей сноски не проверить: доказательство из неё не собрать.
    errors += broken_tables or find_wrong_references(words, calculation)
    return errors + find_contradictions(words) + find_wrong_money(words, calculation)


# --- Сборка ---


def render(marketplace, calculation, words, embed_photos=embed):
    """Готовая страница: всё внутри одного файла.

    Args:
        embed_photos: превращает адреса фото в строки data: в том же порядке.

    Raises:
        ValueError: слова не сошлись с расчётом, в тексте все причины.
    """
    errors = find_errors(words, calculation)
    if errors:
        raise ValueError("\n- ".join(["слова не сошлись с расчётом:", *errors]))
    pictures = zip(words["фото"], embed_photos(words["фото"].values()), strict=True)
    photos = {name: picture for name, picture in pictures if picture}
    return build_page(marketplace, calculation, words, photos)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("marketplace", choices=list(MARKETPLACES))
    marketplace = parser.parse_args().marketplace

    source = calculation_path(marketplace)
    today = date.today().isoformat()
    calculation = json.loads(source.read_text(encoding="utf-8")) if source.exists() else {}
    if calculation.get("посчитано") != today:
        raise SystemExit("Нет сегодняшнего расчёта: запусти его ещё раз с ключом --save.")

    try:
        page = render(marketplace, calculation, read_words(sys.stdin))
    except ValueError as error:
        raise SystemExit(f"Страница не собрана, {error}") from error
    path = FOLDER / f"otchet-{marketplace}-{today}.html"
    path.write_text(page, encoding="utf-8")
    print(json.dumps({"страница": str(path)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
