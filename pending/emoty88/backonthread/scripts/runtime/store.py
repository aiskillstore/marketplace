"""Explicit, reversible opt-in to a user-local SQLite registry."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import sqlite3
import tempfile
import uuid

HOME = Path(os.getenv('BACKONTHREAD_HOME') or Path.home()/'.local/state/backonthread').expanduser().absolute()
DB = HOME/'registry.db'


def write_json(path, value):
    with tempfile.NamedTemporaryFile(dir=path.parent, mode='w', delete=False) as stream:
        tmp = Path(stream.name)
        try:
            json.dump(value, stream, ensure_ascii=False, indent=2)
            stream.write('\n')
            stream.flush()
            os.fsync(stream.fileno())
            stream.close()
            os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)


class Registry:
    @contextmanager
    def transaction(self, write=False, create=False):
        if HOME.is_symlink() or DB.is_symlink():
            raise ValueError('Linked registry is unsupported')
        if create:
            HOME.mkdir(mode=0o700, parents=True, exist_ok=True)
            if not DB.exists():
                DB.touch(mode=0o600, exist_ok=False)
        uri = DB.as_uri() + ('?mode=rw' if write else '?mode=ro')
        con = sqlite3.connect(uri, uri=True, timeout=2, isolation_level=None)
        try:
            con.row_factory = sqlite3.Row
            con.execute('BEGIN IMMEDIATE' if write else 'BEGIN')
            if create:
                con.execute('CREATE TABLE IF NOT EXISTS projects '
                            '(id TEXT PRIMARY KEY, root TEXT UNIQUE NOT NULL, state TEXT NOT NULL)')
            yield Transaction(con)
            con.commit()
        finally:
            con.close()


class Transaction:
    def __init__(self, con):
        self.con = con

    def registry(self):
        # Never watch a stale path after a move or an interrupted migration.
        roots = {}
        for key, path in self.con.execute('SELECT id,root FROM projects'):
            marker = Path(path)/'.backonthread/state.json'
            try:
                if marker.resolve() != marker or marker.stat().st_size > 256:
                    continue
                if json.loads(marker.read_text()) == {'backonthread_sqlite_v1':key}:
                    roots[key] = path
            except (OSError, RuntimeError, ValueError):
                continue
        return roots

    def fetch(self, root, key):
        row = self.con.execute('SELECT state FROM projects WHERE id=? AND root=?',
                               (key, str(root))).fetchone()
        if not row:
            raise ValueError('Missing SQLite record or changed root. Check BACKONTHREAD_HOME and restore your backup.')
        return row[0]


def pointer(value):
    return isinstance(value, dict) and set(value) == {'backonthread_sqlite_v1'}


def read_record(path, ref):
    with Registry().transaction() as tx:
        return tx.fetch(path.parent.parent, ref['backonthread_sqlite_v1'])


def update(path, value):
    ref = json.loads(path.read_text())
    with Registry().transaction(True) as tx:
        key = ref['backonthread_sqlite_v1']
        tx.fetch(path.parent.parent, key)
        tx.con.execute('UPDATE projects SET state=? WHERE id=?', (json.dumps(value), key))


def transfer(path, mode, data):
    """The caller holds the project lock. Old clients reject a pointer as invalid state."""
    root = path.parent.parent
    ref = json.loads(path.read_text())
    if mode == 'sqlite' and not pointer(ref):
        key = uuid.uuid4().hex
        with Registry().transaction(True, True) as tx:
            previous = tx.con.execute('SELECT id,state FROM projects WHERE root=?', (str(root),)).fetchone()
            if previous:
                if json.loads(previous['state']) != data:
                    raise ValueError('Conflicting registry entry. Preserve both copies for review.')
                key = previous['id']
            else:
                tx.con.execute('INSERT INTO projects VALUES(?,?,?)', (key, str(root), json.dumps(data)))
        marker = {'backonthread_sqlite_v1':key}
        if json.loads(read_record(path, marker)) != data:
            raise ValueError('Registry verification failed')
        write_json(path, marker)
    elif mode == 'json' and pointer(ref):
        with Registry().transaction(True) as tx:
            key = ref['backonthread_sqlite_v1']
            if json.loads(tx.fetch(root, key)) != data:
                raise ValueError('Registry changed')
            write_json(path, data)
            tx.con.execute('DELETE FROM projects WHERE id=?', (key,))
    return {'storage':mode, 'stacks':len(data['stacks'])}


def backup(target):
    target = Path(target).absolute()
    with Registry().transaction() as tx, tempfile.TemporaryDirectory(dir=target.parent) as folder:
        dest = Path(folder)/'backup.db'
        dest.touch(mode=0o600)
        con = sqlite3.connect(dest)
        try:
            tx.con.backup(con)
            if con.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
                raise ValueError('Backup verification failed')
        finally:
            con.close()
        os.link(dest, target)
    return {'backup':'verified'}
