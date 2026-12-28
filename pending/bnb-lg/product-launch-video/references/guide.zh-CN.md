# 从一句话到可以审阅的成片

这份指南解释如何使用同一套模板。Agent 只需加载一份英文 `SKILL.md`。要求中文时可以用中文沟通和交付，语言链接切换的是文档页面。

## 第一次先这样说

> 我要发布一个动态海报工具。做一条 28 秒、16:9 的发布片。从一句提示词开始，展示选择材质、预览玻璃环和完成海报的过程。先给我九宫格和节拍表，预算为零。

给出产品名、关键动作、发布状态、观众和想让对方下一步做的事即可。可附产品网页、功能说明、截图、标志、录屏或有权使用的视频。链接只是核对事实的线索，脚本不会自动下载页面。对价格、兼容范围、性能、优惠和上线情况，逐条记录来源、版本、日期及适用条件。无法确认就删去，或明确标注为概念。真实产品的外观若须完全一致，请优先选实拍。

## 安装与本地运行

解压后把 `product-launch-video` 整个目录复制到一个客户端的技能目录，保留内部相对路径。Codex 的项目目录为 `.agents/skills/`，Claude Code 为 `.claude/skills/`，Cursor 为 `.cursor/skills/`，OpenCode 为 `.opencode/skills/`。不要覆盖同名旧版本。尚未逐个验证宿主的自动调用。可以直接让 Agent 加载该目录，并执行下面的命令。

在技能目录工作。需要 Python 3.11 或 3.12、FFmpeg（含 libx264、AAC）、ffprobe 和 fontconfig。Linux x86-64 已验证，macOS 的渲染安装待独立复测。普通示例无需 C++。海报模板使用的 `orbit` 玻璃材质需要可信的 C++17 编译器。首次安装依赖会从软件源下载软件，之后可断网渲染。

```sh
python3 --version
ffmpeg -version
ffprobe -version
D="$(mktemp -d)"
python3 -m venv "$D/venv"
. "$D/venv/bin/activate"
python3 -m pip install -r requirements.txt
P="$D/film"
python3 scripts/new_project.py --template software.zh --out "$P"
python3 scripts/launch.py --brief "$P/brief.json" --out "$P/board" --proof --width 960 --portrait
printf '%s\n' "$P/board/storyboard.png"
```

临时目录适合试跑。正式项目请将 D 换成尚未使用的持久目录。先打开分镜确认，再编辑 `brief.json`。每轮使用新输出目录。成片导出命令如下。

```sh
python3 scripts/launch.py --brief "$P/brief.json" --out "$P/v1" --width 1920 --portrait
printf '%s\n' "$P/v1/final.mp4"
```

去掉 `--portrait` 导出横屏。竖屏会重新排标题、说明和节奏进度，保留完整横版操作区。`--width` 控制长边，640、960、1280 生成 `draft.mp4`，1920 生成 `final.mp4`。内存紧张可加 `--jobs 1`。生成前留出足够磁盘空间。

## 改什么

- `poster` 是 28 秒英文玻璃海报模板，`projector` 为备用实体模板，`software.zh` 为 26 秒中文软件模板，`assistant` 为 20 秒英文预约工具模板。示例界面和数据均为虚构。展示自己的产品时替换所有示例内容。
- `brand`、`feature`、`cta` 是产品名、功能和结尾行动提示。`category` 可选 physical、software、platform、service、tool、skill、mcp、other。`status` 选 concept、beta 或 live。后两者须在 `evidence` 填写已核实的依据。`direction` 可记受众、目的、来源、权利和预算。预算字段不能触发付费。
- `locale` 选 en 或 zh，`theme` 选 dark 或 light。`ink`、`paper`、`accent` 采用不带井号的六位色值。`logo` 填项目内白底可读的 PNG、JPEG 或 WebP 路径。未提供则使用排版字标。`art` 可选 signal、sunset、clock、orbit。
- 30 帧每秒，90 至 145 BPM，相位偏移 `offset_ms` 范围 ±200 毫秒。每镜 4 至 20 个整拍，全片 4 至 14 镜，总长 12 至 60 秒。九镜就是九宫格。120 BPM 时 8 拍等于 4 秒。若换音乐，需提供有授权、足够长的 WAV，并按实测节拍调整参数。未指定音乐时只合成点击、切换等音效。
- `shots` 从 `hook` 开始，以 `end` 结束。普通 `canvas` 展示点击，`prompt` 展示输入，`choices` 展示选择，`terminal` 和 `code` 仅绘制文字，`result` 展示结果。`focus` 放大截图上归一化的 [左，上，宽，高]，`compare` 对比两张同宽高比图片，`sample` 展示指定取色点。`reveal` 使用 `layout` 为 `film` 时整屏展示素材。`portrait_caption` 填竖屏关键说明。完整字段见[镜头表](directing.md)。
- 用 `--visual "$P/hero.mp4"` 指定第一处空的 reveal 镜头，或在该镜头写项目内相对路径 `media`。影片素材限 MP4、MOV、WebM，时长须覆盖整个镜头，原声会丢弃，不自动循环。`after` 可放操作后的截图。`--music "$P/music.wav"` 单独指定配乐。
- 实物片可按“开场、使用实拍、效果实拍、片尾”编排，两个 reveal 填素材即可。软件片要表现点击反馈，服务片要表现交付结果。Agent 演示应分清文字理解、工具调用、实际回传。没有证据不能冒充线上实测。

