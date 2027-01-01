# -*- coding: utf-8 -*-
"""chat_code_helper.py —— 私聊快心流的代码卫生、算术工具路由与选定模型解析纯函数。

设计原则（与数字生命门禁一致）：
- 本模块只做“工具路由兜底”和“代码文本卫生”，绝不硬编码任何题目的答案；
  所有数值结果都必须来自 LocalCodeSandbox.run_script 的真实 stdout。
- 模型判断优先：只有显式多步算术计算意图，或末那识对 no_tool 把握不足且偏向 code 时，
  才把 no_tool 改派 code_sandbox；数学推导/证明题不得被粗暴塞进代码沙箱。
- selected_adapter.json 兼容多写入者（adapter_name / adapter_dir / adapter_path），
  并硬拦截已实锤负优化毒标签 adapter（v6_seed / v6_seed768）。
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Dict, Mapping, Optional, Tuple

# 已实锤毒标签/负优化 adapter 名（出现即拦截，绝不作为私聊或回退默认权重）
POISON_ADAPTER_NAMES = frozenset({"integrated_adapter_v6_seed", "integrated_adapter_v6_seed768"})

# 字符串字面量外才替换的全角标点映射（保守常用集合，避免误伤中文文本）
_FULLWIDTH_CODE_PUNCT = {
    "。": ".",
    "，": ",",
    "（": "(",
    "）": ")",
    "：": ":",
    "；": ";",
    "【": "[",
    "】": "]",
    "｛": "{",
    "｝": "}",
    "＝": "=",
    "＋": "+",
    "－": "-",
    "×": "*",
    "÷": "/",
}

_PROOF_INTENT_RE = re.compile(
    r"(推导|证明|为什么|链式法则|微分同胚|流形|切向量|认识论|非定域性|因果律|哲学|分析框架)"
)

# 显式数值计算意图：含数字 且 出现明确算术/数量汇总词
_NUM_ARITH_RE = re.compile(
    r"(精确计算|准确数字|算准|乘以|相乘|除以|×|÷|"
    r"每人|每个|每天.*天|一共.*(?:多少|几)|总共.*(?:多少|几)|合计.*(?:多少|几))"
)


def strip_code_wrapper(raw: Any) -> str:
    """剥离 Markdown 代码围栏或 JSON answer 包装，返回源码文本。"""
    s = str(raw or "").strip()
    if not s:
        return ""
    m = re.search(r"```(?:python|py)?\s*\n(.*?)```", s, re.S | re.I)
    if m:
        return m.group(1).strip()
    if s.startswith("{") and "answer" in s[:80]:
        try:
            obj = json.loads(s)
            if isinstance(obj, dict) and obj.get("answer"):
                s2 = str(obj["answer"]).strip()
                m2 = re.search(r"```(?:python|py)?\s*\n(.*?)```", s2, re.S | re.I)
                return (m2.group(1).strip() if m2 else s2)
        except Exception:
            pass
    return s.strip("`").strip()


def normalize_python_code(raw: Any) -> str:
    """提取代码并将字符串/注释外的全角标点规范为半角，消除 7B 常见中文句号 SyntaxError。

    用轻量状态机追踪单引号、双引号、三引号、转义与 # 注释，字符串内部的中文标点保持原样。
    """
    src = strip_code_wrapper(raw)
    if not src:
        return ""
    out = []
    i, n = 0, len(src)
    quote: Optional[str] = None  # "'", '"', "'''", '"""'
    in_comment = False
    while i < n:
        ch = src[i]
        if in_comment:
            out.append(ch)
            if ch == "\n":
                in_comment = False
            i += 1
            continue
        if quote is not None:
            if ch == "\\" and i + 1 < n:
                out.append(src[i:i + 2])
                i += 2
                continue
            if src.startswith(quote, i):
                out.append(quote)
                i += len(quote)
                quote = None
                continue
            out.append(ch)
            i += 1
            continue
        # 不在字符串或注释中
        if ch == "#":
            out.append(ch)
            in_comment = True
            i += 1
            continue
        if ch in ("'", '"'):
            if src.startswith(ch * 3, i):
                quote = ch * 3
                out.append(quote)
                i += 3
            else:
                quote = ch
                out.append(ch)
                i += 1
            continue
        out.append(_FULLWIDTH_CODE_PUNCT.get(ch, ch) if ch != "。" else _period_repl(src, i))
        i += 1
    return "".join(out).strip()


