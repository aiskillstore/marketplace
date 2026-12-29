"""手冲体验联调。默认只预览，--live 在交互确认后才提交对应任务。"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys


CLI = Path(__file__).resolve().parents[1] / "scripts" / "voiceover.py"
RATE = "公开 Unit 价参考（2026-12-08）：2K 无参考图约 16 图像 Units/张；地区、合同及实扣以账号为准。https://kling.ai/dev/pricing"
PROMPTS = {
    "A": "手冲体验，竖屏写实照片。清晨窗边的木桌，一把细口壶悬在滤杯上方，透明分享壶位于画面下半部。自然侧光，中景留出手腕活动空间。不出现文字、标识或清晰人脸。",
    "B": "手冲体验，竖屏写实照片。侧上方近摄滤杯边缘，壶嘴和将落的水珠清楚可见，画面下方保留玻璃杯。深色吧台、柔和轮廓光，突出冲煮细节。不出现文字、标识或清晰人脸。",
    "C": "手冲体验，竖屏写实照片。从体验者肩后看向吧台，前景有自然握壶的手，滤杯和透明杯在中央；暖色店内环境轻微虚化。预留倾壶注水的空间。不出现文字、标识或清晰人脸。",
}


def call(*args):
    run = subprocess.run([sys.executable, str(CLI), *map(str, args)], text=True, stdout=subprocess.PIPE)
    if run.returncode:
        sys.exit(run.returncode)
    return json.loads(run.stdout)


def show(data):
    print(json.dumps(data, ensure_ascii=False, indent=2), flush=True)


def agree(label):
    if input(f"只批准本轮请键入「{label}」，直接回车停止：").strip() != label:
        sys.exit("已停止。重新运行可从现有记录继续。")


def seed(path, text):
    if not path.exists():
        path.write_text(text + "\n", encoding="utf-8")
    return path


def fetch(state, target):
    receipt = call("collect", "--state", state, "--output", target, "--wait", "360")
    show(receipt)
    if not receipt.get("file"):
        sys.exit("任务仍在处理中，可使用相同目录重跑，继续查询原任务。")
    print(Path(receipt["file"]).as_uri())


def paid_stage(action, state, target, params, label):
    parts = [action, "--state", state, *params]
    if not state.exists():
        review = call(*parts)
        show(review)
        agree(label)
        show(call(*parts, "--submit-approved", review["review_id"]))
    fetch(state, target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", type=Path, default=Path("kling-handbrew-check"))
    parser.add_argument("--photo", type=Path, help="可选：本案例已有的 9:16 手冲照片")
    parser.add_argument("--live", action="store_true")
    args = parser.parse_args()
    project = args.project.resolve()
    project.mkdir(parents=True, exist_ok=True)
    jobs = project / "jobs"
    media = project / "media"
    print("测试选题：门店手冲体验。目录：", project)
    show(call("doctor"))
    if args.live:
        auth = call("auth")
        show(auth)
        if auth["status"] in ("missing", "rejected") or auth.get("reason") in ("dns", "connection_failed"):
            sys.exit("未取得可用的账号连接，本次未提交付费调用。请在可访问可灵 B 端、已绑定账号的环境复测。")
    if args.photo:
        frame = call("choose", "--project", project, "--photo", args.photo)
        show(frame)
        if not args.live:
            return
    else:
        prompts = [seed(project / f"{label}.txt", prompt) for label, prompt in PROMPTS.items()]
        batch = call("samples", "--project", project, "--prompts", *prompts, "--estimate", RATE)
        show(batch)
        pending = [item for item in batch["candidates"] if not item.get("existing_task")]
        print(f"本轮新增 {len(pending)} 个可灵 Image 4.0 任务，2K、9:16，各 1 张。"
              f"公开价参考合计 {16 * len(pending)} 图像 Units。现金实扣待账号账单确认。")
        if not args.live:
            return
        if pending:
            agree("同意样图" + "".join(item["label"] for item in pending))
        for item in batch["candidates"]:
            if not item.get("existing_task"):
                show(call("image", "--prompt-file", item["prompt_file"], "--state", item["state"],
                          "--estimate", RATE, "--submit-approved", item["review_id"]))
        for label in PROMPTS:
            fetch(jobs / f"sample-{label}.json", media / f"{label}.png")
        choice = input("查看三张图片后，输入选定的 A、B 或 C（回车结束）：").strip().upper()
        if choice not in PROMPTS:
            sys.exit("保留样图，已停止。")
        frame = call("choose", "--project", project, "--sample", choice)
        show(frame)

    copy = seed(project / "copy.txt", "想自己冲一杯咖啡？从绕圈注水开始，看咖啡慢慢滴下来。想上手，就来体验一下。")
    copy_id = hashlib.sha256(copy.read_bytes()).hexdigest()[:16]
    voice = media / f"voice-{copy_id}.mp3"
    paid_stage("tts", jobs / f"voice-{copy_id}.json", voice,
               ["--text-file", copy, "--language", "zh", "--voice-id", "chuanmeizi_speech02", "--speed", 1],
               "同意这次配音")
    show(call("measure", "--audio", voice))
    print("请先打开上面的音频试听，并核对选中的首帧。")
    motion = seed(project / "motion.txt", "保留首帧的视角、器具位置和光线。壶嘴缓缓倾斜，细水柱绕圈落进滤杯，镜头轻移至分享壶，咖啡滴落。保持一个连续镜头，没有屏幕文字。")
    # Alternate selections need distinct receipts even when reusing the same demo project.
    version = hashlib.sha256(frame["selection_id"].encode() + motion.read_bytes() + voice.read_bytes()).hexdigest()[:20]
    visual = media / f"visual-{version}.mp4"
    paid_stage("video", jobs / f"video-{version}.json", visual,
               ["--selection", project / "selection.json", "--audio", voice, "--prompt-file", motion, "--resolution", "1080p"],
               "已试听并同意这次视频")
    output = media / f"final-{version}.mp4"
    if not output.exists():
        show(call("compose", "--video", visual, "--audio", voice, "--output", output))
    print("成片：", output.as_uri())


if __name__ == "__main__":
    try:
        main()
    except (EOFError, KeyboardInterrupt):
        sys.exit("已停止。保留原任务记录。")
