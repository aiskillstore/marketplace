"""QR tile geometry and module rendering shared by templates and previews."""
from functools import lru_cache
from math import ceil, sqrt

from PIL import Image, ImageDraw


def qr_matrix(value):
    import qrcode
    code = qrcode.QRCode(border=4, error_correction=qrcode.constants.ERROR_CORRECT_M)
    code.add_data(str(value))
    code.make(fit=True)
    return code.get_matrix()


def corner_inset(side, radius):
    # Distance from a tile edge to the largest square inside its rounded corners.
    return min(side/2, max(0, radius)) * (1 - 1/sqrt(2))


def quiet_padding(side, radius, matrix_size=29):
    # A legacy App uses the exported padding. Its shortest possible symbol is
    # 21 modules, so the default size includes those modules plus the quiet zone.
    inset = corner_inset(side, radius)
    return inset + 4 * (side - 2*inset) / matrix_size


def compact_edge(matrix_size, radius, canvas_width):
    scale = 340 / canvas_width
    # Start at two pixels per module; arrange verifies the actual mobile card.
    pixels = 2 * matrix_size
    while pixels - 2*ceil(corner_inset(pixels, radius*scale)) < 2 * matrix_size:
        pixels += 1
    return ceil(pixels/scale*1000)/1000


def mobile_scan_failures(images, expected, scale):
    """Check full-card exports. Isolate each code only in a multi-code design."""
    try:
        import cv2
    except ImportError:
        return None
    import numpy as np
    decoder = cv2.QRCodeDetector()
    failures = set()
    for image in images:
        gray = np.asarray(image.convert('L'))
        for eid, value, box in expected:
            frame = gray
            if len(expected) > 1:
                l,t,r,b = box
                pad = .15 * max(r-l,b-t)
                frame = gray[max(0,int((t-pad)*scale)):ceil((b+pad)*scale),
                             max(0,int((l-pad)*scale)):ceil((r+pad)*scale)]
            if not any(decoder.detectAndDecode(candidate)[0] == value for candidate in (frame, 255-frame)):
                failures.add(eid)
    return failures


def symbol_image(matrix, module, ink, ground, rounding):
    count = len(matrix)
    bits = Image.new('L', (count, count))
    bits.putdata([255 if bit else 0 for row in matrix for bit in row])
    edge = count * module
    mask = bits.resize((edge, edge), Image.Resampling.NEAREST)
    if rounding:
        # Supersample individual tiles. Neighbouring dark modules keep a solid
        # join, so narrow lines and the finder patterns stay connected.
        @lru_cache(maxsize=16)
        def tile(top, right, bottom, left):
            span = 32
            result = Image.new('L', (span, span))
            d = ImageDraw.Draw(result)
            r = span * rounding / (2 if any((top, right, bottom, left)) else 4)
            d.rounded_rectangle((0, 0, span-1, span-1), radius=r, fill=255)
            for joined, rect in ((top, (0,0,31,15)), (right, (16,0,31,31)),
                                 (bottom, (0,16,31,31)), (left, (0,0,15,31))):
                if joined:
                    d.rectangle(rect, fill=255)
            return result.resize((module, module), Image.Resampling.LANCZOS)
        for y, row in enumerate(matrix):
            for x, bit in enumerate(row):
                if bit:
                    mask.paste(tile(matrix[y-1][x], row[x+1], matrix[y+1][x], row[x-1]),
                               (x*module, y*module))
    if ground[3] == 0:
        image = Image.new('RGBA', mask.size, ink)
        image.putalpha(mask if ink[3] == 255 else mask.point(lambda a: round(a * ink[3] / 255)))
    else:
        image = Image.new('RGBA', mask.size, ground)
        image.paste(ink, mask=mask)
    return image
