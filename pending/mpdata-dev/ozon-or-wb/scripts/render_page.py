#!/usr/bin/env python3
"""Делает из compare.json одну страницу HTML. Сначала проверяет данные: с ошибкой страницы не будет.

Запуск:  python3 scripts/render_page.py compare.json compare.html <папка с ответами MPData>

Только стандартная библиотека. Страница собирается готовым HTML, потому что просмотр файла на
телефоне скрипты не запускает. Весь текст проходит через typo(), там же он экранируется.
"""
import base64
import json
import re
import sys
from datetime import date
from html import escape
from pathlib import Path

import photos
import validate_compare
from answers import MONTHS, Answers, day, is_delivery_day, is_num, moscow_time
from comparison import (
    CARD_PRICE,
    MARKET_NAMES,
    PRICE,
    PRICE_ROWS,
    YOUR_PRICE,
    Comparison,
    bare_name,
    grouped,
    product_key,
)

ASSETS = Path(__file__).resolve().parent.parent / "assets"
FONTS = {"Source Serif": "source-serif-4", "Golos": "golos", "Caveat": "caveat"}
CARD_SHORT = {"partner_banks": "с картой", "wb_wallet": "с Кошельком"}
REPO = "https://github.com/mpdata-dev/ozon-or-wildberries"
MPDATA = "https://mpdata.dev/?utm_source=github&utm_medium=page&utm_content=ozon-or-wildberries"
NBSP = "\u00a0"
LOW_RATING = 3
CLOSE_CALL = "По вашим пожеланиям поровну: возьмёте другой и не проиграете."
CARD_FOR = {"partner_banks": "с картой Ozon Банка или банка-партнёра", "wb_wallet": "с WB Кошельком"}
KINDS = {"card": "карточка", "prices": "цены", "variants": "варианты", "reviews": "отзывы", "user": "сказали вы"}
PRICE_LABELS = {YOUR_PRICE: "Ваша цена", PRICE: "Цена для всех", CARD_PRICE: "По карте или кошельку"}

# Число не должно отрываться от тысяч и от единицы на переносе строки.
GLUE_RE = re.compile(r"(?<=\d) (?=\d{3}(?!\d)|₽|%|(?:г|кг|ч|мин|мм|см|м|мл|л|шт|дн|Вт|ГБ|ТБ|" + "|".join(MONTHS) + r")(?!\w))")


def typo(value):
    return escape(GLUE_RE.sub(NBSP, str(value)))


def tag(name, body="", cls="", **attrs):
    """Собирает элемент. body — готовый HTML, значения атрибутов экранируются."""
    attrs = {"class": cls, **attrs}
    shown = "".join(f' {k.rstrip("_").replace("_", "-")}="{escape(str(v))}"' if v is not True else f" {k.replace('_', '-')}"
                    for k, v in attrs.items() if v not in ("", None, False))
    return f"<{name}{shown}>{body}</{name}>"


def link(url, label, cls=""):
    return tag("a", typo(label), cls, href=url, target="_blank", rel="noopener noreferrer")


def number(value):
    return f"{value:,}".replace(",", NBSP).replace(".", ",")


def rubles(amount):
    return f"{number(amount)}{NBSP}₽"


def sentence(value):
    """Делает из куска текста предложение: с большой буквы и с точкой."""
    value = value.strip()
    return value[:1].upper() + value[1:] + ("" if value.endswith((".", "!", "?", "…")) else ".")


