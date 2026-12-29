"""Показывает, из чего сложилось падение суммы заказов на Ozon.

Сначала даты для запросов:

    ozon_sales.py --dates

Потом расчёт по файлам с ответами POST /v1/analytics/data (метрики revenue, ordered_units;
группировка sku, day и sku, week) и POST /v4/product/info/stocks:

    ozon_sales.py --daily дни.json --weekly недели.json --stocks остатки.json

Большой магазин: два отчёта по товарам без дней, недели всего магазина, а дни только у главных
товаров:

    ozon_sales.py --past прошлый.json --last последний.json --stocks остатки.json
    ... --weekly недели.json --daily товар.json

Ответы, которые пришли не файлом, передайте таблицей в stdin и добавьте --table. Остаток
неизвестен — оставьте его пустым:

    товар;sku;название;остаток на складах Ozon;остаток на своём складе
    неделя;sku;2026-10-05;штуки;сумма
    неделя;все;2026-10-05;штуки;сумма
    день;sku;2026-11-16;штуки;сумма
    итог;sku;прошлый;штуки;сумма
    итог;sku;последний;штуки;сумма

С ключом --save тот же JSON ложится в файл, из которого report.py собирает страницу.

Без Premium Plus Ozon не отдаёт переходы и корзины, поэтому множителей два:

    сумма заказов = штуки × (сумма / штуки)

Метод: TrackIQ Sales Movers, лицензия MIT, см. THIRD_PARTY.md.
"""

import argparse
import csv
import json
import sys
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

from days import MIN_DROP_RATIO, per_day
from days import add_up as add_up_days
from days import describe as describe_days
from decompose import (
    DEFAULT_PERIOD_DAYS,
    SUPPLY_DAYS,
    add_up_shop,
    count_products,
    describe_change,
    describe_rest,
    describe_usual,
    explain_loss,
    fell_uniformly,
    find_short_supply,
    judge,
    loss_of,
    open_answer,
    percent_change,
    pick_fallen,
    pick_main_products,
    pick_table_rows,
    rank_by_loss,
    ratio,
    share_of_drop,
)
from snapshots import OZON, save_calculation

WEEK = 7
EARLIER_WEEKS = 6
# Без Premium Plus Ozon отдаёт три месяца.
MAX_DEPTH_DAYS = 90
PAGE_ROWS = 1000
# Страницы перекрываются: короткий ответ пришёл бы в чат, а не файлом, и его пришлось бы переписывать.
PAGE_STEP = 700
COUNTERS = ("orderCount", "orderSum")
USUAL_COUNTERS = {"штуки": "orderCount", "сумма": "orderSum"}
OZON_STOCK = "на складах Ozon"
OWN_STOCK = "на своём складе"
OZON_STOCK_TYPES = ("fbo", "fbp")
PRODUCT, WEEK_ROW, DAY_ROW, TOTAL_ROW = ROW_KINDS = ("товар", "неделя", "день", "итог")
PAST, LAST = "прошлый", "последний"
WHOLE_SHOP = "все"
ROW_FIELDS = 5
EARLIER_NAME = "история до этого"
MIN_RECOVERED_DAYS = 2
LOSS_PER_DAY = "меньше в день на"
NOT_SHOWN = (
    "показов, переходов, корзин и отмен: Ozon отдаёт их только с Premium Plus. По этим числам не"
    " видно, стали меньше заходить или реже покупать и не выросли ли отмены"
)
NO_STOCKS = "остатки не прочитаны, запас не проверен"


def dates_from(start, end):
    return [(start + timedelta(days=n)).isoformat() for n in range((end - start).days + 1)]


def read_pages(paths):
    """Возвращает строки отчёта и offset следующей страницы, если последняя пришла полной."""
    answers = [open_answer(path.read_text(encoding="utf-8"), "result") for path in paths]
    pages = [answer["result"]["data"] for answer in answers]
    rows = [row for page in pages for row in page]
    is_cut = bool(pages) and min(map(len, pages)) >= PAGE_ROWS
    return rows, len(pages) * PAGE_STEP if is_cut else None


