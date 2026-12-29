"""Рисует страницу-отчёт из расчёта и слов: что случилось, чем доказано, что сделать.

Сверху вывод и нить: она рвётся и падает, если заказали меньше. Под абзацем доказательства с теми же
номерами, что у сносок. Вид лежит в assets/report.css, нить в assets/thread.svg.
"""

import re
from datetime import date
from html import escape
from pathlib import Path

from decompose import MIN_PAST_UNITS, MIN_PRODUCT_LOSS_PERCENT, SUPPLY_DAYS, find_cause
from snapshots import OZON, WILDBERRIES

ASSETS = Path(__file__).resolve().parent.parent / "assets"
MARKETPLACES = {WILDBERRIES: "Wildberries", OZON: "Ozon"}

# На что может ссылаться сноска. Кроме них, на любую таблицу из слов, по её названию.
MONEY_PROOF, RATES_PROOF, CANCELS_PROOF = "деньги", "показатели", "отмены"
REFERENCE = re.compile(r"\[([^\[\]|]+)\|([^\[\]|]+)\]")

NO_NUMBER = "—"
PRECISE_BELOW = 10
PARTS = {
    "переходы": "Переходы",
    "заказы на переход": "Заказы после перехода",
    "штуки": "Число штук",
    "цена штуки": "Цена штуки",
}
CAUSES = {
    "переходы": "Реже заходят",
    "заказы на переход": "Реже заказывают",
    "штуки": "Меньше штук",
    "цена штуки": "Штука дешевле",
}
LITTLE_DATA = "Мало данных"
# Поле недель в расчёте, подпись, рубли ли это.
RATES = (
    ("переходы", "Переходы", False),
    ("корзин на 100 переходов", "Корзин на 100 переходов", False),
    ("штук на 100 корзин", "Штук на 100 корзин", False),
    ("штуки", "Заказали, штук", False),
    ("цена штуки", "Цена штуки", True),
)

MAX_COLUMNS = 3
MAX_CELLS_ON_PHONE = 4
OWN_ROW = "ваш"
MIN_BAR_SIDE = 0.2
MAX_LABEL_LENGTH = 40
RANGE_DASH = re.compile(r"(?<=\d)–(?=\d)")
# Нить: точек на полную потерю, самый мелкий и самый глубокий обрыв. Мельче сумма в него не влезет.
FALL_SCALE, MIN_FALL, MAX_FALL = 175, 60, 130
THREAD_PIECE = 300
# Кусков нити хватает на экран 4K: лишнее уходит за край.
HALF_PIECES = 7
NO_BREAK = "Поломки не видно"
PRICE = re.compile(r"(\d[\d\s\u00a0\u202f]*)\s*₽")
NUMBER_GAP = re.compile(r"(?<=\d) (?=\d{3}\b|₽|[а-яё])")


# --- Числа ---


def number(value, signed=False):
    """Число по-русски. До десяти оставляет один знак после запятой."""
    if value is None:
        return NO_NUMBER
    rounded = round(value, 1) if abs(value) < PRECISE_BELOW else round(value)
    text = f"{abs(rounded):,}".replace(",", "\u00a0").replace(".", ",").removesuffix(",0")
    sign = "−" if rounded < 0 else "+" if signed and rounded > 0 else ""
    return sign + text


def money(value, signed=False):
    return NO_NUMBER if value is None else f"{number(round(value), signed)}\u00a0₽"


def percent(past, selected):
    return f"{number(round((selected / past - 1) * 100), signed=True)}%" if past else ""


def round_parts(parts, change):
    """Округляет части до рубля так, чтобы их сумма осталась равна изменению."""
    *first, last = parts
    rounded = {name: round(parts[name]) for name in first}
    return rounded | {last: round(change) - sum(rounded.values())}


# --- Куски страницы ---


def plural(count, one, few, many):
    """Число со словом: 1 товар, 2 товара, 5 товаров."""
    last, last_two = count % 10, count % 100
    if last == 1 and last_two != 11:
        word = one
    else:
        word = few if last in (2, 3, 4) and last_two not in (12, 13, 14) else many
    return f"{number(count)} {word}"


