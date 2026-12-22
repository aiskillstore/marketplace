"""Reusable two-sided compositions for a single registered cutout."""
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory

import print_motifs
import sketchbook
from card_layers import export_layers
from card_materials import app_print_effect, source_image, treat
from card_studio import ROOT, asset_path, read_json, render, resolve, write_json
from card_text import TEXT_LAYOUT_SCALE, metrics_for
from PIL import Image, ImageOps

CATALOG = ROOT/'grammar/print-layouts.json'
SHORT = 340 * 53.98 / 85.60


def color(value):
    return int('ff'+value[1:], 16)


class Card:
    def __init__(self, root, style, spec, profile, character, wordmark):
        self.root, self.spec, self.profile = root, spec, profile
        self.character, self.word = character, wordmark
        self.ink, self.paper, self.accent = (spec[key] for key in ('ink', 'paper', 'accent'))
        self.contact = next((key for key in ('email', 'website', 'phone', 'socialLinks[0].identifier')
                             if resolve({'binding': key}, profile)), None)
        self.design = dict(version='json_card_v1', renderer='json_card_scene', templateId=style,
                           variables=dict(aiCustom=True, showQr=False))
        self.plan, self.rules, self.assets = {}, {}, []

    def face(self, side, ground):
        self.side = side
        self.rules[side] = {'regions': {}}
        self.plan[side] = {}
        self.w, self.h = (340, SHORT) if self.spec['orientation'] == 'landscape' else (SHORT, 340)
        self.elements = []
        self.design[side] = dict(canvasWidth=self.w, canvasHeight=self.h,
                                 backgroundColor=color(ground), elements=self.elements)

    def add(self, key, kind, box, style, **kw):
        x,y,w,h = box
        self.elements.append(dict(id=key, type=kind, x=x, y=y, w=w, h=h, style=style,
                                  zIndex=len(self.elements), **kw))

    def rect(self, key, box, ink, rotation=0):
        self.add(key, 'shape', box, dict(color=color(ink)), rotation=rotation)

    def circle(self, key, x, y, radius, ink):
        self.add(key, 'circle', (x-radius, y-radius, 2*radius, 2*radius), dict(color=color(ink)))

    def star(self, key, x, y, radius, points, ink, ratio=.52):
        self.add(key, 'polygon', (x-radius, y-radius, radius*2, radius*2),
                 dict(color=color(ink), sides=points, isStar=True, starRatio=ratio))

    def text(self, key, value, x, y, width, size, ink, weight=600, spacing=0, align='left', serif=False, *, family=None):
        # Literal lettering (including @handles) must never bind to a profile field.
        binding = value[1:] if key in ('owner', 'role', 'description', 'contact') and value.startswith('@') else None
        if binding:
            value = resolve({'binding': binding}, self.profile)
        if not value:
            return
        style = dict(color=color(ink), fontWeight=weight, letterSpacing=spacing, align=align,
                     fontFamily=family or ('Noto Serif SC' if serif else 'Noto Sans SC'),
                     maxLines=1, height=1.14)
        for half in range(round(size*2), 11, -1):
            style['fontSize'] = half/2
            if metrics_for(style, TEXT_LAYOUT_SCALE).width(str(value)) <= (width-.5)*TEXT_LAYOUT_SCALE:
                break
        else:
            raise ValueError(f'{self.side}.{key}: text too long for this print layout')
        args = {'binding': binding} if binding else {'fallback': value}
        self.add(key, 'text', (x,y,width,round(style['fontSize']*1.24, 2)), style, **args)

    def centered(self, key, value, y, size, ink, weight=600, spacing=0, serif=False, margin=17):
        self.text(key, value, margin, y, self.w-2*margin, size, ink, weight, spacing, 'center', serif)

    def contact_line(self, x, y, width, size, ink, align='left'):
        if self.contact:
            self.text('contact', '@'+self.contact, x,y,width,size,ink,600,0,align)

    def image(self, key, image, box, *, depth=0, circle=False, recipe):
        template = self.design['templateId']
        prefix = f'{template}-' if template in sketchbook.LAYOUTS else ''
        path = f'assets/{prefix}{self.side}-{key}.png'
        image.save(self.root/path)
        self.assets.append(dict(file=path, face=self.side, element=key, recipe=recipe))
        self.add(key, 'image', box, dict(shape='circle' if circle else 'rect',
                 fit='contain' if recipe.get('fit') == 'contain' else 'cover',
                 transparentBackground=True), fallback=path)
        if depth:
            self.plan[self.side][key] = depth

    def ornament(self, key, box):
        art = getattr(print_motifs, key)(self.ink, self.paper, self.accent)
        self.image(key, art, box, recipe={'ornament': key})
        # This is a programmatic, text-free ornament, not the subject.
        self.rules[self.side]['regions'][key] = []

    def art(self, source, box, *, depth=0, circle=False, effect=None, key='hero', fit='cover',
            ink=None, paper=None, pitch=6, stroke=6, mirror=False):
        image, meta = source
        effect = effect or self.spec[self.side]
        # Generate small-area print screens at higher resolution than the input crop.
        scale = 3 if effect in ('halftone','engraving') and max(image.size) <= 480 else 1
        if scale > 1:
            image = image.resize((image.width*scale, image.height*scale), Image.Resampling.LANCZOS)
        options = dict(ink=ink or self.ink, paper=paper or self.paper, pitch=pitch*scale, stroke=stroke)
        tile = treat(image, effect, **options)
        if mirror:
            tile = ImageOps.mirror(tile)
        self.image(key, tile, box, circle=circle, depth=depth,
                   recipe=dict(source=meta['file'], crop=meta['crop'], effect=effect, fit=fit,
                               scale=scale, mirror=mirror, **options))


