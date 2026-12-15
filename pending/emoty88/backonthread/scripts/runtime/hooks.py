"""Generate opt-in workspace hooks and keep event processing local."""
import hashlib
import json
from pathlib import Path
import re
import shlex
import sys
import sqlite3

from . import store
from .ipc import endpoint, request

CLIENTS = ('codex', 'claude', 'antigravity', 'copilot')


def rules(script, root, client, edits=False):
    cmd = shlex.join([sys.executable, '-I', str(script), '--root', str(root)])

    def command(action):
        return dict(type='command', command=cmd+' '+action+' '+client, timeout=3)

    if client == 'copilot':
        def entry(action):
            # A missing local helper in a remote checkout must never deny an edit.
            return dict(type='command', bash=cmd+' '+action+' || true', timeoutSec=3)
        hooks = {'sessionStart': [entry('hook copilot')]}
        if edits:
            for name, phase in [('preToolUse', 'before'), ('postToolUse', 'after')]:
                hooks[name] = [dict(entry('edit-hook copilot '+phase),
                                    matcher='create|edit|str_replace_editor|apply_patch')]
        return {'version': 1, 'hooks': hooks}

    if client == 'antigravity':
        hooks = {'SessionStart': [command('hook')]}
    else:
        hooks = {'SessionStart': [dict(matcher='^(startup|resume|fork|clear|compact)$',
                                      hooks=[command('hook')])]}
    if edits:
        match = {'codex': '^apply_patch$', 'claude': '^(Edit|Write|MultiEdit)$',
                 'antigravity': 'write_file|edit_file'}[client]
        for name in ('PreToolUse', 'PostToolUse'):
            hooks[name] = [dict(matcher=match, hooks=[command('edit-hook')])]
    return {'backonthread' if client == 'antigravity' else 'hooks': hooks}


def compatible_copy(client, event):
    # Copilot may also read Claude settings and send a second, compatible event.
    return client == 'claude' and 'timestamp' in event and 'transcript_path' not in event


def startup_session(client, event):
    if client == 'antigravity':
        if event.get('hookEventName') != 'SessionStart':
            return None
        raw = event.get('conversationId')
    elif client == 'copilot':
        if event.get('source') not in ('startup', 'resume', 'new'):
            return None
        raw = event.get('sessionId')
    elif event.get('hook_event_name') == 'SessionStart' and not compatible_copy(client, event):
        return event.get('session_id')
    else:
        return None
    if isinstance(raw, str) and raw.strip():
        return client + '-' + hashlib.sha256((client+':'+raw.strip()).encode()).hexdigest()[:32]


def context_output(client, session, text):
    if client in ('antigravity', 'copilot'):
        text = (f'For this chat only, prefix every BackOnThread helper invocation with '
                f'BACKONTHREAD_SESSION={session}. Never save or share this prefix.\n' + text)
        if client == 'antigravity':
            return {'injectSteps': [{'systemMessage': {'systemMessage': text}}]}
        return {'additionalContext': text}
    return {'hookSpecificOutput': {'hookEventName': 'SessionStart', 'additionalContext': text}}


def targets(client, event):
    if client == 'antigravity':
        call = event['toolCall']
        return [call['args']['Path']] if call['name'] in ('write_file', 'edit_file') else []
    if client == 'copilot':
        tool, args = event['toolName'], event['toolArgs']
        if isinstance(args, str):
            args = json.loads(args)
        if tool in ('create', 'edit', 'str_replace_editor'):
            if tool == 'str_replace_editor' and args.get('command') == 'view':
                return []
            return [args.get('path') or args.get('file_path')]
        if tool != 'apply_patch':
            return []
        patch = args.get('patch') or args.get('input', '')
    elif client == 'codex' and event['tool_name'] == 'apply_patch':
        patch = event['tool_input']['command']
    elif client == 'claude' and event['tool_name'] in ('Edit','Write','MultiEdit'):
        return [event['tool_input']['file_path']]
    else:
        return []
    return re.findall(r'^\*\*\* (?:Update File|Add File|Delete File|Move to): (.+)$',
                      patch, flags=re.MULTILINE)


def notify(root, event, client, phase=None):
    if not endpoint(store.HOME).exists() or compatible_copy(client, event):
        return
    try:
        cwd = Path(event['cwd'])
        if not cwd.is_absolute() or not cwd.resolve().is_relative_to(root):
            return
        with store.Registry().transaction() as tx:
            scope = next((k for k,p in tx.registry().items() if p == str(root)),None)
        if not scope:
            return
        paths = []
        if phase != 'session':
            if client != 'copilot':
                field = 'hookEventName' if client == 'antigravity' else 'hook_event_name'
                phase = {'PreToolUse':'before', 'PostToolUse':'after'}[event[field]]
            if phase not in ('before', 'after'):
                return
            paths = [p for p in targets(client, event) if isinstance(p, str) and 0 < len(p)<=1024][:64]
            if not paths:
                return
        raw = event[{'antigravity':'conversationId', 'copilot':'sessionId'}.get(client, 'session_id')]
        if not raw.strip():
            return
        session = hashlib.sha256((client + ':' + raw).encode()).hexdigest()
        result = request(store.HOME, dict(op='event', client=client, session=session,
                         event=phase, scope=scope, cwd=str(cwd), paths=paths))
        if client in ('codex', 'claude') and phase == 'before' and result and result.get('overlap'):
            return {'hookSpecificOutput': {'hookEventName':'PreToolUse',
                'additionalContext':'BackOnThread overlap. Another session recently targeted this file. Check the diff before editing.'}}
    except (OSError, TypeError, KeyError, ValueError, AttributeError, sqlite3.Error):
        return
