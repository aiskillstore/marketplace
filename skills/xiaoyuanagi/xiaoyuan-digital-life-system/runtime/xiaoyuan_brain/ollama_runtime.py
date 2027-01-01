# -*- coding: utf-8 -*-
"""小袁本地 Ollama CUDA 实例保障（修复 CUDA_VISIBLE_DEVICES=-1 污染导致 Ollama 回退 Vulkan）。

复盘根因（2026-12-24 实测 Ollama server.log 铁证）：
- 用户级环境变量 CUDA_VISIBLE_DEVICES=-1 被开机自启的 Ollama 托盘/服务继承，
  Ollama 日志打印 `user overrode visible devices CUDA_VISIBLE_DEVICES=-1`，
  随后只发现 `library=Vulkan` 的 RTX 4070 Laptop，所有请求跑在 Vulkan 后端而非 CUDA。
- Vulkan 后端对 Q5_0 kernel 性能极差：同一个 Q5_all GGUF 在 Vulkan 下 ~13.7-14.4s/题，
  在干净 CUDA 后端下 ~1.0s/题（~38.7 tok/s），慢 10 倍以上。
- transformers 脚本若未调用 configure_local_gpu_env()，也会继承 -1 静默跑 CPU。

本模块原则：
1. 不修改用户注册表/全局环境变量；只在受管子进程的环境字典内净化变量。
2. 显式传入 preferred_url 或显式设置 XIAOYUAN_OLLAMA_URL 时尊重调用方，不擅自改端口。
3. 自动拉起受管 CUDA 实例时用独立端口（默认 11435），带 marker 文件与 pid 存活校验，
   绝不杀掉或重启用户自己在 11434 上运行的 Ollama 服务。
"""
from __future__ import annotations

import json
import os
import re
import socket
import subprocess
import time
import urllib.request
from pathlib import Path
from typing import Any, Dict, Optional, List

DEFAULT_OLLAMA_PORT = 11434
DEFAULT_MANAGED_CUDA_PORT = 11435
DEFAULT_FALLBACK_OLLAMA_MODELS = r"D:\XiaoyuanAGI_Workspace\06_本地大模型\.ollama\models"

_CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def managed_dir() -> Path:
    base = os.environ.get("LOCALAPPDATA") or str(Path.home())
    d = Path(base) / "XiaoyuanASI" / "ollama_instances"
    d.mkdir(parents=True, exist_ok=True)
    return d


def ollama_exe_path() -> Optional[str]:
    """定位 ollama.exe（PATH 优先，其次标准安装路径）。"""
    from shutil import which

    w = which("ollama")
    if w and Path(w).exists():
        return w
    cand = Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Ollama" / "ollama.exe"
    if cand.exists():
        return str(cand)
    for p in (r"C:\Program Files\Ollama\ollama.exe",):
        if Path(p).exists():
            return p
    return None


def read_server_log_backend(log_path: Optional[str] = None) -> Dict[str, Any]:
    """从 Ollama server.log 提取最近一次上报的推理库（CUDA / Vulkan）与可见设备设置。"""
    lp = Path(log_path or os.path.join(os.environ.get("LOCALAPPDATA", ""), "Ollama", "server.log"))
    out: Dict[str, Any] = {"log_path": str(lp), "library": "unknown", "cuda_visible": None}
    if not lp.exists():
        return out
    try:
        with open(lp, "rb") as f:
            try:
                f.seek(max(0, lp.stat().st_size - 4 * 1024 * 1024))
            except OSError:
                f.seek(0)
            text = f.read().decode("utf-8", errors="replace").replace("\x00", "")
    except OSError:
        return out
    cfg_matches = re.findall(r'server config" env="map\[([^\]]*)\]"', text)
    if cfg_matches:
        m = re.search(r"CUDA_VISIBLE_DEVICES:([^\s]+)", cfg_matches[-1])
        if m:
            out["cuda_visible"] = m.group(1)
    inf_matches = re.findall(r'msg="inference compute"[^\n]*?library=([A-Za-z0-9_]+)', text)
    if inf_matches:
        out["library"] = inf_matches[-1]
    return out


