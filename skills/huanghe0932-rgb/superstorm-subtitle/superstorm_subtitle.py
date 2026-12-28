"""Offline LRC/SRT cleanup. All time values are integers in milliseconds."""
from __future__ import annotations

import argparse
import codecs
from dataclasses import dataclass
from pathlib import Path
import re
import sys

__version__ = "0.1.0"


@dataclass(frozen=True)
class Cue:
    start: int
    end: int
    text: str


@dataclass(frozen=True)
class Result:
    cues: tuple[Cue, ...]
    warnings: tuple[str, ...]
    encodings: tuple[str, ...]
    duplicates: int
    overlaps: int


def decode(raw: bytes) -> tuple[str, str]:
    if raw.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)):
        guesses = ["utf-16"]
    elif b"\0" in raw:
        # Plain time tags contain ASCII digits even in Chinese subtitles.
        guesses = ["utf-16-le", "utf-16-be"]
        if raw[0::2].count(0) > raw[1::2].count(0):
            guesses.reverse()
    else:
        guesses = ["utf-8-sig", "gb18030"]
    for name in guesses:
        try:
            text = raw.decode(name)
        except UnicodeDecodeError:
            continue
        if "\0" not in text:
            return text, "utf-8" if name == "utf-8-sig" else name
    raise ValueError("Cannot decode input. Try saving a copy in UTF-8.")


_TIME = re.compile(r"\[(\d{1,6}):([0-5]\d)(?:[.,:](\d{1,3}))?\]")
_SHIFT = re.compile(r"\[offset:\s*([+-]?\d{1,10})\s*\]", re.I)
_STAMP = r"(\d{1,6}):([0-5]\d):([0-5]\d)[,.](\d{1,3})"
_INTERVAL = re.compile(_STAMP + r"\s*-->\s*" + _STAMP + r"(?:\s+.*)?")


def _ms(hours, minutes, seconds, fraction):
    return ((int(hours) * 60 + int(minutes)) * 60 + int(seconds)) * 1000 + int(
        (fraction or "").ljust(3, "0")
    )


def _lrc(text, warn, tail_ms):
    points = []
    offset = 0
    for number, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        if shift := _SHIFT.fullmatch(line):
            offset = int(shift[1])
            continue
        if re.fullmatch(r"\[(?:ar|ti|al|by|re|ve|length|au|id|la):.*\]", line, re.I):
            continue
        stamps = []
        pos = 0
        while tag := _TIME.match(line, pos):
            stamps.append(_ms(0, *tag.groups()))
            pos = tag.end()
        if not stamps:
            warn(number, "missing or invalid LRC timestamp")
        for start in stamps:
            points.append((start, line[pos:].strip()))
    starts = sorted({s for s, _ in points})
    ends = dict(zip(starts, starts[1:]))
    for start, words in points:
        # A time tag with no text closes the preceding line.
        if words:
            yield Cue(start + offset, ends.get(start, start + tail_ms) + offset, words)


def _srt(text, warn):
    lines = text.splitlines()
    pos = 0
    while pos < len(lines):
        item = lines[pos].strip()
        pos += 1
        if not item:
            continue
        if item.isdecimal() and pos < len(lines):
            item = lines[pos].strip()
            pos += 1
        row = pos
        interval = _INTERVAL.fullmatch(item)
        if not interval:
            warn(row, "missing or malformed SRT time range")
            continue
        start = _ms(*interval.groups()[:4])
        end = _ms(*interval.groups()[4:])
        words = []
        while pos < len(lines) and (line := lines[pos].strip()):
            if _INTERVAL.fullmatch(line) or (line.isdecimal() and pos + 1 < len(lines)
                                              and _INTERVAL.fullmatch(lines[pos + 1].strip())):
                warn(pos + 1, "missing blank separator between cues")
                break
            words.append(line)
            pos += 1
        if end <= start or not words:
            warn(row, "non-positive duration or empty SRT cue")
            continue
        yield Cue(start, end, "\n".join(words))


