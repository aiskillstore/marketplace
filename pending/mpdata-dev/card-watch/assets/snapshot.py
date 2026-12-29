#!/usr/bin/env python3
"""Раскладывает ответы площадки по снимкам карточек и сразу сравнивает их с прошлыми.

    python3 snapshot.py                                  # самопроверка
    python3 snapshot.py ozon-wb-skills/cards <ответы> 123 456    # сохранить и сравнить карточки 123 и 456

<ответы>: папка, куда save_answer.py из навыка mpdata-api записал ответы площадки. Программа не умеет
записывать их сама: файл с ответом как есть, {"products": [...], "errors": [...], "not_read": [...],
"meta": {"marketplace", "fetched_at"}}. Ни одна карточка не прочиталась, и meta нет: напишите
{"meta": {"marketplace": "wb"}, "errors": [{"id": "123", "code": "not_found"}]}.

Снимки ложатся в <папка>/<площадка>-<артикул>/<дата>.json. Файлы ответов после этого удаляются.
Набранный ответ неполный: ничего не сохраняется, скрипт называет, чего не хватает.
"""
from __future__ import annotations

import json
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.dont_write_bytecode = True  # папка __pycache__ у продавца не нужна

from differ import FIELDS, check_card, read_snapshots  # noqa: E402

MARKETPLACES = ("ozon", "wb")
MOSCOW = timezone(timedelta(hours=3))
RECORDED_BY = "save_answer.py"
UTC_FORMAT = "%Y-%m-%dT%H:%M:%SZ"
NOT_COMPARED = ("variants", "delivery", "options")  # меняются сами и занимают почти весь ответ


def find_errors(answer: dict) -> list[str]:
    """Чего не хватает в ответе, чтобы завтра было с чем сравнить."""
    meta = answer.get("meta") or {}
    errors = []
    if meta.get("marketplace") not in MARKETPLACES:
        errors.append("meta.marketplace: нужно ozon или wb")
    if answer.get("products") and not meta.get("fetched_at"):
        errors.append("meta.fetched_at: нет времени ответа")
    if not any(answer.get(key) for key in ("products", "errors", "not_read")):
        errors.append("в ответе нет ни одной карточки")

    for product in answer.get("products") or []:
        where = f"карточка {product.get('id')}"
        unknown = {**(answer.get("unknown") or {}), **(product.get("unknown") or {})}
        missing = [key for key in FIELDS if key not in product and key not in unknown]
        if missing:
            errors.append(
                f"{where}: нет полей {', '.join(missing)}. Скопируйте их из ответа. "
                'Если их нет и там, допишите в unknown карточки: {"поле": "not_loaded"}'
            )

        urls = product.get("image_urls")
        if urls is not None and "image_count" in product and len(urls) != product["image_count"]:
            errors.append(f"{where}: ссылок на фото {len(urls)}, а фото {product['image_count']}. Скопируйте все ссылки")
        if urls and len(set(urls)) != len(urls):
            errors.append(f"{where}: ссылки на фото повторяются. Скопируйте их из ответа, не составляйте сами")
    return errors


def to_snapshots(answer: dict, now: datetime) -> list[dict]:
    """По снимку на каждую карточку ответа, и на те, что не прочитались."""
    meta = answer["meta"]
    common = {"marketplace": meta["marketplace"], "fetched_at": meta.get("fetched_at") or now.strftime(UTC_FORMAT)}

    snapshots = []
    for product in answer.get("products") or []:
        kept = {key: value for key, value in product.items() if key not in NOT_COMPARED}
        # unknown рядом с products относится ко всем строкам ответа.
        unknown = {**(answer.get("unknown") or {}), **(product.get("unknown") or {})}
        snapshots.append({**common, "id": str(product["id"]), "product": {**kept, "unknown": unknown}})
    snapshots += [{**common, "id": str(e["id"]), "error": e["code"]} for e in answer.get("errors") or []]
    snapshots += [{**common, "id": str(i), "error": "not_read"} for i in answer.get("not_read") or []]
    return snapshots


