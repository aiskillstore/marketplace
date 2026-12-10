#!/usr/bin/env python3
"""Match one visually verified tee-shot original to a local OSM map and draw its hole."""
import argparse
import json
import math
from pathlib import Path
import re
import subprocess
import xml.etree.ElementTree as ET

from media_io import FileScope, MEDIA_INPUT, add_scope_arguments


def inspect_tee(source):
    data = json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', *MEDIA_INPUT, '-show_format', '-of', 'json', str(source)]))
    tags = data.get('format', {}).get('tags', {})
    match = re.fullmatch(r'([+-]\d{2}(?:\.\d+)?)([+-]\d{3}(?:\.\d+)?)(?:[+-]\d+(?:\.\d+)?)?/',
                         tags.get('com.apple.quicktime.location.ISO6709', ''))
    if not match:
        return None
    lat, lon = map(float, match.groups())
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return None
    accuracy = tags.get('com.apple.quicktime.location.accuracy.horizontal')
    try:
        accuracy = float(accuracy) if accuracy is not None else None
    except (ValueError, TypeError):
        accuracy = -1
    if accuracy is not None and not math.isfinite(accuracy):
        accuracy = -1
    return dict(lat=lat, lon=lon, accuracy_m=accuracy)


def read_map(path):
    root = ET.parse(path).getroot()
    nodes = {n.attrib['id']: [float(n.attrib['lon']), float(n.attrib['lat'])] for n in root.findall('node')}
    features = []
    for way in root.findall('way'):
        refs = [n.attrib['ref'] for n in way.findall('nd')]
        if len(refs) < 2 or any(ref not in nodes for ref in refs):
            continue
        features.append(dict(id=way.attrib['id'], points=[nodes[ref] for ref in refs],
                             tags={t.attrib['k']: t.attrib['v'] for t in way.findall('tag')}))
    return features


def inside(point, polygon):
    x, y = point
    result = False
    for a, b in zip(polygon, polygon[1:] + polygon[:1]):
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]:
            result = not result
    return result


def distance(point, polygon):
    if inside(point, polygon):
        return 0
    result = math.inf
    for a, b in zip(polygon, polygon[1:] + polygon[:1]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        fraction = max(0, min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy))) if dx or dy else 0
        result = min(result, math.hypot(point[0] - a[0] - fraction * dx, point[1] - a[1] - fraction * dy))
    return result


def clipped(points):
    for axis, edge, sign in ((0, 0, 1), (0, 1, -1), (1, 0, 1), (1, 1, -1)):
        output = []
        for a, b in zip(points, points[1:] + points[:1]):
            a_in, b_in = (a[axis] - edge) * sign >= 0, (b[axis] - edge) * sign >= 0
            if a_in != b_in:
                t = (edge - a[axis]) / (b[axis] - a[axis])
                point = [a[i] + t * (b[i] - a[i]) for i in (0, 1)]
                point[axis] = edge
                output.append(point)
            if b_in:
                output.append(b)
        points = output
    return [[round(max(0, min(1, v)), 6) for v in p] for p in points]