def is_own(name):
    """Строка своего товара в таблице конкурентов."""
    return name.lower().startswith(OWN_ROW)


def text(value):
    """Чужой текст без разметки. Число не отрывается от «₽» и слова за ним, «9–15» не рвётся."""
    return escape(RANGE_DASH.sub("\u2060–\u2060", NUMBER_GAP.sub("\u00a0", str(value))))


def section(title, *parts, anchor=""):
    identifier = f' id="{anchor}"' if anchor else ""
    return (
        f'<section class="k-section"{identifier}><h2>{text(title)}</h2>{"".join(parts)}</section>'
    )


def paragraph(value, kind=""):
    return f'<p class="{kind}">{text(value)}</p>' if kind else f"<p>{text(value)}</p>"


def show_photo(source):
    image = f'<img src="{escape(source)}" alt="">' if source else ""
    return f'<span class="k-photo">{image}</span>'


def find_photo(photos, name):
    """Фото товара. Нет ни одного на всю страницу — нет и пустых квадратов."""
    return show_photo(photos.get(name)) if photos else ""


def tone(change):
    return "k-bad" if change < 0 else "k-good" if change > 0 else ""


def list_points(items):
    return f'<ul class="points">{"".join(f"<li>{text(item)}</li>" for item in items)}</ul>'


def ruled_out(items):
    """Отпавшие версии. Слова до двоеточия зачёркнуты: это версия, а не показатель."""
    rows = []
    for item in items:
        label, colon, rest = item.partition(":")
        is_label = colon and len(label) <= MAX_LABEL_LENGTH
        about = rest.strip()
        rows.append(
            f"<b>{text(label)}</b>{text(about[:1].upper() + about[1:])}" if is_label else text(item)
        )
    return f'<ul class="ruled">{"".join(f"<li>{row}</li>" for row in rows)}</ul>'


def table(titles, rows, photos=None):
    """Таблица. Больше трёх колонок на телефоне становятся списком с подписями."""
    head = "".join(
        f'<th class="k-num">{text(title)}</th>' if index else f"<th>{text(title)}</th>"
        for index, title in enumerate(titles)
    )
    with_photos = any(row[0] in photos for row in rows) if photos else False
    body = ""
    for name, *cells in rows:
        own = ' class="k-own"' if is_own(name) else ""
        title = f"<span>{text(name)}</span>"
        body += f"<tr{own}><td>{show_photo(photos.get(name)) if with_photos else ''}{title}</td>"
        body += "".join(
            f'<td class="k-num" data-label="{text(label)}">{text(cell)}</td>'
            for label, cell in zip(titles[1:], cells, strict=True)
        )
        body += "</tr>"
    is_wide = len(titles) > MAX_COLUMNS
    cells = min(len(titles) - 1, MAX_CELLS_ON_PHONE)
    kind = f'"k-table stack" style="--cells:{cells}"' if is_wide else '"k-table"'
    return f"<table class={kind}><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>"


class Bars:
    """Общая шкала полос: рубли слева и справа от одного нуля."""

    def __init__(self, values):
        down, up = max(0, -min(values)), max(0, *values)
        self.zero = down / (down + up) if down + up else 0
        # Маленькую сторону иначе не разглядеть.
        if down and up:
            self.zero = min(max(self.zero, MIN_BAR_SIDE), 1 - MIN_BAR_SIDE)
        sides = [side / size for side, size in ((self.zero, down), (1 - self.zero, up)) if size]
        self.per_ruble = min(sides, default=0)

    def draw(self, value, unsure=False):
        width = abs(value) * self.per_ruble * 100
        left = self.zero * 100 - (width if value < 0 else 0)
        kind = f"{tone(value)}{' unsure' if unsure else ''}"
        fill = (
            f'<i class="{kind}" style="left:{left:.2f}%;width:{width:.2f}%"></i>' if value else ""
        )
        return f'<span class="bar" style="--zero:{self.zero * 100:.2f}%" aria-hidden="true">{fill}</span>'


# --- Ответ ---


