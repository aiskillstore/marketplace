"""本机只读预检标准 8 位 PSD 的主文档图层和 PSDGen 换图命名。"""
import argparse
import json
import os
import re
import stat
import struct
import sys
from collections import Counter
from pathlib import Path


def require(ok, message="PSD 结构不完整或不受支持，请检查文件或另存分层 PSD 副本。"):
    if not ok:
        raise ValueError(message)


class Reader:
    """Bounded, unbuffered metadata reads. Seek over resources and image data."""
    def __init__(self, stream, size):
        self.stream = stream
        self.size = size
        self.budget = 8 * 1024 * 1024
        self.tags = 0

    def pos(self):
        return self.stream.tell()

    def read(self, length, end):
        require(0 <= length <= end - self.pos())
        self.budget -= length
        require(self.budget >= 0, "图层元数据超过 8 MiB 读取上限。")
        data = self.stream.read(length)
        require(len(data) == length)
        return data

    def skip(self, length, end):
        require(0 <= length <= end - self.pos())
        self.stream.seek(length, os.SEEK_CUR)

    def uint(self, end, size=4):
        return int.from_bytes(self.read(size, end), "big")

    def section_end(self, end):
        length = self.uint(end)
        stop = self.pos() + length
        require(stop <= end)
        return stop

    def layer(self, end):
        self.skip(16, end)  # Rectangle
        channels = self.uint(end, 2)
        require(channels <= 64)
        channel_bytes = 0
        for _ in range(channels):
            self.skip(2, end)
            size = self.uint(end)
            require(size >= 2)
            channel_bytes += size
        require(self.read(4, end) == b"8BIM")
        self.skip(8, end)
        extra = self.section_end(end)
        for _ in range(2):  # Mask and blending ranges
            self.skip(self.uint(extra), extra)
        n = self.uint(extra, 1)
        name = self.read(n, extra).decode("mac_roman")
        self.skip((3 - n) % 4, extra)
        unicode_name = False
        smart = linked = divider = False
        while extra - self.pos() >= 12:
            self.tags += 1
            require(self.tags <= 50000, "图层附加信息超过检查上限。")
            require(self.read(4, extra) in (b"8BIM", b"8B64"))
            tag = self.read(4, extra)
            stop = self.section_end(extra)
            size = stop - self.pos()
            if tag == b"luni":
                count = self.uint(stop)
                require(count <= 1024, "图层名称超过检查上限。")
                name = self.read(2 * count, stop).decode("utf-16-be").rstrip("\0")
                unicode_name = True
            elif tag in (b"lsct", b"lsdk"):
                divider = self.uint(stop) != 0
            elif tag in (b"SoLd", b"SoLE"):
                require(self.read(4, stop) == b"soLD" and self.uint(stop) in (4, 5))
                require(self.uint(stop) == 16 and size >= 28)
                smart = True
                linked |= tag == b"SoLE"
            elif tag in (b"PlLd", b"plLd"):
                require(self.read(4, stop) == b"plcL" and self.uint(stop) == 3)
                require(size >= 9 + self.uint(stop, 1) + 80)
                smart = True
            self.skip(stop - self.pos(), stop)
            if size % 2 and self.pos() < extra:
                # Writers differ on whether odd payloads include their padding.
                if self.uint(extra, 1) != 0:
                    self.stream.seek(-1, os.SEEK_CUR)
        require(not any(self.read(extra - self.pos(), extra)))
        legacy = not unicode_name and not name.isascii()
        return channel_bytes, None if divider else (name, smart, linked, legacy)

    def layers(self, mask_end):
        if self.pos() == mask_end:
            return []
        end = self.section_end(mask_end)
        if self.pos() == end:
            return []
        count = abs(int.from_bytes(self.read(2, end), "big", signed=True))
        require(count <= 1000, "超过 1000 条主文档图层记录。")
        layers = []
        total = 0
        for _ in range(count):
            size, layer = self.layer(end - total)
            total += size
            require(self.pos() + total <= end)
            if layer is not None:
                layers.append(layer)
        require(0 <= end - self.pos() - total <= 3)
        return layers[::-1]

    def parse(self):
        signature, version, reserved, channels, height, width, depth, mode = struct.unpack(
            ">4sH6sHIIHH", self.read(26, self.size))
        require(signature == b"8BPS" and version == 1 and depth == 8,
                "仅检查标准 PSD v1，要求每通道 8 位。PSB 和其他位深请另存副本。")
        require(not any(reserved) and 1 <= channels <= 56 and mode in (1, 2, 3, 4, 7, 8, 9))
        require(1 <= width <= 30000 and 1 <= height <= 30000)
        for _ in range(2):  # Color mode data and image resources
            self.skip(self.uint(self.size), self.size)
        mask_end = self.section_end(self.size)
        layers = self.layers(mask_end)
        self.skip(mask_end - self.pos(), self.size)
        compression = self.uint(self.size, 2)
        require(compression <= 3)
        needed = 6  # ZIP stream is not decoded.
        if compression == 0:
            needed = channels * height * width
        elif compression == 1:
            # Check RLE row lengths without touching the encoded pixels.
            table = self.read(2 * channels * height, self.size)
            needed = sum(row[0] for row in struct.iter_unpack(">H", table))
            require(needed > 0)
        require(self.size - self.pos() >= needed)
        return width, height, layers