def detect_base_url_library(base_url: Optional[str] = None) -> str:
    """判断给定 base_url 对应的 Ollama 服务正在用哪个推理库（CUDA / Vulkan / unknown）。"""
    url = str(base_url or f"http://127.0.0.1:{DEFAULT_OLLAMA_PORT}").rstrip("/")
    try:
        port = int(url.rsplit(":", 1)[1].split("/")[0])
    except Exception:  # noqa: BLE001
        port = DEFAULT_OLLAMA_PORT
    for p in range(11430, 11445):
        mk = _read_marker(p)
        if mk and str(mk.get("base_url", "")).rstrip("/") == url:
            if is_managed_cuda_instance(p, url):
                return "CUDA"
            break
    if port == DEFAULT_OLLAMA_PORT:
        return str(read_server_log_backend().get("library") or "unknown")
    # 非默认端口且非受管实例：若默认日志最新库不匹配则标 unknown，避免编造
    # 非受管且非默认端口：server.log 属于默认 11434 实例，不能张冠李戴，如实标 unknown
    return "unknown"


def _http_ok(url: str, timeout_s: float = 3.0) -> bool:
    try:
        with urllib.request.urlopen(url.rstrip("/") + "/api/version", timeout=timeout_s) as resp:
            return 200 <= int(getattr(resp, "status", 200)) < 300
    except Exception:  # noqa: BLE001
        return False


def _pid_alive_named_ollama(pid: int) -> bool:
    if pid <= 0:
        return False
    try:
        out = subprocess.run(
            ["tasklist", "/FI", f"PID eq {pid}", "/FO", "CSV", "/NH"],
            capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=5, creationflags=_CREATE_NO_WINDOW,
        ).stdout or ""
        return "ollama" in out.lower() and str(pid) in out
    except Exception:  # noqa: BLE001
        return False


def _port_free(port: int, host: str = "127.0.0.1") -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind((host, port))
            return True
        except OSError:
            return False


def _marker_path(port: int) -> Path:
    return managed_dir() / f"ollama_cuda_{port}.json"


