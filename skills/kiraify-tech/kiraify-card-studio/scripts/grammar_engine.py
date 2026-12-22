"""Compile a composable design grammar and local profile into a portable card."""
from pathlib import Path
from tempfile import TemporaryDirectory

from card_studio import ROOT, asset_path, read_json, render, resolve, rgba, write_json

GRAMMAR = ROOT / 'grammar'
TEXT_FIELDS = ('name', 'title', 'company', 'description', 'phone', 'email', 'website', 'address')


def add_commands(sub):
    listing = sub.add_parser('grammars', help='list design grammars and their reusable modules')
    listing.add_argument('--style', help='show a complete editable grammar recipe')
    build = sub.add_parser('compose', help='solve a design grammar and render an editable two-sided card')
    source = build.add_mutually_exclusive_group()
    source.add_argument('--style', help='built-in style ID')
    source.add_argument('--grammar', help='custom grammar JSON')
    build.add_argument('--profile', required=True)
    build.add_argument('--out', required=True, help='new output directory')
    build.add_argument('--orientation', choices=('landscape', 'portrait'), default='landscape')
    build.add_argument('--composition', help='pin a front strategy from this grammar')
    build.add_argument('--typography')
    build.add_argument('--back-layout')
    build.add_argument('--density', choices=('sparse', 'medium', 'rich'), default='medium')
    build.add_argument('--palette', default='auto')
    build.add_argument('--character-name', help='character lettering, independently of the cardholder name')
    build.add_argument('--partner', help='second subject image, relative to profile.json')
    build.add_argument('--subject-scale', type=float, default=1)
    build.add_argument('--subject-anchor', choices=('auto', 'bottom', 'frame'), default='auto',
                       help='choose cut-edge detection, card-bottom placement, or the composition frame')
    build.add_argument('--reject-source-cuts', action='store_true',
                       help='reject transparent front subjects with evidence of cropping in their source images')
    build.add_argument('--qr', action='store_true')


def load_style(style_id):
    path = GRAMMAR / 'styles' / f'{style_id}.json'
    if path not in (GRAMMAR / 'styles').glob('*.json'):
        raise ValueError(f'Unknown grammar {style_id}. Run grammars to list styles.')
    return read_json(path)


def check_grammar(recipe, modules, primitives):
    from jsonschema import Draft202012Validator
    errors = sorted(Draft202012Validator(read_json(GRAMMAR / 'schema.json')).iter_errors(recipe),
                    key=lambda err: err.json_path)
    if errors:
        raise ValueError('Invalid design grammar: ' + ', '.join(f'{e.json_path}: {e.message}' for e in errors))
    decor = recipe['decoration']
    marks = [decor['motif'], *decor['optional']]
    references = [(recipe['composition'], modules['compositions']), ([recipe['typography']], modules['typography']),
                  ([recipe['material']], modules['material']), ([recipe['content']['backLayout']], modules['backLayouts']),
                  (marks, primitives), (decor.get('parameters', {}), marks)]
    for keys, library in references:
        unknown = set(keys)-set(library)
        if unknown:
            raise ValueError(f'Unknown grammar reference: {sorted(unknown)}')
    for key, overrides in decor.get('parameters', {}).items():
        if 'count' in overrides and not any('repeat' in layer for layer in primitives[key]['layers']):
            raise ValueError(f'{key}: count requires a repeating primitive')


def text_fields(profile, character):
    if not isinstance(profile, dict) or not isinstance(profile.get('name'), str) or not profile['name'].strip():
        raise ValueError('profile.name must be non-empty text')
    values = []
    for key in (*TEXT_FIELDS, 'qrValue', 'shareUrl', 'frontImageUrl', 'avatar', 'backImageUrl'):
        v = profile.get(key)
        if v is not None and not isinstance(v, str):
            raise ValueError(f'profile.{key} must be text')
        if key in TEXT_FIELDS and v and v.strip():
            values.append((key, v))
    if character and character != profile['name']:
        values.insert(1, ('character', character))
    links = profile.get('socialLinks', [])
    if not isinstance(links, list) or any(not isinstance(link, dict) for link in links):
        raise ValueError('profile.socialLinks must be a list of objects')
    for i, link in enumerate(links):
        for key in ('displayName', 'identifier', 'url'):
            value = link.get(key)
            if value is not None and not isinstance(value, str):
                raise ValueError(f'socialLinks[{i}].{key} must be text')
            if value and value.strip():
                values.append((f'socialLinks[{i}].{key}', value))
    return values


