#!/usr/bin/env python3
"""Local checks for this skills-only plugin, based on OpenAI's published upload rules.

Source: https://developers.openai.com/plugins/deploy/submission-errors
Checked 2026-11-15. This is a local checker, not the ChatGPT server validator.
"""
import argparse
import hashlib
import json
import re
import stat
import unicodedata
import zipfile
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit

import yaml

SOURCE = 'https://developers.openai.com/plugins/deploy/submission-errors'
CATEGORIES = {'Productivity', 'Creativity', 'Developer Tools', 'Business & Operations',
              'Data & Analytics', 'Communication', 'Education & Research', 'Security',
              'Finance', 'Healthcare', 'Travel', 'Entertainment', 'Other'}
SEMVER = re.compile(r'(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?')
MANIFEST_FIELDS = {'id', 'name', 'version', 'description', 'author', 'skills',
                   'homepage', 'repository', 'license', 'keywords', 'interface'}
INTERFACE_FIELDS = {'displayName', 'shortDescription', 'longDescription', 'developerName',
                    'category', 'capabilities', 'defaultPrompt', 'brandColor', 'brandColorDark',
                    'websiteURL', 'privacyPolicyURL', 'termsOfServiceURL', 'supportURL',
                    'composerIcon', 'logo', 'logoDark', 'screenshots'}


def check_text(value, path, errors, limit, multiline=False):
    if not isinstance(value, str) or not value.strip():
        errors.append(f'{path}: non-empty string required')
        return False
    if len(value) > limit:
        errors.append(f'{path}: at most {limit} characters')
    for char in value:
        if char in '\n\r\t' and multiline:
            continue
        if unicodedata.category(char) in {'Cc', 'Cf', 'Cs', 'Zl', 'Zp'}:
            errors.append(f'{path}: unsupported control, invisible or line-separator character')
            break
    return True


def check_url(value, path, errors, limit=1024):
    if check_text(value, path, errors, limit):
        parts = urlsplit(value)
        if parts.scheme != 'https' or not parts.hostname or parts.username or parts.password or any(c.isspace() for c in value):
            errors.append(f'{path}: valid HTTPS URL without credentials required')


def check_color(value, path, errors, background):
    if not isinstance(value, str) or not re.fullmatch(r'#[0-9a-fA-F]{6}', value):
        errors.append(f'{path}: #RRGGBB required')
        return
    def luminance(color):
        parts = [int(color[i:i+2], 16) / 255 for i in (1, 3, 5)]
        parts = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in parts]
        return sum(a * b for a, b in zip(parts, (.2126, .7152, .0722)))
    a, b = luminance(value), luminance(background)
    if (max(a, b) + .05) / (min(a, b) + .05) < 2:
        errors.append(f'{path}: contrast against {background} must be at least 2:1')