def _read_marker(port: int) -> Optional[Dict[str, Any]]:
    mp = _marker_path(port)
    if not mp.exists():
        return None
    try:
        data = json.loads(mp.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except Exception:  # noqa: BLE001
        return None


def is_managed_cuda_instance(port: int, base_url: Optional[str] = None) -> bool:
    """校验指定端口是否为当前仍存活的本模块受管 CUDA Ollama 实例。"""
    url = (base_url or f"http://127.0.0.1:{port}").rstrip("/")
    mk = _read_marker(port)
    if not mk:
        return False
    pid = int(mk.get("pid") or 0)
    if not _pid_alive_named_ollama(pid):
        return False
    if not _http_ok(url):
        return False
    return True


def start_managed_cuda_ollama(port: int = DEFAULT_MANAGED_CUDA_PORT,
                              wait_s: float = 30.0) -> Dict[str, Any]:
    """以净化后的环境变量在指定端口启动受管 CUDA Ollama（不触碰其他已运行实例）。"""
    base_url = f"http://127.0.0.1:{port}"
    if is_managed_cuda_instance(port, base_url):
        return {"base_url": base_url, "port": port, "started": False,
                "library": "CUDA", "managed": True}
    if not _port_free(port):
        raise RuntimeError(f"ollama_cuda_port_busy_unmanaged: {port}")

    exe = ollama_exe_path()
    if not exe:
        raise RuntimeError("ollama_exe_not_found")

    env = dict(os.environ)
    env.pop("OLLAMA_GPU_LAYERS", None)
    env["CUDA_VISIBLE_DEVICES"] = "0"
    env["OLLAMA_VULKAN"] = "false"
    env["OLLAMA_HOST"] = f"127.0.0.1:{port}"
    # 限制并行与驻留模型数，防止 8GB 显存被多路 KV cache 挤爆
    env["OLLAMA_NUM_PARALLEL"] = "1"
    env["OLLAMA_MAX_LOADED_MODELS"] = "1"
    env["OLLAMA_FLASH_ATTENTION"] = "true"
    env.setdefault("OLLAMA_KEEP_ALIVE", "30m")
    models_dir = env.get("OLLAMA_MODELS")
    if (not models_dir) and Path(DEFAULT_FALLBACK_OLLAMA_MODELS).exists():
        env["OLLAMA_MODELS"] = DEFAULT_FALLBACK_OLLAMA_MODELS

    mdir = managed_dir()
    log_path = mdir / f"ollama_cuda_{port}.log"
    logf = open(log_path, "ab")
    try:
        proc = subprocess.Popen(
            [exe, "serve"],
            env=env,
            stdout=logf,
            stderr=subprocess.STDOUT,
            creationflags=_CREATE_NO_WINDOW,
        )
    finally:
        try:
            logf.close()
        except OSError:
            pass

    deadline = time.time() + max(5.0, float(wait_s))
    ok = False
    while time.time() < deadline:
        if proc.poll() is not None:
            break
        if _http_ok(base_url, timeout_s=2.0):
            ok = True
            break
        time.sleep(0.5)
    if not ok:
        try:
            proc.terminate()
        except Exception:  # noqa: BLE001
            pass
        raise RuntimeError(f"ollama_cuda_start_timeout_or_exit: port={port} log={log_path}")

    info = {
        "pid": int(proc.pid),
        "port": int(port),
        "base_url": base_url,
        "library": "CUDA",
        "managed": True,
        "started_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "log_path": str(log_path),
        "env": {
            "CUDA_VISIBLE_DEVICES": env.get("CUDA_VISIBLE_DEVICES"),
            "OLLAMA_VULKAN": env.get("OLLAMA_VULKAN"),
            "OLLAMA_NUM_PARALLEL": env.get("OLLAMA_NUM_PARALLEL"),
            "OLLAMA_MAX_LOADED_MODELS": env.get("OLLAMA_MAX_LOADED_MODELS"),
            "OLLAMA_FLASH_ATTENTION": env.get("OLLAMA_FLASH_ATTENTION"),
            "OLLAMA_MODELS": env.get("OLLAMA_MODELS", ""),
        },
    }
    _marker_path(port).write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
    info["started"] = True
    return info


def ensure_cuda_ollama(preferred_url: Optional[str] = None,
                       allow_start: bool = True) -> Dict[str, Any]:
    """返回可用且尽可能为 CUDA 后端的 Ollama base_url 及诊断信息。

    规则：
    - 显式 preferred_url（非空且非 'auto'）或环境变量 XIAOYUAN_OLLAMA_URL 显式设置：直接采用，不擅改；
      若恰为受管实例则标 CUDA，否则按 user_specified 如实标注并尝试读本地日志辅助判断。
    - 未显式指定：优先复用已存活的受管 CUDA 实例；若无且 allow_start=True，自动拉起；
      若 allow_start=False，回退默认 11434 并在诊断中标明风险。
    """
    explicit = str(preferred_url or "").strip()
    if not explicit:
        explicit = str(os.environ.get("XIAOYUAN_OLLAMA_URL", "") or "").strip()
    if explicit and explicit.lower() != "auto":
        url = explicit.rstrip("/")
        mk_port = None
        try:
            mk_port = int(url.rsplit(":", 1)[1].split("/")[0])
        except Exception:  # noqa: BLE001
            pass
        if mk_port and is_managed_cuda_instance(mk_port, url):
            return {"base_url": url, "library": "CUDA", "managed": True, "explicit": True,
                    "source": "managed_cuda_explicit"}
        info = read_server_log_backend()
        return {"base_url": url, "library": info.get("library", "unknown"), "managed": False,
                "explicit": True, "source": "explicit_url",
                "warning": "explicit URL; verify backend library (may be Vulkan if inherited CUDA_VISIBLE_DEVICES=-1)"}

    default_port = int(os.environ.get("XIAOYUAN_OLLAMA_CUDA_PORT", DEFAULT_MANAGED_CUDA_PORT))
    if is_managed_cuda_instance(default_port):
        return {"base_url": f"http://127.0.0.1:{default_port}", "library": "CUDA",
                "managed": True, "explicit": False, "source": "reuse_managed_cuda"}

    # 若默认受管端口被非受管进程占用（例如旧测试残留），顺延寻找空闲端口
    candidate = default_port
    if not _port_free(candidate) and not is_managed_cuda_instance(candidate):
        for delta in range(1, 6):
            cand = default_port + delta
            if is_managed_cuda_instance(cand) or _port_free(cand):
                candidate = cand
                break

    if allow_start:
        info = start_managed_cuda_ollama(candidate)
        return {"base_url": info["base_url"], "library": "CUDA", "managed": True,
                "explicit": False, "source": "managed_cuda_started" if info.get("started") else "reuse_managed_cuda",
                "port": info["port"], "started": info.get("started", False)}

    log_info = read_server_log_backend()
    return {"base_url": f"http://127.0.0.1:{DEFAULT_OLLAMA_PORT}",
            "library": log_info.get("library", "unknown"), "managed": False,
            "explicit": False, "source": "default_11434_fallback_no_start",
            "warning": "allow_start=False and no managed CUDA instance available; default Ollama may run Vulkan"}


def stop_managed_cuda_instance(port: int) -> bool:
    """仅停止本模块记录并核验 pid 归属的受管 Ollama 实例；返回是否实际发出终止。"""
    mk = _read_marker(port)
    if not mk:
        return False
    pid = int(mk.get("pid") or 0)
    stopped = False
    if _pid_alive_named_ollama(pid):
        try:
            subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"],
                           capture_output=True, timeout=10, creationflags=_CREATE_NO_WINDOW)
            stopped = True
        except Exception:  # noqa: BLE001
            pass
    try:
        mp = _marker_path(port)
        if mp.exists():
            mp.unlink()
    except OSError:
        pass
    return stopped


