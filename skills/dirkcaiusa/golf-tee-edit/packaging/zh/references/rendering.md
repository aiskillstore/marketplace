# 可复用渲染流程

## 支持范围

自带 Swift 脚本需要 macOS、Xcode Command Line Tools；Python 脚本需要 `ffmpeg` / `ffprobe`，验收脚本另需 NumPy 和 SciPy。先检查本机已有工具，不必为一次剪辑安装大型框架。路径均从当前 skill 目录解析，工作文件写入当前任务目录，不写入 skill 包。

0.2.1 起所有 CLI 必须传 `--work-dir`，指向已有的本次任务目录。原片在外部目录时另传 `--media-root`，多个目录重复此参数。这些目录必须来自用户的授权，不能从媒体/JSON 里的路径反推或自动扩大，更不能默认选整个磁盘或家目录。工作目录中的 JSON/中间文件和原片均须为普通本地文件；解析软链接后仍须处于授权范围。输出父目录须已存在且处于工作目录内；已有文件、软链接和悬空链接都拒绝覆盖，重跑使用新文件名。

媒体读取限于自包含 MOV/MP4 系列容器。FFmpeg/ffprobe 限定本地 `file` 协议和 `mov` 解复用器，关闭外部轨道；原始 PCM 使用明确的 `f32le` 输入。Swift 使用 `AVAssetReferenceRestrictions.forbidAll` 禁止外部媒体引用。播放列表、远程 URL、带外部轨道的文件或其他容器需另行授权的转换流程，不能通过改扩展名或放宽限制继续。这里不是宿主进程的通用操作系统沙箱；任务目录应由可信用户控制。

`native_cut.swift` 接受已确认的恒定**整数**帧率素材，同批素材必须同方向、尺寸、帧率与色彩空间。它输出画面母版，不复制音轨。`render_c.swift` 只处理 **BT.2020 HLG、摆正后的无旋转矩阵、恒定整数帧率**母版，输出 10-bit HEVC；运行时检查这些条件。尺寸和杆数不固定。

SDR、PQ、VFR、非整数帧率或混合方向素材不套用 HLG 标签。选择适合其原生色彩和时序的编辑器/合成流程，必要时做明确的转换并验证。附带脚本不是所有视频格式的通用转换器。

模板默认 A，使用 `--template B/D` 切换（参数填单个字母）；模板与多洞成绩表见 [可选模板](templates.md)。手机入口先核对 [执行环境](mobile-compatibility.md)。历史脚本名 `render_c` 不表示仍默认旧 C。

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

每帧对应关系和 `observed` / `predicted` 状态另外保存为 `tracking.json`，不要因为渲染 JSON 只需要坐标就丢掉证据。轨迹区间不重叠、不跨切点，最后一点应覆盖该区间最后一个视频帧；球不可见且不继续估计时结束观测区间。可选 `clip_end` 为本杆剪辑的绝对结束秒数，必须不早于 `end` 且不超出视频；`materialize` 自动填写。新样式只在该边界内保留已记录线路并淡出，不延长观测数组或连接分段。没有 `clip_end` 的旧文件仍在 `end` 结束显示。

人物或球杆处于轨迹前景时，可在该条 trace 添加 `occlusions: [{"time": 0.1, "polygons": [[[480, 1200], [520, 1200], [520, 1250], [480, 1250]]]}]`。这里的坐标仅为结构示例，必须逐帧核对当前素材轮廓。`time` 是相对 trace 开始的秒数，唯一且递增；旧格式对应已有的 `times` 值，带 `clip_end` 时也可对应观测结束后、切点前的整数视频帧，以便逐帧遮挡停留中的线路；每个多边形至少三个有限、画布内的顶点。遮挡只清除该帧的轨迹图层，不改原画面，不跨帧延用或插值，也不影响计杆卡。未提供时保持原有渲染行为。球位跟踪与前景遮挡分开保存，不能用停止跟踪来代替遮挡处理。

源缓存还可在每个 source 保存 `foreground_masks: [{"frame": 680, "polygons": [...], "evidence": "当前源帧轮廓审查依据"}]`。它独立于球/杆头位置，按源帧唯一递增；可覆盖观测之间和结束之后的停留帧。`materialize` 将其与该条轨迹原有的逐点遮挡合并，重映射至当前剪辑，排除切点之外的帧，不新增位置观测。轮廓仍须针对当前画面核对，长尾不能冻结人物或帽子的位置。

## 执行

轨迹可带 `kind: "ball"` 或 `kind: "club"`；旧文件省略时为 ball。同类段不能重叠，两类可同时渲染。经 `analysis_cache.py materialize` 的 `kind: "putt"` 剪辑自动跳过两层。颜色、粗细与尾长独立于 A/B/D，用 `--trajectory-style` 指定完整 JSON；详见 [轨迹配置](trajectory-styles.md)。最终使用已确认样片输出的 `trajectory-style.json`，不悄悄回退到默认。

首次或改风格时，先按 [沟通与确认](communication.md) 和 [源片样片工具](preview-and-reuse.md) 制作代表小样；下面的完整高清链用于样式已确认/明确沿用之后。源帧分析可由 `analysis_cache.py materialize` 映射到当前 edit，修改模板无需重新找球。小样和最终渲染使用同一套样式配置；`render_c` 最终命令同样添加 `--trajectory-style "$WORK_DIR/approved-preview/trajectory-style.json"`（替换为实际已确认目录）。