def collect_art(profile, partner, source_dir, stage, *, reject_source_cuts=False):
    from card_subject import alpha_footprint, analyze, source_framing
    from PIL import Image, ImageOps
    primary = 'frontImageUrl' if profile.get('frontImageUrl') else 'avatar'
    reverse = 'avatar' if primary == 'frontImageUrl' and profile.get('avatar') != profile.get(primary) else None
    if profile.get('backImageUrl'):
        reverse = 'backImageUrl'
    entries = [('hero', primary, profile.get(primary)), ('partner', None, partner),
               ('reverse', reverse, profile.get(reverse))]
    results = {}
    for role, binding, raw in entries:
        if not raw:
            continue
        source = asset_path(raw, source_dir, profile)
        if not source.is_file():
            raise ValueError(f'{role}: missing image {source}')
        rel = f'assets/{role}.png'
        target = stage / rel
        target.parent.mkdir(exist_ok=True)
        with Image.open(source) as original:
            im = ImageOps.exif_transpose(original).convert('RGBA')
        alpha = im.getchannel('A')
        visible, bottom_cut = alpha_footprint(alpha)
        if not visible:
            raise ValueError(f'{role}: image has no visible subject')
        im.crop(visible).save(target)
        analysis = analyze(target)
        if analysis['method'] == 'transparent':
            raise ValueError(f'{role}: image has no visible subject')
        framing = source_framing(alpha, visible, bottom_cut)
        cuts = framing['probableCutEdges']
        if reject_source_cuts and role in ('hero', 'partner') and cuts:
            raise ValueError(f'{role}: {source.name} may already be cropped at {", ".join(cuts)}; '
                             'use a complete illustration')
        results[role] = {'role': role, 'analysis': analysis, 'sourceSize': im.size, 'alphaCrop': visible,
                         'sourceFile': source.name, 'sourceFraming': framing,
                         'bottomCut': bottom_cut and analysis['method'] == 'alpha',
                         'source': {'fallback': rel, **({'binding': binding} if binding else {})}}
        if binding:
            profile[binding] = rel
    # Every emitted image binding now points into this result directory.
    profile.pop('assetMap', None)
    return results


def blend_color(base, rgb, amount):
    if rgb is None:
        return base
    channels = [round(a+(b-a)*amount) for a,b in zip(rgba(base), rgb)]
    return 0xff000000 | (channels[0] << 16) | (channels[1] << 8) | channels[2]


