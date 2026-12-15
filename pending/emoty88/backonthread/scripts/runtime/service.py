"""Explicit service lifecycle and macOS user login registration."""
import fcntl
import json
import os
from pathlib import Path
import subprocess
import sys
import time

from . import settings
from .ipc import request, endpoint
from .store import Registry

LABEL = 'local.backonthread.monitor'
DOMAIN = f'gui/{os.getuid()}'


def login_path():
    return Path.home() / 'Library/LaunchAgents' / (LABEL + '.plist')


def command(root):
    return [sys.executable, '-I', str(Path(__file__).resolve().parents[1]/'backonthread.py'), 'service', '_run']


def login_definition(root):
    return dict(Label=LABEL, ProgramArguments=command(root), WorkingDirectory=str(root),
                EnvironmentVariables={'BACKONTHREAD_HOME':str(root)},
                RunAtLoad=True, KeepAlive={'SuccessfulExit': False}, ProcessType='Background',
                ThrottleInterval=15)


def launchctl(*args, check=True):
    result = subprocess.run(['/bin/launchctl', *args], capture_output=True, text=True, timeout=10)
    if check and result.returncode:
        raise OSError(result.stderr.strip() or 'launchctl failed')
    return result.returncode == 0


def plist(data, fmt):
    # Use the native macOS encoder without requiring a Python XML extension.
    result = subprocess.run(['/usr/bin/plutil', '-convert', fmt, '-o', '-', '--', '-'],
                            input=data, capture_output=True, timeout=5)
    if result.returncode:
        raise ValueError('Invalid login property list')
    return result.stdout


def check_login(root):
    path = login_path()
    if path.is_symlink():
        raise ValueError('Unexpected login file symlink')
    if not path.exists():
        return False
    info = json.loads(plist(path.read_bytes(), 'json'))
    if info.get('Label') != LABEL or info.get('WorkingDirectory') != str(root):
        raise ValueError('Login registration belongs to a different installation')
    return True


def unregister(root):
    if not check_login(root):
        return
    name = DOMAIN + '/' + LABEL
    if launchctl('print', name, check=False):
        launchctl('bootout', name)
    login_path().unlink()


def register(root):
    if sys.platform != 'darwin':
        raise ValueError('Login registration requires macOS')
    path = login_path()
    if check_login(root):
        unregister(root)
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = plist(json.dumps(login_definition(root)).encode(), 'xml1')
    with path.open('xb') as output:
        output.write(raw)
    try:
        launchctl('bootstrap', DOMAIN, str(path))
    except Exception:
        path.unlink(missing_ok=True)
        raise


def status(root):
    config = settings.read(root)
    info = request(root, {'op':'status'}, timeout=1) or {'running':False}
    return dict(mode=config['service']['mode'], login_registered=check_login(root),
                monitoring=config['monitoring'], retention_days=config['privacy']['retention_days'], **info)


def wait_for(root, running, process=None):
    for _ in range(80):
        if process is not None and process.poll() is not None:
            raise OSError('Monitor exited during startup. Check the database and dashboard port.')
        if not running and not endpoint(root).exists():
            return
        if running and request(root, {'op':'status'}, timeout=1):
            return
        time.sleep(0.075)
    raise OSError('Monitor did not reach the requested state')


def stop(root):
    if request(root, {'op':'stop'}, timeout=1):
        wait_for(root, False)


def start(root, mode):
    if mode == 'always-on':
        if not check_login(root):
            raise ValueError('Login job absent. Run service enable explicitly.')
        if launchctl('print', DOMAIN+'/'+LABEL, check=False):
            launchctl('kickstart', DOMAIN+'/'+LABEL)
        else:
            launchctl('bootstrap', DOMAIN, str(login_path()))
        wait_for(root, True)
    else:
        process = subprocess.Popen(command(root), cwd=root, stdin=subprocess.DEVNULL,
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                   start_new_session=True)
        try:
            wait_for(root, True, process)
        except Exception:
            if process.poll() is None:
                process.terminate()
                process.wait(timeout=4)
            raise


def configure(root, mode, run_now=False):
    if mode == 'disabled':
        # Stop first, even if a hand-edited preference is invalid.
        stop(root)
        unregister(root)
        config = settings.defaults()
        try:
            config['privacy'] = settings.read(root)['privacy']
        except ValueError:
            pass
        settings.write(root, config)
        return
    previous = settings.read(root)
    active = previous['service']['mode']
    if mode == 'always-on' and sys.platform != 'darwin':
        raise ValueError('Login registration requires macOS')
    config = settings.read(root)
    config['service'] = settings.defaults(mode)['service']
    if active == 'disabled':
        config['monitoring'] = settings.defaults(mode)['monitoring']
    if request(root, {'op':'status'}):
        if active == mode and (mode != 'always-on' or check_login(root)):
            return
        stop(root)
    if mode != 'always-on':
        unregister(root)
    settings.write(root, config)
    try:
        if mode == 'always-on':
            register(root)
            wait_for(root, True)
        elif run_now:
            start(root, mode)
    except BaseException:
        if mode == 'always-on' and check_login(root):
            unregister(root)
        settings.write(root, previous if active != 'always-on' else settings.defaults())
        raise


def add_commands(commands):
    install = commands.add_parser('install', help='Choose optional monitoring. Standard is the default.')
    install.add_argument('--mode', choices=settings.MODES)
    install.add_argument('--learn-more', action='store_true')
    service = commands.add_parser('service', help='Manage optional monitoring')
    service.add_argument('operation', metavar='ACTION',
                         choices=('status','start','stop','enable','disable','info','_run'),
                         help='status, start, stop, enable (macOS login), disable, info')


def manage(root, args):
    operation = getattr(args, 'operation', 'install')
    if operation == '_run':
        from .monitor import serve
        serve(root)
        return
    if operation == 'info' or getattr(args,'learn_more',False):
        print(settings.INFO)
        return
    if operation == 'status':
        print(json.dumps(status(root), indent=2))
        return
    mode = None
    if operation == 'install':
        mode = args.mode
        if not mode and sys.stdin.isatty():
            try:
                mode = settings.choose()
            except EOFError:
                mode = 'disabled'
    if root.is_symlink():
        raise ValueError('Linked registry directory')
    if mode in ('on-demand','always-on') or operation in ('start','enable'):
        with Registry().transaction() as tx:
            if not tx.registry():
                raise ValueError('Use storage sqlite for a project before enabling monitoring')
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (root/'service.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if operation == 'install':
            if mode is not None or not (root/'settings.json').exists():
                configure(root, mode or 'disabled')
        elif operation == 'stop':
            stop(root)
        elif operation == 'disable':
            configure(root, 'disabled')
        elif operation == 'enable':
            configure(root, 'always-on')
        elif operation == 'start':
            config = settings.read(root)
            mode = config['service']['mode']
            if mode == 'always-on':
                if not request(root, {'op':'status'}):
                    start(root, mode)
            else:
                configure(root, 'on-demand', run_now=True)
        print(json.dumps(status(root), indent=2))