def link_proofs(short, numbers):
    """Абзац, в котором каждая пометка [слова | доказательство] стала сноской."""
    linked, end = "", 0
    for found in REFERENCE.finditer(short):
        proof = numbers[found[2].strip().lower()]
        # Номер держится за последнее слово: иначе он уходит на новую строку один.
        *start, last = text(found[1].strip()).rsplit(" ", 1)
        glued = f'<span class="k-ref glue">{last}<sup>{proof}</sup></span>'
        linked += text(short[end : found.start()])
        linked += f'<a class="k-ref" href="#proof-{proof}">{" ".join([*start, glued])}</a>'
        end = found.end()
    return linked + text(short[end:])


def thread(calculation, words):
    """Нить заказов. Целая, если падения нет, иначе рвётся и падает тем ниже, чем больше потеря.

    Один товар потерял почти всё — нить его, иначе всего магазина.

    Returns:
        Чья это нить (пустая строка у целой) и её рисунок.
    """
    main = calculation["главные товары"]
    subject = main[0] if len(main) == 1 else calculation["магазин"]
    past, selected = subject["по неделям"]["сумма"][-2:]
    level, _ = words["уверенность"]
    if selected >= past or level == NO_BREAK:
        return (
            "",
            f'<div class="thread whole" aria-hidden="true">{yarn("whole", 2 * HALF_PIECES)}</div>',
        )

    lost = past - selected
    fall = min(max(round(lost / past * FALL_SCALE), MIN_FALL), MAX_FALL)
    right = HALF_PIECES * THREAD_PIECE
    before = yarn("before", HALF_PIECES, f'<use href="#thread-end" x="{right}" y="14"/>')
    after = yarn(
        "after", HALF_PIECES, '<use href="#thread-end" transform="translate(0 14) scale(-1 1)"/>'
    )
    drawing = (
        f'<div class="thread" style="--fall:{fall}px"><span class="gap"></span>{before}{after}'
        f'<b class="flag">{text(words["стало"])}</b>'
        f'<p class="was"><span>{text(words["было"])}:</span> <span class="k-num">{money(past)}</span></p>'
        f'<p class="lost k-num k-bad">{money(-lost)}</p><p class="now k-num">{money(selected)}</p></div>'
    )
    return subject.get("название", "Весь магазин"), drawing


def yarn(kind, pieces, end=""):
    """Нить из одинаковых кусков, чтобы на любой ширине она не растягивалась."""
    body = "".join(f'<use href="#thread" x="{index * THREAD_PIECE}"/>' for index in range(pieces))
    width = pieces * THREAD_PIECE
    return (
        f'<svg class="yarn {kind}" width="{width}" height="28" aria-hidden="true">{body}{end}</svg>'
    )


def headline(value):
    return text(value).replace("×", "<i>×</i>")


def answer(marketplace, calculation, words, numbers, photos):
    """Вывод, нить, причина абзацем со сносками, уверенность словами и одно действие."""
    shop = words.get("магазин")
    place = f"{shop} на {MARKETPLACES[marketplace]}" if shop else MARKETPLACES[marketplace]
    topic = f"{place}, {words['стало']}. Сравнили с {words['было']}"
    mark = paragraph(words["пометка"], "k-note") if words.get("пометка") else ""

    owner, drawing = thread(calculation, words)
    who = paragraph(f"Сумма заказов. {owner}", "who k-note") if owner else ""
    photo = show_photo(photos[owner]) if owner in photos else ""
    level, reason = words["уверенность"]
    return (
        f'<header><div class="meta">{paragraph(topic, "k-note")}{mark}</div>'
        f'<div class="hero"><h1>{headline(words["вывод"])}</h1>{photo}{who}</div>{drawing}</header>'
        f'<div class="told"><div><p class="story">{link_proofs(words["коротко"], numbers)}</p>'
        f'<p class="k-note confidence"><b>{text(level)}.</b> {text(reason)}</p></div>'
        f'<section class="action"><h2>Что сделать сначала</h2>{paragraph(words["сделать"][0])}</section></div>'
    )


# --- Доказательства ---