def theme_for(grammar, modules, art, palette, visual):
    from card_review import qr_contrast
    from card_subject import nearest_palette
    from card_templates import CATALOG, character_palettes, color, palette_tokens
    rgb = next((item['analysis']['color'] for item in art.values() if item['analysis']['color']), None)
    automatic = palette == 'auto'
    recipe_palette = visual.get('palette')
    if automatic:
        palette = nearest_palette(rgb, character_palettes()) if rgb else grammar['color']
    tokens = palette_tokens(read_json(CATALOG), palette)
    colors = {k: color(tokens, k) for k in tokens}
    colors.update(otherPanel=colors['accent'], partnerAccent=colors['accent'])
    if automatic and recipe_palette:
        # Keep the style's tonal structure and let the costume tint a few
        # roles. A bright costume should not turn a night stage into a pastel.
        tint = recipe_palette['tint']
        partner = art.get('partner', {}).get('analysis', {}).get('color')
        for role, value in recipe_palette.items():
            if role == 'tint':
                continue
            base = 0xff000000 | int(value[1:], 16)
            source = partner if role in ('otherPanel', 'partnerAccent') else rgb
            strength = tint if role in ('panel', 'accent', 'otherPanel', 'partnerAccent') else tint*.18
            colors[role] = blend_color(base, source, strength)
    typeface = modules['typography'][grammar['typography']]
    families = {'sans': 'Noto Sans SC', 'serif': 'Noto Serif SC', 'rounded': 'ChillRoundF'}
    inks, details = {}, {}
    for side, surface in (('front', 'background'), ('back', 'reverse')):
        for ink in (colors['ink'], colors['muted'], 0xff000000, 0xffffffff):
            if qr_contrast(rgba(ink), rgba(colors[surface])) >= grammar['constraints']['bodyTextMinContrast']:
                inks[side] = ink
                break
        else:
            raise ValueError(f'{side}: palette cannot meet requested body contrast')
        detail_candidates = (colors['muted'], blend_color(inks[side], rgba(colors[surface])[:3], .23))
        threshold = max(5.6, grammar['constraints']['bodyTextMinContrast'])
        details[side] = next((ink for ink in detail_candidates
                              if qr_contrast(rgba(ink), rgba(colors[surface])) >= threshold), inks[side])
    return {**typeface, 'heading': families[typeface['heading']], 'body': families[typeface['body']],
            'colors': colors, 'bodyInk': inks, 'detailInk': details, 'palette': palette, 'visual': visual,
            'colorTreatment': 'style_and_subject' if automatic and recipe_palette else 'catalog',
            'paletteSource': ('subject' if rgb else 'grammar') if automatic else 'explicit',
            'typography': grammar['typography'], 'gridColumns': 12, 'material': grammar['material'],
            'motif': grammar['decoration']['motif']}