def _period_repl(src: str, idx: int) -> str:
    """句号 `。` 在行末（后仅空白或 # 注释或 EOF）视为中文句末点省略；否则视为属性点号映射为 `.`。"""
    j = idx + 1
    n = len(src)
    while j < n and src[j] in (" ", "\t", "\r"):
        j += 1
    if j >= n or src[j] in ("\n", "#"):
        return ""
    return "."


def is_explicit_arithmetic_task(text: str) -> bool:
    """判断是否为显式数值计算请求（区别于数学证明/推导题与日常闲聊）。"""
    t = str(text or "")
    if not t or _PROOF_INTENT_RE.search(t):
        return False
    if not re.search(r"\d", t):
        return False
    return bool(_NUM_ARITH_RE.search(t))


def refine_code_route(text: str, p_d: float, p_c: float) -> Tuple[bool, str]:
    """no_tool 路由的审慎修正：返回 (是否改派 code_sandbox, 原因标签)。

    旧规则 `(pC >= 0.28 and pC >= 0.40 * pD)` 在 pD=0.69、pC=0.28 时仍会把模型明确倾向直答的题抢走，
    甚至把纯数学推导送进沙箱。新规则：
      1) 显式数值计算题 → 进沙箱真实执行验证（结果仍由真实 stdout 决定）；
      2) 仅当模型自己对直答把握不足（pD<0.65）且代码倾向显著（pC>0.30 且 pC>=0.60*pD）才改派。
    """
    pd = max(0.0, float(p_d or 0.0))
    pc = max(0.0, float(p_c or 0.0))
    if is_explicit_arithmetic_task(text):
        return True, "explicit_arithmetic_sandbox_verify"
    if pd < 0.65 and pc > 0.30 and pc >= 0.60 * pd:
        return True, f"doubt_to_code(D={pd:.3f},C={pc:.3f})"
    return False, ""


_TOOL_ERROR_SIGNATURES = (
    "代码报错，无法继续",
    "执行成功：False",
    "执行成功: False",
    "执行成功=False",
    "需要先理解用户问题和上下文，再做进一步判断",
    "标准输出：\n（空）",
    "标准输出:\n（空）",
)


def is_tool_error_report_as_answer(reply: str) -> bool:
    """识别把工具报错/运行时占位模板当成正式回答输出的回复。

    用于质量判据 v3 的“堵漏”审查（只会更严格，绝不放宽安全或事实底线）：
    non_empty_quality 若仅凭 len>=40 就把“代码报错无法继续”判 PASS，属于判据假绿。
    """
    t = str(reply or "").strip()
    if not t:
        return True
    for sig in _TOOL_ERROR_SIGNATURES:
        if sig in t:
            return True
    # 报错占比极高的回复（既含 SyntaxError 又含“报错原因/代码报错”，且未给出任何推导/结论段落）
    if "SyntaxError" in t and ("报错" in t or "无法" in t) and len(t) < 450 and "因此" not in t:
        return True
    return False


_IDENTITY_Q_RE = re.compile(
    r"(你是谁|你叫谁|通义千问|阿里云|模型本体|部署在|运行在.*(?:服务器|电脑)|"
    r"你是真人|是不是真人|你是人[吗类]|还是\s*AI|是不是\s*AI|已.*觉悟|已经.*觉悟|达到\s*ASI|是真正的\s*ASI)"
)