@dataclass(frozen=True)
class Period:
    """Дни, которые сравнивает разбор, и границы двух запросов к Ozon."""

    until: date
    days: int

    @property
    def last_start(self):
        return self.until - timedelta(days=self.days - 1)

    @property
    def past_start(self):
        return self.last_start - timedelta(days=self.days)

    @property
    def daily_start(self):
        """Понедельник: до него идут полные недели Ozon, и между запросами нет дыры."""
        return self.past_start - timedelta(days=self.past_start.weekday())

    @property
    def weekly_start(self):
        oldest = self.until - timedelta(days=MAX_DEPTH_DAYS - 1)
        weeks = min(EARLIER_WEEKS, (self.daily_start - oldest).days // WEEK)
        return self.daily_start - timedelta(days=weeks * WEEK)

    @property
    def weekly_end(self):
        return self.daily_start - timedelta(days=1)

    def daily_dates(self):
        return dates_from(self.daily_start, self.until)

    def describe(self):
        return {
            "последний период": f"{self.last_start} – {self.until}",
            "прошлый период": f"{self.past_start} – {self.last_start - timedelta(days=1)}",
            "недели до этого": f"{self.weekly_start} – {self.weekly_end}",
        }

    def requests(self):
        def dates(start, end):
            return {"date_from": str(start), "date_to": str(end)}

        return {
            "по дням": dates(self.daily_start, self.until),
            "по неделям": dates(self.weekly_start, self.weekly_end),
            "большой магазин": {
                PAST: dates(self.past_start, self.last_start - timedelta(days=1)),
                LAST: dates(self.last_start, self.until),
                "дни одного товара": dates(self.weekly_start, self.until),
            },
        }


class Sales:
    """Заказы и остатки по товарам, собранные из ответов Ozon и таблицы."""

    def __init__(self):
        self.titles = {}
        self.offers = {}
        self.stocks = {}
        self.daily = {}
        self.weekly = {}
        self.shop_weeks = {}
        self.totals = {}
        self.next_offsets = {}
        self.stocks_cut = False

    def add_report(self, paths, target):
        """Читает страницы отчёта /v1/analytics/data в self.daily или self.weekly."""
        rows, next_offset = read_pages(paths)
        # Пропавшие строки выглядели бы как дни без заказов.
        if next_offset:
            raise SystemExit(
                f"Список неполный: все страницы по {PAGE_ROWS} строк. Запроси ещё одну с offset"
                f" {next_offset} или разбирай по разделу «Большой магазин» в ozon.md."
            )
        for row in rows:
            *products, period = row["dimensions"]
            money, units = row["metrics"]
            if not products:
                self.shop_weeks[period["id"]] = (units, money)
                continue
            product = products[0]
            self.titles[product["id"]] = product["name"]
            target.setdefault(product["id"], {})[period["id"]] = (units, money)

    def add_totals(self, paths, name):
        """Читает страницы отчёта по товарам без дней за один период."""
        if not paths:
            return
        rows, next_offset = read_pages(paths)
        if next_offset:
            self.next_offsets[name] = next_offset
        totals = self.totals.setdefault(name, {})
        for row in rows:
            (product,), (money, units) = row["dimensions"], row["metrics"]
            self.titles[product["id"]] = product["name"]
            totals[product["id"]] = (units, money)

    def add_stocks(self, paths):
        """Читает ответы /v4/product/info/stocks. Зарезервированное уже кто-то заказал."""
        for path in paths:
            answer = open_answer(path.read_text(encoding="utf-8"), "items")
            self.stocks_cut |= bool(answer.get("truncated"))
            rows = [(item, stock) for item in answer["items"] for stock in item["stocks"]]
            for item, stock in rows:
                self.offers[str(stock["sku"])] = item.get("offer_id")
                place = OZON_STOCK if stock["type"] in OZON_STOCK_TYPES else OWN_STOCK
                left = self.stocks.setdefault(str(stock["sku"]), {OZON_STOCK: 0, OWN_STOCK: 0})
                left[place] += stock["present"] - stock["reserved"]

    def add_table(self, lines):
        for row in csv.reader(lines, delimiter=";"):
            if not row:
                continue
            if len(row) != ROW_FIELDS or row[0] not in ROW_KINDS:
                raise SystemExit(f"Строка должна начинаться с одного из {ROW_KINDS}: {row}")
            kind, sku, name, *numbers = row
            if kind == PRODUCT:
                self.titles[sku] = name
                if any(numbers):
                    ozon, own = (int(float(number or 0)) for number in numbers)
                    self.stocks[sku] = {OZON_STOCK: ozon, OWN_STOCK: own}
                continue
            pair = tuple(map(float, numbers))
            if kind == TOTAL_ROW:
                if name not in (PAST, LAST):
                    raise SystemExit(f"Период должен быть «{PAST}» или «{LAST}»: {row}")
                self.totals.setdefault(name, {})[sku] = pair
            elif sku == WHOLE_SHOP:
                self.shop_weeks[name] = pair
            else:
                target = self.weekly if kind == WEEK_ROW else self.daily
                target.setdefault(sku, {})[name] = pair

    def check(self, period):
        """Останавливает расчёт, если ответы не за те дни или метрики стоят не в том порядке."""
        if self.totals and set(self.totals) != {PAST, LAST}:
            raise SystemExit("Нужны итоги за оба периода, прошлый и последний.")
        start = period.weekly_start if self.totals else period.daily_start
        extra = {day[:10] for days in self.daily.values() for day in days}
        extra -= set(dates_from(start, period.until))
        if extra:
            raise SystemExit(
                f"В ответе лишние дни, например {min(extra)}."
                f" Нужны дни с {start} по {period.until}."
            )
        reports = [*self.daily.values(), *self.weekly.values(), *self.totals.values()]
        numbers = [pair for report in [*reports, self.shop_weeks] for pair in report.values()]
        if any(units > money > 0 for units, money in numbers):
            raise SystemExit(
                "Штук больше, чем рублей: метрики нужны в порядке revenue, ordered_units."
            )


def add_up(pairs):
    pairs = list(pairs)
    units, money = (sum(pair[number] for pair in pairs) for number in (0, 1))
    return {"orderCount": round(units), "orderSum": round(money)}


def scale_weeks(weeks, period):
    """Недели сравнимы с периодом другой длины только после пересчёта."""
    scale = period.days / WEEK
    return [add_up([(units * scale, money * scale)]) for units, money in weeks]


def build_product(sales, sku, days, earlier, last_two, period):
    return {
        "sku": sku,
        "title": sales.titles.get(sku, sku),
        "stock": sum(sales.stocks[sku].values()) if sku in sales.stocks else None,
        "days": days,
        "earlier": earlier,
        "weeks": [*scale_weeks(earlier, period), *last_two],
    }


def pick_days(sales, sku, dates):
    """Дня в ответе нет — заказов не было."""
    by_day = {day[:10]: pair for day, pair in sales.daily.get(sku, {}).items()}
    return [by_day.get(day, (0, 0)) for day in dates]


def build_products(sales, period):
    """Раскладывает продажи каждого товара по дням и неделям."""
    labels = sorted({label for weeks in sales.weekly.values() for label in weeks})
    products = []
    for sku in sales.daily | sales.weekly:
        days = pick_days(sales, sku, period.daily_dates())
        weeks = [sales.weekly.get(sku, {}).get(label, (0, 0)) for label in labels]
        last_two = [add_up(days[-2 * period.days : -period.days]), add_up(days[-period.days :])]
        products.append(build_product(sales, sku, days, weeks, last_two, period))
    return products


def build_products_of_big_shop(sales, period):
    """Берёт итоги двух периодов, а дни и прошлые недели — только у тех, для кого их запросили.

    Список оборван — товар, который есть лишь в одном периоде, сравнить нельзя: во втором он мог
    не поместиться. Такие товары возвращаются отдельно.
    """
    past, last = sales.totals[PAST], sales.totals[LAST]
    lost = [
        sku
        for sku in past | last
        if (sku not in past and PAST in sales.next_offsets)
        or (sku not in last and LAST in sales.next_offsets)
    ]
    history_dates = dates_from(period.weekly_start, period.weekly_end)
    products = []
    for sku in (past | last).keys() - set(lost):
        days, earlier = None, []
        if sku in sales.daily:
            days = pick_days(sales, sku, period.daily_dates())
            history = pick_days(sales, sku, history_dates)
            weeks = (history[start : start + WEEK] for start in range(0, len(history), WEEK))
            earlier = [tuple(map(sum, zip(*week, strict=True))) for week in weeks]
        last_two = [add_up([totals.get(sku, (0, 0))]) for totals in (past, last)]
        products.append(build_product(sales, sku, days, earlier, last_two, period))
    return sorted(products, key=lambda product: product["sku"]), lost


def add_up_big_shop(sales, products, period):
    """Складывает два периода по товарам, а прошлые недели берёт из отчёта по всему магазину."""
    last_two = add_up_shop([{"weeks": product["weeks"][-2:]} for product in products], COUNTERS)
    earlier = [sales.shop_weeks[label] for label in sorted(sales.shop_weeks)]
    return [*scale_weeks(earlier, period), *last_two]


def describe_list(sales, products, lost):
    """Говорит, все ли товары попали в разбор."""
    if not sales.next_offsets:
        return "полный: все товары, которые заказывали"
    offsets = ", ".join(f"{name} период с offset {n}" for name, n in sales.next_offsets.items())
    return (
        f"неполный: сравнили {len(products)} товаров, ещё {len(lost)} есть только в одном периоде,"
        f" и сравнить их нельзя. Запроси дальше: {offsets}. Ozon больше не отдаёт — скажи человеку,"
        " что разобрана часть магазина, и сколько в ней товаров"
    )


def describe_stock_list(sales, products):
    """Говорит, у всех ли товаров известен остаток."""
    if not sales.stocks:
        return NO_STOCKS
    unknown = sum(product["stock"] is None for product in products)
    if sales.stocks_cut or unknown:
        return f"неполные: неизвестны у {unknown} из {len(products)}, их запас не проверен"
    return "прочитаны у всех"


def split_loss(past, selected):
    """Делит изменение суммы на штуки и цену штуки, в рублях. Сумма частей равна изменению."""
    units = round(past["orderSum"] * (selected["orderCount"] / past["orderCount"] - 1) * 100)
    price = round((selected["orderSum"] - past["orderSum"]) * 100) - units
    return {"штуки": units / 100, "цена штуки": price / 100}


def describe_recovery(found, past, days, past_days, past_name):
    """Отделяет провал от последних дней, если заказы уже вернулись к обычным."""
    if LOSS_PER_DAY not in found:
        return found
    number = [day["day"] for day in days].index(found["перелом"])
    usual = add_up_days([past, *days[:number]])["money"] / (past_days + number)
    recovered = 0
    while recovered < len(days) - number and (
        days[-1 - recovered]["money"] >= usual * MIN_DROP_RATIO
    ):
        recovered += 1
    if recovered < MIN_RECOVERED_DAYS:
        return found
    dip = describe_days(past, days[:-recovered], past_days, past_name)
    if LOSS_PER_DAY not in dip:
        return found
    start = [day["day"] for day in days].index(dip["перелом"])
    lost_daily = dip.pop(LOSS_PER_DAY)["сумма"]
    return dip | {
        "заказы вернулись": days[-recovered]["day"],
        "после возврата, в день": per_day(add_up_days(days[-recovered:]), recovered),
        "потеряно за весь провал, руб": round(lost_daily * (len(days) - recovered - start)),
    }


def describe_break(product, period):
    """Ищет день перелома. Есть прошлые недели — среди всех дней, нет — среди последних."""
    days = [
        {"day": day, "units": units, "money": money}
        for day, (units, money) in zip(period.daily_dates(), product["days"], strict=True)
    ]
    history, name = product["earlier"], EARLIER_NAME
    history_days = len(history) * WEEK
    if not any(units for units, _ in history):
        history, days = product["days"][-2 * period.days : -period.days], days[-period.days :]
        history_days, name = period.days, "прошлая неделя"
    units, money = (sum(pair[number] for pair in history) for number in (0, 1))
    past = {"units": units, "money": money}
    found = describe_days(past, days, history_days, name)
    return describe_recovery(found, past, days, history_days, name)


def describe_days_of(product, period):
    """Дни товара: перелом, возврат и штуки по дням за оба периода."""
    if product["days"] is None:
        return {"по дням": "нет: запроси отчёт по дням для этого товара"}
    dates = period.daily_dates()[-2 * period.days :]
    units = [pair[0] for pair in product["days"][-2 * period.days :]]
    return {
        "по дням": describe_break(product, period),
        "штуки по дням": dict(zip(dates, map(round, units), strict=True)),
    }


def describe_weeks(weeks):
    return {
        "штуки": [week["orderCount"] for week in weeks],
        "сумма": [week["orderSum"] for week in weeks],
    }


def describe_product(product, drop, period, sales):
    """Собирает подробную строку о товаре: недели, причина, день перелома и остаток."""
    weeks = product["weeks"]
    loss = loss_of(product)
    explained = explain_loss(*weeks[-2:], split_loss)
    return {
        "sku": product["sku"],
        "артикул": sales.offers.get(product["sku"], "возьми из остатков"),
        "название": product["title"],
        "изменение, руб": -loss,
        "доля в падении магазина, %": share_of_drop(loss, drop),
        "по неделям": describe_weeks(weeks)
        | {"цена штуки": [ratio(week["orderSum"], week["orderCount"]) for week in weeks]},
        **describe_usual(weeks, USUAL_COUNTERS),
        **explained,
        # Мало штук: один заказ сдвигает день перелома.
        **(describe_days_of(product, period) if "причина" in explained else {}),
        "остаток сейчас": sales.stocks.get(
            product["sku"], "Ozon не показал" if sales.stocks else NO_STOCKS
        ),
    }


def analyze(sales, period):
    """Возвращает итог по магазину и товары с наибольшей потерей в рублях."""
    if sales.totals:
        products, lost = build_products_of_big_shop(sales, period)
        shop = add_up_big_shop(sales, products, period)
    else:
        products, lost = build_products(sales, period), []
        shop = add_up_shop(products, COUNTERS)
    past, selected = shop[-2:]
    drop = past["orderSum"] - selected["orderSum"]

    by_loss = rank_by_loss(products)
    fallen = pick_fallen(by_loss)
    main_products = pick_main_products(fallen)
    shown = pick_table_rows(by_loss)

    return {
        "вывод": judge(shop, main_products),
        "даты": period.describe(),
        "чего нет": NOT_SHOWN,
        "список товаров": describe_list(sales, products, lost),
        "остатки": describe_stock_list(sales, products),
        "магазин": {
            "изменение, руб": -drop,
            "изменение, %": percent_change(past["orderSum"], selected["orderSum"]),
            "по неделям": describe_weeks(shop),
            **describe_usual(shop, USUAL_COUNTERS),
        },
        "товаров": count_products(products, fallen),
        "все товары упали одинаково": fell_uniformly(products),
        "кто упал и кто вырос": [describe_change(product, split_loss) for product in shown],
        "остальные товары вместе": describe_rest(products, shown, drop),
        "главные товары": [
            describe_product(product, drop, period, sales) for product in main_products
        ],
        f"кончатся раньше чем через {SUPPLY_DAYS} дней": (
            find_short_supply(products, period.days) if sales.stocks else NO_STOCKS
        ),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dates", action="store_true", help="показать даты для запросов")
    parser.add_argument(
        "--until",
        type=date.fromisoformat,
        default=date.today() - timedelta(days=1),
        help="последний день периода, по умолчанию вчера",
    )
    parser.add_argument("--days", type=int, default=DEFAULT_PERIOD_DAYS, help="дней в периоде")
    parser.add_argument("--daily", nargs="+", type=Path, default=[], help="ответы sku × day")
    parser.add_argument(
        "--weekly", nargs="+", type=Path, default=[], help="ответы sku × week или week"
    )
    parser.add_argument("--past", nargs="+", type=Path, default=[], help="ответы sku, прошлый")
    parser.add_argument("--last", nargs="+", type=Path, default=[], help="ответы sku, последний")
    parser.add_argument("--stocks", nargs="+", type=Path, default=[], help="ответы с остатками")
    parser.add_argument("--table", action="store_true", help="читать таблицу из stdin")
    parser.add_argument("--save", action="store_true", help="сохранить расчёт для страницы")
    args = parser.parse_args()

    period = Period(args.until, args.days)
    if args.dates:
        print(json.dumps(period.requests() | period.describe(), ensure_ascii=False))
        return

    sales = Sales()
    sales.add_report(args.daily, sales.daily)
    sales.add_report(args.weekly, sales.weekly)
    sales.add_totals(args.past, PAST)
    sales.add_totals(args.last, LAST)
    sales.add_stocks(args.stocks)
    if args.table:
        sales.add_table(sys.stdin)
    if not (sales.daily or sales.weekly or any(sales.totals.values())):
        raise SystemExit("Ozon не вернул ни одного заказа за эти дни. Это не «падения нет».")
    sales.check(period)
    result = analyze(sales, period)
    if args.save:
        save_calculation(OZON, result)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