下面 `SKILL_DIR`、`WORK_DIR` 与 `MEDIA_DIR` 是任务专用变量，分别为技能、任务输出和已授权原片目录；使用实际绝对路径。首次编译即可，不将机器相关可执行文件放进 skill。

```bash
swiftc -O -parse-as-library "$SKILL_DIR/scripts/media_scope.swift" "$SKILL_DIR/scripts/native_cut.swift" -o "$WORK_DIR/native_cut"
swiftc -O -parse-as-library "$SKILL_DIR/scripts/media_scope.swift" "$SKILL_DIR/scripts/overlay_styles.swift" "$SKILL_DIR/scripts/render_c.swift" -o "$WORK_DIR/render_c"
"$WORK_DIR/native_cut" "$WORK_DIR/edit.json" "$WORK_DIR/clean_video.mov" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

检查干净母版的分辨率、帧数、方向与色彩，生成逐帧轨迹后：

```bash
"$WORK_DIR/render_c" "$WORK_DIR/clean_video.mov" "$WORK_DIR/traces.json" "$WORK_DIR/traced_video.mov" 30 1080 1920 --work-dir "$WORK_DIR"
python3 "$SKILL_DIR/scripts/finish_audio.py" "$WORK_DIR/edit.json" "$WORK_DIR/clean_video.mov" "$WORK_DIR/original_audio.f32" "$WORK_DIR/clean.mov" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
python3 "$SKILL_DIR/scripts/finish_audio.py" "$WORK_DIR/edit.json" "$WORK_DIR/traced_video.mov" "$WORK_DIR/original_audio_traced.f32" "$WORK_DIR/traced.mov" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

`render_c` 最后三个参数依次为本次整数 FPS、跟踪坐标宽、高；这里的 30/1080/1920 只是示例。脚本拒绝覆盖已有输出，重导出使用新的工作路径。音频脚本按每个切点裁原始音频，连接 48 kHz 双声道 float PCM 后统一编码 AAC 256k；不会加均衡、响度标准化或音乐。无音轨的源片对应区间保持静音。保留 PCM 用于同步检查。

```bash
python3 "$SKILL_DIR/scripts/verify_export.py" "$WORK_DIR/edit.json" "$WORK_DIR/clean_video.mov" "$WORK_DIR/original_audio.f32" "$WORK_DIR/traced.mov" "$WORK_DIR/verification.json" --work-dir "$WORK_DIR"
```

无轨迹版也执行同一验证。颜色数值检查仅覆盖切点后尚未出现轨迹的画面；另需看同帧的天空/人物/草地以及全部轨迹关键位置。脚本不能证明没有空挥、球位正确或收杆完整，这些由视觉审查完成。

## 已验证的工程经验

- iPhone HDR 影片可能同时含 HLG 和 Dolby Vision 元数据。输出写了 HDR 标签不代表颜色没变；必须比较同帧像素和实际显示。
- 本流程采用 AVFoundation 生成原色母版，再直接在 P010 像素上局部混合轨迹，避免让整张画面经过普通 8-bit 图层合成。曾尝试的 `AVVideoCompositionCoreAnimationTool` 即使标为 HLG，也改变了整体颜色；不要未经对比就复用。
- 把不同源片的压缩视频/音频直接 passthrough 拼接，可能产生视频参考帧错误或 AAC edit-list 延迟。画面使用一次原生 HEVC 导出；声音从原始切点拼成连续 PCM 再统一编码。
- 轨迹白色亮度/暗边数值针对 HLG 调过，不能当成 PQ 的同等亮度。模板轨迹的几何宽度按显示短边缩放，保持不同分辨率下相近外观。
- 小样验证应覆盖新素材的实际颜色和坐标体系；默认 A；用户已选 B/D 时沿用，不需要重复询问。
- iPhone 的容器平均/名义帧率可能因末帧时长而略偏离 30。`native_cut` 校验选中区间的实际样本 PTS 与帧数，而不是只比较平均帧率；真正的变帧率或 29.97 仍需另行处理。
- MOV edit list 可保留不显示的预滚帧，使 `avg_frame_rate` 看起来不等于播放帧率。验收用实际解码帧数和排除弃用预滚后的 PTS 检查时序，不以两段元数据字符串相同作为同步证明。
- 命令中设置了颜色参数不等于输出实际携带了这些标签，先用 `scripts/media_io.py` 的受限入口检查。`native_cut` 拒绝缺失色彩标签的源片，并在导出后核对标签；变化时以失败结束，留下的文件仅供排查，不得作为成片交付。

## 整洞分组与记分卡

球洞小地图使用 `scorecards.json` 中的可选 `hole_map`，也支持只有地图的条目；定位仅用开球原片，识别明确后直接制作，否则向用户确认。数据准备、左右角布局和来源记录见 [开球定位与球洞图](tee-location-and-maps.md)。编译命令保持不变。

使用 `auto_group_holes.py` 根据拍摄时间和已核实的击球场景分组，再由 `plan_holes.py` 生成剪辑点。`render_c` 支持可选 `SCORECARDS.json` 参数；HLG 记分卡只改变局部 P010 像素。调用示例、成绩时机和 `verify_export.py --exclude-regions` 见 [分洞与记分卡](scorecards-and-grouping.md)。
