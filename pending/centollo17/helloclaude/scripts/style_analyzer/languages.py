"""Language detection and cue lists for Spanish, English and Portuguese."""

from __future__ import annotations

import re
import unicodedata
from collections import Counter

MIN_WORDS = 20

_WORD = re.compile(r"[^\W_]+(?:'[^\W_]+)*")

STOPWORDS: dict[str, set[str]] = {
    "es": set("""
        a al algo alguien algún alguna algunas alguno algunos allí ante antes aquel aquella aquí
        así aún aunque bajo bastante bien cada casi como cómo con contra cosa cosas cual cuál
        cuando cuándo cuanto de debe deben del demás dentro desde después dice donde dónde dos
        durante e el él ella ellas ellos en entonces entre era eran es esa esas ese eso esos esta
        está estaba estaban estamos están estar estas este esto estos estoy fin fue fueron
        gracias gran ha había habían hace hacen hacer hacia han hasta hay he hemos hoy igual
        incluso la las le les lo los luego mañana más me menos mi mí mientras mis misma mismo
        mucha muchas mucho muchos muy nada ni ningún ninguna no nos nosotros nuestra nuestras
        nuestro nuestros nueva nuevo nunca o os otra otras otro otros para parte pero poco podemos
        poder podría por porque primero pronto pudimos puede pueden pues que qué quien quién
        quiero se sea según ser será si sí sido siempre sin sino sobre solo sólo somos son soy su
        sus suya suyo también tampoco tan tanto te tenemos tener tengo ti tiene tienen toda todas
        todavía todo todos tras tu tus un una unas uno unos usted va vamos van varios veces ver
        vez voy y ya yo
    """.split()),
    "en": set("""
        a able about above after again against all also am an and another any are around as at
        back be because been before being below between both but by can cannot could did do does
        doing done down during each even every few first for from further get give go going good
        got great had has have having he her here hers herself him himself his how i if in into is
        it it's its itself just know last let like made make many may me might more most much must
        my myself need new next no nor not now of off on once one only or other our ours ourselves
        out over own please really same see shall she should since so some still such sure take
        than thank thanks that the their theirs them themselves then there these they thing things
        think this those through to today too two under until up upon us use very want was way we
        well were what when where whether which while who whom why will with within without work
        would yes yet you your yours yourself yourselves
    """.split()),
    "pt": set("""
        a à agora ainda além algo alguém algum alguma algumas alguns ante antes ao aos apenas após
        aquela aquele aqui as às assim até bem boa bom cada coisa com como contra cuja cujo da das
        de dela dele delas deles depois desde dessa desse desta deste deve devem dia disso disto
        do dois dos duas e é ela elas ele eles em então entre era eram essa essas esse esses esta
        está estamos estão estar estas estava este estes estou eu faz fazer fez foi foram há hoje
        isso isto já lá lhe lhes lo mais mas me mesma mesmo meu meus minha minhas muita muitas
        muito muitos na nada não nas nem nenhum nessa nesse nesta neste ninguém no nos nós nossa
        nossas nosso nossos nova novo num numa nunca o obrigado obrigada onde os ou outra outras
        outro outros para pela pelas pelo pelos pequeno per pode podem poder pois por porque pouco
        primeiro própria próprio quais qual quando quanto que quê quem quer são se seja sem sempre
        sendo ser será seu seus só sobre somos sou sua suas também tanto te tem têm temos tenho
        ter teu teus tive toda todas todo todos tua tuas tudo um uma umas uns vai vamos vão vários
        vez vezes vocês você vos
    """.split()),
}

FORMAL_MARKERS: dict[str, set[str]] = {
    "es": {
        "usted", "ustedes", "atentamente", "estimado", "estimada", "estimados", "estimadas",
        "cordialmente",
    },
    "en": {"dear", "sincerely", "regards", "kindly"},
    "pt": {
        "senhor", "senhora", "senhores", "senhoras", "prezado", "prezada", "prezados",
        "prezadas", "exmo", "exma", "exmos", "exmas", "exa", "atenciosamente", "cordialmente",
    },
}

