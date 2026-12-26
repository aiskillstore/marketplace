"""Optional MCP integration. Run this script directly with --root WORK_FOLDER."""
import argparse
from pathlib import Path, PureWindowsPath

from mcp.server.fastmcp import FastMCP


def checked(root, filename, suffixes, *, new=False):
    if (not filename or filename in (".", "..") or filename != filename.strip()
            or any(c in filename for c in '/\\:<>|"*?') or any(ord(c) < 32 for c in filename)
            or PureWindowsPath(filename).is_reserved()
            or Path(filename).suffix.lower() not in suffixes):
        raise ValueError("Use a plain filename with an allowed extension.")
    path = root / filename
    if path.is_symlink() or path.resolve().parent != root:
        raise ValueError("Use regular files directly inside the work folder.")
    if new and path.exists():
        raise ValueError("Destination already exists. Choose a new name.")
    if not new and (not path.is_file() or path.stat().st_nlink > 1):
        raise ValueError("Input must be an existing regular file without hard links.")
    return path


def server(root):
    from superstorm_subtitle import convert, save

    api = FastMCP("Superstorm Subtitle")

    @api.tool()
    def clean_subtitles(inputs: list[str], output: str | None = None,
                        shift_ms: int = 0, duration_ms: int | None = None,
                        tail_ms: int = 3000, strict: bool = True) -> dict:
        """Check up to 8 local SRT/LRC files. Give a new SRT filename to export.
        File order determines equal-start line order. Positive shift delays captions.
        Strict mode withholds output on parse warnings. Inputs stay unchanged.
        """
        if not 1 <= len(inputs) <= 8:
            raise ValueError("Choose 1 to 8 files.")
        paths = [checked(root, s, {".lrc", ".srt"}) for s in inputs]
        if sum(p.stat().st_size for p in paths) > 4 * 1024 * 1024:
            raise ValueError("Maximum 4 MiB total input.")
        result = convert(paths, shift_ms=shift_ms, duration_ms=duration_ms, tail_ms=tail_ms)
        written = None
        if output is not None and not (strict and result.warnings):
            save(result, checked(root, output, {".srt"}, new=True))
            written = output
        return {"written": written, "cues": len(result.cues), "encodings": list(result.encodings),
                "duplicates_removed": result.duplicates, "overlaps_trimmed": result.overlaps,
                "warning_count": len(result.warnings), "warnings": list(result.warnings[:10])}
    return api


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True)
    root = parser.parse_args().root.resolve(strict=True)
    if not root.is_dir() or root == root.parent:
        parser.error("Specify a dedicated work directory.")
    server(root).run(transport="stdio")
