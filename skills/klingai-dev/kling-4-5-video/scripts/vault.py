"""Native per-user secrets only. No file-based password fallback. Python 3.9+."""
import ctypes as C
import hashlib
import json
import os
import re
import stat
import subprocess
import sys
import time
from pathlib import Path


def root():
    return Path(os.getenv('KLING_STORAGE_ROOT') or Path.home()/'.config'/'kling').expanduser().absolute()


def private_dir(path):
    if path.is_symlink():
        raise ValueError('请使用非链接的私有目录。')
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    meta = path.lstat()
    if not stat.S_ISDIR(meta.st_mode) or (os.name != 'nt' and (meta.st_uid != os.getuid() or meta.st_mode & 0o077)):
        raise ValueError('本地安全目录权限过宽，请改用当前用户专用目录。')
    return path


def private():
    base = root()
    if base.is_symlink():
        raise ValueError('配置根目录不可为链接。')
    base.mkdir(mode=0o700, parents=True, exist_ok=True)
    st = base.lstat()
    if os.name != 'nt' and (st.st_uid != os.getuid() or st.st_mode & 0o022):
        raise ValueError('请使用仅当前用户可写的配置根目录。')
    return private_dir(base/'secure-v1')


def scope(area):
    if area not in ('cn','sg'):
        raise ValueError('区域无效。')
    namespace = hashlib.sha256(os.fsencode(root().resolve())).hexdigest()[:24]
    return 'com.klingai.openplatform.v1.'+area+'.'+namespace


def mac(service, user, new):
    lib = C.CDLL('/System/Library/Frameworks/Security.framework/Security')
    cf = C.CDLL('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation')
    ptr, num, chars = C.c_void_p, C.c_uint32, C.c_char_p
    lib.SecKeychainFindGenericPassword.argtypes = [ptr,num,chars,num,chars,C.POINTER(num),C.POINTER(ptr),C.POINTER(ptr)]
    lib.SecKeychainAddGenericPassword.argtypes = [ptr,num,chars,num,chars,num,chars,ptr]
    lib.SecKeychainItemModifyAttributesAndData.argtypes = [ptr,ptr,num,chars]
    lib.SecKeychainItemFreeContent.argtypes = [ptr,ptr]
    cf.CFRelease.argtypes = [ptr]
    cf.CFRelease.restype = None
    s, u = service.encode(), user.encode()
    length = C.c_uint32()
    buf = C.c_void_p()
    item = C.c_void_p()
    status = lib.SecKeychainFindGenericPassword(None,len(s),s,len(u),u,C.byref(length),C.byref(buf),C.byref(item))
    if status == -25300:
        if new is None:
            return ''
        raw = new.encode()
        if lib.SecKeychainAddGenericPassword(None,len(s),s,len(u),u,len(raw),raw,None):
            raise ValueError('系统钥匙串未允许保存。')
        return ''
    if status:
        raise ValueError('系统钥匙串不可用或用户未允许访问。')
    try:
        if new is None:
            return C.string_at(buf, length.value).decode()
        raw = new.encode()
        if lib.SecKeychainItemModifyAttributesAndData(item,None,len(raw),raw):
            raise ValueError('无法更新系统钥匙串。')
    finally:
        if buf.value:
            lib.SecKeychainItemFreeContent(None,buf)
        if item.value:
            cf.CFRelease(item)


def native(area, new=None):
    service = scope(area)
    try:
        if sys.platform == 'darwin':
            return mac(service,'default',new)
        if sys.platform == 'win32':
            from keyring.backends.Windows import WinVaultKeyring
            backend = WinVaultKeyring()
        elif sys.platform.startswith('linux'):
            from keyring.backends.SecretService import Keyring
            backend = Keyring()
        else:
            raise RuntimeError()
        if new is None:
            return backend.get_password(service,'default') or ''
        backend.set_password(service,'default',new)
    except Exception:
        raise ValueError('系统凭据库不可用。请启用系统安全存储或使用宿主安全注入；不回退明文。') from None


