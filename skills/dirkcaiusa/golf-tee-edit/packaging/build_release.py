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
    "scripts/finish_audio.py", "scripts/native_cut.swift",
    "scripts/render_c.swift", "scripts/verify_export.py",
]
_, header, body = (ROOT / "SKILL.md").read_text().split("---", 2)
BASE = yaml.safe_load(header)
NAME = BASE["name"]
VERSION = BASE["metadata"]["version"]
ZH = "高尔夫开球剪辑"
EN = "Golf Tee Edit"
DESCRIPTION_EN = (
    "Trim real golf tee shots, remove practice swings and render a fading white "
    "ball trail while preserving the original look and sound. Requires visual "
    "review and local execution; bundled renderers target macOS HLG footage."
)
PROMPTS = [
    "按拍摄时间整理这些高尔夫开球视频，先检查重复镜头和实际杆数。",
    "去掉空挥，每杆保留正式起杆前约一秒到完整收杆，保留原色原声。",
    "分别导出无轨迹版和白色渐隐短尾轨迹版。",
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
        prefix = f"{NAME}/"
        if target == "workbuddy":
            meta.update(
                display_name=ZH, display_name_en=EN,
                description_zh=BASE["description"], description_en=DESCRIPTION_EN,
                version=VERSION, author=BASE["metadata"]["author"],
                examples_zh=PROMPTS[:3], examples_en=[
                    "Sort these golf tee-shot videos by capture time and check duplicates and shot count.",
                    "Remove practice swings; keep roughly one second before takeaway through the full finish, preserving the original look and sound.",
                    "Export a clean version and a fading short white ball-trail version.",
                ],
            )
        elif target == "skillhub":
            meta.update(
                slug=NAME, displayName=ZH, version=VERSION,
                author=BASE["metadata"]["author"],
                summary="高尔夫开球精剪与白色短尾轨迹，原色原声；需逐帧审查，附带工具限 macOS HLG。",
                tags=["golf", "video-editing", "macos"],
                homepage=BASE["metadata"]["homepage"],
            )
        elif target in ("doubao", "doubao-skill"):
            prefix = f"skills/{NAME}/" if target == "doubao" else ""
            meta["metadata"].update(display_name=ZH, display_description=BASE["description"])
            if target == "doubao-skill":
                meta["metadata"]["icon"] = "./assets/icon.png"

        contents = {prefix + name: (ROOT / name).read_bytes() for name in FILES}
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
                info = zipfile.ZipInfo(name, date_time=(2026, 12, 6, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o100644 << 16
                archive.writestr(info, data)
        digest = hashlib.sha256(package.read_bytes()).hexdigest()
        checksums.append(f"{digest}  {package.name}\n")
        print(f"{package.name}: {len(contents)} files, {package.stat().st_size} bytes")
    (out / "SHA256SUMS").write_text("".join(checksums))


if __name__ == "__main__":
    main()