class Page:
    """Страница сравнения из проверенных данных."""

    def __init__(self, doc, answers, pictures, card_label=""):
        """card_label — подпись галочки «есть карта». С ней у страницы два варианта, и карта меняет весь ответ."""
        self.doc, self.answers, self.pictures, self.card_label = doc, answers, pictures, card_label
        self.verdict = doc["verdict"]
        self.pick = self.verdict["pick"]
        self.runner_up = self.verdict.get("runner_up") or {}
        first = [self.pick, self.runner_up.get("id")]
        self.products = sorted(doc["products"], key=lambda p: first.index(p["id"]) if p["id"] in first else len(first))
        self.by_id = {p["id"]: p for p in self.products}
        self.comparison = Comparison(self.products, doc["rows"], doc.get("cards", []))
        self.priorities = doc.get("priorities", [])
        self.source_number = {s["id"]: i for i, s in enumerate(doc["sources"], 1)}
        named = ", ".join(f"{p['name']} {p['url']}" for p in self.products)
        # Со ссылками вопрос поймёт и чат того, кому страницу переслали.
        self.context = f" (из сравнения «{doc['title']}»: {named})"

    def answer(self):
        """Собирает всё, что зависит от цены этого покупателя."""
        return "\n".join(part() for part in (self.advice, self.wishes, self.assumptions, self.others, self.differences, self.drawbacks))

    # Имена и цены

    @staticmethod
    def market(product):
        return MARKET_NAMES[product_key(product["url"])[0]]

    def name(self, pid):
        product = self.by_id[pid]
        return f"{bare_name(product)} на {self.market(product)}"

    def photo(self, pid):
        """Фото лежит в стилях один раз, поэтому показать его можно сколько угодно раз."""
        return tag("div", "", f"photo photo-{pid}", role="img", aria_label=self.name(pid)) if self.pictures.get(pid) else ""

    @staticmethod
    def money(price, amount):
        return ("от" + NBSP if price.get("from") else "") + rubles(amount)

    @staticmethod
    def fees(price):
        """Называет доплаты. О неизвестной доставке страница говорит один раз, в оговорке."""
        fee = price.get("delivery_fee")
        parts = [] if fee is None else [f"и {rubles(fee)} за доставку" if fee else "доставка бесплатная"]
        if price.get("customs_fee"):
            parts.append(f"и {rubles(price['customs_fee'])} пошлины")
        return ", ".join(parts)

    def needs_card(self, p):
        """Говорит, что этот вариант советуем только с картой: тогда и цена в ссылке по карте."""
        return p["id"] == self.runner_up.get("id") and "card" in self.runner_up

    def price_button(self, p):
        """Пишет цену этого покупателя и площадку. Нет такой цены — кнопка просто ведёт на товар."""
        if self.needs_card(p):
            price = p["price"]
            return f"{self.money(price, price['card_amount'])} на {self.market(p)} {CARD_SHORT[price['card_for']]}"
        amount = self.comparison.amount(YOUR_PRICE, p["id"])
        return f"{self.money(p['price'], amount)} на {self.market(p)}" if amount else f"Открыть на {self.market(p)}"

    def price_terms(self, p):
        """Говорит, кому цена в кнопке и сколько заплатит тот, у кого другие условия."""
        price = p.get("price")
        if not price:
            return typo(sentence(p["price_note"]))
        amount, by_card = price.get("amount"), price.get("card_amount")
        with_card = f"{CARD_FOR[price['card_for']]} {self.money(price, by_card)}" if is_num(by_card) else ""
        if not is_num(amount):
            terms = ["" if self.needs_card(p) else with_card, "Цена для всех неизвестна"]
        elif self.needs_card(p):
            terms = [f"Для всех {self.money(price, amount)}"]
        elif self.comparison.amount(YOUR_PRICE, p["id"]) == amount:
            terms = ["Цена для всех", with_card]
        else:
            terms = [CARD_FOR[price["card_for"]], f"Для всех {self.money(price, amount)}"]
        return typo(" ".join(map(sentence, filter(None, [*terms, price.get("note"), self.fees(price)]))))

    @staticmethod
    def seen_at(price):
        moment = moscow_time(price["as_of"])
        return f"Цену видели {day(moment)} в {moment:%H:%M}."

    def labels_of(self, pid):
        return [b["label"] for b in self.verdict.get("best_for", []) if b["id"] == pid]

    # Совет

    def topic(self):
        return tag("p", typo(self.doc["title"]), "topic")

    def twin(self):
        """Возвращает товар совета на второй площадке, если это точно он же."""
        for twin in self.doc.get("twins", []):
            if twin["same"] and self.pick in twin["products"]:
                return next(pid for pid in twin["products"] if pid != self.pick)
        return None

    def advice(self):
        v, p = self.verdict, self.by_id[self.pick]
        label = "Наш совет, но почти поровну" if self.is_close() else "Наш совет"
        text = [tag("p", label, "label"), tag("h1", typo(v["headline"])), tag("p", typo(f"{sentence(v['why'])} {sentence(v['but'])}"), "why"),
                link(p["url"], self.price_button(p), "btn main"), tag("p", f"{self.price_terms(p)} {typo(self.seen_at(p['price']))}", "terms")]
        return tag("article", self.sides() + tag("div", "".join(text), "advice-text"), "advice")

    def sides(self):
        """Ставит рядом совет и его же на второй площадке. Второго нет — совет один."""
        pids = sorted(filter(None, [self.pick, self.twin()]), key=lambda pid: self.market(self.by_id[pid]))
        name = tag("p", typo(bare_name(self.by_id[self.pick])), "advice-name")
        switch = tag("label", "<i></i>" + tag("span", typo(self.card_label)), "card-switch no-print", for_="card") if self.card_label else ""
        return tag("div", name + tag("div", "".join(map(self.side, pids)), "sides") + switch, "advice-goods")

    def side(self, pid):
        p = self.by_id[pid]
        price, amount = p.get("price") or {}, self.comparison.amount(YOUR_PRICE, pid)
        who = CARD_SHORT[price["card_for"]] if amount and amount == price.get("card_amount") else "для всех"
        cost = tag("b", self.money(price, amount)) + tag("span", who) if amount else tag("b", "—")
        here = tag("p", "Берите здесь", "here") if pid == self.pick else ""
        photo = self.photo(pid)
        cls = " ".join(filter(None, ["side", "take" if here else "", "" if photo else "bare"]))
        return tag("section", tag("h2", self.market(p)) + photo + tag("p", cost, "cost") + here, cls)

    def wishes(self):
        """Показывает, что вышло по каждому пожеланию у совета и у других."""
        if not self.priorities:
            return ""
        rows = {r["key"]: r for r in [*map(self.price_row, self.comparison.price_keys()), *self.doc["rows"]]}
        rivals = [p for p in self.products if p["id"] not in (self.pick, self.twin())]
        cells = ""
        for wish in self.priorities:
            row = rows[wish["row"]]
            won = self.pick in self.comparison.winners(wish["row"])
            others = "".join(tag("p", typo(f"{bare_name(p)}: ") + self.value(row, row["values"][p["id"]]), "rival") for p in rivals)
            cells += tag("li", tag("h3", typo(wish["label"])) + tag("p", tag("span", self.value(row, row["values"][self.pick]), "won" if won else ""), "big") + others)
        return tag("section", tag("h2", "Что вы просили") + tag("ul", cells, "wishes"))

    def assumptions(self):
        """Стоит сразу под советом: без этого его можно понять неверно."""
        lines = [" ".join(map(sentence, assumed))] if (assumed := self.doc.get("assumptions")) else []
        if cards := self.comparison.cards:
            lines.append(f"Цены взяли {' и '.join(CARD_FOR[card] for card in sorted(cards))}, где она действует.")
        elif CARD_PRICE in self.comparison.price_keys():
            lines.append("Сравнили цены для всех: какие у вас карты, мы не знаем.")
        if self.comparison.unknown_delivery:
            markets = sorted({self.market(self.by_id[pid]) for pid in self.comparison.unknown_delivery})
            lines.append(f"Цены сравнили без доставки: сколько она стоит на {' и '.join(markets)}, мы не знаем. Проверьте перед оплатой.")
        lines += [f"{self.twin_names(twin)}: похожие товары, но один ли это товар, не подтверждено. {sentence(twin['note'])}"
                  for twin in self.doc.get("twins", []) if not twin["same"]]
        return tag("div", "".join(tag("p", typo(line), "note") for line in lines), "assumed") if lines else ""

    def twin_names(self, twin):
        return " и ".join(self.name(pid) for pid in twin["products"])

    # Остальные товары

    def others(self):
        rest = [p for p in self.products if p["id"] != self.pick and not (self.card_label and p["id"] == self.twin())]
        if not rest:
            return ""
        title = "Другой вариант" if len(rest) == 1 else "Другие варианты"
        return tag("section", tag("h2", title) + tag("ul", "".join(map(self.other, rest)), "items"), "others")

    def other(self, p):
        pid, tagline = p["id"], p.get("tagline")
        role = " · ".join(self.labels_of(pid))
        if pid == self.runner_up.get("id"):
            heading, about = sentence(self.runner_up["when"]).rstrip("."), tagline
            role = role or "Второй вариант"
        else:
            heading, about = tagline, None
        name = self.name(pid) if heading else ""
        lines = [tag("p", typo(role), "role") if role else "", tag("h3", typo(heading or self.name(pid))),
                 tag("p", typo(". ".join(filter(None, [name, about])))) if name else "",
                 tag("p", link(p["url"], self.price_button(p)) + " →", "price-link"), tag("p", self.price_terms(p), "muted")]
        return tag("li", self.photo(pid) + tag("div", "".join(lines), "item-text"))

    # Чем отличаются

    def differences(self):
        many = len(self.products) > 2
        head = tag("tr", tag("th", tag("span", "Что сравнили", "sr")) + "".join(tag("th", self.column_name(p), scope="col") for p in self.products))
        body, can_hide = "", False
        for index, (group, members) in enumerate(grouped([*map(self.price_row, self.comparison.price_keys()), *self.doc["rows"]])):
            members = list(members)
            shared = [self.is_shared(r) for r in members]
            can_hide = can_hide or any(shared)
            # На телефоне шапка уезжает вместе с таблицей, поэтому имена повторяются в каждой группе.
            names = [typo(bare_name(p)) + " " + self.market(p) if many and index else "" for p in self.products]
            body += tag("tr", tag("th", tag("span", typo(group)), scope="rowgroup") + "".join(tag("td", name, aria_hidden="true") for name in names),
                        "group same" if all(shared) else "group")
            body += "".join(map(self.row, members, shared))
        switch = tag("label", '<input type="checkbox" class="only-diff"> Только отличия', "switch no-print") if can_hide else ""
        table = tag("table", tag("thead", head) + tag("tbody", body), style=f"--products:{len(self.products)}")
        frame = tag("div", table, "diff many" if many else "diff", **({"role": "region", "aria-label": "Сравнение", "tabindex": "0"} if many else {}))
        close = tag("span", "Почти поровну", "tag") if self.is_close() else ""
        proven = "".join(tag("p", typo(line), "note") for line in self.proven_twins())
        return tag("section", tag("h2", "Чем отличаются" + close) + self.score() + switch + frame + proven, "wide")

    def column_name(self, p):
        amount = self.comparison.amount(YOUR_PRICE, p["id"])
        return self.photo(p["id"]) + typo(self.name(p["id"])) + tag("small", self.money(p["price"], amount) if amount else "—")

    def is_shared(self, r):
        """Говорит, что строка у всех одинакова и ни на что не повлияла."""
        key = r["key"]
        used = key in PRICE_LABELS or key in self.verdict["because"] or key in [p["row"] for p in self.priorities]
        return not used and len({json.dumps(c["v"]) for c in r["values"].values()}) == 1

    def wishes_won(self):
        """Считает, в скольких пожеланиях каждый товар лучше. Только счёт, без баллов."""
        winners = [self.comparison.winners(p["row"]) for p in self.priorities]
        return {pid: sum(pid in won for won in winners) for pid in self.by_id}

    def unclear_wishes(self):
        return [p["label"] for p in self.priorities
                if not self.comparison.winners(p["row"]) and not self.comparison.is_tie(p["row"])]

    def is_close(self):
        """Говорит, что по пожеланиям другие товары не хуже совета. Он же на второй площадке не в счёт."""
        won = self.wishes_won()
        same = {pid for twin in self.doc.get("twins", []) if twin["same"] and self.pick in twin["products"] for pid in twin["products"]}
        rivals = [count for pid, count in won.items() if pid not in {self.pick, *same}]
        return bool(self.priorities and rivals) and not self.unclear_wishes() and all(count == won[self.pick] for count in rivals)

    def score(self):
        if not self.priorities:
            return ""
        won, total, unclear = self.wishes_won(), len(self.priorities), self.unclear_wishes()
        equal = [p["label"] for p in self.priorities if self.comparison.is_tie(p["row"])]
        lines = []
        if self.is_close():
            lines.append(CLOSE_CALL)
        elif best := max(won.values()):
            leaders = [self.name(pid) for pid, count in won.items() if count == best]
            lines.append(f"По вашим пожеланиям впереди {' и '.join(leaders)}: лучше в {best} из {total}.")
        if equal and not self.is_close():
            lines.append(f"Поровну: {self.quoted(equal)}.")
        if unclear:
            lines.append(f"Лучший не определён: {self.quoted(unclear)}. Посмотрите значения в таблице.")
        return tag("p", typo(" ".join(lines)))

    @staticmethod
    def quoted(labels):
        return ", ".join(f"«{label}»" for label in labels)

    def price_row(self, key):
        """Собирает строку цен из товаров, чтобы таблица и карточки не разошлись."""
        ranked = self.comparison.is_ranked(key)
        values = {}
        for p in self.products:
            price, amount = p.get("price") or {}, self.comparison.amount(key, p["id"])
            if amount is None:
                values[p["id"]] = {"v": None, "note": p.get("price_note") or (price.get("note") if key != CARD_PRICE else "Такой цены нет")}
                continue
            by_card = key == CARD_PRICE or key == YOUR_PRICE and amount == price.get("card_amount")
            who = CARD_FOR[price["card_for"]] if by_card else "для всех" if key == YOUR_PRICE else None
            values[p["id"]] = {"v": self.comparison.total(key, p["id"]), "display": self.money(price, amount), "source": price["source"],
                               "note": ", ".join(filter(None, [who, None if key == CARD_PRICE else self.fees(price), price.get("note")]))}
        without_delivery = " без доставки" if self.comparison.unknown_delivery and ranked else ""
        return {"key": key, "label": PRICE_LABELS[key] + without_delivery, "group": "Цена", "better": "lower" if ranked else None, "values": values}

    def row(self, r, shared):
        winners = self.comparison.winners(r["key"])
        cells = "".join(tag("td", self.cell(r, r["values"][pid], pid in winners), "win" if pid in winners else "") for pid in self.by_id)
        return tag("tr", tag("th", tag("span", typo(r["label"]) + self.why_row(r)), scope="row") + cells, "same" if shared else "")

    def why_row(self, r):
        """Объясняет под названием строки, почему она здесь важна."""
        wishes = [p["label"] for p in self.priorities if p["row"] == r["key"]]
        why = [f"Ваше пожелание: {self.quoted(wishes)}"] if wishes else ["Повлияло на совет"] if r["key"] in self.verdict["because"] else []
        if (r.get("better") or wishes) and self.comparison.is_tie(r["key"]):
            why.insert(0, "Поровну")
        return tag("small", typo(". ".join(why))) if why else ""

    def cell(self, r, c, won):
        note = tag("small", typo(c["note"])) if c.get("note") else ""
        if c["v"] is None and "display" not in c:
            return "—" + note
        return tag("span", self.value(r, c), "val") + (tag("span", " лучше", "sr") if won else "") + self.cite(c["source"]) + note

    @staticmethod
    def value(r, c):
        v = c["v"]
        if "display" in c:
            return typo(c["display"])
        if v is None:
            return "—"
        if isinstance(v, bool):
            return "Да" if v else "Нет"
        if is_num(v):
            return number(v) + (NBSP + typo(r["unit"]) if r.get("unit") else "")
        return typo(day(date.fromisoformat(v)) if is_delivery_day(c) else v)

    def cite(self, sid):
        return tag("sup", tag("a", str(self.source_number[sid]), href=f"#src-{sid}", aria_label=f"Источник {self.source_number[sid]}"))

    def proven_twins(self):
        """Объясняет под таблицей, почему два товара с разных площадок названы одним."""
        for twin in self.doc.get("twins", []):
            if twin["same"]:
                signs = ", ".join(sign["label"].lower() for sign in twin["signs"])
                yield f"{self.twin_names(twin)}: один и тот же товар. В карточках совпали бренд, модель, {signs}."

    # Недостатки

    def drawbacks(self):
        pick = self.by_id[self.pick]
        flaws = "".join(self.flaw(pick, item) for item in pick.get("cons", []))
        pros = self.points(pick, ("pros",))
        title = "Минусы, с которыми можно жить" if flaws else "Чем хорош наш совет"
        between = tag("h3", "Зато") if flaws and pros else ""
        own = tag("section", tag("h2", title) + flaws + between + pros) if flaws or pros else ""
        rest = "".join(tag("h3", typo(self.name(p["id"]))) + self.points(p, ("pros", "cons")) for p in self.products[1:] if p.get("pros") or p.get("cons"))
        return own + (tag("section", tag("h2", "Плюсы и минусы остальных") + rest) if rest else "")

    def flaw(self, product, item):
        """Недостаток жирным, сколько человек о нём пишут и чем его обойти."""
        if isinstance(item, str):
            return tag("p", tag("b", typo(sentence(item))), "flaw")
        said, instead = self.said_by(product, item), item.get("instead")
        proof = (typo(f"Об этом пишут в {said}.") if said else "") + self.cite(item["source"])
        return tag("p", " ".join(filter(None, [tag("b", typo(sentence(item["text"]))), proof, typo(sentence(instead)) if instead else ""])), "flaw")

    def said_by(self, product, item):
        """Считает, в скольких прочитанных отзывах это сказано."""
        if not (cited := item.get("reviews")):
            return ""
        read = self.answers.reviews(product_key(product["url"])).values()
        what = "отзывов с низкой оценкой" if all(r["rating"] <= LOW_RATING for r in read) else "отзывов"
        return f"{len(cited)} из {len(read)} прочитанных {what}"

    def points(self, product, fields):
        items = "".join(self.point(product, item, field) for field in fields for item in product.get(field, []))
        return tag("ul", items, "points") if items else ""

    def point(self, product, item, field):
        sign = tag("span", "Плюс: " if field == "pros" else "Минус: ", "sr")
        if isinstance(item, str):
            return tag("li", tag("span", sign + typo(item)), field)
        said = self.said_by(product, item)
        return tag("li", tag("span", sign + typo(item["text"] + (f": {said}" if said else "")) + self.cite(item["source"])), field)

    # Вопросы и источники

    @staticmethod
    def ask_button(label, prompt):
        return tag("button", typo(label), "btn quiet", type="button", data_ask=prompt)

    def asks(self):
        buttons = [self.ask_button(q, q + self.context) for q in self.doc.get("ask", [])]
        buttons += [self.ask_button(f"Про {self.name(p['id'])}…", f"Вопрос о товаре «{p['name']}»{self.context}: ") for p in self.products]
        buttons.append(self.ask_button("Свой вопрос…", f"Вопрос о сравнении{self.context}: "))
        return tag("section", tag("h2", "Спросить Claude") + tag("p", "Кнопка скопирует вопрос вместе с товарами. Вставьте его в чат с Claude.")
                   + tag("div", "".join(buttons), "asks"), "no-print", data_needs_script=True, hidden=True)

    def footer(self):
        sources = "".join(tag("li", (link(s["url"], s["title"]) if s.get("url") else typo(s["title"])) + f", {KINDS[s['kind']]}", id=f"src-{s['id']}") for s in self.doc["sources"])
        parts = [tag("p", tag("b", "Откуда цифры")), tag("ol", sources)]
        if missing := self.doc.get("sources_missing"):
            parts.append(tag("p", typo("Не удалось прочитать. " + " ".join(map(sentence, missing)))))
        written = date.fromisoformat(self.doc["date"])
        parts += [tag("p", typo(f"Сравнили {day(written)} {written.year} года. Цены и доставка для Москвы, время московское. Купоны, баллы и личные скидки не учтены.")),
                  tag("p", "Данные даёт " + link(MPDATA, "MPData") + typo(", это наш сервис: 1 000 кредитов в месяц бесплатно, без карты.")),
                  tag("p", link(REPO, "Сравнить свои товары"))]
        return tag("footer", "".join(parts), "foot")


