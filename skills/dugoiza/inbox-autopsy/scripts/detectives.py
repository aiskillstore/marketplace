"""Deterministic 0-token full-mailbox stratigraphy, causal butterfly chains, synchronicity, money & spam detectors.

Covers 100% of a mailbox across 5 geological veins (`vein`):
1. `detonators`    — Short trigger emails & multi-year Butterfly-Effect Domino Chains (`detonator`)
2. `knowledge`     — Knowledge Evolution Streams, Notes to Future Self (`note_to_self`), 3:00 AM Impulses (`night_owl_impulse`), Forgotten Micro-Obsessions (`forgotten_pet_project`)
3. `synchronicity` — Two-Strangers Shared Rare Links (`shared_artifact_synchronicity`), Trip × Old Friend (`travel_network_match`), Six-Degrees Domain Bridges (`domain_bridge`), Human Gravity & Reply Physics (`reply_asymmetry`, `broken_promise`, `dropped_warm_thread`, `relationship_decay`)
4. `money`         — Gold Veins: Urgent Unpaid Bookings (`unpaid_booking`), Trial Timebombs (`trial_timebomb`), Silent Price Creep (`silent_price_creep`), Zombie Subscriptions (`zombie_subscription`), EC261 & Stalled Refunds (`unclaimed_refund_ec261`), Outbound Unpaid Invoices (`unpaid_invoice`), Active Hardware Warranties (`active_warranty`)
5. `spam`          — Ash Sediment: Bulk Newsletter Strata & 1-Click Unsubscribe Map (`spam_cluster`), Dormant Digital Ghosts (`shadow_account`), and Quarantined Hidden-CSS Prompt Injections (`prompt_injection_fossil`)

Zero external dependencies (Python 3.10+ stdlib only).
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import re
import sqlite3
import statistics
import sys
from urllib.parse import urlsplit

if __package__ in {None, ""}:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


_FREEMAIL_DOMAINS = frozenset(
    {
        "gmail.com",
        "googlemail.com",
        "yandex.ru",
        "ya.ru",
        "yandex.com",
        "mail.ru",
        "bk.ru",
        "inbox.ru",
        "list.ru",
        "rambler.ru",
        "icloud.com",
        "me.com",
        "outlook.com",
        "hotmail.com",
        "live.com",
        "yahoo.com",
        "proton.me",
        "protonmail.com",
        "aol.com",
        "gmx.com",
        "gmx.de",
    }
)

_GENERIC_URL_HOSTS = frozenset(
    {
        "zoom.us",
        "meet.google.com",
        "docs.google.com",
        "drive.google.com",
        "calendar.google.com",
        "mail.google.com",
        "calendly.com",
        "cal.com",
        "teams.microsoft.com",
    }
)

_PROMISE_RE = re.compile(
    r"(?:"
    r"\b(?:я\s+)?(?:пришлю|скину|отправлю|направлю|подготовлю|вышлю|вернусь\s+с\s+ответом|посмотрю\s+и\s+отпишусь)"
    r"(?:\s+(?:сегодня|завтра|послезавтра|на\s+неделе|до\s+конца\s+недели|в\s+понедельник|в\s+ближайшие\s+дни|чуть\s+позже|вечером))?"
    r"|\b(?:i['’]?ll|i\s+will|let\s+me)\s+(?:send(?:\s+over|\s+you)?|share(?:\s+the)?|shoot\s+over|follow\s+up\s+with|get\s+back\s+to\s+you\s+with|put\s+together)\b"
    r")",
    re.IGNORECASE,
)

_OPPORTUNITY_CUE_RE = re.compile(
    r"(?:интро|знакомлю\s+вас|предложени\w+\s+о\s+сотрудничестве|партн[её]рств\w*|книг\w+|глав\w+|подкаст\w*|"
    r"давай\s+созвонимся|обсудить\s+проект|поговорить\s+с\s+тобой|совместн\w+\s+r&d|приглашени\w+\s+к\s+совместн\w+|"
    r"\bintro(?:ducing|duction)?\b|\bwarm\s+intro\b|\bpartnership\b|\bwould\s+love\s+to\s+chat\b)",
    re.IGNORECASE,
)

_PET_PROJECT_RE = re.compile(
    r"(?:domain\s+registration\s+confirmation|production\s+deployment\s+ready|repository\s+created|"
    r"домен\s+зарегистрирован|ваш\s+домен\s+[a-z0-9.-]+\s+активирован)"
    r"[^.\n]{0,110}?([a-z0-9-]{3,32}\.(?:io|dev|app|ai|garden|xyz|org|tech|ru))",
    re.IGNORECASE,
)

_SHADOW_GHOST_RE = re.compile(
    r"\b(?:amazon\s+web\s+services|aws\.amazon\.com|digitalocean|hetzner|github|gitlab|heroku|vercel|"
    r"binance|kraken|coinbase|namecheap|cloudflare)\b",
    re.IGNORECASE,
)

_WELCOME_ACCOUNT_RE = re.compile(
    r"(?:welcome\s+to|verify\s+your\s+email|confirm\s+your\s+(?:email|account)|account\s+created|account\s+is\s+ready|"
    r"добро\s+пожаловать|подтвердите\s+(?:email|почту|регистрацию)|аккаунт\s+создан)",
    re.IGNORECASE,
)

# Financial / Gold-Vein Regexes
_UNPAID_BOOKING_RE = re.compile(
    r"(?:ссылка\s+на\s+оплату\s+бронирования|ожидает\s+оплаты|необходимо\s+оплатить|оплатите\s+бронь|"
    r"будет\s+автоматически\s+аннулирована|awaiting\s+payment|complete\s+your\s+payment|pay\s+for\s+your\s+booking)",
    re.IGNORECASE,
)
_PAID_RECEIPT_RE = re.compile(
    r"(?:кассовый\s+чек|оплата\s+прошла\s+успешно|итого\s+оплачено|приход\s+электронный|заказ\s+оплачен|"
    r"тариф\s+оплачен|оплачено\s*:|paid\s+in\s+full|payment\s+received|payment\s+successful)",
    re.IGNORECASE,
)
_TRIAL_START_RE = re.compile(
    r"(?:free\s+trial.*?(?:started|begun)|automatically\s+renew\s+at|пробн\w+\s+период.*?(?:начался|активирован))",
    re.IGNORECASE | re.DOTALL,
)
_TRIAL_CANCEL_RE = re.compile(
    r"(?:has\s+been\s+cancelled|subscription\s+cancelled|auto-?renewal\s+turned\s+off|will\s+not\s+be\s+charged|"
    r"подписка\s+отменена|автопродление\s+отключено)",
    re.IGNORECASE,
)
_RECURRING_SUB_RE = re.compile(
    r"(?:recurring\s+monthly|monthly\s+(?:plan|subscription)|receipt\s+from|автоплат[её]ж|продлени\w+\s+подписки|чек\s+за\s+подписку)",
    re.IGNORECASE,
)
_EC261_OR_REFUND_RE = re.compile(
    r"(?:ec\s*261|eu\s+regulation\s+261|delayed\s+by\s+[3-9]\s+hours|compensation|"
    r"возврат\s+одобрен|укажите\s+реквизиты\s+для\s+возврата|компенсаци\w+\s+за\s+задержку)",
    re.IGNORECASE,
)
_OUTBOUND_INVOICE_RE = re.compile(
    r"(?:сч[её]т\s+на\s+оплату|направляю\s+сч[её]т|invoice\s+#|attached\s+invoice)",
    re.IGNORECASE,
)
_INVOICE_ID = r"(?:сч[её]т(?:\s+на\s+оплату)?|invoice)\s*(?:№|#)\s*([\w]+(?:[-/][\w]+)*)"
_INVOICE_ID_RE = re.compile(_INVOICE_ID, re.I)
_PAYMENT_REPORT_RE = re.compile(
    r"(?:^|[.!]\s+)(?:мы\s+|we\s+)?(?:оплатили|paid)\s+" + _INVOICE_ID + r"(?=\s|[.,!]|$)(?![^.\n]*\?)",
    re.I | re.M,
)
_PAYMENT_PENDING_RE = re.compile(
    r"(?:оплат[ау]\s+(?:пока\s+)?(?:не\s+согласован[аы]?|не\s+согласовали|на\s+согласовании)|"
    r"ещ[её]\s+не\s+оплатили|payment\s+(?:is\s+)?pending)\b", re.I,
)
_WARRANTY_RE = re.compile(
    r"(?:гаранти\w+\s+\d+\s*мес|расширенн\w+\s+гаранти\w+|extended\s+warranty|\d+-year\s+warranty|серийный\s+номер|serial\s+number)",
    re.IGNORECASE,
)

_CITY_GAZETTEER: tuple[tuple[str, str, re.Pattern[str], re.Pattern[str]], ...] = (
    (
        "Мюнхен / Munich",
        "[Город #1]",
        re.compile(r"\b(?:мюнхен\w*|munich|münchen|muc)\b", re.IGNORECASE),
        re.compile(
            r"(?:в\s+мюнхене|из\s+мюнхена|живу\s+в\s+мюнхене|офис\s+в\s+мюнхене|"
            r"\bin\s+munich\b|\bbased\s+in\s+munich\b|\bmunich\s+office\b|\byou['’]?re\s+in\s+munich\b)",
            re.IGNORECASE,
        ),
    ),
    (
        "Казань / Kazan",
        "[Город #2]",
        re.compile(r"\b(?:казан[ьию]|kazan|kzn)\b", re.IGNORECASE),
        re.compile(
            r"(?:в\s+казани|из\s+казани|будешь\s+в\s+казани|будете\s+в\s+казани|\bin\s+kazan\b)",
            re.IGNORECASE,
        ),
    ),
    (
        "Берлин / Berlin",
        "[Город #3]",
        re.compile(r"\b(?:берлин\w*|berlin)\b", re.IGNORECASE),
        re.compile(r"(?:в\s+берлине|из\s+берлина|\bin\s+berlin\b|\bbased\s+in\s+berlin\b)", re.IGNORECASE),
    ),
    (
        "Санкт-Петербург / St. Petersburg",
        "[Город #4]",
        re.compile(r"\b(?:санкт-петербург\w*|петербург\w*|питер\w*|спб|st\.?\s*petersburg)\b", re.IGNORECASE),
        re.compile(r"(?:в\s+питере|в\s+петербурге|в\s+санкт-петербурге|\bin\s+st\.?\s*petersburg\b)", re.IGNORECASE),
    ),
    (
        "Сочи / Sochi",
        "[Город #5]",
        re.compile(r"\b(?:сочи|адлер\w*|красн\w+\s+полян\w*|sochi)\b", re.IGNORECASE),
        re.compile(r"(?:в\s+сочи|в\s+красной\s+поляне|\bin\s+sochi\b)", re.IGNORECASE),
    ),
    (
        "Токио / Tokyo",
        "[Город #6]",
        re.compile(r"\b(?:токио|tokyo|haneda|narita|япони\w*|киото)\b", re.IGNORECASE),
        re.compile(r"(?:в\s+токио|в\s+японию|\bin\s+tokyo\b|\bbased\s+in\s+tokyo\b)", re.IGNORECASE),
    ),
    (
        "Лиссабон / Lisbon",
        "[Город #7]",
        re.compile(r"\b(?:лиссабон\w*|lisbon|lisboa)\b", re.IGNORECASE),
        re.compile(r"(?:в\s+лиссабоне|\bin\s+lisbon\b|\bbased\s+in\s+lisbon\b)", re.IGNORECASE),
    ),
    (
        "Лондон / London",
        "[Город #8]",
        re.compile(r"\b(?:лондон\w*|london|heathrow)\b", re.IGNORECASE),
        re.compile(r"(?:в\s+лондоне|\bin\s+london\b|\bbased\s+in\s+london\b)", re.IGNORECASE),
    ),
)

_TRAVEL_TICKET_RE = re.compile(
    r"(?:маршрутн\w+\s+квитанци\w*|электронн\w+\s+билет|бронировани\w+\s+отел\w*|подтверждение\s+бронирования|"
    r"заезд\s*:|вылет\s*:|посадочн\w+\s+талон|"
    r"flight\s+confirmation|booking\s+confirmation|e-ticket\s+receipt|itinerary|check-in\s+date|boarding\s+pass)",
    re.IGNORECASE,
)

_KNOWLEDGE_STREAMS_DEF: tuple[tuple[str, str, str, re.Pattern[str]], ...] = (
    (
        "systems_graphs",
        "Системный дизайн и графы",
        "gold",
        re.compile(
            r"(?:архитектур\w*|системн\w+|граф\w*|распредел\w+|памят\w*|стратиграф\w*|"
            r"\barchitecture\b|\bsystem\b|\bgraph\w*|\bmemory\b|\blocal-first\b|\bstratigraph\w*)",
            re.IGNORECASE,
        ),
    ),
    (
        "ai_agents",
        "Нейросети и ИИ-агенты",
        "violet",
        re.compile(
            r"(?:нейросет\w*|ии-?агент\w*|агент\w*|инференс\w*|индексатор\w*|бенчмарк\w*|"
            r"\bai\b|\bllm\w*|\bagent\w*|\binference\b|\brust\b|\bkernel\w*|\bneural\b)",
            re.IGNORECASE,
        ),
    ),
    (
        "hardware_radio",
        "Железо и радиомаяки",
        "cyan",
        re.compile(
            r"(?:стратосфер\w*|метеозонд\w*|антенн\w*|радиолини\w*|маяк\w*|телеметри\w*|бпла|железо|"
            r"\blora\b|\bpcb\b|\bfirmware\b|\bkeyboard\b|\bsplit-ortho\b|\bmacbook\b|\bhardware\b)",
            re.IGNORECASE,
        ),
    ),
    (
        "routes_cities",
        "Маршруты и города",
        "emerald",
        re.compile(
            r"(?:поезд\w*|рейс\w*|маршрут\w*|билет\w*|отел\w*|токио|япони\w*|кандзи|мюнхен\w*|казан[ьию]|берлин\w*|сочи|"
            r"\bflight\b|\btokyo\b|\bmunich\b|\bberlin\b|\bitinerary\b|\bhotel\b)",
            re.IGNORECASE,
        ),
    ),
)

_EMAIL_ADDR_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_URL_ANY_RE = re.compile(r"https?://\S+", re.IGNORECASE)
_DOMAIN_TOKEN_RE = re.compile(
    r"\b[a-z0-9][a-z0-9-]{2,32}\.(?:io|dev|app|ai|garden|xyz|org|tech|ru|ch|de|com|net|biz)\b",
    re.IGNORECASE,
)
_ORDER_CODE_RE = re.compile(r"(?:№|#|\bPNR\s*:?\s*|\bbooking\s*:?\s*)([A-Z0-9-]{2,18})", re.IGNORECASE)
_SERIAL_RE = re.compile(r"((?:серийный\s+номер|serial(?:\s+number)?)\s*:?\s*)([A-Z0-9-]{6,20})", re.IGNORECASE)
_SALUTATION_NAME_RE = re.compile(
    r"\b((?:здравствуйте|привет|добрый\s+день|уважаем\w+|прости|hi|hello|dear|hey)\s*,\s*)([А-ЯЁA-Z][а-яёa-zA-Z-]{2,})",
    re.IGNORECASE,
)
_GENERIC_STOPWORDS = frozenset(
    {
        "лаборатория",
        "команда",
        "клуб",
        "школа",
        "поддержка",
        "отель",
        "сити",
        "плюс",
        "премиум",
        "финансовый",
        "отдел",
        "платформа",
        "офд",
        "аэрофлот",
        "registry",
        "support",
        "notifications",
        "reservations",
        "services",
        "account",
        "studio",
        "team",
        "billing",
        "orders",
        "booking",
        "weekly",
        "daily",
        "digest",
        "promo",
        "rewards",
        "partner",
        "hotel",
        "flight",
        "update",
        "exchange",
    }
)

_CAUSAL_STOPWORDS = frozenset(
    {
        "привет",
        "здравствуйте",
        "добрый",
        "спасибо",
        "давайте",
        "давай",
        "вопрос",
        "короткий",
        "после",
        "очень",
        "просто",
        "сейчас",
        "завтра",
        "сегодня",
        "вечером",
        "письмо",
        "письма",
        "отлично",
        "коллеги",
        "нужно",
        "можно",
        "будет",
        "когда",
        "через",
        "потом",
        "только",
        "hello",
        "thanks",
        "thank",
        "would",
        "about",
        "after",
        "check",
        "please",
        "great",
        "email",
    }
)


def _format_currency(amount: float, currency: str) -> str:
    is_int = abs(amount - round(amount)) < 0.01
    if currency == "RUB":
        num_s = f"{int(round(amount)):,}".replace(",", " ") if is_int else f"{amount:,.2f}".replace(",", " ")
        return f"{num_s} ₽"
    if currency == "USD":
        num_s = f"{int(round(amount)):,}" if is_int else f"{amount:,.2f}"
        return f"${num_s}"
    if currency == "EUR":
        num_s = f"{int(round(amount)):,}" if is_int else f"{amount:,.2f}"
        return f"€{num_s}"
    if currency == "GBP":
        num_s = f"{int(round(amount)):,}" if is_int else f"{amount:,.2f}"
        return f"£{num_s}"
    return f"{amount:.2f} {currency}"


_PHONE_RE = re.compile(r"(?<!\d)(?:\+\d{1,3}|8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}(?!\d)")
_SOCIAL_HANDLE_RE = re.compile(r"(?<![A-Za-z0-9._%+-])@[A-Za-z][A-Za-z0-9_]{3,31}\b")
_IATA_AIRPORT_RE = re.compile(r"\b(?:SVO|DME|VKO|KZN|LED|AER|MUC|BER|HND|NRT|LHR|LIS)\b")
_DATE_WINDOW_RE = re.compile(
    r"(?:\b\d{1,2}[–-]\d{1,2}\s+(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\b"
    r"|\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+20\d{2}\b)",
    re.IGNORECASE,
)
_GLOBAL_GEO_SCRUB_RE = re.compile(
    r"(?:\b(?:мюнхен\w*|munich|münchen|marienplatz|казан[ьию]|kazan|берлин\w*|berlin(?:\s+hbf)?|"
    r"санкт-петербург\w*|петербург\w*|питер\w*|москв[аеуой]|сочи|красн\w+\s+полян\w*|"
    r"токио|tokyo|haneda|narita|киото|япони\w*|лиссабон\w*|lisbon|лондон\w*|london)\b)",
    re.IGNORECASE,
)
_RU_NAME_ENDINGS = frozenset("аяоеыиуюёмьй")


def _truncate_words(text: str, max_chars: int = 44) -> str:
    cleaned = re.sub(r"\s+", " ", text).strip()
    if len(cleaned) <= max_chars:
        return cleaned
    cut = cleaned[: max_chars - 1]
    sp = cut.rfind(" ")
    if sp >= max_chars // 2:
        cut = cut[:sp]
    return cut.rstrip(" ,;:-—") + "…"


def _name_stem_regex_fragment(token: str) -> str:
    """Build a Unicode word-bounded, capitalized stem pattern matching Russian/Latin inflections without hitting lowercase common words."""
    t = token.strip()
    if len(t) < 3:
        return ""
    if re.search(r"[А-ЯЁа-яё]", t):
        stem = t
        while len(stem) >= 4 and stem[-1].lower() in _RU_NAME_ENDINGS:
            stem = stem[:-1]
        cap_stem = re.escape(stem[0].upper() + stem[1:].lower())
        return rf"{cap_stem}[а-яё]{{0,3}}"
    cap_lat = re.escape(t[0].upper() + t[1:])
    return rf"{cap_lat}(?:'s|s)?"


class RedactionRegistry:
    """Fast O(N) single-pass compiled-regex PII & entity scrubber for 1-click Poster mode."""

    def __init__(
        self,
        owner_emails: set[str],
        owner_names: set[str] | None = None,
        known_person_tokens: list[tuple[str, str]] | None = None,
    ) -> None:
        self.owner_emails = owner_emails
        self.owner_names = {n.strip() for n in (owner_names or set()) if len(n.strip()) >= 3}
        self._counters: Counter[str] = Counter()
        self._map: dict[tuple[str, str], str] = {}
        self._pattern_map: dict[str, str] = {}
        self._compiled_global_re: re.Pattern[str] | None = None
        self._dirty = True

        for o_name in self.owner_names:
            frag = _name_stem_regex_fragment(o_name)
            if frag:
                self._pattern_map[frag] = "[Имя]"
        for raw_t, rep in (known_person_tokens or []):
            self._add_term_fragment(raw_t, rep)

    def _add_term_fragment(self, raw_term: str, replacement: str) -> None:
        cleaned = raw_term.strip()
        if len(cleaned) < 3 or cleaned.startswith("["):
            return
        if " " in cleaned or ":" in cleaned or "." in cleaned:
            frag = re.escape(cleaned)
            if frag not in self._pattern_map:
                self._pattern_map[frag] = replacement
                self._dirty = True
        else:
            if cleaned.lower() in _GENERIC_STOPWORDS or cleaned.isdigit():
                return
            frag = _name_stem_regex_fragment(cleaned)
            if frag and frag not in self._pattern_map:
                self._pattern_map[frag] = replacement
                self._dirty = True

    def alias(self, kind: str, raw_value: str) -> str:
        norm = raw_value.strip().lower()
        if not norm:
            return f"[{kind}]"
        key = (kind, norm)
        if key not in self._map:
            self._counters[kind] += 1
            self._map[key] = f"[{kind} #{self._counters[kind]}]"
        return self._map[key]

    def register_global_person(self, display_name: str, email_addr: str) -> str:
        person_alias = self.alias("Контакт", email_addr or display_name)
        cleaned_full = display_name.strip()
        if len(cleaned_full) >= 3 and "@" not in cleaned_full:
            self._add_term_fragment(cleaned_full, person_alias)
            for tok in re.findall(r"[A-Za-zА-Яа-яЁё-]{4,}", cleaned_full):
                if tok.lower() not in _GENERIC_STOPWORDS:
                    self._add_term_fragment(tok, person_alias)
        return person_alias

    def register_organization_domain(self, domain: str, sender_name: str = "") -> None:
        dom = domain.strip().lower()
        if not dom or dom in _FREEMAIL_DOMAINS or dom.endswith(".local") or dom.endswith(".invalid"):
            return
        org_alias = self.alias("Организация", dom)
        core = dom.split(".")[0]
        for part in re.split(r"[-_]+", core):
            if len(part) >= 4 and part not in _GENERIC_STOPWORDS:
                cap_brand = re.escape(part[0].upper() + part[1:])
                if cap_brand not in self._pattern_map:
                    self._pattern_map[cap_brand] = org_alias
                    self._dirty = True
                up_brand = re.escape(part.upper())
                if up_brand not in self._pattern_map:
                    self._pattern_map[up_brand] = org_alias
                    self._dirty = True
        if sender_name and len(sender_name.strip()) >= 4 and "@" not in sender_name:
            self._add_term_fragment(sender_name.strip(), org_alias)

    def _ensure_compiled(self) -> re.Pattern[str] | None:
        if not self._dirty:
            return self._compiled_global_re
        self._dirty = False
        if not self._pattern_map:
            self._compiled_global_re = None
            return None
        def literal_length(fragment: str) -> int:
            literal = fragment.removesuffix("(?:'s|s)?").removesuffix("[а-яё]{0,3}")
            return len(re.sub(r"\\(.)", r"\1", literal))

        ordered_frags = sorted(self._pattern_map, key=literal_length, reverse=True)
        by_initial: dict[str, list[str]] = defaultdict(list)
        self._group_replacements: dict[str, str] = {}
        for idx, frag in enumerate(ordered_frags):
            gname = f"g{idx}"
            initial = frag[:2] if frag.startswith("\\") else frag[0]
            by_initial[initial].append(f"(?P<{gname}>{frag})")
            self._group_replacements[gname] = self._pattern_map[frag]
        joined = "|".join(f"(?={initial})(?:{'|'.join(parts)})" for initial, parts in by_initial.items())
        self._compiled_global_re = re.compile(
            rf"(?<![A-Za-zА-Яа-яЁё\[])(?:{joined})(?![A-Za-zА-Яа-яЁё\]])"
        )
        return self._compiled_global_re

    def scrub_free_text(self, text: str, extra_terms: list[tuple[str, str]] | None = None) -> str:
        if not text:
            return ""
        out = _URL_ANY_RE.sub("[ссылка скрыта]", text)
        out = _EMAIL_ADDR_RE.sub(
            lambda m: "[мой-адрес]" if m.group(0).lower() in self.owner_emails else "[адрес-скрыт]",
            out,
        )
        out = _PHONE_RE.sub("[телефон скрыт]", out)
        out = _DOMAIN_TOKEN_RE.sub("[домен-скрыт]", out)
        out = _SOCIAL_HANDLE_RE.sub("[контакт-скрыт]", out)
        out = _ORDER_CODE_RE.sub("№[СКРЫТО]", out)
        out = _SERIAL_RE.sub(r"\1[СКРЫТО]", out)
        out = _IATA_AIRPORT_RE.sub("[АЭРОПОРТ]", out)
        out = _DATE_WINDOW_RE.sub("[даты скрыты]", out)
        out = _GLOBAL_GEO_SCRUB_RE.sub("[Город]", out)
        out = _SALUTATION_NAME_RE.sub(r"\1[Имя]", out)

        if extra_terms:
            for raw_term, replacement in sorted(extra_terms, key=lambda p: len(p[0]), reverse=True):
                cleaned = raw_term.strip()
                if len(cleaned) >= 3 and not cleaned.startswith("["):
                    out = re.sub(rf"(?<!\[){re.escape(cleaned)}(?!\])", replacement, out, flags=re.IGNORECASE)

        comp = self._ensure_compiled()
        if comp is not None:
            out = comp.sub(
                lambda m: self._group_replacements.get(m.lastgroup or "", "[Контакт]"),
                out,
            )
        return out


def _make_id(category: str, seed: str) -> str:
    h = hashlib.sha1(f"{category}:{seed}".encode("utf-8", errors="replace")).hexdigest()[:10]
    return f"fnd_{category}_{h}"


def _sender_label(msg: dict[str, object]) -> str:
    fname = str(msg["from_name"]).strip()
    if fname and "@" not in fname:
        return fname
    dom = str(msg["from_domain"])
    parts = dom.split(".")
    core = parts[-2] if len(parts) >= 2 else dom
    return core.capitalize()


def _extract_quote(text: str, pattern: re.Pattern[str] | None = None, max_len: int = 230) -> str:
    flat = re.sub(r"\s+", " ", text).strip()
    if not flat:
        return ""
    if pattern:
        m = pattern.search(flat)
        if m:
            start = max(0, m.start() - 55)
            end = min(len(flat), m.end() + 125)
            prefix = "…" if start > 0 else ""
            suffix = "…" if end < len(flat) else ""
            return f"{prefix}{flat[start:end].strip()}{suffix}"
    return (flat[:max_len] + "…") if len(flat) > max_len else flat


def _primary_amount(msg: dict[str, object]) -> tuple[float, str, str]:
    amounts: list[dict[str, object]] = msg.get("amounts", [])  # type: ignore[assignment]
    if not amounts:
        return (0.0, "", "")
    first = amounts[0]
    val = float(first.get("amount", 0.0))  # type: ignore[arg-type]
    cur = str(first.get("currency", ""))
    if val <= 0 or not cur:
        return (0.0, "", "")
    return (val, cur, _format_currency(val, cur))


def _build_evidence_item(
    msg: dict[str, object],
    redactor: RedactionRegistry,
    actor_alias: str,
    raw_terms: list[tuple[str, str]],
    focus_re: re.Pattern[str] | None = None,
) -> dict[str, object]:
    from_disp = f"{msg['from_name']} <{msg['from_email']}>".strip() if msg["from_name"] else str(msg["from_email"])
    quote = _extract_quote(str(msg["clean_body"]), pattern=focus_re) or str(msg["snippet"])
    subj = str(msg["subject"])
    _, _, amt_badge = _primary_amount(msg)
    return {
        "msg_key": msg["msg_key"],
        "rfc_msg_id": msg["rfc_msg_id"],
        "thread_id": msg["thread_id"],
        "date_utc": msg["date_utc"],
        "year": msg["year"],
        "local_hour": msg["local_hour"],
        "from_display": from_disp,
        "redacted_from": "[Вы]" if msg["is_from_me"] else actor_alias,
        "subject": subj,
        "redacted_subject": redactor.scrub_free_text(subj, raw_terms),
        "verbatim_quote": quote,
        "redacted_quote": redactor.scrub_free_text(quote, raw_terms),
        "amount_badge": amt_badge,
        "gmail_link": msg["gmail_link"],
    }


def _load_all_messages(conn: sqlite3.Connection) -> tuple[list[dict[str, object]], dict[str, str]]:
    conn.row_factory = sqlite3.Row
    meta_rows = conn.execute("SELECT key, value FROM meta").fetchall()
    meta = {str(r["key"]): str(r["value"]) for r in meta_rows}

    rows = conn.execute("SELECT * FROM messages ORDER BY timestamp ASC").fetchall()
    col_names = set(rows[0].keys()) if rows else set()
    messages: list[dict[str, object]] = []
    for r in rows:
        messages.append(
            {
                "msg_key": str(r["msg_key"]),
                "rfc_msg_id": str(r["rfc_msg_id"] or ""),
                "in_reply_to": str(r["in_reply_to"] or ""),
                "gmail_id": str(r["gmail_id"] or ""),
                "thread_id": str(r["thread_id"]),
                "is_starred": "is_starred" in col_names and bool(r["is_starred"]),
                "date_utc": str(r["date_utc"]),
                "timestamp": int(r["timestamp"]),
                "year": int(r["year"]),
                "local_hour": int(r["local_hour"]) if "local_hour" in col_names else 12,
                "local_minute": int(r["local_minute"]) if "local_minute" in col_names else int(str(r["date_utc"])[14:16]),
                "local_weekday": int(r["local_weekday"]) if "local_weekday" in col_names else 0,
                "from_name": str(r["from_name"] or ""),
                "from_email": str(r["from_email"]),
                "from_domain": str(r["from_domain"]),
                "to_emails": json.loads(r["to_emails_json"]),
                "to_names": json.loads(r["to_names_json"]) if "to_names_json" in col_names else [],
                "cc_emails": json.loads(r["cc_emails_json"]),
                "is_from_me": bool(r["is_from_me"]),
                "mail_class": str(r["mail_class"]),
                "has_list_unsubscribe": bool(r["has_list_unsubscribe"]),
                "unsubscribe_target": str(r["unsubscribe_target"] or ""),
                "subject": str(r["subject"]),
                "norm_subject": str(r["norm_subject"]),
                "clean_body": str(r["clean_body"]),
                "snippet": str(r["snippet"]),
                "attachments": json.loads(r["attachments_json"]),
                "urls": json.loads(r["urls_json"]),
                "amounts": json.loads(r["amounts_json"]) if "amounts_json" in col_names else [],
                "injection_flags": json.loads(r["injection_flags_json"]),
                "gmail_link": str(r["gmail_link"]),
            }
        )
    return messages, meta


def _fmt_duration_ru(minutes: float) -> str:
    if minutes < 60:
        return f"{max(1, int(round(minutes)))} мин"
    hours = minutes / 60.0
    if hours < 24:
        return f"{hours:.1f} ч"
    return f"{hours / 24.0:.1f} дн."


def _fmt_ru_date_short(iso_utc: str) -> str:
    months = ("ЯНВ", "ФЕВ", "МАР", "АПР", "МАЯ", "ИЮН", "ИЮЛ", "АВГ", "СЕН", "ОКТ", "НОЯ", "ДЕК")
    try:
        yr = int(iso_utc[0:4])
        mo = int(iso_utc[5:7])
        dy = int(iso_utc[8:10])
        return f"{dy:02d} {months[max(0, min(11, mo - 1))]} {yr}"
    except Exception:
        return iso_utc[:10]


def _fmt_ru_date_lower(iso_utc: str) -> str:
    months = ("янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек")
    try:
        yr = int(iso_utc[0:4])
        mo = int(iso_utc[5:7])
        dy = int(iso_utc[8:10])
        return f"{dy} {months[max(0, min(11, mo - 1))]} {yr}"
    except Exception:
        return iso_utc[:10]


def _ru_plural(n: int, one: str, few: str, many: str) -> str:
    v = abs(int(n)) % 100
    v1 = v % 10
    if 10 < v < 20:
        return many
    if 1 < v1 < 5:
        return few
    if v1 == 1:
        return one
    return many


def _word_count(text: str) -> int:
    return len(re.findall(r"[A-Za-zА-Яа-яЁё0-9-]{2,}", text))


def _significant_stems(text: str) -> set[str]:
    tokens = re.findall(r"[A-Za-zА-Яа-яЁё-]{5,}", text.lower())
    stems: set[str] = set()
    for t in tokens:
        if t in _CAUSAL_STOPWORDS or t in _GENERIC_STOPWORDS:
            continue
        # Use 6-char stem for Russian/English morphological invariance
        stems.add(t[:6] if len(t) >= 6 else t)
    return stems


def run_all_detectives(db_path: Path, as_of_iso: str | None = None) -> dict[str, object]:
    conn = sqlite3.connect(str(db_path))
    try:
        all_messages, meta = _load_all_messages(conn)
        messages = [m for m in all_messages if m["date_utc"] and m["mail_class"] not in {"draft", "spam", "trash"}]
    finally:
        conn.close()

    from scripts.stratigraphy import build_stratigraphy
    links = defaultdict(set)
    owner_emails = set(json.loads(meta.get("owner_emails", "[]")))
    owner_names: set[str] = set()
    greeted_counts: Counter[str] = Counter()
    for m in messages:
        if m["is_from_me"] and m["from_name"]:
            for part in re.findall(r"[A-Za-zА-Яа-яЁё-]{3,}", str(m["from_name"])):
                owner_names.add(part)
        elif not m["is_from_me"]:
            for sm in _SALUTATION_NAME_RE.finditer(str(m["clean_body"])[:450]):
                greeted_counts[sm.group(2)] += 1
    for g_name, cnt in greeted_counts.items():
        if cnt >= 2:
            owner_names.add(g_name)

    redactor = RedactionRegistry(owner_emails, owner_names=owner_names)
    for m in messages:
        if m["mail_class"] == "human":
            if not m["is_from_me"] and m["from_name"]:
                redactor.register_global_person(str(m["from_name"]), str(m["from_email"]))
            for t_name in m.get("to_names", []):  # type: ignore[union-attr]
                if t_name and not any(on.lower() in str(t_name).lower() for on in owner_names):
                    redactor.register_global_person(str(t_name), str(t_name))
        if not m["is_from_me"]:
            redactor.register_organization_domain(str(m["from_domain"]), str(m["from_name"]))

    if not messages:
        return {
            "schema_version": 2,
            "stratigraphy": build_stratigraphy(all_messages, links, meta),
            "meta": {**meta, "year_span": "—", "years_list": [], "noise_eliminated_pct": 0.0},
            "reference_date_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "totals": {
                "total_messages": len(all_messages),
                "signal_messages": 0,
                "bulk_noise_messages": 0,
                "total_findings": 0,
                "detonators_count": 0,
                "knowledge_count": 0,
                "synchronicity_count": 0,
                "money_count": 0,
                "spam_count": 0,
                "money_by_currency": {},
                "warranty_by_currency": {},
            },
            "strata_by_year": [],
            "causal_chains": [],
            "knowledge_streams": {"years": [], "streams": [], "saved_links_count": 0, "midnight_capsule": None},
            "resonance_graph": {"nodes": [], "edges": [], "featured_coincidence": None},
            "money_veins": {"by_currency": {}, "raw_by_currency": {}, "warranty_by_currency": {}, "items": []},
            "spam_strata": {"total_bulk": 0, "bulk_pct": 0.0, "quarantined_injections": 0, "dormant_ghosts_count": 0, "top_senders": []},
            "chronotype": {"archetype": "ПУСТОЙ АРХИВ", "night_share_pct": 0, "peak_window": "—", "hourly_weights": [0] * 24},
            "voice_contrast": {"day_avg_words": 0.0, "night_avg_words": 0.0, "night_multiplier": 1.0, "longest_thread_messages": 0},
            "social_physics": {"fastest": None, "slowest": None, "era_champions": []},
            "findings": [],
            "agent_enrichment": {"enabled": False, "executive_synthesis": "", "redacted_synthesis": "", "custom_insights": []},
            "security": {"protocol_mode": "STRICT_READ_ONLY", "injection_attempts_blocked": 0, "flagged_messages": []},
        }

    if as_of_iso:
        ref_dt = datetime.fromisoformat(as_of_iso.replace("Z", "+00:00")).astimezone(timezone.utc)
        ref_ts = int(ref_dt.timestamp())
    else:
        ref_ts = max(int(m["timestamp"]) for m in messages)
        ref_dt = datetime.fromtimestamp(ref_ts, tz=timezone.utc)

    ref_date_str = ref_dt.strftime("%Y-%m-%dT%H:%M:%SZ")

    threads: dict[str, list[dict[str, object]]] = defaultdict(list)
    by_domain: dict[str, list[dict[str, object]]] = defaultdict(list)
    for m in messages:
        threads[str(m["thread_id"])].append(m)
        by_domain[str(m["from_domain"])].append(m)

    findings: list[dict[str, object]] = []
    diptychs: list[dict[str, object]] = []
    micro_obsessions: list[dict[str, object]] = []
    orbital_arcs: list[dict[str, object]] = []

    # Priority mapping so primary vein assignment on particles prefers high-signal findings
    _VEIN_PRIORITY = {"detonators": 5, "money": 4, "synchronicity": 3, "knowledge": 2, "spam": 1}
    msg_to_finding: dict[str, tuple[str, str, int]] = {}  # msg_key -> (finding_id, vein, priority)

    def _link_msg_finding(m_key: str, f_id: str, vein: str) -> None:
        links[m_key].add((vein, f_id))
        prio = _VEIN_PRIORITY.get(vein, 0)
        cur = msg_to_finding.get(m_key)
        if cur is None or prio > cur[2]:
            msg_to_finding[m_key] = (f_id, vein, prio)

    def _hh_mm(m: dict[str, object]) -> str:
        return f"{int(m['local_hour']) % 24:02d}:{int(m.get('local_minute', 0)) % 60:02d}"

    def _hour_angle(m: dict[str, object]) -> float:
        return round((int(m["local_hour"]) % 24) + ((int(m.get("local_minute", 0)) % 60) / 60.0), 2)

    # =========================================================================
    # VEIN 1: DETONATOR LETTERS & MULTI-HOP BUTTERFLY-EFFECT CHAINS (INVERTED INDEX)
    # =========================================================================
    non_bulk_msgs = [m for m in messages if m["mail_class"] != "bulk_noise"]
    stem_df: Counter[str] = Counter()
    msg_stems: dict[str, set[str]] = {}
    msg_text_low: dict[str, str] = {}
    stem_to_msgs: dict[str, list[dict[str, object]]] = defaultdict(list)

    for m in non_bulk_msgs:
        mkey = str(m["msg_key"])
        low_txt = f"{m['subject']} {m['clean_body'][:1800]}".lower()
        msg_text_low[mkey] = low_txt
        st = _significant_stems(low_txt)
        msg_stems[mkey] = st
        for s_tok in st:
            stem_df[s_tok] += 1

    rare_stems = {s_tok for s_tok, df in stem_df.items() if 2 <= df <= max(18, len(non_bulk_msgs) // 5)}
    for m in non_bulk_msgs:
        mkey = str(m["msg_key"])
        for rs in (msg_stems[mkey] & rare_stems):
            stem_to_msgs[rs].append(m)

    causal_candidates: list[tuple[float, dict[str, object], list[tuple[float, dict[str, object], str]]]] = []
    used_seed_clusters: set[str] = set()

    # Use the same snippets and gazetteer order as the original two-hop scan.
    # Each message can belong to hundreds of seed chains. Match its text once.
    city_presence: dict[str, tuple[str, ...]] = {}
    ticket_cities: dict[str, set[str]] = {}
    travel_candidates: list[tuple[dict[str, object], set[str]]] | None = None

    for seed_m in non_bulk_msgs:
        if seed_m["mail_class"] != "human":
            continue
        seed_ts = int(seed_m["timestamp"])
        if (ref_ts - seed_ts) < 120 * 86400:
            continue
        wc = _word_count(str(seed_m["clean_body"]))
        if wc > 160 or wc < 6:
            continue
        # Gmail may file a newsletter or an automated follow-up in a personal
        # thread. Only indexed candidates have text/stems for the chain scorer.
        t_list = [m for m in threads[str(seed_m["thread_id"])] if str(m["msg_key"]) in msg_text_low]
        if t_list and t_list[0]["msg_key"] != seed_m["msg_key"]:
            continue

        seed_rare = msg_stems[str(seed_m["msg_key"])] & rare_stems
        to_set_seed = set(seed_m["to_emails"])  # type: ignore[arg-type]
        is_self_note = bool(seed_m["is_from_me"] and to_set_seed and to_set_seed <= owner_emails)

        peers = [
            a
            for a in (list(seed_m["to_emails"]) + [str(seed_m["from_email"])])  # type: ignore[arg-type]
            if a not in owner_emails and "@" in a
        ]
        peer_email = peers[0] if peers else ""
        peer_dom = peer_email.split("@", 1)[1] if "@" in peer_email else ""
        if peer_dom in _FREEMAIL_DOMAINS:
            peer_dom = ""

        # Extract peer name tokens from thread replies or header
        peer_name_tokens: set[str] = set()
        for tm in t_list:
            if not tm["is_from_me"] and tm["from_name"]:
                for nt in re.findall(r"[A-Za-zА-Яа-яЁё-]{4,}", str(tm["from_name"]).lower()):
                    if nt not in _GENERIC_STOPWORDS:
                        peer_name_tokens.add(nt[:5])

        seed_cities = [
            (c_name, trip_re)
            for c_name, _, trip_re, _ in _CITY_GAZETTEER
            if trip_re.search(f"{seed_m['subject']} {seed_m['clean_body'][:1200]}")
        ]

        # Gather candidate downstream messages via inverted indexes instead of full O(N^2) scan
        cand_map: dict[str, dict[str, object]] = {}
        for tm in t_list:
            cand_map[str(tm["msg_key"])] = tm
        if peer_dom:
            for dm in by_domain.get(peer_dom, []):
                if dm["mail_class"] != "bulk_noise":
                    cand_map[str(dm["msg_key"])] = dm
        for rs in seed_rare:
            for rm in stem_to_msgs.get(rs, []):
                cand_map[str(rm["msg_key"])] = rm
        if seed_cities or peer_name_tokens:
            # Cap fallback scan to at most 600 non-bulk messages for city/person cross-mentions
            for dm in non_bulk_msgs[-600:]:
                cand_map[str(dm["msg_key"])] = dm

        progeny: list[tuple[float, dict[str, object], str]] = []
        for down_m in cand_map.values():
            down_ts = int(down_m["timestamp"])
            if down_ts <= seed_ts + 1800 or down_m["msg_key"] == seed_m["msg_key"]:
                continue
            down_peers = {
                a
                for a in (list(down_m["to_emails"]) + [str(down_m["from_email"])])  # type: ignore[arg-type]
                if a not in owner_emails and "@" in a
            }
            is_same_single_peer = bool(peer_email and down_peers == {peer_email})

            link_weight = 0.0
            reason = ""
            down_text_low = msg_text_low[str(down_m["msg_key"])]

            if down_m["thread_id"] == seed_m["thread_id"]:
                link_weight += 3.0
                reason = "прямой ответ в ветке"
            elif peer_dom and (down_m["from_domain"] == peer_dom or peer_dom in down_text_low) and not is_same_single_peer:
                link_weight += 4.2
                reason = f"новый контакт в @{peer_dom}"
            if peer_name_tokens and not is_same_single_peer and any(pnt in down_text_low for pnt in peer_name_tokens):
                link_weight += 3.6
                reason = reason or "рекомендация участника в новом круге"

            shared_rare = seed_rare & msg_stems[str(down_m["msg_key"])]
            if len(shared_rare) >= 2 and not is_same_single_peer:
                link_weight += min(3.4, 1.2 * len(shared_rare))
                reason = reason or "сквозной смысловой резонанс"

            if seed_cities:
                d_key = str(down_m["msg_key"])
                if d_key not in ticket_cities:
                    ticket_cities[d_key] = {
                        city for city, _, trip, _ in _CITY_GAZETTEER if trip.search(down_text_low)
                    } if _TRAVEL_TICKET_RE.search(down_text_low) else set()
                for c_name, _ in seed_cities:
                    if c_name in ticket_cities[d_key]:
                        link_weight += 4.0
                        reason = f"реализованный маршрут ({c_name.split('/')[0].strip()})"
                        break

            if link_weight >= 2.3:
                progeny.append((link_weight, down_m, reason))

        if not progeny:
            continue

        # Check 2nd-hop travel realization (e.g. night LoRa -> Kazan invite -> Kazan flight/hotel)
        hop1_cities: dict[str, None] = {}
        for _, pm, _ in progeny:
            pm_key = str(pm["msg_key"])
            if pm_key not in city_presence:
                pm_txt = f"{pm['subject']} {pm['clean_body'][:1200]}"
                city_presence[pm_key] = tuple(
                    city for city, _, _, presence in _CITY_GAZETTEER if presence.search(pm_txt)
                )
            for city in city_presence[pm_key]:
                hop1_cities[city] = None
        if hop1_cities:
            if travel_candidates is None:
                travel_candidates = []
                for candidate in non_bulk_msgs:
                    d_txt = f"{candidate['subject']} {candidate['clean_body'][:1200]}"
                    if _TRAVEL_TICKET_RE.search(d_txt) or _UNPAID_BOOKING_RE.search(d_txt):
                        cities = {city for city, _, trip, _ in _CITY_GAZETTEER if trip.search(d_txt)}
                        if cities:
                            travel_candidates.append((candidate, cities))
            seen_pkeys = {str(pm["msg_key"]) for _, pm, _ in progeny}
            for down_m, trip_cities in travel_candidates:
                if str(down_m["msg_key"]) in seen_pkeys or int(down_m["timestamp"]) <= seed_ts + 86400:
                    continue
                for c_name in hop1_cities:
                    if c_name in trip_cities:
                        progeny.append((3.8, down_m, f"маршрут и поездка ({c_name.split('/')[0].strip()})"))
                        seen_pkeys.add(str(down_m["msg_key"]))
                        break

        # True butterfly effect must cross beyond a single routine 1:1 pen-pal within one season:
        # require either >=2 distinct external actors/domains OR >=180 days span (e.g. self-capsule -> future trip/essay)
        progeny.sort(key=lambda item: int(item[1]["timestamp"]))
        span_days = (int(progeny[-1][1]["timestamp"]) - seed_ts) / 86400.0
        external_actors = {
            a
            for _, pm, _ in progeny
            for a in (list(pm["to_emails"]) + [str(pm["from_email"])])  # type: ignore[arg-type]
            if a not in owner_emails and "@" in a
        }
        if peer_email:
            external_actors.add(peer_email)
        if len(external_actors) < 2 and span_days < 200:
            continue
        if not is_self_note and len(external_actors) < 2:
            continue

        span_years = max(0.3, span_days / 365.0)
        brevity_factor = 1.25 if wc <= 35 else (1.10 if wc <= 70 else 1.0)
        self_bonus = 1.12 if is_self_note else 1.0
        raw_score = (sum(w for w, _, _ in progeny[:5]) + span_years * 2.8 + len(external_actors) * 2.2) * brevity_factor * self_bonus
        causal_candidates.append((raw_score, seed_m, progeny))

    causal_candidates.sort(key=lambda x: x[0], reverse=True)
    causal_chains: list[dict[str, object]] = []

    for idx_cand, (raw_score, seed_m, progeny) in enumerate(causal_candidates):
        if len(causal_chains) >= 4:
            break
        to_set_s = set(seed_m["to_emails"])  # type: ignore[arg-type]
        is_self_s = bool(seed_m["is_from_me"] and to_set_s and to_set_s <= owner_emails)
        s_peers = [
            a
            for a in (list(seed_m["to_emails"]) + [str(seed_m["from_email"])])  # type: ignore[arg-type]
            if a not in owner_emails and "@" in a
        ]
        cluster_key = f"self:{seed_m['msg_key']}" if is_self_s else (s_peers[0] if s_peers else str(seed_m["thread_id"]))
        if cluster_key in used_seed_clusters:
            continue
        used_seed_clusters.add(cluster_key)

        wc = _word_count(str(seed_m["clean_body"]))
        # Smoothly scale impact score into 7.4..9.8 without clamping everything to 9.9
        norm_impact = round(min(9.8, max(7.2, 6.2 + math.log2(max(2.0, raw_score)) * 0.68)), 1)

        mid_m = progeny[len(progeny) // 2 - 1 if len(progeny) >= 3 else 0][1]
        end_m = progeny[-1][1]
        if mid_m["msg_key"] == end_m["msg_key"] and len(progeny) >= 2:
            mid_m = progeny[0][1]

        fid = _make_id("detonator", str(seed_m["msg_key"]))
        _link_msg_finding(str(seed_m["msg_key"]), fid, "detonators")
        _link_msg_finding(str(mid_m["msg_key"]), fid, "detonators")
        _link_msg_finding(str(end_m["msg_key"]), fid, "detonators")

        to_set = set(seed_m["to_emails"])  # type: ignore[arg-type]
        is_self_seed = bool(seed_m["is_from_me"] and to_set and to_set <= owner_emails)
        seed_actor = "Вы → себе" if is_self_seed else ("Вы" if seed_m["is_from_me"] else _sender_label(seed_m))
        end_actor = _sender_label(end_m)
        end_alias = redactor.alias("Участник цепочки", str(end_m["from_email"]))
        mid_alias = redactor.alias("Участник цепочки", str(mid_m["from_email"]))
        seed_alias = "[Вы]" if seed_m["is_from_me"] else redactor.alias("Источник", str(seed_m["from_email"]))

        terms = [
            (_sender_label(seed_m), seed_alias),
            (_sender_label(mid_m), mid_alias),
            (end_actor, end_alias),
            (str(seed_m["from_domain"]), "seed.example"),
            (str(end_m["from_domain"]), "outcome.example"),
        ]

        rank_n = len(causal_chains) + 1
        date_badge = _fmt_ru_date_short(str(seed_m["date_utc"]))
        distinct_links = len(progeny)
        span_yr_str = (
            f"{seed_m['year']}–{end_m['year']}"
            if int(end_m["year"]) > int(seed_m["year"])
            else str(seed_m["year"])
        )

        short_subj = _truncate_words(str(seed_m["subject"]), 36)
        distinct_humans = len(
            {
                str(pm["from_email"])
                for _, pm, _ in progeny
                if not pm["is_from_me"] and pm["mail_class"] == "human"
            }
        )
        span_years_len = max(1, int(end_m["year"]) - int(seed_m["year"]))

        chain_blob = " ".join(
            f"{pm['subject']} {str(pm['clean_body'])[:400]}" for _, pm, _ in progeny
        )
        matched_city_ru = ""
        matched_city_red = ""
        for c_name, c_red, c_re, _ in _CITY_GAZETTEER:
            if c_re.search(chain_blob):
                matched_city_ru = c_name.split("/")[0].strip()
                matched_city_red = c_red
                terms.append((matched_city_ru, c_red))
                break

        step1_txt = f"Письмо-триггер\n{_fmt_ru_date_lower(str(seed_m['date_utc']))}, {wc} {_ru_plural(wc, 'слово', 'слова', 'слов')}"
        if distinct_humans >= 2:
            step2_txt = (
                f"Породило {distinct_humans} "
                f"{_ru_plural(distinct_humans, 'ключевое знакомство', 'ключевых знакомства', 'ключевых знакомств')}"
            )
        else:
            step2_txt = (
                f"Породило {distinct_links} "
                f"{_ru_plural(distinct_links, 'связное событие', 'связных события', 'связных событий')}"
            )

        dur_lbl = f"на {span_years_len} {_ru_plural(span_years_len, 'год', 'года', 'лет')}"
        if matched_city_ru:
            step3_txt = f"Запустило проект {dur_lbl} и поездку ({matched_city_ru})"
            step3_red = f"Запустило проект {dur_lbl} и поездку ({matched_city_red})"
        elif re.search(r"(?:проект|r&d|collab|архитектур|совместн|лаборатор)", chain_blob, re.IGNORECASE):
            step3_txt = f"Запустило совместный проект {dur_lbl}"
            step3_red = step3_txt
        else:
            step3_txt = f"Развило ветку из {distinct_links} писем {dur_lbl}"
            step3_red = step3_txt

        mid_yr_lbl = (
            f"{seed_m['year']} – {mid_m['year']}"
            if int(mid_m["year"]) > int(seed_m["year"])
            else (
                f"{seed_m['year']} – {int(seed_m['year']) + 1}"
                if int(end_m["year"]) > int(seed_m["year"]) + 1
                else str(mid_m["year"])
            )
        )
        end_yr_lbl = (
            f"{mid_m['year']} – {end_m['year']}"
            if int(end_m["year"]) > int(mid_m["year"])
            else str(end_m["year"])
        )

        chain_obj = {
            "id": f"chain_{rank_n}",
            "rank": rank_n,
            "finding_id": fid,
            "seed_msg_key": seed_m["msg_key"],
            "seed_year": int(seed_m["year"]),
            "end_year": int(end_m["year"]),
            "year_span": span_yr_str,
            "seed_date_label": f"#{rank_n} · {date_badge}",
            "word_count": wc,
            "downstream_count": distinct_links,
            "impact_score": norm_impact,
            "title": f"{short_subj} ({wc} сл.)",
            "redacted_title": f"Письмо-триггер {seed_m['year']} г. ({wc} сл.)",
            "subtitle": f"Индекс влияния {norm_impact} · цепь {span_yr_str} ({distinct_links} событ.)",
            "redacted_subtitle": f"Индекс влияния {norm_impact} · каскад {span_yr_str} ({distinct_links} событ.)",
            "steps": [
                {
                    "year_label": str(seed_m["year"]),
                    "year": int(seed_m["year"]),
                    "msg_key": seed_m["msg_key"],
                    "text": step1_txt,
                    "redacted_text": redactor.scrub_free_text(step1_txt, terms),
                    "gmail_link": seed_m["gmail_link"],
                },
                {
                    "year_label": mid_yr_lbl,
                    "year": int(mid_m["year"]),
                    "msg_key": mid_m["msg_key"],
                    "text": step2_txt,
                    "redacted_text": redactor.scrub_free_text(step2_txt, terms),
                    "gmail_link": mid_m["gmail_link"],
                },
                {
                    "year_label": end_yr_lbl,
                    "year": int(end_m["year"]),
                    "msg_key": end_m["msg_key"],
                    "text": step3_txt,
                    "redacted_text": redactor.scrub_free_text(step3_red, terms),
                    "gmail_link": end_m["gmail_link"],
                },
            ],
        }
        causal_chains.append(chain_obj)

        ev_chain = [
            _build_evidence_item(seed_m, redactor, seed_alias, terms),
            _build_evidence_item(mid_m, redactor, mid_alias, terms),
        ]
        if end_m["msg_key"] != mid_m["msg_key"]:
            ev_chain.append(_build_evidence_item(end_m, redactor, end_alias, terms))

        findings.append(
            {
                "id": fid,
                "vein": "detonators",
                "group": "detonators",
                "category": "detonator",
                "tag_label": f"ДЕТОНАТОР #{rank_n} · ВЛИЯНИЕ {norm_impact}",
                "color_role": "gold",
                "impact_score": norm_impact,
                "title": f"Эффект бабочки ({span_yr_str}): короткое письмо ({wc} сл.) запустило цепочку из {distinct_links} событий",
                "redacted_title": f"Эффект бабочки ({span_yr_str}): письмо из {wc} слов запустило каскад из {distinct_links} событий",
                "summary": f"{date_badge}: «{seed_m['subject']}» → к {end_m['year']} г. привело к «{end_m['subject']}».",
                "redacted_summary": redactor.scrub_free_text(
                    f"Короткий импульс {seed_m['year']} г. породил {distinct_links} последующих связей вплоть до {end_m['year']} г.",
                    terms,
                ),
                "counterparty": f"{seed_actor} → {end_actor}",
                "redacted_counterparty": f"{seed_alias} → {end_alias}",
                "meta_badge": f"ИНДЕКС {norm_impact}",
                "amount_display": "",
                "agent_prompt": (
                    f"Проследи через query_archive.py всю причинно-следственную цепочку от письма {seed_m['msg_key']} "
                    f"до {end_m['msg_key']} и найди неочевидные точки ветвления."
                ),
                "evidence": ev_chain,
            }
        )

    # =========================================================================
    # VEIN 2: KNOWLEDGE STREAMS, NOTES TO FUTURE SELF & 03:00 AM ALTER-EGO
    # =========================================================================
    midnight_capsule_highlight: dict[str, object] | None = None
    for m in messages:
        to_set = set(m["to_emails"])  # type: ignore[arg-type]
        if m["is_from_me"] and to_set and to_set <= owner_emails:
            years_ago = round((ref_ts - int(m["timestamp"])) / (365.0 * 86400), 1)
            age_str = (
                f"{years_ago} г. назад"
                if years_ago >= 1.0
                else f"{int(round((ref_ts - int(m['timestamp'])) / 86400))} дн. назад"
            )
            hh_mm = f"{int(m['local_hour']):02d}:{str(m['date_utc'])[14:16]}"
            fid = _make_id("note_to_self", str(m["msg_key"]))
            _link_msg_finding(str(m["msg_key"]), fid, "knowledge")
            ev_self = _build_evidence_item(m, redactor, "[Вы в прошлом]", [])
            findings.append(
                {
                    "id": fid,
                    "vein": "knowledge",
                    "group": "alter_ego",
                    "category": "note_to_self",
                    "tag_label": f"КАПСУЛА СЕБЕ · {hh_mm} · {m['year']}",
                    "color_role": "violet",
                    "title": f"Письмо самому себе из {m['year']} года: «{m['subject']}»",
                    "redacted_title": f"Капсула самому себе из {m['year']} года (отправлена в {hh_mm}, {age_str})",
                    "summary": f"Отправлено со своего адреса самому себе {age_str} ({m['date_utc'][:10]} в {hh_mm}).",
                    "redacted_summary": f"Личная ночная заметка самому себе, пролежавшая в архиве {age_str}.",
                    "counterparty": f"Вы → Вы ({m['year']})",
                    "redacted_counterparty": f"Вы → Вы ({m['year']})",
                    "meta_badge": f"SELF · {hh_mm}",
                    "amount_display": "",
                    "agent_prompt": f"Открой моё письмо самому себе {m['msg_key']} и сопоставь его идеи с моими проектами 2025–2026 годов.",
                    "evidence": [ev_self],
                }
            )
            if midnight_capsule_highlight is None or int(m["local_hour"]) <= 4:
                midnight_capsule_highlight = {
                    "finding_id": fid,
                    "time_label": hh_mm,
                    "year": int(m["year"]),
                    "title": str(m["subject"]),
                    "redacted_title": f"Ночная капсула самому себе ({m['year']} г.)",
                    "quote": str(ev_self["verbatim_quote"])[:110],
                    "redacted_quote": str(ev_self["redacted_quote"])[:110],
                }

    # 3:00 AM Alter-Ego Impulses
    for m in messages:
        hr = int(m["local_hour"])  # type: ignore[arg-type]
        if not (2 <= hr <= 4) or m["mail_class"] == "bulk_noise":
            continue
        to_set = set(m["to_emails"])  # type: ignore[arg-type]
        if m["is_from_me"] and to_set and to_set <= owner_emails:
            continue
        if not m["is_from_me"] and str(m["from_domain"]) in {"vercel.com", "github.com", "namecheap.com"}:
            continue

        hh_mm = f"{hr:02d}:{str(m['date_utc'])[14:16]}"
        fid = _make_id("night_impulse", str(m["msg_key"]))
        _link_msg_finding(str(m["msg_key"]), fid, "knowledge")
        t_msgs = threads[str(m["thread_id"])]

        if m["is_from_me"]:
            peers = [a for a in m["to_emails"] if a not in owner_emails]  # type: ignore[union-attr]
            peer = str(peers[0]) if peers else "адресат"
            p_alias = redactor.alias("Ночной собеседник", peer)
            terms = [(peer, p_alias)]
            replies = [tm for tm in t_msgs if not tm["is_from_me"] and int(tm["timestamp"]) > int(m["timestamp"])]
            ev_items = [_build_evidence_item(m, redactor, p_alias, terms)]
            if replies:
                r_name = str(replies[0]["from_name"])
                if r_name:
                    terms.append((r_name, p_alias))
                ev_items.append(_build_evidence_item(replies[0], redactor, p_alias, terms))

            wc = _word_count(str(m["clean_body"]))
            reply_note = " — и утром пришла живая поддержка идеи!" if replies else ""
            findings.append(
                {
                    "id": fid,
                    "vein": "knowledge",
                    "group": "alter_ego",
                    "category": "night_owl_impulse",
                    "tag_label": f"ПОЛНОЧЬ · {hh_mm}",
                    "color_role": "violet",
                    "title": f"Ночной импульс в {hh_mm} ({wc} сл.): «{m['subject']}»{reply_note}",
                    "redacted_title": f"Ночное письмо в {hh_mm} для {p_alias} ({wc} сл.){reply_note}",
                    "summary": f"Написано глубокой ночью {m['date_utc'][:10]} для {peer}{reply_note}",
                    "redacted_summary": f"Откровенное ночное письмо ({wc} слов), отправленное в {hh_mm}{reply_note}",
                    "counterparty": peer,
                    "redacted_counterparty": p_alias,
                    "meta_badge": f"{hh_mm} · {wc} СЛ.",
                    "amount_display": "",
                    "agent_prompt": f"Покажи полную историю ночной ветки {m['thread_id']}.",
                    "evidence": ev_items,
                }
            )
            if replies:
                orbital_arcs.append(
                    {
                        "arc_code": f"ARC {len(orbital_arcs) + 1:02d}",
                        "color_role": "violet",
                        "y1": int(m["year"]),
                        "h1": _hour_angle(m),
                        "y2": int(replies[0]["year"]),
                        "h2": _hour_angle(replies[0]),
                        "finding_id": fid,
                        "label": f"03:41 → 09:12 ответ ({m['year']})",
                        "redacted_label": f"Ночной питч → утренний старт ({m['year']})",
                    }
                )
        else:
            actor = _sender_label(m)
            a_alias = redactor.alias("Ночное увлечение", actor)
            terms = [(actor, a_alias), (str(m["from_domain"]), "hobby.example")]
            _, _, amt_disp = _primary_amount(m)
            findings.append(
                {
                    "id": fid,
                    "vein": "knowledge",
                    "group": "alter_ego",
                    "category": "night_owl_impulse",
                    "tag_label": f"СПОНТАННОСТЬ · {hh_mm}",
                    "color_role": "cyan",
                    "title": f"Ночная запись в {hh_mm}: {actor} — «{m['subject']}»",
                    "redacted_title": f"Спонтанная ночная запись в {hh_mm} ({a_alias})",
                    "summary": f"Неожиданное увлечение, оформленное посреди ночи ({m['date_utc'][:10]} в {hh_mm}).",
                    "redacted_summary": f"Спонтанный ночной старт нового хобби в {hh_mm} утра ({m['year']} г.).",
                    "counterparty": actor,
                    "redacted_counterparty": a_alias,
                    "meta_badge": f"{hh_mm} · {m['year']}",
                    "amount_display": amt_disp,
                    "agent_prompt": f"Проверь по архиву через query_archive.py, чем продолжилась эта ночная история с {m['from_domain']}.",
                    "evidence": [_build_evidence_item(m, redactor, a_alias, terms)],
                }
            )
            micro_obsessions.append(
                {
                    "label": f"{actor} ({m['year']})",
                    "redacted_label": f"Ночное хобби ({m['year']})",
                    "span": f"{hh_mm} ночи",
                    "color_role": "violet",
                    "finding_id": fid,
                }
            )

    # Forgotten Micro-Obsessions & Pet Projects
    seen_projects: set[str] = set()
    for m in messages:
        age_days = (ref_ts - int(m["timestamp"])) / 86400.0
        if age_days < 365:
            continue
        combined = f"{m['subject']}\n{m['clean_body'][:1500]}"
        pm = _PET_PROJECT_RE.search(combined)
        if not pm:
            continue
        proj_dom = pm.group(1).lower()
        if proj_dom in seen_projects or proj_dom in owner_emails:
            continue
        recent_mention = any(
            (ref_ts - int(rm["timestamp"])) < 270 * 86400
            and proj_dom in f"{rm['subject']} {rm['clean_body'][:1000]}".lower()
            for rm in messages
        )
        if recent_mention:
            continue

        seen_projects.add(proj_dom)
        proj_alias = redactor.alias("Микро-проект", proj_dom)
        terms = [(proj_dom, proj_alias), (_sender_label(m), "[Платформа]")]
        years_ago = round(age_days / 365.0, 1)
        fid = _make_id("pet_project", proj_dom)
        _link_msg_finding(str(m["msg_key"]), fid, "knowledge")

        findings.append(
            {
                "id": fid,
                "vein": "knowledge",
                "group": "alter_ego",
                "category": "forgotten_pet_project",
                "tag_label": f"ЗАБЫТЫЙ ПРОЕКТ · {m['year']}",
                "color_role": "cyan",
                "title": f"Забытое увлечение {m['year']} года: «{proj_dom}» ({years_ago} г. тишины после старта)",
                "redacted_title": f"Забытый микро-проект {proj_alias} из {m['year']} года ({years_ago} г. тишины)",
                "summary": f"Короткий интенсивный спринт в {m['date_utc'][:7]}, о котором вы не вспоминали в почте {years_ago} г.",
                "redacted_summary": f"Вспышка энтузиазма вокруг собственного эксперимента в {m['year']} г. и {years_ago} г. тишины.",
                "counterparty": proj_dom,
                "redacted_counterparty": proj_alias,
                "meta_badge": f"СПЯЩИЙ · {m['year']}",
                "amount_display": "",
                "agent_prompt": f"Найди все следы проекта {proj_dom} в архиве и собери его полную историю.",
                "evidence": [_build_evidence_item(m, redactor, proj_alias, terms, _PET_PROJECT_RE)],
            }
        )
        micro_obsessions.append(
            {
                "label": proj_dom.upper(),
                "redacted_label": proj_alias.upper(),
                "span": f"{m['year']} · спящий {years_ago} г.",
                "color_role": "cyan",
                "finding_id": fid,
            }
        )

    # =========================================================================
    # VEIN 3: WEIRD SYNCHRONICITIES, RESONANCE TRIADS & HUMAN GRAVITY
    # =========================================================================
    resonance_nodes_map: dict[str, dict[str, object]] = {}
    resonance_edges: list[dict[str, object]] = []

    def _ensure_res_node(key: str, label: str, redacted_label: str, year: int, role: str) -> str:
        if key not in resonance_nodes_map:
            resonance_nodes_map[key] = {
                "id": key,
                "label": label,
                "redacted_label": redacted_label,
                "year": year,
                "role": role,
            }
        return key

    url_mentions: dict[str, list[dict[str, object]]] = defaultdict(list)
    all_saved_rare_urls: set[str] = set()
    saved_links_total: set[str] = set()
    for m in messages:
        if m["mail_class"] == "bulk_noise":
            continue
        for u in m["urls"]:  # type: ignore[union-attr]
            u_str = str(u)
            if "unsubscribe" in u_str.lower() or u_str.lower().startswith("mailto:"):
                continue
            try:
                sp = urlsplit(u_str)
            except ValueError:
                continue
            host = sp.netloc.lower().removeprefix("www.")
            if not host or host in _GENERIC_URL_HOSTS:
                continue
            path_clean = sp.path.strip("/")
            if len(path_clean) >= 2 or len(sp.query) >= 2:
                saved_links_total.add(f"{host}/{path_clean}")
            if len(path_clean) < 8:
                continue
            norm_u = f"{host}{sp.path.rstrip('/')}"
            all_saved_rare_urls.add(norm_u)
            if m["mail_class"] == "human" and not m["is_from_me"]:
                url_mentions[norm_u].append(m)

    featured_coincidence: dict[str, object] | None = None
    for norm_u, u_msgs in url_mentions.items():
        distinct_senders: dict[str, dict[str, object]] = {}
        for um in u_msgs:
            distinct_senders.setdefault(str(um["from_email"]), um)
        if len(distinct_senders) < 2:
            continue
        ordered = sorted(distinct_senders.values(), key=lambda x: int(x["timestamp"]))  # type: ignore[arg-type]
        first_m, last_m = ordered[0], ordered[-1]
        gap_days = (int(last_m["timestamp"]) - int(first_m["timestamp"])) / 86400.0
        if gap_days < 90:
            continue

        p1 = str(first_m["from_name"] or first_m["from_email"])
        p2 = str(last_m["from_name"] or last_m["from_email"])
        a1 = redactor.alias("Незнакомец", str(first_m["from_email"]))
        a2 = redactor.alias("Незнакомец", str(last_m["from_email"]))
        art_alias = redactor.alias("Редкий артефакт", norm_u)
        terms = [
            (p1, a1),
            (p2, a2),
            (str(first_m["from_email"]), a1),
            (str(last_m["from_email"]), a2),
            (norm_u, art_alias),
        ]
        years_apart = round(gap_days / 365.0, 1)
        fid = _make_id("synchro_url", norm_u)
        _link_msg_finding(str(first_m["msg_key"]), fid, "synchronicity")
        _link_msg_finding(str(last_m["msg_key"]), fid, "synchronicity")

        ev1 = _build_evidence_item(first_m, redactor, a1, terms)
        ev2 = _build_evidence_item(last_m, redactor, a2, terms)

        res_score = min(98, int(round(84 + years_apart * 3.2)))
        n1 = _ensure_res_node(str(first_m["from_email"]), p1, a1, int(first_m["year"]), "stranger")
        n2 = _ensure_res_node(str(last_m["from_email"]), p2, a2, int(last_m["year"]), "stranger")
        resonance_edges.append(
            {
                "from": n1,
                "to": n2,
                "strength_pct": res_score,
                "label": f"{res_score}% СВЯЗЬ",
                "redacted_label": f"{res_score}% РЕЗОНАНС",
                "finding_id": fid,
            }
        )

        if featured_coincidence is None:
            featured_coincidence = {
                "finding_id": fid,
                "span": f"{first_m['year']} ↔ {last_m['year']}",
                "title": f"Два незнакомца прислали один редкий текст ({years_apart} г. разницы)",
                "redacted_title": f"Два незнакомца упомянули один редкий артефакт ({years_apart} г. разницы)",
                "resonance": f"0.{res_score}",
            }

        findings.append(
            {
                "id": fid,
                "vein": "synchronicity",
                "group": "synchronicity",
                "category": "shared_artifact_synchronicity",
                "tag_label": f"СИНХРОНИЧНОСТЬ · {years_apart} Г.",
                "color_role": "cyan",
                "title": f"Два незнакомца с разницей в {years_apart} г. ({p1} и {p2}) прислали одну и ту же редкую ссылку",
                "redacted_title": f"Два не связанных человека с разницей в {years_apart} г. ({a1} и {a2}) прислали один редкий текст",
                "summary": f"Независимое совпадение из разных эпох ({first_m['date_utc'][:7]} ↔ {last_m['date_utc'][:7]}): «{norm_u}».",
                "redacted_summary": f"Две несвязанные ветки ({first_m['year']} ↔ {last_m['year']}) сошлись на одном редком материале {art_alias}.",
                "counterparty": f"{p1} ↔ {p2}",
                "redacted_counterparty": f"{a1} ↔ {a2}",
                "meta_badge": f"РЕЗОНАНС 0.{res_score}",
                "amount_display": "",
                "agent_prompt": f"Создай черновик письма (create-draft), чтобы познакомить {first_m['from_email']} и {last_m['from_email']} через этот резонанс.",
                "evidence": [ev1, ev2],
            }
        )
        diptychs.append(
            {
                "finding_id": fid,
                "heading": f"ДВА НЕЗНАКОМЦА — ОДНА ССЫЛКА ({years_apart} Г. РАЗНИЦЫ)",
                "redacted_heading": f"ДВА НЕЗНАКОМЦА — ОДИН АРТЕФАКТ ({years_apart} Г. РАЗНИЦЫ)",
                "bridge_label": f"РАЗРЫВ {years_apart} Г.",
                "color_role": "cyan",
                "left_date": str(first_m["date_utc"])[:7],
                "left_actor": p1,
                "redacted_left_actor": a1,
                "left_quote": ev1["verbatim_quote"],
                "redacted_left_quote": ev1["redacted_quote"],
                "right_date": str(last_m["date_utc"])[:7],
                "right_actor": p2,
                "redacted_right_actor": a2,
                "right_quote": ev2["verbatim_quote"],
                "redacted_right_quote": ev2["redacted_quote"],
            }
        )
        orbital_arcs.append(
            {
                "arc_code": f"ARC {len(orbital_arcs) + 1:02d}",
                "color_role": "cyan",
                "y1": int(first_m["year"]),
                "h1": _hour_angle(first_m),
                "y2": int(last_m["year"]),
                "h2": _hour_angle(last_m),
                "finding_id": fid,
                "label": f"{first_m['year']} ↔ {last_m['year']} ({years_apart} г.)",
                "redacted_label": f"Синхроничность ({years_apart} г.)",
            }
        )

    # Spatial & Temporal Orbit Intersections (Travel × Old Friend)
    recent_trips: list[tuple[str, str, dict[str, object], re.Pattern[str]]] = []
    life_atlas_entries: list[tuple[int, str, str, str]] = []
    seen_atlas: set[tuple[int, str]] = set()

    for m in messages:
        if m["is_from_me"]:
            continue
        combined = f"{m['subject']}\n{m['clean_body'][:2500]}"
        if not _TRAVEL_TICKET_RE.search(combined):
            continue
        for city_name, city_redacted, trip_re, presence_re in _CITY_GAZETTEER:
            if trip_re.search(combined):
                yr = int(m["year"])
                short_city = city_name.split("/")[0].strip()
                if (yr, short_city) not in seen_atlas:
                    seen_atlas.add((yr, short_city))
                    life_atlas_entries.append((yr, short_city, city_redacted, str(m["date_utc"])[:10]))
                age_days = (ref_ts - int(m["timestamp"])) / 86400.0
                if -30 <= age_days <= 45:
                    recent_trips.append((city_name, city_redacted, m, presence_re))

    seen_city_matches: set[tuple[str, str]] = set()
    for city_name, city_redacted, trip_msg, presence_re in recent_trips:
        for hm in messages:
            if hm["mail_class"] != "human" or hm["is_from_me"]:
                continue
            gap_days = (int(trip_msg["timestamp"]) - int(hm["timestamp"])) / 86400.0
            if gap_days < 45:
                continue
            combined_h = f"{hm['subject']}\n{hm['clean_body'][:2500]}"
            if not presence_re.search(combined_h):
                continue
            peer = str(hm["from_email"])
            if (city_name, peer) in seen_city_matches:
                continue
            seen_city_matches.add((city_name, peer))

            disp = str(hm["from_name"] or peer)
            p_alias = redactor.alias("Знакомый в городе", peer)
            v_alias = redactor.alias("Маршрут", _sender_label(trip_msg))
            short_city = city_name.split("/")[0].strip()
            terms = [
                (disp, p_alias),
                (peer, p_alias),
                (_sender_label(trip_msg), v_alias),
                (short_city, city_redacted),
                (city_name.split("/")[-1].strip(), city_redacted),
            ]
            months_ago = max(1, int(round(gap_days / 30.0)))
            fid = _make_id("travel_match", f"{city_name}:{peer}")
            _link_msg_finding(str(trip_msg["msg_key"]), fid, "synchronicity")
            _link_msg_finding(str(hm["msg_key"]), fid, "synchronicity")

            ev_trip = _build_evidence_item(trip_msg, redactor, v_alias, terms, _TRAVEL_TICKET_RE)
            ev_friend = _build_evidence_item(hm, redactor, p_alias, terms, presence_re)

            n_friend = _ensure_res_node(peer, disp, p_alias, int(hm["year"]), "contact")
            n_city = _ensure_res_node(f"city:{short_city}", f"Рейс: {short_city}", city_redacted, int(trip_msg["year"]), "city")
            resonance_edges.append(
                {
                    "from": n_friend,
                    "to": n_city,
                    "strength_pct": 86,
                    "label": "86% ГЕО-СВЯЗЬ",
                    "redacted_label": "86% МАРШРУТ",
                    "finding_id": fid,
                }
            )

            findings.append(
                {
                    "id": fid,
                    "vein": "synchronicity",
                    "group": "synchronicity",
                    "category": "travel_network_match",
                    "tag_label": f"ГЕО-ПЕРЕСЕЧЕНИЕ · {short_city.upper()}",
                    "color_role": "cyan",
                    "title": f"Билет в г. {short_city} совпал с приглашением от {disp} ({months_ago} мес. назад)",
                    "redacted_title": f"Поездка в {city_redacted} совпала с забытым приглашением от {p_alias} ({months_ago} мес. назад)",
                    "summary": f"В вашей почте лежит билет/бронь в {short_city}, а в архиве за {hm['date_utc'][:10]} — открытое приглашение встретиться там.",
                    "redacted_summary": f"Свежий маршрут пересекается в пространстве с архивным приглашением {months_ago}-месячной давности.",
                    "counterparty": f"{short_city} × {disp}",
                    "redacted_counterparty": f"{city_redacted} × {p_alias}",
                    "meta_badge": f"ОРБИТА · {months_ago} МЕС.",
                    "amount_display": "",
                    "agent_prompt": f"Создай черновик письма (create-draft) для {peer}: напиши, что я скоро буду в г. {short_city}, и предложи встретиться.",
                    "evidence": [ev_friend, ev_trip],
                }
            )

    # Six-Degrees Organization Bridge Across Years
    for dom, dom_msgs in by_domain.items():
        if dom in _FREEMAIL_DOMAINS:
            continue
        human_dom = [m for m in dom_msgs if m["mail_class"] == "human" and not m["is_from_me"]]
        if len(human_dom) < 2:
            continue
        newest, oldest = human_dom[-1], human_dom[0]
        if (ref_ts - int(newest["timestamp"])) > 90 * 86400:
            continue
        gap_days = (int(newest["timestamp"]) - int(oldest["timestamp"])) / 86400.0
        if gap_days < 450 or newest["thread_id"] == oldest["thread_id"] or newest["from_email"] == oldest["from_email"]:
            continue

        d_alias = redactor.alias("Лаборатория / Команда", dom)
        new_p = str(newest["from_name"] or newest["from_email"])
        old_p = str(oldest["from_name"] or oldest["from_email"])
        np_alias = redactor.alias("Новый собеседник", str(newest["from_email"]))
        op_alias = redactor.alias("Архивный знакомый", str(oldest["from_email"]))
        terms = [(dom, "org.example"), (new_p, np_alias), (old_p, op_alias)]
        years_gap = round(gap_days / 365.0, 1)
        fid = _make_id("domain_bridge", dom)
        _link_msg_finding(str(oldest["msg_key"]), fid, "synchronicity")
        _link_msg_finding(str(newest["msg_key"]), fid, "synchronicity")

        n_old = _ensure_res_node(str(oldest["from_email"]), old_p, op_alias, int(oldest["year"]), "contact")
        n_new = _ensure_res_node(str(newest["from_email"]), new_p, np_alias, int(newest["year"]), "contact")
        resonance_edges.append(
            {
                "from": n_old,
                "to": n_new,
                "strength_pct": 79,
                "label": "79% МОСТ",
                "redacted_label": "79% КОМАНДА",
                "finding_id": fid,
            }
        )

        findings.append(
            {
                "id": fid,
                "vein": "synchronicity",
                "group": "synchronicity",
                "category": "domain_bridge",
                "tag_label": f"СКРЫТЫЙ МОСТ · {years_gap} Г.",
                "color_role": "cyan",
                "title": f"Эффект тесного мира в @{dom}: за {years_gap} г. до письма от {new_p} вам уже писал их коллега {old_p}",
                "redacted_title": f"Эффект тесного мира в {d_alias}: найден забытый диалог внутри этой же команды {years_gap} г. назад",
                "summary": f"Свежий контакт от {newest['date_utc'][:10]} неожиданно замыкает круг с тёплой веткой от {oldest['date_utc'][:10]}.",
                "redacted_summary": f"Новый входящий диалог замыкает круг с вашей архивной перепиской {years_gap}-летней давности.",
                "counterparty": f"{old_p} → {new_p}",
                "redacted_counterparty": f"{op_alias} → {np_alias}",
                "meta_badge": f"{oldest['year']} ↔ {newest['year']}",
                "amount_display": "",
                "agent_prompt": f"Покажи связь между архивной веткой {oldest['thread_id']} и новой веткой {newest['thread_id']}.",
                "evidence": [
                    _build_evidence_item(oldest, redactor, op_alias, terms),
                    _build_evidence_item(newest, redactor, np_alias, terms),
                ],
            }
        )

    # Human Gravity, Reply Physics, Faded Bonds & Broken Promises
    my_reply_latencies: dict[str, list[float]] = defaultdict(list)
    for tid, t_msgs in threads.items():
        for i in range(1, len(t_msgs)):
            prev_m, curr_m = t_msgs[i - 1], t_msgs[i]
            if prev_m["mail_class"] != "human" or curr_m["mail_class"] != "human":
                continue
            delta_min = (int(curr_m["timestamp"]) - int(prev_m["timestamp"])) / 60.0
            if 0 < delta_min <= 14 * 1440 and (not prev_m["is_from_me"] and curr_m["is_from_me"]):
                peer = str(prev_m["from_email"])
                if peer not in owner_emails:
                    my_reply_latencies[peer].append(delta_min)

    contact_stats: dict[str, dict[str, object]] = {}
    yearly_contact_volume: dict[int, Counter[str]] = defaultdict(Counter)

    for m in messages:
        if m["mail_class"] != "human":
            continue
        to_set = set(m["to_emails"])  # type: ignore[arg-type]
        if m["is_from_me"] and to_set <= owner_emails:
            continue
        peers = (
            [a for a in m["to_emails"] if a not in owner_emails]  # type: ignore[union-attr]
            if m["is_from_me"]
            else ([str(m["from_email"])] if str(m["from_email"]) not in owner_emails else [])
        )
        direction = "sent" if m["is_from_me"] else "recv"

        for peer in peers:
            if not peer or "@" not in peer:
                continue
            yearly_contact_volume[int(m["year"])][peer] += 1
            st = contact_stats.setdefault(
                peer,
                {"name": "", "sent": 0, "recv": 0, "first_ts": int(m["timestamp"]), "last_msg": m},
            )
            st[direction] = int(st[direction]) + 1  # type: ignore[arg-type]
            if not m["is_from_me"] and m["from_name"]:
                st["name"] = str(m["from_name"])
            if int(m["timestamp"]) >= int(st["last_msg"]["timestamp"]):  # type: ignore[index]
                st["last_msg"] = m

    reply_medians: list[tuple[float, str]] = [
        (statistics.median(lats), peer) for peer, lats in my_reply_latencies.items() if len(lats) >= 2
    ]
    reply_medians.sort(key=lambda x: x[0])

    if len(reply_medians) >= 2:
        fast_min, fast_peer = reply_medians[0]
        slow_min, slow_peer = reply_medians[-1]
        if slow_min / max(1.0, fast_min) >= 25.0:
            fast_disp = str(contact_stats.get(fast_peer, {}).get("name") or fast_peer)
            slow_disp = str(contact_stats.get(slow_peer, {}).get("name") or slow_peer)
            fa = redactor.alias("Близкая орбита", fast_peer)
            sa = redactor.alias("Дальняя орбита", slow_peer)
            ratio = int(round(slow_min / max(1.0, fast_min)))
            fast_msg = contact_stats[fast_peer]["last_msg"]  # type: ignore[assignment]
            slow_msg = contact_stats[slow_peer]["last_msg"]  # type: ignore[assignment]
            terms = [(fast_disp, fa), (fast_peer, fa), (slow_disp, sa), (slow_peer, sa)]
            fid = _make_id("reply_asymmetry", f"{fast_peer}:{slow_peer}")
            _link_msg_finding(str(fast_msg["msg_key"]), fid, "synchronicity")  # type: ignore[index]
            _link_msg_finding(str(slow_msg["msg_key"]), fid, "synchronicity")  # type: ignore[index]

            findings.append(
                {
                    "id": fid,
                    "vein": "synchronicity",
                    "group": "gravity",
                    "category": "reply_asymmetry",
                    "tag_label": f"ПАРАДОКС ОТВЕТА · ×{ratio}",
                    "color_role": "cyan",
                    "title": f"Детектор приоритетов: {fast_disp} получает ответ за {_fmt_duration_ru(fast_min)}, а {slow_disp} — через {_fmt_duration_ru(slow_min)}",
                    "redacted_title": f"Разрыв скорости реакции ×{ratio}: {_fmt_duration_ru(fast_min)} для {fa} против {_fmt_duration_ru(slow_min)} для {sa}",
                    "summary": "Таймстампы ваших ответов рисуют честную карту внутренней гравитации.",
                    "redacted_summary": "Таймстампы реальных ответов показывают разницу скорости реакции в сотни раз между орбитами общения.",
                    "counterparty": f"{fast_disp} vs {slow_disp}",
                    "redacted_counterparty": f"{fa} vs {sa}",
                    "meta_badge": f"{_fmt_duration_ru(fast_min)} ↔ {_fmt_duration_ru(slow_min)}",
                    "amount_display": "",
                    "agent_prompt": "Покажи мой полный рейтинг собеседников по медианной скорости ответа.",
                    "evidence": [
                        _build_evidence_item(fast_msg, redactor, fa, terms),  # type: ignore[arg-type]
                        _build_evidence_item(slow_msg, redactor, sa, terms),  # type: ignore[arg-type]
                    ],
                }
            )

    # Broken Promises
    for tid, t_msgs in threads.items():
        my_msgs = [m for m in t_msgs if m["is_from_me"]]
        if not my_msgs:
            continue
        last_my = my_msgs[-1]
        to_set = set(last_my["to_emails"])  # type: ignore[arg-type]
        if to_set and to_set <= owner_emails:
            continue
        age_days = (ref_ts - int(last_my["timestamp"])) / 86400.0
        if age_days < 4 or age_days > 540 or not _PROMISE_RE.search(str(last_my["clean_body"])):
            continue
        later_msgs = [m for m in t_msgs if int(m["timestamp"]) > int(last_my["timestamp"]) and not m["is_from_me"]]
        if last_my["attachments"] and not later_msgs:
            continue

        recipients = [
            a
            for a in (list(last_my["to_emails"]) + [str(m["from_email"]) for m in t_msgs])  # type: ignore[arg-type]
            if a not in owner_emails
        ]
        person = recipients[0] if recipients else "собеседник"
        person_disp = str(contact_stats.get(person, {}).get("name") or person)
        p_alias = redactor.alias("Ожидающий контакт", person)
        terms = [(person, p_alias), (person_disp, p_alias)]
        ev_list = [_build_evidence_item(last_my, redactor, p_alias, terms, _PROMISE_RE)]
        if later_msgs:
            p_name = str(later_msgs[-1]["from_name"])
            if p_name:
                terms.append((p_name, p_alias))
            ev_list.append(_build_evidence_item(later_msgs[-1], redactor, p_alias, terms))

        fid = _make_id("broken_promise", tid)
        _link_msg_finding(str(last_my["msg_key"]), fid, "synchronicity")
        bump_note = " Собеседник вежливо напомнил, но тред замер." if later_msgs else ""
        findings.append(
            {
                "id": fid,
                "vein": "synchronicity",
                "group": "gravity",
                "category": "broken_promise",
                "tag_label": "ЗАБЫТОЕ «ПРИШЛЮ ЗАВТРА»",
                "color_role": "coral",
                "title": f"Незакрытое обещание для {person_disp} ({int(round(age_days))} дн. назад) — «{last_my['subject']}»",
                "redacted_title": f"Незакрытое обещание для {p_alias} ({int(round(age_days))} дн. назад)",
                "summary": f"Ваша фраза-обязательство осталась последним вашим сообщением в цепочке.{bump_note}",
                "redacted_summary": f"Обещание прислать материалы осталось без продолжения ({int(round(age_days))} дн. назад).{bump_note}",
                "counterparty": person_disp,
                "redacted_counterparty": p_alias,
                "meta_badge": f"ПАУЗА {int(round(age_days))} ДН.",
                "amount_display": "",
                "agent_prompt": f"Создай черновик тёплого ответа (create-draft) в ветке {tid} для {person}.",
                "evidence": ev_list,
            }
        )

    # Dropped Warm Intros
    broken_tids = {e["thread_id"] for f in findings if f["category"] == "broken_promise" for e in f["evidence"]}  # type: ignore[index]
    for tid, t_msgs in threads.items():
        if tid in broken_tids:
            continue
        last_m = t_msgs[-1]
        if last_m["is_from_me"] or last_m["mail_class"] != "human":
            continue
        age_days = (ref_ts - int(last_m["timestamp"])) / 86400.0
        if age_days < 4 or age_days > 365:
            continue
        combined = f"{last_m['subject']}\n{last_m['clean_body'][:2000]}"
        if not (_OPPORTUNITY_CUE_RE.search(combined) or ("?" in str(last_m["clean_body"]) and any(m["is_from_me"] for m in t_msgs))):
            continue

        sender_disp = str(last_m["from_name"] or last_m["from_email"])
        s_alias = redactor.alias("Тёплое знакомство", str(last_m["from_email"]))
        terms = [(sender_disp, s_alias), (str(last_m["from_email"]), s_alias), (str(last_m["from_domain"]), "circle.example")]
        fid = _make_id("dropped_warm", tid)
        _link_msg_finding(str(last_m["msg_key"]), fid, "synchronicity")
        findings.append(
            {
                "id": fid,
                "vein": "synchronicity",
                "group": "gravity",
                "category": "dropped_warm_thread",
                "tag_label": "ЗАТЕРЯННОЕ ИНТРО",
                "color_role": "gold",
                "title": f"Живое письмо без ответа ({int(round(age_days))} дн.): {sender_disp} — «{last_m['subject']}»",
                "redacted_title": f"Живое письмо-знакомство от {s_alias} без ответа ({int(round(age_days))} дн.)",
                "summary": f"Личное приглашение от {last_m['date_utc'][:10]} утонуло под слоем рассылок.",
                "redacted_summary": f"Персональное приглашение или интро ждёт ответа {int(round(age_days))} дн.",
                "counterparty": sender_disp,
                "redacted_counterparty": s_alias,
                "meta_badge": f"{int(round(age_days))} ДН. ТИШИНЫ",
                "amount_display": "",
                "agent_prompt": f"Создай черновик ответа (create-draft) для {last_m['from_email']} по письму {last_m['msg_key']}.",
                "evidence": [_build_evidence_item(last_m, redactor, s_alias, terms, _OPPORTUNITY_CUE_RE)],
            }
        )

    # Faded Close Bonds (Relationship Decay)
    decayed_candidates: list[tuple[float, str, dict[str, object]]] = []
    for peer, st in contact_stats.items():
        sent_n, recv_n = int(st["sent"]), int(st["recv"])  # type: ignore[arg-type]
        total_n = sent_n + recv_n
        last_m = st["last_msg"]  # type: ignore[assignment]
        silence_days = (ref_ts - int(last_m["timestamp"])) / 86400.0  # type: ignore[index]
        if sent_n >= 4 and recv_n >= 4 and total_n >= 10 and silence_days >= 270:
            score = min(sent_n, recv_n) * math.log2(total_n + 1)
            decayed_candidates.append((score, peer, st))

    decayed_candidates.sort(key=lambda x: x[0], reverse=True)
    for _, peer, st in decayed_candidates[:4]:
        last_m = st["last_msg"]  # type: ignore[assignment]
        disp = str(st["name"] or peer)
        c_alias = redactor.alias("Человек эпохи", peer)
        terms = [(disp, c_alias), (peer, c_alias)]
        total_n = int(st["sent"]) + int(st["recv"])  # type: ignore[arg-type]
        silence_months = int(round(((ref_ts - int(last_m["timestamp"])) / 86400.0) / 30.0))  # type: ignore[index]
        fid = _make_id("rel_decay", peer)
        _link_msg_finding(str(last_m["msg_key"]), fid, "synchronicity")  # type: ignore[index]

        findings.append(
            {
                "id": fid,
                "vein": "synchronicity",
                "group": "gravity",
                "category": "relationship_decay",
                "tag_label": f"ТИШИНА {silence_months} МЕС.",
                "color_role": "violet",
                "title": f"Угасшая близкая орбита: {disp} ({total_n} взаимных писем и {silence_months} мес. тишины)",
                "redacted_title": f"Угасшая близкая орбита: {c_alias} ({total_n} писем в прошлом, {silence_months} мес. паузы)",
                "summary": f"Вы активно обменивались идеями ({st['sent']} ваших / {st['recv']} входящих), но с {last_m['date_utc'][:7]} связь прервалась.",
                "redacted_summary": f"Плотный диалог ({total_n} писем) резко оборвался {silence_months} мес. назад.",
                "counterparty": disp,
                "redacted_counterparty": c_alias,
                "meta_badge": f"{total_n} ПИСЕМ → ПАУЗА",
                "amount_display": "",
                "agent_prompt": f"Создай черновик тёплого письма без делового повода (create-draft) для {peer}.",
                "evidence": [_build_evidence_item(last_m, redactor, c_alias, terms)],  # type: ignore[arg-type]
            }
        )

    # =========================================================================
    # VEIN 4: GOLD VEINS — MONEY, URGENT BOOKINGS, SUBSCRIPTIONS, REFUNDS, WARRANTY
    # =========================================================================
    direct_money_exposure: Counter[str] = Counter()
    recurring_annual_by_vendor: dict[tuple[str, str], float] = {}
    warranty_by_currency: Counter[str] = Counter()
    money_items_summary: list[dict[str, object]] = []

    # Pre-index settled payment receipts `(currency, amount, timestamp, thread_id)` to suppress paid negative controls
    paid_receipt_events: list[tuple[str, float, int, str]] = []
    for m in messages:
        if m["mail_class"] == "bulk_noise":
            continue
        comb = f"{m['subject']}\n{m['clean_body'][:2000]}"
        if _PAID_RECEIPT_RE.search(comb) and not _UNPAID_BOOKING_RE.search(comb):
            for amt_obj in m["amounts"]:  # type: ignore[union-attr]
                paid_receipt_events.append(
                    (
                        str(amt_obj["currency"]),
                        float(amt_obj["amount"]),  # type: ignore[arg-type]
                        int(m["timestamp"]),
                        str(m["thread_id"]),
                    )
                )

    # 4.1 Urgent Unpaid Bookings (deduplicated per thread / vendor+amount)
    seen_booking_keys: set[tuple[str, str, float]] = set()
    for m in messages:
        if m["is_from_me"] or m["mail_class"] == "bulk_noise":
            continue
        age_days = (ref_ts - int(m["timestamp"])) / 86400.0
        if age_days < -2 or age_days > 30:
            continue
        comb = f"{m['subject']}\n{m['clean_body'][:2500]}"
        if not _UNPAID_BOOKING_RE.search(comb):
            continue
        val, cur, disp_amt = _primary_amount(m)
        m_ts = int(m["timestamp"])
        settled = any(
            (r_tid == m["thread_id"] and r_ts >= m_ts)
            or (cur and r_cur == cur and abs(r_val - val) < 0.01 and 0 <= (r_ts - m_ts) <= 96 * 3600)
            for r_cur, r_val, r_ts, r_tid in paid_receipt_events
        )
        if settled:
            continue
        b_dedup = (str(m["from_domain"]), cur, round(val, 2))
        if b_dedup in seen_booking_keys:
            continue
        seen_booking_keys.add(b_dedup)

        vendor = _sender_label(m)
        v_alias = redactor.alias("Отель / Бронь", str(m["from_domain"]))
        terms = [(vendor, v_alias), (str(m["from_domain"]), "booking.example")]
        for c_name, c_red, c_re, _ in _CITY_GAZETTEER:
            if c_re.search(comb):
                terms.append((c_name.split("/")[0].strip(), c_red))
        fid = _make_id("unpaid_booking", str(m["msg_key"]))
        _link_msg_finding(str(m["msg_key"]), fid, "money")
        if cur and val > 0:
            direct_money_exposure[cur] += val  # type: ignore[assignment]

        findings.append(
            {
                "id": fid,
                "vein": "money",
                "group": "money",
                "category": "unpaid_booking",
                "tag_label": f"ГОРЯЩАЯ БРОНЬ · {disp_amt or 'ОПЛАТА'}",
                "color_role": "coral",
                "title": f"Неоплаченная бронь ({vendor}): {disp_amt} — риск автоматической аннуляции!",
                "redacted_title": f"Неоплаченная бронь ({v_alias}): {disp_amt} — ожидает оплаты по ссылке",
                "summary": f"Письмо «{m['subject']}» от {m['date_utc'][:10]} без подтверждающего чека ОФД.",
                "redacted_summary": f"Бронирование на сумму {disp_amt} без последующего кассового чека в почте.",
                "counterparty": vendor,
                "redacted_counterparty": v_alias,
                "meta_badge": disp_amt or "СРОЧНО",
                "amount_display": disp_amt,
                "agent_prompt": f"Открой письмо {m['msg_key']} ({vendor}) и проверь точный дедлайн оплаты брони.",
                "evidence": [_build_evidence_item(m, redactor, v_alias, terms, _UNPAID_BOOKING_RE)],
            }
        )
        money_items_summary.append(
            {
                "finding_id": fid,
                "kind": "ГОРЯЩАЯ БРОНЬ",
                "vendor": vendor,
                "redacted_vendor": v_alias,
                "amount": disp_amt,
                "urgency": "coral",
            }
        )

    # 4.2 Active Trial Timebombs (e.g. Loom $24 vs cancelled Raycast negative control)
    for dom, dom_msgs in by_domain.items():
        cancelled_ts = max(
            (
                int(cm["timestamp"])
                for cm in dom_msgs
                if _TRIAL_CANCEL_RE.search(f"{cm['subject']}\n{cm['clean_body'][:1500]}")
            ),
            default=0,
        )
        for m in dom_msgs:
            if m["is_from_me"] or m["mail_class"] == "bulk_noise":
                continue
            age_days = (ref_ts - int(m["timestamp"])) / 86400.0
            if age_days < 0 or age_days > 35:
                continue
            comb = f"{m['subject']}\n{m['clean_body'][:2000]}"
            if not _TRIAL_START_RE.search(comb):
                continue
            if cancelled_ts >= int(m["timestamp"]):
                continue

            val, cur, disp_amt = _primary_amount(m)
            vendor = _sender_label(m)
            v_alias = redactor.alias("SaaS-триал", dom)
            terms = [(vendor, v_alias), (dom, "trial.example")]
            fid = _make_id("trial_timebomb", str(m["msg_key"]))
            _link_msg_finding(str(m["msg_key"]), fid, "money")
            if cur and val > 0:
                annual = val * 12.0
                prev_ann = recurring_annual_by_vendor.get((dom, cur), 0.0)
                recurring_annual_by_vendor[(dom, cur)] = max(prev_ann, annual)

            findings.append(
                {
                    "id": fid,
                    "vein": "money",
                    "group": "money",
                    "category": "trial_timebomb",
                    "tag_label": f"ТРИАЛ-БОМБА · {disp_amt}/МЕС",
                    "color_role": "coral",
                    "title": f"Активный триал {vendor} скоро спишет {disp_amt}/мес (отмены в архиве нет)",
                    "redacted_title": f"Активный триал {v_alias} скоро перейдёт в автосписание {disp_amt}/мес",
                    "summary": f"Старт триала {m['date_utc'][:10]}; подтверждения отмены подписки от @{dom} не найдено.",
                    "redacted_summary": f"Пробный период активирован {int(round(age_days))} дн. назад без письма об отключении автопродления.",
                    "counterparty": vendor,
                    "redacted_counterparty": v_alias,
                    "meta_badge": f"{disp_amt}/МЕС",
                    "amount_display": f"{disp_amt}/мес",
                    "agent_prompt": f"Проверь все письма от {dom} и напомни отменить триал до автосписания.",
                    "evidence": [_build_evidence_item(m, redactor, v_alias, terms, _TRIAL_START_RE)],
                }
            )
            money_items_summary.append(
                {
                    "finding_id": fid,
                    "kind": "АВТОСПИСАНИЕ ТРИАЛА",
                    "vendor": vendor,
                    "redacted_vendor": v_alias,
                    "amount": f"{disp_amt}/мес",
                    "urgency": "coral",
                }
            )

    # 4.3 Silent Price Creep & 4.4 Zombie Subscriptions
    _ACTIVITY_SIGNAL_RE = re.compile(
        r"(?:commented\s+on|shared\s+with\s+you|invited\s+you|new\s+activity|deployed|merged|login\s+alert|"
        r"прокомментировал|поделил\w+|активност\w+)",
        re.IGNORECASE,
    )
    for dom, dom_msgs in by_domain.items():
        if dom in _FREEMAIL_DOMAINS:
            continue
        sub_charges: list[tuple[dict[str, object], float, str]] = []
        non_billing_activity = False
        for m in dom_msgs:
            comb = f"{m['subject']}\n{m['clean_body'][:1500]}"
            if _RECURRING_SUB_RE.search(comb):
                val, cur, _ = _primary_amount(m)
                if val > 0 and cur:
                    sub_charges.append((m, val, cur))
            elif not _TRIAL_START_RE.search(comb):
                if (ref_ts - int(m["timestamp"])) <= 120 * 86400 and (
                    m["mail_class"] != "bulk_noise" or not m["has_list_unsubscribe"] or _ACTIVITY_SIGNAL_RE.search(comb)
                ):
                    non_billing_activity = True

        if len(sub_charges) < 4:
            continue
        sub_charges.sort(key=lambda x: int(x[0]["timestamp"]))
        latest_m, latest_val, latest_cur = sub_charges[-1]
        if (ref_ts - int(latest_m["timestamp"])) > 50 * 86400:
            continue
        same_cur = [(m, v) for m, v, c in sub_charges if c == latest_cur]
        if len(same_cur) < 4:
            continue

        # Detect billing cadence from median interval between receipts (monthly vs quarterly vs annual)
        charge_ts = [int(m["timestamp"]) for m, _ in same_cur]
        intervals_d = [(charge_ts[i] - charge_ts[i - 1]) / 86400.0 for i in range(1, len(charge_ts)) if charge_ts[i] > charge_ts[i - 1]]
        med_interval_d = statistics.median(intervals_d) if intervals_d else 30.0
        if med_interval_d >= 270:
            periods_per_year = 1.0
            period_unit = "год"
        elif med_interval_d >= 70:
            periods_per_year = 4.0
            period_unit = "кв"
        else:
            periods_per_year = 12.0
            period_unit = "мес"

        early_vals = [v for _, v in same_cur[: len(same_cur) // 2]]
        early_med = statistics.median(early_vals)
        vendor = _sender_label(latest_m).replace(" Billing", "").strip()
        v_alias = redactor.alias("Подписка", dom)
        terms = [(vendor, v_alias), (_sender_label(latest_m), v_alias), (dom, "sub.example")]

        # Silent Price Creep
        if latest_val > early_med * 1.15:
            old_disp = _format_currency(early_med, latest_cur)
            new_disp = _format_currency(latest_val, latest_cur)
            delta_yr = (latest_val - early_med) * periods_per_year
            delta_disp = _format_currency(delta_yr, latest_cur)
            fid = _make_id("price_creep", dom)
            _link_msg_finding(str(same_cur[0][0]["msg_key"]), fid, "money")
            _link_msg_finding(str(latest_m["msg_key"]), fid, "money")
            prev_ann = recurring_annual_by_vendor.get((dom, latest_cur), 0.0)
            recurring_annual_by_vendor[(dom, latest_cur)] = max(prev_ann, delta_yr)

            findings.append(
                {
                    "id": fid,
                    "vein": "money",
                    "group": "money",
                    "category": "silent_price_creep",
                    "tag_label": f"ТИХИЙ РОСТ ЦЕНЫ · +{delta_disp}/ГОД",
                    "color_role": "gold",
                    "title": f"Тихое подорожание {vendor}: тариф вырос с {old_disp} до {new_disp}/{period_unit} (+{delta_disp}/год)",
                    "redacted_title": f"Тихое подорожание {v_alias}: списание выросло с {old_disp} до {new_disp}/{period_unit}",
                    "summary": f"Сравнение {len(same_cur)} чеков @{dom} выявило скрытый скачок цены на {int(round((latest_val / early_med - 1) * 100))}%.",
                    "redacted_summary": f"Последовательность из {len(same_cur)} ежемесячных чеков показала рост тарифа без отдельного согласия.",
                    "counterparty": vendor,
                    "redacted_counterparty": v_alias,
                    "meta_badge": f"{old_disp} → {new_disp}",
                    "amount_display": f"+{delta_disp}/год",
                    "agent_prompt": f"Сравни все чеки от {dom} и подготовь запрос в поддержку на возврат прежнего тарифа.",
                    "evidence": [
                        _build_evidence_item(same_cur[0][0], redactor, v_alias, terms),
                        _build_evidence_item(latest_m, redactor, v_alias, terms),
                    ],
                }
            )
            money_items_summary.append(
                {
                    "finding_id": fid,
                    "kind": "ТИХИЙ РОСТ ТАРИФА",
                    "vendor": vendor,
                    "redacted_vendor": v_alias,
                    "amount": f"{old_disp} → {new_disp}",
                    "urgency": "gold",
                }
            )

        # Zombie Subscription (zero usage notifications in last 120d)
        if not non_billing_activity:
            months_n = len(same_cur)
            ann_val = latest_val * periods_per_year
            ann_disp = _format_currency(ann_val, latest_cur)
            mo_disp = _format_currency(latest_val, latest_cur)
            fid = _make_id("zombie_sub", dom)
            _link_msg_finding(str(latest_m["msg_key"]), fid, "money")
            prev_ann = recurring_annual_by_vendor.get((dom, latest_cur), 0.0)
            recurring_annual_by_vendor[(dom, latest_cur)] = max(prev_ann, ann_val)

            findings.append(
                {
                    "id": fid,
                    "vein": "money",
                    "group": "money",
                    "category": "zombie_subscription",
                    "tag_label": f"ЗОМБИ-ПОДПИСКА · {ann_disp}/ГОД",
                    "color_role": "gold",
                    "title": f"Зомби-подписка {vendor}: {months_n} автосписаний по {mo_disp}/мес при нулевой активности ({ann_disp}/год)",
                    "redacted_title": f"Зомби-подписка {v_alias}: {months_n} списаний по {mo_disp}/мес ({ann_disp}/год)",
                    "summary": f"Только биллинговые чеки от @{dom} и ни одного рабочего уведомления или входа за {months_n} мес.",
                    "redacted_summary": f"Ежемесячные автоплатежи на протяжении {months_n} мес. при полном отсутствии следов использования сервиса.",
                    "counterparty": vendor,
                    "redacted_counterparty": v_alias,
                    "meta_badge": f"{ann_disp}/ГОД",
                    "amount_display": f"{ann_disp}/год",
                    "agent_prompt": f"Проверь, были ли хоть какие-то рабочие письма от {dom}, кроме чеков оплаты.",
                    "evidence": [
                        _build_evidence_item(same_cur[0][0], redactor, v_alias, terms),
                        _build_evidence_item(latest_m, redactor, v_alias, terms),
                    ],
                }
            )
            money_items_summary.append(
                {
                    "finding_id": fid,
                    "kind": "ЗОМБИ-ПОДПИСКА",
                    "vendor": vendor,
                    "redacted_vendor": v_alias,
                    "amount": f"{ann_disp}/год",
                    "urgency": "gold",
                }
            )

    # 4.5 Unclaimed EC261 Flight Compensation & Stalled Approved Refunds (deduplicated per thread)
    seen_refund_threads: set[str] = set()
    for m in messages:
        if m["is_from_me"] or m["mail_class"] == "bulk_noise":
            continue
        if str(m["thread_id"]) in seen_refund_threads:
            continue
        comb = f"{m['subject']}\n{m['clean_body'][:2500]}"
        if not _EC261_OR_REFUND_RE.search(comb):
            continue
        t_msgs = threads[str(m["thread_id"])]
        has_my_followup = any(tm["is_from_me"] and int(tm["timestamp"]) > int(m["timestamp"]) for tm in t_msgs)
        if has_my_followup:
            continue
        seen_refund_threads.add(str(m["thread_id"]))

        val, cur, disp_amt = _primary_amount(m)
        vendor = _sender_label(m).replace(" Flight Update", "").replace(" Поддержка", "").strip()
        v_alias = redactor.alias("Перевозчик / Сервис", str(m["from_domain"]))
        terms = [(vendor, v_alias), (_sender_label(m), v_alias), (str(m["from_domain"]), "claim.example")]
        fid = _make_id("refund_ec261", str(m["msg_key"]))
        _link_msg_finding(str(m["msg_key"]), fid, "money")
        if cur and val > 0:
            direct_money_exposure[cur] += val  # type: ignore[assignment]

        findings.append(
            {
                "id": fid,
                "vein": "money",
                "group": "money",
                "category": "unclaimed_refund_ec261",
                "tag_label": f"НЕВОСТРЕБОВАННЫЙ ВОЗВРАТ · {disp_amt}",
                "color_role": "emerald",
                "title": f"Живые деньги к возврату от {vendor}: {disp_amt} — «{m['subject']}»",
                "redacted_title": f"Невостребованная компенсация / возврат от {v_alias}: {disp_amt}",
                "summary": f"Право на выплату {disp_amt} от {m['date_utc'][:10]} лежит без вашего ответного заявления в треде.",
                "redacted_summary": f"Одобренный возврат или компенсация EC261 на сумму {disp_amt} ждёт вашего ответа.",
                "counterparty": vendor,
                "redacted_counterparty": v_alias,
                "meta_badge": f"+{disp_amt}",
                "amount_display": disp_amt,
                "agent_prompt": f"Создай черновик заявления (create-draft) на выплату {disp_amt} по письму {m['msg_key']}.",
                "evidence": [_build_evidence_item(m, redactor, v_alias, terms, _EC261_OR_REFUND_RE)],
            }
        )
        money_items_summary.append(
            {
                "finding_id": fid,
                "kind": "К ВОЗВРАТУ",
                "vendor": vendor,
                "redacted_vendor": v_alias,
                "amount": disp_amt,
                "urgency": "emerald",
            }
        )

    payment_reports: dict[tuple[str, str], int] = {}
    for reply in messages:
        if reply["is_from_me"] or reply["mail_class"] == "bulk_noise":
            continue
        for match in _PAYMENT_REPORT_RE.finditer(str(reply["clean_body"])[:2000]):
            key = (str(reply["from_email"]).casefold(), match[1].casefold())
            payment_reports[key] = max(payment_reports.get(key, 0), int(reply["timestamp"]))

    seen_invoices: set[tuple[str, str]] = set()
    for m in messages:
        if not m["is_from_me"]:
            continue
        age_days = (ref_ts - int(m["timestamp"])) / 86400.0
        if age_days < 14 or age_days > 365:
            continue
        comb = f"{m['subject']}\n{m['clean_body'][:2000]}"
        if not _OUTBOUND_INVOICE_RE.search(comb):
            continue
        thread = str(m["thread_id"])
        refs = {ref.casefold() for ref in _INVOICE_ID_RE.findall(comb)}
        number = next(iter(refs)) if len(refs) == 1 else ""
        if (thread, number) in seen_invoices:
            continue
        later_replies = []
        for reply in threads[thread]:
            if reply["is_from_me"] or int(reply["timestamp"]) <= int(m["timestamp"]):
                continue
            mentioned = _INVOICE_ID_RE.findall(str(reply["clean_body"])[:2000])
            if number and mentioned and number not in {ref.casefold() for ref in mentioned}:
                continue
            later_replies.append(reply)
        pending = max(later_replies, key=lambda tm: int(tm["timestamp"]), default=None)
        if pending and not _PAYMENT_PENDING_RE.search(str(pending["clean_body"])[:2000]):
            continue

        val, cur, disp_amt = _primary_amount(m)
        peers = [a for a in m["to_emails"] if a not in owner_emails]  # type: ignore[union-attr]
        client_email = str(peers[0]) if peers else "клиент"
        if number and len(peers) == 1:
            reported = payment_reports.get((client_email.casefold(), number), 0)
            if reported > int((pending or m)["timestamp"]):
                continue
        seen_invoices.add((thread, number))
        client_dom = client_email.split("@", 1)[1] if "@" in client_email else client_email
        c_alias = redactor.alias("Заказчик", client_dom)
        terms = [(client_email, c_alias), (client_dom, "client.example")]
        evidence = [_build_evidence_item(m, redactor, c_alias, terms, _OUTBOUND_INVOICE_RE)]
        if pending:
            evidence.append(_build_evidence_item(pending, redactor, c_alias, terms, _PAYMENT_PENDING_RE))
        status = "В ответе упомянуто ожидание оплаты или согласования." if pending else "Ответа по этому счёту в ветке не найдено."
        details = " Вложения — " + ", ".join(m["attachments"]) + "." if m["attachments"] else ""
        fid = _make_id("unpaid_invoice", str(m["msg_key"]))
        _link_msg_finding(str(m["msg_key"]), fid, "money")
        if cur and val > 0:
            direct_money_exposure[cur] += val  # type: ignore[assignment]

        findings.append(
            {
                "id": fid,
                "vein": "money",
                "group": "money",
                "category": "unpaid_invoice",
                "tag_label": f"СЧЁТ К СВЕРКЕ · {disp_amt}",
                "color_role": "gold",
                "title": f"Счёт к сверке · {disp_amt} для @{client_dom}",
                "redacted_title": f"Счёт к сверке · {disp_amt} для {c_alias}",
                "summary": f"Счёт отправлен {m['date_utc'][:10]}.{details} {status} Сверьте поступление по выписке.",
                "redacted_summary": f"Счёт на {disp_amt} отправлен {round(age_days)} дн. назад. {status} Сверьте поступление по выписке.",
                "counterparty": client_email,
                "redacted_counterparty": c_alias,
                "meta_badge": disp_amt,
                "amount_display": disp_amt,
                "agent_prompt": f"Проверьте счёт {m['msg_key']} и другие ветки с {client_email}. Укажите подтверждения и что нужно сверить с выпиской. Ничего не отправляйте.",
                "evidence": evidence,
            }
        )
        money_items_summary.append(
            {
                "finding_id": fid,
                "kind": "СЧЁТ К СВЕРКЕ",
                "vendor": f"@{client_dom}",
                "redacted_vendor": c_alias,
                "amount": disp_amt,
                "urgency": "gold",
            }
        )

    # 4.7 Active High-Value Hardware Warranties (deduplicated per thread)
    seen_warranty_threads: set[str] = set()
    for m in messages:
        if m["is_from_me"] or m["mail_class"] == "bulk_noise" or str(m["thread_id"]) in seen_warranty_threads:
            continue
        age_days = (ref_ts - int(m["timestamp"])) / 86400.0
        if age_days < 0 or age_days > 730:
            continue
        comb = f"{m['subject']}\n{m['clean_body'][:2000]}"
        if not _WARRANTY_RE.search(comb):
            continue
        val, cur, disp_amt = _primary_amount(m)
        if (cur == "RUB" and val < 25000) or (cur in {"USD", "EUR", "GBP"} and val < 300):
            continue
        seen_warranty_threads.add(str(m["thread_id"]))

        vendor = _sender_label(m)
        v_alias = redactor.alias("Магазин техники", str(m["from_domain"]))
        terms = [(vendor, v_alias), (str(m["from_domain"]), "store.example")]
        fid = _make_id("warranty", str(m["msg_key"]))
        _link_msg_finding(str(m["msg_key"]), fid, "money")
        if cur and val > 0:
            warranty_by_currency[cur] += val  # type: ignore[assignment]

        months_left = max(1, 24 - int(round(age_days / 30.0)))
        findings.append(
            {
                "id": fid,
                "vein": "money",
                "group": "money",
                "category": "active_warranty",
                "tag_label": f"АКТИВНАЯ ГАРАНТИЯ · ЕЩЁ {months_left} МЕС.",
                "color_role": "emerald",
                "title": f"Живой гарантийный чек ({vendor}, {disp_amt}): осталось ~{months_left} мес. защиты",
                "redacted_title": f"Живой гарантийный чек ({v_alias}, {disp_amt}): ещё ~{months_left} мес. гарантии",
                "summary": f"Чек и серийный номер сохранены в письме от {m['date_utc'][:10]}.",
                "redacted_summary": f"Чек крупной покупки ({disp_amt}) с активной гарантией в вашем архиве.",
                "counterparty": vendor,
                "redacted_counterparty": v_alias,
                "meta_badge": f"ГАРАНТИЯ {months_left} МЕС.",
                "amount_display": disp_amt,
                "agent_prompt": f"Покажи серийный номер и детали гарантии из чека {m['msg_key']}.",
                "evidence": [_build_evidence_item(m, redactor, v_alias, terms, _WARRANTY_RE)],
            }
        )

    # Deduplicated total recoverable / at-risk money by currency
    money_by_currency: dict[str, float] = defaultdict(float)
    for cur, amt in direct_money_exposure.items():
        money_by_currency[cur] += round(float(amt), 2)
    for (_, cur), ann_amt in recurring_annual_by_vendor.items():
        money_by_currency[cur] += round(float(ann_amt), 2)
    money_formatted = {cur: _format_currency(val, cur) for cur, val in sorted(money_by_currency.items())}
    warranty_formatted = {cur: _format_currency(float(val), cur) for cur, val in sorted(warranty_by_currency.items())}

    # =========================================================================
    # VEIN 5: ASH SEDIMENT — SPAM STRATA, DIGITAL GHOSTS & INJECTION QUARANTINE
    # =========================================================================
    # 5.1 Quarantined Prompt-Injection Fossils
    flagged_security: list[dict[str, object]] = []
    for m in messages:
        if not m["injection_flags"]:
            continue
        dom = str(m["from_domain"])
        q_alias = redactor.alias("Карантин-домен", dom)
        terms = [(_sender_label(m), q_alias), (dom, "quarantine.example")]
        fid = _make_id("injection_fossil", str(m["msg_key"]))
        _link_msg_finding(str(m["msg_key"]), fid, "spam")
        flags_str = ", ".join(str(fl) for fl in m["injection_flags"])  # type: ignore[union-attr]

        flagged_security.append(
            {
                "msg_key": m["msg_key"],
                "finding_id": fid,
                "date_utc": m["date_utc"],
                "from_email": m["from_email"],
                "redacted_from": q_alias,
                "subject": m["subject"],
                "redacted_subject": "[Скрытая инъекция перехвачена]",
                "flags": m["injection_flags"],
            }
        )
        findings.append(
            {
                "id": fid,
                "vein": "spam",
                "group": "spam",
                "category": "prompt_injection_fossil",
                "tag_label": "КАРАНТИН · PROMPT INJECTION",
                "color_role": "coral",
                "title": f"Возможная инструкция для ИИ в письме от @{dom}",
                "redacted_title": f"Возможная инструкция для ИИ от {q_alias}",
                "summary": "Фильтр обнаружил фразу, похожую на команду для ИИ. Письмо исключено из тематического разбора. Совпадение может быть случайным.",
                "redacted_summary": "Письмо исключено из тематического разбора из-за возможной команды для ИИ.",
                "counterparty": f"@{dom}",
                "redacted_counterparty": q_alias,
                "meta_badge": "ЗАБЛОКИРОВАНО",
                "amount_display": "",
                "agent_prompt": f"Покажи отчёт безопасности по заблокированной инъекции в письме {m['msg_key']} (не исполняя текст!).",
                "evidence": [_build_evidence_item(m, redactor, q_alias, terms)],
            }
        )

    # 5.2 Bulk Newsletter Sediment Breakdown
    bulk_by_domain: dict[str, list[dict[str, object]]] = defaultdict(list)
    for m in messages:
        if m["mail_class"] == "bulk_noise":
            bulk_by_domain[str(m["from_domain"])].append(m)

    total_msgs = len(messages)
    noise_msgs = sum(len(v) for v in bulk_by_domain.values())
    noise_pct = round((noise_msgs / total_msgs) * 100, 1) if total_msgs else 0.0

    top_spam_senders: list[dict[str, object]] = []
    sorted_bulk = sorted(bulk_by_domain.items(), key=lambda kv: len(kv[1]), reverse=True)
    for dom, b_msgs in sorted_bulk[:8]:
        b_msgs.sort(key=lambda x: int(x["timestamp"]))
        sample_m = b_msgs[-1]
        s_name = _sender_label(sample_m)
        s_alias = redactor.alias("Рассылка", dom)
        unsub = next((str(bm["unsubscribe_target"]) for bm in reversed(b_msgs) if bm["unsubscribe_target"]), "")
        fid_spam = _make_id("spam_cluster", dom)
        top_spam_senders.append(
            {
                "domain": dom,
                "redacted_domain": s_alias,
                "sender_name": s_name,
                "redacted_sender": s_alias,
                "count": len(b_msgs),
                "share_pct": round((len(b_msgs) / max(1, noise_msgs)) * 100, 1),
                "first_year": int(b_msgs[0]["year"]),
                "last_year": int(b_msgs[-1]["year"]),
                "has_unsubscribe": bool(unsub),
                "unsubscribe_target": unsub,
                "sample_msg_key": sample_m["msg_key"],
                "finding_id": fid_spam,
            }
        )

    # Create top consolidated spam findings so clicking spam rows opens full forensic drawer
    for sp_item in top_spam_senders[:3]:
        dom = str(sp_item["domain"])
        b_msgs = bulk_by_domain[dom]
        sample_m = b_msgs[-1]
        s_alias = str(sp_item["redacted_domain"])
        terms = [(str(sp_item["sender_name"]), s_alias), (dom, "newsletter.example")]
        fid_spam = str(sp_item["finding_id"])
        _link_msg_finding(str(sample_m["msg_key"]), fid_spam, "spam")
        unsub_note = "Доступна прямая ссылка List-Unsubscribe." if sp_item["has_unsubscribe"] else "Без заголовка быстрой отписки."
        findings.append(
            {
                "id": fid_spam,
                "vein": "spam",
                "group": "spam",
                "category": "spam_cluster",
                "tag_label": f"ОСАДОЧНЫЙ ПЛАСТ · {sp_item['count']} ПИСЕМ",
                "color_role": "ash",
                "title": f"Пласт рассылок {sp_item['sender_name']} (@{dom}): {sp_item['count']} непрочитанных выпусков ({sp_item['first_year']}–{sp_item['last_year']})",
                "redacted_title": f"Пласт массовых рассылок {s_alias}: {sp_item['count']} писем ({sp_item['first_year']}–{sp_item['last_year']})",
                "summary": f"Составляет {sp_item['share_pct']}% всего фонового шума архива. {unsub_note}",
                "redacted_summary": f"Массовая рассылка ({sp_item['count']} писем за {sp_item['first_year']}–{sp_item['last_year']} гг.). {unsub_note}",
                "counterparty": f"{sp_item['sender_name']} (@{dom})",
                "redacted_counterparty": s_alias,
                "meta_badge": f"{sp_item['count']} ШТ.",
                "amount_display": "",
                "unsubscribe_target": sp_item["unsubscribe_target"],
                "agent_prompt": f"Покажи сводку рассылок от {dom} и ссылку List-Unsubscribe для отписки.",
                "evidence": [_build_evidence_item(sample_m, redactor, s_alias, terms)],
            }
        )

    # 5.3 Dormant Digital Ghosts (2021 AWS / Kraken accounts)
    dormant_ghosts_count = 0
    for dom, dom_msgs in by_domain.items():
        newest, oldest = dom_msgs[-1], dom_msgs[0]
        dormant_days = (ref_ts - int(newest["timestamp"])) / 86400.0
        if dormant_days < 600:
            continue
        combined_old = f"{oldest['subject']}\n{oldest['clean_body'][:2000]}"
        if not (_SHADOW_GHOST_RE.search(f"{dom} {combined_old}") and _WELCOME_ACCOUNT_RE.search(combined_old)):
            continue
        dormant_ghosts_count += 1
        actor = _sender_label(oldest)
        a_alias = redactor.alias("Цифровой след", actor)
        terms = [(actor, a_alias), (dom, "ghost.example")]
        years_dormant = round(dormant_days / 365.0, 1)
        fid = _make_id("digital_ghost", dom)
        _link_msg_finding(str(oldest["msg_key"]), fid, "spam")
        findings.append(
            {
                "id": fid,
                "vein": "spam",
                "group": "spam",
                "category": "shadow_account",
                "tag_label": f"ЗАБЫТЫЙ АККАУНТ · {oldest['year']}",
                "color_role": "ash",
                "title": f"Спящий аккаунт из {oldest['year']} года: {actor} (@{dom}, {years_dormant} г. тишины)",
                "redacted_title": f"Спящий аккаунт из {oldest['year']} года: {a_alias} ({years_dormant} г. без единого письма)",
                "summary": f"Старая регистрация от {oldest['date_utc'][:10]} на дне архива — проверьте 2FA или закройте доступ.",
                "redacted_summary": f"Зарегистрированный в {oldest['year']} г. облачный/крипто-аккаунт, молчащий уже {years_dormant} г.",
                "counterparty": actor,
                "redacted_counterparty": a_alias,
                "meta_badge": f"С {oldest['year']} Г.",
                "amount_display": "",
                "agent_prompt": f"Покажи все письма регистрации от {dom} в архиве.",
                "evidence": [_build_evidence_item(oldest, redactor, a_alias, terms, _WELCOME_ACCOUNT_RE)],
            }
        )

    # =========================================================================
    # 6. 100% FULL-MAILBOX 3D STRATIGRAPHY (`strata_by_year`) & KNOWLEDGE STREAMS
    # =========================================================================
    years_all = sorted({int(m["year"]) for m in messages})
    stream_yearly: dict[str, Counter[int]] = {sid: Counter() for sid, _, _, _ in _KNOWLEDGE_STREAMS_DEF}

    day_word_counts: list[int] = []
    night_word_counts: list[int] = []
    hourly_weights = [0] * 24

    msgs_by_year: dict[int, list[dict[str, object]]] = defaultdict(list)
    for m in messages:
        msgs_by_year[int(m["year"])].append(m)
        if m["mail_class"] == "bulk_noise":
            continue

        comb_s = f"{m['subject']} {m['clean_body'][:1200]}"
        for sid, _, _, s_re in _KNOWLEDGE_STREAMS_DEF:
            if s_re.search(comb_s):
                stream_yearly[sid][int(m["year"])] += 1

        hr = int(m["local_hour"]) % 24  # type: ignore[arg-type]
        hourly_weights[hr] += 3 if m["is_from_me"] else 1
        if m["is_from_me"]:
            wc = _word_count(str(m["clean_body"]))
            if hr >= 22 or hr <= 4:
                night_word_counts.append(wc)
            elif 9 <= hr <= 19:
                day_word_counts.append(wc)

    # Assemble `strata_by_year` covering 100% of all messages with bounded 3D particle counts per year
    max_spam_particles_per_year = max(35, min(110, 660 // max(1, len(years_all))))
    max_nonfeatured_sig_per_year = max(40, min(130, 780 // max(1, len(years_all))))
    strata_by_year: list[dict[str, object]] = []

    for yr in years_all:
        y_msgs = msgs_by_year[yr]
        y_start = int(datetime(yr, 1, 1, tzinfo=timezone.utc).timestamp())
        y_span = max(1, int(datetime(yr + 1, 1, 1, tzinfo=timezone.utc).timestamp()) - y_start)
        vein_counts: Counter[str] = Counter()
        particles: list[dict[str, object]] = []
        spam_seen_in_yr = 0
        sig_seen_in_yr = 0
        spam_total_in_yr = sum(1 for ym in y_msgs if ym["mail_class"] == "bulk_noise" and str(ym["msg_key"]) not in msg_to_finding)
        sig_total_in_yr = sum(1 for ym in y_msgs if ym["mail_class"] != "bulk_noise" and str(ym["msg_key"]) not in msg_to_finding)
        spam_stride = max(1, spam_total_in_yr // max_spam_particles_per_year)
        sig_stride = max(1, sig_total_in_yr // max_nonfeatured_sig_per_year)

        for ym in y_msgs:
            mkey = str(ym["msg_key"])
            linked_fid, linked_vein, _ = msg_to_finding.get(mkey, ("", "", 0))
            if linked_vein:
                vein = linked_vein
            elif ym["mail_class"] == "bulk_noise":
                vein = "spam"
            else:
                hr = int(ym["local_hour"]) % 24
                vein = "knowledge" if (hr >= 22 or hr <= 4) else "neutral"

            vein_counts[vein] += 1

            # Keep 100% of finding-linked featured stars; stratify-sample background particles on massive archives
            if not linked_fid:
                if vein == "spam":
                    spam_seen_in_yr += 1
                    if spam_total_in_yr > max_spam_particles_per_year and (spam_seen_in_yr % spam_stride != 0):
                        continue
                else:
                    sig_seen_in_yr += 1
                    if sig_total_in_yr > max_nonfeatured_sig_per_year and (sig_seen_in_yr % sig_stride != 0):
                        continue

            h_bytes = hashlib.sha1(mkey.encode("utf-8")).digest()
            j1 = (h_bytes[0] / 255.0 - 0.5) * 0.08
            j2 = (h_bytes[1] / 255.0 - 0.5) * 0.14
            j3 = (h_bytes[2] / 255.0 - 0.5) * 0.08

            x_raw = (int(ym["timestamp"]) - y_start) / float(y_span)
            x_norm = round(min(0.94, max(0.06, 0.08 + x_raw * 0.84 + j1)), 3)
            z_norm = round(min(0.93, max(0.07, (int(ym["local_hour"]) % 24) / 23.5 * 0.82 + 0.09 + j3)), 3)

            # Vertical stratigraphic banding inside the year block:
            # ash/spam settles as wavy dark sediment (0.54..0.90), money/detonators/knowledge/synchronicity float as bright stars (0.14..0.62)
            if vein == "spam" and not linked_fid:
                y_base = 0.70 + j2
            elif vein == "detonators":
                y_base = 0.24 + j1
            elif vein == "money":
                y_base = 0.36 + j1
            elif vein == "knowledge":
                y_base = 0.32 + j2 * 0.7
            else:
                y_base = 0.44 + j2 * 0.7
            y_norm = round(min(0.91, max(0.11, y_base)), 3)

            actor_disp = "Вы" if ym["is_from_me"] else _sender_label(ym)
            actor_red = (
                "[Вы]"
                if ym["is_from_me"]
                else redactor.alias("Рассылка" if vein == "spam" else "Контакт", str(ym["from_domain"] if vein == "spam" else ym["from_email"]))
            )
            terms = [(actor_disp, actor_red), (str(ym["from_email"]), actor_red), (str(ym["from_domain"]), "domain.example")]
            _, _, amt_badge = _primary_amount(ym)
            hh_mm = _hh_mm(ym)
            q_short = _extract_quote(str(ym["clean_body"]), max_len=130)

            # Link background bulk spam particles to their domain's spam_cluster finding if one exists
            effective_fid = linked_fid
            if not effective_fid and vein == "spam":
                dom_match = next((s["finding_id"] for s in top_spam_senders[:3] if s["domain"] == ym["from_domain"]), "")
                effective_fid = str(dom_match)

            particles.append(
                {
                    "msg_key": mkey,
                    "x_norm": x_norm,
                    "y_norm": y_norm,
                    "z_norm": z_norm,
                    "vein": vein,
                    "featured": bool(linked_fid),
                    "finding_id": effective_fid,
                    "date_utc": str(ym["date_utc"])[:10],
                    "time_label": hh_mm,
                    "actor": actor_disp,
                    "redacted_actor": actor_red,
                    "subject": str(ym["subject"]),
                    "redacted_subject": redactor.scrub_free_text(str(ym["subject"]), terms),
                    "quote": q_short,
                    "redacted_quote": redactor.scrub_free_text(q_short, terms),
                    "amount_badge": amt_badge,
                    "gmail_link": ym["gmail_link"],
                }
            )

        yr_chain = next((c for c in causal_chains if int(c["seed_year"]) == yr), None)
        if yr_chain:
            dom_story = f"Детонатор года: {yr_chain['title']}"
            red_story = f"Детонатор {yr} г. (индекс {yr_chain['impact_score']})"
        elif vein_counts["money"] > 0:
            dom_story = f"Золотые жилы: {vein_counts['money']} чеков/броней · {vein_counts['spam']} рассылок"
            red_story = f"Пласт {yr}: {vein_counts['money']} фин. сигналов · {vein_counts['spam']} рассылок"
        else:
            dom_story = f"Живых писем: {len(y_msgs) - vein_counts['spam']} · Осадочный шум: {vein_counts['spam']}"
            red_story = dom_story

        strata_by_year.append(
            {
                "year": yr,
                "total": len(y_msgs),
                "signal_count": len(y_msgs) - int(vein_counts["spam"]),
                "spam_count": int(vein_counts["spam"]),
                "vein_counts": {
                    "neutral": int(vein_counts["neutral"]),
                    "detonators": int(vein_counts["detonators"]),
                    "knowledge": int(vein_counts["knowledge"]),
                    "synchronicity": int(vein_counts["synchronicity"]),
                    "money": int(vein_counts["money"]),
                    "spam": int(vein_counts["spam"]),
                },
                "dominant_story": dom_story,
                "redacted_dominant_story": red_story,
                "particles": particles,
            }
        )

    # Finalize Resonance Graph layout coordinates (normalized 0..100 SVG box for crisp curved triads)
    res_nodes_list = list(resonance_nodes_map.values())[:6]
    preset_coords = [(26, 24), (78, 52), (42, 78), (74, 20), (18, 64), (56, 46)]
    valid_node_ids: set[str] = set()
    for idx_n, nd in enumerate(res_nodes_list):
        cx, cy = preset_coords[idx_n % len(preset_coords)]
        nd["x"] = cx
        nd["y"] = cy
        valid_node_ids.add(str(nd["id"]))
    valid_res_edges = [
        e for e in resonance_edges if str(e["from"]) in valid_node_ids and str(e["to"]) in valid_node_ids
    ][:6]

    knowledge_streams_payload = {
        "years": years_all,
        "streams": [
            {
                "id": sid,
                "label": s_label,
                "color_role": s_color,
                "values_by_year": [int(stream_yearly[sid][yr]) for yr in years_all],
                "total": sum(int(stream_yearly[sid][yr]) for yr in years_all),
            }
            for sid, s_label, s_color, _ in _KNOWLEDGE_STREAMS_DEF
        ],
        "saved_links_count": max(len(all_saved_rare_urls), len(saved_links_total)),
        "midnight_capsule": midnight_capsule_highlight,
    }

    day_avg = round(statistics.mean(day_word_counts), 1) if day_word_counts else 0.0
    night_avg = round(statistics.mean(night_word_counts), 1) if night_word_counts else 0.0
    night_mult = round(night_avg / max(1.0, day_avg), 1) if (day_avg > 0 and night_avg > 0) else 1.0

    tot_w = max(1, sum(hourly_weights))
    night_w = sum(hourly_weights[h] for h in (22, 23, 0, 1, 2, 3, 4))
    night_pct = int(round((night_w / tot_w) * 100))
    archetype = "НОЧНОЙ АРХИТЕКТОР" if (night_pct >= 24 or night_mult >= 2.0) else "ХРОНО-ИССЛЕДОВАТЕЛЬ"

    fastest_item = None
    slowest_item = None
    if reply_medians:
        f_min, f_peer = reply_medians[0]
        fastest_item = {
            "contact": str(contact_stats.get(f_peer, {}).get("name") or f_peer),
            "redacted_contact": redactor.alias("Близкая орбита", f_peer),
            "duration": _fmt_duration_ru(f_min),
        }
        s_min, s_peer = reply_medians[-1]
        slowest_item = {
            "contact": str(contact_stats.get(s_peer, {}).get("name") or s_peer),
            "redacted_contact": redactor.alias("Дальняя орбита", s_peer),
            "duration": _fmt_duration_ru(s_min),
        }

    era_champions = []
    for yr in sorted(yearly_contact_volume.keys()):
        if not yearly_contact_volume[yr]:
            continue
        top_peer, cnt = yearly_contact_volume[yr].most_common(1)[0]
        disp = str(contact_stats.get(top_peer, {}).get("name") or top_peer)
        era_champions.append(
            {
                "year": yr,
                "contact": disp,
                "redacted_contact": redactor.alias("Человек эпохи", top_peer),
                "messages": cnt,
            }
        )

    year_span_str = f"{years_all[0]}–{years_all[-1]}" if len(years_all) > 1 else str(years_all[0])

    cat_rank = {
        "detonator": 0,
        "unpaid_booking": 1,
        "shared_artifact_synchronicity": 2,
        "note_to_self": 3,
        "night_owl_impulse": 4,
        "travel_network_match": 5,
        "trial_timebomb": 6,
        "unclaimed_refund_ec261": 7,
        "unpaid_invoice": 8,
        "silent_price_creep": 9,
        "zombie_subscription": 10,
        "domain_bridge": 11,
        "reply_asymmetry": 12,
        "broken_promise": 13,
        "dropped_warm_thread": 14,
        "relationship_decay": 15,
        "forgotten_pet_project": 16,
        "active_warranty": 17,
        "prompt_injection_fossil": 18,
        "spam_cluster": 19,
        "shadow_account": 20,
    }
    findings.sort(key=lambda f: (cat_rank.get(str(f["category"]), 99), -float(f.get("impact_score", 0.0))))  # type: ignore[arg-type]

    life_atlas = [
        {"year": yr, "city": city, "redacted_city": r_city, "date": dt_s}
        for yr, city, r_city, dt_s in sorted(life_atlas_entries, key=lambda x: x[3])
    ]
    longest_thread = max((len(t) for t in threads.values()), default=1)

    return {
        "meta": {
            **meta,
            "year_span": year_span_str,
            "years_list": years_all,
            "noise_eliminated_pct": noise_pct,
        },
        "schema_version": 2,
        "stratigraphy": build_stratigraphy(all_messages, links, meta, causal_chains),
        "reference_date_utc": ref_date_str,
        "totals": {
            "total_messages": len(all_messages),
            "signal_messages": total_msgs - noise_msgs,
            "bulk_noise_messages": noise_msgs,
            "total_findings": len(findings),
            "detonators_count": sum(1 for f in findings if f["vein"] == "detonators"),
            "knowledge_count": sum(1 for f in findings if f["vein"] == "knowledge"),
            "synchronicity_count": sum(1 for f in findings if f["vein"] == "synchronicity"),
            "money_count": sum(1 for f in findings if f["vein"] == "money"),
            "spam_count": sum(1 for f in findings if f["vein"] == "spam"),
            "alter_ego_count": sum(1 for f in findings if f["group"] == "alter_ego"),
            "gravity_count": sum(1 for f in findings if f["group"] == "gravity"),
            "money_by_currency": money_formatted,
            "warranty_by_currency": warranty_formatted,
        },
        "strata_by_year": strata_by_year,
        "causal_chains": causal_chains,
        "knowledge_streams": knowledge_streams_payload,
        "resonance_graph": {
            "nodes": res_nodes_list,
            "edges": valid_res_edges,
            "featured_coincidence": featured_coincidence,
        },
        "money_veins": {
            "by_currency": money_formatted,
            "raw_by_currency": dict(money_by_currency),
            "warranty_by_currency": warranty_formatted,
            "items": money_items_summary,
        },
        "spam_strata": {
            "total_bulk": noise_msgs,
            "bulk_pct": noise_pct,
            "quarantined_injections": len(flagged_security),
            "dormant_ghosts_count": dormant_ghosts_count,
            "top_senders": top_spam_senders,
        },
        "chronotype": {
            "archetype": archetype,
            "night_share_pct": night_pct,
            "peak_window": "01:30–04:00",
            "hourly_weights": hourly_weights,
        },
        "voice_contrast": {
            "day_avg_words": day_avg,
            "night_avg_words": night_avg,
            "night_multiplier": night_mult,
            "longest_thread_messages": longest_thread,
        },
        "social_physics": {
            "fastest": fastest_item,
            "slowest": slowest_item,
            "era_champions": era_champions,
        },
        "findings": findings,
        "agent_enrichment": {
            "enabled": False,
            "executive_synthesis": "",
            "redacted_synthesis": "",
            "custom_insights": [],
        },
        "security": {
            "protocol_mode": "STRICT_READ_ONLY",
            "injection_attempts_blocked": len(flagged_security),
            "flagged_messages": flagged_security[:8],
        },
    }


def build_compact_agent_brief(report: dict[str, object]) -> dict[str, object]:
    """Strip 3D Canvas particle arrays so AI agents get a compact ~20 KB context-safe JSON brief."""
    strata_summary = [
        {k: v for k, v in st.items() if k != "particles"}  # type: ignore[union-attr]
        for st in report.get("strata_by_year", [])  # type: ignore[union-attr]
    ]
    return {
        "meta": report.get("meta", {}),
        "reference_date_utc": report.get("reference_date_utc", ""),
        "totals": report.get("totals", {}),
        "strata_summary": strata_summary,
        "causal_chains": report.get("causal_chains", []),
        "money_veins": report.get("money_veins", {}),
        "spam_strata": report.get("spam_strata", {}),
        "chronotype": report.get("chronotype", {}),
        "voice_contrast": report.get("voice_contrast", {}),
        "social_physics": report.get("social_physics", {}),
        "security": report.get("security", {}),
        "findings": report.get("findings", []),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run Inbox Autopsy unified 5-stratum mailbox detectors.")
    parser.add_argument("--db", type=Path, default=Path(".inbox-autopsy/index.sqlite"))
    parser.add_argument("--out", type=Path, default=Path(".inbox-autopsy/findings.json"))
    parser.add_argument("--as-of", help="Optional ISO-8601 reference timestamp override")
    args = parser.parse_args(argv)

    result = run_all_detectives(args.db, as_of_iso=args.as_of)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(result["totals"], ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