def convert(paths, *, shift_ms=0, duration_ms=None, tail_ms=3000) -> Result:
    """Read one or more files, preserving file order for lines at equal starts."""
    if not all(type(n) is int for n in (shift_ms, tail_ms)
               + (() if duration_ms is None else (duration_ms,))):
        raise ValueError("Timing must be in whole milliseconds.")
    if tail_ms <= 0 or (duration_ms is not None and duration_ms <= 0):
        raise ValueError("Duration and final LRC hold must be positive.")
    grouped: dict[int, dict[str, None]] = {}
    ends = {}
    warnings = []
    encodings = []
    duplicates = overlaps = 0
    for source in paths:
        path = Path(source)
        ext = path.suffix.lower()
        if ext not in (".srt", ".lrc"):
            raise ValueError(f"Expected .srt or .lrc input: {path.name}")
        text, codec = decode(path.read_bytes())
        encodings.append(codec)

        def warn(row, reason):
            warnings.append(f"{path.name}:{row}  {reason}")

        previous_warnings = len(warnings)
        stream = _srt(text, warn) if ext == ".srt" else _lrc(text, warn, tail_ms)
        count = 0
        for cue in stream:
            count += 1
            start = cue.start + shift_ms
            end = cue.end + shift_ms
            ends[start] = max(end, ends.get(start, end))
            unique = grouped.setdefault(start, {})
            for line in cue.text.splitlines():
                if line in unique:
                    duplicates += 1
                unique[line] = None
        if not count:
            issue = warnings[previous_warnings] if len(warnings) > previous_warnings else "no timed text"
            raise ValueError(f"No usable cues in {path.name} ({issue})")
    starts = sorted(grouped)
    result = []
    for i, start in enumerate(starts):
        end = ends[start]
        if i + 1 < len(starts) and end > starts[i + 1]:
            overlaps += 1
            end = starts[i + 1]
        if duration_ms is not None:
            end = min(end, duration_ms)
        if end > max(start, 0):
            result.append(Cue(max(start, 0), end, "\n".join(grouped[start])))
    if not result:
        raise ValueError("No visible cues. Check the shift and duration.")
    return Result(tuple(result), tuple(warnings), tuple(encodings), duplicates, overlaps)


def stamp(ms: int) -> str:
    hours, rest = divmod(ms, 3600000)
    minutes, rest = divmod(rest, 60000)
    seconds, fraction = divmod(rest, 1000)
    return f"{hours:02}:{minutes:02}:{seconds:02},{fraction:03}"


def render(cues) -> str:
    return "\n".join(
        f"{n}\n{stamp(cue.start)} --> {stamp(cue.end)}\n{cue.text}\n"
        for n, cue in enumerate(cues, 1)
    )


def save(result: Result, destination) -> None:
    path = Path(destination)
    if path.suffix.lower() != ".srt":
        raise ValueError("Choose a new file ending in .srt")
    with path.open("x", encoding="utf-8", newline="\r\n") as handle:
        handle.write(render(result.cues))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inputs", nargs="+", type=Path, help="LRC or SRT, top line first")
    parser.add_argument("-o", "--output", type=Path, required=True, help="New SRT file")
    parser.add_argument("--shift-ms", type=int, default=0, help="Positive delays all cues")
    parser.add_argument("--duration-ms", type=int, help="Clip to this video duration")
    parser.add_argument("--tail-ms", type=int, default=3000, help="Last LRC cue hold")
    parser.add_argument("--strict", action="store_true", help="Stop on parse warnings")
    parser.add_argument("--version", action="version", version=__version__)
    args = parser.parse_args(argv)
    try:
        result = convert(args.inputs, shift_ms=args.shift_ms,
                         duration_ms=args.duration_ms, tail_ms=args.tail_ms)
        for warning in result.warnings:
            print(warning, file=sys.stderr)
        if result.warnings and args.strict:
            raise ValueError("Resolve input warnings and retry.")
        save(result, args.output)
    except (ValueError, OSError) as exc:
        parser.error(str(exc))
    print(f"{len(result.cues)} cues | {result.duplicates} duplicate lines removed | "
          f"{result.overlaps} overlaps trimmed | {len(result.warnings)} warnings")


if __name__ == "__main__":
    main()