def styles():
    """Собирает вид страницы: шрифт лежит внутри, чтобы файл открывался без сети."""
    faces = "".join(
        f"@font-face{{font-family:'{family}';font-weight:400 900;font-display:swap;src:url(data:font/woff2;base64,"
        + base64.b64encode((ASSETS / f"{file}.woff2").read_bytes()).decode() + ")}"
        for family, file in FONTS.items()
    )
    return faces + (ASSETS / "page.css").read_text(encoding="utf-8")


def with_card(doc):
    """Возвращает то же сравнение для человека с картой из runner_up: тот же товар берут на второй площадке."""
    verdict = doc["verdict"]

    def your(key):
        return YOUR_PRICE if key in PRICE_ROWS else key

    return {
        **doc,
        "cards": [*doc.get("cards", []), verdict["runner_up"]["card"]],
        "priorities": [{**wish, "row": your(wish["row"])} for wish in doc.get("priorities", [])],
        "verdict": {
            **{key: value for key, value in verdict.items() if key != "runner_up"},
            "pick": verdict["runner_up"]["id"],
            "because": list(dict.fromkeys(map(your, verdict["because"]))),
            "best_for": [label for label in verdict.get("best_for", []) if label["row"] not in PRICE_ROWS],
        },
    }


def pages(doc, answers, pictures):
    """Возвращает страницу без карты и, если карта переносит покупку того же товара, страницу с картой."""
    page = Page(doc, answers, pictures)
    runner_up = page.runner_up
    if "card" not in runner_up or runner_up["id"] != page.twin():
        return page, None
    doc_with_card = with_card(doc)
    checker = validate_compare.Checker(doc_with_card, answers)
    checker.run()
    if checker.errors:
        print("Галочки про карту на странице не будет:", "; ".join(checker.errors))
        return page, None
    label = sentence(re.sub(r"^если (?=есть )", "", runner_up["when"])).rstrip(".")
    return Page(doc, answers, pictures, label), Page(doc_with_card, answers, pictures, label)


