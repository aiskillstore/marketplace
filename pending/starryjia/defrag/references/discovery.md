# 本机会话发现

用户要求回顾本机助手的聊天记录时，按以下步骤操作。只问装了哪些助手时，完成第一步就停。仅安装、仅绘图、只看当前对话或只分析用户提供的材料时，跳过本机探查。

## 第一步：识别已安装的助手

用户指定助手时，只核对点名的产品。想看「各路 AI」时，在本机按已知产品逐项检查应用安装信息、可执行文件是否存在或编辑器扩展的安装标记。区分桌面版、命令行版和编辑器。只能看到远程服务器、容器或 Windows 的 Linux 子系统时，先说明实际可见范围。

在本机完成匹配，只返回助手名称。若安装名单会交给远程服务处理，检查前先说明并取得同意，或让用户直接指定助手。不要启动候选程序、读取配置内容、列出完整软件清单或返回用户名和路径。不要用下方的会话位置判断是否安装，也不访问会话目录、标题、索引、数据库或正文，不统计记录数量。无法单独核对安装标记时，跳过检测，请用户指定助手。

## 第二步：让用户选择并确认

列出检测到的助手，说明还没查看聊天。用户可多选、全选或补充其他来源，包括已卸载助手留下的记录。没检测到某个助手时，不据此判断它有没有历史记录。

同一轮里分别确认以下两件事，已经明确的部分无需重问。

1. **读取范围。** 确认助手、账号、项目和时间范围，以及是否包括归档、旧版或自定义位置。全选助手只涵盖列出的产品，不自动包含归档、旧版或自定义位置。
2. **处理方式。** 说明哪些片段会交给当前宿主、由哪个模型服务处理。文件留在本机，工具返回的片段仍可能交给远程模型。涉及远程处理时，单独征得明确同意。确认记录归属或允许读取，不等于同意远程处理。

等用户确认后再查会话。无法核实处理去向、需要远程处理但未获许可或无法满足离线要求时，不探查相应会话位置，也不读取私密记录。用户缩小范围时立即按新范围处理。需要扩大范围或更换处理方时，只确认新增部分。

## 第三步：在获准范围内查找会话

下方位置表只用于查找用户已选定的来源。用户限定目录时以该目录为界。只查相关的已知路径变量和用户指定的启动配置，相同路径只查一次。跳过符号链接和目录联接，不遍历整盘、其他系统账户、凭据目录或长期记忆。

用户补充了名单外的助手时，可按产品名、版本和系统查官方文档，寻找本地会话位置或导出途径。搜索词中不带本机路径、用户名或聊天内容。