def compose(args, grammar, modules, primitives, stage, dest):
    from card_text import fallback_glyphs
    from constraint_solver import GrammarSolver
    from design_ir import compile_design
    from grammar_primitives import select_marks
    if args.typography:
        grammar['typography'] = args.typography
    if args.back_layout:
        grammar['content']['backLayout'] = args.back_layout
    check_grammar(grammar, modules, primitives)
    marks = select_marks(grammar, primitives, args.density)
    if modules['material'][grammar['material']] in marks:
        raise ValueError('Surface texture and decorative marks must be distinct')
    if not .5 <= args.subject_scale <= 1:
        raise ValueError('--subject-scale must be within 0.5..1')
    strategies = grammar['composition']
    if args.composition:
        if args.composition not in strategies:
            raise ValueError(f'Choose a compatible composition from {strategies}')
        strategies = [args.composition]
    source = Path(args.profile).resolve()
    profile = read_json(source)
    fields = text_fields(profile, args.character_name)
    art = collect_art(profile, args.partner, source.parent, stage, reject_source_cuts=args.reject_source_cuts)
    source_framing = {role: {'sourceFile': a['sourceFile'], 'sourceSize': a['sourceSize'],
                             'alphaCrop': a['alphaCrop'], **a['sourceFraming']}
                      for role, a in art.items()}
    if 'partner' in art and 'hero' not in art:
        raise ValueError('A partner needs a primary frontImageUrl or avatar')
    word = args.character_name or profile['name']
    visual = read_json(GRAMMAR/'visuals.json').get(grammar['id'], {})
    theme = theme_for(grammar, modules, art, args.palette, visual)
    qr = None
    if args.qr:
        qr = next((k for k in ('qrValue', 'shareUrl') if (profile.get(k) or '').strip()), None)
        if not qr:
            raise ValueError('--qr requires profile.qrValue or profile.shareUrl')
    canvas = [340, 214.4065420561]
    if args.orientation == 'portrait':
        canvas.reverse()
    solver = GrammarSolver(grammar, modules, primitives, theme, profile, art, canvas, stage, word, marks,
                           args.subject_anchor)
    fronts = [({'strategy': s, 'adjustment': delta, 'scale': args.subject_scale, 'plate': plate}, -.055*i-.015*plate)
              for i, s in enumerate(strategies) for delta in (0, -.125, .083)
              for plate in ((False, True) if s == 'center_stage' and art.get('hero') and canvas[0] >= canvas[1]
                            else (False,))]
    front = solver.choose('front', fronts, solver.front)
    layouts = [grammar['content']['backLayout']]
    if not args.back_layout and layouts[0] != 'notebook':
        layouts.append('notebook')  # Full-width measured stack for dense biographies.
    bands = visual.get('header', (.20, .095))
    backs = [({'layout': layout, 'band': band, 'qr_extra': extra, 'plate': plate},
              -.13*i-.012*index-extra*.0004-.03*plate)
             for i, layout in enumerate(layouts) for index, band in enumerate(bands)
             for extra in ((0, 8, 16) if qr else (0,)) for plate in ((False, True) if qr else (False,))]
    back = solver.choose('back', backs, lambda **options: solver.back(fields=fields, qr_binding=qr, **options))
    ir = {'version': 1, 'templateId': 'grammar_'+grammar['id'], 'grammar': grammar, 'theme': theme,
          'marks': marks, 'showQr': bool(qr), 'subjects': art, 'faces': {'front': front, 'back': back}}
    design = compile_design(ir)
    write_json(stage/'design-ir.json', ir)
    write_json(stage/'design.json', design)
    write_json(stage/'profile.json', profile)
    device_fonts = []
    for side in ('front', 'back'):
        for layer in design[side]['elements']:
            if layer['type'] == 'text':
                extra = fallback_glyphs(resolve(layer, profile), layer['style']['fontFamily'])
                if extra:
                    device_fonts.append({'face': side, 'elementId': layer['id'], 'fallbackGlyphs': extra})
    write_json(stage/'fit-report.json', {'ok': True, 'candidates': solver.audit, 'deviceFontReview': device_fonts,
                                       'sourceFraming': source_framing})
    report = render(stage/'design.json', stage/'output', profile, ir=ir)
    for item in report['items']:
        if not item['layoutReview']['ok']:
            raise ValueError(str(item['layoutReview']['findings']))
        item['files'] = {k: str(dest/'output'/Path(p).name) for k,p in item['files'].items()}
    write_json(stage/'output/render-report.json', report)
    write_json(stage/'manifest.json', {'mode': 'grammar', 'grammar': grammar['id'],
               'sourceImages': [r['source']['fallback'] for r in art.values()], 'generatedAssets': [],
               'inferred': [], 'uncertainFields': [], 'renderer': report['renderer'],
               'validation': 'passed', 'qrScan': 'passed' if qr else 'not_requested', 'visualReview': 'not_run'})
    return {'ok': True, 'grammar': grammar['id'], 'output': str(dest), 'palette': theme['palette'],
            'sourceCropWarnings': {role: a['probableCutEdges'] for role, a in source_framing.items()
                                   if a['probableCutEdges']},
            'colorTreatment': theme['colorTreatment'],
            'faces': {s: next(v['parameters'] for v in rows if v.get('selected')) for s, rows in solver.audit.items()}}


def run_command(args):
    modules, primitives = (read_json(GRAMMAR/f) for f in ('modules.json', 'primitives.json'))
    if args.command == 'grammars':
        prints = read_json(GRAMMAR/'print-layouts.json')
        if args.style:
            if args.style in prints:
                return {'command': 'print-card', 'style': args.style, **prints[args.style]}
            return load_style(args.style)
        return {'styles': {s.stem: read_json(s)['name'] for s in sorted((GRAMMAR/'styles').glob('*.json'))},
                'printLayouts': prints,
                **{k: list(v) for k, v in modules.items()}, 'primitives': list(primitives)}
    grammar = read_json(args.grammar) if args.grammar else load_style(
        args.style or ('dual_character' if args.partner else 'hero_typography'))
    dest = Path(args.out).resolve()
    if dest.exists():
        raise ValueError('--out must name a new directory')
    dest.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=dest.parent) as staging:
        stage = Path(staging)/'card'
        stage.mkdir()
        result = compose(args, grammar, modules, primitives, stage, dest)
        stage.rename(dest)
    return result
