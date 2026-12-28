"""Build a self-contained, editable character book. Standard library only, offline."""
import argparse
import base64
import binascii
import json
import re
import sys
from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / "assets"
TYPES = ("人物设定卡", "OC角色卡", "角色拆解图", "游戏角色设定卡", "小说人物卡", "定妆参考卡")
MAX_IMAGE = 30 * 1024 * 1024
MAX_TOTAL = 90 * 1024 * 1024


def invalid_constant(token):
    raise ValueError("JSON 数字无效 " + token)


def unique(entries):
    result = {}
    for k, v in entries:
        if k in result:
            raise ValueError("重复字段 " + k)
        result[k] = v
    return result


def string(value, key, limit, required=False):
    if not isinstance(value, str) or len(value) > limit or (required and not value.strip()):
        raise ValueError(f"{key} 须为{'非空' if required else ''}文本，最多 {limit} 字")
    return value.strip()


def load_image(source, root):
    if not source:
        return "", 0
    if source.startswith("data:image/"):
        m = re.fullmatch(r"data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)", source)
        if not m or len(m[2]) > MAX_IMAGE * 4 // 3 + 4:
            raise ValueError("嵌入图像格式或大小有误")
        raw = base64.b64decode(m[2], validate=True)
    else:
        path = (root / source).resolve()
        if not path.is_relative_to(root) or not path.is_file():
            raise ValueError("立绘须在输入 JSON 所在目录或其子目录内，请核对文件 " + source[:120])
        if path.stat().st_size > MAX_IMAGE:
            raise ValueError("单图超过 30 MB")
        raw = path.read_bytes()
    if len(raw) > MAX_IMAGE:
        raise ValueError("单图超过 30 MB")
    if raw.startswith(b"\x89PNG\r\n\x1a\n") and raw[12:16] == b"IHDR":
        fmt = "png"
    elif raw.startswith(b"\xff\xd8\xff") and b"\xff\xd9" in raw:
        fmt = "jpeg"
    elif raw.startswith(b"RIFF") and raw[8:12] == b"WEBP":
        fmt = "webp"
    else:
        raise ValueError("仅支持本地 PNG、JPEG 或 WebP 立绘")
    return "data:image/" + fmt + ";base64," + base64.b64encode(raw).decode("ascii"), len(raw)


def normalize(obj, root):
    if not isinstance(obj, dict) or not isinstance(obj.get("cards"), list) or not obj["cards"]:
        raise ValueError("输入必须包含非空 cards 数组")
    if set(obj) - {"title", "cards", "active"}:
        raise ValueError("顶层仅支持 title、cards、active")
    if len(obj["cards"]) > 100:
        raise ValueError("每册至多 100 张，请按章节分册")
    book = {"title": string(obj.get("title", "角色设定集"), "title", 48, True), "cards": []}
    seen = set()
    total = 0
    for n, card in enumerate(obj["cards"], 1):
        if not isinstance(card, dict):
            raise ValueError(f"第 {n} 张卡必须是对象")
        limits = {"id": 24, "kind": 16, "name": 48, "role": 64, "age": 20, "intro": 220}
        extra = set(card) - set(limits) - {"fields", "stats", "image", "colors", "art"}
        if extra:
            raise ValueError(f"第 {n} 张卡的自定义内容请放到 fields 内 " + ", ".join(sorted(extra)))
        entry = {"id": f"C{n:02}", "kind": TYPES[0]}
        for key, limit in limits.items():
            entry[key] = string(card.get(key, entry.get(key, "")), key, limit, key in ("name", "id"))
        if entry["kind"] not in TYPES or entry["id"] in seen:
            raise ValueError(f"第 {n} 张卡的类型不支持或编号重复")
        seen.add(entry["id"])
        for group, count, size in (("fields", 14, 320), ("stats", 8, 32)):
            items = card.get(group, {})
            if not isinstance(items, dict) or len(items) > count:
                raise ValueError(f"{group} 应为对象，最多 {count} 项")
            pairs = {}
            for key, val in items.items():
                label = string(key, group, 20, True)
                if label in pairs:
                    raise ValueError("栏目名称重复 " + label)
                pairs[label] = string(str(val) if type(val) in (int, float) else val, label, size)
            entry[group] = pairs
        colors = card.get("colors", [])
        if not isinstance(colors, list) or len(colors) > 6 or not all(
                isinstance(c, str) and re.fullmatch("#[a-fA-F0-9]{6}", c) for c in colors):
            raise ValueError("colors 最多六项，每项为 #RRGGBB")
        entry["colors"] = colors
        if not isinstance(card.get("image", ""), str) or card.get("art", "") not in ("", "postbird"):
            raise ValueError("image 必须是本地图像路径，art 只用于示例插图")
        entry["image"], length = load_image(card.get("image", ""), root)
        entry["art"] = card.get("art", "") if not entry["image"] else ""
        total += length
        if total > MAX_TOTAL:
            raise ValueError("嵌入图片合计超过 90 MB，请压缩或分册")
        book["cards"].append(entry)
    active = obj.get("active", 0)
    book["active"] = active if type(active) is int and 0 <= active < len(seen) else 0
    return book


def main():
    parser = argparse.ArgumentParser(description="将单人或多人 JSON 排成离线 HTML 角色卡册")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--input", type=Path, help="本地 JSON")
    group.add_argument("--demo", action="store_true", help="查看五种原创示例卡")
    parser.add_argument("--output", required=True, type=Path, help="新建的 .html 文件")
    args = parser.parse_args()
    path = ASSETS / "examples.json" if args.demo else args.input.resolve()
    obj = json.loads(path.read_text(encoding="utf-8-sig"), object_pairs_hook=unique,
                     parse_constant=invalid_constant)
    book = normalize(obj, path.parent.resolve())
    data = json.dumps(book, ensure_ascii=False, allow_nan=False, separators=(",", ":")).replace("<", r"\u003c")
    template = (ASSETS / "editor.html").read_text(encoding="utf-8")
    marker = '<script id="book" type="application/json">null</script>'
    if template.count(marker) != 1:
        raise ValueError("编辑器模板缺少唯一的数据位置")
    page = template.replace(marker, marker.replace(">null<", ">" + data + "<"))
    output = args.output.resolve()
    if output.suffix.lower() != ".html":
        raise ValueError("输出须以 .html 结尾")
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf-8") as out:
        out.write(page)
    print(json.dumps({"file": str(output), "cards": len(book["cards"]),
                      "embedded_images": sum(bool(c["image"]) for c in book["cards"]),
                      "generation_tasks": 0}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except FileExistsError:
        sys.exit("文件已存在，请另选新版本文件名")
    except (ValueError, OSError, binascii.Error) as exc:
        sys.exit("未生成角色册，请检查输入。" + str(exc))