def money_proof(calculation, words, photos, numbers):
    past, selected = calculation["магазин"]["по неделям"]["сумма"][-2:]
    change = selected - past
    word = "меньше" if change < 0 else "больше"
    title = f"Заказали на {money(abs(change))} {word}" if change else "Заказали на ту же сумму"
    return title, products_block(calculation, words, photos, RATES_PROOF in numbers)


def usual_weeks(product):
    """Средние показатели недель до двух последних и сколько таких недель."""
    usual = next((value for key, value in product.items() if key.startswith("в среднем")), {})
    return usual, len(product["по неделям"]["штуки"]) - 2


def rates_proof(product, row, words):
    """Показатели главного товара: две полосы, прошлый период и последний."""
    usual, week_count = usual_weeks(product)
    rows = (
        f'<li class="heads"><span></span><span></span><span>{text(words["было"])}</span>'
        f"<span>{text(words['стало'])}</span></li>"
    )
    for key, title, rubles in RATES:
        if key not in product["по неделям"]:
            continue
        past, selected = product["по неделям"][key][-2:]
        show = money if rubles else number
        known = past is not None and selected is not None
        fell = known and selected < past * (1 - MIN_PRODUCT_LOSS_PERCENT / 100)
        top = max(past, selected) if known else 0
        bars = "".join(
            f'<i style="width:{value / top * 100:.1f}%"></i>' for value in (past, selected) if top
        )
        note = f"<small>обычно {show(usual[key])}</small>" if usual.get(key) is not None else ""
        rows += (
            f"<li{' class="fell"' if fell else ''}><span>{title}{note}</span>"
            f'<span class="pair" aria-hidden="true">{bars}</span><span class="past k-num">{show(past)}</span>'
            f'<b class="k-num{" k-bad" if fell else ""}">{show(selected)}</b></li>'
        )
    lead = f"{product['название']}."
    lead += f" Обычно: среднее за {week_count} нед. до этого." if usual else ""
    return name_break(row), f'{paragraph(lead)}<ul class="rates">{rows}</ul>'


def cancels_table(calculation):
    titles = ["Товар", "Было, шт.", "Стало, шт.", "Без отмен"]
    rows = [
        [row["название"], *map(number, row["отменено, штук"])]
        + [money(row["изменение за вычетом отмен, руб"], signed=True)]
        for row in calculation["у кого отмены выросли сильнее"]
    ]
    note = "«Без отмен»: на сколько изменилась сумма заказов, если вычесть отменённые."
    return paragraph(note) + table(titles, rows)


def shelf(head, rows, photos):
    """Конкуренты по возрастанию цены: на сколько каждый дешевле вашего. None, если это не они."""
    column = next((n for n, cell in enumerate(rows[0]) if n and "₽" in cell), None)
    own = next((row for row in rows if is_own(row[0])), None)
    if column is None or own is None or len(rows) < 2:
        return None
    found = [PRICE.fullmatch(row[column]) for row in rows]
    if not all(found):
        return None
    prices = [int(re.sub(r"\s", "", each[1])) for each in found]
    own_price = prices[rows.index(own)]
    with_photos = any(row[0] in photos for row in rows)
    items = ""
    for price, row in sorted(zip(prices, rows, strict=True), key=lambda pair: pair[0]):
        gap = price - own_price
        note = f"на {money(abs(gap))} {'дешевле' if gap < 0 else 'дороже'}" if gap else "та же цена"
        if row is own:
            note = "ваша цена"
        facts = "".join(
            f'<div><dt>{text(title)}</dt><dd class="k-num">{text(cell)}</dd></div>'
            for n, (title, cell) in enumerate(zip(head, row, strict=True))
            if n not in (0, column)
        )
        items += (
            f"<li{' class="k-own"' if is_own(row[0]) else ''}>"
            f"{show_photo(photos.get(row[0])) if with_photos else ''}"
            f'<b class="price k-num">{money(price)}</b>'
            f'<span class="{"less k-bad" if gap < 0 else "more"}">{note}</span>'
            f'<b class="title">{text(row[0])}</b><dl>{facts}</dl></li>'
        )
    return f'<ul class="shelf{"" if with_photos else " bare"}">{items}</ul>'