## 需要生成一段镜头时

先看[完整接口及安全说明](leaplark.md)。脚本目前只允许 LeapLark 的 Seedance 2.0 Mini，单条 4 秒、480p、16:9、静音。准备不含隐私的英文提示词文件。第一行只构造请求，第二行匿名联网核对官方文档、模型及报价，两行都不会下单。

```sh
python3 scripts/leaplark.py --prompt-file examples/shot.txt
python3 scripts/leaplark.py --check-price --prompt-file examples/shot.txt
```

需要比较预算时，在分镜完成后用 `python3 scripts/budgets.py --check-price` 读取可比模型的公开报价。列明规格、数量、预计输出量、每百万单价、预计总价和上限。模型各自按官方示例计量，预估与实际账单分开。当前只有 Seedance 2.0 Mini 可执行付费任务，其他型号用于估价，不能擅自替换用户指定型号。

| 你的要求 | 执行方式 |
| --- | --- |
| 本地动效或已有授权素材 | 视频 API 费用为零。只做分镜、询价、安装、明确不花钱时均不下单 |
| “现在生成一段，预算约 0.10 美元” | `inline-budget`，把预算当上限。匹配范围内不再问第二次 |
| “现在用 Seedance 2.0 Mini 生成一段” | `inline-model`，无需再选。保留已给预算，未给预算则只允许一条，以上述实时估价为上限 |
| 明确要生成，但没有指定模型或预算 | `reviewed`，先列出两种本地方案和付费方案，等明确选择并批准 |
| 超限、需要加钱、模型不支持、币种不清或授权范围变化 | 停下说明差异，获得新的明确决定。不能自动换型号、追加任务或充值 |

用户明确要直接生成时，分镜只需内部规划，不必另等审片。只指定模型且未给预算时，若单条估价高于 0.10 美元，先询问上限。这是保守防误扣阈值，不是模型标价。

真实提交通过[接口说明](leaplark.md)的作用范围摘要绑定提示词、项目文件、分镜、模型、规格、数量、单价和最高支出。批准范围有变化即失效。需要核实账户余额、权限和可执行的消费上限，脚本不能代替账户验证。仅由可信密钥管理器向执行进程提供 `LEAPLARK_API_KEY`，不要放进对话、参数、录屏、仓库或日志。余额不足时可用现成视频、保留程序画面，或由你决定是否充值。

在仓库外保留唯一专用任务目录。若只有提交记录但未取得任务号，先对账，不能重新提交。已有任务号时只用 `--resume --out "$JOB_DIR"` 查询原任务。成功后检查 `visual.mp4`，再放进发布片。用量折算和账单净额分开记录。任务记录仅供内部使用。

## 最终检查

检查 `beats.csv` 的切点、`cues.csv` 的点击时刻和 `storyboard.png` 的可读性。看完整 MP4，逐一确认真实操作、色值、字标、画面连续性和尾页状态。查看 `qa/report.json` 里的帧数、时间戳、响度、静音、停帧和峰值。可接受的刻意停顿也要人工确认。没有通过验收的 `candidate.mp4` 不能当作成片。交付可编辑脚本与来源说明，公开前另行检查媒体授权并取得许可。
