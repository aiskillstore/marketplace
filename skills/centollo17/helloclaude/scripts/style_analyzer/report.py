"""Local Markdown report built from the aggregate metrics.

The sentences in the report are fixed templates: only figures, categories and
single jargon terms come out of the documents.
"""

from __future__ import annotations

from pathlib import Path

_SMALL_SAMPLE = 500  # words

_TEXTS: dict[str, dict] = {
    "es": {
        "title": "Informe de estilo",
        "sample": "Muestra pequeña ({n} palabras): toma estos rasgos como orientativos.",
        "intro": (
            "Este archivo se ha creado en tu equipo y no se ha enviado nada. Revísalo y borra "
            "cualquier línea que no quieras compartir antes de decirle a Claude que lo lea."
        ),
        "traits": "Rasgos de estilo",
        "terms": "Términos frecuentes",
        "terms_note": (
            "Pueden incluir nombres de personas o de clientes, e incluso alguna contraseña "
            "repetida. Borra los que no quieras compartir."
        ),
        "no_terms": "No se han detectado términos repetidos.",
        "summary": "Resumen",
        "documents": "Documentos",
        "words": "Palabras",
        "languages": "Idiomas",
        "language_names": {
            "es": "español",
            "en": "inglés",
            "pt": "portugués",
            "other": "otro idioma",
        },
        "sentences": (
            "Frases cortas (~{n} palabras)",
            "Frases de longitud media (~{n} palabras)",
            "Frases largas (~{n} palabras)",
        ),
        "paragraphs": (
            "Párrafos cortos (~{n} palabras)",
            "Párrafos de longitud media (~{n} palabras)",
            "Párrafos largos (~{n} palabras)",
        ),
        "no_lists": "No usas listas",
        "lists": "Usas listas (~{n} % de los párrafos)",
        "no_headings": "No pones títulos",
        "headings": "Pones títulos (~{n} % de los documentos)",
        "no_tables": "No usas tablas",
        "tables": "Documentos con tablas: {n}",
        "exclamations": (
            "No usas exclamaciones",
            "Usas pocas exclamaciones",
            "Usas exclamaciones con frecuencia",
        ),
        "emojis": ("No usas emojis", "Usas algún emoji", "Usas emojis con frecuencia"),
        "tone": "Trato en {language}: {value}",
        "formality": {
            "formal": "formal",
            "friendly": "cercano",
            "mixed": "sin una tendencia clara",
        },
        "greetings": "Saludos",
        "sign_offs": "Despedidas",
        "greeting_categories": {"formal": "formales", "neutral": "neutros", "friendly": "cercanos"},
        "sign_off_categories": {
            "formal": "formales",
            "neutral": "neutras",
            "friendly": "cercanas",
        },
    },
    "en": {
        "title": "Style report",
        "sample": "Small sample ({n} words): treat these traits as a rough guide.",
        "intro": (
            "This file was created on your computer and nothing has been sent. Review it and "
            "delete any line you do not want to share before telling Claude to read it."
        ),
        "traits": "Style traits",
        "terms": "Frequent terms",
        "terms_note": (
            "These may include names of people or clients, or even a repeated password. "
            "Delete any you do not want to share."
        ),
        "no_terms": "No repeated terms were found.",
        "summary": "Summary",
        "documents": "Documents",
        "words": "Words",
        "languages": "Languages",
        "language_names": {
            "es": "Spanish",
            "en": "English",
            "pt": "Portuguese",
            "other": "other language",
        },
        "sentences": (
            "Short sentences (~{n} words)",
            "Medium-length sentences (~{n} words)",
            "Long sentences (~{n} words)",
        ),
        "paragraphs": (
            "Short paragraphs (~{n} words)",
            "Medium-length paragraphs (~{n} words)",
            "Long paragraphs (~{n} words)",
        ),
        "no_lists": "You do not use lists",
        "lists": "You use lists (~{n}% of paragraphs)",
        "no_headings": "You do not use headings",
        "headings": "You use headings (~{n}% of documents)",
        "no_tables": "You do not use tables",
        "tables": "Documents with tables: {n}",
        "exclamations": (
            "You do not use exclamation marks",
            "You use few exclamation marks",
            "You use exclamation marks often",
        ),
        "emojis": ("You do not use emojis", "You use the occasional emoji", "You use emojis often"),
        "tone": "Tone in {language}: {value}",
        "formality": {"formal": "formal", "friendly": "friendly", "mixed": "no clear tendency"},
        "greetings": "Greetings",
        "sign_offs": "Sign-offs",
        "greeting_categories": {"formal": "formal", "neutral": "neutral", "friendly": "friendly"},
        "sign_off_categories": {"formal": "formal", "neutral": "neutral", "friendly": "friendly"},
    },
    "pt": {
        "title": "Relatório de estilo",
        "sample": "Amostra pequena ({n} palavras): estes traços são apenas indicativos.",
        "intro": (
            "Este documento foi criado neste computador e nada foi enviado. Antes de o Claude "
            "o ler, é preciso rever e apagar qualquer linha que não seja para partilhar."
        ),
        "traits": "Traços de estilo",
        "terms": "Termos frequentes",
        "terms_note": (
            "Podem incluir nomes de pessoas ou de clientes, e até alguma palavra-passe (senha) "
            "repetida. É melhor apagar os que não sejam para partilhar."
        ),
        "no_terms": "Não foram detectados termos repetidos.",
        "summary": "Resumo",
        "documents": "Documentos",
        "words": "Palavras",
        "languages": "Idiomas",
        "language_names": {
            "es": "espanhol",
            "en": "inglês",
            "pt": "português",
            "other": "outro idioma",
        },
        "sentences": (
            "Frases curtas (~{n} palavras)",
            "Frases de tamanho médio (~{n} palavras)",
            "Frases longas (~{n} palavras)",
        ),
        "paragraphs": (
            "Parágrafos curtos (~{n} palavras)",
            "Parágrafos de tamanho médio (~{n} palavras)",
            "Parágrafos longos (~{n} palavras)",
        ),
        "no_lists": "Não há listas",
        "lists": "Há listas (~{n}% dos parágrafos)",
        "no_headings": "Não há títulos",
        "headings": "Há títulos (~{n}% dos documentos)",
        "no_tables": "Não há tabelas",
        "tables": "Documentos com tabelas: {n}",
        "exclamations": (
            "Não há exclamações",
            "Há poucas exclamações",
            "Há exclamações com frequência",
        ),
        "emojis": (
            "Não há emojis",
            "Há algum emoji",
            "Há emojis com frequência",
        ),
        "tone": "Tratamento em {language}: {value}",
        "formality": {
            "formal": "formal",
            "friendly": "próximo",
            "mixed": "sem tendência clara",
        },
        "greetings": "Saudações",
        "sign_offs": "Despedidas",
        "greeting_categories": {"formal": "formais", "neutral": "neutras", "friendly": "próximas"},
        "sign_off_categories": {"formal": "formais", "neutral": "neutras", "friendly": "próximas"},
    },
}


