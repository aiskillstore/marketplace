"""为各视角共用一张印花的 SKU 新建导入 CSV 和交付清单。"""
import argparse
import csv
import json
import re
import stat
import struct
import sys
import unicodedata
from pathlib import Path

from inspect_psd import inspect_file


FULL = ["sku", "slot", "layer", "filename"]
PAIR = ["sku", "filename"]


class PlanError(ValueError):
    pass


def check(ok, message):
    if not ok:
        raise PlanError(message)


def label(s, limit, field):
    normalized = unicodedata.normalize("NFKC", s)
    check(s and len(s.encode("utf-16-le")) <= 2 * limit
          and normalized == normalized.strip() and not normalized.endswith(".")
          and not normalized.startswith((".", "=", "@", "+", "-"))
          and not any(c in '\\/:*?"<>|' or unicodedata.category(c) in ("Cc", "Cf", "Cs")
                      for c in normalized),
          f"{field}需为 1–{limit} 个字符，不含路径、公式前缀、首尾空格或首尾句点。")
    return unicodedata.normalize("NFC", s).casefold()


def file_size(path, field):
    try:
        info = path.lstat()
    except OSError:
        raise PlanError(f"{field}未找到或无法读取。") from None
    check(stat.S_ISREG(info.st_mode) and info.st_size > 0 and not
          (getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT),
          f"{field}必须是非空普通文件，不接受链接。")
    return info.st_size


def views(templates, target):
    check(1 <= len(templates) <= 20, "每组请选 1 到 20 份 PSD。")
    seen, slots = set(), []
    for i, path in enumerate(templates, 1):
        tag = f"模板 {i}"
        check(path.suffix.lower() == ".psd", tag + " 请选择 .psd 文件。")
        key = label(path.stem, 40, tag + " 的图位名")
        check(key not in seen and not key.endswith(".psd"), tag + " 的图位名重复或后缀重复。")
        file_size(path, tag)
        try:
            report = inspect_file(path)
        except (ValueError, OSError, OverflowError, struct.error):
            raise PlanError(tag + " 无法读取，请先用 inspect_psd.py 检查。") from None
        check(target in report["图片图层名"] and target not in report["重名"],
              tag + " 中指定图层不存在、不适合换图或存在重名。")
        seen.add(key)
        slots.append(path.stem)
    return slots


def items(table, target):
    check(file_size(table, "输入表") <= 2 * 1024**2, "输入表超过 2 MiB。")
    rows, seen = [], set()
    with table.open(encoding="utf-8-sig", newline="") as source:
        reader = csv.reader(source, strict=True)
        header = next(reader, [])
        check(header in (PAIR, FULL), "请使用 sku,filename 或 sku,slot,layer,filename 表头。")
        for row in reader:
            if not row:
                continue
            tag = f"第 {reader.line_num} 行"
            check(len(row) == len(header), tag + "列数有误。")
            check(header == PAIR or row[1:3] == ["", target], tag + "须留空 slot 且 layer 与目标一致。")
            sku, filename = row[0], row[-1]
            key = label(sku, 60, tag + "款号")
            check(key not in seen, tag + "款号重复。")
            label(filename, 255, tag + "印花文件名")
            check(Path(filename).suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"},
                  tag + "请选 PNG、JPG、JPEG 或 WebP。")
            file_size(table.parent / filename, tag + "同目录印花")
            seen.add(key)
            rows.append([sku, "", target, filename])
            check(len(rows) <= 100, "每批最多 100 款，请拆分输入表。")
    check(rows, "输入表没有数据行。")
    return rows


def write_csv(path, header, rows):
    with path.open("x", encoding="utf-8-sig", newline="") as out:
        writer = csv.writer(out)
        writer.writerow(header)
        writer.writerows(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--items", required=True, type=Path, help="与图片放在一起的 UTF-8 表格")
    parser.add_argument("--layer", required=True, help="所有模板共用的图片智能对象名")
    parser.add_argument("--out", required=True, type=Path, help="尚不存在的输出目录")
    parser.add_argument("templates", type=Path, nargs="+", metavar="模板.psd")
    args = parser.parse_args()
    try:
        check(not any(str(p).startswith(("//", "\\\\")) for p in [args.items, args.out, *args.templates]),
              "请使用本地路径。")
        check(re.fullmatch("[A-Za-z][A-Za-z0-9]*", args.layer), "请输入有效的图片智能对象名。")
        slots = views(args.templates, args.layer)
        imports = items(args.items, args.layer)
        plan = [[sku, view, f"{sku}/{view}"] for sku, *_ in imports for view in slots]
        try:
            args.out.mkdir(mode=0o700)
        except FileExistsError:
            raise PlanError("输出目录已存在，请另选新名称。") from None
        write_csv(args.out / "import.csv", FULL, imports)
        write_csv(args.out / "expected.csv", ["sku", "slot", "path"], plan)
        report = {"款数": len(imports), "图位": slots, "预计张数": len(plan),
                  "范围": "按模板名规划图位，只查印花文件名和非空状态，未验证像素、渲染或上传。"}
        sys.stdout.buffer.write((json.dumps(report, ensure_ascii=False) + "\n").encode())
        return 0
    except PlanError as exc:
        print(f"未生成清单。{exc}", file=sys.stderr)
    except (OSError, csv.Error, UnicodeError):
        print("清单未完成。请检查 UTF-8、文件权限及目录，不要使用未完成的输出。", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main())
