"""Правила сравнения, общие для проверки и страницы: цена покупателя, доплаты, кто лучше в строке."""

import re
from itertools import groupby

from answers import is_num

PRICE, YOUR_PRICE, CARD_PRICE = "price", "your-price", "card-price"
PRICE_ROWS = (YOUR_PRICE, PRICE, CARD_PRICE)
MARKET_NAMES = {"ozon": "Ozon", "wb": "WB"}

MARKET_SUFFIX_RE = re.compile(r"\s*\((?:ozon|wb|wildberries|озон|вб)\)|\s+(?:на\s+)?(?:ozon|wb)$", re.IGNORECASE)

PRODUCT_URL_RES = {
    "ozon": re.compile(r"^https://(?:www\.)?ozon\.ru/product/(?:[^/?#]*-)?(\d+)(?=[/?#]|$)"),
    "wb": re.compile(r"^https://(?:www\.)?wildberries\.ru/catalog/(\d+)(?=[/?#]|$)"),
}


def product_key(url):
    """Возвращает (площадка, артикул) из ссылки на товар или None."""
    for market, pattern in PRODUCT_URL_RES.items():
        if match := pattern.match(url if isinstance(url, str) else ""):
            return market, match[1]
    return None


def bare_name(product):
    """Возвращает название без пометки площадки."""
    return MARKET_SUFFIX_RE.sub("", product["name"])


class Comparison:
    """Сравнение из compare.json: сколько платит покупатель и какой товар лучше в каждой строке."""

    def __init__(self, products, rows, cards):
        self.pids = [p["id"] for p in products]
        self.prices = {p["id"]: p["price"] for p in products if p.get("price")}
        self.cards = set(cards)
        self._rows = {r["key"]: r for r in rows}
        # Платная доставка меняет победителя, поэтому неизвестную нельзя считать нулём.
        self.unknown_delivery = [pid for pid, pr in self.prices.items() if pr.get("delivery_fee") is None]

    def price_keys(self):
        """Возвращает строки цен, которые есть на странице."""
        has_card_price = any(is_num(pr.get("card_amount")) for pr in self.prices.values())
        return [YOUR_PRICE] * bool(self.cards) + [PRICE] + [CARD_PRICE] * has_card_price

    def amount(self, key, pid):
        """Возвращает цену без доплат: для всех, по карте или ту, что заплатит этот покупатель."""
        price = self.prices.get(pid, {})
        by_card = price.get("card_amount")
        if key == CARD_PRICE or key == YOUR_PRICE and by_card and price.get("card_for") in self.cards:
            return by_card
        return price.get("amount")

    def total(self, key, pid):
        """Возвращает цену с доплатами. Доставка входит, только если известна у всех товаров."""
        amount = self.amount(key, pid)
        if amount is None:
            return None
        price = self.prices[pid]
        return amount + (price.get("customs_fee") or 0) + (0 if self.unknown_delivery else price["delivery_fee"])

    def is_ranked(self, key):
        """Говорит, выбирает ли строка цен победителя. У человека с картой решает только его цена."""
        if self.cards:
            return key == YOUR_PRICE
        return key == PRICE or len({pr.get("card_for") for pr in self.prices.values()}) == 1

    def cheapest(self, key):
        totals = {pid: self.total(key, pid) for pid in self.pids}
        if None in totals.values():
            return set()
        low = min(totals.values())
        won = {pid for pid, total in totals.items() if total == low}
        # Цена «от» — это другой размер: нужный может стоить дороже.
        return set() if len(won) == len(totals) or any(self.prices[pid].get("from") for pid in won) else won

    def winners(self, key):
        """Возвращает товары, которые лучше в строке. Пусто, если сравнить нельзя или все равны."""
        if key in PRICE_ROWS:
            return self.cheapest(key) if self.is_ranked(key) else set()
        values = {pid: (self._rows[key]["values"].get(pid) or {}).get("v") for pid in self.pids}
        # Неизвестное значение могло оказаться лучшим, поэтому тогда не выигрывает никто.
        if None in values.values():
            return set()
        better = self._rows[key].get("better")
        if better and all(map(is_num, values.values())):
            best = (max if better == "higher" else min)(values.values())
            won = {pid for pid, v in values.items() if v == best}
        elif all(isinstance(v, bool) for v in values.values()):
            won = {pid for pid, v in values.items() if v}
        else:
            return set()
        return won if len(won) < len(values) else set()

    def is_tie(self, key):
        """Говорит, что значения в строке известны и одинаковы у всех товаров."""
        if key in PRICE_ROWS:
            values = [None if self.prices.get(pid, {}).get("from") else self.total(key, pid) for pid in self.pids]
        else:
            values = [(self._rows[key]["values"].get(pid) or {}).get("v") for pid in self.pids]
        return None not in values and len(set(values)) == 1

    def rows_won(self, pid):
        return [key for key in [*self.price_keys(), *self._rows] if pid in self.winners(key)]


def grouped(rows):
    """Собирает строки по группам в порядке первого появления группы."""
    order = {}
    for row in rows:
        order.setdefault(row["group"], len(order))
    return groupby(sorted(rows, key=lambda r: order[r["group"]]), key=lambda r: r["group"])
