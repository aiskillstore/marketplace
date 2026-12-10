# 单洞与多洞剪辑 / Full-hole and multi-hole edits

用于“一洞从开球到入洞”“连续几洞”“指定几洞”“前九/后九实战”。保留 `golf-tee-edit` 名称以兼容既有安装。原色原声、所选模板（默认 A）和用户偏好继续生效；本模式覆盖入口中“完整收杆即可结束”的开球规则。

## 先建立这一洞发生了什么

- 以洞为章、以实际击球为事件。先按拍摄时间盘点，再结合球位、球员、球杆、洞牌、口述与记分卡核对。跨相机的时间先对齐；同一杆的击球角度和落点角度是一个事件。
- 保存 `holes.json`：真实洞号（不明用工作编号）、实际出场顺序、Par、成绩及来源、完成状态；每杆记录类型、源片、切点、击球/收杆/结果帧。保留漏拍、罚杆、重打、暂定球及其最终是否计分的说明。**片段数、挥杆数和记分卡成绩不能相互替代。**
- 只有开球素材时只能做开球集锦。一个已剪好的整洞视频与其中开球原片重叠时，拆分并去重，不将它算作另一洞。
- 没拍到的一杆记录 `missing_reason`；不知道成绩用 `null`。不要把捡球、给推、镜头离开或球消失视为已拍到入洞。比赛形式不明时不自行解释给推的计分效力，采用经用户确认的记分卡。
- 请求“完整洞”时保留失误杆和救球。精选好球与逐杆记录是不同交付；时长不足时先拆成单洞/多集，不默默删掉差球。

## 逐杆切点

| 球的情境 | 需要保留的动作和结果 | 可以去掉的内容 |
| --- | --- | --- |
| 开球、长杆、攻果岭、救球 | 正式起杆前约 1 秒 → 完整收杆；接上素材中真实可见的落点/下一杆球位线索 | 空挥、找杆、走路、没有信息的长时间望球 |
| 切杆、劈杆、沙坑杆 | 约 0.5–1 秒正式准备 → 击球 → 落地与滚动 → 停球或合理确认结果 | 试探挥杆、等待；不能球刚起飞就切走 |
| 推杆 | 约 0.5–1 秒静定 → 触球 → 完整滚动 → 入洞、停球或涮洞结果 | 读线、绕洞、长时间摆站位；不能在挥完推杆时结束 |
| 洞结束 | 最后一杆的真实结果，之后约 0.3–0.8 秒自然反应，按内容调整 | 漫长捡球、走向手机；有意义的反应可保留 |

这些是起剪范围，不是统一时长。结果长就留长；长推不能为凑节奏切掉中间滚动。真实落点看不清时保留收杆和下一杆位置，内部标 `unknown`，不补假落点。不同机位可硬切衔接同一杆的结果，先核实球和事件确实相同，不重复播放成两杆。原速优先，变速或慢放按用户要求单独做。

## 一洞到几洞的结构

- 单洞：第一杆准备 → 各杆实际进展 → 最后一杆结果 → 短反应。把悬念放在实际难度与结果上；若用户要求传播版，可从救 Par、长推或障碍抉择建立问题，不能编造挑战/距离或提前泄露未发生的成绩。
- 多洞：按已核实的实际打球顺序连接上述小章。非连续选洞保留原洞号，如 2、7、12；不能改成球场 1、2、3 洞。未知洞号可标“第 1 段”，不能冒充实际洞号。直接硬切，不插入“下一洞”标题卡、过场或额外时长；章节仅为时间索引。
- 先做一洞小样，同时覆盖全挥杆和至少一段短杆/推杆。再批量连接几洞；不能仅拿开球验证代替整洞验证。
- 不规定整洞必须 15 秒或多洞必须 60 秒。先按真实动作算总时长，再与用户要的记录版/精选版及平台目标协调。参考成片的时长不等于留存保证。

## 画面信息和轨迹

默认输出干净版与所选模板版（默认 A，另可选 B/D），信息已核实时添加克制的记分卡：`洞号 · Par`，当前杆数（已确认时），本洞结束后的本洞成绩；需要时再展示所选洞累计成绩。未知字段省略，码/米不可混用，不能凭画面估算距离。

