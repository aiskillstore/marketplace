#!/usr/bin/env python3
"""Turn a visually reviewed hole/shot ledger into frame-exact cuts and chapters.

No media detection, scoring inference, scorecard rendering or uploads.
"""
import argparse
import json
from pathlib import Path
from media_io import FileScope, add_scope_arguments


def integer(value, label, minimum=0):
    if type(value) is not int or value < minimum:
        raise ValueError(f'{label} must be an integer >= {minimum}.')
    return value


def identifier(value, seen, label):
    if not isinstance(value, str) or not value.strip() or value in seen:
        raise ValueError(f'{label} must be a nonempty, unique string.')
    seen.add(value)
    return value


def build_plan(ledger, scope):
    fps = integer(ledger['fps'], 'fps', 1)
    if fps > 120 or not isinstance(ledger['holes'], list) or not ledger['holes']:
        raise ValueError('Need FPS <= 120 and at least one hole.')
    clips, chapters, warnings = [], [], []
    hole_ids, shot_ids, ranges = set(), set(), {}
    cursor = 0
    for hole in ledger['holes']:
        hole_id = identifier(hole['id'], hole_ids, 'hole id')
        if hole['coverage'] not in ('complete', 'partial'):
            raise ValueError(f'{hole_id}: coverage must be complete or partial.')
        if hole['completion'] not in ('holed', 'conceded', 'picked_up', 'unknown'):
            raise ValueError(f'{hole_id}: invalid completion state.')
        if not isinstance(hole['shots'], list) or not hole['shots']:
            raise ValueError(f'{hole_id}: need a reviewed shot list.')
        score, par = hole.get('gross_score'), hole.get('par')
        if par is not None:
            integer(par, 'par', 1)
        if score is not None:
            integer(score, 'gross_score', 1)
            if not isinstance(hole.get('score_source'), str) or not hole['score_source'].strip():
                raise ValueError(f'{hole_id}: a reported score needs score_source.')
        if hole['coverage'] == 'complete' and hole['completion'] == 'unknown':
            raise ValueError(f'{hole_id}: unknown completion cannot be called complete.')
        if hole['coverage'] == 'partial' or hole['completion'] != 'holed':
            warnings.append(f'{hole_id}: {hole["coverage"]}, {hole["completion"]}; preserve this qualification.')
        hole_start, filmed = cursor, 0
        for shot in hole['shots']:
            shot_id = identifier(shot['id'], shot_ids, 'shot id')
            if shot['kind'] not in ('tee', 'approach', 'recovery', 'bunker', 'chip', 'putt'):
                raise ValueError(f'{shot_id}: invalid shot kind.')
            if 'missing_reason' in shot:
                if not isinstance(shot['missing_reason'], str) or not shot['missing_reason'].strip():
                    raise ValueError(f'{shot_id}: missing_reason must be a nonempty string.')
                if hole['coverage'] != 'partial' or shot.get('clips'):
                    raise ValueError(f'{shot_id}: missing shots require partial coverage and no clips.')
                warnings.append(f'{hole_id}/{shot_id}: unfilmed — {shot["missing_reason"]}')
                continue
            if shot.get('result_status') not in ('observed', 'reported', 'unknown'):
                raise ValueError(f'{shot_id}: need result_status (observed/reported/unknown).')
            if not isinstance(shot.get('clips'), list) or not shot['clips']:
                raise ValueError(f'{shot_id}: need clips or missing_reason.')
            evidence = set()
            for segment in shot['clips']:
                path = scope.input(segment['source_path'], media=True)
                start = integer(segment['start_frame'], 'start_frame')
                end = integer(segment['end_frame_exclusive'], 'end_frame_exclusive', 1)
                if start >= end:
                    raise ValueError(f'{shot_id}: start must be before end.')
                key = str(path)
                if any(start < old_end and old_start < end for old_start, old_end in ranges.get(key, [])):
                    raise ValueError(f'{shot_id}: overlapping source ranges; review duplicate/replay footage.')
                ranges.setdefault(key, []).append((start, end))
                for field in ('impact_frame', 'finish_frame', 'result_frame', 'completion_frame', 'reaction_end_frame'):
                    if field in segment:
                        value = integer(segment[field], field)
                        if not start <= value < end:
                            raise ValueError(f'{shot_id}: {field} lies outside its cut.')
                        evidence.add(field)
                if 'impact_frame' in segment and any(
                        segment[k] < segment['impact_frame']
                        for k in ('finish_frame', 'result_frame', 'completion_frame', 'reaction_end_frame') if k in segment):
                    raise ValueError(f'{shot_id}: finish/result/completion/reaction cannot precede impact.')
                if 'reaction_end_frame' in segment and any(
                        segment[k] > segment['reaction_end_frame']
                        for k in ('finish_frame', 'result_frame', 'completion_frame') if k in segment):
                    raise ValueError(f'{shot_id}: reaction end cannot precede the retained finish/result/completion.')
                clips.append(dict(segment, source_path=key, hole_id=hole_id, shot_id=shot_id,
                                  kind=shot['kind'], result_status=shot['result_status'],
                                  master_start_frame=cursor))
                cursor += end - start
            if 'impact_frame' not in evidence:
                raise ValueError(f'{shot_id}: mark the real strike in a retained clip.')
            if shot['kind'] in ('tee', 'approach', 'recovery') and 'finish_frame' not in evidence:
                raise ValueError(f'{shot_id}: retain and mark the full finish.')
            if shot['result_status'] == 'observed' and 'result_frame' not in evidence:
                raise ValueError(f'{shot_id}: observed results need a retained result_frame.')
            if shot['result_status'] != 'observed':
                warnings.append(f'{hole_id}/{shot_id}: result {shot["result_status"]}; do not invent landing or hole-out.')
            filmed += 1
        if cursor == hole_start:
            raise ValueError(f'{hole_id}: no footage to render; keep it in production notes instead.')
        chapters.append(dict(hole_id=hole_id, start_frame=hole_start, end_frame_exclusive=cursor,
                             start_seconds=hole_start / fps, end_seconds=cursor / fps,
                             filmed_shots=filmed, coverage=hole['coverage'], completion=hole['completion'],
                             gross_score=score, par=par, score_source=hole.get('score_source'),
                             relative_to_par=score - par if score is not None and par is not None else None))
    known_scores = all(c['gross_score'] is not None for c in chapters)
    known_pars = all(c['par'] is not None for c in chapters)
    total = sum(c['gross_score'] for c in chapters) if known_scores else None
    report = dict(fps=fps, total_frames=cursor, duration_seconds=cursor / fps, chapters=chapters,
                  score_summary=dict(scope='selected_holes_only', gross_score=total,
                                     relative_to_par=total - sum(c['par'] for c in chapters)
                                     if known_scores and known_pars else None), warnings=warnings)
    return dict(fps=fps, clips=clips), report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ledger', type=Path)
    parser.add_argument('output_directory', type=Path)
    add_scope_arguments(parser)
    args = parser.parse_args()
    scope = FileScope(args.work_dir, args.media_root)
    args.ledger = scope.input(args.ledger)
    args.output_directory = scope.output(args.output_directory)
    edit, report = build_plan(json.loads(args.ledger.read_text()), scope)
    args.output_directory.mkdir(parents=True, exist_ok=False)
    for name, data in (('edit.json', edit), ('chapters.json', report)):
        (args.output_directory / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    print(f'{len(report["chapters"])} holes, {len(edit["clips"])} clips, {report["duration_seconds"]:.3f}s')
    for warning in report['warnings']:
        print(f'Review: {warning}')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError) as error:
        raise SystemExit(f'Error: {error}')
