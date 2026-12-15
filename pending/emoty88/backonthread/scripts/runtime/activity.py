"""Metadata only. All edit intent and session correlation stays in process memory."""
import os
from pathlib import Path
import time

IGNORED = frozenset(('node_modules','__pycache__','venv','dist','target','build','vendor','coverage'))
LIMIT = 20000


def visible(path):
    return (not path.is_absolute() and bool(path.parts)
            and all(not part.startswith('.') and part not in IGNORED for part in path.parts)
            and path.suffix.lower() not in ('.pem','.key','.p12','.pfx')
            and len(str(path)) <= 512 and str(path).isprintable())


def scan(base, roots, stop):
    """Sample a single project, omitting nested roots, hidden paths and symlinks."""
    found = {}
    pending = [base]
    visited = 0
    while pending:
        folder = pending.pop()
        try:
            with os.scandir(folder) as entries:
                for entry in entries:
                    if stop.is_set():
                        return None
                    visited += 1
                    if visited > LIMIT:
                        return None
                    if entry.name.startswith('.') or entry.name in IGNORED or entry.is_symlink():
                        continue
                    path = Path(entry.path)
                    if path in roots:
                        continue
                    if entry.is_dir(follow_symlinks=False):
                        pending.append(path)
                    elif entry.is_file(follow_symlinks=False):
                        rel = path.relative_to(base)
                        if visible(rel):
                            stat = entry.stat(follow_symlinks=False)
                            found[str(rel)] = (stat.st_mtime_ns, stat.st_size)
        except OSError:
            return None  # An incomplete scan must never appear as mass deletions.
    return found


class Activity:
    def __init__(self, store, config):
        self.store = store
        self.config = config
        self.flags = config['monitoring']
        self.recent = {}
        self.days = config['privacy']['retention_days']
        with store.transaction(True) as tx:
            tx.con.execute('''CREATE TABLE IF NOT EXISTS monitor_events (
                id INTEGER PRIMARY KEY, at INTEGER NOT NULL, project TEXT NOT NULL,
                client TEXT NOT NULL, kind TEXT NOT NULL, path TEXT NOT NULL)''')
            tx.con.execute('CREATE INDEX IF NOT EXISTS monitor_time ON monitor_events(at)')
        self.prune()

    def prune(self):
        with self.store.transaction(True) as tx:
            tx.con.execute('DELETE FROM monitor_events WHERE at < ?', (int(time.time())-86400*self.days,))
        self.expire()

    def expire(self):
        cutoff = time.monotonic() - self.config['conflict_seconds']
        self.recent = {k:v for k,v in self.recent.items() if v[0] > cutoff}

    def log(self, rows):
        if rows:
            with self.store.transaction(True) as tx:
                now = int(time.time())
                tx.con.executemany('INSERT INTO monitor_events(at,project,client,kind,path) VALUES(?,?,?,?,?)',
                                   [(now, *row) for row in rows])
                tx.con.execute('DELETE FROM monitor_events WHERE id <= (SELECT MAX(id)-50000 FROM monitor_events)')

    def summary(self):
        with self.store.transaction() as tx:
            rows = tx.con.execute('SELECT at,project,client,kind,path FROM monitor_events ORDER BY id DESC LIMIT 30')
            return [dict(row) for row in rows]

    def event(self, data):
        client, session, action = data['client'], data['session'], data['event']
        if client not in ('codex', 'claude', 'antigravity', 'copilot') or action not in ('session','before','after'):
            raise ValueError('Unexpected event')
        if not isinstance(session,str) or len(session) != 64:
            raise ValueError('Missing identity')
        with self.store.transaction() as tx:
            registry = tx.registry()
        roots = {}
        for key, root in registry.items():
            roots.setdefault(Path(root), key)
        cwd = Path(data['cwd']).resolve()
        base = max((r for r in roots if cwd.is_relative_to(r)), key=lambda r:len(r.parts), default=None)
        if not base or registry.get(data['scope']) != str(base):
            return {}
        project = base.name
        if action == 'session':
            if self.flags['agent_activity']:
                self.log([(project,client,'session','')])
            return {}
        self.expire()
        conflicts = 0
        rows = []
        for raw in dict.fromkeys(data['paths'][:64]):
            path = (cwd / raw).resolve()
            target = max((r for r in roots if path.is_relative_to(r)), key=lambda r:len(r.parts), default=None)
            if not target or not visible(path.relative_to(target)):
                continue
            rel = str(path.relative_to(target))
            if self.flags['conflict_detection']:
                previous = self.recent.get(path)
                if action == 'before' and previous and previous[1] != session:
                    conflicts += 1
                    rows.append((target.name,client,'overlap',rel))
                self.recent[path] = (time.monotonic(), session)
            if action == 'after' and self.flags['agent_activity']:
                rows.append((target.name,client,'edit tool',rel))
        self.log(rows)
        return {'overlap': conflicts}