def words_table(title, head, rows, words, photos):
    """Таблица из слов и пояснение под ней."""
    note = words["пояснения"].get(title)
    body = shelf(head, rows, photos) or table(head, rows, photos)
    return body + (paragraph(note, "k-note") if note else "")


def collect_proofs(calculation, words, photos, numbers=()):
    """Все доказательства, которые есть у этого отчёта, по именам для сносок: название и содержание."""
    proofs = {MONEY_PROOF: money_proof(calculation, words, photos, numbers)}
    if calculation["главные товары"]:
        # Главный товар потерял больше всех, поэтому в таблице он первый.
        row = calculation["кто упал и кто вырос"][0]
        proofs[RATES_PROOF] = rates_proof(calculation["главные товары"][0], row, words)
    if calculation.get("отмены выросли"):
        proofs[CANCELS_PROOF] = "Отменяют чаще", cancels_table(calculation)
    for title, (head, *rows) in words["таблицы"]:
        proofs[title.lower()] = title, words_table(title, head, rows, words, photos)
    return proofs


def number_proofs(short):
    """Нумерует доказательства в том порядке, в каком на них ссылается абзац. Без сноски их не показывают."""
    named = [found[1].strip().lower() for found in REFERENCE.findall(short)]
    return {name: index for index, name in enumerate(dict.fromkeys(named), start=1)}


def proofs_section(proofs, numbers):
    items = ""
    for name, index in numbers.items():
        title, body = proofs[name]
        items += f'<li id="proof-{index}"><h3><span class="k-dot">{index}</span>{text(title)}</h3>{body}</li>'
    return section("Откуда это видно", f'<ul class="k-proofs">{items}</ul>')


# --- Товары ---


def name_break(row):
    """Что сломалось у товара, по расчёту."""
    past, change = row["сумма"][0], row["изменение, руб"]
    if abs(change) < past * MIN_PRODUCT_LOSS_PERCENT / 100 or not change:
        return "Почти без изменений"
    if change > 0:
        return "Заказов больше"
    if row["штуки"][0] < MIN_PAST_UNITS:
        return LITTLE_DATA
    parts = row["части, руб"]
    if parts is None:
        return "Данных не хватает"
    names = [CAUSES[name] for name in find_cause(parts)["части"]]
    return ", ".join(names).capitalize() or "Несколько причин сразу"


def describe_stock(stock):
    if isinstance(stock, dict):
        return ", ".join(f"{place} {number(units)}" for place, units in stock.items())
    return f"{number(stock)} шт." if isinstance(stock, (int, float)) else "не прочитан"


def parts_block(row, bars):
    if not row["части, руб"]:
        return paragraph(
            "На части потерю не разложить: нет переходов или заказов за прошлый период."
        )
    rows = "".join(
        f"<div><dt>{PARTS[name]}</dt><dd>{bars.draw(value)}</dd>"
        f'<dd class="k-num">{money(value, signed=True)}</dd></div>'
        for name, value in round_parts(row["части, руб"], row["изменение, руб"]).items()
    )
    return f'<dl class="parts">{rows}</dl>'


def rates_table(product, words):
    """Показатели главного товара таблицей: до, после и в обычную неделю."""
    weeks = product["по неделям"]
    usual, week_count = usual_weeks(product)
    rows = []
    for key, title, rubles in RATES:
        if key not in weeks:
            continue
        show = money if rubles else number
        row = [title, *map(show, weeks[key][-2:])]
        rows.append(row + [show(usual.get(key))] if usual else row)
    titles = ["Показатель", words["было"], words["стало"]]
    titles += ["Обычно"] if usual else []
    note = paragraph(f"Обычно: среднее за {week_count} нед. до этого.") if usual else ""
    return table(titles, rows) + note


