"""Build illustrative surfaces from reviewed polygons in one regular stack."""
import base64
import json

import numpy as np
from PIL import Image, ImageDraw

from study import InvalidStudy


def _part(part, meta, spacing):
    from scipy import ndimage as ndi
    from skimage.measure import marching_cubes

    outlines = part["slices"]
    if not isinstance(outlines, dict) or not 2 <= len(outlines) <= meta["count"]:
        raise InvalidStudy("Draw each structure on at least two distinct slices.")
    levels = sorted(map(int, outlines))
    if levels[0] < 1 or levels[-1] > meta["count"]:
        raise InvalidStudy("Outline frame outside the selected series.")
    cols, rows = meta["cols"], meta["rows"]
    # Bound memory by sampling the distance field on a compact physical grid.
    extent = (np.array([levels[-1] - levels[0], rows, cols]) * spacing)
    pitch = max(extent) / 144
    shape = np.maximum(2, np.ceil(extent / pitch).astype(int))
    if np.min(shape[1:]) < 4:
        raise InvalidStudy("Degenerate volume aspect ratio.")
    grid = np.zeros(shape + [1, 0, 0], np.float32)
    delta = extent / shape
    prev = None
    for level in levels:
        poly = np.array(outlines[str(level)], dtype=float)
        if (poly.ndim != 2 or poly.shape[1] != 2 or len(poly) < 3 or
                not np.all((poly >= 0) & (poly < [cols, rows]))):
            raise InvalidStudy("Expected at least three in-frame x, y pairs per outline.")
        image = Image.new("L", (int(shape[2]), int(shape[1])))
        q = poly * np.array([spacing[2], spacing[1]]) / delta[[2, 1]]
        ImageDraw.Draw(image).polygon([tuple(p) for p in q], fill=1)
        mask = np.array(image, dtype=bool)
        if mask.all() or mask.sum() < 3:
            raise InvalidStudy("Outline is too small or covers the entire image.")
        field = (ndi.distance_transform_edt(mask, sampling=delta[1:]) -
                 ndi.distance_transform_edt(~mask, sampling=delta[1:])).astype("f")
        idx = round((level - levels[0]) * spacing[0] / delta[0])
        if prev is not None:
            start, old = prev
            if idx == start:
                raise InvalidStudy("Slices too close for this grid. Use a smaller region.")
            for z in range(start, idx):
                grid[z] = old + (field - old) * ((z - start) / (idx - start))
        grid[idx] = field
        prev = (idx, field)
    field = ndi.gaussian_filter(np.pad(grid, 1, constant_values=-pitch * 2), .65)
    if field.max() <= 0:
        raise InvalidStudy("Contour lost after smoothing. Check its size.")
    for step in (1, 2, 3):
        v, f, _, _ = marching_cubes(field, level=0, step_size=step, allow_degenerate=False)
        if len(v) <= 65535 and len(f) <= 160000:
            break
    else:
        raise InvalidStudy("Too many triangles. Simplify the outlines.")
    xyz = (v - 1) * delta
    xyz[:, 0] += (levels[0] - 1) * spacing[0]
    xyz = xyz[:, ::-1] * [1, -1, -1]
    tri = xyz[f]
    volume = np.einsum("ij,ij->", tri[:, 0], np.cross(tri[:, 1], tri[:, 2]))
    if volume < 0:
        f = f[:, ::-1]
    return xyz, f


def reconstruct(path, series):
    from forma import label
    try:
        import scipy
        import skimage
    except ImportError:
        raise InvalidStudy("Install the optional packages scipy and scikit-image for contours.") from None
    raw = json.loads(path.read_text("utf-8-sig"))
    meta = series.get(str(raw["series"]))
    if not meta or not meta["geometry"]:
        raise InvalidStudy("Contours need a selected regular stack with known spacing.")
    if not 1 <= len(raw["parts"]) <= 32:
        raise InvalidStudy("Supply 1 to 32 structures.")
    spacing = np.array([meta["step"], *meta["spacing"]])
    meshes = [_part(rec, meta, spacing) for rec in raw["parts"]]
    pts = np.concatenate([v for v, _ in meshes])
    center = (pts.min(axis=0) + pts.max(axis=0)) / 2
    scale = 136 / max(np.ptp(pts, axis=0))
    result = {}
    for j, (rec, (v, f)) in enumerate(zip(raw["parts"], meshes)):
        xyz = ((v - center) * scale).astype("<f4")
        kind = rec.get("kind", 0)
        if type(kind) is not int or kind not in range(4):
            raise InvalidStudy("Expected surface kind 0, 1, 2 or 3.")
        target = xyz.mean(axis=0) + [-15, 0, 34]
        anchor = xyz[np.argmin(np.linalg.norm(xyz - target, axis=1))]
        def encode(a):
            return base64.b64encode(a.tobytes()).decode("ascii")
        result[f"part{j}"] = dict(title=label(rec["title"]), kind=kind, point=anchor.tolist(),
                                  p=encode(xyz), i=encode(f.astype("<u2")),
                                  a=encode(np.full(len(v), 240, "u1")))
    return result
