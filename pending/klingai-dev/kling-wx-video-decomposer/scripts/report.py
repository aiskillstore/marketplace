"""Validate the agent's evidence-based breakdown and render a standalone HTML report."""
import argparse
from html import escape
import json
import math
from pathlib import Path
import re
import sys

DIMENSIONS = ("开头吸引力", "受众与诉求", "叙事推进", "画面表达", "声音与字幕", "收束与行动")
RATIOS = ("9:16", "16:9", "1:1", "4:3", "3:4", "21:9")


def require_text(obj, fields):
    if not isinstance(obj, dict):
        raise ValueError("报告条目须为 JSON 对象。")
    for key in fields:
        if not isinstance(obj.get(key), str) or not obj[key].strip():
            raise ValueError(f"缺少文本字段 {key}")


def rows(obj, field, allow_empty=False):
    result = obj.get(field)
    if not isinstance(result, list) or not (allow_empty or result):
        raise ValueError(f"{field} 须为{'可为空的' if allow_empty else '非空'}数组")
    if not all(isinstance(item, dict) for item in result):
        raise ValueError(f"{field} 内须为 JSON 对象")
    return result


def finite(value):
    return type(value) in (int, float) and math.isfinite(value)


def load(path):
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    require_text(data, ["title", "basis", "script_type", "hypothesis"])
    duration = data.get("duration_s")
    if not finite(duration) or duration <= 0:
        raise ValueError("duration_s 须为正数")
    ids = set()
    previous = 0
    for seg in rows(data, "segments"):
        require_text(seg, ["id", "function", "evidence", "inference", "reuse"])
        start, end = seg.get("start_s"), seg.get("end_s")
        if not finite(start) or not finite(end) or not previous <= start < end <= duration:
            raise ValueError("分段时间须按顺序排列、互不重叠并落在片长内")
        if seg["id"] in ids:
            raise ValueError("分段编号重复")
        previous = end
        ids.add(seg["id"])
    scores = rows(data, "scores")
    for s in scores:
        require_text(s, ["dimension", "reason"])
        n = s.get("score")
        if "score" not in s or (n is not None and (type(n) != int or not 1 <= n <= 5)):
            raise ValueError("评分须为 1–5 的整数，证据不足填 null")
    if sorted(s["dimension"] for s in scores) != sorted(DIMENSIONS):
        raise ValueError("请按约定六个维度各评一次")
    shot_ids = set()
    for shot in rows(data, "shots", allow_empty=True):
        require_text(shot, ["id", "segment", "prompt", "aspect_ratio"])
        if not re.fullmatch(r"S[0-9]{2,4}", shot["id"]) or shot["id"] in shot_ids:
            raise ValueError("镜号须为 S 加 2–4 位数字且唯一")
        if shot["segment"] not in ids or shot["aspect_ratio"] not in RATIOS:
            raise ValueError(f"{shot['id']} 的原片分段或画幅无效")
        if type(shot.get("duration")) != int or not 3 <= shot["duration"] <= 30:
            raise ValueError("每个可灵生成镜头须为 3–30 整秒")
        if "first_frame" in shot:
            require_text(shot, ["first_frame"])
            if "://" in shot["first_frame"]:
                raise ValueError("first_frame 填用户选定的本地图片路径")
        shot_ids.add(shot["id"])
    return data


def h(value):
    return escape(str(value), quote=True)


def table(headings, records):
    head = "".join(f"<th scope='col'>{h(cell)}</th>" for cell in headings)
    body = "".join("<tr>" + "".join(f"<td>{h(cell)}</td>" for cell in row) + "</tr>" for row in records)
    return f"<div class='scroll'><table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table></div>"


def render(data):
    sections = [
        ("结构分段", table(["原片时间（秒）", "叙事作用", "画面或声音证据", "可能的作用", "可借鉴做法"],
         ((f"{s['id']} · {s['start_s']:g}–{s['end_s']:g}", s["function"], s["evidence"], s["inference"], s["reuse"])
          for s in data["segments"]))),
        ("六维判断", table(["维度", "评分", "依据"],
         ((s["dimension"], "证据不足" if s["score"] is None else f"{s['score']}/5", s["reason"]) for s in data["scores"]))),
    ]
    if data["shots"]:
        sections.append(("可灵改编分镜", table(["镜号", "借鉴段落", "目标时长与画幅", "新镜头提示词"],
            ((s["id"], s["segment"], f"{s['duration']} 秒 · {s['aspect_ratio']}", s["prompt"]) for s in data["shots"]))))
    body = "".join(f"<section><h2>{heading}</h2>{content}</section>" for heading, content in sections)
    css = """*{box-sizing:border-box}body{margin:0;background:#f6f6f1;color:#172821;font:16px/1.65 system-ui,sans-serif}
main{max-width:1080px;margin:auto;padding:42px 5vw}h1{font-size:clamp(27px,4vw,42px);line-height:1.2}
h2{margin:32px 0 10px}header{border-bottom:2px solid #37684f;padding-bottom:12px}.basis{color:#41574c}
table{border-collapse:collapse;width:100%;background:white}th,td{text-align:left;vertical-align:top;padding:10px 14px;border-bottom:1px solid #d8ded9}
th{background:#dce9df;white-space:nowrap}td{min-width:76px;overflow-wrap:anywhere}.scroll{overflow-x:auto}
@media print{main{padding:0}.scroll{overflow:visible}body{background:white}tr{break-inside:avoid}}"""
    title = h(data["title"])
    return f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title><style>{css}</style><main><header><h1>{title}</h1><p>{h(data['script_type'])} · 原片 {data['duration_s']:g} 秒</p>
<p class="basis">分析依据　{h(data['basis'])}</p></header><h2>传播假设</h2><p>{h(data['hypothesis'])}</p>{body}</main></html>"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plan", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    try:
        html = render(load(args.plan))
        if args.out.suffix.lower() != ".html":
            raise ValueError("输出路径须为 .html")
        with args.out.open("x", encoding="utf-8") as out:
            out.write(html)
        print(args.out.resolve())
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