def product_row(row, main, bars, words, photos, is_open, with_rates):
    past, selected = row["сумма"]
    change = row["изменение, руб"]
    broken = name_break(row)
    reason = words["причины"].get(row["название"])
    cause = f"{broken}: {reason}" if reason and change < 0 else broken
    units = [f"{number(count)}\u00a0шт." for count in row["штуки"]]
    stock = paragraph(f"Остаток сейчас: {describe_stock(main['остаток сейчас'])}") if main else ""
    said = f"Заказали на {money(past)}, {units[0]} Стало {money(selected)}, {units[1]}"
    return (
        f'<details class="k-fold product"{" open" if is_open else ""}><summary>'
        f"{find_photo(photos, row['название'])}"
        f'<span class="name"><b>{text(row["название"])}</b><small>{text(cause)}</small></span>'
        f"{bars.draw(change, unsure=broken == LITTLE_DATA)}"
        f'<span class="change k-num"><b class="{tone(change)}">{money(change, signed=True)}</b>'
        f"<small>{percent(past, selected)}</small></span></summary>"
        f'<div class="k-fold-body">{paragraph(said)}{parts_block(row, bars)}'
        f"{stock}{rates_table(main, words) if main and with_rates else ''}</div></details>"
    )


def plain_row(title, note, change, bar="", kind="plain"):
    return (
        f'<div class="product {kind}"><span class="name"><b>{text(title)}</b></span>{bar}'
        f'<span class="change k-num"><b class="{tone(change)}">{money(change, signed=True)}</b>'
        f"<small>{note}</small></span></div>"
    )


def products_block(calculation, words, photos, has_rates_proof):
    """Кто упал и кто вырос: вклад каждого товара полосой, внутри строки из чего он сложился."""
    rows = calculation["кто упал и кто вырос"]
    rest = calculation["остальные товары вместе"]
    main = calculation["главные товары"]
    parts = [value for row in rows for value in (row["части, руб"] or {}).values()]
    bars = Bars([0, rest["изменение, руб"], *(row["изменение, руб"] for row in rows), *parts])

    body = "".join(
        # Главные товары стоят первыми и в том же порядке: названия у товаров бывают одинаковые.
        product_row(
            row,
            main[index] if index < len(main) else None,
            bars,
            words,
            photos,
            is_open=index == 0,
            # Показатели первого товара уже стоят отдельным доказательством.
            with_rates=index > 0 or not has_rates_proof,
        )
        for index, row in enumerate(rows)
    )
    if rest["товаров"]:
        change = rest["изменение, руб"]
        body += plain_row(f"Остальные товары: {rest['товаров']}", "", change, bars.draw(change))
    past, selected = calculation["магазин"]["по неделям"]["сумма"][-2:]
    body += plain_row("Весь магазин", percent(past, selected), selected - past, kind="plain total")

    counts = calculation["товаров"]
    lead = (
        f"Упало {counts['просело']} из {counts['всего']}, выросло {counts['выросло']}."
        " Полоса показывает, сколько рублей товар потерял или добавил."
    )
    kind = "photos" if photos else "bare"
    return f'{paragraph(lead)}<div class="{kind}">{body}</div>'


# --- Остальные разделы ---


def words_tables(words, photos, numbers):
    """Таблицы, на которые абзац не ссылается."""
    return "".join(
        section(title, words_table(title, head, rows, words, photos), anchor=f"table-{index}")
        for index, (title, (head, *rows)) in enumerate(words["таблицы"])
        if title.lower() not in numbers
    )


def cancels_section(calculation, numbers):
    if not calculation.get("отмены выросли") or CANCELS_PROOF in numbers:
        return ""
    return section("Отмен стало больше", cancels_table(calculation))


def not_cause_section(words):
    if not words["не причина"]:
        return ""
    lead = f"Дело, похоже, не в {words['дело не в'].rstrip('.')}." if words.get("дело не в") else ""
    return section(
        "Что ни при чём", paragraph(lead) if lead else "", ruled_out(words["не причина"])
    )


def next_section(words):
    steps = "".join(f"<li>{text(step)}</li>" for step in words["сделать"][1:])
    check = f'<p class="check"><b>Как понять, что помогло</b> {text(words["помогло"])}</p>'
    listed = f'<ol class="steps">{steps}</ol>' if steps else ""
    return section("Что делать дальше", f'<div class="todo">{listed}{check}</div>')