def manifest_errors(manifest):
    errors = []
    if not isinstance(manifest, dict):
        return ['manifest: JSON object required']
    for key in sorted(set(manifest) - MANIFEST_FIELDS):
        errors.append(f'{key}: unsupported by this skills-only plugin packager')
    if check_text(manifest.get('name'), 'name', errors, 64):
        if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_-]*', manifest['name']):
            errors.append('name: ASCII letters/digits/underscore/hyphen required')
    if check_text(manifest.get('version'), 'version', errors, 64):
        if not SEMVER.fullmatch(manifest['version']):
            errors.append('version: semantic version required')
    check_text(manifest.get('description'), 'description', errors, 1024, multiline=True)
    author = manifest.get('author')
    if not isinstance(author, dict):
        errors.append('author: object with name required')
    else:
        check_text(author.get('name'), 'author.name', errors, 120)
        for key in set(author) - {'name', 'email', 'url'}:
            errors.append(f'author.{key}: unsupported field')
        if 'email' in author:
            check_text(author['email'], 'author.email', errors, 320)
        if 'url' in author:
            check_url(author['url'], 'author.url', errors, 2048)
    if manifest.get('skills') != './skills/':
        errors.append('skills: must be ./skills/')
    for field in ('id', 'license'):
        if field in manifest:
            check_text(manifest[field], field, errors, 1024)
    for field in ('homepage', 'repository'):
        if field in manifest:
            check_url(manifest[field], field, errors, 2048)
    if 'keywords' in manifest:
        if not isinstance(manifest['keywords'], list):
            errors.append('keywords: array required')
        else:
            for i, value in enumerate(manifest['keywords']):
                check_text(value, f'keywords[{i}]', errors, 120)
    interface = manifest.get('interface')
    if not isinstance(interface, dict):
        return errors + ['interface: object required']
    for key in sorted(set(interface) - INTERFACE_FIELDS):
        errors.append(f'interface.{key}: unsupported field')
    # Use the stricter directory limits as well as upload limits.
    for field, limit in [('displayName', 30), ('shortDescription', 30), ('longDescription', 4000), ('developerName', 80)]:
        check_text(interface.get(field), f'interface.{field}', errors, limit, multiline=field == 'longDescription')
    if not isinstance(interface.get('category'), str) or interface.get('category') not in CATEGORIES:
        errors.append('interface.category: supported non-empty category required')
    caps = interface.get('capabilities')
    if not isinstance(caps, list) or len(caps) > 20:
        errors.append('interface.capabilities: array with at most 20 entries required')
    else:
        for i, value in enumerate(caps):
            check_text(value, f'interface.capabilities[{i}]', errors, 120)
    prompts = interface.get('defaultPrompt')
    prompts = [prompts] if isinstance(prompts, str) else prompts
    if not isinstance(prompts, list) or not 1 <= len(prompts) <= 3:
        errors.append('interface.defaultPrompt: one to three prompts required')
    else:
        seen = set()
        for i, prompt in enumerate(prompts):
            if check_text(prompt, f'interface.defaultPrompt[{i}]', errors, 128):
                normalized = ' '.join(unicodedata.normalize('NFKC', prompt).split()).casefold()
                if normalized in seen:
                    errors.append('interface.defaultPrompt: duplicate normalized prompts')
                seen.add(normalized)
                if '@' in prompt:
                    errors.append(f'interface.defaultPrompt[{i}]: MCP mentions are not allowed')
    for field in ('websiteURL', 'privacyPolicyURL', 'termsOfServiceURL', 'supportURL'):
        if field in interface:
            check_url(interface[field], f'interface.{field}', errors)
    if 'brandColor' in interface:
        check_color(interface['brandColor'], 'interface.brandColor', errors, '#FFFFFF')
    if 'brandColorDark' in interface:
        check_color(interface['brandColorDark'], 'interface.brandColorDark', errors, '#212121')
    return errors


