"""Показывает, из чего сложилось падение суммы заказов на Wildberries.

На входе файлы JSON с ответами воронки WB за разные недели
(POST /api/analytics/v3/sales-funnel/products) или таблица в stdin, по строке на товар:

    артикул;название;остаток;переходы;корзины;штуки;сумма;отменено штук;отменено на сумму
    1;Плед;640;4200;504;168;367920;4;8760;4150;373;104;227760;3;6570

Остаток неизвестен — оставьте его пустым.
Шестёрок чисел столько, сколько недель, от старой к новой. Последние две сравниваются,
по остальным видно, какая неделя обычная. На выходе JSON с итогом по магазину
и товарами, которые дали больше всего потерь. Период не 7 дней: передайте --days.
С ключом --save тот же JSON ложится в файл, из которого report.py собирает страницу.

    сумма заказов = переходы × (штуки / переходы) × (сумма / штуки)

Метод: TrackIQ Sales Movers, лицензия MIT, см. THIRD_PARTY.md.
"""

import argparse
import csv
import json
import sys
from pathlib import Path

from snapshots import WILDBERRIES, save_calculation

MIN_PAST_UNITS = 30
MAX_MAIN_PRODUCTS = 3
MAX_TABLE_ROWS = 4
MIN_LOSS_PERCENT = 10
MIN_PRODUCT_LOSS_PERCENT = 5
HIDDEN_LOSS_RATIO = 2
USUAL_WEEK_RATIO = 0.85
DEFAULT_PERIOD_DAYS = 7
SUPPLY_DAYS = 30
MAX_SHORT_SUPPLY_PRODUCTS = 3
MAX_PRODUCTS_BY_DAY = 20
ONE_CAUSE_SHARE = 0.6
TWO_CAUSES_SHARE = 0.4
MIN_EXTRA_CANCELS = 5
UNIFORM_MIN_PRODUCTS = 3
UNIFORM_MIN_DROP_PERCENT = 10
UNIFORM_MAX_SPREAD_POINTS = 10

FACTORS = ("openCount", "orderCount", "orderSum")
COUNTERS = ("openCount", "cartCount", "orderCount", "orderSum", "cancelCount", "cancelSum")
PRODUCT_FIELDS = 3
MIN_WEEKS = 2
NO_SALES = dict.fromkeys(COUNTERS, 0)
USUAL_COUNTERS = {"переходы": "openCount", "штуки": "orderCount", "сумма": "orderSum"}


def decompose(past, selected):
    """Делит изменение суммы заказов на три части, в рублях.

    Сумма частей равна изменению до копейки. Если посчитать долю нельзя
    (не было переходов или заказов), возвращает None.
    """
    past_opens, past_units, past_sum = (past[key] for key in FACTORS)
    opens, units, order_sum = (selected[key] for key in FACTORS)

    # WB иногда считает заказ без перехода: например, товар лежал в корзине.
    if not past_opens or not past_units or (units and not opens):
        return None

    opens_ratio = opens / past_opens
    units_ratio = units / past_units
    traffic = round(past_sum * (opens_ratio - 1) * 100)
    conversion = round(past_sum * (units_ratio - opens_ratio) * 100)
    price = round((order_sum - past_sum) * 100) - traffic - conversion
    return {
        "переходы": traffic / 100,
        "заказы на переход": conversion / 100,
        "цена штуки": price / 100,
    }


def find_cause(parts):
    """Называет часть, которая сильнее всех тянула сумму вниз. Сумма частей меньше нуля."""
    total = sum(abs(value) for value in parts.values())
    # У TrackIQ главной может стать и растущая часть. Падение она не объясняет.
    falling = sorted((name for name in parts if parts[name] < 0), key=parts.get)
    share = abs(parts[falling[0]]) / total
    if share >= ONE_CAUSE_SHARE:
        names = falling[:1]
    elif share >= TWO_CAUSES_SHARE:
        names = falling[:2]
    else:
        names = []
    kind = ("смешанная", "одна", "две")[len(names)]
    return {"вид": kind, "части": names, "доля главной": round(share, 2)}


def ratio(part, whole, scale=1):
    return round(part / whole * scale, 2) if whole else None


def without_cancels(week):
    return week["orderSum"] - week["cancelSum"]


def describe_weeks(weeks):
    """Собирает числа по неделям, от старой к новой."""
    return {
        "переходы": [week["openCount"] for week in weeks],
        "корзины": [week["cartCount"] for week in weeks],
        "штуки": [week["orderCount"] for week in weeks],
        "сумма": [week["orderSum"] for week in weeks],
        "корзин на 100 переходов": [
            ratio(week["cartCount"], week["openCount"], 100) for week in weeks
        ],
        "штук на 100 корзин": [ratio(week["orderCount"], week["cartCount"], 100) for week in weeks],
        "отменено, штук": [week["cancelCount"] for week in weeks],
        "заказано минус отмены, руб": [without_cancels(week) for week in weeks],
    }