先只看获准目录及文件属性，按位置和文件类型估算数量与大小。此时不读文件头、标题、索引、数据库表、正文或文件指纹，不运行会显示首条提示的列表命令（如 [agy conversations list](https://antigravity.google/docs/cli/conversations/)）。一个会话可能有多个分片，不把文件数直接当作会话数。

## Windows、macOS 与 Linux 候选位置

表中 `~` 表示该进程的用户主目录，Windows 对应 `%USERPROFILE%`。尖括号标示实际枚举得到的一层目录名。
两个系统共用一列时，路径相对各自主目录解析。

| 宿主 | Windows 候选 | macOS / Linux 候选 | 版本与配置覆盖 |
| --- | --- | --- | --- |
| Claude Code | `%USERPROFILE%\.claude\projects\` | `~/.claude/projects/` | 另查 `CLAUDE_CONFIG_DIR` 下的 `projects/`。[存储配置](https://code.claude.com/docs/en/settings) |
| Codex | `%USERPROFILE%\.codex\sessions\` 与同级 `archived_sessions\` | `~/.codex/sessions/` 与同级 `archived_sessions/` | 另查 `CODEX_HOME` 下的对应目录。按授权区分普通与归档会话。两处都可能有 `.jsonl` 和 `.jsonl.zst`。[会话位置](https://developers.openai.com/codex/app/troubleshooting) · [压缩格式](https://github.com/openai/codex/blob/main/codex-rs/rollout/src/compression.rs) |
| GitHub Copilot 命令行版 | `%USERPROFILE%\.copilot\session-state\` | `~/.copilot/session-state/` | 另查 `COPILOT_HOME` 下的 `session-state/`。各会话子目录中取 `events.jsonl`。[会话目录](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference) |
| Visual Studio Code 编辑器 | `%APPDATA%\Code\User\` | macOS 为 `~/Library/Application Support/Code/User/`，Linux 为 `~/.config/Code/User/` | 另查 `--user-data-dir` 指定目录下的 `User/` 和[便携版](https://code.visualstudio.com/docs/setup/portable)数据目录下的 `user-data/User/`。Linux 另查 [`XDG_CONFIG_HOME`](https://github.com/microsoft/vscode/blob/main/src/vs/platform/environment/node/userDataPath.ts) 下的 `Code/User/`。 |
| Antigravity | `%USERPROFILE%\.gemini\<产品目录>\` | `~/.gemini/<产品目录>/` | 应用版为 `antigravity`，命令行版为 `antigravity-cli`，集成开发环境版为 `antigravity-ide`。优先用用户已明确的应用数据根。[产品目录](https://antigravity.google/docs/hooks/) |
| OpenClaw | `%USERPROFILE%\.openclaw\agents\<代理>\` | `~/.openclaw/agents/<代理>/` | 另查 `OPENCLAW_STATE_DIR` 下的 `agents/`。部分版本会话和归档在 `sessions/`，新版还可能在 `agent/openclaw-agent.sqlite`。以所用网关及配置为准。[磁盘布局](https://docs.openclaw.ai/help/faq/where-things-live-on-disk) |
| Cursor | `%USERPROFILE%\.cursor\projects\<项目>\agent-transcripts\` | `~/.cursor/projects/<项目>/agent-transcripts/` | 优先会话转录目录。用户采用自定义编辑器数据根时，另核对下方编辑器存储候选。[Cursor 支持说明](https://forum.cursor.com/t/chat-history-gone-after-pc-restart-agent-transcripts-files-emptied-how-to-recover/158251/5) |
| OpenCode | `%USERPROFILE%\.local\share\opencode\` | `~/.local/share/opencode/` | 先看 `opencode.db`，旧布局可有 `storage/session/` 和消息分片。`XDG_DATA_HOME` 指定用户数据根，其下取 `opencode/`。`OPENCODE_DB` 及发行通道可能改变库名或路径。[数据位置](https://opencode.ai/docs/cli/providers/) |
| Gemini CLI（命令行界面） | `%USERPROFILE%\.gemini\tmp\<项目>\chats\` | `~/.gemini/tmp/<项目>/chats/` | 以 `GEMINI_CLI_HOME` 替代用户主目录时，继续查其下 `.gemini/tmp/`。可由宿主会话管理功能导出所选会话。[会话存储](https://geminicli.com/docs/cli/session-management/) · [主目录覆盖](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/enterprise.md) |

Visual Studio Code 的[工作区和空窗口会话](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/chat/common/model/chatSessionStore.ts)分开存储。在每个 `User` 下查 `workspaceStorage/<工作区>/chatSessions/` 和 `globalStorage/emptyWindowChatSessions/`。读取时按会话元数据辨认 GitHub Copilot 等助手。

Antigravity 可探查产品根下的 `brain/<会话>/.system_generated/logs/transcript.jsonl` 和 `conversations/`。
前者是逐行存储结构化消息的转录文件，后者随产品与版本可能是数据库或二进制记录。按文件属性报告，无法可靠解读时请用户提供导出。
Cursor 部分版本有编辑器数据库。Windows 从漫游应用数据目录 `%APPDATA%` 下取 `Cursor\User`，macOS 为 `~/Library/Application Support/Cursor/User`，
Linux 为 `~/.config/Cursor/User`。自定义用户数据目录时采用该目录下的 `User`。其下的 `globalStorage/state.vscdb`、
`workspaceStorage/<项目>/state.vscdb` 仅列为候选。优先采用可读转录或由用户提供的会话导出。[编辑器存储位置](https://forum.cursor.com/t/agents-panel-right-sidebar-lost-session-list-no-way-to-restore/153481)

## 国内产品及相关版本

`~` 仍为运行助手的用户主目录。命令行工具和桌面应用可能保存不同记录。以下位置用于定位，本机格式以实际获准读取的样本为准。

| 产品 | 会话候选位置 | 说明 |
| --- | --- | --- |
| [CodeBuddy Code](https://www.codebuddy.cn/docs/cli/codebuddy-dir) | `~/.codebuddy/projects/` | 优先项目中的会话记录，排除工具输出和子任务。不要把全局历史索引再统计一次。 |
| [Qoder 命令行版](https://docs.qoder.com/zh/cli/sessions) | `~/.qoder/projects/<项目>/<会话>.jsonl` | 跟随用户配置目录。也可以让用户用 `/export` 导出当前会话。 |
| [Qwen Code](https://qwenlm.github.io/qwen-code-docs/en/users/features/headless/) | `~/.qwen/projects/<项目>/chats/` | 按项目区分会话，核对实际工作目录。 |
| [Kimi Code](https://moonshotai.github.io/kimi-code/en/configuration/data-locations.html) | `~/.kimi-code/sessions/<工作区>/<会话>/agents/main/wire.jsonl` | 注意 `KIMI_CODE_HOME` 覆盖。[早期版本](https://moonshotai.github.io/kimi-cli/en/configuration/data-locations.html)可检查 `~/.kimi/sessions/` 下的 `context.jsonl`。只读主会话，输入历史不能还原完整互动。 |

### 需要按版本核实的候选

- **TRAE 国内版、国际版和 SOLO**。Windows 可检查 `%APPDATA%\Trae CN` 和 `%APPDATA%\Trae`，macOS 检查对应的 `~/Library/Application Support/Trae` 或 `Trae CN`。其下 `ModularData/ai-agent` 和 `User/workspaceStorage/<项目>/state.vscdb` 仅为[社区案例](https://forum.trae.cn/t/topic/174212)与[开源工具](https://github.com/W-Mai/me-talk)给出的候选。[桌面窗口可同步本地任务](https://docs.trae.cn/ide_get-started-with-trae)，同一任务只读一次。也可在 TRAE 中[引用指定历史会话](https://docs.trae.cn/ide_number-sign)。[TraeCode 命令行版](https://docs.trae.cn/cli_command-line-parameters)单独检查 `traecli` 和对应版本的会话功能。
- **WorkBuddy**。检查桌面应用和 `~/.workbuddy/` 安装标记，区分[本地与云端任务](https://www.workbuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/FAQ)。只读取可辨认的本地任务正文。没有可靠转录时，可由用户在[任务对话](https://www.workbuddy.cn/docs/workbuddy/Conversation)中提供内容。
- **ZCode**。检查应用和 `~/.zcode/` 标记。[使用统计](https://zcode.z.ai/cn/docs/usage-stats)能反映本地历史，统计数字本身不含可供评价的原话。优先采用用户选定的会话内容，跳过配置和遥测文件。
- **CodeBuddy 编辑器版、Qoder 国内版与国际版、通义灵码、百度文心快码（Comate）**。检查应用或编辑器插件的实际安装标记、项目与版本，分别定位本地会话或使用产品的历史对话面板。可参考[文心快码](https://comate.baidu.com/docs/IDE%E5%8A%9F%E8%83%BD/%E6%99%BA%E8%83%BD%E4%BD%93/%E6%A6%82%E8%A7%88/)。不要套用命令行版的存储格式，也不要把技能目录当成聊天记录。

## 再确认能读到什么

读取正文前，核对本次获准的来源、处理方式和发言归属。共用设备、账号不明或可能越界时，先跳过存疑部分，只列出有歧义的来源供用户确认。平台要求授权时遵循平台提示。范围明确后，无需逐个文件确认。

优先使用选定的导出文件或可读转录。压缩记录用现有工具只读解压。确需访问数据库时，先说明涉及的助手、数据库及会话范围。获准后以只读方式连接，仅查询选定会话的必要字段。不复制整库，不读无关表。遇到加密、锁定、格式不明、无法解压或只有云端索引时，继续检查其他获准来源。不要提取登录信息或用诊断日志填补缺失记录。

在本机按获准的账号、项目和消息时间筛选。先只读少量获准样本，确认能辨认本人原话和上下文。在工具结果进入模型前，过滤凭据、系统内容、无关代码、路径和无关第三方信息，避免原始日志或错误输出带出隐私。无法可靠隔离或事先筛选时，跳过该来源，改用其他获准材料或用户自选的脱敏片段。

只取本人发言及理解选择、情绪变化和前后因果所需的上下文。区分本人输入与引用、助手回复、自动摘要、工具事件和子任务。按原始会话和消息标识在本地合并分片与副本，缺少标识时核对发言人、时间和上下文。按[材料与归属](import.md)筛选片段，在同一授权范围内回看原文、寻找关联和反例。

逐个来源核对实际读取范围，区分仅检测到安装、仅发现目录、不可读、部分读取和已读正文。时间以消息记录为准，不从文件修改时间推断。若有未能读取的目录或格式，简短说明缺口，时间不明就不猜。Windows 路径使用 `-LiteralPath`，读写中文时确认文本编码，临时文件只放在私有临时目录，使用完清理。

假设只读到 Codex 的会话，TRAE 仅发现目录。可以说「这次我读到了你和 Codex 的对话。TRAE 只找到了目录。」接着用已读材料分析。来源都不可读时先看当前窗口，有效信息不足再请用户补一段交流。
