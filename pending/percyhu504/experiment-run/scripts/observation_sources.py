"""Read only the registered local paths. No broker claims, receipts or ACKs."""
from contextlib import closing
from hashlib import sha256
import json
from pathlib import Path
import socket
import sqlite3


BROKERS = ('events.sqlite', 'gpu-queue-guard/events.sqlite', 'gpu-admission/events.sqlite')


def relative(root, path):
    """Reject redirected paths, including parent links and '..' in a missing path."""
    path = Path(path)
    if path.is_absolute() or '..' in path.parts or (root / path).resolve() != root / path:
        raise ValueError(f'unexpected path under attempt: {path}')
    return path


def _object(pairs):
    if len(dict(pairs)) != len(pairs):
        raise ValueError('duplicate binding key')
    return dict(pairs)


def _binding(root, name):
    path = root / relative(root, name)
    if not path.exists():
        return None
    if not path.is_file():
        raise ValueError(f'expected regular {name}')
    return path.read_bytes()


def registration(root):
    """Freeze the observation scope for a wait, including pre-dispatch probe roots."""
    raw = _binding(root, 'observation.json')
    digest = sha256(raw).hexdigest() if raw is not None else None
    dispatch = _binding(root, 'dispatch.json')
    if dispatch is not None:
        saved = json.loads(dispatch, object_pairs_hook=_object)
        if (not isinstance(saved, dict) or digest is None
                or saved.get('observation_sha256') != digest):
            raise ValueError('dispatch.json does not match observation.json')
    if raw is None:
        return None, None, ()
    data = json.loads(raw, object_pairs_hook=_object)
    if (not isinstance(data, dict) or data.keys() != {'version', 'production', 'probes'}
            or type(data['version']) is not int or data['version'] != 1
            or not isinstance(data['probes'], list)):
        raise ValueError('invalid observation.json')
    queues = []
    for name in [data['production'], *data['probes']]:
        if not isinstance(name, str) or not name or name == '.' or str(Path(name)) != name:
            raise ValueError('expected canonical queue path')
        path = relative(root, name)
        if any(path.is_relative_to(p) or p.is_relative_to(path) for p in queues):
            raise ValueError('expected disjoint queues')
        queues.append(path)
    # Bind both files to the same observer window, even if a file disappears.
    return (digest, sha256(dispatch).hexdigest() if dispatch else None), queues[0], tuple(queues[1:])


def dispatcher(root, digest):
    raw = _binding(root, 'dispatch-start.json')
    if raw is None:
        return None
    start = json.loads(raw, object_pairs_hook=_object)
    if not isinstance(start, dict) or not digest or start.get('sha256') != digest:
        raise ValueError('dispatch-start.json does not match dispatch.json')
    return start


def alive(identity):
    """Check the Linux process identity recorded by experiment_supervisor."""
    pid = identity.get('pid') if isinstance(identity, dict) else None
    if type(pid) is not int or pid <= 0:
        return False
    try:
        stat = Path(f'/proc/{pid}/stat').read_text()
    except (FileNotFoundError, ProcessLookupError):
        return False
    fields = stat[stat.rfind(')') + 2:].split()
    return (fields[0] != 'Z' and fields[19] == identity.get('start_time')
            and identity.get('host_id') == socket.gethostname()
            and identity.get('boot_id') == Path('/proc/sys/kernel/random/boot_id').read_text().strip())


def pending(root, bases, seen):
    """Check all bound brokers. Return the oldest outstanding decision, never claim it."""
    events = []
    for base in dict.fromkeys(bases):
        if base is None:
            continue
        for name in BROKERS:
            path = relative(root, base / name)
            file = root / path
            if not file.exists():
                if path in seen:
                    raise ValueError(f'lost {path}')
                continue
            if not file.is_file():
                raise ValueError(f'unexpected path {path}')
            seen.add(path)
            # Do not follow redirected SQLite side files.
            for suffix in ('-wal', '-shm', '-journal'):
                relative(root, str(path) + suffix)
            # SQLite can create or modify shared-memory sidecars even in
            # mode=ro for WAL. Use rollback journals with this reader.
            with file.open('rb') as stream:
                if stream.read(20)[18:20] == b'\x02\x02':
                    raise ValueError(f'WAL needs a read-only event adapter: {path}')
            try:
                with closing(sqlite3.connect(file.as_uri() + '?mode=ro', uri=True, timeout=1)) as db:
                    event = db.execute("""
                        SELECT persisted_at, event_id, json_extract(payload, '$.event_type') AS kind
                        FROM events WHERE status IS NOT 'HANDLED' AND (
                            kind IS NULL OR kind NOT IN ('NEW_BEST', 'HEARTBEAT', 'EPOCH', 'MILESTONE')
                            OR json_type(payload, '$.allowed_actions') = 'array')
                        ORDER BY persisted_at, event_id LIMIT 1
                    """).fetchone()
            except sqlite3.Error as exc:
                raise ValueError(f'cannot read {path}: {exc}') from exc
            if event:
                at, key, kind = event
                if not all(isinstance(text, str) and text for text in (key, kind)):
                    raise ValueError(f'invalid event in {path}')
                events.append((at, key, str(path), kind))
    if events:
        _, key, source, kind = min(events)
        return dict(status=kind, source=source, event_id=key)
