"""Rebuild the bundled Japanese fallback from the repository's OFL Noto Sans JP."""
import shutil
from pathlib import Path

from card_text import FONT_FILES, FONTS
from fontTools import subset
from fontTools.ttLib import TTFont


def main():
    project = Path(__file__).resolve().parents[4]
    source = project / 'store_assets/media/font-catalog/noto-sans-jp'
    font = TTFont(source / 'noto-sans-jp-regular.ttf', recalcTimestamp=False)
    primary = set.intersection(*(set(TTFont(FONTS / file).getBestCmap()) for file in FONT_FILES.values()))
    codes = (set(font.getBestCmap()) - primary) | set(range(0x20, 0x7F)) | set(range(0x300, 0x370))
    options = subset.Options()
    options.name_IDs = ['*']
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=codes)
    subsetter.subset(font)
    family = 'Kiraify JP Fallback'
    names = {1: family, 3: 'KiraifyJPFallback-1.0', 4: family, 6: 'KiraifyJPFallback', 16: family}
    for record in font['name'].names:
        if record.nameID in names:
            record.string = names[record.nameID]
    font.save(FONTS / 'kiraify-jp-fallback.ttf')
    shutil.copyfile(source / 'OFL.txt', FONTS / 'kiraify-jp-fallback-OFL.txt')


if __name__ == '__main__':
    main()