def save(folder: Path, snapshot: dict) -> dict:
    """Пишет снимок в папку карточки и сравнивает его с прошлыми. Готовые снимки не трогает."""
    at = datetime.strptime(snapshot["fetched_at"][:19], UTC_FORMAT[:-1]).replace(tzinfo=timezone.utc)
    card_dir = folder / f"{snapshot['marketplace']}-{snapshot['id']}"
    card_dir.mkdir(parents=True, exist_ok=True)
    path = card_dir / f"{at.astimezone(MOSCOW):%Y-%m-%d-%H%M%S}.json"
    if path.exists():
        # Площадка вернула прошлый ответ: новой проверки не было.
        common = {"marketplace": snapshot["marketplace"], "id": snapshot["id"], "checked_at": snapshot["fetched_at"]}
        return {**common, "status": "not_read", "error": "same_answer", "last_read_at": snapshot["fetched_at"]}
    path.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2), encoding="utf-8")
    return check_card(read_snapshots(card_dir))


def from_record(record: dict) -> dict:
    """Ответ из файла save_answer.py. Вызов не удался: ошибка записана каждой карточке, которую просили."""
    if "answer" in record:
        return record["answer"]
    ids = record["request"].get("product_ids") or []
    meta = {"marketplace": record["marketplace"], "fetched_at": record["saved_at"]}
    return {"meta": meta, "errors": [{"id": i, "code": record["error"]} for i in ids]}


def record(folder: Path, paths: list[Path], now: datetime, only: frozenset[str] = frozenset()) -> list[dict]:
    """Сохраняет снимки, удаляет файлы ответов и возвращает итог по карточкам. only: артикулы, остальные пропустить."""
    files = [f for path in paths for f in (sorted(path.glob("*.json")) if path.is_dir() else [path])]
    if not files:
        raise ValueError("В папке нет записанных ответов")

    answers, errors = [], []
    for file in files:
        body = json.loads(file.read_text(encoding="utf-8"))
        if body.get("recorded_by") == RECORDED_BY:
            answers.append(from_record(body))
        else:
            errors += [f"{file.name}: {error}" for error in find_errors(body)]
            answers.append(body)
    if errors:
        raise ValueError("\n- ".join(["Снимки не сохранены, исправьте файл ответа:", *errors]))

    # Карточку перечитывали: важен удачный ответ, а из неудачных последний.
    latest: dict[tuple[str, str], dict] = {}
    for snapshot in (s for answer in answers for s in to_snapshots(answer, now)):
        key = (snapshot["marketplace"], snapshot["id"])
        if only and snapshot["id"] not in only:
            continue
        if "product" in snapshot or "product" not in latest.get(key, {}):
            latest[key] = snapshot

    result = [save(folder, snapshot) for snapshot in latest.values()]
    for file in files:
        file.unlink()
    return result