def validate_archive(path):
    path = Path(path)
    errors = []
    report = {'rulesSource': SOURCE, 'checkedOn': '2026-11-15',
              'scope': 'Local published-rules checks for a skills-only ZIP; not server acceptance'}
    if path.stat().st_size > 100_000_000:
        errors.append('ZIP exceeds 100 MB')
    with zipfile.ZipFile(path) as archive:
        infos = archive.infolist()
        names = {info.filename for info in infos}
        normalized = set()
        if not 1 <= len(infos) <= 5000:
            errors.append('ZIP must contain 1..5000 entries')
        if sum(info.file_size for info in infos) > 512 * 1024 ** 2:
            errors.append('ZIP extracted size exceeds 512 MiB')
        for info in infos:
            name = info.filename
            parts = name.rstrip('/').split('/')
            if not name or name != name.strip() or '\\' in name or name.startswith('/') or len(parts) > 20 or any(p in ('', '.', '..') for p in parts):
                errors.append(f'invalid archive path: {name}')
            key = unicodedata.normalize('NFKC', name.rstrip('/')).casefold()
            if key in normalized:
                errors.append(f'duplicate normalized archive path: {name}')
            normalized.add(key)
            if info.file_size > 100 * 1024 ** 2 or info.flag_bits & 1:
                errors.append(f'oversized/encrypted member: {name}')
            if stat.S_IFMT(info.external_attr >> 16) not in (0, stat.S_IFREG, stat.S_IFDIR):
                errors.append(f'unsupported archive member type: {name}')
            if info.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
                errors.append(f'unsupported compression: {name}')
        bad = archive.testzip()
        if bad:
            errors.append(f'corrupt ZIP member: {bad}')
        manifest_path = '.codex-plugin/plugin.json'
        if manifest_path not in names:
            return {**report, 'ok': False, 'errors': errors + ['root .codex-plugin/plugin.json missing']}
        manifest = json.loads(archive.read(manifest_path).decode('utf-8'))
        errors.extend(manifest_errors(manifest))
        report.update(version=manifest.get('version'), plugin=manifest.get('name'), entries=len(infos))
        # Asset fields are checked only when supplied; no placeholder URLs or icons.
        def asset(raw, base, label):
            if not isinstance(raw, str) or not raw.strip():
                errors.append(f'{label}: non-empty relative path required')
                return
            candidate = PurePosixPath(raw)
            if candidate.is_absolute() or '..' in candidate.parts or '\\' in raw:
                errors.append(f'{label}: path must remain inside the archive')
            elif (base / candidate).as_posix() not in names:
                errors.append(f'{label}: asset does not exist: {raw}')
        interface = manifest.get('interface', {})
        if isinstance(interface, dict):
            for field in ('composerIcon', 'logo', 'logoDark'):
                if field in interface:
                    asset(interface[field], PurePosixPath('.'), f'interface.{field}')
            screens = interface.get('screenshots', [])
            if not isinstance(screens, list):
                errors.append('interface.screenshots: array required')
            else:
                for i, value in enumerate(screens):
                    asset(value, PurePosixPath('.'), f'interface.screenshots[{i}]')
        skill_files = [name for name in names if re.fullmatch(r'skills/[^/.][^/]*/SKILL\.md', name)]
        if not skill_files:
            errors.append('At least one immediate skills/*/SKILL.md is required')
        skill_names = set()
        for name in sorted(skill_files):
            content = archive.read(name).decode('utf-8')
            match = re.match(r'\A---\r?\n(.*?)\r?\n---(?:\r?\n|$)(.*)\Z', content, re.S)
            if not match:
                errors.append(f'{name}: YAML frontmatter required')
                continue
            front = yaml.safe_load(match[1])
            if not isinstance(front, dict):
                errors.append(f'{name}: frontmatter object required')
                continue
            check_text(front.get('name'), f'{name}:name', errors, 64)
            check_text(front.get('description'), f'{name}:description', errors, 1024)
            if not match[2].strip():
                errors.append(f'{name}: instructions must not be empty')
            identity = f'{manifest.get("name", "")}:{front.get("name", "")}'
            if len(identity) > 64:
                errors.append(f'{name}: combined plugin:skill identity exceeds 64 characters')
            skill_name = str(front.get('name'))
            if skill_name in skill_names:
                errors.append(f'{name}: duplicate skill name')
            skill_names.add(skill_name)
            base = PurePosixPath(name).parent
            agent_path = (base / 'agents/openai.yaml').as_posix()
            if agent_path in names:
                agent = yaml.safe_load(archive.read(agent_path))
                if not isinstance(agent, dict):
                    errors.append(f'{agent_path}: YAML mapping required')
                    continue
                ui = agent.get('interface')
                if not isinstance(ui, dict):
                    errors.append(f'{agent_path}: interface mapping required')
                    continue
                for field, limit in [('display_name', 80), ('short_description', 240), ('default_prompt', 512)]:
                    if field != 'default_prompt' or field in ui:
                        check_text(ui.get(field), f'{agent_path}:interface.{field}', errors, limit)
                for field in ('icon_small', 'icon_large'):
                    if field in ui:
                        asset(ui[field], base, f'{agent_path}:interface.{field}')
                policy = agent.get('policy', {})
                if not isinstance(policy, dict) or set(policy) - {'products', 'allow_implicit_invocation'}:
                    errors.append(f'{agent_path}: unsupported policy')
                else:
                    if 'allow_implicit_invocation' in policy and not isinstance(policy['allow_implicit_invocation'], bool):
                        errors.append(f'{agent_path}: allow_implicit_invocation must be boolean')
                    if 'products' in policy and (not isinstance(policy['products'], list) or not policy['products'] or any(p not in ('CHAT', 'CODEX') for p in policy['products'])):
                        errors.append(f'{agent_path}: invalid products')
        report['skills'] = sorted(skill_names)
    report.update(ok=not errors, errors=errors, sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('zip')
    parser.add_argument('--report')
    args = parser.parse_args()
    try:
        report = validate_archive(args.zip)
    except (OSError, ValueError, yaml.YAMLError, zipfile.BadZipFile) as exc:
        report = {'ok': False, 'errors': [str(exc)]}
    output = json.dumps(report, ensure_ascii=False, indent=2)
    print(output)
    if args.report:
        Path(args.report).write_text(output + '\n', encoding='utf-8')
    return 0 if report['ok'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
