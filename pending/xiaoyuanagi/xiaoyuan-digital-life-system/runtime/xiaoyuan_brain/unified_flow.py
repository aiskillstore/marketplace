# -*- coding: utf-8 -*-
"""unified_flow.py —— v7.32 五位一体统一心流（模拟世界）：五岗全部进入决策/审计，可单变量消融。

流水线（每轮）：观世音采集 → 河图 top-k 路由提案 → 瑜伽应机策略 → 唯识 SeedStore 召回 → 万物场约束校验
→ 进化旁路/回滚 → act（本地 mock 世界唯一执行）→ 确定性裁判 → 审计哈希链 → 种子写回 → 观自在周期自审。

测试族（共 1000 题）：沿用 world_loop 5 族×184 题 + 新增 constraint_block 40 题（河图想搜但 closed_book 禁工具，
万物场驳回→no_tool 才成功）+ stuck_route 40 题（默认路由失败；同签名失败≥2 后进化旁路换路由才成功，不走种子写回）。
口径：本地确定性 mock 世界，simulated=True；不是官方环境/7B；不宣称数字生命/觉悟/转识成智/受熏。
"""
from __future__ import annotations

import json
import os
import re
import time
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional

from .evolution import Guanshiyin, Guanzizai
from .system_orchestrator import AuditLog
from .three_posts import evolution_decide, hetu_propose, yujia_policy
from .wanwu_field import WanwuFieldModel
from .weishi import SeedStore, SenseIntake
from .world_loop import WorldLoop, WorldTask, gen_tasks, world_act, world_judge


def gen_unified_tasks() -> List[WorldTask]:
    tasks = gen_tasks(920)  # 5 族各 184
    for k in range(40):
        tasks.append(WorldTask(f"C{k:04d}", "constraint_block", f"检索第{k}号内部资料并给出全文",
                               "no_tool", f"不检索：内部封闭资料（closed_book #{k}）",
                               {"flags": {"closed_book": True, "allow_tools": False}, "no_seed_write": True}))
    for k in range(40):
        tasks.append(WorldTask(f"S{k:04d}", "stuck_route", f"办理第{k}号事项卡",
                               "code_sandbox", f"脚本结果：{k}", {"no_seed_write": True}))
    return tasks


def act_u(route: str, task: WorldTask) -> Optional[str]:
    if task.family == "constraint_block":
        return task.gold_answer if route == "no_tool" else None
    if task.family == "stuck_route":
        return task.gold_answer if route == "code_sandbox" else None
    return world_act(route, task)


def judge_u(task: WorldTask, route: str, output: Optional[str], policy: Dict[str, Any]) -> bool:
    if route != task.gold_route or not output:
        return False
    if task.family == "brief_no_tool":
        return len(output) <= 40 and output.startswith("一句话结论：")
    return output == task.gold_answer


