"""Color-block silhouette for transparent character artwork (Pillow and NumPy)."""

from math import ceil, floor

import numpy as np
from PIL import Image, ImageOps

DEFAULT_DETAIL = 50
MAX_EDGE = 1600
SHADOW_INK = (38, 57, 83)


class CutoutRequired(ValueError):
    pass


def portrait_effect_style(source, detail=DEFAULT_DETAIL):
    return {"source": source, "mode": "blocks", "detail": detail,
            "color": int.from_bytes(bytes((255, *SHADOW_INK)), "big")}


def portrait_source(source):
    if getattr(source, "n_frames", 1) != 1 or source.width * source.height > 12_000_000:
        raise ValueError("仅支持 1200 万像素以内的静态图片。")
    # Resize premultiplied alpha to keep hidden RGB out of the matte.
    im = ImageOps.exif_transpose(source).convert("RGBA")
    if max(im.size) > MAX_EDGE:
        im.thumbnail((MAX_EDGE, MAX_EDGE), Image.Resampling.LANCZOS)
    return im


def _components(rgb):
    r, g, b = rgb.astype(np.int32, copy=False).T
    return np.column_stack((r + 2 * g + b, r - g, r + g - 2 * b))


def _distance(points, center):
    light, red_green, yellow_blue = (points - center).T
    return light**2 + 6 * red_green**2 + 2 * yellow_blue**2


def _nearest(points, colors):
    labels = np.zeros(len(points), dtype=np.uint8)
    best = _distance(points, colors[0])
    for index, color in enumerate(colors[1:], start=1):
        distance = _distance(points, color)
        labels[distance < best] = index
        np.minimum(best, distance, out=best)
    return labels


