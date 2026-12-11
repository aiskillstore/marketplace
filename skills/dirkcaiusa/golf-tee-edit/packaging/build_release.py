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
    "SKILL.md", "README.md", "EVALUATION.md", "PRIVACY.md", "LICENSE", "agents/openai.yaml",
    "references/editing-and-tracking.md", "references/rendering.md",
    "references/templates.md", "references/mobile-compatibility.md",
    "assets/trajectory-white.json", "assets/trajectory-orange.json", "assets/trajectory-cyan.json",
    "references/full-hole-editing.md", "references/scorecards-and-grouping.md", "references/styles.md",
    "scripts/plan_holes.py", "scripts/auto_group_holes.py", "scripts/tee_hole_map.py",
    "references/tee-location-and-maps.md",
    "scripts/finish_audio.py", "scripts/native_cut.swift",
    "scripts/overlay_styles.swift", "scripts/render_c.swift", "scripts/verify_export.py",
    "scripts/media_io.py", "scripts/media_scope.swift",
    "scripts/analysis_cache.py", "scripts/preview_edit.py",
    "references/communication.md", "references/preview-and-reuse.md",
    "references/trajectory-styles.md",
]
ZH_ASSETS = [
    "assets/template-a.jpg", "assets/template-b.jpg", "assets/template-d.jpg",
    "assets/summary-a.jpg", "assets/hole-map-d.jpg", "assets/scorecards-three-column.jpg",
]
_, header, _ = (ROOT / "SKILL.md").read_text().split("---", 2)
BASE = yaml.safe_load(header)
_, zh_header, zh_body = (ROOT / "packaging/zh/SKILL.zh.md").read_text().split("---", 2)
ZH_BASE = yaml.safe_load(zh_header)
NAME = BASE["name"]
VERSION = BASE["metadata"]["version"]
ZH = "高尔夫开球与整洞剪辑"
EN = "Golf Tee Edit"
DESCRIPTION_ZH = ZH_BASE["description"]
DESCRIPTION_EN = BASE["description"]
PROMPTS = [
    "分析这组高尔夫素材，推荐剪辑方向，先给我看平滑白色双轨迹样片，确认后再出整洞正片。",
    "沿用刚确认的样式，复用分析完成全片；非推杆保留完整上杆、下杆与随挥轨迹，推杆不加轨迹。",
    "把球迹改为橙红色，保留计杆卡与球洞图；先给我看修改区域的短样。",
]


def main():
    if ZH_BASE["name"] != NAME or ZH_BASE["metadata"]["version"] != VERSION:
        raise ValueError("Chinese documentation name/version differs from SKILL.md")
    out = ROOT / "dist"
    out.mkdir(exist_ok=True)
    checksums = []
    for target in ("standard", "workbuddy", "skillhub", "doubao", "doubao-skill"):
        chinese = target != "standard"
        meta = copy.deepcopy(ZH_BASE if chinese else BASE)
        prefix = f"{NAME}/"
        if target == "workbuddy":
            meta.update(
                display_name=ZH, display_name_en=EN,
                description_zh=DESCRIPTION_ZH, description_en=DESCRIPTION_EN,
                version=VERSION, author=BASE["metadata"]["author"],
                examples_zh=PROMPTS[:3], examples_en=[
                    "Review this golf footage, recommend an editing direction, and show a smooth white dual-trail preview before rendering the complete hole after confirmation.",
                    "Reuse the accepted style and reviewed analysis for the complete film; retain visible backswing, downswing and follow-through clubhead paths on non-putts, and skip trails on putts.",
                    "Change the ball trail to orange while keeping scorecards and the hole diagram; show a short preview of the changed area first.",
                ],
            )
        elif target == "skillhub":
            meta.update(
                slug=NAME, displayName=ZH, version=VERSION,
                author=BASE["metadata"]["author"],
                summary="先确认样片再出片，平滑球迹与完整挥杆杆头轨迹、独立配色、计杆卡和球洞图；原色原声，渲染限 macOS HLG。",
                tags=["golf", "video-editing", "macos"],
                homepage=BASE["metadata"]["homepage"],
            )
        elif target in ("doubao", "doubao-skill"):
            prefix = f"skills/{NAME}/" if target == "doubao" else ""
            meta["metadata"].update(display_name=ZH, display_description=DESCRIPTION_ZH)
            if target == "doubao-skill":
                meta["metadata"]["icon"] = "./assets/icon.png"

        contents = {}
        for name in FILES + (ZH_ASSETS if chinese else []):
            localized = ROOT / "packaging/zh" / name
            source = localized if chinese and localized.is_file() else ROOT / name
            data = source.read_bytes()
            if name == "README.md" and not chinese:
                data = data.decode().split("\n[Chinese guide]", 1)[0].rstrip().encode() + b"\n"
            if target == "skillhub" and name.endswith(".md"):
                data = data.decode().replace("](LICENSE)", "](LICENSE.md)").encode()
            contents[prefix + name] = data
        if target == "skillhub":
            contents[prefix + "LICENSE.md"] = contents.pop(prefix + "LICENSE")
        if target != "standard":
            contents[prefix + "SKILL.md"] = (
                "---\n" + yaml.safe_dump(meta, allow_unicode=True, sort_keys=False)
                + "---" + zh_body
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
                info = zipfile.ZipInfo(name, date_time=(2026, 12, 11, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o100644 << 16
                archive.writestr(info, data)
        digest = hashlib.sha256(package.read_bytes()).hexdigest()
        checksums.append(f"{digest}  {package.name}\n")
        print(f"{package.name}: {len(contents)} files, {package.stat().st_size} bytes")
    (out / "SHA256SUMS").write_text("".join(checksums))


if __name__ == "__main__":
    main()
