# 可复用渲染流程

## 支持范围

自带 Swift 脚本需要 macOS、Xcode Command Line Tools；Python 脚本需要 `ffmpeg` / `ffprobe`，验收脚本另需 NumPy 和 SciPy。先检查本机已有工具，不必为一次剪辑安装大型框架。路径均从当前 skill 目录解析，工作文件写入当前任务目录，不写入 skill 包。

`native_cut.swift` 接受已确认的恒定**整数**帧率素材，同批素材必须同方向、尺寸、帧率与色彩空间。它输出画面母版，不复制音轨。`render_c.swift` 只处理 **BT.2020 HLG、摆正后的无旋转矩阵、恒定整数帧率**母版，输出 10-bit HEVC；运行时检查这些条件。尺寸和杆数不固定。

SDR、PQ、VFR、非整数帧率或混合方向素材不套用 HLG 标签。选择适合其原生色彩和时序的编辑器/合成流程，必要时做明确的转换并验证。附带脚本不是所有视频格式的通用转换器。

## 文件约定

单洞/多洞先按 [整洞流程](full-hole-editing.md) 建立 `holes.json`，用 `scripts/plan_holes.py` 生成下述 `edit.json` 和章节帧区间。计划器不做媒体兼容性检查；这一步仍需按上方支持范围执行。

`edit.json`：`fps` 必须是与源片一致的正整数。切点是源片视频的帧编号，结束帧不包含在片段内。附加 `takeaway_frame`、`impact_frame`、拍摄时间等审查字段不会影响脚本。

```json
{
  "fps": 30,
  "clips": [
    {"source_path": "/absolute/path/shot.mov", "start_frame": 240, "end_frame_exclusive": 345}
  ]
}
```

`traces.json`：每杆一条、按母版时间顺序排列。`start`、`end` 是母版绝对秒数，`times` 是相对于 `start` 的秒数。`points` 与 `times` 一一对应。坐标采用命令行指定的参考画布，原点在左上方。逐帧给出跟踪点；第一点通常为击球前最后一帧的球座位置，只有出现第二点后才画线。示例仅展示结构，实际坐标必须来自当前素材：

```json
[
  {
    "start": 2.0,
    "end": 2.2,
    "points": [[700, 1600], [680, 1400], [660, 1250], [650, 1150], [645, 1100], [640, 1070]],
    "times": [0.0, 0.0333333333, 0.0666666667, 0.1, 0.1333333333, 0.1666666667]
  }
]
```

每帧对应关系和 `observed` / `predicted` 状态另外保存为 `tracking.json`，不要因为渲染 JSON 只需要坐标就丢掉证据。轨迹区间不重叠、不跨切点，最后一点应覆盖该区间最后一个视频帧；球不可见且不继续估计时缩短区间并淡出。

## 执行

下面 `SKILL_DIR` 与 `WORK_DIR` 是任务专用变量；使用实际绝对路径。首次编译即可，不将机器相关可执行文件放进 skill。

```bash
swiftc -O -parse-as-library "$SKILL_DIR/scripts/native_cut.swift" -o "$WORK_DIR/native_cut"
swiftc -O -parse-as-library "$SKILL_DIR/scripts/render_c.swift" -o "$WORK_DIR/render_c"
"$WORK_DIR/native_cut" "$WORK_DIR/edit.json" "$WORK_DIR/clean_video.mov"
```

检查干净母版的分辨率、帧数、方向与色彩，生成逐帧轨迹后：

```bash
"$WORK_DIR/render_c" "$WORK_DIR/clean_video.mov" "$WORK_DIR/traces.json" "$WORK_DIR/traced_video.mov" 30 1080 1920
python3 "$SKILL_DIR/scripts/finish_audio.py" "$WORK_DIR/edit.json" "$WORK_DIR/clean_video.mov" "$WORK_DIR/original_audio.f32" "$WORK_DIR/clean.mov"
python3 "$SKILL_DIR/scripts/finish_audio.py" "$WORK_DIR/edit.json" "$WORK_DIR/traced_video.mov" "$WORK_DIR/original_audio_traced.f32" "$WORK_DIR/traced.mov"
```

`render_c` 最后三个参数依次为本次整数 FPS、跟踪坐标宽、高；这里的 30/1080/1920 只是示例。脚本拒绝覆盖已有输出，重导出使用新的工作路径。音频脚本按每个切点裁原始音频，连接 48 kHz 双声道 float PCM 后统一编码 AAC 256k；不会加均衡、响度标准化或音乐。无音轨的源片对应区间保持静音。保留 PCM 用于同步检查。

```bash
python3 "$SKILL_DIR/scripts/verify_export.py" "$WORK_DIR/edit.json" "$WORK_DIR/clean_video.mov" "$WORK_DIR/original_audio.f32" "$WORK_DIR/traced.mov" "$WORK_DIR/verification.json"
```

无轨迹版也执行同一验证。颜色数值检查仅覆盖切点后尚未出现轨迹的画面；另需看同帧的天空/人物/草地以及全部轨迹关键位置。脚本不能证明没有空挥、球位正确或收杆完整，这些由视觉审查完成。

## 已验证的工程经验

- iPhone HDR 影片可能同时含 HLG 和 Dolby Vision 元数据。输出写了 HDR 标签不代表颜色没变；必须比较同帧像素和实际显示。
- 本流程采用 AVFoundation 生成原色母版，再直接在 P010 像素上局部混合轨迹，避免让整张画面经过普通 8-bit 图层合成。曾尝试的 `AVVideoCompositionCoreAnimationTool` 即使标为 HLG，也改变了整体颜色；不要未经对比就复用。
- 把不同源片的压缩视频/音频直接 passthrough 拼接，可能产生视频参考帧错误或 AAC edit-list 延迟。画面使用一次原生 HEVC 导出；声音从原始切点拼成连续 PCM 再统一编码。
- 轨迹白色亮度/暗边数值针对 HLG 调过，不能当成 PQ 的同等亮度。C 版的几何宽度按显示短边缩放，保持不同分辨率下相近外观。
- 小样验证应覆盖新素材的实际颜色和坐标体系；不需要每次重新向用户询问已经选好的 C 样式。
- iPhone 的容器平均/名义帧率可能因末帧时长而略偏离 30。`native_cut` 校验选中区间的实际样本 PTS 与帧数，而不是只比较平均帧率；真正的变帧率或 29.97 仍需另行处理。
- MOV edit list 可保留不显示的预滚帧，使 `avg_frame_rate` 看起来不等于播放帧率。验收用实际解码帧数和排除弃用预滚后的 PTS 检查时序，不以两段元数据字符串相同作为同步证明。
- 命令中设置了颜色参数不等于输出实际携带了这些标签，先用 `ffprobe` 检查。`native_cut` 拒绝缺失色彩标签的源片，并在导出后核对标签；变化时以失败结束，留下的文件仅供排查，不得作为成片交付。

## 整洞分组与记分卡

使用 `auto_group_holes.py` 根据拍摄时间和已核实的击球场景分组，再由 `plan_holes.py` 生成剪辑点。`render_c` 支持可选 `SCORECARDS.json` 参数；HLG 记分卡只改变局部 P010 像素。调用示例、成绩时机和 `verify_export.py --exclude-regions` 见 [分洞与记分卡](scorecards-and-grouping.md)。
