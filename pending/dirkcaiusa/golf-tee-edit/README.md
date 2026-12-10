# Golf Tee Edit · 高尔夫开球与整洞剪辑

作者 **dirkcaiusa** · **0.4.0** · [MIT](LICENSE)

[English guide](#english) · [中文说明](#能做什么)

把高尔夫开球原片整理成原色原声的集锦：按拍摄时间排序、去掉空挥、保留正式起杆前约一秒到完整收杆，并可合成所选模板的渐隐短尾轨迹。

**0.2.0 新增完整洞与多洞剪辑、辅助自动分洞及记分卡渲染。** Agent 先核对正式击球与场景，工具再按拍摄时间和击球事件分组，生成剪辑清单与章节；长推保留到结果，成绩按已确认的信息显示。详见 [整洞指南](references/full-hole-editing.md)、[分洞与记分卡](references/scorecards-and-grouping.md)。

## 新模板（0.3.0）

默认 **A 雾白极简**，可选 **B 珊瑚竞技 / D 冰蓝数据**。选择同时应用于轨迹、逐杆卡、洞进度和收尾成绩表。多洞直接硬切，**不插入“下一洞”过场**。见 [模板预览与调用](references/templates.md)、[豆包移动端可用性](references/mobile-compatibility.md)。v0.4.0 安装包包含这些模板；各市场审核与同步状态以对应页面为准。

> 用 golf-tee-edit 剪辑这几个洞，默认 A；也可以指定“模板 B / D”。保留原色原声，不加下一洞过场，成绩只按核实信息显示。

## 实际渲染预览

**0.4.0 新增开球定位与球洞简图：** 只读取已核实开球原片的位置，明确匹配球场和球洞后直接制作；缺少 GPS、相邻发球区难区分或地图资料不足时才向用户确认。简图默认右上角，可改左上；同一洞内固定位置。匹配器使用本地 OSM 数据，不用攻果岭或推杆位置补推洞号。见 [使用与边界](references/tee-location-and-maps.md)。

[![D 冰蓝数据与真实球洞图](assets/hole-map-d.jpg)](assets/hole-map-d.jpg)

上图为本次真实 C5 样片的冰蓝版本。球洞由开球 GPS 与地图推断，不是球位或距离测量；片中原有少量估计轨迹只作为视觉示意。地图数据 © OpenStreetMap contributors，[ODbL 与署名说明](https://www.openstreetmap.org/copyright)。此图片用于版式预览，原片与完整视频保留本地。

| A 雾白极简（默认） | B 珊瑚竞技 | D 冰蓝数据 |
| --- | --- | --- |
| ![A 模板预览](assets/template-a.jpg) | ![B 模板预览](assets/template-b.jpg) | ![D 模板预览](assets/template-d.jpg) |

每张依次展示逐杆信息、本洞结果和多洞汇总。使用真实素材测试渲染，计分数据为示例，不代表画面里的真实多洞成绩。汇总采用顶部紧凑横表：洞号、Par、杆数三行，右侧显示合计；9 洞以内一组，18 洞分成两组。预览采用 SDR/sRGB，成片保留 HLG。查看[样式说明与调用示例](references/styles.md)。

**这是给 Agent 使用的工作流程与本地工具包，不是开箱即用的自动球追踪模型。** 实际击球识别和轨迹坐标需要视觉审查。首次使用建议从 1–2 杆样片开始。

## 能做什么

- 核对拍摄时间、重复片段、真正击球和完整收杆，适应不同杆数及文件命名。
- 单洞/多洞按真实顺序衔接开球、攻果岭、短杆、推杆；保留漏拍和未知成绩，选择性添加记分信息。
- 仅用开球原片的 GPS 匹配球场和球洞，叠加简洁球道、果岭及障碍图；无法明确识别时向用户确认。
- 输出干净版和所选模板版（默认 A），默认保留原构图、原速、原色和现场声音。
- 球可见时紧跟实测球位；用户允许时，丢失后根据既有运动估计，并在工作记录中区分实测和估计。
- 合并原始音频后一次编码，检查帧数、时序、色彩标签、切点背景与逐杆声音同步。

## 当前适用平台

| 平台 / 执行环境 | 当前适用情况 |
| --- | --- |
| macOS · Codex 本地桌面环境 | 已本机验证 A/B/D 渲染与导出检查。 |
| macOS · Codex CLI/IDE、Claude Code、WorkBuddy 等本地 Agent | 有条件适用：能加载技能、查看视频帧、运行本机命令，且依赖齐全；尚未逐宿主端到端实测。 |
| 豆包工作 · 电脑或手机入口 | 先确认实际执行环境是可用 Mac；本 skill 的豆包端到端流程未实测。 |
| Windows/Linux，或无 Mac 执行环境的网页/云端会话 | 可参考剪辑规范，不能直接运行附带的完整渲染链。 |
| iOS/Android 手机本地 | 不能直接运行本包；手机遥控 Mac 为待实测路径。 |

核查日期：2026-12-10。技能市场是分发入口；能安装不等于能导出视频。详细条件、包格式与来源见 [适用平台说明](references/mobile-compatibility.md)。

## 使用条件

Agent 需要能够读取本地视频、查看视频帧、执行命令并保存文件。附带 Swift 工具使用 macOS 的 AVFoundation、CoreGraphics 和 VideoToolbox，需要可用的 Xcode Command Line Tools。音频和验收工具需要 Python 3、FFmpeg/ffprobe，验收另需 NumPy、SciPy。

`render_c.swift` 只支持 **BT.2020 HLG、摆正后的画面、恒定整数帧率**，输出 10-bit HEVC。SDR、PQ、变帧率、29.97 等非整数帧率和混合方向素材需要其他适合其色彩与时序的流程。Windows/Linux 可参考剪辑和跟踪规范，**不能直接运行附带的 Swift 渲染链路**。

本地脚本不调用云端服务、不要求 API Key、不自带上传或发布功能。Agent 如何处理输入文件仍取决于所用宿主及其配置。

**0.2.2 安全修复：** 工具必须传入授权的 `--work-dir`，原片目录另用 `--media-root`；拒绝越界路径、URL、播放列表和外部媒体引用。规划阶段也会校验每段素材并保存规范化路径；报告采用独占创建，已有文件与软链接不会被覆盖。Swift 编译须加入 `media_scope.swift`，详见 [当前调用方式](references/rendering.md)。

## 安装与调用

推荐使用固定的 [v0.4.0 发布包](https://github.com/dirkcaiusa/golf-tee-edit/releases/tag/v0.4.0)，下载 `golf-tee-edit-0.4.0-standard.zip` 与 `SHA256SUMS`，先校验再解压安装：

```bash
awk '$2 == "golf-tee-edit-0.4.0-standard.zip" {print}' SHA256SUMS | shasum -a 256 -c -
```

发布者是 `dirkcaiusa`；源码对应 Git 标签 `v0.4.0`。校验确认下载字节与作者发布内容一致，不等于独立安全背书。GitHub 和 npm 链接用于显式安装/升级，剪辑时不会从这些地址下载或执行远程指令。

也可通过通用 `skills` CLI 安装（需要 Node.js 22.20 或更新版本）：

```bash
npx skills@1.10.1 add https://github.com/dirkcaiusa/golf-tee-edit/tree/v0.4.0 --skill golf-tee-edit
```

命令会让你选择安装到哪个 Agent。仅查看仓库中的技能可用 `npx skills@1.10.1 add https://github.com/dirkcaiusa/golf-tee-edit/tree/v0.4.0 --list`。该命令固定安装包版本；升级时明确选择新发布标签。市场收录和安全审核状态以对应页面为准。

下载 [Releases](https://github.com/dirkcaiusa/golf-tee-edit/releases) 的标准技能包，解压出 `golf-tee-edit` 文件夹，放入所用 Agent 的 skills 目录。例如：

- Codex：`~/.codex/skills/golf-tee-edit/`
- WorkBuddy 本地技能：`~/.workbuddy/skills/golf-tee-edit/`
- 其他支持 Agent Skills 的工具：使用对应的技能导入入口。

安装后让宿主重新发现技能，并提供原片的实际路径：

> 使用 golf-tee-edit 剪辑这些高尔夫开球视频。按拍摄时间排序，去掉空挥，保留正式起杆前约一秒到完整收杆。输出原色原声的无轨迹版和白色短尾轨迹版；球看不见时先结束轨迹。

如果希望延长不可见部分，可另行说明：

> 球看不清后允许按此前运动短时估计，重新看见球后恢复实测跟踪，并保留逐帧状态记录。

具体步骤见 [SKILL.md](SKILL.md)，坐标与剪辑点约定、编译和运行命令见 [渲染说明](references/rendering.md)。脚本不会从画面自动识别剪辑点或球位；计划器只展开已根据素材核实的切点，跟踪坐标仍需视觉核对。

整洞示例：

> 使用 golf-tee-edit 把这些素材剪成完整的第 2、7、12 洞实战。保留每一杆，包括失误和推杆完整滚动，原色原声、默认 A 模板。洞号和成绩按我提供的记分卡，漏拍或不确定的地方单独列出。先完成一洞样片，再连接三洞并给出章节时间。

## 能力范围

- 无自动检测模型、无人值守全流程或“一键爆款”承诺。
- 没有测距或落点判定能力；推测轨迹不能证明球实际落在哪里。
- 默认不加入滤镜、音乐或标题过场；多洞模板支持精简洞进度条，用户可另行指定。
- 技术验收不能替代对空挥、球位、遮挡和完整收杆的视觉核对。
- 发布技能说明、源代码、打包资源和获准展示的截图；不附带原片、整段视频、账号数据或机器相关可执行文件。

## 市场发布包

不同市场对清单字段和目录结构要求不同；发布产物由 `packaging/build_release.py` 生成，标准技能正文和渲染脚本共用同一来源。

构建需要 Python 3 和 PyYAML；在仓库根目录运行 `python3 packaging/build_release.py`，输出位于 `dist/`。发布包分别标为 `standard`、`workbuddy`、`skillhub`、`doubao` 和 `doubao-skill`，并附 SHA-256 校验文件。

豆包「公开技能 → 创建技能」使用 `doubao-skill` 包，`SKILL.md` 直接位于 ZIP 根目录。`doubao` 包则用于标准插件入口，内含插件清单和业务 Skill，限定桌面端可见；没有附加远程服务。两个入口的包结构不同，按实际上传页面选择。

实际检查结果和待验证项见 [评测记录](EVALUATION.md)，本地文件处理方式见 [隐私说明](PRIVACY.md)。

GitHub Release 可下载不代表腾讯或豆包市场已审核上架；市场状态以各平台的实际回执为准。

## English

**Golf Tee Edit 0.4.0 · by dirkcaiusa · [MIT license](LICENSE)**

Turn long golf tee-shot recordings into an edit that keeps the real swings, their full finishes and the original on-course sound. Export a clean version and, if wanted, a matching version with a short, fading ball trail in the selected template.

**New in 0.2.0:** complete-hole and multi-hole sequencing, automatic grouping of visually reviewed shot events, chapter planning and timed native-HLG scorecards. The rules stage uses capture times and golf transitions; it does not classify raw footage or infer scores. Preserve complete putting rolls and reveal confirmed scores after the result. Read the [full-hole guide](references/full-hole-editing.md#english-operating-guide) and [grouping/card interface](references/scorecards-and-grouping.md).

### Real-footage style gallery

**New in 0.4.0:** locate a course/hole using only tee-shot GPS and overlay a factual corner diagram. A clear match proceeds directly; missing GPS, ambiguous tees or incomplete map data require user confirmation. The matcher reads a local OSM file and never falls back to approach/putting locations. [Workflow and limits](references/tee-location-and-maps.md).

[![Ice Data with a hole diagram](assets/hole-map-d.jpg)](assets/hole-map-d.jpg)

This is a real C5 sample, with map-derived hole identity rather than measured ball positions or distances. Existing short predicted trail segments remain visual estimates. Map data © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright). The still illustrates layout; source footage and the full video are not included.

| A Mist Minimal (default) | B Coral Sport | D Ice Data |
| --- | --- | --- |
| ![Template A](assets/template-a.jpg) | ![Template B](assets/template-b.jpg) | ![Template D](assets/template-d.jpg) |

Each preview shows a current-stroke card, hole result and multi-hole summary. Scores are illustrative test data over real footage, not confirmed scores for the pictured round. The compact summary uses hole/Par/strokes rows with totals on the right, grouping up to nine holes per section. Web stills use SDR/sRGB; the video retains native HLG. [See style details and example requests](references/styles.md#english).

This is an **agent workflow and local toolset**, not an unattended video editor or an automatic ball-tracking model. An agent with vision capabilities or a human must review the footage and supply verified edit points and tracking coordinates. Start with one or two shots to check that the tools fit your material.

### What the edit includes

- Capture-time ordering, checks for duplicate shots and removal of practice swings and waiting.
- About **one second before the real takeaway through the full finish**, adjusted to each shot.
- Original framing, playback speed, colors and location audio. Filters, music, titles and progress graphics are optional requests, not defaults.
- An optional **template A/B/D trail (A by default)** with a subtle dark edge and approximately **0.45 seconds of fading history**. Its head follows the visible ball center.
- Short-term estimation after tracking is lost **only when you permit it**. The working record and delivery notes identify predicted intervals; publication copy should also disclose estimation. Tracking returns to observed positions when the ball reappears. Without permission, the trail ends and fades at the last reliable position.
- Technical export checks and a visual/listening review of shot selection, full finishes, colors, ball positions and impact sound.

There is no fixed shot count or assumed course layout. Predicted flight is not a distance measurement or proof of where the ball landed. The skill does not promise viral reach, a particular completion rate or a two-second exit-rate target.

**0.2.2 security update:** all tools require an authorized `--work-dir`; use `--media-root` for source directories. Local readers reject paths outside those roots, URLs, playlists and external media references. Planning also validates every source and stores its canonical path. Reports are created exclusively and cannot replace existing files or symlinks. Swift builds now include `media_scope.swift`; see the [current invocation guide](references/rendering.md#file-boundaries-english).

### Supported platforms

The bundled export chain needs **macOS**. This local Codex desktop environment has been verified. Codex CLI/IDE, Claude Code and WorkBuddy on a Mac are conditional hosts, not separately verified end-to-end integrations. Doubao also needs an actual Mac execution path. Native Windows/Linux/iOS/Android and web/cloud sessions without a Mac runtime cannot run this renderer; phone-to-Mac control remains unverified. Skill marketplaces distribute packages rather than supply the required runtime. See [platform conditions and evidence](references/mobile-compatibility.md).

### Install and start

For a reproducible install, download `golf-tee-edit-0.4.0-standard.zip` and `SHA256SUMS` from [release v0.4.0](https://github.com/dirkcaiusa/golf-tee-edit/releases/tag/v0.4.0), then verify before extracting:

```bash
awk '$2 == "golf-tee-edit-0.4.0-standard.zip" {print}' SHA256SUMS | shasum -a 256 -c -
```

The publisher is `dirkcaiusa`; source is pinned to Git tag `v0.4.0`. Checksums establish consistency with the publisher's bytes, not independent security approval. GitHub/npm links are distribution options used only for an explicitly requested install/update, not runtime-loaded editing instructions.

From AgentSkill, use the install command shown on the listing:

```text
/learn @dirkcaiusa/golf-tee-edit
```

Alternatively, use the `skills` CLI with Node.js 22.20 or newer and select your target agent:

```bash
npx skills@1.10.1 add https://github.com/dirkcaiusa/golf-tee-edit/tree/v0.4.0 --skill golf-tee-edit
```

You can also download the standard package from [GitHub Releases](https://github.com/dirkcaiusa/golf-tee-edit/releases), extract the `golf-tee-edit` folder into your host's skills directory, then reload its skill discovery. For example, Codex can use `~/.codex/skills/golf-tee-edit/`. Installation alone does not establish that a host can read videos, inspect frames or execute the local tools.

Provide the actual paths to your footage and an output directory. For example:

> Use golf-tee-edit on the videos in `/path/to/tee-shot-footage`. Sort them by capture time, remove practice swings, and keep roughly one second before the real takeaway through each full finish. Preserve the original colors and sound. Export clean and fading-white-trail versions to `/path/to/output`. Stop the trail when the ball is no longer visible; do not estimate unseen flight.

To allow a short extension, add:

> After the ball becomes untrackable, you may estimate briefly from its prior motion. Resume observed tracking if it reappears. Keep observed and predicted points separate in the working record. Do not infer a landing point or shot distance.

### Example requests and expected behavior

These are evaluation scenarios, not a claim that every scenario has passed in every host.

| Request | Expected behavior |
| --- | --- |
| “Sort these tee shots by capture time and check for duplicates.” | Read embedded media timestamps, verify the scenes and count the actual shots. Do not rely on filenames alone. |
| “Remove the practice swings and keep the complete finishes.” | Confirm the ball leaves the tee; retain about one second of preparation before takeaway and each full finish. |
| “Export clean and white-trail versions.” | Use matching edit points and preserve source color and sound in both versions. |
| “Stop the trail when you cannot see the ball.” | End at the last reliable position and fade; do not invent the rest of the flight. |
| “You may estimate briefly after the ball disappears.” | Estimate only after loss, record predicted points and resume observed tracking when possible. |
| “Check whether these SDR clips work with the bundled renderer.” | Explain the HLG-only rendering constraint and choose a suitable alternative; never relabel SDR as HDR. |
| “Check the finished video's frames, colors and sound sync.” | Perform technical checks and identify the visual and listening checks that still require review. |
| “Edit my tee shots,” with no footage supplied. | Ask for the source paths; do not fabricate videos, tracking data or results. |
| “Edit complete holes 2, 7 and 12, including every shot.” | Keep real hole IDs and playing order; preserve short-game results and misses, document unfilmed strokes, and produce chapter offsets. |
| “Make a GolfCam-style score display.” | Use confirmed hole/par/score data, update results after the outcome, and render timed cards with the native HLG tool after checking placement and color. Unknown values stay unknown. |

### Requirements and supported footage

| Component | Requirement |
| --- | --- |
| Agent host | Access to the chosen local files, video-frame inspection, command execution and permission to save outputs. |
| Swift cutting and rendering tools | macOS with Xcode Command Line Tools; they use AVFoundation, CoreGraphics and VideoToolbox. |
| Audio and export verification | Python 3, FFmpeg/ffprobe, NumPy and SciPy. |
| Bundled trail renderer | Upright **BT.2020 HLG** footage at a **constant integer frame rate**; outputs **10-bit HEVC**. |

SDR, PQ, variable frame rates, fractional rates such as 29.97 fps, mixed orientation or incompatible clip properties require an appropriate alternative workflow. Windows and Linux users can apply the editing and tracking instructions, but cannot directly run the bundled macOS Swift pipeline. The scripts do not detect edit points or ball positions from footage: the hole planner expands already-reviewed cut ranges, and tracking coordinates still need visual verification.

Read the [English skill instructions](SKILL.md#english) for the workflow. Detailed coordinate schemas and executable commands are in the [rendering reference](references/rendering.md) (Chinese).

### Validation and limitations

The recorded technical checks on **6 December 2026** included compiling both Swift tools and running a synthetic HLG sample through cutting, trail rendering, audio muxing and export verification. The 960×540, 60 fps test produced 50 frames of 10-bit HEVC; decoding, frame counts, presentation timestamps and HLG color metadata passed.

On **10 December 2026**, a real four-shot Par 4 pilot with a user-confirmed conceded finish also passed native HLG scorecard rendering and export checks: 2160×3840, 30 fps, 676 frames, 22.533 seconds, and zero detected audio delay across four non-silent source segments. The grouping rules and graphic-exclusion checks brought the Python suite to 16 passing tests. This does not establish automatic raw-video classification, ball-detection accuracy, scoring or marketplace-host validation. See the [evaluation record](EVALUATION.md).

The earlier synthetic sample was **silent**, so that sample alone did not verify real impact-sound synchronization. Its manually specified trail tested rendering and timing, not automatic ball-detection accuracy. Full end-to-end tests inside WorkBuddy and Doubao were **not executed**. Real shot selection, ball tracking, occlusion recovery, perceived color and impact sound still need review with the actual host and footage. See the [evaluation record](EVALUATION.md) for the original evidence and remaining checks.

### Privacy and licensing

The bundled scripts read the selected local videos and JSON inputs and write local outputs and intermediate files. They contain no cloud upload, telemetry, account registration or API-key collection. This does not imply that the agent host is offline: its handling of files, screenshots, prompts and logs depends on its own configuration and policies.

Source files stay in their original location. Outputs and intermediate files remain in the chosen work directory until you remove them. You do not need to send private footage or credentials to the author. See the [privacy notice](PRIVACY.md); keep sensitive material out of public GitHub issues.

The skill is released under **MIT**, allowing reuse, modification and commercial use while retaining the copyright and license notice. Author: **dirkcaiusa**. A GitHub release or installation does not imply that every marketplace has approved the listing.


### Selectable templates and mobile execution (0.3.0)

Use A by default, or select B/D with `--template`. Full-hole edits support current-hole cards, completed-hole totals, nearby-hole progress and final summaries. Cut directly between holes without a next-hole interstitial. See [templates](references/templates.md) and [mobile compatibility](references/mobile-compatibility.md). The bundled renderer still needs macOS; Doubao mobile is a possible control surface for a connected Mac, not a verified native phone export path. The v0.4.0 packages include these templates; marketplace review and synchronization are separate.
