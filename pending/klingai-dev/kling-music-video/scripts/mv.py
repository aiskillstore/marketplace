"""Local MV workflow. Commands default to planning; model jobs are separate approvals."""
import argparse
import json
import sys
from pathlib import Path
import media
import project
import render
import creative


def main():
    p = argparse.ArgumentParser(description=__doc__)
    cmd = p.add_subparsers(dest='action', required=True)
    cmd.add_parser('doctor')
    cmd.add_parser('catalog')
    sub = cmd.add_parser('brief'); sub.add_argument('--input', required=True); sub.add_argument('--output', required=True)
    sub = cmd.add_parser('init')
    sub.add_argument('--project', required=True); sub.add_argument('--audio'); sub.add_argument('--duration', type=float)
    sub.add_argument('--fps', default='30'); sub.add_argument('--width', type=int, default=1280); sub.add_argument('--height', type=int, default=720)
    sub.add_argument('--brief')
    sub.add_argument('--style', choices=('A', 'B', 'C', 'D', 'E'), default='C'); sub.add_argument('--custom-style')
    sub.add_argument('--rights-confirmed', action='store_true'); sub.add_argument('--budget', type=float)
    sub.add_argument('--currency', choices=('CNY', 'USD'), default='CNY')
    sub = cmd.add_parser('analyze'); sub.add_argument('--project', required=True); sub.add_argument('--lrc'); sub.add_argument('--manual')
    sub = cmd.add_parser('plan'); sub.add_argument('--project', required=True); sub.add_argument('--full', action='store_true')
    sub.add_argument('--sample-seconds', type=float, default=6); sub.add_argument('--style-map'); sub.add_argument('--lyrics', action='store_true')
    sub.add_argument('--single-shot', action='store_true'); sub.add_argument('--shots-file')
    sub = cmd.add_parser('attach'); sub.add_argument('--project', required=True); sub.add_argument('--shot-id', required=True)
    source = sub.add_mutually_exclusive_group(required=True); source.add_argument('--file'); source.add_argument('--state')
    sub.add_argument('--source-in', type=float, default=0); sub.add_argument('--visual-approved', action='store_true'); sub.add_argument('--character-check')
    sub = cmd.add_parser('revise'); sub.add_argument('--project', required=True); sub.add_argument('--shot-id', required=True); sub.add_argument('--file')
    sub = cmd.add_parser('render'); sub.add_argument('--project', required=True); sub.add_argument('--output', required=True)
    sub.add_argument('--render-approved'); sub.add_argument('--font')
    sub = cmd.add_parser('approve-sample'); sub.add_argument('--project', required=True); sub.add_argument('--visual-approved', action='store_true')
    for name in ('storyboard', 'handoff'):
        sub = cmd.add_parser(name); sub.add_argument('--project', required=True); sub.add_argument('--output', required=True)
    sub = cmd.add_parser('status'); sub.add_argument('--project', required=True)
    args = p.parse_args()
    if args.action == 'doctor':
        result = media.check_tools()
    elif args.action == 'catalog':
        result = creative.catalog()
    elif args.action == 'brief':
        result = creative.write_brief(json.loads(Path(args.input).read_text(encoding='utf-8-sig')), args.output)
    elif args.action == 'init':
        result = project.init(args.project, args.audio, args.duration, args.fps, args.width, args.height,
                              args.style, args.rights_confirmed, args.custom_style, args.budget, args.currency, args.brief)
    elif args.action == 'analyze':
        result = project.analyze(args.project, args.lrc, args.manual)
    elif args.action == 'plan':
        result = project.plan(args.project, args.full, args.sample_seconds, args.style_map, args.lyrics, args.single_shot, args.shots_file)
    elif args.action == 'attach':
        result = project.attach(args.project, args.shot_id, args.file, args.state, args.source_in, args.visual_approved, args.character_check)
    elif args.action == 'revise':
        result = project.revise(args.project, args.shot_id, args.file)
    elif args.action == 'render':
        result = render.render(args.project, args.output, args.render_approved, args.font)
    elif args.action == 'approve-sample':
        result = project.approve_sample(args.project, args.visual_approved)
    elif args.action == 'status':
        _, result = project.load(args.project)
    else:
        result = getattr(project, args.action)(args.project, args.output)
    print(json.dumps(result, ensure_ascii=False, allow_nan=False))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, KeyError) as exc:
        sys.exit(str(exc))
