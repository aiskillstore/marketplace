# 可选模板 / Overlay templates

默认 **A 雾白极简**。用户可以直接说“用模板 B / D”或中文名称；当次指定优先，未指定时直接用 A，不必重复询问。C 方案已移除，不再接受 C 选择。

| 模板 | 轨迹 | 计分图形 |
| --- | --- | --- |
| A 雾白极简（默认） | 细白芯、轻暗边、渐隐短尾 | 半透明灰底，白字与轻分隔 |
| B 珊瑚竞技 | 珊瑚外线、白色细芯、收尖短尾 | 黑白底与珊瑚数字块 |
| D 冰蓝数据 | 冰蓝外线、白色细芯 | 深灰分栏、冰蓝细线、等宽数字 |

预览：[A](https://raw.githubusercontent.com/dirkcaiusa/golf-tee-edit/v0.3.0/assets/template-a.jpg) · [B](https://raw.githubusercontent.com/dirkcaiusa/golf-tee-edit/v0.3.0/assets/template-b.jpg) · [D](https://raw.githubusercontent.com/dirkcaiusa/golf-tee-edit/v0.3.0/assets/template-d.jpg)。这些是实际渲染器在真实画面上的测试截图，计分数据为示例，不代表画面里的真实多洞成绩。

[汇总布局预览：所选 3 洞、完整 9 洞、完整 18 洞](https://raw.githubusercontent.com/dirkcaiusa/golf-tee-edit/v0.3.0/assets/summary-a.jpg)（示例成绩）。

所有模板保持原色原声、最多 0.45 秒、画面高度 12% 的渐隐短尾、每次切镜重置。模板只改变轨迹和信息图形，不改变剪辑切点、跟踪真实性、比分来源或色彩管理。

## 单洞与多洞

- 开球集锦：使用所选模板的轨迹；不凭片段顺序生成洞号或成绩。
- 整洞/多洞：在信息已核实的前提下显示洞号、Par、当前杆数；结果确认后更新本洞成绩。多洞显示已完成洞的累计与精简洞进度条，最后可在现有收尾画面叠加成绩表。用户可要求关闭轨迹或全部计分图形。
- **不添加“下一洞”标题卡、过场画面、暂停或额外时长。** 直接硬切至下一洞第一杆，同时更新洞号和本洞杆数。`chapters.json` 只作时间索引，不是需要渲染的过场。
- 累计仅纳入已完成洞；正在打的本洞不预记成绩。结果卡传入的累计清单必须包含刚完成的当前洞。
- 未知成绩保留 `null` 并显示未知；不按 0 或 E 计算，不从挥杆/片段数量推算罚杆或总杆。
- 默认 `scope: selected`，标“所选累计”；只有确认记录的是完整 9/18 洞，才用 `scope: round`、`total_holes: 9/18`。全轮汇总必须包含每一洞，未知成绩也不能删行。
- 汇总参考 GolfCam 顶部紧凑横表：洞号、Par、杆数三行，每洞一列，右侧显示总杆与相对标准杆；不加大标题、逐洞纵向列表或重复的成绩差行。汇总最多 18 洞；1–9 洞用九列以内横表，10–18 洞分成上下两个九洞区块。镜头中的进度条最多显示 5 个邻近洞，未来洞显示“—”。
- 未知真实洞号省略，不把工作 ID 当作球场洞号。画面不显示“免推/捡球/本洞完成”等结束方式字样；内部仍保留真实 `completion`，不能制造入洞镜头。

## 渲染接口

编译 `media_scope.swift`、`overlay_styles.swift` 和 `render_c.swift`。历史文件名 `render_c` 保留兼容性；当前默认模板为 A。

```bash
"$WORK_DIR/render_c" "$WORK_DIR/clean_video.mov" "$WORK_DIR/traces.json" "$WORK_DIR/styled_video.mov" 30 1080 1920 "$WORK_DIR/scorecards.json" --template A --work-dir "$WORK_DIR"
```

`--template A|B|D` 可省略，省略等同 A。`[]` 轨迹文件可只画计分卡；省略计分卡参数可只画轨迹。支持范围仍限摆正、整数恒定帧率的 BT.2020 HLG 母版。

原有单洞字段不变。多洞增加：

| 字段 | 语义 |
| --- | --- |
| `completed_holes` | 按出场顺序列出截至本卡起始帧已完成的洞；每项含可选 `hole_label/par/gross_score/score_source`、必填 `completion/result_after_frame`。未知成绩填 null。 |
| `upcoming_holes` | 已核实的后续洞号，仅作“—”进度提示；不填未来成绩。 |
| `show_progress: false` | 隐藏洞进度条，保留主卡及累计；画面空间不足时使用。 |
| `summary: true` | 绘制 `completed_holes` 成绩表，不同时填当前 `stroke/gross_score`；只在真实结果之后出现。 |
| `scope` / `total_holes` | 默认 selected；round 需明确 9 或 18 洞，全轮汇总需所有洞。 |

以下是**虚构数据**：H02 进行中，已完成 H01 为 Par4、5杆、+1。显示 H02 第1杆与所选累计+1：

```json
{
  "start_frame": 100, "end_frame_exclusive": 150,
  "hole_label": "H02", "par": 3, "stroke": 1, "shot_label": "开球",
  "completed_holes": [{"hole_label": "H01", "par": 4, "gross_score": 5,
    "completion": "conceded", "score_source": "user_confirmed", "result_after_frame": 95}],
  "upcoming_holes": ["H03"]
}
```

H02 结果卡改为 `gross_score: 3`、`completion: holed`、可信 `score_source/result_after_frame`，移除 `stroke`，并把 H02 的结果追加到 `completed_holes`。本洞显示 E，所选累计仍 +1。最终汇总卡使用 `summary: true` 与全部已完成洞；未知行继续保留。

`x/y/width` 仍采用跟踪画布坐标。默认主卡左6%、上10%、宽48%；汇总左6%、上10%、宽86%。进度条左6%、上79%、宽80%。若挡住人物/球路或平台按钮，应调整主卡位置或以 `show_progress: false` 关闭进度；不要牺牲画面。主卡和进度区域不可重叠。渲染器输出 `Overlay regions:` JSON，包含实际像素边界与帧区间，可保存为验收的排除区域；不要再使用旧卡的固定高度。逐帧验收实际图形位置，技术色差检查只排除图形真实区域。

## English

Choose A (Mist Minimal, default), B (Coral Sport) or D (Ice Data) with `--template`. A current user choice overrides A. Keep the underlying footage, timing, tracking evidence and sound unchanged.

Use straight cuts between holes. Never render a next-hole interstitial or add transition duration; chapters are metadata only. Show confirmed current-hole data, update completed-hole totals only after the result, and preserve unknown scores and internal concession/pickup metadata, without displaying completion labels. `completed_holes` is the reviewed historical ledger; final cards include the matching just-finished hole. `summary: true` renders the ledger with unknown values intact. Selected-hole totals are not full-round totals. Full-round summaries require all 9 or 18 holes, including unknown rows. Use a compact GolfCam-inspired top strip with hole/Par/strokes rows and a total block on the right, without a large title or per-hole difference row. Group long score tables into sections of at most nine columns and keep live progress to nearby holes.

参考：[GolfCam 官方记分卡演示](https://golfcam.app/)，2026-12-10 实际查看首页与 Customize Scorecards 演示；借鉴信息组织，不复制品牌标识或素材。
