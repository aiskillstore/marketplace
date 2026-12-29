"""Offline input inspection for the Kling Avatar API."""
import base64
import io
import json
import math
import re
import shutil
import struct
import subprocess
import tempfile
import wave
from pathlib import Path
from urllib.parse import urlsplit

from review import asset_label


def https_url(raw):
    parts = urlsplit(raw)
    if parts.scheme != "https" or not parts.hostname or parts.username is not None or any(c.isspace() for c in raw):
        raise ValueError("远程素材需要可读取的 HTTPS URL")
    return raw


def seconds(value):
    if value is None:
        raise ValueError("请提供真实音频时长 --audio-seconds，或改用本地文件自动测时")
    number = float(value)
    if not math.isfinite(number) or not 2 <= number <= 300:
        raise ValueError("Avatar 音频须为 2–300 秒，超长请按句末拆分")
    return number


def local(path, limit):
    if not path.is_file() or not 0 < path.stat().st_size <= limit * 1024**2:
        raise ValueError(f"本地素材须为非空文件，最大 {limit} MB")
    return path.read_bytes()


def dimensions(data, ext):
    if (ext == ".png" and data.startswith(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")
            and b"IDAT" in data and b"IEND" in data[-32:]):
        return struct.unpack(">II", data[16:24])
    if ext in (".jpeg", ".jpg") and data.startswith(b"\xff\xd8") and b"\xff\xd9" in data:
        pos = 2
        while pos + 9 <= len(data) and data[pos] == 255:
            if data[pos+1] == 255:
                pos += 1
                continue
            marker = data[pos+1]
            length = int.from_bytes(data[pos+2:pos+4], "big")
            if length < 2 or pos + 2 + length > len(data) or marker in (0xda, 0xd9):
                break
            if 0xc0 <= marker <= 0xcf and marker not in (0xc4, 0xc8, 0xcc):
                height, width = struct.unpack(">HH", data[pos+5:pos+9])
                return width, height
            pos += 2 + length
    raise ValueError("人像文件头或格式不符，请提供完整的 PNG/JPEG")


def portrait(raw):
    label = asset_label("image", "portrait", raw)
    if "://" in raw:
        return https_url(raw), dict(label, aspect_ratio="沿用原图，远程尺寸待核实")
    path = Path(raw)
    data = local(path, 10)
    width, height = dimensions(data, path.suffix.lower())
    if min(width, height) < 300 or max(width, height) > 2.5 * min(width, height):
        raise ValueError("人像宽高各至少 300 像素，宽高比须在 1:2.5 至 2.5:1 之间")
    divisor = math.gcd(width, height)
    label.update(width=width, height=height, aspect_ratio=f"{width//divisor}:{height//divisor}")
    return base64.b64encode(data).decode("ascii"), label


def adts_duration(data):
    """Measure consecutive AAC ADTS frames even if the host lacks an AAC decoder."""
    rates = (96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350)
    offset, duration = 0, 0.0
    while offset < len(data):
        frame = data[offset:offset+7]
        if len(frame) != 7 or frame[0] != 255 or (frame[1] & 0xf6) != 0xf0:
            raise ValueError("AAC 帧头无效或文件不完整")
        idx = (frame[2] >> 2) & 15
        size = ((frame[3] & 3) << 11) | (frame[4] << 3) | (frame[5] >> 5)
        minimum = 7 if frame[1] & 1 else 9
        if idx >= len(rates) or size <= minimum or offset + size > len(data):
            raise ValueError("AAC 帧长度或采样率异常")
        duration += 1024 * ((frame[6] & 3) + 1) / rates[idx]
        offset += size
    return round(duration, 6)


def probe(data, ext):
    if ext == ".aac" and data.startswith(b"\xff"):
        return adts_duration(data)
    if ext == ".wav" and data[:4] == b"RIFF" and data[8:12] == b"WAVE":
        try:
            with wave.open(io.BytesIO(data), "rb") as stream:
                n = stream.getnframes()
                if (not stream.getframerate() or
                        len(stream.readframes(n)) != n * stream.getsampwidth() * stream.getnchannels()):
                    raise ValueError("WAV 文件不完整")
                return n / stream.getframerate()
        except (wave.Error, EOFError, struct.error):
            pass
    # Probe the exact bytes that will be submitted. No decoding service or upload.
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / ("audio" + ext)
        path.write_bytes(data)
        def run(command):
            return subprocess.run(command + [str(path)], capture_output=True, timeout=15,
                                  check=True).stdout.decode("utf-8", "replace")
        try:
            if shutil.which("ffprobe"):
                info = json.loads(run(["ffprobe", "-v", "error", "-protocol_whitelist", "file",
                                       "-show_entries", "format=format_name,duration:stream=codec_type,codec_name",
                                       "-of", "json"]))
                tracks = info["streams"]
                names = info["format"]["format_name"].split(",")
                if (ext[1:] in names and any(t["codec_type"] == "audio" for t in tracks)
                        and not any(t["codec_type"] == "video" and t.get("codec_name") not in ("mjpeg","png")
                                    for t in tracks)):
                    return float(info["format"]["duration"])
            elif shutil.which("afinfo"):
                info = run(["afinfo"])
                expected = {".m4a": ("m4af", "mp4f"), ".mp3": ("MPG3",),
                            ".aac": ("adts",), ".wav": ("WAVE",)}[ext]
                kind = re.search(r"File type ID:\s*(\S+)", info)
                duration = re.search(r"estimated duration:\s*([0-9.]+)", info)
                if kind and kind[1] in expected and duration and not (ext == ".m4a" and b"vide" in data and b"hdlr" in data and re.search(b"hdlr.{8}vide", data, re.S)):
                    return float(duration[1])
            else:
                raise ValueError("压缩录音测时需 ffprobe 或 macOS afinfo，也可提供 PCM WAV")
        except (OSError, KeyError, TypeError, subprocess.SubprocessError, json.JSONDecodeError) as exc:
            raise ValueError("无法读取录音，请核对文件或转为 PCM WAV") from exc
    raise ValueError("音频实际格式与扩展名不符，或未读到音轨和时长")


def recording(raw):
    path = Path(raw)
    ext = path.suffix.lower()
    if ext not in (".mp3", ".wav", ".m4a", ".aac"):
        raise ValueError("本地录音支持 MP3、WAV、M4A、AAC")
    data = local(path, 5)
    duration = seconds(probe(data, ext))
    label = asset_label("audio", "recording", raw)
    label.update(bytes=len(data), format=ext[1:], seconds=duration)
    return base64.b64encode(data).decode("ascii"), label
