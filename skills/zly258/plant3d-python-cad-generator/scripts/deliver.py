"""Render and verify a Plant 3D six-file component delivery from the repository root."""
import argparse
import ast
import csv
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory



def deliver(path, *, reviewed_script=False):
    if not reviewed_script:
        raise ValueError("Review Python source and dependencies before actual execution")
    from PIL import Image
    path = path.resolve()
    stem = path.stem
    if path.suffix != ".py" or not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*", stem):
        raise ValueError(f"Invalid script name: {path}")
    tree = ast.parse(path.read_text(encoding="utf-8-sig"))
    if not any(isinstance(n, ast.FunctionDef) and n.name == stem for n in tree.body):
        raise ValueError(f"Missing entry {stem}")
    table = path.with_suffix(".csv")
    with table.open(encoding="utf-8-sig", newline="") as stream:
        rows = csv.DictReader(stream)
        fields = rows.fieldnames or []
        if not fields or fields[0] != "PartNumber" or "DataSource" not in fields:
            raise ValueError(f"Expected PartNumber first and DataSource in {table}")
        if not any(any(str(v or "").strip() for v in row.values()) for row in rows):
            raise ValueError(f"Empty table: {table}")

    from plant3d_manifold.catalog.model import inspect_script
    from plant3d_manifold.catalog.preview import open_offscreen_display, close_display, render_custom_script_previews
    from plant3d_manifold.runner.sandbox import run_script_in_sandbox

    job = inspect_script(str(path), auto_generate_sizes=False)
    sizes = job.get("sizes") or []
    if not sizes:
        raise ValueError(f"No usable sizes: {table}")
    params = sizes[len(sizes) // 2]["call"]
    session, entry, shapes = run_script_in_sandbox(str(path), params)
    if entry != stem or not shapes:
        raise ValueError(f"Invalid model: {entry}")
    with TemporaryDirectory(dir=path.parent) as tmp:
        display = open_offscreen_display()
        try:
            paths = render_custom_script_previews(
                display, shapes, tmp, stem, session=session,
                params_meta=job.get("params_meta") or job.get("params"), call_values=params)
        finally:
            close_display(display)
        for size in (32, 64, 200, 640):
            with Image.open(paths[size]) as img:
                img.load()
                mode = "HLR" if size == 640 else "ShadedWithEdges"
                if img.format != "PNG" or img.size != (size, size) or img.info.get("RenderMode") != mode:
                    raise ValueError(f"Wrong render mode or size: {size}")
                if img.convert("L").getextrema()[0] >= 245:
                    raise ValueError(f"Blank preview: {size}")
                if size == 640 and int(img.info.get("DimensionCount", 0)) < 1:
                    raise ValueError("No HLR parameter dimensions")
        for image in paths.values():
            Path(image).replace(path.parent / Path(image).name)
    print(path.name, table.name, *(Path(p).name for p in paths.values()))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reviewed-script", action="store_true", help="Operator reviewed source and dependencies")
    parser.add_argument("scripts", nargs="+", type=Path)
    args = parser.parse_args(argv)
    if not args.reviewed_script:
        parser.error("Input Python is executable; review source/dependencies before confirming")
    excluded = {Path.cwd().resolve(), *(path.resolve().parent for path in args.scripts)}
    sys.path[:] = [p for p in sys.path if Path(p or ".").resolve() not in excluded]
    root = Path(__file__).resolve().parents[3]
    if (root / "P3dPyPad.sln").is_file() and (root / "plant3d_manifold" / "__init__.py").is_file():
        sys.path.insert(0, str(root))
    for path in args.scripts:
        deliver(path, reviewed_script=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