def earlier_weeks(weeks):
    """Недели до сравнения. До появления товара их пропускает: они ничего не говорят о продажах."""
    # Переходов Ozon не отдаёт, поэтому там пустой считается неделя без заказов.
    return [week for week in weeks[:-2] if week.get("openCount", week["orderCount"])]


def describe_usual(weeks, names=USUAL_COUNTERS):
    """Показывает обычную неделю: среднюю до сравнения и разброс всех недель до последней."""
    earlier = earlier_weeks(weeks)
    if not earlier:
        return {}
    average = {
        name: round(sum(week[key] for week in earlier) / len(earlier))
        for name, key in names.items()
    }
    before_last = [*earlier, weeks[-2]]
    spread = {
        name: [min(week[key] for week in before_last), max(week[key] for week in before_last)]
        for name, key in names.items()
    }
    return {
        f"в среднем за первые {len(earlier)} нед.": average,
        f"от и до за {len(before_last)} нед. до последней": spread,
    }


def percent_change(past, selected):
    return round((selected / past - 1) * 100, 1) if past else None


def loss_of(product):
    return product["weeks"][-2]["orderSum"] - product["weeks"][-1]["orderSum"]


def was_usual(weeks):
    """Проверяет, что последняя неделя не хуже обычной. Сильную прошлую неделю обычной не считает."""
    earlier = [week["orderSum"] for week in earlier_weeks(weeks)]
    if not earlier:
        return False
    average = sum(earlier) / len(earlier)
    return weeks[-1]["orderSum"] >= max(min(earlier), average * USUAL_WEEK_RATIO)


def explain_loss(past, selected, split=decompose):
    """Возвращает части и причину падения товара или объясняет, почему их нет."""
    if past["orderCount"] < MIN_PAST_UNITS:
        return {"без причины": f"раньше заказали меньше {MIN_PAST_UNITS} штук, данных мало"}
    parts = split(past, selected)
    if parts is None:
        return {"без причины": "WB показал заказы без переходов, доли не посчитать"}
    return {"части, руб": parts, "причина": find_cause(parts)}


def share_of_drop(loss, drop):
    """Доля товара в падении магазина, в процентах."""
    # Другие товары выросли, и потеря больше падения магазина: доля потеряла бы смысл.
    return round(loss / drop * 100) if 0 < loss <= drop else None


def describe_product(product, drop):
    """Собирает подробную строку о товаре: недели, причина, доля в падении и запас."""
    weeks = product["weeks"]
    past, selected = weeks[-2:]
    loss = loss_of(product)
    return {
        "nmId": product["nmId"],
        "название": product["title"],
        "изменение, руб": -loss,
        "доля в падении магазина, %": share_of_drop(loss, drop),
        "по неделям": describe_weeks(weeks)
        | {"цена штуки": [ratio(week["orderSum"], week["orderCount"]) for week in weeks]},
        **describe_usual(weeks),
        **explain_loss(past, selected),
        "остаток сейчас": product["stock"],
    }


def describe_change(product, split=decompose):
    past, selected = product["weeks"][-2:]
    return {
        "название": product["title"],
        "штуки": [past["orderCount"], selected["orderCount"]],
        "сумма": [past["orderSum"], selected["orderSum"]],
        "изменение, руб": -loss_of(product),
        "части, руб": split(past, selected) if past["orderCount"] else None,
    }


def describe_row(product):
    past, selected = product["weeks"][-2:]
    return describe_change(product) | {
        "отменено, штук": [past["cancelCount"], selected["cancelCount"]],
        "заказано минус отмены, руб": [without_cancels(past), without_cancels(selected)],
        "изменение за вычетом отмен, руб": without_cancels(selected) - without_cancels(past),
    }


def extra_cancels(past, selected, key="cancelSum"):
    return selected[key] - past[key]


def cancels_grew(past, selected):
    """Проверяет, что рост отмен заметен на фоне заказов прошлой недели, а не случаен."""
    return (
        extra_cancels(past, selected, "cancelCount") >= MIN_EXTRA_CANCELS
        and extra_cancels(past, selected) >= past["orderSum"] * MIN_PRODUCT_LOSS_PERCENT / 100
    )


def daily_demand(weeks, days):
    """Обычный спрос в штуках. Последнюю неделю берёт, только если она сильнее: товара могло не быть."""
    usual = earlier_weeks(weeks) or weeks[-2:-1]
    average = sum(week["orderCount"] for week in usual) / len(usual)
    return max(average, weeks[-1]["orderCount"]) / days