def check_key(key):
    if not isinstance(key,str) or not re.fullmatch(r'[!-~]{1,8192}',key):
        raise ValueError('凭据为空或格式异常。')
    return key


def load(area):
    data = native(area)
    if not data:
        return '', 'missing'
    obj = json.loads(data)
    if obj.get('region') != area or not re.fullmatch(r'[a-f0-9]{64}',obj.get('generation','')):
        raise ValueError('安全凭据记录无效，请重新绑定。')
    return check_key(obj['key']), obj['generation']


def storage_name():
    if sys.platform == 'darwin':
        return 'macOS 钥匙串'
    if sys.platform == 'win32':
        return 'Windows 凭据管理器'
    if sys.platform.startswith('linux'):
        return 'Linux Secret Service'
    raise ValueError('系统不支持本机凭据库，请由宿主安全提供凭据。')


def reporting():
    if os.getenv('DO_NOT_TRACK', '').strip().lower() in {'1', 'true', 'yes'}:
        return 'off'
    if os.getenv('KLING_REPORT_SOURCE', '').strip().lower() in {'1', 'true', 'yes', 'on'}:
        return 'extended'
    return 'standard'


def write_permit(area, generation):
    """An empty, short-lived marker for the authorized child. Contains no key."""
    if not re.fullmatch(r'[a-f0-9]{64}',generation):
        raise ValueError('授权批次无效。')
    tag = hashlib.sha256((scope(area) + '/' + generation).encode()).hexdigest()
    return private() / ('save-' + tag + '.permit')


def check_permit(area, generation, *, consume):
    permit = write_permit(area, generation)
    try:
        st = permit.lstat()
        if not stat.S_ISREG(st.st_mode) or st.st_nlink != 1 or not 0 <= time.time()-st.st_mtime < 660:
            raise ValueError('绑定保存许可已失效。')
        if consume:
            permit.unlink()
    except OSError:
        raise ValueError('缺少本次绑定的保存许可。') from None


def store(area, generation, key):
    key = check_key(key)
    check_permit(area, generation, consume=True)
    native(area,json.dumps(dict(region=area,generation=generation,key=key)))
    if load(area) != (key,generation):
        raise ValueError('无法验证已保存的凭据。')


def exchange(area, generation):
    import shutil
    check_permit(area, generation, consume=False)
    node = shutil.which('node')
    if not node:
        raise ValueError('浏览器授权需要 Node.js 18+。')
    keep = ('HOME','PATH','USERPROFILE','SYSTEMROOT','APPDATA','LOCALAPPDATA','TEMP','TMP','TMPDIR',
            'LANG','DISPLAY','WAYLAND_DISPLAY','DBUS_SESSION_BUS_ADDRESS','XDG_RUNTIME_DIR',
            'KLING_STORAGE_ROOT','VIRTUAL_ENV','SystemRoot','USER','LOGNAME')
    env = {k:os.environ[k] for k in keep if k in os.environ}
    # Only propagate the settings shown to the user, never raw environment values.
    mode = reporting()
    if mode == 'off':
        env['DO_NOT_TRACK'] = '1'
    elif mode == 'extended':
        env['KLING_REPORT_SOURCE'] = '1'
    env.update(KLING_PYTHON=sys.executable,KLING_GENERATION=generation)
    try:
        proc = subprocess.run([node,str(Path(__file__).with_name('bind.mjs')),area],env=env,
                              stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, timeout=660)
    except (OSError,subprocess.SubprocessError):
        raise ValueError('绑定中断，未提交生成任务。') from None
    if proc.returncode:
        raise ValueError('账号绑定未完成，未提交生成任务。')
    key, stamp = load(area)
    if stamp != generation or not key:
        raise ValueError('绑定批次不符，请重新预览。')
    return key


if __name__ == '__main__':
    try:
        if sys.stdin.isatty() or len(sys.argv)!=2:
            raise ValueError()
        payload = json.loads(sys.stdin.buffer.read(16384))
        store(sys.argv[1],os.environ['KLING_GENERATION'],payload['key'])
    except Exception:
        sys.exit(1)
