# 自动分洞与记分卡 / Grouping and scorecards

## 按拍摄时间和击球场景分洞

先由具备视觉能力的 Agent 检查画面并识别正式击球事件、类型和切点，再运行规则分洞。不是仅凭文件名分组，也不是无人值守的视频分类模型。

```bash
python3 "$SKILL_DIR/scripts/auto_group_holes.py" "$WORK_DIR/events.json" "$WORK_DIR/holes.json" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
python3 "$SKILL_DIR/scripts/plan_holes.py" "$WORK_DIR/holes.json" "$WORK_DIR/planned" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

`events.json` 使用 `{"fps": 30, "events": [...], "confirmed_holes": {...}}`。每个事件沿用 [整洞清单](full-hole-editing.md) 中的 shot 字段，另可提供：

- `capture_time`：含时区的原片开始时间；缺省时 CLI 从首段源片读取内嵌拍摄时间，再加 `start_frame / fps` 排序。跨机位时钟不一致必须先校准；未拍事件必须显式提供时间。
- `hole_hint`：有证据支持的分组标识，例如 `day1-hole-a`。工作标识不等于真实球场洞号，未知洞号不可直接上屏。
- `completion`：`holed/conceded/picked_up/unknown`，标在真实结束事件上。
- `confirmed_holes`：以分组 ID 为键，保存经确认的 `par/gross_score/score_source/coverage/completion`；不从事件数推算成绩。

显式分组变化、结束/推杆后出现下一次开球可形成边界。连续两次开球保留在同组并提示核对重打/暂定球；超过 20 分钟的空档只提示复核，不单独划出新洞。`grouping.boundaries` 记录理由，`grouping.review` 是仍需核对的问题。自动生成的 `hole-001` 只是工作编号。逐组看画面确认后，才继续成片；测试通过不证明所有球场/相机都能自动识别。

给推例：四次实拍击球、末杆队友给推，用户确认 Par 4 最终 5 杆。保留四次实拍事件和 `completion: conceded`，成绩来源为用户确认；不要制造第五次挥杆或入洞镜头。只有核实没有其他漏拍时才填 `coverage: complete`。

## HLG 记分卡

`render_c.swift` 可选第八个参数是 `scorecards.json`。使用空轨迹数组 `[]` 可只渲染记分卡；位置参数保留原顺序，0.2.1 起另外必传 `--work-dir`；Swift 编译同时加入 `media_scope.swift` 和 `overlay_styles.swift`，见 [渲染说明](rendering.md)。输出为原色 HLG 画面上的局部图形，不能将 SDR/PQ 视频改标签后送入本工具。

```bash
"$WORK_DIR/render_c" "$WORK_DIR/clean_upright.mov" "$WORK_DIR/traces.json" "$WORK_DIR/cards_video.mov" 30 1080 1920 "$WORK_DIR/scorecards.json" --work-dir "$WORK_DIR"
```

默认 A 雾白极简，`--template B/D` 选择其他模板（传单个字母）。新模板布局、尺寸、洞进度与收尾成绩表见 [模板说明](templates.md)。`x/y/width` 仍采用跟踪画布坐标，卡片高度由模板和内容决定，不再固定为 `132/600`。逐镜头检查人物、球路与平台控件。
以下为虚构的 180 帧示例，区间是母版帧号、右端不含：

```json
[
  {"start_frame": 0, "end_frame_exclusive": 150,
   "par": 4, "stroke": 4, "shot_label": "果岭长推",
   "x": 64, "y": 160, "width": 600},
  {"start_frame": 150, "end_frame_exclusive": 180,
   "par": 4, "gross_score": 5, "score_source": "user_confirmed",
   "completion": "conceded", "result_after_frame": 150,
   "x": 64, "y": 160, "width": 600}
]
```

进行中必须明确当前 `stroke`，它包含经核实的罚杆等记分信息，不能拿数组索引冒充。结果卡必须有确认成绩、来源、结束状态及 `result_after_frame`；不能比确认帧更早出现。实际结果帧需看画面确定，验证字段不能代替视觉核对。未知成绩只保留进行中信息。多洞用 `completed_holes` 提供已确认历史数据，以 `summary: true` 绘制汇总；累计由渲染器计算，未知值不补零。仍不自动计算罚杆。直接切入下一洞，不生成过场。

原画面不经过 SDR RGB 合成；字形遮罩仅在卡片矩形内混合原生 P010 像素。完成渲染后仍需验证颜色与音频。

## 带卡片的导出验收

卡片会有意改变切点像素，所以可为 `verify_export.py` 声明排除矩形。坐标必须为**实际输出像素**，不是跟踪画布单位。例：2160×3840 输出上的卡片 `x=128,y=320,width=1200,height=264`：

```json
[{"start_frame": 0, "end_frame_exclusive": 180,
  "x": 128, "y": 320, "width": 1200, "height": 264}]
```

```bash
python3 "$SKILL_DIR/scripts/verify_export.py" "$WORK_DIR/edit.json" "$WORK_DIR/clean_upright.mov" "$WORK_DIR/original_audio.f32" "$WORK_DIR/final.mov" "$WORK_DIR/verification.json" --exclude-regions "$WORK_DIR/overlay_regions.json" --work-dir "$WORK_DIR"
```

只排除实际图形覆盖范围；至少保留半幅背景用于比较。工具仍检查完整解码、帧数、PTS、HLG 标签与逐段原声同步。另看卡片字形、球路、真实结束状态、记分时机，并比较原片与干净母版，不能只比较两个已被改变的输出。

## English

The agent first visually identifies real shot events and cut ranges. `auto_group_holes.py` then orders events by embedded capture time plus clip offset and proposes boundaries from confirmed group hints or a transition from putting/completion to a new tee shot. A long walk alone does not create a hole. Re-tees, uncertain completion and incomplete coverage remain review items. Inspect `grouping.review` and verify the groups before editing. Internal IDs are not verified course hole numbers. This is a rules stage following visual analysis, not a trained autonomous video classifier.

The optional eighth renderer argument supplies timed scorecards. Coordinates use the tracking canvas; intervals and `result_after_frame` use master-video frames. Playing cards require a confirmed stroke number. Result cards require the score, its source and an honest completion state, and must not precede the confirmed result. Four filmed strokes plus a user-confirmed concession may total five; neither synthesize another stroke nor depict a hole-out. Unknown scores stay unknown.

Cards use template A by default, with B/D selectable. Results show confirmed strokes and relative score; completion states remain internal metadata. Multi-hole summaries use a compact GolfCam-inspired table with hole/Par/strokes rows and totals on the right, without borrowing its assets or branding. Only the graphic region is blended into native HLG P010 planes. The tool does not automatically infer scores, penalties or shot types. Keep original color/audio checks. For verification, use the actual output-pixel rectangles printed as `Overlay regions:`, retaining at least half the background; visually inspect score timing and compare the clean master with the sources as well.