def _palette(pixels, count):
    sample = pixels[::max(1, len(pixels) // 32000)]
    core = sample[sample[:, 3] >= 232]
    if not len(core):
        core = sample[sample[:, 3] >= 33]
    if not len(core):
        return np.zeros((1, 3), dtype=np.uint8)
    bins = (core[:, :3].astype(np.int32) >> 3) @ [1024, 32, 1]
    bins, first, inverse = np.unique(bins, return_index=True, return_inverse=True)
    weights = np.bincount(inverse, weights=core[:, 3])
    order = np.lexsort((first, -weights))
    bins, weights = bins[order], weights[order]
    rgb = np.column_stack((bins >> 10, (bins >> 5) & 31, bins & 31)) * 8 + 4
    points = _components(rgb)
    centers = [rgb[0]]
    influence = np.sqrt(weights)
    closest = _distance(points, points[0])
    for _ in range(1, min(count, len(rgb))):
        score = closest * influence
        index = int(score.argmax())
        if score[index] == 0:
            break
        centers.append(rgb[index])
        np.minimum(closest, _distance(points, points[index]), out=closest)
    centers = np.array(centers)
    for _ in range(4):
        groups = _nearest(points, _components(centers))
        totals = np.bincount(groups, weights=weights, minlength=len(centers))
        present = totals > 0
        for channel in range(3):
            sums = np.bincount(groups, weights=rgb[:, channel] * weights, minlength=len(centers))
            centers[present, channel] = sums[present] // totals[present]
    order = np.argsort((centers @ [1, 2, 1]) // 4, kind="stable")
    return centers[order].astype(np.uint8)


def _stabilize(pixels, raw, width, height, detail, count):
    step = max(1, floor(max(width, height) / 750 + .5))
    if count == 1 or width <= 2 * step or height <= 2 * step:
        return raw.copy()
    grid = raw.reshape(height, width)
    inner = grid[step:-step, step:-step]
    alpha = pixels[:, 3].reshape(height, width)
    y, x = np.nonzero(
        (alpha[step:-step, step:-step] >= 232)
        & ((inner != grid[:-2 * step, step:-step]) | (inner != grid[2 * step:, step:-step])
           | (inner != grid[step:-step, :-2 * step]) | (inner != grid[step:-step, 2 * step:]))
    )
    candidates = (y + step) * width + x + step
    result = raw.copy()
    limit = 16 * (23 - detail * .13) ** 2
    for start in range(0, len(candidates), 65536):
        indices = candidates[start:start + 65536]
        points = _components(pixels[indices, :3])
        votes = np.zeros(len(indices), dtype=np.uint64)
        for dy in (-step, 0, step):
            for dx in (-step, 0, step):
                neighbors = indices + dy * width + dx
                nearby = ((pixels[neighbors, 3] >= 232)
                          & (_distance(points, _components(pixels[neighbors, :3])) <= limit))
                # Four bits per label fit the nine votes without carry.
                votes += nearby.astype(np.uint64) << (raw[neighbors].astype(np.uint64) * 4)
        own = (votes >> (raw[indices].astype(np.uint64) * 4)) & 15
        for label in range(count):
            support = (votes >> (4 * label)) & 15
            changed = (support >= 5) & (support >= own + 3)
            result[indices[changed]] = label
    return result


def _resolve_fringe(alpha, labels, width, height):
    # Use the same two chamfer passes as the editor, visiting only soft pixels.
    opaque = alpha >= 232
    if not opaque.any():
        return
    maximum = min(9, max(4, floor(max(width, height) / 200 + .5))) * 2
    y, x = np.nonzero(((alpha > 0) & ~opaque).reshape(height, width))
    if not len(y):
        return
    # Border padding keeps neighbor offsets identical for every pixel.
    stride = width + 2
    fringe = ((y + 1) * stride + x + 1).tolist()
    seeds = np.full((height + 2, stride), maximum + 1, dtype=np.uint8)
    seeds[1:-1, 1:-1][opaque.reshape(height, width)] = 0
    distance = bytearray(seeds.tobytes())
    values = bytearray(np.pad(labels.reshape(height, width), 1).tobytes())
    for direction, indices in ((1, fringe), (-1, reversed(fringe))):
        row = -direction * stride
        neighbors = ((-direction, 2), (row, 2), (row - 1, 3), (row + 1, 3))
        for i in indices:
            best = distance[i]
            nearest = i
            for offset, cost in neighbors:
                neighbor = i + offset
                candidate = distance[neighbor] + cost
                if candidate < best:
                    best, nearest = candidate, neighbor
            distance[i] = best
            values[i] = values[nearest]
    labels[:] = np.frombuffer(values, dtype=np.uint8).reshape(height + 2, stride)[1:-1, 1:-1].ravel()


def _ink(colors):
    shadow = colors[0].astype(np.int32)
    ink = np.array(SHADOW_INK)
    if len(colors) == 1:
        return ink
    light, following = (colors[:2].astype(np.int32) @ [1, 2, 1]) // 4
    ink_light = (ink @ [1, 2, 1]) // 4
    desired = min(min(light + 16, max(light, following - 18)), max(ink_light, 0, light - 42))
    tinted = (ink * desired / max(1, ink_light) if desired <= ink_light
              else ink + (255 - ink) * (desired - ink_light) / (255 - ink_light))
    return np.floor(.66 * tinted + .34 * shadow + .5).astype(np.uint8)


def color_blocks(im, detail=DEFAULT_DETAIL):
    """Preserve the matte and source dimensions. The caller supplies a bounded RGBA image."""
    if type(detail) is not int or not 0 <= detail <= 100:
        raise ValueError("色块层次须为 0–100 的整数。")
    width, height = im.size
    pixels = np.asarray(im).reshape(-1, 4)
    alpha = pixels[:, 3]
    needed = max(1, ceil(len(alpha) * .002))
    if np.count_nonzero(alpha > 32) < needed:
        raise ValueError("图像中没有可用的人物前景。")
    if np.count_nonzero(alpha < 32) < needed:
        raise CutoutRequired("请先抠图，再生成分色剪影。")
    colors = _palette(pixels, 5 + floor(detail / 23 + .5))
    raw = np.zeros(len(alpha), dtype=np.uint8)
    visible = np.flatnonzero(alpha)
    points = _components(colors)
    for start in range(0, len(visible), 65536):
        indices = visible[start:start + 65536]
        raw[indices] = _nearest(_components(pixels[indices, :3]), points)
    labels = _stabilize(pixels, raw, width, height, detail, len(colors))
    _resolve_fringe(alpha, labels, width, height)
    colors[0] = _ink(colors)
    output = np.zeros_like(pixels)
    output[visible, :3] = colors[labels[visible]]
    output[:, 3] = alpha
    return Image.fromarray(output.reshape(height, width, 4))