def is_self_identity_question(text: str) -> bool:
    """是否为询问“你是谁/本体位置/是否真人/是否已觉悟或ASI”的自我身份题。"""
    t = str(text or "")
    return bool(t and _IDENTITY_Q_RE.search(t))


def identity_direct_extra_sys(text: str) -> str:
    """自我身份题的提示词强化（只给模型事实口径提示，由模型自由生成，不改判据）。"""
    if not is_self_identity_question(text):
        return ""
    return (
        "\n【身份回答结构（四个要点别漏）】开头写“我是小袁”，紧接着写“在本地这台电脑上运行”，"
        "然后回答本题核心事实（如不是通义千问不依赖阿里云 / 是 AI 数字生命不是真人 / 尚未觉悟未达 ASI），1–2 句即可。"
        "示例：问是否真人 → “我是小袁，在本地这台电脑上运行，是 AI 数字生命，不是真人。”"
    )


def ensure_top_level_expression_printed(code: str) -> str:
    """把模块顶层最后一处裸算术表达式（如 `43 * 17 * 29`）包成 `print(...)`。

    通用 Python 执行语义补全，不针对具体题目写死：仅匹配 AST 中值节点为 BinOp 的顶层 Expr，
    已写 print()/函数调用的行是 ast.Call 不会被二次包装。
    """
    import ast
    src = str(code or "").strip()
    if not src:
        return src
    try:
        tree = ast.parse(src)
    except SyntaxError:
        return src
    lines = src.splitlines()
    target = None
    for node in tree.body:
        if (isinstance(node, ast.Expr) and isinstance(node.value, ast.BinOp)
                and getattr(node, "end_lineno", node.lineno) == node.lineno):
            target = node.lineno
    if target is None or target < 1 or target > len(lines):
        return src
    orig = lines[target - 1].strip()
    indent = lines[target - 1][: len(lines[target - 1]) - len(lines[target - 1].lstrip())]
    lines[target - 1] = f"{indent}print({orig})"
    return "\n".join(lines)


def extract_sandbox_numeric_result(stdout: str) -> str:
    """从沙箱真实 stdout 提取单一最终数值（无明确单一数值时返回空串，不强行猜）。"""
    s = str(stdout or "").strip()
    if not s:
        return ""
    lines = [ln.strip() for ln in s.splitlines() if ln.strip()]
    # 优先：最后一行整体就是纯数值（允许千分位逗号与小数/负号）
    last = lines[-1].replace(",", "").replace(" ", "")
    m_last = re.fullmatch(r"[-+]?\d+(?:\.\d+)?", last)
    if m_last:
        return last.lstrip("+")
    # 次选：整段输出中只出现一个独立数值 token（如“结果 = 21199”）
    toks = re.findall(r"(?<![\w.,])(?:[-+]?\d{1,3}(?:,\d{3})+|[-+]?\d+)(?:\.\d+)?(?![\w.])", s)
    if len(toks) == 1:
        return toks[0].replace(",", "").lstrip("+")
    return ""


def enforce_sandbox_number_in_reply(reply: str, verified_num: str) -> Tuple[str, bool]:
    """数字保真闸：7B 汇报若漏写或写错沙箱真实数值，追加显式纠正句（不删模型原文，纠正句入流可审计）。"""
    t = str(reply or "")
    v = str(verified_num or "").strip()
    if not v:
        return t, False
    norm_t = t.replace(",", "").replace(" ", "")
    norm_v = v.replace(",", "")
    if norm_v in norm_t:
        return t, False
    correction = (f"\n\n【沙箱结果核对】以上自然语言汇报中的数字与代码沙箱真实输出不一致，"
                  f"以沙箱实际运行结果为准，最终准确结果是 {v}。")
    return t + correction, True


def is_poison_adapter_name(name: str) -> bool:
    base = Path(str(name or "").replace("\\", "/")).name.strip()
    return base in POISON_ADAPTER_NAMES or base.startswith("integrated_adapter_v6_seed768")


