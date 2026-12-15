"""Small, bounded local requests. The dashboard never exposes control methods."""
import json
import socket


def endpoint(root):
    return root / 'monitor.sock'


def request(root, payload, timeout=0.4):
    address = endpoint(root)
    if not address.exists():
        return None
    with socket.socket(socket.AF_UNIX) as conn:
        conn.settimeout(timeout)
        try:
            conn.connect(str(address))
        except (FileNotFoundError, ConnectionRefusedError):
            return None
        conn.sendall(json.dumps(payload).encode() + b'\n')
        with conn.makefile('rb') as stream:
            return json.loads(stream.readline(262144))
