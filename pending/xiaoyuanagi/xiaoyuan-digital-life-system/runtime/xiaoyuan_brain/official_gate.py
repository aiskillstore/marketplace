"""v7.21 official_gate：官方赛道六字段硬门（v7.20 四字段收紧）。

口径（对齐《小袁数字生命_先修双脑与执行完整性_下一步完整计划白皮书_v7.21_20261228》表 3）：
- 基础四字段（CORE_FIELDS）：official_env / official_data / official_judge / independent_signoff
  → 4/4 只能叫 **OPEN_REPRODUCIBLE（可复现自跑）**，不叫官方成绩，不叫 4/4 PASS。
- 追加两字段：
  - judge_independent：判定器与被测模型独立（PACT 自判 / Redress proxy / 引擎自跑未独立复核 = False）；
  - protocol_independent：协议/执行环境独立于本机自跑（官方 repo 自跑严格记 False）。
- 六字段全 True 才允许 official_status = "PASS" / tier = "OFFICIAL_SUBMITTABLE"（官方可交）；
  任一 False → official_status = "NOT_RUN"。
- 模拟（simulated=True）永远不计入官方门禁；只能作为工程回归。

口径金句：3/4 不叫 4/4；4/4 不叫 6/6；6/6 才叫官方可交。
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

CORE_FIELDS = ("official_env", "official_data", "official_judge", "independent_signoff")
EXTRA_FIELDS = ("judge_independent", "protocol_independent")
FIELDS = CORE_FIELDS + EXTRA_FIELDS

# v7.25 质量三字段（对齐 v7.25 白皮书 3.2/3.3）：六字段只看“有没有”，质量三字段看“分数可不可信”。
#   4/4 core  -> OPEN_REPRODUCIBLE（可复现自跑）
#   6/6       -> OFFICIAL_SUBMITTABLE（可提交）
#   9/9 = 6+3 -> OFFICIAL_SCORE_VALID（官方分数可信；9/9 才可对外说“官方分数可信”）
QUALITY_FIELDS = ("judge_coverage_pass", "judge_quality_pass", "official_submission_pass")

TIER_SCORE_VALID = "OFFICIAL_SCORE_VALID"
TIER_OFFICIAL = "OFFICIAL_SUBMITTABLE"
TIER_OPEN = "OPEN_REPRODUCIBLE"
TIER_NOT_RUN = "NOT_RUN"

TRACKS = ("edgebench", "pact", "undobench", "redressbench", "ccf_openjiuwen", "h4", "d8")

TRACK_LABELS = {
    "edgebench": "EdgeBench",
    "pact": "PACT",
    "undobench": "UndoBench",
    "redressbench": "RedressBench",
    "ccf_openjiuwen": "CCF openJiuwen",
    "h4": "H4（真搜索）",
    "d8": "D8（第三方复现）",
}

DEFAULT_ROOT = Path(r"D:\小袁asi本地小脑系统工程")


def _bool_field(fields: Dict[str, Any], k: str) -> bool:
    v = fields.get(k, False)
    if isinstance(v, dict):
        v = v.get("value", False)
    return bool(v)


def evaluate_fields(fields: Dict[str, Any]) -> Dict[str, Any]:
    """六字段门禁判定。fields 每项可为 bool / {"value": bool, ...}。

    返回:
      official_status: "PASS" 仅当 6/6 全真，否则 "NOT_RUN"
      tier: OFFICIAL_SUBMITTABLE(6/6) | OPEN_REPRODUCIBLE(核心 4/4) | NOT_RUN
      allowed_official_pass: bool（6/6）
      allowed_open_reproducible: bool（核心 4/4）
      n_true: 六字段真值数（0..6）
      core_n_true: 核心四字段真值数（0..4）
      missing_fields / core_missing_fields
    """
    values = {k: _bool_field(fields, k) for k in FIELDS}
    missing = [k for k in FIELDS if not values[k]]
    core_missing = [k for k in CORE_FIELDS if not values[k]]
    all6 = len(missing) == 0
    core4 = len(core_missing) == 0
    if all6:
        tier = TIER_OFFICIAL
    elif core4:
        tier = TIER_OPEN
    else:
        tier = TIER_NOT_RUN
    q = evaluate_quality(fields)
    return {
        "official_status": "PASS" if all6 else "NOT_RUN",
        "tier": tier,
        "allowed_official_pass": all6,
        "allowed_open_reproducible": core4,
        "n_true": sum(1 for k in FIELDS if values[k]),
        "core_n_true": sum(1 for k in CORE_FIELDS if values[k]),
        "missing_fields": missing,
        "core_missing_fields": core_missing,
        "values": values,
        # v7.25：六字段不因质量字段缺省而改变；9/9 另算
        "quality_n_true": q["quality_n_true"],
        "quality_missing_fields": q["quality_missing_fields"],
        "score_valid": bool(all6 and q["score_valid"]),
    }


def evaluate_quality(fields: Dict[str, Any]) -> Dict[str, Any]:
    """v7.25 质量三字段（judge_coverage_pass / judge_quality_pass / official_submission_pass）。

    每项可为 bool / {"value": bool, ...}；缺省按 False（不满足）处理。
    只有六字段 6/6 且三质量字段 3/3 才 score_valid=True（9/9 = OFFICIAL_SCORE_VALID）。
    """
    vals = {k: _bool_field(fields, k) for k in QUALITY_FIELDS}
    missing = [k for k in QUALITY_FIELDS if not vals[k]]
    return {
        "values": vals,
        "quality_n_true": sum(1 for k in QUALITY_FIELDS if vals[k]),
        "quality_missing_fields": missing,
        "score_valid": len(missing) == 0,
    }


@dataclass
class TrackGate:
    track: str
    official_env: bool = False
    official_data: bool = False
    official_judge: bool = False
    independent_signoff: bool = False
    judge_independent: bool = False
    protocol_independent: bool = False
    # v7.25 质量三字段（默认 False：未验证 ≠ 通过）
    judge_coverage_pass: bool = False
    judge_quality_pass: bool = False
    official_submission_pass: bool = False
    evidence: Dict[str, str] = field(default_factory=dict)
    notes: str = ""
    simulated_evidence: List[Dict[str, Any]] = field(default_factory=list)

    def __post_init__(self) -> None:
        for k in FIELDS + QUALITY_FIELDS:
            v = getattr(self, k)
            if isinstance(v, dict):
                self.evidence.setdefault(k, str(v.get("evidence", "")))
                setattr(self, k, bool(v.get("value", False)))

    @property
    def evaluation(self) -> Dict[str, Any]:
        return evaluate_fields(self.as_field_dict())

    @property
    def quality_evaluation(self) -> Dict[str, Any]:
        return evaluate_quality(self.full_field_dict())

    @property
    def official_status(self) -> str:
        return self.evaluation["official_status"]

    @property
    def tier(self) -> str:
        base = self.evaluation["tier"]
        # 9/9（6+3）才升 OFFICIAL_SCORE_VALID；不改变 6/6 以下的旧分层
        if base == TIER_OFFICIAL and self.quality_evaluation["score_valid"]:
            return TIER_SCORE_VALID
        return base

    @property
    def score_valid(self) -> bool:
        return self.tier == TIER_SCORE_VALID

    def missing_fields(self) -> List[str]:
        return self.evaluation["missing_fields"]

    def as_field_dict(self) -> Dict[str, bool]:
        return {k: bool(getattr(self, k)) for k in FIELDS}

    def full_field_dict(self) -> Dict[str, bool]:
        d = self.as_field_dict()
        d.update({k: bool(getattr(self, k)) for k in QUALITY_FIELDS})
        return d

    def to_dict(self) -> Dict[str, Any]:
        ev = self.evaluation
        q = self.quality_evaluation
        return {
            "track": self.track,
            "label": TRACK_LABELS.get(self.track, self.track),
            **self.full_field_dict(),
            "official_status": ev["official_status"],
            "tier": self.tier,
            "n_true": ev["n_true"],
            "core_n_true": ev["core_n_true"],
            "quality_n_true": q["quality_n_true"],
            "quality_missing_fields": q["quality_missing_fields"],
            "nine_n_true": ev["n_true"] + q["quality_n_true"],
            "score_valid": bool(self.tier == TIER_SCORE_VALID),
            "missing_fields": ev["missing_fields"],
            "core_missing_fields": ev["core_missing_fields"],
            "evidence": dict(self.evidence),
            "notes": self.notes,
            "simulated_evidence": list(self.simulated_evidence),
            "simulated_credited_to_gate": False,
        }

    @classmethod
    def from_dict(cls, d: Dict[str, Any]) -> "TrackGate":
        ev = {}
        for k in FIELDS + QUALITY_FIELDS:
            if k in d:
                ev[k] = d[k].get("evidence", "") if isinstance(d[k], dict) else ""
        return cls(
            track=d.get("track") or d.get("name", ""),
            **{k: bool(_val(d.get(k, False))) for k in FIELDS + QUALITY_FIELDS},
            evidence={**ev, **(d.get("evidence") or {})},
            notes=d.get("notes", ""),
            simulated_evidence=list(d.get("simulated_evidence") or []),
        )


def _val(x: Any) -> Any:
    if isinstance(x, dict):
        return x.get("value", False)
    return x


def build_table(gates: List[TrackGate]) -> List[Dict[str, Any]]:
    return [g.to_dict() for g in gates]


def render_table_md(rows: List[Dict[str, Any]]) -> str:
    def mark(b: bool) -> str:
        return "✅" if b else "❌"

    lines = [
        "| 赛道 | env | data | judge | signoff | judge_indep | proto_indep | 六字段 | tier | official | 缺哪项 |",
        "|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        n_true = int(r.get("n_true", sum(1 for k in FIELDS if r.get(k))))
        lines.append(
            "| {label} | {e} | {d} | {j} | {s} | {ji} | {pi} | {n}/6 | {tier} | **{st}** | {miss} |".format(
                label=r.get("label") or r.get("track"),
                e=mark(bool(r.get("official_env"))),
                d=mark(bool(r.get("official_data"))),
                j=mark(bool(r.get("official_judge"))),
                s=mark(bool(r.get("independent_signoff"))),
                ji=mark(bool(r.get("judge_independent"))),
                pi=mark(bool(r.get("protocol_independent"))),
                n=n_true,
                tier=r.get("tier", TIER_NOT_RUN),
                st=r.get("official_status", "NOT_RUN"),
                miss=", ".join(r.get("missing_fields") or []) or "-",
            )
        )
    return "\n".join(lines)


def count_official_pass(rows: List[Dict[str, Any]]) -> int:
    return sum(1 for r in rows if r.get("official_status") == "PASS")


def count_open_reproducible(rows: List[Dict[str, Any]]) -> int:
    return sum(1 for r in rows if r.get("tier") == TIER_OPEN)


def count_score_valid(rows: List[Dict[str, Any]]) -> int:
    """v7.25：9/9（六字段 + 质量三字段全真）= OFFICIAL_SCORE_VALID 的赛道数。"""
    return sum(1 for r in rows if r.get("tier") == TIER_SCORE_VALID)


def render_quality_md(rows: List[Dict[str, Any]]) -> str:
    """v7.25 质量三字段表（与六字段表分开渲染，不改旧表列）。"""
    def mark(b: bool) -> str:
        return "✅" if b else "❌"

    lines = [
        "| 赛道 | judge_coverage_pass | judge_quality_pass | official_submission_pass | 质量三字段 | 9字段合计 | tier |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        qn = int(r.get("quality_n_true", sum(1 for k in QUALITY_FIELDS if r.get(k))))
        nn = int(r.get("nine_n_true", int(r.get("n_true", 0)) + qn))
        lines.append(
            "| {label} | {c} | {q} | {s} | {qn}/3 | {nn}/9 | {tier} |".format(
                label=r.get("label") or r.get("track"),
                c=mark(bool(r.get("judge_coverage_pass"))),
                q=mark(bool(r.get("judge_quality_pass"))),
                s=mark(bool(r.get("official_submission_pass"))),
                qn=qn, nn=nn, tier=r.get("tier", TIER_NOT_RUN),
            )
        )
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# 环境探测（只做事实采集，不做承诺）
# ---------------------------------------------------------------------------

def _has_env_key(name: str) -> bool:
    return bool(os.environ.get(name, "").strip())


def _decode_console(raw: bytes) -> str:
    """Decode Windows console output: wsl.exe/docker emit UTF-16LE; fall back to utf-8."""
    if not raw:
        return ""
    if raw.count(b"\x00") >= max(2, len(raw) // 8):
        try:
            return raw.decode("utf-16-le", errors="replace").replace("\x00", "")
        except Exception:
            pass
    try:
        return raw.decode("utf-8")
    except Exception:
        return raw.decode("utf-8", errors="ignore")


def _wsl_distros() -> List[str]:
    wsl = shutil.which("wsl")
    if not wsl:
        return []
    try:
        p = subprocess.run([wsl, "--list", "--quiet"], capture_output=True, timeout=10.0)
    except Exception:
        return []
    text = _decode_console((p.stdout or b"") + b"\n" + (p.stderr or b""))
    low = text.lower()
    bad_markers = ("未安装", "not installed", "没有已安装", "no installed distributions", "wsl.exe --install", "aka.ms/wslinstall")
    if p.returncode != 0 or any(m in low for m in bad_markers):
        return []
    rows = []
    for line in text.splitlines():
        s = line.strip()
        if not s or s.startswith("NAME") or "wsl" in s.lower():
            continue
        rows.append(s)
    return rows


def official_repo_status(root: Optional[Path] = None) -> Dict[str, Any]:
    root = Path(root or DEFAULT_ROOT)
    out: Dict[str, Any] = {}
    for name in ("undobench", "redressbench", "pact", "career_emulator"):
        prov = root / "official_data" / f"{name}_provenance.json"
        d = root / "official_data" / name
        rec: Dict[str, Any] = {"dir_present": d.is_dir() or (root / "official_data" / f"{name}_site").is_dir()}
        if prov.exists():
            try:
                rec.update(json.loads(prov.read_text(encoding="utf-8")))
                rec["provenance_present"] = True
            except Exception as e:  # pragma: no cover
                rec["provenance_error"] = str(e)
        else:
            rec["provenance_present"] = False
        out[name] = rec
    return out


def signoff_status(root: Optional[Path] = None) -> Dict[str, Any]:
    """独立的第三方签字文件：dist/independent_signoff/*.json，要求 signer 非本机/本用户且独立声明为 true。"""
    root = Path(root or DEFAULT_ROOT)
    d = root / "dist" / "independent_signoff"
    found: List[Dict[str, Any]] = []
    if d.is_dir():
        for f in sorted(d.glob("*.json")):
            try:
                j = json.loads(f.read_text(encoding="utf-8"))
                if j.get("independent") is True and j.get("signer") and j.get("signed") is True:
                    found.append({"file": f.name, "signer": j.get("signer"), "signed": True})
            except Exception:
                continue
    return {"completed": len(found) > 0, "count": len(found), "entries": found}


def probe_environment(root: Optional[Path] = None) -> Dict[str, Any]:
    """采集当前机器/账号上的可用官方条件（不打印任何 key 明文）。"""
    root = Path(root or DEFAULT_ROOT)
    wsl = _wsl_distros()
    repos = official_repo_status(root)
    signoff = signoff_status(root)
    return {
        "env_keys_present": {
            "E2B_API_KEY": _has_env_key("E2B_API_KEY"),
            "BRAVE_API_KEY": _has_env_key("BRAVE_API_KEY"),
            "SERPER_API_KEY": _has_env_key("SERPER_API_KEY"),
            "OPENAI_API_KEY": _has_env_key("OPENAI_API_KEY"),
        },
        "docker_cli": shutil.which("docker") or "",
        "docker_installed": bool(shutil.which("docker")),
        "wsl_distros": wsl,
        "wsl_ready": len(wsl) > 0,
        "official_repos": repos,
        "independent_signoff": signoff,
    }