信息卡放在不会遮住球员、天空球线、落点和球洞的位置，避开目标平台按钮区域；位置先在样片上核对，不一律塞顶部。只在真实入洞/结果确认后更新本洞结果与累计分；不要在推球前提前加 Birdie。给推/捡球保留在内部记录，不在画面显示结束方式字样，也不制造入洞镜头。只选三洞时累计值叫“所选 3 洞”，不是全场累计；比赛双方不能共用一个累计分。示例模板仅借鉴信息层级，不复制 GolfCam 标识或其模板素材。

- 空中球：所选模板短尾跟当前球位；遮挡后延长沿用用户既有授权，工作记录保留 `predicted`。每次切镜重置尾迹。
- 落地/弹跳：不能继续套飞行抛物线。重新核对落地与滚动球位；没有证据就结束尾迹。
- 推杆：默认不加空中飞行线。若球太小且用户需要提示，可用克制的可见球位标记/滚动短尾；不是读线预测，不能画一条假定必进的线。
- 机位跟拍/落点放大需核对坐标变换，不能让旧尾迹粘在屏幕上。默认不增加数码变焦；确有需要时先做样片，检查原色和清晰度。

模板选择与多洞累计/汇总接口见 [可选模板](templates.md)。

现有工具支持根据视觉事件和拍摄时间提出分洞、展开剪辑清单，并在原生 HLG 画面上渲染所选模板尾迹、定时记分卡与多洞汇总。具体输入和调用见 [分洞与记分卡](scorecards-and-grouping.md)。它不自动识别球杆、找球或推断成绩；不能直接把普通 SDR 合成链套到 HLG 并声称原色不变。

## 可执行的分洞计划

`scripts/plan_holes.py` 把人工核实的洞/杆清单展开成现有渲染器接受的 `edit.json`，并生成 `chapters.json`（每洞在母版中的帧区间、秒数、已拍杆数、经确认的成绩和缺片提示）。它不读取画面、不自动找切点，也不把片段数量换算成成绩。

```bash
python3 "$SKILL_DIR/scripts/plan_holes.py" "$WORK_DIR/holes.json" "$WORK_DIR/planned" --work-dir "$WORK_DIR" --media-root "$MEDIA_DIR"
```

输出目录必须不存在。将 `planned/edit.json` 交给 [现有渲染流程](rendering.md)。计划器先验证每个源文件存在、是普通本地文件且解析软链接后仍在授权目录内，输出使用规范化路径。实际帧数、帧率/色彩兼容性仍须由盘点和渲染预检核对。29.97/VFR 不通过此整数帧计划器强转；用准确 PTS 的替代流程。

结构示例（**虚构帧号与路径，不是可直接导出的素材**；此处故意表示漏拍的部分记录）：

```json
{
  "fps": 30,
  "holes": [{
    "id": "H7", "par": 4, "gross_score": null, "score_source": null,
    "coverage": "partial", "completion": "unknown",
    "shots": [
      {"id": "H7-s1", "kind": "tee", "result_status": "unknown", "clips": [
        {"source_path": "/path/tee.mov", "start_frame": 60, "impact_frame": 110,
         "finish_frame": 150, "end_frame_exclusive": 165}
      ]},
      {"id": "H7-s2", "kind": "approach", "missing_reason": "未拍到第二杆"},
      {"id": "H7-s3", "kind": "putt", "result_status": "observed", "clips": [
        {"source_path": "/path/putt.mov", "start_frame": 30, "impact_frame": 50,
         "result_frame": 220, "end_frame_exclusive": 240}
      ]}
    ]
  }]
}
```

`shots` 数组是实际事件顺序，ID 是工作标识，不自动等于含罚杆的正式杆数。一杆多机位用同一 `shot.id` 下的多个 `clips`，主机位标 `impact_frame`，结果机位标 `result_frame`；它们使用各自源片帧号。`finish_frame` 指身体完成随挥，`result_frame` 指球的结果已能确认；两者不能互相冒充。若球先入洞再收杆，两种事件可按实际次序记录。`coverage` 由人工核查；`complete` 不允许漏拍条目或未知结束状态。`completion` 取 `holed/conceded/picked_up/unknown`，不据此自动评判比赛合法成绩。

