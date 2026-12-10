#!/usr/bin/env python3
"""Build marketplace layouts from the same reviewed skill sources."""
import copy
import hashlib
import json
from pathlib import Path
import zipfile

import yaml

ROOT = Path(__file__).resolve().parents[1]
FILES = [
    "SKILL.md", "LICENSE", "agents/openai.yaml",
    "references/editing-and-tracking.md", "references/rendering.md",
    "references/templates.md", "references/mobile-compatibility.md",
    "assets/template-a.jpg", "assets/template-b.jpg", "assets/template-d.jpg", "assets/summary-a.jpg",
    "assets/hole-map-d.jpg",
    "references/full-hole-editing.md", "references/scorecards-and-grouping.md", "references/styles.md",
    "scripts/plan_holes.py", "scripts/auto_group_holes.py", "scripts/tee_hole_map.py",
    "references/tee-location-and-maps.md",
    "scripts/finish_audio.py", "scripts/native_cut.swift",
    "scripts/overlay_styles.swift", "scripts/render_c.swift", "scripts/verify_export.py",
    "scripts/media_io.py", "scripts/media_scope.swift",
]
_, header, body = (ROOT / "SKILL.md").read_text().split("---", 2)
BASE = yaml.safe_load(header)
NAME = BASE["name"]
VERSION = BASE["metadata"]["version"]
ZH = "高尔夫开球与整洞剪辑"
EN = "Golf Tee Edit"
DESCRIPTION_ZH = (
    "剪辑高尔夫开球、完整一洞与多洞实战：去空挥、按真实顺序保留每杆及短杆推杆结果；"
    "辅助分洞，仅用开球 GPS 匹配球洞并加简图，识别不明先确认；原色原声、A/B/D 模板（默认 A）、短尾和记分卡；需视觉复核，渲染限 macOS HLG。"
)
DESCRIPTION_EN = (
    "Edit tee shots, complete holes and multi-hole vlogs; preserve shot outcomes, "
    "original look and sound, with reviewed-event grouping, tee-GPS hole diagrams, selectable A/B/D trails (A by default) and scorecards. "
    "Requires visual review and local execution; bundled renderers target macOS HLG footage."
)
PROMPTS = [
    "只用开球原片的位置匹配球场和球洞，能确定就加球洞简图，不能确定先问我。",
    "去掉空挥，每杆保留正式起杆前约一秒到完整收杆，保留原色原声。",
    "把这些素材按拍摄时间和击球场景分成完整三洞，保留短杆推杆结果；核对成绩后添加记分卡，输出干净版和默认 A 模板版，不加下一洞过场。",
    "球看不清时结束轨迹，不估计不可见球位。",
    "允许球丢失后的短时轨迹估计，工作记录区分实测和预测。",
    "先检查这批 SDR 视频是否适用附带工具，不要把 SDR 直接标成 HDR。",
    "检查成片的解码、帧数、色彩和音画同步，并指出仍需视觉确认的项目。",
]


def main():
    out = ROOT / "dist"
    out.mkdir(exist_ok=True)
    checksums = []
    for target in ("standard", "workbuddy", "skillhub", "doubao", "doubao-skill"):
        meta = copy.deepcopy(BASE)
        if target != "standard":
            meta["description"] = DESCRIPTION_ZH
        prefix = f"{NAME}/"
        if target == "workbuddy":
            meta.update(
                display_name=ZH, display_name_en=EN,
                description_zh=DESCRIPTION_ZH, description_en=DESCRIPTION_EN,
                version=VERSION, author=BASE["metadata"]["author"],
                examples_zh=PROMPTS[:3], examples_en=[
                    "Use only the tee-shot source location to identify the course and hole; add a hole diagram when clear, otherwise ask me to confirm.",
                    "Remove practice swings; keep roughly one second before takeaway through the full finish, preserving the original look and sound.",
                    "Group reviewed shots into three complete holes, retain putting outcomes, confirm scores and add scorecards; export clean and default template A versions without next-hole interstitials.",
                ],
            )
        elif target == "skillhub":
            meta.update(
                slug=NAME, displayName=ZH, version=VERSION,
                author=BASE["metadata"]["author"],
                summary="高尔夫开球与整洞剪辑，仅用开球 GPS 匹配球洞简图，辅助分洞、A/B/D 模板和记分卡；需视觉核对，渲染限 macOS HLG。",
                tags=["golf", "video-editing", "macos"],
                homepage=BASE["metadata"]["homepage"],
            )
        elif target in ("doubao", "doubao-skill"):
            prefix = f"skills/{NAME}/" if target == "doubao" else ""
            meta["metadata"].update(display_name=ZH, display_description=DESCRIPTION_ZH)
            if target == "doubao-skill":
                meta["metadata"]["icon"] = "./assets/icon.png"

        contents = {prefix + name: (ROOT / name).read_bytes() for name in FILES}
        if target == "skillhub":
            contents[prefix + "LICENSE.md"] = contents.pop(prefix + "LICENSE")
        if target != "standard":
            contents[prefix + "SKILL.md"] = (
                "---\n" + yaml.safe_dump(meta, allow_unicode=True, sort_keys=False)
                + "---" + body
            ).encode()
        if target == "doubao-skill":
            contents["assets/icon.png"] = (ROOT / "packaging/icon.png").read_bytes()
        elif target == "doubao":
            manifest = json.loads((ROOT / "packaging/doubao/plugin.json").read_text())
            if manifest["name"] != NAME or manifest["version"] != VERSION:
                raise ValueError("Doubao manifest name/version differs from SKILL.md")
            contents.update({
                "plugin.json": json.dumps(manifest, ensure_ascii=False, indent=2).encode() + b"\n",
                "com.doubao/assets/icon.png": (ROOT / "packaging/icon.png").read_bytes(),
                "LICENSE": (ROOT / "LICENSE").read_bytes(),
            })

        package = out / f"{NAME}-{VERSION}-{target}.zip"
        with zipfile.ZipFile(package, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            for name, data in sorted(contents.items()):
                info = zipfile.ZipInfo(name, date_time=(2026, 12, 10, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o100644 << 16
                archive.writestr(info, data)
        digest = hashlib.sha256(package.read_bytes()).hexdigest()
        checksums.append(f"{digest}  {package.name}\n")
        print(f"{package.name}: {len(contents)} files, {package.stat().st_size} bytes")
    (out / "SHA256SUMS").write_text("".join(checksums))


if __name__ == "__main__":
    main()
