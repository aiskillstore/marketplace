"""Находит день, с которого товар стал приносить меньше, и считает, сколько он теряет в день.

На входе (stdin) таблица. Сначала итог прошлой недели, потом последняя по дням:

    артикул;день;переходы;корзины;штуки;сумма
    1;раньше;4200;504;168;367920
    1;2026-11-16;590;53;14;30660

Товаров может быть несколько. Прошлый период не 7 дней: передайте --days.
"""

import argparse
import csv
import json
import sys
from datetime import date, timedelta

PAST = "раньше"
COLUMNS = ("opens", "carts", "units", "money")
PAST_WEEK = "прошлая неделя"
DEFAULT_PERIOD_DAYS = 7
MIN_DROP_RATIO = 0.85
STEADY_FALL_RATIO = 0.7
PRICE_RISE_RATIO = 1.03


def add_up(rows):
    return {key: sum(row[key] for row in rows) for key in COLUMNS if key in rows[0]}


def per_day(total, days):
    """Переводит итог за несколько дней в числа за один день."""
    units, money = total["units"], total["money"]
    sales = {"штуки": round(units / days, 1), "сумма": round(money / days)}
    price = {"цена штуки": round(money / units) if units else None}
    # Ozon переходов и корзин не отдаёт.
    if "opens" not in total:
        return sales | price
    opens, carts = total["opens"], total["carts"]
    return {
        "переходы": round(opens / days, 1),
        **sales,
        "корзин на 100 переходов": round(carts / opens * 100, 1) if opens else None,
        "штук на 100 корзин": round(units / carts * 100, 1) if carts else None,
        **price,
    }


def find_break(usual, sums):
    """Возвращает номер дня, который лучше всего делит неделю на «как раньше» и «иначе»."""

    def spread(number):
        before, after = sums[:number], sums[number:]
        average = sum(after) / len(after)
        return sum((day - usual) ** 2 for day in before) + sum(
            (day - average) ** 2 for day in after
        )

    return min(range(len(sums)), key=spread)


def falls_steadily(sums):
    """Проверяет, что сумма снижается день за днём. Тогда искать один день перелома незачем."""
    never_grows = sums == sorted(sums, reverse=True)
    return never_grows and 0 < sums[-1] <= sums[0] * STEADY_FALL_RATIO and len(set(sums)) > 2


def find_profit_limit(before, before_days, after, after_days):
    """Прибыль со штуки по старой цене, ниже которой подорожание выгодно, в рублях."""
    if not before["units"] or not after["units"]:
        return None
    old_price, new_price = (total["money"] / total["units"] for total in (before, after))
    old_units, new_units = before["units"] / before_days, after["units"] / after_days
    if new_price < old_price * PRICE_RISE_RATIO or new_units >= old_units:
        return None
    return round(new_units * (new_price - old_price) / (old_units - new_units))


def describe(past, days, past_days, past_name=PAST_WEEK):
    """Делит дни на «как раньше» и «иначе» и возвращает числа за день до и после перелома."""
    sums = [day["money"] for day in days]
    if falls_steadily(sums):
        return {
            "перелом": "нет одного дня, снижается с каждым днём",
            f"{past_name}, в день": per_day(past, past_days),
            days[0]["day"]: per_day(days[0], 1),
            days[-1]["day"]: per_day(days[-1], 1),
        }
    number = find_break(past["money"] / past_days, sums)
    first_day = date.fromisoformat(days[0]["day"])
    before_dates = (
        f"в день {first_day - timedelta(days=past_days)} – {first_day + timedelta(days=number - 1)}"
    )
    total_before, total_after = add_up([past, *days[:number]]), add_up(days[number:])
    days_before, days_after = past_days + number, len(days) - number
    before, after = per_day(total_before, days_before), per_day(total_after, days_after)
    if after["сумма"] >= before["сумма"] * MIN_DROP_RATIO:
        return {"перелом": "за эту неделю не виден"}
    result = {
        "перелом": days[number]["day"],
        before_dates: before,
        f"в день {days[number]['day']} – {days[-1]['day']}": after,
        "меньше в день на": {key: round(before[key] - after[key], 1) for key in ("штуки", "сумма")},
        "дни без заказов": [day["day"] for day in days if not day["units"]],
    }
    if number == 0:
        result["когда началось"] = f"в этот день или раньше: {past_name} по дням не видна"
    limit = find_profit_limit(total_before, days_before, total_after, days_after)
    if limit is not None:
        result["новая цена выгоднее, только если со штуки по старой зарабатывали меньше, руб"] = (
            limit
        )
    return result


def read_table(lines):
    """Раскладывает строки по артикулам: итог прошлой недели и дни последней."""
    products = {}
    for row in csv.reader(lines, delimiter=";"):
        if not row:
            continue
        if len(row) != 2 + len(COLUMNS):
            raise SystemExit(f"В строке должно быть {2 + len(COLUMNS)} полей через «;»: {row}")
        article, day, *numbers = row
        counters = dict(zip(COLUMNS, map(float, numbers), strict=True))
        product = products.setdefault(article, {"past": None, "days": []})
        if day == PAST:
            product["past"] = counters
        else:
            product["days"].append(counters | {"day": day})
    for article, product in products.items():
        if product["past"] is None or not product["days"]:
            raise SystemExit(f"Для товара {article} нужны строка «{PAST}» и дни.")
    return products


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--days", type=int, default=DEFAULT_PERIOD_DAYS, help="дней в прошлом периоде"
    )
    args = parser.parse_args()
    result = {
        article: describe(product["past"], product["days"], args.days)
        for article, product in read_table(sys.stdin).items()
    }
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
