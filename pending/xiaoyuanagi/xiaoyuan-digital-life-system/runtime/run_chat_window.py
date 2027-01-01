# -*- coding: utf-8 -*-
"""小袁数字生命 · 桌面私聊窗口（Tkinter，本地 7B + 统一运行时）。

用法：双击桌面快捷方式，或 pythonw run_chat_window.py
"""
from __future__ import annotations

import os
import queue
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

# 必须在 import torch/transformers 之前纠正 CUDA_VISIBLE_DEVICES=-1（用户级环境变量会屏蔽 CUDA）
from xiaoyuan_brain.device_env import configure_local_gpu_env  # noqa: E402
_BOOT_DEVICE = configure_local_gpu_env()
os.environ.setdefault("PYTHONIOENCODING", "utf-8")

try:
    import ctypes
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(1)
    except Exception:
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:
            pass
except Exception:
    pass

import tkinter as tk  # noqa: E402
from tkinter import font as tkfont  # noqa: E402
from tkinter import ttk  # noqa: E402

from xiaoyuan_brain.chat_agent import ChatAgent  # noqa: E402

APP_TITLE = "小袁 · 数字生命私聊"
BG = "#0f1218"
HEADER = "#151a24"
CARD = "#1a2230"
USER_BG = "#2b4f9e"
BOT_BG = "#1e2635"
TEXT = "#e9eef8"
MUTED = "#8b97ad"
ACCENT = "#5b8cff"
OK = "#39c27a"
WARN = "#f0b35b"
ERR = "#ff7a7a"