def priority_mail(c, whole, portrait, detail):
    ink, paper, red = c.ink, c.paper, c.accent
    c.face('front', red)
    c.rect('label', (-42,-42,187,294), paper, 7)
    for i in range(3):
        c.rect(f'wing-{i}', (236,85+i*31,140,18), ink, -26)
    c.rect('flag', (16,15,108,14), ink)
    c.text('service','PRIORITY MAIL',21,16,96,8.5,paper,900,1.15)
    c.text('wordmark', c.word, 15,36,116,30,ink,900,.15)
    c.text('character',c.character,16,72,114,24,ink,900,1.7)
    c.rect('rule', (17,109,108,1.4), ink)
    c.text('owner','@name',16,119,100,19,ink,900,.5)
    c.text('role','@title',17,147,100,8.8,ink,550,.3)
    for n in range(9):
        c.rect(f'stripe-{n}',(20+n*9,181,5,15),ink,30)
    c.art(portrait,(137,6,244,232),depth=c.spec['depth'],stroke=6)
    c.face('back',paper)
    c.rect('stub',(222,0,118,215),red)
    for i in range(26):
        c.rect(f'tear-{i}',(221.5,4+8*i,1.1,4.8),ink)
    c.circle('notch-top',222,0,6,ink)
    c.circle('notch-bottom',222,SHORT,6,ink)
    c.text('service','PRIORITY MAIL',18,15,166,11,ink,900,1.6)
    c.rect('rule',(18,37,185,1.4),ink)
    c.text('owner','@name',17,49,177,30,ink,900,1)
    c.text('description','@description',18,94,186,10,ink,500)
    c.rect('lower-rule',(18,127,185,.6),ink)
    if c.contact:
        c.text('contact-label','DELIVER TO',18,143,160,8,ink,800,1.25)
    c.contact_line(18,162,189,15,ink)
    c.text('stub-id',c.word,233,147,96,14,ink,900,.5,'center')
    c.text('stub-name',c.character,234,170,94,10,ink,700,2,'center')
    c.ornament('stamp',(231,18,100,118))
    c.art(detail or portrait,(240,29,82,82),circle=True,depth=.24)