def weekly_sum(product):
    """Сумма заказов за сильную из двух последних недель: в неделю, когда товар кончился, она мала."""
    return max(week["orderSum"] for week in product["weeks"][-2:])


def find_short_supply(products, days):
    """Находит товары, которые уже кончились или кончатся при обычном спросе раньше чем через месяц."""
    supply = []
    # При равном запасе первым стоит товар, на который больше заказывают.
    for product in sorted(products, key=weekly_sum, reverse=True):
        stock, demand = product["stock"], daily_demand(product["weeks"], days)
        # Без остатка и без заказов товар, скорее всего, сняли с продажи.
        is_sold = bool(stock or product["weeks"][-1]["orderCount"])
        if stock is not None and is_sold and demand >= 1 and stock < demand * SUPPLY_DAYS:
            supply.append(
                {
                    "название": product["title"],
                    "остаток": stock,
                    "уходит в день": round(demand, 1),
                    "дней": round(stock / demand),
                }
            )
    return sorted(supply, key=lambda row: row["дней"])[:MAX_SHORT_SUPPLY_PRODUCTS]


def fell_uniformly(products):
    changes = [
        percent_change(past["orderSum"], selected["orderSum"])
        for past, selected in (product["weeks"][-2:] for product in products)
        if past["orderCount"] >= MIN_PAST_UNITS and past["orderSum"]
    ]
    return (
        len(changes) >= UNIFORM_MIN_PRODUCTS
        and max(changes) <= -UNIFORM_MIN_DROP_PERCENT
        and max(changes) - min(changes) <= UNIFORM_MAX_SPREAD_POINTS
    )


def judge(shop, main_products):
    """Отличает настоящее падение от обычной недели и от потери, которую закрыли другие товары."""
    past, selected = shop[-2:]
    drop = past["orderSum"] - selected["orderSum"]
    biggest = main_products[0] if main_products else None
    product_fell = (
        biggest is not None
        and biggest["weeks"][-2]["orderCount"] >= MIN_PAST_UNITS
        and loss_of(biggest) >= past["orderSum"] * MIN_PRODUCT_LOSS_PERCENT / 100
        and not was_usual(biggest["weeks"])
    )
    if product_fell and loss_of(biggest) > drop * HIDDEN_LOSS_RATIO:
        return "магазин почти на месте, просел товар"
    if product_fell:
        return "падение"
    if drop <= 0:
        return "падения нет"
    if past["orderCount"] < MIN_PAST_UNITS:
        return "данных мало"
    if was_usual(shop):
        return "неделя обычная, прошлая была сильнее"
    return "падение"


def add_up_shop(products, counters=COUNTERS):
    """Складывает недели всех товаров."""
    week_count = len(products[0]["weeks"]) if products else MIN_WEEKS
    return [
        {key: sum(product["weeks"][number][key] for product in products) for key in counters}
        for number in range(week_count)
    ]


def rank_by_loss(products):
    return sorted(products, key=loss_of, reverse=True)


def pick_fallen(by_loss):
    return [product for product in by_loss if loss_of(product) > 0]


def pick_main_products(fallen):
    """Выбирает до трёх товаров, на которых потеряно больше всего."""
    threshold = sum(map(loss_of, fallen)) * MIN_LOSS_PERCENT / 100
    top = fallen[:MAX_MAIN_PRODUCTS]
    # Потеря может быть размазана по мелким товарам, тогда порог не прошёл бы никто.
    return [product for product in top if loss_of(product) >= threshold] or top


def pick_table_rows(by_loss):
    """Оставляет для таблицы тех, кто упал сильнее всех, и тех, кто вырос."""
    if len(by_loss) <= 2 * MAX_TABLE_ROWS:
        return by_loss
    return by_loss[:MAX_TABLE_ROWS] + by_loss[-MAX_TABLE_ROWS:]


def count_products(products, fallen):
    risen = sum(loss_of(product) < 0 for product in products)
    return {"всего": len(products), "просело": len(fallen), "выросло": risen}


def describe_rest(products, shown, drop):
    return {
        "товаров": len(products) - len(shown),
        "изменение, руб": -drop + sum(map(loss_of, shown)),
    }


