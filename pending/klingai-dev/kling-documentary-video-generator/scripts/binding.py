"""Explicit browser sign-in. Only the OS credential manager holds the issued key."""
import base64
import ctypes as ct
import hashlib
import http.client
import json
import math
import os
import secrets
import sys
import time
import uuid
from urllib.parse import urljoin, urlsplit
from auth import META, Stop, require
from safety import linked

CONSOLE = {"cn": "klingai.com", "sg": "kling.ai"}
FAILED = "Binding incomplete. Check the official Kling account page and bind again."
SECURE = "System credential store unavailable. Configure it or use a private host credential."


REMOVE = object()
PREPARE = object()


def mac_store(service, value):
    sec = ct.CDLL("/System/Library/Frameworks/Security.framework/Security")
    cf = ct.CDLL("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation")
    if value is PREPARE:
        # Only test whether the native APIs exist. Do not read any credential.
        require(all(hasattr(sec, n) for n in ("SecKeychainFindGenericPassword",
                "SecKeychainAddGenericPassword", "SecKeychainItemModifyAttributesAndData",
                "SecKeychainItemDelete")), SECURE)
        return
    name, user = service.encode(), b"default"
    args = (None, len(name), name, len(user), user)
    size, ptr, item = ct.c_uint32(), ct.c_void_p(), ct.c_void_p()
    try:
        read = value is None
        status = sec.SecKeychainFindGenericPassword(*args, ct.byref(size) if read else None,
                                                   ct.byref(ptr) if read else None, ct.byref(item))
        if status == -25300:
            if read or value is REMOVE:
                return None
            buf = value.encode()
            require(sec.SecKeychainAddGenericPassword(*args, len(buf), buf, None) == 0, SECURE)
            return
        require(status == 0 and item.value, SECURE)
        if value is REMOVE:
            require(sec.SecKeychainItemDelete(item) == 0, SECURE)
            return
        if read:
            return ct.string_at(ptr, size.value).decode()
        buf = value.encode()
        require(sec.SecKeychainItemModifyAttributesAndData(item, None, len(buf), buf) == 0, SECURE)
    finally:
        if ptr.value:
            sec.SecKeychainItemFreeContent(None, ptr)
        if item.value:
            cf.CFRelease(item)


def vault(region, value=None):
    require(region in CONSOLE, SECURE)
    # Exact service and account, never a wildcard or a user-supplied identifier.
    service = "com.klingai.kling-documentary-video-generator.v1." + region
    try:
        if sys.platform == "darwin":
            return mac_store(service, value)
        if os.name == "nt":
            from keyring.backends.Windows import WinVaultKeyring as Store
        elif sys.platform.startswith("linux"):
            from keyring.backends.SecretService import Keyring as Store
        else:
            raise Stop(SECURE)
        backend = Store()
        if value is PREPARE:
            return
        if value is REMOVE:
            try:
                backend.delete_password(service, "default")
            except Exception:
                # Some stores report "not found" as a deletion error.
                if backend.get_password(service, "default") is not None:
                    raise
            return
        if value is None:
            return backend.get_password(service, "default")
        backend.set_password(service, "default", value)
    except Exception:
        raise Stop(SECURE) from None


def open_page(url):
    if sys.platform == "darwin":
        cf = ct.CDLL("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation")
        ls = ct.CDLL("/System/Library/Frameworks/CoreServices.framework/CoreServices")
        create = cf.CFURLCreateWithBytes
        create.restype = ct.c_void_p
        create.argtypes = [ct.c_void_p, ct.c_char_p, ct.c_long, ct.c_uint32, ct.c_void_p]
        raw = url.encode()
        ref = ct.c_void_p(create(None, raw, len(raw), 0x08000100, None))
        require(ref.value, FAILED)
        try:
            require(ls.LSOpenCFURLRef(ref, None) == 0, FAILED)
        finally:
            cf.CFRelease(ref)
    elif os.name == "nt":
        os.startfile(url)
    else:
        gio = ct.CDLL("libgio-2.0.so.0")
        require(gio.g_app_info_launch_default_for_uri(url.encode(), None, None), FAILED)


def post(client, action, body, timeout):
    conn = http.client.HTTPSConnection(CONSOLE[client.region], timeout=min(timeout, 30))
    try:
        conn.request("POST", "/console/api/auth/skill/" + action, json.dumps(body).encode(),
                     {"Content-Type": "application/json", "User-Agent": client.agent})
        res = conn.getresponse()
        raw = res.read(65537)
        require(len(raw) <= 65536, FAILED)
        obj = json.loads(raw)
        require(isinstance(obj, dict), FAILED)
        code = obj.get("code")
        require(str(code) != "42601", "Update the skill before binding.")
        require(200 <= res.status < 300 and (code is None or str(code) in ("0", "200")), FAILED)
        data = obj.get("data", obj)
        require(isinstance(data, dict), FAILED)
        return data
    finally:
        conn.close()