INFORMAL_MARKERS: dict[str, set[str]] = {
    "es": {
        "tú", "te", "ti", "tu", "tus", "contigo", "vosotros", "vosotras", "os", "vuestro",
        "vuestra", "puedes", "quieres", "tienes", "hola", "abrazo", "abrazos", "besos", "guay",
    },
    "en": {"hi", "hey", "cheers"},
    # "você" is friendly in Portugal and neutral in Brazil: useless as a cue.
    "pt": {
        "tu", "te", "ti", "teu", "tua", "teus", "tuas", "contigo", "podes", "queres", "oi",
        "abraço", "abraços", "beijos", "beijinho", "beijinhos", "valeu",
    },
}

# Informal cues that are not a single word: searched in the raw text.
INFORMAL_PATTERNS: dict[str, tuple[re.Pattern[str], ...]] = {
    "en": (
        re.compile(r"\b\w+'(?:m|re|ll|ve|d|t)\b"),
        # 's only after these words: elsewhere it is usually a possessive.
        re.compile(r"\b(?:it|that|there|he|she|what|let|who|where|here)'s\b"),
        re.compile(r"\bthanks!"),
    ),
}

GREETINGS: dict[str, tuple[str, ...]] = {
    "formal": (
        "estimado", "estimada", "estimados", "estimadas", "dear",
        "prezado", "prezada", "prezados", "prezadas", "exmo", "exma", "exmos", "exmas",
    ),
    "neutral": (
        "buenos días", "buenas tardes", "buenas noches", "hello", "good morning",
        "good afternoon", "bom dia", "boa tarde", "boa noite", "olá", "caro", "cara",
    ),
    "friendly": ("hola", "buenas", "querido", "querida", "hi", "hey", "oi"),
}

SIGN_OFFS: dict[str, tuple[str, ...]] = {
    "formal": ("atentamente", "sincerely", "atenciosamente", "cordialmente"),
    "neutral": (
        "un saludo", "cordial saludo", "saludos", "gracias", "regards", "best regards", "best",
        "thanks", "thank you", "cumprimentos", "obrigado", "obrigada",
    ),
    "friendly": (
        "un abrazo", "abrazos", "besos", "cheers", "abraço", "abraços", "beijos", "beijinho",
        "beijinhos", "até já", "até logo", "até breve",
    ),
}


def normalize(text: str) -> str:
    """Lowercase, composed accents and straight apostrophe."""
    return unicodedata.normalize("NFC", text).replace("\u2019", "'").lower()


def words(text: str) -> list[str]:
    """Normalized words of the text, without punctuation."""
    return _WORD.findall(normalize(text))


# Forms of address, greetings and sign-offs: how someone writes, not what about.
FORMULAS: set[str] = set().union(
    *FORMAL_MARKERS.values(),
    *INFORMAL_MARKERS.values(),
    *(words(f) for group in (GREETINGS, SIGN_OFFS) for fs in group.values() for f in fs),
)


# Days and numbers: frequent in any email, never jargon.
COMMON_WORDS: set[str] = set("""
    lunes martes miércoles jueves viernes sábado domingo tres cuatro cinco
    monday tuesday wednesday thursday friday saturday sunday three four five
    segunda terça quarta quinta sexta três quatro cinco meio
""".split())


def detect_language(text: str) -> str:
    """Return "es", "en", "pt" or "other" according to the share of stopwords."""
    tokens = words(text)
    return _best_language(tokens, minimum=0) if len(tokens) >= MIN_WORDS else "other"


def detect_languages(texts: list[str]) -> list[str]:
    """Language of each text. Short ones give few cues: if in doubt, they follow the rest."""
    token_lists = [words(text) for text in texts]
    detected = [
        _best_language(tokens, minimum=0 if len(tokens) >= MIN_WORDS else 3)
        for tokens in token_lists
    ]
    clear = Counter(language for language in detected if language != "other")
    usual = clear.most_common(1)[0][0] if clear else "other"
    return [
        usual if language == "other" and len(tokens) < MIN_WORDS else language
        for language, tokens in zip(detected, token_lists)
    ]


def _best_language(tokens: list[str], minimum: int) -> str:
    hits = {
        language: sum(t in stopwords for t in tokens) for language, stopwords in STOPWORDS.items()
    }
    best = max(hits, key=lambda language: hits[language])
    enough = hits[best] >= max(minimum, 1) and hits[best] / len(tokens) >= 0.15
    return best if enough else "other"