def _selfcheck() -> None:
    product = {
        "id": "1", "title": "Плед", "description": "Мягкий", "brand": None, "category": {"name": "Пледы"}, "seller": {"name": "Пример"},
        "characteristics": {}, "image_count": 2, "image_urls": ["https://example.com/a", "https://example.com/b"], "availability": "in_stock",
        "price": 1000, "special_price": 900, "rating": 4.8, "promotions": [], "delivery": [{"hours": 3}], "variants": [{"id": "1"}],
    }

    def answer(day: int, *products: dict, **rest: object) -> dict:
        meta = {"marketplace": "wb", "fetched_at": f"2026-12-{day}T21:30:05Z"}
        return {"products": list(products), "errors": [], "not_read": [], "meta": meta, **rest}

    # 1. неполный ответ не проходит: поле забыто, ссылок меньше, ссылки одинаковые
    assert find_errors(answer(27, product)) == []
    assert "price" in find_errors(answer(27, {k: v for k, v in product.items() if k != "price"}))[0]
    assert "ссылок на фото 1" in find_errors(answer(27, {**product, "image_urls": product["image_urls"][:1]}))[0]
    assert "повторяются" in find_errors(answer(27, {**product, "image_urls": product["image_urls"][:1] * 2}))[0]
    assert find_errors({"products": []}) and find_errors(answer(27))
    # 2. поле не прочитано, и площадка об этом сказала: ответ полный
    unread = {k: v for k, v in product.items() if k != "price"}
    assert find_errors(answer(27, {**unread, "unknown": {"price": "failed"}})) == []
    assert find_errors(answer(27, unread, unknown={"price": "failed"})) == []

    now = datetime(2026, 12, 28, 6, 30, tzinfo=timezone.utc)
    with tempfile.TemporaryDirectory() as tmp:
        folder, file = Path(tmp) / "cards", Path(tmp) / "answer.json"

        def run(body: dict) -> list[dict]:
            file.write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")
            return record(folder, [file], now)

        # 3. снимок назван по московскому времени, лишнее выкинуто, файл ответа удалён
        assert [c["status"] for c in run(answer(26, product))] == ["baseline"]
        saved = json.loads((folder / "wb-1" / "2026-12-27-003005.json").read_text(encoding="utf-8"))
        assert not {"variants", "delivery"} & saved["product"].keys() and not file.exists()
        # 4. unknown рядом с products доходит до снимка: цена названа непрочитанной
        partly = run(answer(27, unread, unknown={"price": "failed"}))[0]
        assert partly["status"] == "partly_read" and partly["not_compared"][0]["last_value"] == 1000
        # 5. тот же ответ второй раз: не проверка, снимок не тронут, остальные карточки ответа сохранены
        again = run(answer(27, product, {**product, "id": "9"}))
        assert [(c["id"], c["status"]) for c in again] == [("1", "not_read"), ("9", "baseline")]
        assert "price" not in json.loads((folder / "wb-1" / "2026-12-28-003005.json").read_text(encoding="utf-8"))["product"]
        # 6. непрочитанные карточки тоже записаны, в итоге только карточки этого ответа
        failed = run({"meta": {"marketplace": "wb"}, "errors": [{"id": "1", "code": "not_found"}], "not_read": ["2"]})
        assert [(c["id"], c["status"]) for c in failed] == [("1", "not_read"), ("2", "not_read")]
        assert len(list((folder / "wb-1").glob("*.json"))) == 3

        # 7. ответы записал save_answer.py: сбой и удачный повтор дают один снимок, папка ответов пуста
        inbox = Path(tmp) / "inbox"
        inbox.mkdir()
        call = {"recorded_by": RECORDED_BY, "marketplace": "wb", "request": {"product_ids": ["1", "3"]}}
        (inbox / "1.json").write_text(json.dumps({**call, "saved_at": "2026-12-28T21:30:00Z", "error": "timeout"}), encoding="utf-8")
        (inbox / "2.json").write_text(json.dumps({**call, "saved_at": "2026-12-28T21:31:00Z", "answer": answer(28, unread, {**product, "id": "8"})}), encoding="utf-8")
        cards = {c["id"]: c for c in record(folder, [inbox], now, frozenset({"1", "3"}))}
        assert cards["1"]["status"] == "partly_read" and "price" in [g["field"] for g in cards["1"]["not_compared"]]
        assert (cards["3"]["status"], cards["3"]["error"]) == ("not_read", "timeout")
        assert not list(inbox.iterdir()) and not (folder / "wb-8").exists()

    # 8. артикулы в команде не путаются с файлами
    assert parse_args(["cards", "/tmp/inbox", "1", "3"]) == (Path("cards"), [Path("/tmp/inbox")], frozenset({"1", "3"}))
    print("Самопроверка snapshot.py: 8 из 8")


def parse_args(args: list[str]) -> tuple[Path, list[Path], frozenset[str]]:
    """Папка снимков, ответы и артикулы. Артикул от пути отличают цифры."""
    folder, *rest = args
    paths = [Path(a).expanduser() for a in rest if not a.isdigit()]
    return Path(folder).expanduser(), paths, frozenset(a for a in rest if a.isdigit())


def main() -> None:
    if len(sys.argv) < 3:
        return _selfcheck()
    folder, paths, only = parse_args(sys.argv[1:])
    try:
        result = record(folder, paths, datetime.now(timezone.utc), only)
    except ValueError as error:
        sys.exit(str(error))
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