def star_atlas(c, whole, portrait, detail):
    navy, paper, cyan = c.ink, c.paper, c.accent
    c.face('front',navy)
    c.ornament('orbits',(2,45,210,248))
    c.centered('wordmark',c.word,12,30,paper,600,2.8,True)
    c.centered('character',c.character,49,10,cyan,500,4,True)
    c.centered('owner','@name',294,16,paper,650,2.3,True)
    c.centered('role','@title',317,7.2,cyan,500,1.7)
    hero = (58,69,109,216)
    pad = 4 * min(hero[2]/whole[0].width, hero[3]/whole[0].height)
    c.art(whole,(58-pad,69-pad,109+pad*2,216+pad*2),effect='contour',key='rim',ink=cyan,
          stroke=3,depth=c.spec['depth'],fit='contain')
    c.art(whole,hero,depth=c.spec['depth'],fit='contain')
    c.face('back',navy)
    c.ornament('orbits',(40,27,134,158))
    c.centered('series','STELLAR ATLAS',15,7.8,cyan,600,1.7)
    c.centered('owner','@name',191,24,paper,600,2,True)
    c.centered('role','@title',226,9,cyan,500,1.4)
    c.centered('description','@description',248,9.2,paper,500,.25,True)
    c.rect('line-left',(30,282,66,.4),cyan)
    c.rect('line-right',(118,282,66,.4),cyan)
    c.star('star',107,282,5,4,cyan,.24)
    c.contact_line(19,298,176,12,paper,'center')
    if detail:
        c.star('axis',107,106,8,4,paper,.22)
        for key, x in (('left',52),('right',117)):
            c.art(detail,(x,69,45,74),key=key,depth=.3,ink=paper,fit='contain',mirror=key=='left')
    else:
        c.circle('moon',107,106,47,cyan)
        c.art(portrait,(61,60,92,92),circle=True,depth=.16)


def screen_zine(c, whole, portrait, detail):
    ink, lime, violet = c.ink, c.paper, c.accent
    c.face('front',lime)
    c.rect('block',(-22,-32,217,300),violet,-9)
    c.ornament('screen',(0,0,210,216))
    c.star('flash',185,97,54,11,lime,.52)
    c.text('wordmark',c.word,224,19,100,17,ink,900,.4,'right')
    c.text('character',c.character,221,43,103,37,ink,900,-.3,'right')
    c.rect('ink-line',(226,96,97,3),ink)
    c.text('owner','@name',219,129,104,23,ink,900,1,'right')
    c.text('role','@title',220,163,103,9,ink,600,.6,'right')
    c.text('edition','SCREEN PRINT',217,190,106,7,ink,900,1.65,'right')
    c.art(portrait,(-15,-8,225,242),depth=c.spec['depth'],effect='silhouette',ink='#FF5086',key='offset')
    c.art(portrait,(-21,-10,225,242),depth=c.spec['depth'],pitch=5)
    c.face('back',ink)
    c.rect('rail',(0,0,340,76),violet)
    c.text('wordmark',c.word,16,12,168,36,ink,900,-.3)
    c.text('edition','SCREEN PRINT',18,55,166,8,ink,800,2)
    c.text('owner','@name',16,95,142,26,lime,900,1.5)
    c.text('role','@title',18,135,120,10,lime,600,.8)
    c.text('description','@description',18,171,171,9.5,lime,500)
    c.contact_line(185,171,136,11,lime,'right')
    c.rect('rule',(17,158,306,1),lime)
    c.star('flash',272,111,36,10,lime,.57)
    c.star('star',272,111,19,4,ink,.23)
    c.art(detail or portrait,(191,-3,152,79),depth=.12,paper=violet)


