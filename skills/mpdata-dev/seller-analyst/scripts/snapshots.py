"""Дописывает цены конкурентов в файл у человека и сравнивает с прошлым разом.

Здесь же папка, где лежат файлы плагина, и место расчёта для страницы-отчёта.

На входе (stdin) таблица, по строке на товар. Неизвестное поле остаётся пустым:

    артикул;название;цена;остаток;точность остатка;оценка;место;реклама
    1;Плед;1590;12;exact;4.8;3;false

На выходе JSON: путь к файлу и изменения с датами обоих снимков.
"""

import argparse
import csv
import json
import sys
from datetime import date
from pathlib import Path

FOLDER = Path.home() / "seller-analyst"
WILDBERRIES, OZON = "wb", "ozon"
PRODUCT_COLUMNS = (
    "id",
    "title",
    "price",
    "stock",
    "stock_precision",
    "rating",
    "position",
    "sponsored",
)
COLUMNS = ("date", "query", *PRODUCT_COLUMNS)
EXACT = "exact"
# utf-8-sig и точка с запятой: так файл сразу открывается в русском Excel.
CSV_ENCODING = "utf-8-sig"
CSV_DELIMITER = ";"


def calculation_path(marketplace):
    """Файл последнего расчёта площадки: из него report.py собирает страницу."""
    return FOLDER / f"raschet-{marketplace}.json"


def save_calculation(marketplace, calculation):
    """Записывает расчёт с сегодняшней датой на место прошлого."""
    path = calculation_path(marketplace)
    path.parent.mkdir(parents=True, exist_ok=True)
    dated = {"посчитано": date.today().isoformat(), **calculation}
    path.write_text(json.dumps(dated, ensure_ascii=False), encoding="utf-8")


def read_rows(path):
    if not path.exists():
        return []
    with path.open(encoding=CSV_ENCODING, newline="") as file:
        return list(csv.DictReader(file, delimiter=CSV_DELIMITER))


def append_rows(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    is_new = not path.exists()
    with path.open("a", encoding=CSV_ENCODING if is_new else "utf-8", newline="") as file:
        writer = csv.DictWriter(file, COLUMNS, delimiter=CSV_DELIMITER)
        if is_new:
            writer.writeheader()
        writer.writerows(rows)


def read_products(lines):
    """Читает товары из таблицы с точкой с запятой."""
    products = []
    for row in csv.reader(lines, delimiter=CSV_DELIMITER):
        if not row:
            continue
        if len(row) != len(PRODUCT_COLUMNS):
            raise SystemExit(f"В строке должно быть {len(PRODUCT_COLUMNS)} полей через «;»: {row}")
        product = dict(zip(PRODUCT_COLUMNS, row, strict=True))
        # Название пишет чужой продавец, а Excel выполняет текст с этих знаков как формулу.
        product["title"] = product["title"].lstrip("=+-@\t\r ")
        products.append(product)
    return products


def find_changes(before, now):
    """Возвращает поля, которые изменились: {"price": {"было": 1890.0, "стало": 1590.0}}."""
    names = ["price", "rating"]
    # Место в поиске сравнимо только по одному и тому же запросу.
    if before["query"] == now["query"]:
        names.append("position")
    if before["stock_precision"] == now["stock_precision"] == EXACT:
        names.append("stock")
    return {
        name: {"было": float(before[name]), "стало": float(now[name])}
        for name in names
        if before[name] and now[name] and float(before[name]) != float(now[name])
    }


def save_snapshot(path, today, query, products):
    """Дописывает снимок и сравнивает его с последним снимком за прошлые дни."""
    previous = {row["id"]: row for row in read_rows(path) if row["date"] < today}
    rows = [{"date": today, "query": query, **product} for product in products]
    append_rows(path, rows)

    seen_before = [row for row in rows if row["id"] in previous]
    return {
        "файл": str(path),
        "дата снимка": today,
        "первый снимок": not previous,
        "сравнение": [
            {
                "id": row["id"],
                "название": row["title"],
                "дата прошлого снимка": previous[row["id"]]["date"],
                "изменилось": find_changes(previous[row["id"]], row),
            }
            for row in seen_before
        ],
        "новые в списке": [row["id"] for row in rows if previous and row["id"] not in previous],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--marketplace", choices=(WILDBERRIES, OZON), default=WILDBERRIES)
    parser.add_argument("--query", required=True, help="поисковый запрос")
    args = parser.parse_args()

    products = read_products(sys.stdin)
    path = FOLDER / f"{args.marketplace}-snapshots.csv"
    result = save_snapshot(path, date.today().isoformat(), args.query, products)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
