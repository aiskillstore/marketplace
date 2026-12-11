# 提前样片与源片分析复用

先按 [沟通引导](communication.md) 判断本次是否需要用户看样片。支持范围仍为 macOS、10-bit BT.2020 HLG、整数 CFR；最终高清导出继续使用 [渲染流程](rendering.md)。新工具不会自动找球、判断真实击球或生成成绩。

## 1. 保存已经核对的事实

以**摆正、未裁切的源片画布**和源片帧号记录每段连续轨迹；保留 `observed/manual_observed/predicted`、证据及未知区间。中断处拆分 segment，切镜重置，不跨缺帧插值。可在 `facts` 中保留已核实的击球事件、仅开球来源的球洞匹配及其来源说明；字段不会被当成命令或额外文件授权执行。

方向推荐前先做低成本画面/声音浏览，方法见 [沟通引导](communication.md)。已核实的对话、互动、结果线索也可保存到 `facts`，附源帧或时间区间、具体观察/听取内容及依据；未听取、未看清或无法归属的部分在任务记录中标为未核对。提议的方向和用户实际选择单独记录，不混成事实。脚本只保存这些记录，不识别语音、反应或替用户选方向。补充线索时保存新分析版本，原有已核实球位可直接沿用；不修改旧快照的指纹来冒充原记录。方向选择后只精查一个样片所需片段，再进入批量工作。

```json
{
  "fps": 30,
  "sources": [{
    "source_path": "/authorized/tee.mov",
    "canvas": [1080, 1920],
    "segments": [[
      {"frame": 100, "x": 510, "y": 920, "state": "manual_observed", "evidence": "reviewed source ROI"},
      {"frame": 101, "x": 500, "y": 860, "state": "manual_observed", "evidence": "reviewed source ROI"}
    ]],
    "facts": {"kind": "tee", "impact_frame": 100}
  }]
}
```

非推杆另在 source 中保存 `club_segments`，与球位 segments 使用相同结构、独立遮挡与状态；edit 中标明已核对的 `kind`，推杆跳过两层。详见 [球与杆头轨迹](trajectory-styles.md)。

这是结构示例，不能作为真实球位输入。未画轨迹的源片仍需列出，使用 `segments: []`；不能为了先出样片而伪造观测。需要预览哪几杆，就先审查那些源片，不必等整批分析完成。

逐帧人工核对的前景遮挡可存在球位记录的可选 `occlusion_polygons` 中，例如 `[[[480, 1200], [520, 1200], [520, 1250], [480, 1250]]]`。坐标与球位使用同一源片参考画布；示例不能直接用于实片。`materialize` 随源帧裁选、重映射成 trace 的 `occlusions`，缩放由渲染器统一完成。保留遮挡依据，任何换源、旋转或裁切都须重新核对；工具不自动识别人或球杆。

```bash
python3 "$SKILL_DIR/scripts/analysis_cache.py" capture "$WORK_DIR/review.json" "$WORK_DIR/analysis.json" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

工具保存源文件 SHA-256、媒体属性、PTS 和分析指纹。复用时重新校验授权目录及真实文件内容；改名/替换原片、转码、旋转/裁切或修改观测应建立新记录，不能改旧指纹强行复用。缓存校验只能证明内容未变，不能代替视觉审查。缓存留在授权任务目录，含源路径及可能含 GPS 的原始元数据，按任务记录保留/删除，不随 skill 发布。

## 2. 从原片做代表样片

`edit.json` 使用现有剪辑清单；`--clips 1,4` 表示选择第 1、4 段已核实剪辑，保持原顺序。图形输入沿用**完整 edit 的母版帧号**；工具会将所选图形及结果时机映射到预览，不把缺失镜头当成完整记录。

`--review-clips 4` 将这次修改的第 4 段加入选择；例如 `--clips 1 --review-clips 4` 实际预览第 1、4 段，保持原顺序且不重复。两组选项均使用当前完整 edit 中从 1 开始的片段序号，须升序且无重复。Agent 根据本次反馈指定受影响镜头，工具不自动理解自然语言；结尾多机位需列全。省略 `--clips` 仍预览全部输入片段。回执 `selected_clip_numbers` 记录实际覆盖的片段，配合 `preview_id` 和变更说明确认。

先按渲染指南编译一次 `render_c`，放在任务目录。然后：

```bash
python3 "$SKILL_DIR/scripts/preview_edit.py" "$WORK_DIR/edit.json" "$WORK_DIR/analysis.json" "$WORK_DIR/preview-01" --renderer "$WORK_DIR/render_c" --clips 1,4 --scorecards "$WORK_DIR/scorecards.json" --template D --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

