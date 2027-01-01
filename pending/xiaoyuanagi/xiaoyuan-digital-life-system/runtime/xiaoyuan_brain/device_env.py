# -*- coding: utf-8 -*-
"""桌面窗口的本地 GPU 环境纠正（必须在 import torch 之前调用）。

背景：本机用户级环境变量可能写着 CUDA_VISIBLE_DEVICES=-1（屏蔽 CUDA），
旧版 `setdefault("CUDA_VISIBLE_DEVICES", "0")` 无法覆盖它，导致桌面私聊窗口
静默跑在 CPU 上（实测单条回复 158–195 秒）。这里默认强制使用本机 GPU；
用户显式设置 XIAOYUAN_CHAT_DEVICE=cpu 时才保留 CPU。
"""
from __future__ import annotations

import os
from typing import Mapping, MutableMapping


def configure_local_gpu_env(env: MutableMapping[str, str] | None = None,
                            mode: str | None = None) -> dict:
    """把 -1/空的 CUDA_VISIBLE_DEVICES 纠正为 0（本进程内，不改系统环境变量）。"""
    env = os.environ if env is None else env
    raw_mode = env.get("XIAOYUAN_CHAT_DEVICE", "") if mode is None else mode
    mode_norm = str(raw_mode or "").strip().lower()
    before = str(env.get("CUDA_VISIBLE_DEVICES", "") or "")
    if mode_norm in ("cpu", "off", "false", "0", "-1"):
        env.setdefault("CUDA_VISIBLE_DEVICES", "-1")
        return {"mode": "cpu", "before": before, "after": str(env.get("CUDA_VISIBLE_DEVICES", "")),
                "forced": False}
    if before.strip() in ("", "-1"):
        env["CUDA_VISIBLE_DEVICES"] = "0"
        return {"mode": "gpu", "before": before, "after": "0", "forced": True}
    return {"mode": "gpu", "before": before, "after": before, "forced": False}


def env_summary(info: Mapping[str, object]) -> str:
    return f"mode={info.get('mode')} CUDA_VISIBLE_DEVICES={info.get('before')!r}->{info.get('after')!r}"