# ---- 本地 GGUF 模型自动注册兜底（用于封装包整体自包含、模型库迁移） ----
def find_local_gguf_for_model(model_name: str, extra_dirs: Optional[List[str]] = None) -> Optional[Path]:
    """按映射表与环境/封装目录查找模型名对应的本地 GGUF 文件。

    优先级：环境变量 XIAOYUAN_LOCAL_GGUF > 映射表精确条目（支持相对映射文件目录的相对路径）
    > 精确文件名包含模型短名 > 严格特征 token 模糊匹配（排除 xiaoyuan/qwen/q5all 等泛词防误抓负优化旧模型）。
    """
    base_name = str(model_name or "").split(":")[0].strip()
    candidates: List[Path] = []
    env_gguf = os.environ.get("XIAOYUAN_LOCAL_GGUF", "")
    if env_gguf:
        candidates.append(Path(env_gguf))
    map_path = Path(__file__).resolve().parents[1] / "models" / "ollama_gguf_map.json"
    map_hits: List[Path] = []
    for mp in [map_path, Path.cwd() / "models" / "ollama_gguf_map.json"]:
        try:
            if mp.exists():
                m = json.loads(mp.read_text(encoding="utf-8"))
                for k in (model_name, base_name):
                    if isinstance(m, dict) and m.get(k):
                        p = Path(str(m[k]))
                        if not p.is_absolute():
                            p = (mp.parent.parent / p).resolve()
                        map_hits.append(p)
        except Exception:
            pass
    for c in map_hits + candidates:
        try:
            if c.exists() and c.is_file() and c.suffix.lower() == ".gguf":
                return c.resolve()
        except OSError:
            continue

    search_dirs: List[Path] = [Path(d) for d in (extra_dirs or [])]
    search_dirs += [Path.cwd() / "models" / "gguf",
                    Path(__file__).resolve().parents[1] / "models" / "gguf",
                    Path(r"D:\AI模型")]
    # 严格特征 token：排除品牌/量化/底座等泛词，只留版本或专有标识（长度>=5）
    stop_tokens = {"qwen3", "qwen", "latest", "q4_0", "q5_0", "q4mix", "q5all", "xiaoyuan", "model"}
    tokens = [t for t in re.split(r"[-_.]+", base_name.lower())
              if len(t) >= 5 and t not in stop_tokens and not re.fullmatch(r"q[458]", t)]
    scored_hits: List[tuple] = []
    for d in search_dirs:
        if not d.exists() or not d.is_dir():
            continue
        for g in sorted(d.glob("*.gguf")):
            gn = g.name.lower()
            if base_name.lower() and base_name.lower() in gn:
                scored_hits.append((999, g))
                continue
            hit_cnt = sum(1 for t in tokens if t in gn)
            # 至少命中一个强特征 token，且不能一个都没中
            if tokens and hit_cnt >= 1:
                scored_hits.append((hit_cnt, g))
    if scored_hits:
        scored_hits.sort(key=lambda x: -x[0])
        return scored_hits[0][1].resolve()
    return None