def write_report(metrics: dict, destination: Path, lang: str = "en") -> Path:
    """Write the report to destination and return it. May raise OSError."""
    t = _TEXTS.get(lang, _TEXTS["en"])
    found_languages = ", ".join(
        f"{t['language_names'][code]} ({count})" for code, count in metrics["languages"].items()
    )
    lines = [f"# {t['title']}", "", t["intro"], "", f"## {t['traits']}", ""]
    if metrics["words"] < _SMALL_SAMPLE:
        lines += [t["sample"].format(n=metrics["words"]), ""]
    lines += [f"- {trait}" for trait in _traits(metrics, t)]
    lines += ["", f"## {t['terms']}", "", t["terms_note"], ""]
    lines += [f"- {term}" for term in metrics["jargon"]] or [t["no_terms"]]
    lines += [
        "",
        f"## {t['summary']}",
        "",
        f"- {t['documents']}: {metrics['documents']}",
        f"- {t['words']}: {metrics['words']}",
        f"- {t['languages']}: {found_languages}",
    ]
    destination = Path(destination)
    destination.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return destination


def _traits(m: dict, t: dict) -> list[str]:
    traits: list[str] = []
    # Rough thresholds: below the first is low, from the second upwards is high.
    for key, texts, short, long in (
        ("avg_sentence", t["sentences"], 12, 21),
        ("avg_paragraph", t["paragraphs"], 40, 81),
    ):
        value = m[key]
        if value:
            band = 0 if value < short else 1 if value < long else 2
            traits.append(texts[band].format(n=round(value)))

    for key, yes, no in (
        ("pct_list_paragraphs", "lists", "no_lists"),
        ("pct_docs_with_headings", "headings", "no_headings"),
    ):
        value = m[key]
        traits.append(t[yes].format(n=max(1, round(value))) if value else t[no])
    tables = m["docs_with_tables"]
    traits.append(t["tables"].format(n=tables) if tables else t["no_tables"])

    for key, texts in (
        ("exclamations_per_1000", t["exclamations"]),
        ("emojis_per_1000", t["emojis"]),
    ):
        value = m[key]
        traits.append(texts[0 if not value else 1 if value < 5 else 2])

    for code, value in m["formality"].items():
        traits.append(
            t["tone"].format(language=t["language_names"][code], value=t["formality"][value])
        )

    for key, names in (
        ("greetings", "greeting_categories"),
        ("sign_offs", "sign_off_categories"),
    ):
        used = sorted((pair for pair in m[key].items() if pair[1]), key=lambda pair: -pair[1])
        if used:
            detail = ", ".join(f"{t[names][category]} ({n})" for category, n in used)
            traits.append(f"{t[key]}: {detail}")
    return traits