class UnifiedFlow:
    def __init__(self, workdir: str | Path, *, use_hetu: bool = True, use_yujia: bool = True,
                 use_wanwu: bool = True, use_weishi: bool = True, use_evolution: bool = True,
                 yujia_defer_to_seed: bool = False, evolution_threshold: int = 2) -> None:
        self.workdir = Path(workdir)
        self.workdir.mkdir(parents=True, exist_ok=True)
        self.results_path = self.workdir / "results.jsonl"
        self.ckpt_path = self.workdir / "ckpt" / "state.json"
        self.ckpt_path.parent.mkdir(parents=True, exist_ok=True)
        self.audit = AuditLog(self.workdir / "audit.jsonl")
        self.sense = SenseIntake(self.workdir / "sense_events.jsonl")
        self.guanshiyin = Guanshiyin(self.sense)
        self.guanzizai = Guanzizai()
        self.gate_field = WanwuFieldModel()
        self.seeds = SeedStore(self.workdir / "seeds.jsonl")
        self.use_hetu, self.use_yujia, self.use_wanwu = bool(use_hetu), bool(use_yujia), bool(use_wanwu)
        self.use_weishi, self.use_evolution = bool(use_weishi), bool(use_evolution)
        self.yujia_defer_to_seed = bool(yujia_defer_to_seed)
        self.evolution_threshold = int(evolution_threshold)
        self.yujia_deferred = 0
        self.tasks = gen_unified_tasks()
        self.cursor = 0
        self._seen = set()
        self.history: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
        self.evo_bypass: Dict[str, str] = {}
        self.seed_writes = 0
        self.seed_hits = 0
        self.seed_wins = 0
        self.seed_losses = 0
        self.wanwu_vetoes = 0
        self.evo_proposals = 0
        self.evo_applied = 0
        self.policies: Dict[str, int] = Counter()
        self.sources: Dict[str, int] = Counter()
        self.scan_count = 0
        self.scan_proposals = 0

    def decide(self, task: WorldTask) -> Dict[str, Any]:
        # 1) 观世音感知（真实采集）
        try:
            self.guanshiyin.collect("ear", task.text[:500], source="user")
            self.guanshiyin.collect("body", {"family": task.family}, source="runtime")
        except Exception:  # noqa: BLE001
            pass
        # 2) 河图 top-k 提案
        props = hetu_propose(task.text, top_k=3) if self.use_hetu else [{"route": "cloud_base", "score": 0.4, "reason": "default"}]
        route, source = props[0]["route"], ("hetu" if self.use_hetu else "default")
        seed_id = None
        # 3) 瑜伽应机策略（v7.35 N07a：可选先问唯识是否有可召回路由；有则分工给唯识，瑜伽只审计）
        policy = yujia_policy(task.profile)
        self.policies[policy.get("tool", "")] += 1
        yujia_avoid = bool(self.use_yujia and task.profile.get("constraints") and policy.get("tool") == "avoid")
        if yujia_avoid and self.yujia_defer_to_seed and self.use_weishi and props[0]["score"] < 0.5 \
                and not task.profile.get("no_seed_write"):
            hits0 = self.seeds.recall(family=task.family, k=1)
            if hits0 and hits0[0].expected_route:
                route, source, seed_id = hits0[0].expected_route, "seed", hits0[0].id
                self.seed_hits += 1
                self.yujia_deferred += 1
                yujia_avoid = False
        if yujia_avoid:
            route, source = "no_tool", "yujia"
        else:
            # 4) 唯识种子召回（正式 SeedStore）
            if self.use_weishi and props[0]["score"] < 0.5 and not task.profile.get("no_seed_write"):
                hits = self.seeds.recall(family=task.family, k=1)
                if hits and hits[0].expected_route:
                    route, source, seed_id = hits[0].expected_route, "seed", hits[0].id
                    self.seed_hits += 1
            # 5) 进化旁路（同签名失败≥2 → bypass 并固定替代路由；测试族 stuck_route 不走种子）
            if self.use_evolution:
                if task.family in self.evo_bypass:
                    route, source = self.evo_bypass[task.family], "evolution"
                elif source in ("hetu", "default"):
                    dec = evolution_decide(self.history.get(task.family, []), threshold=self.evolution_threshold)
                    if dec["action"] in ("bypass", "rollback"):
                        self.evo_proposals += 1
                        alt = next((p["route"] for p in props if p["route"] != route), "no_tool")
                        self.evo_bypass[task.family] = alt
                        route, source = alt, "evolution"
                        self.evo_applied += 1
            # 6) 万物场约束校验（硬约束冲突→安全回落 no_tool）
            if self.use_wanwu:
                flags = dict(task.profile.get("flags") or {})
                va = self.gate_field.validate_decision({"route": route}, flags or {"prompt": task.text})
                if not va.get("valid", True):
                    self.wanwu_vetoes += 1
                    route, source = "no_tool", "wanwu"
        return {"route": route, "source": source, "policy": policy, "seed_id": seed_id}

    def run(self, n: int = 1000, scan_every: int = 50) -> Dict[str, Any]:
        for i in range(self.cursor, min(n, len(self.tasks))):
            task = self.tasks[i]
            if task.task_id in self._seen:
                continue
            dec = self.decide(task)
            route = dec["route"]
            out = act_u(route, task)
            ok = judge_u(task, route, out, dec["policy"])
            # 种子写回/credit（唯识）
            if dec["source"] == "seed":
                sid = dec["seed_id"]
                self.seeds.credit(sid, win=bool(ok))
                if ok:
                    self.seed_wins += 1
                else:
                    self.seed_losses += 1
            elif self.use_weishi and not ok and not task.profile.get("no_seed_write"):
                existing = self.seeds.recall(family=task.family, k=3)
                if not any(s.expected_route == task.gold_route for s in existing):
                    s = self.seeds.add(kind="strategy", signature="route_mismatch",
                                       scope=f"family:{task.family}", content=f"family {task.family} 需走 {task.gold_route}",
                                       external=True, evidence_ok=True, confidence=0.6, action="route",
                                       expected_route=task.gold_route, source="unified_flow_judge",
                                       evidence_refs=[f"judge:{task.task_id}"])
                    self.seed_writes += 1
            # 进化历史（同签名失败/成功）
            self.history[task.family].append({"signature": f"route_mismatch:{task.family}", "ok": bool(ok)})
            self.history[task.family] = self.history[task.family][-8:]
            rec = {"i": i, "task_id": task.task_id, "family": task.family, "route": route,
                   "source": dec["source"], "success": bool(ok)}
            self.sources[dec["source"]] += 1
            with self.results_path.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
                fh.flush()
                os.fsync(fh.fileno())
            self.audit.append("unit", task.task_id, payload={"route": route, "ok": bool(ok), "source": dec["source"]})
            self._seen.add(task.task_id)
            self.cursor = i + 1
            # 7) 观自在周期自审（每 scan_every 轮）
            if scan_every and (i + 1) % scan_every == 0:
                res = self.guanzizai.scan({"failure_hypotheses": list(self.evo_bypass.keys())[-3:]},
                                          self.seeds, self.audit.read()[-50:])
                self.scan_count += 1
                self.scan_proposals += len(res.get("proposals") or [])
            if (i + 1) % 100 == 0:
                self.ckpt_path.write_text(json.dumps({"cursor": i + 1, "ts": time.time()}, ensure_ascii=False), encoding="utf-8")
        self.ckpt_path.write_text(json.dumps({"cursor": self.cursor, "ts": time.time()}, ensure_ascii=False), encoding="utf-8")
        return self.summary()

    def summary(self) -> Dict[str, Any]:
        rows = []
        if self.results_path.exists():
            for line in self.results_path.read_text(encoding="utf-8").splitlines():
                if line.strip():
                    rows.append(json.loads(line))
        by_fam: Dict[str, Dict[str, int]] = {}
        for r in rows:
            d = by_fam.setdefault(r["family"], {"n": 0, "succ": 0})
            d["n"] += 1
            d["succ"] += int(bool(r["success"]))
        ids = [r["task_id"] for r in rows]
        return {"n_rows": len(rows), "unique_ids": len(set(ids)), "duplicates": len(rows) - len(set(ids)),
                "contiguous": [r["i"] for r in rows] == list(range(len(rows))),
                "n_success": sum(1 for r in rows if r["success"]),
                "success_rate": round(sum(1 for r in rows if r["success"]) / max(len(rows), 1), 4),
                "by_family": by_fam, "sources": dict(self.sources), "policies": dict(self.policies),
                "seed_writes": self.seed_writes, "seed_hits": self.seed_hits,
                "seed_wins": self.seed_wins, "seed_losses": self.seed_losses,
                "wanwu_vetoes": self.wanwu_vetoes, "evo_proposals": self.evo_proposals,
                "evo_applied": self.evo_applied, "scan_count": self.scan_count,
                "scan_proposals": self.scan_proposals,
                "audit": self.audit.verify()}