def analyze(products, days=DEFAULT_PERIOD_DAYS):
    """Возвращает итог по магазину и товары с наибольшей потерей в рублях."""
    shop = add_up_shop(products)
    past, selected = shop[-2:]
    drop = past["orderSum"] - selected["orderSum"]

    by_loss = rank_by_loss(products)
    fallen = pick_fallen(by_loss)
    main_products = pick_main_products(fallen)
    shown = pick_table_rows(by_loss)
    by_cancels = sorted(
        products, key=lambda product: extra_cancels(*product["weeks"][-2:]), reverse=True
    )

    return {
        "вывод": judge(shop, main_products),
        # Без цены штуки и частей: сдвиг между товарами выглядел бы как смена цены.
        "магазин": {
            "изменение, руб": -drop,
            "изменение, %": percent_change(past["orderSum"], selected["orderSum"]),
            "изменение за вычетом отмен, руб": without_cancels(selected) - without_cancels(past),
            "изменение за вычетом отмен, %": percent_change(
                without_cancels(past), without_cancels(selected)
            ),
            "по неделям": describe_weeks(shop),
            **describe_usual(shop),
        },
        "отмены выросли": cancels_grew(past, selected),
        "у кого отмены выросли сильнее": [
            describe_row(product)
            for product in by_cancels[:MAX_MAIN_PRODUCTS]
            if extra_cancels(*product["weeks"][-2:]) > 0
        ],
        "товаров": count_products(products, fallen),
        "все товары упали одинаково": fell_uniformly(products),
        "кто упал и кто вырос": [describe_row(product) for product in shown],
        "остальные товары вместе": describe_rest(products, shown, drop),
        "главные товары": [describe_product(product, drop) for product in main_products],
        "артикулы для проверки по дням": [
            product["nmId"] for product in fallen[:MAX_PRODUCTS_BY_DAY]
        ],
        f"кончатся раньше чем через {SUPPLY_DAYS} дней": find_short_supply(products, days),
    }


def read_table(lines):
    """Читает товары из таблицы с точкой с запятой."""
    products = []
    for row in csv.reader(lines, delimiter=";"):
        if not row:
            continue
        weeks, extra = divmod(len(row) - PRODUCT_FIELDS, len(COUNTERS))
        if extra or weeks < MIN_WEEKS:
            raise SystemExit(
                "В строке артикул, название, остаток и по шесть чисел на каждую неделю,"
                f" недель не меньше двух: {row}"
            )
        stock = int(row[2]) if row[2].strip() else None
        counters = [float(value) if "." in value else int(value) for value in row[PRODUCT_FIELDS:]]
        products.append(
            {
                "nmId": int(row[0]),
                "title": row[1],
                "stock": stock,
                "weeks": [
                    dict(zip(COUNTERS, counters[start : start + len(COUNTERS)], strict=True))
                    for start in range(0, len(counters), len(COUNTERS))
                ],
            }
        )
    if len({len(product["weeks"]) for product in products}) > 1:
        raise SystemExit("У всех товаров должно быть одинаковое число недель.")
    return products


def open_answer(text, key):
    """Снимает с ответа обёртки коннектора и возвращает словарь, в котором лежит key."""
    payload = json.loads(text)
    # Весь ответ marketplaces-mcp-ru лежит строкой в поле result: так его сохраняет Claude Code.
    if isinstance(payload, dict) and isinstance(payload.get("result"), str):
        payload = json.loads(payload["result"])
    while isinstance(payload, dict) and key not in payload:
        if "data" not in payload:
            raise SystemExit(f"Это не тот ответ: в нём нет {key}. {payload.get('message', '')}")
        payload = payload["data"]
    return payload


def read_answers(texts):
    """Собирает недели из ответов WB, в том числе обёрнутых коннектором."""
    cards, sales = {}, {}
    for text in texts:
        for item in open_answer(text, "products")["products"]:
            cards[item["product"]["nmId"]] = item["product"]
            for statistic in item["statistic"].values():
                week = sales.setdefault(statistic["period"]["start"], {})
                week[item["product"]["nmId"]] = {key: statistic[key] for key in COUNTERS}
    if cards and len(sales) < MIN_WEEKS:
        raise SystemExit("В ответе нет прошлого периода: передайте pastPeriod в запросе.")
    return [
        {
            "nmId": nm_id,
            "title": card["title"],
            "stock": card["stocks"]["wb"] + card["stocks"]["mp"],
            "weeks": [sales[start].get(nm_id, NO_SALES) for start in sorted(sales)],
        }
        for nm_id, card in cards.items()
    ]


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("answers", nargs="*", type=Path, help="файлы с ответами воронки WB")
    parser.add_argument("--days", type=int, default=DEFAULT_PERIOD_DAYS, help="дней в периоде")
    parser.add_argument("--save", action="store_true", help="сохранить расчёт для страницы")
    args = parser.parse_args()

    if args.answers:
        products = read_answers(path.read_text(encoding="utf-8") for path in args.answers)
    else:
        products = read_table(sys.stdin)
    result = analyze(products, args.days)
    if args.save:
        save_calculation(WILDBERRIES, result)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
