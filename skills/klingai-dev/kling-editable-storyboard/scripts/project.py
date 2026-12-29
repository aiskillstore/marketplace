"""Build individual keyframes and optional motion previews from the editable shot list."""
import json
from pathlib import Path
from urllib.parse import urlsplit

import sequence
from mediaio import aspect, current, entries, https_url, image, image_request, nonempty

KINDS = ("image", "video")
REVIEW = "board"


def validate(doc):
    shots = entries(doc, "shots", KINDS)
    aspect(doc.get("aspect_ratio", "16:9"))
    assets = doc.get("assets", {})
    if not isinstance(assets, dict):
        raise ValueError("assets 应按引用名列出")
    for key, asset in assets.items():
        nonempty(key, "素材名")
        nonempty(asset.get("role"), "素材职责")
        nonempty(asset.get("file"), "素材路径")
    for shot in shots.values():
        for field in ("scene", "description", "camera"):
            nonempty(shot.get(field), shot["id"] + "." + field)
        duration = shot.get("seconds")
        if type(duration) not in (int, float) or not 0 < duration < float("inf"):
            raise ValueError(shot["id"] + " 的规划时长必须是正数")
        refs = shot.get("refs", [])
        if not isinstance(refs, list) or not all(r in assets for r in refs) or len(set(refs)) != len(refs):
            raise ValueError(shot["id"] + " 的素材绑定无效或重复")
    return shots


def plan(doc, items):
    return {"title": doc["title"], "shots": list(items), "seconds": sum(s["seconds"] for s in items.values()),
            "selected_keyframes": [s["id"] for s in items.values() if s.get("keyframe_reason")],
            "board_approved": sequence.approved(doc),
            "new_keyframes_if_all_requested": sum(not s.get("first_frame") for s in items.values()),
            "default_video_tasks": 0}


def frame_state(root, doc, shot):
    if shot.get("first_frame"):
        ref = shot["first_frame"]
        if urlsplit(ref).scheme:
            return {"status": "external_reference", "artifact": https_url(ref)}
        p = root / ref
        return {"status": "reused", "artifact": ref} if p.is_file() and p.stat().st_size else {"status": "source_missing"}
    return current(root, shot, "image", lambda: payload(root, doc, shot, "image"))


def payload(root, doc, shot, kind):
    if "members" in shot:
        return sequence.video_request(root, doc, shot, frame_state)
    scene = "场景：" + shot["scene"]
    body = shot["description"]
    camera = "摄影：" + shot["camera"]
    if shot.get("movement"):
        camera += "。运镜：" + shot["movement"]
    style = "全片风格：" + doc.get("style", "")
    if kind == "image":
        if shot.get("first_frame"):
            raise ValueError("此镜已指定复用首帧，无需另行生成。")
        refs, notes = [], []
        for n, key in enumerate(shot.get("refs", []), 1):
            asset = doc["assets"][key]
            refs.append((f"ref{n}", asset["file"]))
            notes.append(f"@ref{n} 仅约束{key}的{asset['role']}。")
        prompt = "\n".join([style, scene, "镜头正文：" + body, camera, "仅绘制一个静止起始画面：" +
                            (shot.get("opening") or "本镜第一个可见动作发生前的姿态"), *notes])
        return image_request(root, prompt, refs, doc.get("aspect_ratio", "16:9"))
    seconds = shot["seconds"]
    if int(seconds) != seconds or not 3 <= seconds <= 45:
        raise ValueError("动态预览规划支持 3–45 整秒，正式提交再按模型校验（4.0 最多 30 秒）。保留故事板原时长，与用户确定如何拆镜或调整。")
    first = frame_state(root, doc, shot)
    if not first.get("artifact"):
        raise ValueError("请先取得并核对本版首帧，再生成动态预览。")
    prompt = ["以 @start 为首帧，延续同一角色与空间。", scene, body, camera, style]
    if shot.get("dialogue"):
        prompt.append("对白：" + shot["dialogue"])
    if shot.get("sound"):
        prompt.append("声音设计：" + shot["sound"])
    assets = [{"type": "first_frame", "id": "start", "url": image(root, first["artifact"])}]
    if shot.get("last_frame"):
        assets.append({"type": "last_frame", "id": "end", "url": image(root, shot["last_frame"])})
        prompt.append("以 @end 为镜头结束画面。")
    return {"contents": [{"type": "prompt", "text": "\n".join(prompt)}, *assets], "settings": {"duration": int(seconds)}}


def preview_url(root, ref):
    if not ref:
        return None
    if urlsplit(ref).scheme:
        return https_url(ref)
    from urllib.parse import quote
    import os
    return quote(os.path.relpath((root / ref).resolve(), root), safe="/")


def review(path, doc, items):
    root = path.parent
    previews = {}
    for key, shot in items.items():
        frame = frame_state(root, doc, shot)
        motion = current(root, shot, "video", lambda: payload(root, doc, shot, "video"))
        previews[key] = {"image": preview_url(root, frame.get("artifact")), "video": preview_url(root, motion.get("artifact")),
                         "imageStatus": frame["status"], "videoStatus": motion["status"]}
    bundled = Path(__file__).resolve().parent.parent / "assets" / "board.html"
    data = json.dumps({"project": doc, "media": previews, "filename": path.name}, ensure_ascii=False).replace("<", "\\u003c")
    html = bundled.read_text(encoding="utf-8").replace("/*PROJECT_DATA*/null", data)
    out = root / "storyboard.html"
    if out == path:
        raise ValueError("项目源文件应为 JSON")
    import tempfile
    import os
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=root, delete=False) as f:
        tmp = Path(f.name)
        try:
            f.write(html)
            f.close()
            os.replace(tmp, out)
        finally:
            tmp.unlink(missing_ok=True)
    return {"file": str(out), "shots": len(items)}