def body(page, card_page):
    if card_page:
        answer = ("<input type=\"checkbox\" id=\"card\" class=\"sr\">" + tag("div", page.answer(), "no-card") + tag("div", card_page.answer(), "with-card"))
    else:
        answer = page.answer()
    return "\n".join([page.topic(), answer, page.asks(), page.footer()])


def main(src, dst, answers_dir):
    if validate_compare.main(src, answers_dir):
        return 1
    doc, answers = json.loads(Path(src).read_text(encoding="utf-8")), Answers(answers_dir)
    found = photos.embed([answers.image_url(product_key(p["url"])) for p in doc["products"]])
    pictures = {p["id"]: picture for p, picture in zip(doc["products"], found)}
    page, card_page = pages(doc, answers, pictures)
    html = (ASSETS / "compare-template.html").read_text(encoding="utf-8")
    shown = "".join(f".photo-{pid}{{background-image:url({picture})}}" for pid, picture in pictures.items() if picture)
    for place, content in (("/*page*/", styles() + shown), ("<!--title-->", typo("Что взять: " + doc["title"])), ("<!--page-->", body(page, card_page))):
        html = html.replace(place, content)
    Path(dst).write_text(html, encoding="utf-8")
    if missing := [page.name(pid) for pid in page.by_id if not pictures[pid]]:
        print(f"Без фото: {', '.join(missing)}. Картинки не скачались или их нет в ответе, остальное на странице есть.")
    print(f"Страница готова: {dst} ({len(html) // 1024} КБ).")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 4:
        print("Запуск: python3 scripts/render_page.py compare.json compare.html <папка с ответами MPData>")
        raise SystemExit(2)
    raise SystemExit(main(*sys.argv[1:]))