def supply_section(calculation):
    rows = calculation[f"кончатся раньше чем через {SUPPLY_DAYS} дней"]
    # Остатки Ozon могли не прочитаться, тогда вместо списка стоит объяснение.
    if not rows or isinstance(rows, str):
        return ""
    body = "".join(
        f"<li><span>{text(row['название'])}<small>Осталось {number(row['остаток'])}\u00a0шт.,"
        f" обычно уходит {number(row['уходит в день'])} в день</small></span>"
        f"<b>{plural(row['дней'], 'день', 'дня', 'дней')}</b>"
        f'<i style="--part:{min(row["дней"] / SUPPLY_DAYS, 1) * 100:.0f}%"></i></li>'
        for row in rows
    )
    note = (
        "Обычный спрос: сколько штук в день брали до последней недели. Если в последнюю брали"
        " больше, посчитано по ней."
    )
    ended = "Кончились или кончатся" if any(not row["остаток"] for row in rows) else "Кончатся"
    title = f"{ended} раньше чем через {SUPPLY_DAYS} дней при обычном спросе"
    return section(title, paragraph(note), f'<ul class="supply">{body}</ul>')


def unknown_section(words):
    items = words["не проверено"]
    return section("Что ещё проверить", list_points(items)) if items else ""


def method_section(marketplace, words):
    parts = (
        "Сумма заказов равна числу штук, умноженному на цену штуки. Сначала посчитано, сколько"
        " рублей дали штуки, потом цена. Ozon отдаёт переходы, корзины и отмены только с Premium"
        " Plus, поэтому частей две."
        if marketplace == OZON
        else "Сумма заказов равна переходам, умноженным на долю заказов и на цену штуки. Сначала"
        " посчитано, сколько рублей дали переходы, потом заказы, потом цена."
    )
    lines = (
        f"Сравнили {words['стало']} с {words['было']}. Сегодняшний неполный день не брали.",
        "Суммы показывают, на сколько заказали. Часть заказов не выкупят, поэтому это не выручка.",
        "Товары стоят по потере в рублях: у мелкого товара проценты большие, а денег мало.",
        f"{parts} Вместе части дают ровно ту сумму, на которую изменились заказы.",
    )
    return (
        '<section class="k-section"><details class="k-fold method"><summary><b>Как считали</b></summary>'
        f'<div class="k-fold-body">{"".join(map(paragraph, lines))}</div></details></section>'
    )


def foot(calculation):
    day = date.fromisoformat(calculation["посчитано"])
    return (
        f'<footer class="k-foot"><p>Посчитано {day:%d.%m.%Y}. Страница собрана на компьютере продавца'
        " и никуда не отправлена. В ней цифры магазина: пересылайте её тем, кому их можно видеть."
        "</p>"
        "</footer>"
    )


# --- Сборка ---


def build_page(marketplace, calculation, words, photos):
    """Готовая страница: всё внутри одного файла.

    Args:
        photos: картинки строками data: по названиям товаров. Без картинки остаётся подложка.
    """
    numbers = number_proofs(words["коротко"])
    proofs = collect_proofs(calculation, words, photos, numbers)
    body = [
        answer(marketplace, calculation, words, numbers, photos),
        proofs_section(proofs, numbers),
        cancels_section(calculation, numbers),
        words_tables(words, photos, numbers),
        not_cause_section(words),
        next_section(words),
        supply_section(calculation),
        unknown_section(words),
        method_section(marketplace, words),
        foot(calculation),
    ]
    values = {
        "TITLE": text(f"{words['вывод']}, {words['стало']}"),
        "STYLE": (ASSETS / "report.css").read_text(encoding="utf-8"),
        "THREAD": (ASSETS / "thread.svg").read_text(encoding="utf-8"),
        "BODY": "\n".join(filter(None, body)),
    }
    template = (ASSETS / "report-template.html").read_text(encoding="utf-8")
    return re.sub(r"\{\{(\w+)\}\}", lambda found: values[found[1]], template)