def bookplate(c, whole, portrait, detail):
    wine, paper, rose = c.ink, c.paper, c.accent
    c.face('front',paper)
    c.ornament('rose_frame',(0,0,SHORT,340))
    c.ornament('rosette',(17,62,180,180))
    c.centered('series','EX LIBRIS',25,9,wine,600,2.4,True,49)
    c.centered('character',c.character,41,16,wine,600,3,True,42)
    c.centered('wordmark',c.word,243,24,wine,600,1.45,True)
    c.centered('owner','@name',279,13,wine,600,2,True,43)
    c.centered('role','@title',304,7.4,wine,550,1.2,True,52)
    c.circle('blush',107,152,67,rose)
    c.art(portrait,(41,86,132,132),circle=True,depth=c.spec['depth'],pitch=4)
    c.face('back',paper)
    c.ornament('rose_frame',(0,0,SHORT,340))
    c.centered('series','EX LIBRIS',25,9,wine,600,2.4,True,49)
    c.circle('stamp',107,93,39,rose)
    c.centered('owner','@name',152,24,wine,600,2,True)
    c.centered('role','@title',190,10,wine,500,1.55,True)
    c.centered('description','@description',218,9.4,wine,500,.1,True)
    c.rect('rule',(38,249,138,.5),wine)
    c.star('gem',107,249,4,4,wine,.5)
    c.contact_line(30,266,154,11.5,wine,'center')
    c.centered('mark',c.word,299,8.5,wine,650,1.2,True,48)
    c.art(portrait,(71,57,72,72),circle=True,depth=.16)


LAYOUTS = {fn.__name__: fn for fn in (priority_mail, star_atlas, screen_zine, bookplate)}
LAYOUTS.update(sketchbook.LAYOUTS)


def run_command(args):
    spec = read_json(CATALOG)[args.style]
    dest, source = Path(args.out).resolve(), Path(args.profile).resolve()
    if dest.exists():
        raise ValueError('Use a new print-card output folder')
    profile = read_json(source)
    if not isinstance(profile.get('name'), str) or not profile['name'].strip():
        raise ValueError('Set profile.name to the cardholder name')
    if not args.character_name.strip() or not args.wordmark.strip():
        raise ValueError('Set both character name and wordmark')
    path = asset_path(profile.get('frontImageUrl'), source.parent, profile)
    whole = source_image(path)
    if whole[0].getchannel('A').getextrema()[0] >= 32:
        raise ValueError('Use a transparent character cutout for the print layouts')
    x,y,r,b = whole[1]['crop']
    portrait = source_image(path, args.portrait_box or (x,y,r,min(b, y+r-x)))
    detail = source_image(path, args.detail_box) if args.detail_box else None
    dest.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=dest.parent) as temp:
        folder = Path(temp)/'draft'
        (folder/'assets').mkdir(parents=True)
        c = Card(folder, args.style, spec, profile, args.character_name, args.wordmark)
        LAYOUTS[args.style](c, whole, portrait, detail)
        used = {e['binding'] for side in c.plan for e in c.design[side]['elements'] if e.get('binding')}
        fields = {key: profile[key] for key in profile if key in used}
        unused = sorted(set(profile)-used-{'frontImageUrl','assetMap','socialLinks'})
        links = profile.get('socialLinks') or []
        if 'socialLinks[0].identifier' in used:
            fields['socialLinks'] = [{'identifier': links[0]['identifier']}]
            unused.extend(f'socialLinks[{i}]' for i in range(1, len(links)))
        elif links:
            unused.append('socialLinks')
        for filename, data in [('design',c.design),('profile',fields),('layers',c.plan),('rules',c.rules)]:
            write_json(folder/f'{filename}.json', data)
        for width in (1360,340):
            target = folder/'output'/str(width)
            report = render(folder/'design.json',target,fields,width,rules=c.rules,strict=True)
            item = report['items'][0]
            if not report['ok']:
                raise ValueError(f"{width}px: {item['layoutReview']['findings']}")
            item['files'] = {k:Path(v).relative_to(folder).as_posix() for k,v in item['files'].items()}
            write_json(target/'render-report.json',report)
        export_layers(folder/'design.json',folder/'v2',fields,c.plan)
        if args.style in sketchbook.LAYOUTS:
            # Native App profiles replace both heroes through the same source. The
            # portable design retains baked crops for renderers without printEffect.
            app = deepcopy(c.design)
            for side in ('front', 'back'):
                hero, = (e for e in app[side]['elements'] if e['id'] == 'hero')
                hero['binding'] = 'frontImageUrl'
                hero['style']['printEffect'] = app_print_effect(spec, side, hero['fallback'])
            write_json(folder/'app-design.json', app)
        manifest = dict(mode='print-card', layout=args.style, sourceImages=[whole[1]], generatedAssets=c.assets,
                        appPrintEffects={side: app_print_effect(spec, side) for side in ('front', 'back')},
                        character=args.character_name, wordmark=args.wordmark, unusedFields=unused,
                        inferred=[], uncertainFields=[], validation='passed', renderer='pillow-portable',
                        visualReview='not_run', sourceCredit=args.credit)
        write_json(folder/'manifest.json',manifest)
        folder.rename(dest)
    return dict(ok=True, output=str(dest), layout=args.style, unusedFields=unused)


