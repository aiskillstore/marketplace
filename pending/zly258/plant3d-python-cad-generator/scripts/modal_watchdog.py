# -*- coding: utf-8 -*-
"""Read-only monitor for dialogs belonging to the explicitly launched CAD PID.

Security, save, recovery and error dialogs are never accepted or dismissed.
The caller may pause until the operator handles the displayed dialog.
"""

import ctypes
import os
import threading
import time
from ctypes import wintypes
from typing import Optional, Set

user32 = ctypes.windll.user32 if os.name == "nt" else None
WNDENUMPROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM) if user32 else None


def _get_window_text(hwnd: int) -> str:
    length = user32.GetWindowTextLengthW(hwnd)
    if length <= 0:
        return ""
    buff = ctypes.create_unicode_buffer(length + 1)
    user32.GetWindowTextW(hwnd, buff, length + 1)
    return buff.value


def _get_class_name(hwnd: int) -> str:
    buff = ctypes.create_unicode_buffer(256)
    user32.GetClassNameW(hwnd, buff, 256)
    return buff.value


def _get_window_pid(hwnd: int) -> int:
    pid = wintypes.DWORD()
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    return int(pid.value)


class ModalWatchdog:
    """Identify visible modal dialogs without injecting inputs."""

    def __init__(self, target_pids: Optional[Set[int]] = None, poll_interval: float = 0.35, verbose: bool = True):
        self.target_pids = set(target_pids or [])
        self.poll_interval = poll_interval
        self.verbose = verbose
        self._stop_event = threading.Event()
        self._thread = None
        self._reported_windows = set()
        self.last_dialog = None

    def add_target_pid(self, pid: int):
        if pid > 0:
            self.target_pids.add(pid)

    def start(self):
        if user32 is None:
            raise RuntimeError("Dialog monitor requires Windows")
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._run_loop, name="ModalWatchdogThread", daemon=True)
        self._thread.start()

    def stop(self):
        self._stop_event.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=2.0)

    def __enter__(self):
        self.start()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        self.stop()

    def _run_loop(self):
        while not self._stop_event.is_set():
            try:
                self._scan_and_handle_dialogs()
            except Exception as exc:
                if self.verbose:
                    print(f"[dialog monitor] {exc}")
            self._stop_event.wait(self.poll_interval)

    def _scan_and_handle_dialogs(self):
        if not self.target_pids:
            return
        seen = set()

        def enum_windows_callback(hwnd, _lparam):
            if (user32.IsWindow(hwnd) and user32.IsWindowVisible(hwnd)
                    and _get_class_name(hwnd) == "#32770"
                    and _get_window_pid(hwnd) in self.target_pids):
                seen.add(hwnd)
                title = _get_window_text(hwnd).strip()
                self.last_dialog = title
                if hwnd not in self._reported_windows and self.verbose:
                    print(f"[dialog monitor] Operator action required: {title!r}; no input sent.")
            return True

        user32.EnumWindows(WNDENUMPROC(enum_windows_callback), 0)
        self._reported_windows = seen
        if not seen:
            self.last_dialog = None
