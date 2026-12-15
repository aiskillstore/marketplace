"""Generate opt-in workspace hooks and keep event processing local."""
import hashlib
import shlex
import sys

CLIENTS = ('codex', 'claude', 'antigravity', 'copilot')


def rules(script, root, client):
    cmd = shlex.join([sys.executable, '-I', str(script), '--root', str(root)])

    def command(action):
        return dict(type='command', command=cmd+' '+action+' '+client, timeout=3)

    if client == 'copilot':
        def entry(action):
            # A missing local helper in a remote checkout must never block startup.
            return dict(type='command', bash=cmd+' '+action+' || true', timeoutSec=3)
        hooks = {'sessionStart': [entry('hook copilot')]}
        return {'version': 1, 'hooks': hooks}

    if client == 'antigravity':
        hooks = {'SessionStart': [command('hook')]}
    else:
        hooks = {'SessionStart': [dict(matcher='^(startup|resume|fork|clear|compact)$',
                                      hooks=[command('hook')])]}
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
                f'BACKONTHREAD_SESSION={session} and pass --session-source hook before the operation. Never save or share this prefix.\n' + text)
        if client == 'antigravity':
            return {'injectSteps': [{'systemMessage': {'systemMessage': text}}]}
        return {'additionalContext': text}
    return {'hookSpecificOutput': {'hookEventName': 'SessionStart', 'additionalContext': text}}
