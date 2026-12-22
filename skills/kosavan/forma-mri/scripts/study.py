"""Read classic MR slices. Treat identifiers and free text as private input."""
from collections import defaultdict
from io import BytesIO
from pathlib import Path
import logging
import re
import warnings
import zipfile

import numpy as np
from PIL import Image
import pydicom
from pydicom.errors import InvalidDicomError
from pydicom.uid import MRImageStorage

MAX_ENTRY = 64 * 1024**2
MAX_INPUT = 2 * 1024**3
MAX_PIXELS = 160_000_000


class InvalidStudy(ValueError):
    """Safe explanation suitable for the console."""


def files(source):
    """Read in memory only. Never unpack arbitrary paths supplied by a ZIP."""
    total = 0
    if source.is_file() and zipfile.is_zipfile(source):
        with zipfile.ZipFile(source) as archive:
            for item in archive.infolist():
                if item.is_dir() or Path(item.filename).name.upper() == "DICOMDIR":
                    continue
                total += item.file_size
                if item.file_size > MAX_ENTRY or total > MAX_INPUT:
                    raise InvalidStudy("ZIP too large. Use a smaller MR export.")
                yield archive.read(item)
    else:
        if not source.exists():
            raise InvalidStudy("Input not found.")
        paths = sorted(source.rglob("*")) if source.is_dir() else [source]
        for item in paths:
            if (item.is_symlink() or not item.is_file() or item.name.upper() == "DICOMDIR"
                    or not item.resolve().is_relative_to(source.resolve())):
                continue
            size = item.stat().st_size
            total += size
            if size > MAX_ENTRY or total > MAX_INPUT:
                raise InvalidStudy("Input too large. Select a smaller MR directory.")
            yield item.read_bytes()


def number(value, default=None):
    if value is None:
        return default
    if isinstance(value, pydicom.multival.MultiValue):
        return number(value[0], default) if value else default
    try:
        n = float(value)
        return n if np.isfinite(n) else default
    except (TypeError, ValueError):
        return default


def positive(value):
    v = number(value)
    return round(v, 5) if v and 0.00001 < v < 10000 else None


def geometry(items, ru):
    a = items[0]
    plane = "Без ориентации" if ru else "Unspecified"
    spacing = [positive(v) for v in getattr(a, "PixelSpacing", []) or []]
    spacing = spacing if len(spacing) == 2 and all(spacing) else None
    step = positive(getattr(a, "SpacingBetweenSlices", None))
    valid = False
    # Fall back to the scanner's instance order for scouts and missing geometry.
    items.sort(key=lambda i: number(getattr(i, "InstanceNumber", None), 0))
    try:
        orient = np.asarray([i.ImageOrientationPatient for i in items], dtype=float)
        row, col = orient[0].reshape(2, 3)
        normal = np.cross(row, col)
        if not (np.allclose(orient, orient[0], atol=0.001)
                and np.isclose(np.linalg.norm(normal), 1, atol=0.001)
                and np.isclose(np.linalg.norm(row), 1, atol=0.001)
                and np.isclose(np.linalg.norm(col), 1, atol=0.001)):
            return plane, spacing, None, False
        axis = int(np.argmax(abs(normal)))
        names = (["Сагиттальная", "Фронтальная", "Аксиальная", "Косая"] if ru else
                 ["Sagittal", "Coronal", "Axial", "Oblique"])
        plane = names[axis if abs(normal[axis]) > .9 else 3]
        if len(items) > 1:
            pos = np.asarray([i.ImagePositionPatient for i in items], dtype=float)
            coord = pos @ normal
            order = np.argsort(coord, kind="stable")
            delta = np.diff(coord[order])
            if np.all(np.isfinite(delta)) and np.min(delta) > .001:
                items[:] = [items[j] for j in order]
                step = round(float(np.median(delta)), 3)
                valid = bool(step and spacing and
                             np.allclose(np.diff(pos[order], axis=0), normal * step, atol=.05)
                             and np.allclose([i.PixelSpacing for i in items], spacing, atol=.0001))
                if not valid:
                    step = None
            else:
                step = None
    except (AttributeError, TypeError, ValueError, IndexError):
        pass
    return plane, spacing, step, valid


def sequence(a, ru):
    # Return only literals from a fixed vocabulary, never raw DICOM strings.
    source = str(getattr(a, "SeriesDescription", "")).upper()
    words = set(re.findall(r"[A-Z0-9]+", source))
    name = next((name for name in ("FLAIR", "STIR", "DWI", "ADC", "T1", "T2", "PD")
                 if name in words or name+"W" in words), None)
    if name:
        return name + (" FS" if "FS" in words else "")
    return "МРТ" if ru else "MR"


def load(source, lang):
    # Third-party DICOM warnings may contain private tag values.
    logging.getLogger("pydicom").disabled = True
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        return _load(source, lang)


