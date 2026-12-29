#!/usr/bin/env python3
"""Собирает страницу прожарки с фотографиями из данных, которые записала модель.

    python3 render_report.py              # самопроверка
    python3 render_report.py data.json    # рядом появится data.html

Схема data.json описана в assets/data.md.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True  # папка __pycache__ у продавца не нужна
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "mpdata-api" / "scripts"))

from report_page import advice_to_recheck, missing_fields, refuted_advice, render, safe_links, save, second_action, with_photos  # noqa: E402

TEMPLATE = Path(__file__).resolve().parent.parent / "assets" / "report-template.html"
REQUIRED = {
    "data": {"title", "answer", "lead", "readAt", "facts", "problems", "unseen"},
    "facts": {"title", "text"},
    "twins": {"caption"},
    "problems": {"title", "proof", "fix", "success"},
    "silent": {"title", "text"},
    "works": {"title", "text"},
    "unseen": {"title", "text"},
}
FIRST_ACTION_LENGTH = 110
SECTIONS = tuple(key for key in REQUIRED if key != "data")


def find_errors(data: dict) -> list[str]:
    """Каких полей не хватает."""
    errors = missing_fields("разбор", data, REQUIRED["data"])
    if errors:
        return errors
    errors = [e for key in SECTIONS for n, row in enumerate(data.get(key) or [], 1) for e in missing_fields(f"{key} {n}", row, REQUIRED[key])]
    return errors or second_action(data["lead"]) + _contradictions(data)


def _contradictions(data: dict) -> list[str]:
    """Цитата в заголовке, которой нет ниже, и совет, который покупателю уже не помог."""
    shown = " ".join([data["lead"], *(f["text"] for f in data["facts"]), *(p["proof"] for p in data["problems"])]).lower()
    errors = [f"answer: слов «{quote}» нет ниже. Покажите в facts, где карточка это обещает" for quote in re.findall("«([^»]+)»", data["answer"]) if quote.lower() not in shown]
    for where, advice in _advice(data):
        errors += refuted_advice(where, advice, _proofs(data))
    return errors


def _advice(data: dict) -> list[tuple[str, str]]:
    return [(f"«{p['title']}»", p["fix"]) for p in data["problems"]] + [(f"«{s['title']}»", s["text"]) for s in data.get("silent") or []]


def _proofs(data: dict) -> list[str]:
    """Слова покупателей: цитаты из поводов."""
    return [quote for problem in data["problems"] for quote in re.findall("«([^»]+)»", problem["proof"])]


def page_view(data: dict, folder: Path) -> dict:
    """Данные шаблона: разделы, номера и фото, о которых речь."""
    lists = {key: data.get(key) or [] for key in SECTIONS}
    photos = [row for problem in lists["problems"] for row in problem.get("photos") or []]
    head, *pictures = safe_links(with_photos([data, *lists["twins"], *photos], folder))
    twins, rest = pictures[: len(lists["twins"])], iter(pictures[len(lists["twins"]) :])
    problems = [
        {"number": n, **problem, "fix_text": problem["fix"][0].upper() + problem["fix"][1:], "photos": [photo for _ in problem.get("photos") or [] if (photo := next(rest))["photo"]]}
        for n, problem in enumerate(lists["problems"], 1)
    ]
    problems = [{**problem, "has_photos": bool(problem["photos"])} for problem in problems]
    rivals = len(twins) - 1
    return {
        **head,
        **lists,
        **{f"has_{key}": bool(rows) for key, rows in lists.items()},
        "twins": twins,
        "problems": problems,
        "first": _first_action(problems[0]["fix"]) if problems else None,
        "beside": data.get("beside") or ("Рядом с конкурентом" if rivals == 1 else "Рядом с конкурентами"),
    }


def _first_action(fix: str) -> str:
    """Начало правки для первого экрана: столько целых предложений, сколько читается сразу."""
    first, *rest = re.split(r"(?<=[.!?]) ", fix)
    for sentence in rest:
        if len(first) + len(sentence) >= FIRST_ACTION_LENGTH:
            break
        first += f" {sentence}"
    return first[0].upper() + first[1:]


def _selfcheck() -> None:
    data = {"title": "Плед", "answer": "<i>", "lead": "", "readAt": "28 декабря", "facts": [], "problems": [], "unseen": []}
    # 1. ошибки в данных названы
    assert find_errors(data) == [] and "нет поля facts" in find_errors({"title": ""})[1]
    assert find_errors({**data, "problems": [{"title": "Одно фото", "proof": "1 фото"}]}) == ["problems 1: нет поля fix", "problems 1: нет поля success"]
    # 2. проблем нет: раздела нет, разметка из данных осталась текстом
    page = render(TEMPLATE, page_view(data, Path(".")))
    assert "&lt;i&gt;" in page and "{{" not in page and "Что мешает" not in page
    # 3. фото попадают к своей находке, нет картинки: заглушка
    first = {"title": "А", "proof": "", "fix": "снимите", "success": "", "photos": [{"photo": "нет.jpg", "caption": "второе"}]}
    view = page_view({**data, "twins": [{"caption": "первое"}], "problems": [{**first, "photos": []}, first]}, Path("."))
    assert [t["caption"] for t in view["twins"]] == ["первое"] and view["problems"][0]["photos"] == []
    assert view["problems"][1]["photos"] == [] and view["first"] == "Снимите", "фото, которое не открылось, не показываем"
    # 4. обещание из заголовка показано ниже, совет не спорит с отзывом
    assert "нет ниже" in find_errors({**data, "answer": "Обещает «премиум»"})[0]
    assert find_errors({**data, "answer": "Обещает «премиум»", "facts": [{"title": "Обещает", "text": "«Премиум качество»"}]}) == []
    washed = {**first, "proof": "«красит на 30 градусах»", "fix": "стирайте при 30°"}
    assert "при 30° не помогло" in find_errors({**data, "problems": [washed]})[0]
    print("Самопроверка render_report.py: 4 из 4")


def main() -> None:
    if len(sys.argv) != 2:
        return _selfcheck()
    source = Path(sys.argv[1]).expanduser()
    data = json.loads(source.read_text(encoding="utf-8"))
    if errors := find_errors(data):
        sys.exit("\n- ".join(["Страница не собрана, исправьте данные:", *errors]))
    print(save(source.with_suffix(".html"), render(TEMPLATE, page_view(data, source.parent))))
    for note in (note for where, advice in _advice(data) for note in advice_to_recheck(where, advice, _proofs(data))):
        print(note)


if __name__ == "__main__":
    main()
