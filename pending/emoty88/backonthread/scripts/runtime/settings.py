"""Strict, per-installation configuration. Absence means Standard mode."""
import json
from .store import write_json as save

MODES = ('disabled', 'on-demand', 'always-on')
FEATURES = ('file_changes', 'agent_activity', 'conflict_detection')


def defaults(mode='disabled'):
    return {
        'service': {'mode': mode, 'start_at_login': mode == 'always-on'},
        'monitoring': {key: mode != 'disabled' for key in FEATURES},
        'privacy': {'retention_days': 30, 'store_prompts': False, 'store_file_contents': False},
        'scan_seconds': 15,
        'conflict_seconds': 300,
    }


def validate(data):
    template = defaults()
    if not isinstance(data, dict) or data.keys() != template.keys():
        raise ValueError('Invalid settings. See the runtime guide.')
    for key, value in template.items():
        if isinstance(value, dict):
            if not isinstance(data[key], dict) or data[key].keys() != value.keys():
                raise ValueError(f'Invalid {key} settings')
    mode = data['service']['mode']
    if mode not in MODES or data['service']['start_at_login'] is not (mode == 'always-on'):
        raise ValueError('Use service enable or disable to change login startup')
    flags = data['monitoring']
    if any(type(flag) is not bool for flag in flags.values()):
        raise ValueError('Monitoring switches must be booleans')
    privacy = data['privacy']
    if privacy['store_prompts'] is not False or privacy['store_file_contents'] is not False:
        raise ValueError('Content logging is unsupported')
    for value, low, high in ((data['scan_seconds'], 5, 3600),
                             (data['conflict_seconds'], 1, 3600),
                             (privacy['retention_days'], 1, 365)):
        if type(value) is not int or not low <= value <= high:
            raise ValueError(f'Expected a number between {low} and {high}')
    return data


def read(root):
    path = root / 'settings.json'
    return validate(json.loads(path.read_text())) if path.exists() else defaults()


def write(root, settings):
    save(root / 'settings.json', validate(settings))


INFO = """Optional local monitoring
Standard runs only the existing navigation and startup commands.
On demand runs after an explicit service start. Always on also starts at macOS login.
The monitor serves a loopback dashboard. Edit hooks require separate opt-in.
It samples file metadata and records timestamps, client, project, event and relative
paths in the local registry for 30 days by default. No prompts, file contents,
patches, raw session IDs or AI calls. Paths can still reveal sensitive names.
Scanning costs CPU, memory and disk I/O, especially in large projects.
Overlap warnings are advisory. Shell edits and external editors lack attribution.
Use service status for measured usage and service disable to remove auto-start
and stop recording. Remove project hooks separately. See the runtime guide."""


def choose():
    print('Optional local activity monitoring and edit warnings. Uses CPU and memory.')
    print('Records relative file paths locally. No AI calls. Enter keeps Standard mode.')
    while True:
        answer = input('[1] Standard (default)  [2] On demand  [3] Always on at login  [?] Details > ').strip()
        if answer in ('', '1', '2', '3'):
            return MODES[int(answer or 1) - 1]
        print(INFO)