def build_map(course, hole, features):
    path = hole['points']
    start, end = path[0], path[-1]
    dx, dy = end[0] - start[0], end[1] - start[1]
    length = math.hypot(dx, dy)
    if length < 10:
        return None
    samples = [[a[k] + i / 30 * (b[k] - a[k]) for k in (0, 1)]
               for a, b in zip(path, path[1:]) for i in range(31)]
    greens = [f for f in features if f['tags'].get('golf') == 'green']
    green = min(greens, key=lambda f: distance(end, f['points']), default=None)
    if green is None or distance(end, green['points']) > 20:
        return None
    selected = []
    for feature in features:
        kind, points = feature['tags'].get('golf'), feature['points']
        if feature['tags'].get('natural') == 'water' or kind in ('water_hazard', 'lateral_water_hazard'):
            kind = 'water'
        include = ((kind == 'fairway' and any(inside(p, points) for p in samples)) or
                   (kind == 'green' and feature['id'] == green['id']) or
                   (kind == 'tee' and distance(start, points) <= 70) or
                   (kind in ('bunker', 'water') and min(distance(p, points) for p in samples) <= 45))
        if include and len(points) >= 3:
            selected.append(dict(kind=kind, points=points))
    par = hole['tags'].get('par', '')
    par = int(par) if str(par).isdigit() and 1 <= int(par) <= 20 else None
    if par != 3 and not any(f['kind'] == 'fairway' for f in selected):
        return None
    def rotate(point):
        x, y = point[0] - start[0], point[1] - start[1]
        return [(x * dy - y * dx) / length, -(x * dx + y * dy) / length]
    rotated = [rotate(p) for p in path]
    low = [min(p[i] for p in rotated) - 45 for i in (0, 1)]
    high = [max(p[i] for p in rotated) + 45 for i in (0, 1)]
    scale = max((high[0] - low[0]) / 520, (high[1] - low[1]) / 640)
    def normalized(point):
        return [(v - (low[i] + high[i]) / 2) / (scale * (520, 640)[i]) + .5 for i, v in enumerate(rotate(point))]
    shapes = [dict(kind=f['kind'], points=clipped([normalized(p) for p in f['points']])) for f in selected]
    shapes = [f for f in shapes if len(f['points']) >= 3]
    shapes.sort(key=lambda f: ['water', 'fairway', 'bunker', 'green', 'tee'].index(f['kind']))
    return dict(course=course['tags'].get('operator') or course['tags'].get('name'),
                hole_label=hole['tags']['ref'], par=par, attribution='© OpenStreetMap contributors',
                source_url='https://www.openstreetmap.org/way/' + hole['id'],
                tee=normalized(start), green=normalized(end), features=shapes)


def match_tee(location, features):
    def uncertain(reason, **details):
        return dict(status='needs_confirmation', reason=reason, **details)
    if location is None:
        return uncertain('missing_tee_gps')
    lat, lon, accuracy = location['lat'], location['lon'], location.get('accuracy_m')
    if accuracy is not None and (not math.isfinite(accuracy) or not 0 <= accuracy <= 25):
        return uncertain('inaccurate_tee_gps')
    factor = 111320 * math.cos(math.radians(lat))
    features = [dict(f, points=[[(p[0] - lon) * factor, (p[1] - lat) * 111320] for p in f['points']]) for f in features]
    courses = [f for f in features if f['tags'].get('leisure') == 'golf_course' and inside([0, 0], f['points'])]
    if len(courses) != 1 or not (courses[0]['tags'].get('name') or courses[0]['tags'].get('operator')):
        return uncertain('course_not_unique_or_missing')
    course = courses[0]
    holes = [f for f in features if f['tags'].get('golf') == 'hole' and inside(f['points'][0], course['points'])]
    holes.sort(key=lambda f: math.hypot(*f['points'][0]))
    candidates = [dict(hole_label=f['tags'].get('ref'), osm_id=f['id'],
                       tee_distance_m=round(math.hypot(*f['points'][0]), 1)) for f in holes[:3]]
    if not candidates or candidates[0]['tee_distance_m'] > 60:
        return uncertain('not_near_mapped_tee', candidates=candidates)
    if len(candidates) > 1 and candidates[1]['tee_distance_m'] - candidates[0]['tee_distance_m'] < max(40, 2 * (accuracy or 0)):
        return uncertain('adjacent_tees_ambiguous', candidates=candidates)
    label = holes[0]['tags'].get('ref')
    if not label or sum(f['tags'].get('ref') == label for f in holes) != 1:
        return uncertain('hole_label_missing_or_ambiguous', candidates=candidates)
    diagram = build_map(course, holes[0], features)
    if diagram is None:
        return uncertain('hole_geometry_incomplete', candidates=candidates)
    return dict(status='identified', candidates=candidates, hole_map=diagram)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('tee_video', 'osm_map', 'output'):
        parser.add_argument(name, type=Path)
    add_scope_arguments(parser)
    args = parser.parse_args()
    scope = FileScope(args.work_dir, args.media_root)
    output = scope.output(args.output)
    source, osm = scope.input(args.tee_video, media=True), scope.input(args.osm_map)
    location = inspect_tee(source)
    result = match_tee(location, read_map(osm))
    result.update(tee_source=str(source), location=location, map_source=str(osm),
                  method='tee_video_gps_and_mapped_tee_starts_only')
    with output.open('x') as report:
        json.dump(result, report, ensure_ascii=False, indent=2, allow_nan=False)
        report.write('\n')
    print(result['status'] + ': ' + (result.get('hole_map', {}).get('hole_label') or result['reason']))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, OSError, ET.ParseError, subprocess.CalledProcessError) as error:
        raise SystemExit(f'Error: {error}')
