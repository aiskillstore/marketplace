#!/usr/bin/env python3
"""Build an editable engineering example offline, without a case library or Office."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = ROOT / "examples" / "engineering-job.json"


def new_folder(requested: Path | None) -> Path:
    """Reserve a fresh sibling even if two visitors run the demo at once."""
    cwd = Path.cwd().resolve()
    parent = ROOT.parent if cwd.is_relative_to(ROOT) else cwd
    target = (requested or parent / "competition-demo").expanduser().resolve()
    if target.is_relative_to(ROOT) or not target.name or ROOT.is_relative_to(target):
        raise ValueError("请把 --out 设为技能目录之外的新文件夹。")
    target.parent.mkdir(parents=True, exist_ok=True)
    number = 1
    while True:
        folder = target if number == 1 else target.with_name(f"{target.name}-{number}")
        try:
            folder.mkdir()
            return folder
        except FileExistsError:
            number += 1


def demo_input(source: bytes) -> tuple[dict, bool]:
    from generate_diagrams import configure_cjk_font, plt

    job = json.loads(source)
    job["case_library"] = False
    # The original one-page target needs a PDF renderer. Preserve it in the source copy.
    job["learning"]["rules"].pop("max_pages", None)
    configure_cjk_font()
    english = plt.rcParams["font.sans-serif"][0] == "DejaVu Sans"
    if english:
        labels = {
            "optics": ("Side lighting", "Keep the camera fixed. Move the lights to either side."),
            "chip": ("Barcode reader", "Capture the label and read the barcode."),
            "conveyor": ("Conveyor", "Keep parcel order fixed. Time each batch."),
        }
        for block in job["project"]["blocks"]:
            if block["type"] == "diagram":
                for layer in block["spec"]["layers"]:
                    layer["name"], layer["desc"] = labels[layer["motif"]]
    return job, english


def write_guide(out: Path, english: bool) -> None:
    # Use the actual artwork embedded in this run, not a static page screenshot.
    with ZipFile(out / "draft.docx") as doc:
        picture, = [p for p in doc.namelist() if p.startswith("word/media/") and p.endswith(".png")]
        (out / "diagram.png").write_bytes(doc.read(picture))
    note = "本机未检测到适用的中文字体，图内使用英文标注。" if english else ""
    page = """<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';img-src 'self' file:;style-src 'unsafe-inline';base-uri 'none'">
<title>读码工位 · 工程设计示例</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f6f6;color:#17364b;font:16px/1.7 system-ui,sans-serif}
main{width:min(1040px,92%);margin:6vh auto}header{border-top:5px solid #15776e;padding:18px 0}
h1,h2,p{margin:0 0 12px}h1{font-size:clamp(26px,4vw,40px);line-height:1.3}h2{font-size:19px}
small,figcaption{color:#486271;font-size:14px}section{display:grid;grid-template-columns:1.3fr 1fr;gap:28px}
figure{background:white;border:1px solid #dae3e6;padding:14px;margin:0;border-radius:10px;align-self:start}
img{width:100%;display:block}figcaption{margin-top:8px}a{color:#096961;text-underline-offset:3px}
.word{display:inline-block;color:white;background:#096961;border-radius:6px;padding:10px 18px;text-decoration:none}
a:focus-visible{outline:3px solid #cd7136}article{padding:6px 0}article p{margin-bottom:18px}
footer{margin-top:24px;padding-top:14px;border-top:1px solid #cfdbdf}
@media(max-width:760px){section{grid-template-columns:1fr;gap:12px}main{margin-top:20px}}
</style><main><header><small>工程设计练习　/　虚构教学数据</small>
<h1>侧向补光能减少重复扫码吗？</h1>
<a class="word" href="draft.docx" download>打开可编辑 Word · draft.docx</a></header>
<section><figure><a href="diagram.png"><img src="diagram.png" alt="相机、处理单元与输送带的三层分解图"></a>
<figcaption>图 1　读码工位结构。点击查看本次 Word 中的原图。""" + note + """</figcaption></figure>
<article><h2>先看表 1，再读结论</h2>
<p>同一批 120 件包裹，两轮分别用了 18 分钟和 12 分钟。实验没有记录重试次数，能直接回答标题里的问题吗？</p>
<h2>试着改一处</h2><p>在 Word 或 WPS 中修改标题或表格，另存一份。要调整图中文字，可编辑
<a href="input.json">本次输入 input.json</a> 中的 <code>layers</code>，再用排版脚本生成新稿。</p>
<h2>核对来源</h2><p><a href="engineering-job.json">原始工程示例</a> 来自技能包的 examples 目录。
本次关闭案例库和联网检索，跳过 PDF 渲染与原示例的单页检查。请在打印预览中确认分页。</p></article></section>
<footer><a href="strategy.md">写作与排版说明</a>　<a href="illustrated.json">排版配置</a>　
<a href="manifest.json">生成记录</a></footer></main></html>"""
    (out / "index.html").write_text(page, encoding="utf-8")


def quickstart(requested: Path | None = None) -> Path:
    from prepare_submission import run, save

    source = EXAMPLE.read_bytes()
    job, english = demo_input(source)
    out = new_folder(requested)
    # The ordinary submission pipeline requires an empty output directory.
    with TemporaryDirectory(dir=out.parent) as temp:
        config = Path(temp) / "input.json"
        save(config, job)
        report = run(config, out, offline=True, render=False)
    if report.get("incomplete"):
        raise RuntimeError(f"示例未完成，请查看 {out / 'manifest.json'}")
    save(out / "input.json", job)
    (out / EXAMPLE.name).write_bytes(source)
    write_guide(out, english)
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="离线生成工程示例和可编辑 Word，无需 LibreOffice 或私有资料。")
    parser.add_argument("--out", type=Path, help="技能目录外的输出路径，重名时自动追加 -2、-3 等")
    args = parser.parse_args()
    try:
        out = quickstart(args.out)
    except ModuleNotFoundError as exc:
        parser.error(f'缺少依赖 {exc.name}。请先运行 python -m pip install -r "{ROOT / "requirements.txt"}"')
    except (OSError, ValueError, RuntimeError, KeyError) as exc:
        parser.error(str(exc))
    print(f"打开示例  {out / 'index.html'}\n编辑 Word  {out / 'draft.docx'}")
    print("修改 input.json 后，可以用下列命令重新排版。")
    print(f'python "{ROOT / "scripts" / "prepare_submission.py"}" "{out / "input.json"}" '
          f'--out "{out / "revised"}" --offline --no-pdf')
    return 0


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    raise SystemExit(main())
