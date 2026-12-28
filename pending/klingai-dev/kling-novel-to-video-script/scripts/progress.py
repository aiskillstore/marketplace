"""Read-only local shot progress. Never creates or polls remote tasks."""
import json
from collections import Counter
from pathlib import Path


def load_object(path):
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError("清单或记录须为 JSON 对象")
    return value


def summarize(filename):
    plan_path = Path(filename).resolve()
    plan = load_object(plan_path)
    if not isinstance(plan.get("script_version"), str) or not plan["script_version"].strip():
        raise ValueError("镜头清单缺少剧本版本")
    shots = plan.get("shots")
    if not isinstance(shots, list) or not shots:
        raise ValueError("镜头清单须有非空 shots 数组")
    identifiers, states, outputs, rows = set(), set(), set(), []
    for shot in shots:
        if not isinstance(shot, dict):
            raise ValueError("每镜须为 JSON 对象")
        for field in ("scene_id", "shot_id", "state"):
            if not isinstance(shot.get(field), str) or not shot[field].strip():
                raise ValueError("每镜须填写 scene_id、shot_id 和 state")
        state_path = (plan_path.parent / shot["state"]).resolve()
        if shot["shot_id"] in identifiers or state_path in states:
            raise ValueError("镜号或任务记录重复；请核对原镜，不要重复计费")
        identifiers.add(shot["shot_id"])
        states.add(state_path)
        receipt = load_object(state_path) if state_path.exists() else {}
        context = receipt.get("context", {})
        for name, expected in (("shot_id", shot["shot_id"]), ("scene_id", shot["scene_id"]),
                               ("script_version", plan["script_version"])):
            if receipt and context.get(name) != expected:
                raise ValueError("任务记录与清单的场号、镜号或剧本版本不符")
        status = receipt.get("status", "not_previewed")
        preview = state_path.with_name(state_path.name + ".review.json")
        if not receipt and preview.exists():
            pending = load_object(preview)
            status = "approval_consumed_check_original" if pending.get("used") else "awaiting_confirmation"
        output = receipt.get("output") or shot.get("output")
        output_path = None
        if output:
            if not isinstance(output, str):
                raise ValueError("交付路径须为字符串")
            output_path = (plan_path.parent / output).resolve()
            if output_path in outputs:
                raise ValueError("多个镜头共用交付路径，会覆盖结果")
            outputs.add(output_path)
        exists = bool(output_path and output_path.is_file() and output_path.stat().st_size > 0)
        rows.append({"scene_id": shot["scene_id"], "shot_id": shot["shot_id"],
                     "state": str(state_path), "status": status, "task_id": receipt.get("task_id"),
                     "output": str(output_path) if output_path else None,
                     "local_file_nonempty": exists, "quality_check": receipt.get("quality_check", "尚未核验"),
                     "checked_ms": receipt.get("checked_ms"),
                     "actual_usage": {k: receipt[k] for k in
                                      ("usage", "billing", "final_unit_deduction", "final_balance_deduction")
                                      if receipt.get(k) is not None} or "未返回"})
    if states & outputs:
        raise ValueError("交付路径不得覆盖任务记录")
    return {"script_version": plan["script_version"], "total_shots": len(rows),
            "counts": dict(Counter(row["status"] for row in rows)), "shots": rows,
            "remote_queried": False, "generation_tasks": 0,
            "note": "仅本地最近状态；需刷新时逐镜 collect，文件存在不等于验收通过"}