def inspect_file(path):
    require(not str(path).startswith(("//", "\\\\")), "请选择本机普通 PSD 文件。")
    require(stat.S_ISREG(path.lstat().st_mode), "只接受普通文件，拒绝符号链接。")
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
    with os.fdopen(os.open(path, flags | getattr(os, "O_BINARY", 0)), "rb", buffering=0) as f:
        info = os.fstat(f.fileno())
        require(stat.S_ISREG(info.st_mode))
        width, height, layers = Reader(f, info.st_size).parse()
        after = os.fstat(f.fileno())
        require((info.st_mtime_ns, info.st_size) == (after.st_mtime_ns, after.st_size),
                "预检期间文件已变动，请重试。")
    counts = Counter(name for name, smart, _, _ in layers if smart)
    # Path-like names can expose private folder names. They cannot be valid layer keys.
    aliases = {name: f"（路径已隐藏 {i}）" for i, name in enumerate(counts, 1)
               if "/" in name or "\\" in name}
    objects = []
    candidates = []
    for name, smart, linked, legacy in layers:
        if not smart:
            continue
        text = name.lower().startswith(("title", "text", "ziti", "wenzi", "wenan"))
        optional = name.lower().startswith(("bg", "logo"))
        valid = bool(re.fullmatch("[A-Za-z][A-Za-z0-9]*", name))
        tips = []
        if linked:
            tips.append("检测到外链标记，请在副本中嵌入源文件后再检查。")
        if legacy:
            tips.append("旧式图层名可能显示不完整，请核对原名。")
        if not valid:
            tips.append("名称应以英文字母开头，仅用英文字母和数字，例如 sucai1。")
        if text:
            tips.append("文字前缀，若要换图请在副本中改用图片图层名。")
        if optional:
            tips.append("选填前缀，未选图时保留原内容。")
        if counts[name] > 1:
            tips.append("同名对象可能一起替换，若要单独换图请分别命名。")
        candidate = valid and not text and not linked
        if candidate and name not in candidates:
            candidates.append(name)
        objects.append({"图层名": aliases.get(name, name), "图片候选": candidate, "提示": tips})
    return {"宽": width, "高": height, "普通图层数": len(layers) - len(objects),
            "智能对象数": len(objects), "图片图层名": candidates,
            "重名": {aliases.get(key, key): n for key, n in counts.items() if n > 1},
            "智能对象": objects}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+", type=Path, metavar="模板.psd")
    rows = []
    code = 0
    for path in parser.parse_args().files:
        row = {"文件": path.name.split("\\")[-1]}
        try:
            row.update(inspect_file(path))
            ok = bool(row["图片图层名"])
            row["状态"] = "有图片候选" if ok else "未找到合规图片候选"
            code = max(code, 0 if ok else 1)
        except (OSError, UnicodeError, OverflowError, struct.error):
            row["状态"] = "未完成检查，请核对文件权限、完整性和图层名称编码。"
            code = 2
        except ValueError as exc:
            row["状态"] = "未完成检查。" + str(exc)
            code = 2
        rows.append(row)
    report = {"模板": rows, "范围": "只检查主文档图层标记与命名。未访问外链、展开嵌入内容或验证渲染，请先试样。"}
    text = json.dumps(report, ensure_ascii=False, indent=2)
    sys.stdout.buffer.write((text + "\n").encode("utf-8", errors="backslashreplace"))
    return code


if __name__ == "__main__":
    sys.exit(main())
