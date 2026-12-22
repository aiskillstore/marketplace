#!/usr/bin/env python3
"""Create a ChatGPT plugin ZIP, or a standalone Skill ZIP when explicitly requested."""
import argparse
import json
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory

from validate_plugin_archive import manifest_errors, validate_archive


def build_archive(root, target, archive_format='plugin'):
    root, target = Path(root).resolve(), Path(target).resolve()
    if target.is_relative_to(root):
        raise ValueError('Write ZIP outside the Skill folder')
    if archive_format not in ('plugin', 'skill'):
        raise ValueError('Format must be plugin or skill')
    if not (root / 'SKILL.md').is_file():
        raise ValueError('SKILL.md is missing')
    manifest = None
    if archive_format == 'plugin':
        manifest = json.loads((root / 'agents/plugin.json').read_text(encoding='utf-8'))
        if manifest.get('name') != root.name or manifest.get('skills') != './skills/':
            raise ValueError('Plugin name/skills path must match the packaged Skill')
        errors = manifest_errors(manifest)
        if errors:
            raise ValueError('Plugin manifest validation failed:\n' + '\n'.join(errors))
        prefix = Path('skills') / root.name
    else:
        prefix = Path(root.name)
    files = sorted(p for p in root.rglob('*') if p.is_file() and '__pycache__' not in p.parts and p.name != '.DS_Store')
    target.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as staging:
        candidate = Path(staging) / target.name
        write_archive(candidate, root, prefix, files, manifest)
        candidate.replace(target)
    return len(files) + (manifest is not None)


def write_archive(target, root, prefix, files, manifest):
    with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        if manifest is not None:
            archive.writestr('.codex-plugin/plugin.json', json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
        for file in files:
            archive.write(file, prefix / file.relative_to(root))
    with zipfile.ZipFile(target) as archive:
        if archive.testzip() is not None:
            raise ValueError('ZIP integrity check failed')
        if manifest is not None:
            if '.codex-plugin/plugin.json' not in archive.namelist() or f'skills/{root.name}/SKILL.md' not in archive.namelist():
                raise ValueError('Plugin archive entry points are missing')
        if root.name == 'kiraify-card-studio':
            path = f'{prefix.as_posix()}/assets/templates/character-palettes.json'
            if path not in archive.namelist():
                raise ValueError('Packaged character palette catalog is missing')
            palettes = json.loads(archive.read(path))['palettes']
            if sorted(p['id'] for p in palettes) != [f'P{i:03}' for i in range(1, 101)]:
                raise ValueError('Packaged character palette catalog must contain P001 through P100 exactly once')
    if manifest is not None:
        report = validate_archive(target)
        if not report['ok']:
            raise ValueError('Plugin archive validation failed:\n' + '\n'.join(report['errors']))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', required=True)
    parser.add_argument('--format', choices=['plugin', 'skill'], default='plugin',
                        help='plugin: root manifest + skills/ tree (default); skill: one standalone Skill folder')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    target = Path(args.out).resolve()
    try:
        count = build_archive(root, target, args.format)
    except (ValueError, OSError) as exc:
        parser.error(str(exc))
    print(f'{target}: {args.format}, {count} files, {target.stat().st_size} bytes')


if __name__ == '__main__':
    main()