def ensure_ollama_model_registered(model_name: str, base_url: str,
                                  extra_gguf_dirs: Optional[List[str]] = None,
                                  timeout_s: float = 300.0) -> Dict[str, Any]:
    """确保指定 Ollama 实例上存在 model_name；若缺失且本地有 GGUF，用 ollama CLI 自动注册到该实例。

    不触碰 11434 默认服务：CLI 子进程显式传 OLLAMA_HOST=base_url。
    """
    import urllib.request
    url = base_url.rstrip("/")

    def _exists() -> bool:
        try:
            req = urllib.request.Request(url + "/api/tags", method="GET")
            with urllib.request.urlopen(req, timeout=5) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            names = [str(m.get("name") or "") for m in (data.get("models") or [])]
            return model_name in names or model_name.split(":")[0] in [n.split(":")[0] for n in names]
        except Exception:
            return False

    if _exists():
        return {"ok": True, "already_present": True, "model": model_name, "base_url": url}
    gguf = find_local_gguf_for_model(model_name, extra_dirs=extra_gguf_dirs)
    if not gguf:
        return {"ok": False, "already_present": False, "error": f"model_missing_and_no_local_gguf: {model_name}",
                "base_url": url}
    exe = ollama_exe_path()
    if not exe:
        return {"ok": False, "already_present": False, "error": "ollama_exe_not_found", "gguf": str(gguf)}
    import tempfile
    mf_dir = Path(tempfile.mkdtemp(prefix="xy_modelfile_"))
    mf = mf_dir / "Modelfile"
    mf.write_text(f"FROM {gguf}\nPARAMETER temperature 0\nPARAMETER num_ctx 2048\n", encoding="utf-8")
    env = dict(os.environ)
    env["OLLAMA_HOST"] = url.replace("http://", "").replace("https://", "")
    try:
        cp = subprocess.run([exe, "create", model_name, "-f", str(mf)],
                            capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout_s, env=env,
                            creationflags=_CREATE_NO_WINDOW)
        ok = (cp.returncode == 0) and _exists()
        return {"ok": bool(ok), "already_present": False, "model": model_name, "gguf": str(gguf),
                "base_url": url, "rc": cp.returncode,
                "stderr_tail": (cp.stderr or cp.stdout or "")[-300:]}
    except Exception as exc:
        return {"ok": False, "already_present": False, "error": f"{type(exc).__name__}: {exc}"[:240],
                "gguf": str(gguf), "base_url": url}
