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
    import json
    import os
    import subprocess
    import sys
    from superstorm_psd import inspect_psd

    api = FastMCP("Superstorm PSD")

    @api.tool()
    def inspect_layers(filename: str) -> dict:
        """Read the layer report for a trusted PSD in the selected work folder."""
        source = checked(root, filename, {".psd"})
        if source.stat().st_size > 128 * 1024 * 1024:
            raise ValueError("Maximum PSD size is 128 MiB.")
        return inspect_psd(source)

    @api.tool()
    def create_psd(manifest: str, output: str, variables: dict[str, str] | None = None) -> dict:
        """Create a new PSD and PNG from a local text-and-solid JSON template.
        Use plain filenames and an unused .psd name. See demo/print.json for format.
        """
        template = checked(root, manifest, {".json"})
        if template.stat().st_size > 256 * 1024:
            raise ValueError("Maximum template size is 256 KiB.")
        doc = json.loads(template.read_text(encoding="utf-8-sig"))
        if len(doc["layers"]) > 32:
            raise ValueError("Use at most 32 layers.")
        for layer in doc["layers"]:
            if (layer.get("type") not in {"solid", "text"}
                    or any(c in str(layer.get("font", "")) for c in "/\\:$")
                    or "path" in layer):
                raise ValueError("Use solid and text layers with fixed font names only.")
        destination = checked(root, output, {".psd"}, new=True)
        checked(root, destination.with_suffix(".png").name, {".png"}, new=True)
        # Native library logs must never share the MCP protocol stream.
        worker = (
            "import json, sys; from superstorm_psd import build; "
            "result = build(*json.load(sys.stdin)); "
            "print('SS_RESULT=' + json.dumps(result), flush=True)"
        )
        task = subprocess.run(
            [sys.executable, "-B", "-c", worker], cwd=Path(__file__).resolve().parent,
            input=json.dumps([str(template), str(destination), variables or {}]).encode(),
            capture_output=True, timeout=90,
            env={**os.environ, "TMP": str(root), "TEMP": str(root), "TMPDIR": str(root)},
        )
        if task.returncode or b"SS_RESULT=" not in task.stdout:
            raise ValueError("PSD build failed. Verify the template and layer bounds.")
        info = json.loads(task.stdout.split(b"SS_RESULT=", 1)[1].splitlines()[0])
        return {"written": output, **info}
    return api


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True)
    root = parser.parse_args().root.resolve(strict=True)
    if not root.is_dir() or root == root.parent:
        parser.error("Specify a dedicated work directory.")
    server(root).run(transport="stdio")
