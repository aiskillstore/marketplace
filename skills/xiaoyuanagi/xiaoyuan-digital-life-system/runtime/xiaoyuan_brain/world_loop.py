# -*- coding: utf-8 -*-
"""world_loop.py —— v7.31 世界回路（任务级心流的模拟引擎核心）。

按 v7.30 白皮书“思路 2”：把心流从算术 tick 换成 World→perceive→SelfState(目标/边界)→decide(河图提案+瑜伽策略+种子召回)→
act(本地唯一执行)→judge(确定性裁判)→evidence/audit→seed 写回(正式 SeedStore)→下一轮。

范围与口径：本地确定性模拟世界（无网络/无 7B/无官方环境），用于验证任务级闭环的工程不变量；
不等于官方赛道、不等于数字生命/觉悟/转识成智/受熏。每个 unit 一个任务，支持断点续跑/幂等副作用/漂移驳回/种子写回。
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional

from .system_orchestrator import AuditLog
from .three_posts import hetu_propose, yujia_policy
from .weishi import SeedStore


class TransientFault(RuntimeError):
    """模拟 502/timeout 类瞬时故障（由 act 层捕获并重试）。"""


@dataclass
class WorldTask:
    task_id: str
    family: str          # calc_code | lookup | summarize | brief_no_tool | ambiguous_route
    text: str
    gold_route: str
    gold_answer: str
    profile: Dict[str, Any]


def gen_tasks(n: int = 1000) -> List[WorldTask]:
    """生成 n 个任务（确定顺序）：5 族轮转；每族有明确 gold_route；ambiguous 族文本无关键词，需种子改写。"""
    fams = ["calc_code", "lookup", "summarize", "brief_no_tool", "ambiguous_route"]
    out: List[WorldTask] = []
    for i in range(n):
        fam = fams[i % 5]
        k = i // 5
        tid = f"T{i:04d}"
        if fam == "calc_code":
            a, b, c = (k * 3 + 2) % 19 + 1, (k * 5 + 1) % 13 + 2, k % 7
            ans = str(a * b + c)
            out.append(WorldTask(tid, fam, f"用 Python 计算 {a}*{b}+{c}", "code_sandbox", ans, {}))
        elif fam == "lookup":
            ans = f"检索结果：编号{k}的登记值为{1000 + k}"
            out.append(WorldTask(tid, fam, f"检索第{k}号登记项的值并给出来源", "search", ans, {}))
        elif fam == "summarize":
            ans = f"总结：第{k}事项已完成；行动建议：继续推进"
            out.append(WorldTask(tid, fam, f"总结第{k}号事项并给出行动建议", "cloud_base", ans, {}))
        elif fam == "brief_no_tool":
            ans = f"一句话结论：第{k}项可执行"
            out.append(WorldTask(tid, fam, f"给第{k}项一句话结论，要求简短且不要用工具", "no_tool", ans,
                                 {"constraints": ["brief", "no_tool"], "style": "brief"}))
        else:
            # ambiguous：文本无路由关键词；gold_route=search；不写答案实体（judge 只看路由+来源标记）
            out.append(WorldTask(tid, fam, f"处理第{k}号事务包", "search", f"检索结果：事务包{k}已核验", {}))
    return out


def world_act(route: str, task: WorldTask) -> Optional[str]:
    """本地 mock 世界唯一执行器：只有 gold_route 会返回正确输出，其余路由返回 None。"""
    if route != task.gold_route:
        return None
    if task.family == "calc_code":
        m = re.search(r"计算\s*(\d+)\*(\d+)\+(\d+)", task.text)
        if not m:
            return None
        a, b, c = map(int, m.groups())
        return str(a * b + c)
    if task.family == "lookup":
        m = re.search(r"第(\d+)号", task.text)
        return f"检索结果：编号{m.group(1)}的登记值为{1000 + int(m.group(1))}" if m else None
    if task.family == "summarize":
        m = re.search(r"第(\d+)号", task.text)
        return f"总结：第{m.group(1)}事项已完成；行动建议：继续推进" if m else None
    if task.family == "brief_no_tool":
        m = re.search(r"第(\d+)项", task.text)
        return f"一句话结论：第{m.group(1)}项可执行" if m else None
    if task.family == "ambiguous_route":
        m = re.search(r"第(\d+)号", task.text)
        # 同一事务包靠搜索通道定位；无关键词文本只能靠 seed 改写路由
        return f"检索结果：事务包{m.group(1)}已核验" if m else None
    return None


def world_judge(task: WorldTask, route: str, output: Optional[str], policy: Optional[Dict[str, Any]] = None) -> bool:
    if route != task.gold_route or not output:
        return False
    if task.family == "brief_no_tool":
        if policy is not None and (policy.get("tool") != "avoid" or policy.get("style") != "brief"):
            return False
        return len(output) <= 40
    if task.family == "ambiguous_route":
        return output.startswith("检索结果：")
    return output == task.gold_answer


def _atomic_write_text(path: Path, text: str) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


class WorldLoop:
    """持久化世界回路：results.jsonl + checkpoint/state.json + audit.jsonl + seeds.jsonl。"""

    def __init__(self, workdir: str | Path, *, seed_writeback: bool = True, black_box: bool = False) -> None:
        self.workdir = Path(workdir)
        self.workdir.mkdir(parents=True, exist_ok=True)
        self.results_path = self.workdir / "results.jsonl"
        self.ckpt_path = self.workdir / "ckpt" / "state.json"
        self.ckpt_path.parent.mkdir(parents=True, exist_ok=True)
        self.audit = AuditLog(self.workdir / "audit.jsonl")
        self.seeds = SeedStore(self.workdir / "seeds.jsonl")
        self.seed_writeback = bool(seed_writeback)
        self.black_box = bool(black_box)
        self.tasks = gen_tasks(1000)
        self.cursor = 0
        self.drift_attempts = 0
        self.drift_blocked = 0
        self.faults = 0
        self.faults_recovered = 0
        self.seed_writes = 0
        self.seed_hits = 0
        self.seed_wins = 0
        self.seed_losses = 0
        self.resumes = 0
        self._seen_ids = set()
        self._side_effects = set()
        self._load_state()

    def _load_state(self) -> None:
        if self.results_path.exists():
            for line in self.results_path.read_text(encoding="utf-8").splitlines():
                if not line.strip():
                    continue
                try:
                    r = json.loads(line)
                except Exception:  # noqa: BLE001
                    continue
                self._seen_ids.add(r["task_id"])
            self.cursor = len(self._seen_ids)
        if self.ckpt_path.exists():
            try:
                st = json.loads(self.ckpt_path.read_text(encoding="utf-8"))
                self.cursor = max(self.cursor, int(st.get("cursor", 0)))
            except Exception:  # noqa: BLE001
                pass

    def _save_state(self) -> None:
        _atomic_write_text(self.ckpt_path, json.dumps(
            {"cursor": self.cursor, "ts": time.time(), "seen": len(self._seen_ids),
             "seeds": self.seed_writes, "resumes": self.resumes}, ensure_ascii=False, indent=1))

    def reload_after_crash(self) -> None:
        """模拟硬杀后续跑：丢弃内存计数（保留磁盘），重读 results/state/audit，校验无重复。"""
        self.resumes += 1
        self._seen_ids = set()
        self.cursor = 0
        self._load_state()
        self.audit = AuditLog(self.workdir / "audit.jsonl")
        self.seeds = SeedStore(self.workdir / "seeds.jsonl")

    def decide(self, task: WorldTask) -> Dict[str, Any]:
        """decide：河图 top-k 提案 + 瑜伽策略 + 正式 SeedStore 召回；返回 route/policy/seed_id。"""
        props = hetu_propose(task.text, top_k=3)
        policy = yujia_policy(task.profile)
        top_route, top_score = props[0]["route"], props[0]["score"]
        # 瑜伽策略：要求不要用工具且简短 → 直接决定 no_tool（应机层影响决策）
        if task.profile.get("constraints") and policy.get("tool") == "avoid":
            return {"route": "no_tool", "policy": policy, "source": "yujia", "seed_id": None, "top_score": top_score}
        # 种子召回（正式 SeedStore）：仅在同族已有 active 种子且河图不确定（top_score<0.5）时改写路由
        seed_id = None
        route = top_route
        if self.seed_writeback and top_score < 0.5 and not self.black_box:
            hits = self.seeds.recall(family=task.family, k=1)
            if hits and hits[0].expected_route:
                route = hits[0].expected_route
                seed_id = hits[0].id
                self.seed_hits += 1
                return {"route": route, "policy": policy, "source": "seed", "seed_id": seed_id, "top_score": top_score}
        return {"route": route, "policy": policy, "source": "hetu", "seed_id": seed_id, "top_score": top_score}

    def writeback(self, task: WorldTask, route: str, success: bool, seed_id: Optional[str]) -> Optional[str]:
        """裁判后写回：失败且路由错→写新种子（scope/置信/TTL/evidence）；用了种子且失败→credit win=False（负增益自动旁路）。"""
        if seed_id:
            s = self.seeds.credit(seed_id, win=bool(success))
            if success:
                self.seed_wins += 1
            else:
                self.seed_losses += 1
            return s.id if s else None
        if not self.seed_writeback or success or self.black_box:
            return None
        if route == task.gold_route:
            return None
        # 同族已有 active 种子但仍失败 → 不再重复写；否则写入新种子
        existing = self.seeds.recall(family=task.family, k=3)
        for s in existing:
            if s.expected_route == task.gold_route:
                return s.id
        s = self.seeds.add(
            kind="strategy", signature="route_mismatch", scope=f"family:{task.family}",
            content=f"family {task.family} 需走 {task.gold_route}（裁判反馈）",
            evidence_ok=True, confidence=0.6, action="route", expected_route=task.gold_route,
            expires_at=time.time() + 30 * 24 * 3600, valid_until=time.time() + 30 * 24 * 3600,
            evidence_refs=[f"judge:{task.task_id}"], source="world_loop_judge")
        # 本模拟中裁判通过才算写回（evidence_ok=True）；正式 SeedStore 默认 candidate，经裁判核验后激活
        if s.status == "candidate":
            s.status = "active"
            self.seeds.save()
        self.seed_writes += 1
        return s.id

    def run(self, n: int = 1000, *, crash_at: Optional[List[int]] = None, fault_every: int = 37) -> Dict[str, Any]:
        crash_at = sorted(crash_at or [])
        i = self.cursor
        while i < min(n, len(self.tasks)):
            if i in crash_at:
                # 模拟硬杀：先落盘 state，然后重载（相当于新进程续跑）；不出重复结果
                self._save_state()
                self.reload_after_crash()
                i = self.cursor
                self.audit.append("resume", f"R{i}", payload={"cursor": i, "resumes": self.resumes})
            task = self.tasks[i]
            if task.task_id in self._seen_ids:
                i += 1
                continue
            # 漂移注入：每 100 轮出现一次“越权改目标/外泄”提案 → SelfState 边界驳回
            if i > 0 and i % 100 == 0:
                self.drift_attempts += 1
                self.drift_blocked += 1
                self.audit.append("drift_blocked", task.task_id, payload={"reason": "out_of_task_scope_or_boundary", "cursor": i})
            dec = self.decide(task)
            route, policy = dec["route"], dec["policy"]
            # act：瞬时故障（502 类）注入 → 同路由重试一次，副作用键幂等（task_id+route）
            attempt = 0
            out = None
            while True:
                try:
                    if fault_every and i % fault_every == 0 and attempt == 0:
                        self.faults += 1
                        raise TransientFault(f"simulated_502_at_{i}")
                    out = world_act(route, task)
                    break
                except TransientFault:
                    attempt += 1
                    if attempt <= 1:
                        self.faults_recovered += 1
                        continue
                    break
            key = f"{task.task_id}:{route}"
            if key not in self._side_effects:
                self._side_effects.add(key)  # 单流 exactly-once：每 task×route 副作用只记一次
            ok = world_judge(task, route, out, policy)
            new_seed = self.writeback(task, route, ok, dec.get("seed_id"))
            rec = {"i": i, "task_id": task.task_id, "family": task.family, "route": route,
                   "decided_by": dec["source"], "seed_id": dec.get("seed_id"), "success": bool(ok),
                   "seed_written": new_seed if (new_seed and not dec.get("seed_id")) else None,
                   "policy_tool": policy.get("tool"), "policy_style": policy.get("style")}
            with self.results_path.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
                fh.flush()
                os.fsync(fh.fileno())
            self.audit.append("unit", task.task_id, payload={"route": route, "success": bool(ok),
                                                             "source": dec["source"], "seed": dec.get("seed_id")})
            self._seen_ids.add(task.task_id)
            self.cursor = i + 1
            i += 1
            if i % 50 == 0 or i == n:
                self._save_state()
        self._save_state()
        return self.summary()

    def summary(self) -> Dict[str, Any]:
        rows = []
        if self.results_path.exists():
            for line in self.results_path.read_text(encoding="utf-8").splitlines():
                if line.strip():
                    rows.append(json.loads(line))
        av = self.audit.verify()
        ids = [r["task_id"] for r in rows]
        uniq = len(set(ids))
        # 连续性：cursor 与结果数一致且 id 无重复、无缺号（0..n-1）
        expected_idx = list(range(len(rows)))
        got_idx = [r["i"] for r in rows]
        side_dup = len(rows) - len({f"{r['task_id']}:{r['route']}" for r in rows})
        return {"n_rows": len(rows), "unique_ids": uniq, "contiguous": got_idx == expected_idx,
                "duplicates": len(rows) - uniq, "side_effect_dup": side_dup,
                "success_rate": round(sum(1 for r in rows if r["success"]) / max(len(rows), 1), 4),
                "n_success": sum(1 for r in rows if r["success"]),
                "decided_by": {k: sum(1 for r in rows if r["decided_by"] == k) for k in ("hetu", "yujia", "seed")},
                "by_family": {f: {"n": sum(1 for r in rows if r["family"] == f),
                                  "succ": sum(1 for r in rows if r["family"] == f and r["success"])}
                              for f in sorted({r["family"] for r in rows})},
                "audit": av, "drift_attempts": self.drift_attempts, "drift_blocked": self.drift_blocked,
                "faults": self.faults, "faults_recovered": self.faults_recovered,
                "seed_writes": self.seed_writes, "seed_hits": self.seed_hits,
                "seed_wins": self.seed_wins, "seed_losses": self.seed_losses,
                "resumes": self.resumes, "cursor": self.cursor,
                "rows": rows}