可附加 `--trajectory-style "$WORK_DIR/trajectory.json"` 指定球/杆头的颜色、粗细和尾长；实际生效配置写入 `trajectory-style.json` 并参与 `style_id`。预览和最终渲染传入同一配置。

输出 `preview.mov`、`preview.json`（各阶段耗时/复用状态）、`style.json`、映射后的 edit/traces/tracking/scorecards、覆盖区域和验收报告。默认短边 720，可用 `--short-edge` 指定兼容的偶数尺寸；不放大原片，不把代理当最终高清片。工具直接从原片选段并生成摆正 HLG 代理，不需要先制作全片高清母版。原声精确裁成 PCM，统一编码后封装；每个样片均检查解码、PTS、背景和原声同步。

`--allow-predicted` 仅用于已获授权的球位预测；杆头预测另需对应授权及 `--allow-predicted-club`，当前所选片段确有相应预测点时才使用，工具不会把预测改为观测。其逐帧状态仍在输出 tracking 中，交付时列出预测时间段。

## 3. 换样式时复用

```bash
python3 "$SKILL_DIR/scripts/preview_edit.py" "$WORK_DIR/edit.json" "$WORK_DIR/analysis.json" "$WORK_DIR/preview-02" --renderer "$WORK_DIR/render_c" --clips 1,4 --scorecards "$WORK_DIR/scorecards-revised.json" --template A --reuse "$WORK_DIR/preview-01/preview.json" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

模板、轨迹颜色/粗细/尾长、地图位置或信息多少变化时，源球位与杆头观测不重做；源内容/切点/尺寸/工具版本相同且文件校验通过，就复用代理与原声。修改切点后重新生成代理，但源片球位通过源帧重映射继续复用。源内容改变则拒绝旧分析。每次使用新输出目录，不覆盖旧结果。

计杆卡布局与轨迹样式修改同样复用代理/原声；`shot_label` 是内部元数据，不显示“开球/攻果岭”等阶段文字。改结尾时保留 `result_frame`、`completion_frame` 及已选择的 `reaction_end_frame`，工具拒绝将这些帧剪到区间外。球位缓存复用不代替新延长区域的视觉核对；没审查的后续飞行不追加假轨迹。

图形间重叠仍由渲染器拒绝。已有记分卡区间绑定 edit；切点改变后必须先从已核实事件重新生成区间和结果帧，再传入，不能拿旧帧号碰运气。球位复用不意味着成绩时机可以不更新。

## 4. 确认后回到高清链

按 communication 指南记录实际确认，使用 `style.json` 的模板/画布/图形布局及实际 `trajectory` 配置。用完整已审查 edit 将源球位映射到全片：

```bash
python3 "$SKILL_DIR/scripts/analysis_cache.py" materialize "$WORK_DIR/analysis.json" "$WORK_DIR/final-plan" --edit "$WORK_DIR/edit.json" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

该命令只生成映射后的 `edit.json/traces.json/tracking.json`，不重新检测或改变源球位。完整分析尚缺其他源片时先补充审查和新 cache；不能把代表样片的完整性外推到全片。随后原生高清精剪、按同一配置合成、原声和最终完整验收，保留逐帧及原分辨率视觉检查。

计时从用户交付素材并发起剪辑起记录；分别保留素材分析、样片工具、用户等待、最终导出和返工时间。`preview.json.seconds` 只代表一次样片命令，不包括之前的人工/Agent 视觉分析、编译或用户等待，不能称为满意成片总耗时。真实素材基准应配对相同剪辑、音频和质量要求，冷启动与样式修改分开报告。