def _load(source, lang):
    series = defaultdict(list)
    studies, seen = set(), set()
    skipped = 0
    for buf in files(source):
        try:
            a = pydicom.dcmread(BytesIO(buf))
        except InvalidDicomError:
            skipped += 1
            continue
        if getattr(a, "Modality", "") != "MR" or "PixelData" not in a:
            skipped += 1
            continue
        if (getattr(a, "SOPClassUID", None) != MRImageStorage
                or int(getattr(a, "NumberOfFrames", 1)) != 1
                or a.SamplesPerPixel != 1 or a.PhotometricInterpretation not in
                ("MONOCHROME1", "MONOCHROME2") or a.BitsAllocated not in (8, 16)):
            raise InvalidStudy("Only classic single-frame grayscale MR (8 or 16 bit) is supported.")
        if getattr(a, "BurnedInAnnotation", "").strip().upper() == "YES":
            raise InvalidStudy("Burned-in text flag detected. Review and redact pixels before import.")
        if not all(getattr(a, tag, "") for tag in
                   ("StudyInstanceUID", "SeriesInstanceUID", "SOPInstanceUID")):
            raise InvalidStudy("Missing study, series or image identifiers. Re-export as DICOM Part 10.")
        studies.add(a.StudyInstanceUID)
        if len(studies) != 1:
            raise InvalidStudy("Multiple studies detected. Supply a single study per run.")
        if a.SOPInstanceUID in seen:
            skipped += 1
            continue
        seen.add(a.SOPInstanceUID)
        if not (0 < a.Rows <= 4096 and 0 < a.Columns <= 4096):
            raise InvalidStudy("Unsupported frame size.")
        series[a.SeriesInstanceUID].append(a)
    if not series:
        raise InvalidStudy("No supported DICOM Part 10 MR images found in input.")
    groups = sorted(series.values(), key=lambda s:
                    (number(getattr(s[0], "SeriesNumber", None), 0), s[0].SeriesInstanceUID))
    out = {}
    for k, items in enumerate(groups, 1):
        a = items[0]
        if any((b.Rows, b.Columns, b.PhotometricInterpretation) !=
               (a.Rows, a.Columns, a.PhotometricInterpretation) for b in items):
            raise InvalidStudy("Mixed frame layout in one series. Export regular stacks separately.")
        ru = lang == "ru"
        plane, spacing, step, ok = geometry(items, ru)
        meta = dict(name=sequence(a, ru), plane=plane, count=len(items),
                    rows=int(a.Rows), cols=int(a.Columns), spacing=spacing,
                    thick=positive(getattr(a, "SliceThickness", None)), step=step, geometry=ok)
        out[str(k)] = (meta, items)
    return out, skipped


def decode(meta, items):
    """Map rescaled MR intensities into unsigned display buffers with one series window."""
    a = items[0]
    pixels = np.empty((len(items), meta["rows"], meta["cols"]), dtype=np.float32)
    for i, ds in enumerate(items):
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                frame = ds.pixel_array
        except Exception:
            raise InvalidStudy("Cannot decode pixel data. Try an uncompressed DICOM export.") from None
        slope = number(getattr(ds, "RescaleSlope", None), 1)
        intercept = number(getattr(ds, "RescaleIntercept", None), 0)
        pixels[i] = frame.astype(np.float32) * slope + intercept
    if not np.isfinite(pixels).all():
        raise InvalidStudy("Invalid pixel intensity scaling.")
    low, high = float(pixels.min()), float(pixels.max())
    scale = min(1.0, 65535 / max(high - low, 1))
    if (high - low) < 1024 and high != low:
        scale = min(65535 / (high - low), 256)
    # Edge slices may have much narrower windows than the middle of a joint.
    # Keep one stable window when scrolling, ignoring outlier presets.
    windows = [(number(getattr(ds, "WindowWidth", None)), number(getattr(ds, "WindowCenter", None)))
               for ds in items]
    windows = [(w, c) for w, c in windows if w and w > 1 and c is not None]
    if windows:
        width, center = map(float, np.median(windows, axis=0))
    if not windows or np.mean(pixels >= center + width / 2) > .02:
        first, last = np.percentile(pixels, [.1, 99.9])
        if last == first:
            first, last = low, high
        width = max(float(last - first), 1) + 1
        center = (float(first + last) + 1) / 2
    width = (width - 1) * scale + 1
    center = (center - .5 - low) * scale + .5
    pixels -= low
    pixels *= scale
    if a.PhotometricInterpretation == "MONOCHROME1":
        top = (high - low) * scale
        center = top - center + 1
        pixels[:] = top - pixels
    meta.update(ww=width, wc=center)
    return np.rint(pixels).clip(0, 65535).astype("<u2")


def display(array, meta):
    p = (array.astype(np.float32) - meta["wc"] + .5) / (meta["ww"] - 1) + .5
    return Image.fromarray(np.rint(p * 255).clip(0, 255).astype("uint8"))