def pick(obj, *names):
    return next((obj[k] for k in names if obj.get(k)), None)


def seconds(value):
    n = float(value)
    require(math.isfinite(n) and n > 0, FAILED)
    return min(600, n)


def authorize(client):
    host = CONSOLE[client.region]
    verifier = secrets.token_urlsafe(48)
    digest = hashlib.sha256(verifier.encode()).digest()
    init = dict(skillId=META["user_agent_name"], skillVersion=META["version"],
                clientInstanceId=str(uuid.uuid4()), deviceName="Kling Desktop", hostname="unknown",
                platform={"darwin":"macOS", "win32":"Windows"}.get(sys.platform, "Linux"),
                requestedScopes=["kling.openapi.invoke"], codeChallengeMethod="S256",
                codeChallenge=base64.urlsafe_b64encode(digest).decode().rstrip("="))
    data = post(client, "init-sessions", init, 30)
    sid = pick(data, "sessionId", "session_id", "bind_session_id", "id")
    device = pick(data, "deviceCode", "device_code")
    href = pick(data, "verificationUriComplete", "verification_uri_complete", "verificationUri",
                "verification_uri", "authorize_url", "authorization_url", "qr_url")
    require(sid and device and isinstance(href, str) and href.isascii() and href.isprintable()
            and "\\" not in href and " " not in href, FAILED)
    url = urljoin("https://" + host + "/", href)
    u = urlsplit(url)
    require(u.scheme == "https" and u.hostname and u.username is None and u.port in (443, None)
            and (u.hostname == host or u.hostname.endswith("." + host)), FAILED)
    end = time.monotonic() + seconds(data.get("expiresIn", 600))
    open_page(url)
    while True:
        remaining = end - time.monotonic()
        require(remaining > 0, FAILED)
        result = post(client, "exchange", dict(sessionId=sid, deviceCode=device,
                                               codeVerifier=verifier), remaining)
        require(time.monotonic() < end, FAILED)
        state = str(pick(result, "status", "state", "bind_status", "phase")).upper()
        if state == "ISSUED":
            cred = result.get("credential", result)
            key = pick(cred, "apiKey", "api_key", "apikey")
            require(str(cred.get("type", result.get("type",""))).upper() == "API_KEY" and isinstance(key, str)
                    and 0 < len(key) <= 2048 and key.isascii() and key.isprintable() and " " not in key, FAILED)
            return key
        require(state == "PENDING", FAILED)
        if "expiresIn" in result:
            end = min(end, time.monotonic() + seconds(result["expiresIn"]))
        interval = seconds(result.get("pollAfterSeconds", data.get("interval", 5)))
        time.sleep(max(0, min(end - time.monotonic(), max(1, interval))))


def connect(client, root, command):
    marker = root / (client.region + ".epoch")
    require(not linked(marker) and (not marker.exists() or
            (marker.is_file() and marker.stat().st_nlink == 1 and marker.stat().st_size <= 128)), SECURE)
    client.source = "host" if client.key else "none"
    client.epoch = marker.read_text("ascii") if marker.exists() else "initial"
    if command in ("bind", "unbind"):
        if command == "bind":
            require(not client.key, "Host credential active. Disable it privately before browser binding.")
        # Rotate BEFORE opening the browser, even for a failed or same-key rebind.
        epoch = secrets.token_hex(32)
        stage = root / (epoch + ".tmp")
        try:
            with stage.open("x", encoding="ascii") as f:
                f.write(epoch)
                f.flush()
                os.fsync(f.fileno())
            os.replace(stage, marker)
        finally:
            stage.unlink(missing_ok=True)
        try:
            if command == "unbind":
                vault(client.region, REMOVE)
                require(vault(client.region) is None, SECURE)
                return dict(status="local_binding_removed", region=client.region, generation_tasks=0,
                            host_credential_active=bool(client.key), server_revoked=False)
            vault(client.region, PREPARE)
            record = json.dumps(dict(epoch=epoch, key=authorize(client)))
            vault(client.region, record)
            require(vault(client.region) == record, SECURE)
        except Stop:
            raise
        except Exception:
            raise Stop(FAILED) from None
        return dict(status="bound", region=client.region, generation_tasks=0,
                    requires_new_preview=True, requires_new_confirmation=True)
    if not client.key and marker.exists():
        saved = json.loads(vault(client.region) or "{}")
        if saved.get("epoch") == client.epoch and saved.get("key"):
            client.key = saved["key"]
            client.source = "system"
    if command == "auth":
        return dict(status="configured" if client.key else "unbound", source=client.source,
                    region=client.region, generation_tasks=0)
    client.authorized()
