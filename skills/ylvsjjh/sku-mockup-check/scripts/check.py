"""PSDGen 团队 · 在本机只读核对 SKU 交付路径，可按基准表验证文件内容。"""
import argparse
from collections import defaultdict
from contextlib import contextmanager
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import re
import stat
import sys
import unicodedata
import zipfile
import zlib


PLAN = ("sku", "slot", "path")
BY_SLOT = ("sku", "source", "slot", "path", "width", "height", "bytes", "sha256")
BY_TEMPLATE = ("sku", "source", "template", "layer", "path", "width", "height", "bytes", "sha256")
FORMATS = {"jpg", "jpeg", "png", "webp"}
CHUNK = 128 * 1024
MAX_FILE = 128 * 1024**2
MAX_TOTAL = 2 * 1024**3
MAX_ENTRIES = 50000


class InputError(ValueError):
    """Only controlled messages from this class are safe to show verbatim."""


def safe_path(value):
    value = unicodedata.normalize("NFC", value)
    parts = value.split("/")
    if (len(value) > 4096 or any(p in ("", ".", "..") or p.endswith((" ", ".")) for p in parts)
            or any(c in "\\:" or unicodedata.category(c) in ("Cc", "Cf", "Cs") for c in value)):
        raise InputError("发现不安全或含控制字符的路径，已停止。")
    return value


def regular(path, allow_dir=False):
    info = path.lstat()
    if (stat.S_ISLNK(info.st_mode) or
            getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT):
        raise InputError("不支持链接或重解析点。")
    if allow_dir and stat.S_ISDIR(info.st_mode):
        return None
    if not stat.S_ISREG(info.st_mode):
        raise InputError("请选择常规文件或成品目录。")
    return info


@contextmanager
def local_file(path, before):
    def opener(name, flags):
        return os.open(name, flags | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0))

    with open(path, "rb", opener=opener) as stream:
        now = os.fstat(stream.fileno())
        if not stat.S_ISREG(now.st_mode) or not os.path.samestat(before, now) or before.st_size != now.st_size:
            raise InputError("核对期间文件发生变化，请在交付完成后重试。")
        yield stream


def checklist(file):
    info = regular(file)
    if info.st_size > 16 * 1024**2:
        raise InputError("清单超过 16 MiB，请按批次拆分。")
    with local_file(file, info) as stream, io.TextIOWrapper(stream, encoding="utf-8-sig", newline="") as fh:
        reader = csv.reader(fh, strict=True)
        header = tuple(next(reader, []))
        if header not in (PLAN, BY_SLOT, BY_TEMPLATE):
            raise InputError("请使用 sku,slot,path 清单或带 bytes 和 sha256 的 PSDGen 成品核对表。")
        expected = {}
        for row in reader:
            if not row:
                continue
            line = reader.line_num
            if len(row) != len(header):
                raise InputError(f"第 {line} 行列数有误。")
            fields = dict(zip(header, row))
            slot = fields.get("slot")
            if slot is None:
                template = fields["template"]
                if not template.lower().endswith(".psd"):
                    raise InputError(f"第 {line} 行模板名应包含 .psd 后缀。")
                slot = template[:-4]
            if "/" in slot or "/" in fields["sku"]:
                raise InputError(f"第 {line} 行图位和款号不能包含斜杠。")
            key = safe_path(fields["sku"] + "/" + slot)
            name = safe_path(fields["path"])
            baseline = None
            if header != PLAN:
                name, _, ext = name.rpartition(".")
                digest = fields["sha256"].lower()
                if (ext.lower() not in FORMATS or not re.fullmatch(r"[1-9][0-9]{0,15}", fields["bytes"])
                        or not re.fullmatch(r"[a-f0-9]{64}", digest)):
                    raise InputError(f"第 {line} 行的扩展名、字节数或 SHA-256 无效。")
                baseline = (ext.lower(), int(fields["bytes"]), digest)
            if name != key:
                raise InputError(f"第 {line} 行的款号、图位和路径不一致。")
            if key in expected:
                raise InputError(f"第 {line} 行重复列出图位。")
            expected[key] = baseline
            if len(expected) > MAX_ENTRIES:
                raise InputError("请拆分为更小的核对批次。")
    if not expected:
        raise InputError("清单没有图位。")
    return expected, header != PLAN


def files(root):
    """Openers are called while iterating. Passing ZipInfo preserves duplicate names."""
    info = regular(root, True)
    if info is None:
        def abort(error):
            raise error

        for parent, dirs, names in os.walk(root, onerror=abort, followlinks=False):
            for name in dirs:
                path = Path(parent) / name
                safe_path(path.relative_to(root).as_posix())
                regular(path, True)
            for name in names:
                path = Path(parent) / name
                key = safe_path(path.relative_to(root).as_posix())
                meta = regular(path)
                yield key, meta.st_size, lambda p=path, m=meta: local_file(p, m)
    else:
        with local_file(root, info) as raw, zipfile.ZipFile(raw) as archive:
            if len(archive.infolist()) > MAX_ENTRIES:
                raise InputError("压缩包条目过多，请拆分批次。")
            for item in archive.infolist():
                key = safe_path(item.orig_filename.removesuffix("/"))
                kind = stat.S_IFMT(item.external_attr >> 16)
                if kind not in (0, stat.S_IFDIR if item.is_dir() else stat.S_IFREG):
                    raise InputError("ZIP 存在链接或非常规条目。")
                if not item.is_dir():
                    def opener(entry=item):
                        if entry.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
                            raise InputError("核验内容只支持存储或 Deflate 压缩的 ZIP。")
                        if entry.flag_bits & 1:
                            raise InputError("不支持加密 ZIP。")
                        return archive.open(entry, "r")
                    yield key, item.file_size, opener


