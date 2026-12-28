"""Build approved, contiguous shot groups from the editable board."""
import hashlib
import json
import re
from decimal import Decimal
from itertools import groupby

from mediaio import image, nonempty


def digest(data):
    encoded = json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(encoded.encode()).hexdigest()


def board_revision(doc):
    return digest({key: value for key, value in doc.items()
                   if key not in ("approval", "clip_takes", "retired_ids")})


def approved(doc):
    return doc.get("approval") == board_revision(doc)


def timing(shot):
    return Decimal(str(shot["seconds"]))


def clock(value):
    return format(value.normalize(), "f")


def groups(doc):
    groups_by_id = {}
    shot_ids = {s["id"].casefold() for s in doc["shots"]}
    for key, rows in groupby(doc["shots"], key=lambda s: s.get("clip_id", "").strip()):
        group = list(rows)
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,59}", key):
            raise ValueError(group[0]["id"] + " 缺少有效片段编号，如 C01。")
        if key.casefold() in shot_ids or key.casefold() in {k.casefold() for k in groups_by_id}:
            raise ValueError(key + " 编号与镜号冲突，或包含不相邻的镜头。")
        duration = sum(timing(s) for s in group)
        if duration != int(duration) or not 3 <= duration <= 45:
            raise ValueError(f"{key} 共 {clock(duration)} 秒；规划需 3–45 整秒（4.0 提交最多 30 秒），请调整分组。")
        take = doc.get("clip_takes", {}).get(key, 1)
        if type(take) is not int or take < 1:
            raise ValueError(key + " 的版本必须是正整数")
        groups_by_id[key] = {"id": key, "members": group, "seconds": int(duration), "video_take": take}
    return groups_by_id


def detail(doc, group):
    cursor = Decimal(0)
    beats, prompts, refs = [], [], []
    for shot in group["members"]:
        end = cursor + timing(shot)
        beat = f"{shot['id']} [{clock(cursor)}–{clock(end)}s]"
        beats.append(beat)
        action = [shot["scene"], shot["description"], shot["camera"], shot.get("movement", "")]
        if shot.get("dialogue"):
            action.append("对白 " + shot["dialogue"])
        if shot.get("sound"):
            action.append("声音 " + shot["sound"])
        sentences = []
        for part in filter(None, action):
            part = part.strip()
            sentences.append(part if part.endswith(("。", "！", "？", "”", ".", "!", "?")) else part + "。")
        prompts.append(beat + " " + "".join(sentences))
        for name in shot.get("refs", []):
            reference = doc["assets"][name]
            label = f"{name}（{reference['role']}） {reference['file']}"
            if label not in refs:
                refs.append(label)
        cursor = end
    if doc.get("style"):
        prompts.insert(0, doc["style"])
    return "\n".join(beats), "\n".join(refs), "\n".join(prompts)


def approve(doc):
    for shot in doc["shots"]:
        for key in ("source", "purpose"):
            nonempty(shot.get(key), shot["id"] + "." + key)
    planned = groups(doc)
    doc["approval"] = board_revision(doc)
    return list(planned)


def video_request(root, doc, group, frame_state):
    if not approved(doc):
        raise ValueError("当前故事板需重新确认，才可提交片段。")
    start = group["members"][0]
    frame = frame_state(root, doc, start).get("artifact")
    if not frame:
        raise ValueError(group["id"] + " 需要本组第一镜 " + start["id"] + " 的已核对首帧。")
    prompt = detail(doc, group)[2]
    contents = [{"type": "prompt", "text": "以 @start 为首帧。\n" + prompt},
                {"type": "first_frame", "id": "start", "url": image(root, frame)}]
    last = group["members"][-1].get("last_frame")
    if last:
        contents[0]["text"] += "\n以 @end 为片段结束画面。"
        contents.append({"type": "last_frame", "id": "end", "url": image(root, last)})
    return {"contents": contents, "settings": {"duration": group["seconds"]}}