成绩来自确认的记分卡/用户说明，填 `gross_score` 与 `score_source`；保留原始罚杆与未拍杆说明，不从剪辑数推算。任何所选洞成绩未知时，计划器输出累计成绩 `null`。回放或重复源区间会被拦截，防止误计重复杆；有意重放另做明确标识的精选版。

## 交付验收与拍摄准备

- 逐洞检查：顺序、球员、真实击球、下一杆球位、短杆滚动、最后一推、结果与成绩显示时机。尤其看切点有没有截掉球、尾迹跨镜或成绩提前跳变。
- 技术验收复用现有解码、帧数、色彩与逐杆原声同步检查。可听到声音的素材还要实际听；静音合成样例不能证明击球声同步。
- 交付单洞文件或多洞合集、章节时间、素材缺失/未知结果清单。除非片源完整，否则不宣称“每杆都拍到了”。
- 下场拍摄：先拍洞牌/记洞号与 Par；每次正式击球前录 2–3 秒，长杆收杆后多留几秒，短杆/推杆一直录到停球或入洞并留反应。不要为追球提前停录；机位要让球路和球洞尽量同框。同步记漏拍、罚杆、给推、最终成绩；手机原生画质和稳定机位优先。

## English operating guide

Use this mode for one complete hole, selected holes or a front/back-nine vlog. Keep verified playing order and group clips by **hole → actual stroke → camera segment**. Preserve bad shots and recoveries in a complete-hole record. Multiple angles or a replay do not create another stroke, and clip counts do not establish a score. Use the verified scorecard for scores and penalties; leave unknown fields empty.

Keep roughly one second before full swings through the finish and any available result. For chips, bunker shots and putts, retain the landing/roll through the actual stop, lip-out or hole-out. Keep a short natural reaction when useful. Do not cut a putt at the end of the putting stroke. Mark off-camera results and missing strokes; do not manufacture a landing or a hole-out. Record a concession or pickup honestly and use the confirmed scorecard rather than guessing the format's scoring rules.

Join complete hole sequences with clean cuts; never add next-hole title cards, interstitials or transition duration. Chapters are metadata only. Selected holes 2, 7 and 12 remain those holes, not course holes 1, 2 and 3. Fit duration around the action; split a long record into episodes before silently removing strokes. A highlight edit should be identified as highlights. Start with one pilot hole containing both a full swing and short-game footage.

Original framing, speed, color and sound remain the defaults, with template A unless the user chooses B/D. Use verified score graphics for full-hole edits unless disabled: show verified hole/par/current stroke, then the result and relevant cumulative score **after** the result occurs. Keep graphics away from the ball, cup, golfer and platform controls. Do not borrow GolfCam branding or template assets. Totals for selected holes are not full-round totals. Do not infer yardage, lie, penalty counts or green-reading lines from a single view.

Keep airborne trails, bounces and ground roll distinct. Putts do not receive a fake airborne arc. Reset trails at each cut; follow the existing permission for any extrapolation and retain observed/predicted evidence. The bundled grouping stage proposes hole boundaries from visually reviewed events and capture times. The native HLG renderer accepts timed scorecards as well as supplied trail points; see [grouping and scorecards](scorecards-and-grouping.md). These tools do not classify raw footage or infer scores. Visually verify every group, graphic position and score-update time.

The JSON example and command above define the planning interface. IDs and array order come from human/visual review. Each shot has one or more source-frame clips, or a `missing_reason`. Mark real `impact_frame`, full-swing `finish_frame`, and visible `result_frame` inside their respective retained clips. `result_status` is `observed`, `reported` or `unknown`; score provenance belongs in `score_source`. Only a genuinely complete record may use `coverage: complete`. The planner requires an explicit file scope, validates each existing regular source against the authorized roots, and stores canonical paths. It also validates frame ranges, duplicate intervals and missing-shot declarations; it cannot prove that those annotations match the video. It writes frame-accurate cuts and chapter offsets, never invents scores, and requires a new output directory. Continue with the existing renderer and audio/export checks after media preflight.

Before filming, record the hole/par, keep the camera running from setup through the ball's final result, and note missing shots, penalties and confirmed scores. Before delivery, review every hole for continuity, full putting rolls, honest completion states, score timing, color and real sound alignment.