class ChatWindow:
    def __init__(self, root: tk.Tk, agent: ChatAgent) -> None:
        self.root = root
        self.agent = agent
        self.events: "queue.Queue[tuple]" = queue.Queue()
        self.busy = False
        self.loaded = False
        self.load_failed = False
        self.closing = False
        self.placeholder = True
        self.typing_row = None
        self.stream_row = None
        self.stream_label = None
        self.stream_col = None
        self.stream_has_text = False

        self._setup_window()
        self._build_ui()
        self._render_history()
        self._add_system("正在唤醒本地 7B 小脑…")
        self._start_load()
        self.root.after(200, self._ensure_visible)
        self.root.after(80, self._poll)

    def _ensure_visible(self) -> None:
        if self.closing:
            return
        try:
            self.root.deiconify()
            self.root.lift()
        except Exception:
            pass

    # ---------- 窗口 ----------
    def _setup_window(self) -> None:
        self.root.title(APP_TITLE)
        try:
            self.scale = max(1.0, float(self.root.winfo_fpixels("1i")) / 96.0)
        except Exception:
            self.scale = 1.0
        sw = self.root.winfo_screenwidth()
        sh = self.root.winfo_screenheight()
        w = min(int(560 * self.scale), sw - 40)
        h = min(int(820 * self.scale), int(sh * 0.80))
        x = max(10, (sw - w) // 2)
        y = max(10, int((sh - h) * 0.28))
        self.window_w = w
        self.root.geometry(f"{w}x{h}+{x}+{y}")
        self.root.minsize(min(int(440 * self.scale), sw - 40), min(int(620 * self.scale), sh - 80))
        self.root.configure(bg=BG)
        self.root.protocol("WM_DELETE_WINDOW", self._on_close)
        try:
            self.root.iconname("小袁")
        except Exception:
            pass
        self.font = self._pick_font()
        self.f_title = (self.font, 15, "bold")
        self.f_sub = (self.font, 9)
        self.f_body = (self.font, 11)
        self.f_meta = (self.font, 8)
        self.f_sys = (self.font, 9)
        self.f_btn = (self.font, 10, "bold")

    def px(self, v: float) -> int:
        return max(1, int(round(v * self.scale)))

    @staticmethod
    def _pick_font() -> str:
        try:
            fams = set(tkfont.families())
            for name in ("Microsoft YaHei UI", "Microsoft YaHei", "Segoe UI"):
                if name in fams:
                    return name
        except Exception:
            pass
        return "TkDefaultFont"

    # ---------- UI ----------
    def _build_ui(self) -> None:
        px = self.px
        # Header
        hdr = tk.Frame(self.root, bg=HEADER, height=px(64))
        hdr.pack(fill="x", side="top")
        hdr.pack_propagate(False)
        left = tk.Frame(hdr, bg=HEADER)
        left.pack(side="left", padx=px(16), pady=px(8))
        tk.Label(left, text="小袁", font=self.f_title, fg=TEXT, bg=HEADER).pack(anchor="w")
        self.subtitle = tk.Label(left, text="本地 7B 可塑小脑 · 末那识连续自我 · 私聊",
                                 font=self.f_sub, fg=MUTED, bg=HEADER)
        self.subtitle.pack(anchor="w")
        right = tk.Frame(hdr, bg=HEADER)
        right.pack(side="right", padx=px(12))
        self.dot = tk.Canvas(right, width=px(12), height=px(12), bg=HEADER, highlightthickness=0)
        self.dot.pack(side="left", padx=(0, px(5)))
        self._dot_id = self.dot.create_oval(px(2), px(2), px(10), px(10), fill=WARN, outline="")
        self.status_top = tk.Label(right, text="唤醒中", font=self.f_sub, fg=MUTED, bg=HEADER)
        self.status_top.pack(side="left")
        self.clear_top = tk.Button(right, text="清屏", font=self.f_sub, fg=MUTED, bg=HEADER,
                                   activebackground=HEADER, activeforeground=TEXT,
                                   relief="flat", bd=0, cursor="hand2", command=self._clear_view)
        self.clear_top.pack(side="left", padx=(px(12), 0))

        # Chat area
        body = tk.Frame(self.root, bg=BG)
        body.pack(fill="both", expand=True, side="top")
        self.canvas = tk.Canvas(body, bg=BG, highlightthickness=0, bd=0)
        style = ttk.Style(self.root)
        try:
            style.theme_use("clam")
        except Exception:
            pass
        style.configure("XiaoYuan.Vertical.TScrollbar", background=CARD, troughcolor=BG,
                        bordercolor=BG, darkcolor=CARD, lightcolor=CARD, arrowcolor=MUTED,
                        gripcount=0, width=px(12), arrowsize=px(10))
        style.map("XiaoYuan.Vertical.TScrollbar", background=[("active", "#33405a")])
        self.vbar = ttk.Scrollbar(body, orient="vertical", command=self.canvas.yview,
                                  style="XiaoYuan.Vertical.TScrollbar")
        self.canvas.configure(yscrollcommand=self.vbar.set)
        self.vbar.pack(side="right", fill="y")
        self.canvas.pack(side="left", fill="both", expand=True)
        self.inner = tk.Frame(self.canvas, bg=BG)
        self._win_id = self.canvas.create_window((0, 0), window=self.inner, anchor="nw")
        self.inner.bind("<Configure>", self._on_inner_configure)
        self.canvas.bind("<Configure>", self._on_canvas_configure)
        self.canvas.bind_all("<MouseWheel>", self._on_mousewheel, add="+")
        self.canvas.bind_all("<Button-4>", lambda _e: self._scroll(-3), add="+")
        self.canvas.bind_all("<Button-5>", lambda _e: self._scroll(3), add="+")

        # Bottom input
        bottom = tk.Frame(self.root, bg=HEADER)
        bottom.pack(fill="x", side="bottom")
        self.input_wrap = tk.Frame(bottom, bg=CARD)
        self.input_wrap.pack(fill="x", padx=px(12), pady=(px(10), px(6)))
        self.input_text = tk.Text(self.input_wrap, height=3, wrap="word", bg=CARD, fg=TEXT,
                                  insertbackground=TEXT, relief="flat", bd=0,
                                  font=self.f_body, padx=px(10), pady=px(8), undo=True)
        self.input_text.pack(fill="x", padx=px(2), pady=px(2))
        self.input_text.insert("1.0", "和小袁说点什么…")
        self.input_text.configure(fg=MUTED)
        self.input_text.bind("<FocusIn>", self._on_focus_in)
        self.input_text.bind("<FocusOut>", self._on_focus_out)
        self.input_text.bind("<Return>", self._on_enter)
        self.input_text.bind("<KeyRelease>", self._on_key_release)

        row = tk.Frame(bottom, bg=HEADER)
        row.pack(fill="x", padx=px(12), pady=(0, px(4)))
        self.status_bottom = tk.Label(row, text="准备中…", font=self.f_meta, fg=MUTED, bg=HEADER,
                                      anchor="w", justify="left")
        self.status_bottom.pack(side="left", fill="x", expand=True)
        self.send_btn = tk.Button(row, text="发送", font=self.f_btn, fg="#ffffff", bg=ACCENT,
                                  activebackground="#4a7ae8", activeforeground="#ffffff",
                                  relief="flat", bd=0, padx=px(18), pady=px(7),
                                  cursor="hand2", state="disabled", command=self._send)
        self.send_btn.pack(side="right")
        hint = tk.Label(bottom, text="Enter 发送 · Shift+Enter 换行 · 状态与历史仅保存在本机",
                        font=self.f_meta, fg="#5f6b80", bg=HEADER)
        hint.pack(fill="x", padx=px(14), pady=(0, px(6)))

    # ---------- 滚动 ----------
    def _on_inner_configure(self, _event=None) -> None:
        self.canvas.configure(scrollregion=self.canvas.bbox("all"))

    def _on_canvas_configure(self, event) -> None:
        self.canvas.itemconfigure(self._win_id, width=event.width)

    def _on_mousewheel(self, event) -> None:
        if getattr(event, "delta", 0):
            self._scroll(int(-1 * (event.delta / 120)) * 3)

    def _scroll(self, units: int) -> None:
        try:
            self.canvas.yview_scroll(units, "units")
        except Exception:
            pass

    def _scroll_to_bottom(self) -> None:
        self.root.update_idletasks()
        try:
            self.canvas.yview_moveto(1.0)
        except Exception:
            pass

    # ---------- 消息渲染 ----------
    def _wrap_len(self) -> int:
        px = self.px
        w = self.canvas.winfo_width()
        if w <= 1:
            w = self.window_w - px(36)
        return max(px(220), min(px(420), w - px(90)))

    def _add_system(self, text: str) -> None:
        px = self.px
        row = tk.Frame(self.inner, bg=BG)
        row.pack(fill="x", padx=px(16), pady=(px(8), px(2)))
        tk.Label(row, text=text, font=self.f_sys, fg=MUTED, bg=BG,
                 wraplength=self._wrap_len(), justify="center").pack(anchor="center")
        self._scroll_to_bottom()

    def add_message(self, role: str, text: str, meta: dict | None = None):
        px = self.px
        is_user = role == "user"
        row = tk.Frame(self.inner, bg=BG)
        row.pack(fill="x", padx=px(12), pady=px(5))
        wrap = self._wrap_len()
        if is_user:
            bubble = tk.Frame(row, bg=USER_BG)
            bubble.pack(side="right", anchor="e")
            tk.Label(bubble, text=text, font=self.f_body, fg="#ffffff", bg=USER_BG,
                     wraplength=wrap, justify="left", padx=px(12), pady=px(8)).pack()
        else:
            col = tk.Frame(row, bg=BG)
            col.pack(side="left", anchor="w")
            bubble = tk.Frame(col, bg=BOT_BG)
            bubble.pack(anchor="w")
            tk.Label(bubble, text=text, font=self.f_body, fg=TEXT, bg=BOT_BG,
                     wraplength=wrap, justify="left", padx=px(12), pady=px(9)).pack()
            if meta:
                self._add_meta(col, meta)
        self._scroll_to_bottom()
        return row

    def _add_meta(self, col, meta: dict | None):
        if not meta:
            return None
        bits = []
        route = meta.get("route") or ""
        src = meta.get("answer_source") or ""
        if route:
            bits.append(f"路由 {route}")
        if src:
            bits.append(f"来源 {src}")
        ft = meta.get("first_token_s")
        if ft is not None:
            bits.append(f"首字 {float(ft):.2f}s")
        if meta.get("route_conf") is not None:
            bits.append(f"末那把握 {float(meta.get('route_conf')):.2f}")
        if meta.get("latency_s") is not None:
            bits.append(f"{float(meta.get('latency_s') or 0):.1f}s")
        if meta.get("best_effort"):
            bits.append("尽力回答·未签收")
        if not bits:
            return None
        lbl = tk.Label(col, text=" · ".join(bits), font=self.f_meta, fg="#63708a",
                       bg=BG, anchor="w")
        lbl.pack(anchor="w", padx=self.px(4), pady=(self.px(3), 0))
        return lbl

    def add_streaming_message(self):
        """先建一个空的助手气泡，后续 delta 直接往同一个 Label 追加，避免重排闪烁。"""
        px = self.px
        row = tk.Frame(self.inner, bg=BG)
        row.pack(fill="x", padx=px(12), pady=px(5))
        col = tk.Frame(row, bg=BG)
        col.pack(side="left", anchor="w")
        bubble = tk.Frame(col, bg=BOT_BG)
        bubble.pack(anchor="w")
        lbl = tk.Label(bubble, text="…", font=self.f_body, fg=TEXT, bg=BOT_BG,
                       wraplength=self._wrap_len(), justify="left",
                       padx=px(12), pady=px(9))
        lbl.pack()
        self.stream_row = row
        self.stream_label = lbl
        self.stream_col = col
        self.stream_has_text = False
        self._scroll_to_bottom()
        return row

    def _reset_stream_state(self) -> None:
        self.typing_row = None
        self.stream_row = None
        self.stream_label = None
        self.stream_col = None
        self.stream_has_text = False

    def _render_history(self) -> None:
        rows = self.agent.load_history(limit=80)
        if not rows:
            return
        for rec in rows:
            role = rec.get("role")
            if role not in ("user", "assistant"):
                continue
            meta = {k: rec.get(k) for k in
                    ("route", "answer_source", "latency_s", "best_effort")} if role == "assistant" else None
            self.add_message(role, str(rec.get("text") or ""), meta)

    def _clear_view(self) -> None:
        for child in list(self.inner.winfo_children()):
            child.destroy()
        self._add_system("已清屏（本机历史与末那识状态仍保留）")
        try:
            self.input_text.focus_set()
        except Exception:
            pass

    # ---------- 输入 ----------
    def _on_focus_in(self, _event=None) -> None:
        if self.placeholder:
            self.input_text.delete("1.0", "end")
            self.input_text.configure(fg=TEXT)
            self.placeholder = False

    def _on_focus_out(self, _event=None) -> None:
        if not self.placeholder and not self.input_text.get("1.0", "end").strip():
            self.input_text.insert("1.0", "和小袁说点什么…")
            self.input_text.configure(fg=MUTED)
            self.placeholder = True

    def _on_enter(self, event):
        if event.state & 0x0001:  # Shift+Enter
            return None
        self._send()
        return "break"

    def _on_key_release(self, _event=None) -> None:
        pass

    def _get_input(self) -> str:
        if self.placeholder:
            return ""
        return self.input_text.get("1.0", "end").strip()

    def _set_input_enabled(self, enabled: bool) -> None:
        self.send_btn.configure(state="normal" if enabled else "disabled")
        self.input_text.configure(state="normal" if enabled else "disabled")

    # ---------- 线程/队列 ----------
    def _start_load(self) -> None:
        self._set_input_enabled(False)
        threading.Thread(target=self._load_worker, daemon=True).start()

    def _load_worker(self) -> None:
        try:
            info = self.agent.load()
            self.events.put(("loaded", info))
        except Exception as exc:  # noqa: BLE001
            self.events.put(("load_error", f"{type(exc).__name__}: {exc}"))

    def _ask_worker(self, text: str) -> None:
        try:
            def on_delta(piece: str) -> None:
                self.events.put(("delta", piece))
            res = self.agent.ask(text, on_delta=on_delta)
            self.events.put(("reply", res))
        except Exception as exc:  # noqa: BLE001
            self.events.put(("reply", {"ok": False, "reply": f"运行时错误：{type(exc).__name__}: {exc}"}))

    def _send(self) -> None:
        if self.busy or not self.loaded or self.closing:
            return
        text = self._get_input()
        if not text:
            return
        self.add_message("user", text)
        self.input_text.delete("1.0", "end")
        self.input_text.configure(fg=TEXT)
        self.placeholder = False
        self.busy = True
        self._set_input_enabled(False)
        self.status_bottom.configure(text="小袁正在想…（7B 判断路由 → 本地/外脑/工具）")
        self._set_status("思考中", WARN)
        self.typing_row = self.add_streaming_message()
        threading.Thread(target=self._ask_worker, args=(text,), daemon=True).start()

    def _remove_typing(self) -> None:
        row = self.stream_row if self.stream_row is not None else self.typing_row
        if row is not None:
            try:
                row.destroy()
            except Exception:
                pass
        self._reset_stream_state()

    def _set_status(self, text: str, color: str) -> None:
        self.status_top.configure(text=text)
        self.dot.itemconfigure(self._dot_id, fill=color)

    def _poll(self) -> None:
        if self.closing:
            try:
                while True:
                    kind, payload = self.events.get_nowait()
                    if kind == "closed":
                        self.root.destroy()
                        return
            except queue.Empty:
                pass
            self.root.after(100, self._poll)
            return
        try:
            while True:
                kind, payload = self.events.get_nowait()
                if kind == "loaded":
                    self.loaded = True
                    self.load_failed = False
                    sec = (payload or {}).get("load_seconds")
                    gpu_name = str((payload or {}).get("gpu_name") or "").strip()
                    backend = str((payload or {}).get("backend_used") or "").strip()
                    lib = str((payload or {}).get("backend_library") or "").strip().upper()
                    model_tag = str((payload or {}).get("model_name") or (payload or {}).get("ollama_model") or "").split(":")[0]
                    if backend == "ollama":
                        back_txt = f"Ollama/{lib or 'GPU'} 热推理"
                    else:
                        back_txt = "transformers" if backend else "本地 7B"
                    model_short = model_tag.replace("xiaoyuan-qwen3-", "") if model_tag else ""
                    extra = f"（加载 {sec:.1f}s）" if isinstance(sec, (int, float)) else ""
                    if gpu_name:
                        # 若 Ollama 探测到回退 Vulkan，明确在状态栏提示，不混称 CUDA
                        is_cuda_lib = (backend != "ollama") or (lib in ("", "CUDA"))
                        if not is_cuda_lib:
                            self._set_status("在线（Ollama 非 CUDA 后端）", WARN)
                        else:
                            self._set_status("在线", OK)
                        sub_extra = f" · {model_short}" if model_short else ""
                        try:
                            self.subtitle.configure(text=f"本地 7B 可塑小脑 · GPU 加速 · {back_txt}{sub_extra} · 末那识连续自我")
                        except Exception:
                            pass
                        self.status_bottom.configure(
                            text=f"本地 7B 小脑已唤醒{extra} · {back_txt}{sub_extra} · GPU：{gpu_name} · 末那识状态已载入")
                        self._add_system(f"—— 已唤醒（{back_txt} · GPU 加速），开始私聊 ——")
                    else:
                        # 兜底可见性：若 CUDA 仍不可用，明确提示 CPU 模式，避免用户误以为窗口正常
                        self._set_status("CPU 模式·较慢", WARN)
                        try:
                            self.subtitle.configure(text="本地 7B 可塑小脑 · CPU 模式（未启用 GPU）")
                        except Exception:
                            pass
                        self.status_bottom.configure(
                            text=f"本地 7B 小脑已唤醒{extra} · 未检测到 CUDA（CPU 模式，回复会很慢）")
                        self._add_system("未检测到可用 CUDA，当前运行在 CPU 模式，单条回复可能需要数分钟。"
                                         "请检查显卡驱动后关闭窗口重开。")
                    self._set_input_enabled(True)
                    try:
                        self.input_text.focus_set()
                    except Exception:
                        pass
                elif kind == "load_error":
                    self.load_failed = True
                    self._set_status("加载失败", ERR)
                    msg = str(payload)
                    if "already has a running daemon" in msg or "自锁" in msg:
                        self._add_system("已有一个小袁私聊窗口在运行；请先关闭那个窗口再重新打开。")
                    else:
                        self._add_system("唤醒失败：" + msg)
                        self._add_system("请检查 Qwen3-8B 底座、adapter、CUDA 显存后重新打开窗口。")
                    self.status_bottom.configure(text="加载失败：无法开始对话")
                elif kind == "delta":
                    if self.stream_label is not None:
                        piece = str(payload or "")
                        if piece:
                            if not self.stream_has_text:
                                self.stream_has_text = True
                                self.stream_label.configure(text=piece)
                            else:
                                cur = str(self.stream_label.cget("text") or "")
                                self.stream_label.configure(text=cur + piece)
                            self.status_bottom.configure(text="小袁正在回答…（流式输出中）")
                            self._scroll_to_bottom()
                elif kind == "reply":
                    self.busy = False
                    res = payload or {}
                    text = str(res.get("reply") or res.get("error") or "（无回复）")
                    had_stream = self.stream_row is not None and self.stream_label is not None
                    if had_stream:
                        try:
                            self.stream_label.configure(text=text)
                            if res.get("ok", False):
                                self._add_meta(self.stream_col, res)
                        except Exception:
                            pass
                        self._scroll_to_bottom()
                        self._reset_stream_state()
                    else:
                        self.add_message("assistant", text, res if res.get("ok", False) else None)
                    if res.get("ok", False):
                        src = res.get("answer_source") or ""
                        route = res.get("route") or ""
                        extra = ""
                        if res.get("first_token_s") is not None:
                            extra = f" · 首字 {float(res.get('first_token_s')):.2f}s"
                        if res.get("route_conf") is not None:
                            extra += f" · 把握 {float(res.get('route_conf')):.2f}"
                        self.status_bottom.configure(
                            text=f"路由 {route} · 来源 {src}{extra} · {float(res.get('latency_s') or 0):.1f}s")
                    else:
                        self.status_bottom.configure(text="这一轮出错，可以重新发送")
                    self._set_status("在线", OK)
                    self._set_input_enabled(True)
                    try:
                        self.input_text.focus_set()
                    except Exception:
                        pass
        except queue.Empty:
            pass
        self.root.after(80, self._poll)

    # ---------- 关闭 ----------
    def _on_close(self) -> None:
        if self.closing:
            return
        self.closing = True
        self._set_status("收尾中", WARN)
        self.status_bottom.configure(text="正在保存末那识状态并释放显存…")
        threading.Thread(target=self._close_worker, daemon=True).start()
        self.root.after(6000, self.root.destroy)

    def _close_worker(self) -> None:
        try:
            self.agent.close()
        finally:
            self.events.put(("closed", None))


def main() -> int:
    root = tk.Tk()
    agent = ChatAgent(ROOT)
    ChatWindow(root, agent)
    root.mainloop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())