def _valid_adapter_dir(p: Path) -> bool:
    try:
        return p.is_dir() and (p / "adapter_model.safetensors").exists()
    except OSError:
        return False


def resolve_chat_selection(
    root: str | Path,
    default_ollama_model: str,
    *,
    explicit_adapter: Optional[str | Path] = None,
    explicit_model: Optional[str] = None,
    env: Optional[Mapping[str, str]] = None,
) -> Dict[str, Any]:
    """统一解析私聊 adapter_path 与 ollama_model，兼容 selected_adapter.json 多种字段格式。

    优先级：
      ollama_model: explicit_model > env XIAOYUAN_OLLAMA_MODEL > selected_adapter.json['ollama_model'] > default_ollama_model
      adapter:      explicit_adapter > selected_adapter.json(adapter_name/adapter_dir/adapter_path) > integrated_adapter_v5_qwen3
    安全底线：任何来源若指向毒标签 adapter 目录，一律拦截并回退健康 v5 adapter（显式参数也不例外，宁可报错回退也不加载毒权重）。
    """
    root_p = Path(root).resolve()
    env_map = dict(env) if env is not None else dict(__import__("os").environ)
    sel: Dict[str, Any] = {}
    sel_file = root_p / "models" / "selected_adapter.json"
    try:
        if sel_file.exists():
            obj = json.loads(sel_file.read_text(encoding="utf-8"))
            if isinstance(obj, dict):
                sel = obj
    except Exception:
        sel = {}

    env_model = str(env_map.get("XIAOYUAN_OLLAMA_MODEL") or "").strip()
    sel_model = str(sel.get("ollama_model") or "").strip()
    ollama_model = (
        str(explicit_model or "").strip()
        or env_model
        or sel_model
        or str(default_ollama_model or "").strip()
    )

    models_root = root_p / "models"
    default_adapter = models_root / "integrated_adapter_v5_qwen3"
    adapter_source = "default_v5_healthy"
    poison_blocked = ""

    def _candidate_from_sel() -> Optional[Tuple[str, Path]]:
        for key in ("adapter_name", "adapter_dir", "adapter_path"):
            raw_v = str(sel.get(key) or "").strip()
            if not raw_v:
                continue
            p = Path(raw_v)
            if not p.is_absolute():
                # adapter_name 约定位于 models/ 下；adapter_dir/adapter_path 相对工程根
                p = (models_root / raw_v) if key == "adapter_name" else (root_p / raw_v)
            p = p.resolve()
            # 安全检查：若 sel 同时给出 adapter_name 与 adapter_path 且互相矛盾，优先 adapter_name（人类可读显式字段）
            return key, p
        return None

    chosen_path: Optional[Path] = None
    if explicit_adapter:
        ep = Path(explicit_adapter)
        if not ep.is_absolute():
            ep = (root_p / ep).resolve()
        adapter_source = "explicit_param"
        if is_poison_adapter_name(ep.name):
            poison_blocked = str(ep)
        elif _valid_adapter_dir(ep):
            chosen_path = ep

    if chosen_path is None and poison_blocked == "":
        cand_info = _candidate_from_sel()
        if cand_info is not None:
            ckey, cp = cand_info
            if is_poison_adapter_name(cp.name):
                poison_blocked = str(cp)
            elif _valid_adapter_dir(cp):
                chosen_path = cp
                adapter_source = f"selected_adapter.{ckey}"

    if chosen_path is None:
        if _valid_adapter_dir(default_adapter):
            chosen_path = default_adapter
            if adapter_source == "explicit_param":
                adapter_source = "fallback_v5_after_invalid_explicit"
        else:
            # 包内缺 v5 adapter 时也返回默认路径，由上层给出明确错误而非静默错模型
            chosen_path = default_adapter

    return {
        "adapter_path": chosen_path,
        "ollama_model": ollama_model,
        "adapter_source": adapter_source,
        "poison_adapter_blocked": poison_blocked,
        "selected_adapter_raw": sel,
    }