def proof_sheet(args):
    """Compare the actual V2 zero-tilt fronts and backs, keeping each pair together."""
    from card_text import font_for
    from PIL import ImageDraw
    target = Path(args.out)
    if target.suffix.lower() != '.png' or target.exists():
        raise ValueError('Choose a new .png path for the comparison')
    specs = read_json(CATALOG)
    rows = []
    for index, folder in enumerate(map(Path, args.folders), 1):
        item = read_json(folder/'manifest.json')
        if item.get('mode') != 'print-card' or item.get('layout') not in specs:
            raise ValueError('Use print-card output directories')
        spec = specs[item['layout']]
        portrait = spec['orientation'] == 'portrait'
        if not portrait or not rows or rows[-1][0] != 340 or len(rows[-1][1]) == 2:
            rows.append((340 if portrait else 694, []))
        rows[-1][1].append((folder, spec, item['character'], index))
    # Two landscape faces or four portrait faces per row, with 28 px gutters.
    height = 106 + sum(95 + round(w*340/SHORT if w==340 else w*SHORT/340) for w, _ in rows)
    sheet = Image.new('RGB', (1512, height), '#EFEFEA')
    draw = ImageDraw.Draw(sheet)

    def label(x, y, value, size, weight, color, width):
        font = font_for(dict(fontSize=size, fontWeight=weight), 1)
        if draw.textlength(value, font=font) > width:
            raise ValueError('Shorten the sheet title or character name')
        draw.text((x,y),value,font=font,fill=color,anchor='lm')

    label(48,50,args.title,36,800,'#1F242A',1030)
    label(1134,52,'KIRAIFY    /    PRINT STUDIES',21,650,'#555F66',330)
    draw.line((48,92,1464,92),fill='#9DA4A2',width=2)
    y = 100
    for width, group in rows:
        h = round(width*340/SHORT if width==340 else width*SHORT/340)
        for col, (folder, spec, char, index) in enumerate(group):
            x = 48 + 722*col
            label(x,y+34,f"{index:02d}    {spec['name']}    /    {char}",24,700,'#272D35',510)
            label(x+2*width-97,y+34,'正面  +  背面',19,500,'#626A72',140)
            for face, side in enumerate(('front','back')):
                with Image.open(folder/'v2'/f'{side}.png') as art:
                    tile = art.convert('RGBA').resize((width,h), Image.Resampling.LANCZOS)
                    sheet.paste(tile,(x+(width+28)*face,y+67),tile.getchannel('A'))
        y += h+95
    target.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(target)
    return dict(ok=True, out=str(target), cards=len(args.folders))