def fingerprint(opener, size):
    h = hashlib.sha256()
    if size > MAX_FILE:
        raise InputError("单张图超过 128 MiB，已停止内容核验。")
    with opener() as stream:
        count = 0
        while True:
            block = stream.read(CHUNK)
            if not block:
                break
            count += len(block)
            if count > size:
                raise InputError("读取长度超出记录值。")
            h.update(block)
    if count != size:
        raise InputError("读取长度与记录不一致。")
    return h.hexdigest()


def check(args):
    if any(str(p).startswith(("//", chr(92) * 2)) for p in (args.csv, args.delivery)):
        raise InputError("请选择本机清单和成品，不能使用网络共享路径。")
    expected, verify = checklist(args.csv)
    prefix = safe_path(args.prefix) + "/" if args.prefix else ""
    owners = {}
    if verify:
        for slot, (_, _, digest) in expected.items():
            owners[digest] = slot if digest not in owners else None
    by_slot = defaultdict(list)
    empty, valid = [], set()
    checked, damaged, misplaced, wrong_ext = set(), {}, {}, []
    budget = MAX_TOTAL
    for index, (name, size, opener) in enumerate(files(args.delivery), 1):
        if index > MAX_ENTRIES:
            raise InputError("目录文件过多，请拆分批次。")
        if not name.startswith(prefix):
            continue
        name = name[len(prefix):]
        if "__MACOSX" in name.split("/") or name.split("/")[-1].startswith("._"):
            continue
        slot, _, ext = name.rpartition(".")
        if ext.lower() not in FORMATS:
            continue
        by_slot[slot].append(name)
        if size:
            valid.add(slot)
        else:
            empty.append(name)
        if not verify or slot not in expected:
            continue
        required_ext, required_size, required_hash = expected[slot]
        if ext.lower() != required_ext:
            wrong_ext.append(name)
        # A duplicated slot cannot be verified unambiguously, even if one copy matches.
        if len(by_slot[slot]) > 1:
            checked.discard(slot)
            damaged.pop(slot, None)
            misplaced.pop(slot, None)
            continue
        if not size:
            continue
        budget -= size
        if budget < 0:
            raise InputError("待核验图像总计超过 2 GiB，请拆分批次。")
        try:
            digest = fingerprint(opener, size)
        except (zipfile.BadZipFile, zlib.error, EOFError):
            damaged[slot] = "压缩数据或 CRC 校验失败"
            continue
        if digest == required_hash and size == required_size:
            checked.add(slot)
        else:
            damaged[slot] = "字节数不符" if digest == required_hash else (
                "摘要不符" if size == required_size else "字节数与摘要不符")
            other = owners.get(digest)
            if other and other != slot:
                misplaced[slot] = other
    if prefix and not by_slot:
        raise InputError("指定的子目录中未找到支持的图片，请检查前缀。")
    missing = sorted(expected.keys() - valid)
    extra = sorted(by_slot.keys() - expected.keys())
    duplicates = {s: sorted(items) for s, items in sorted(by_slot.items()) if len(items) > 1}
    issues = {"缺图位": missing, "多余图位": extra, "重复图位": duplicates, "空文件": sorted(empty),
              "扩展名不符": sorted(wrong_ext), "内容异常": damaged, "疑似错位": misplaced}
    result = {"核验模式": "路径与 SHA-256" if verify else "仅路径",
              "应交图位": len(expected), "有效覆盖图位": len(expected.keys() & valid),
              "图片文件": sum(map(len, by_slot.values())), "摘要通过": len(checked),
              "未核验": len(expected) - len(checked) - len(damaged), **{k: len(v) for k, v in issues.items()}}
    if args.details:
        result["明细"] = issues
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return int(any(issues.values()))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("csv", type=Path, help="UTF-8 清单或成品核对表")
    p.add_argument("delivery", type=Path, help="成品目录或 ZIP")
    p.add_argument("--prefix", help="限定核对的相对子目录，不带末尾斜杠")
    p.add_argument("--details", action="store_true", help="列出异常相对路径")
    try:
        return check(p.parse_args())
    except InputError as error:
        print(f"未完成核对。{error}", file=sys.stderr)
    except (OSError, csv.Error, ValueError, zipfile.BadZipFile, RuntimeError, EOFError, zlib.error):
        print("未完成核对。请检查读取权限、UTF-8 编码及 ZIP 结构。", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main())
