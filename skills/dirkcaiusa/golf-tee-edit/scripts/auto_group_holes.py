#!/usr/bin/env python3
"""Group vision-reviewed shot events into holes using capture time and golf transitions.

The agent identifies tee/approach/putt events from frames. This local stage orders
them and proposes hole boundaries; it is not a trained video classifier.
"""
import argparse
import copy
from datetime import datetime, timedelta
import json
from pathlib import Path
import re
import subprocess
from media_io import FileScope, MEDIA_INPUT, add_scope_arguments


def timestamp(value):
    if re.search(r'[+-]\d{4}$', value):
        value = value[:-2] + ':' + value[-2:]
    date = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if date.tzinfo is None:
        raise ValueError('Capture times must include a timezone.')
    return date


def media_time(path):
    info = json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', *MEDIA_INPUT, '-show_entries', 'format_tags', '-of', 'json', str(path)]))
    tags = info['format'].get('tags', {})
    value = tags.get('com.apple.quicktime.creationdate') or tags.get('creation_time')
    if not value:
        raise ValueError(f'No embedded capture time: {path}; resolve order visually.')
    return value


def group_events(data):
    fps, events = data['fps'], copy.deepcopy(data['events'])
    if type(fps) is not int or not 0 < fps <= 120 or not isinstance(events, list) or not events:
        raise ValueError('Need integer FPS (1–120) and nonempty events.')
    confirmed = data.get('confirmed_holes', {})
    ordered, ids = [], set()
    for event in events:
        if not isinstance(event.get('id'), str) or not event['id'] or event['id'] in ids:
            raise ValueError('Shot IDs must be nonempty and unique.')
        ids.add(event['id'])
        if event.get('kind') not in ('tee', 'approach', 'recovery', 'bunker', 'chip', 'putt'):
            raise ValueError(f'{event["id"]}: unsupported shot type.')
        if event.get('hole_hint') is not None and (not isinstance(event['hole_hint'], str) or not event['hole_hint'].strip()):
            raise ValueError('hole_hint must be a nonempty confirmed label.')
        segments = event.get('clips') or [{}]
        start = segments[0].get('start_frame', 0)
        if type(start) is not int or start < 0:
            raise ValueError('Invalid event start frame.')
        ordered.append((timestamp(event['capture_time']) + timedelta(seconds=start / fps), event))
    ordered.sort(key=lambda row: row[0])
    holes, boundaries, review, previous = [], [], [], None
    for when, event in ordered:
        hint = event.get('hole_hint')
        same_hint = bool(holes and hint and holes[-1].get('confirmed_hint') == hint)
        reason = None
        if not holes:
            reason = 'first_event'
        elif hint and not same_hint:
            reason = 'confirmed_hole_change'
        elif not same_hint and event['kind'] == 'tee' and (
                previous.get('completion') in ('holed', 'conceded', 'picked_up') or previous['kind'] == 'putt'):
            reason = 'tee_after_hole_end_or_putting'
        elif event['kind'] == 'tee' and not same_hint:
            review.append(f'{event["id"]}: tee without a preceding hole-end/putting cue; check provisional/retee or missing footage.')
        if reason:
            hole_id = hint or f'hole-{len(holes) + 1:03d}'
            if any(h['id'] == hole_id for h in holes):
                raise ValueError(f'Repeated hole hint {hole_id}; review chronology/duplicate footage.')
            meta = confirmed.get(hole_id, {})
            holes.append(dict(id=hole_id, confirmed_hint=hint, par=meta.get('par'),
                              gross_score=meta.get('gross_score'), score_source=meta.get('score_source'),
                              coverage=meta.get('coverage', 'partial'), completion=meta.get('completion', 'unknown'),
                              shots=[]))
            boundaries.append(dict(hole_id=hole_id, first_shot_id=event['id'], reason=reason,
                                   explicit_group_hint=bool(hint)))
        if previous and (when - timestamp(previous['_event_time'])).total_seconds() > 1200 and not reason:
            review.append(f'{event["id"]}: long capture gap; retained in current hole pending visual review.')
        hole = holes[-1]
        if event.get('completion') is not None:
            if event['completion'] not in ('holed', 'conceded', 'picked_up', 'unknown'):
                raise ValueError('Invalid completion state.')
            existing = confirmed.get(hole['id'], {}).get('completion')
            if existing and existing != event['completion']:
                raise ValueError(f'{hole["id"]}: conflicting completion evidence.')
            hole['completion'] = event['completion']
        shot = {k: v for k, v in event.items() if k not in ('hole_hint', 'completion', 'capture_time', '_event_time')}
        hole['shots'].append(shot)
        previous = dict(event, _event_time=when.isoformat())
    for hole in holes:
        hole.pop('confirmed_hint')
        if hole['completion'] == 'unknown' or hole['coverage'] != 'complete':
            review.append(f'{hole["id"]}: completion/coverage needs visual review; do not claim every stroke is present.')
    return dict(fps=fps, holes=holes, grouping=dict(boundaries=boundaries, review=review,
                                                 needs_review=bool(review), method='capture_time_and_visual_shot_events'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('events', type=Path)
    parser.add_argument('output', type=Path)
    add_scope_arguments(parser)
    args = parser.parse_args()
    scope = FileScope(args.work_dir, args.media_root)
    args.events, args.output = scope.input(args.events), scope.output(args.output)
    data = json.loads(args.events.read_text())
    cache = {}
    for event in data['events']:
        for clip in event.get('clips', []):
            clip['source_path'] = str(scope.input(clip['source_path'], media=True))
        if not event.get('capture_time'):
            path = event['clips'][0]['source_path']
            if path not in cache:
                cache[path] = media_time(path)
            event['capture_time'] = cache[path]
    grouped = group_events(data)
    with args.output.open('x') as output:
        json.dump(grouped, output, ensure_ascii=False, indent=2)
        output.write('\n')
    print(f'{len(grouped["holes"])} hole groups; {len(grouped["grouping"]["review"])} review items')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError, subprocess.CalledProcessError) as error:
        raise SystemExit(f'Error: {error}')
