<div align="center">

# 红研 MCP (`hongyan-mcp`)

**在 DeepSeek Harness、TRAE 中国版、豆包工作电脑版、WorkBuddy、Codex 等 23 款应用中，调研小红书、抖音、哔哩哔哩、YouTube 和 TikTok 的公开内容。**

[![CI](https://github.com/zhangxun-ai/hongyan-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/zhangxun-ai/hongyan-mcp/actions/workflows/ci.yml)
[![Python 3.10+](https://img.shields.io/badge/python-3.10%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Zero Dependencies](https://img.shields.io/badge/零第三方依赖-Python_标准库-2ea44f)](pyproject.toml)
[![MCP](https://img.shields.io/badge/MCP-2025--11--25-6f42c1)](https://modelcontextprotocol.io/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[English](README.md) | **简体中文** | [4 大实战对比案例](https://extensions.zhangxun.org/hongyan/mcp-cases/) | [实战提示词库](examples/prompts.md) | [安全架构](SECURITY.md) | [5 分钟图文教程](https://extensions.zhangxun.org/hongyan/ai-agent-mcp/)

</div>

---

## 用红研做什么

本地助手用 Python 3.10+ 标准库运行，通过 Native Messaging 连接[红研扩展](https://extensions.zhangxun.org/hongyan/)，复用桌面浏览器登录状态，无需导出 Cookie。

- 比较同一个选题在五个平台上的开场方式。先看小样本，再给选中的作品补逐字稿或评论。
- 从 `.hongyan/runs/` 回查原话和时间点。保留 B 站分集 `?p=2`、YouTube 视频编号 `watch?v=` 和 TikTok 原链接中的 `@作者/video/…`。
- 从精读笔记或 YouTube 生词例句中提炼选题，存进本地灵感暂存箱。用 `hongyan_read_library(kind="topics", id="<briefId>")` 回查。

**升级提示**　新功能需要支持五个平台的红研扩展。更新扩展和本地助手后，请重启 MCP 客户端。首次使用 YouTube 或 TikTok 时，在红研侧栏授予对应网站的访问权限。旧扩展仍按原有范围提供服务。

---

## 架构一览

```mermaid
flowchart LR
    Agent["AI 客户端<br/>Claude Code · Codex · Cursor · WorkBuddy"]
    MCP["hongyan-mcp<br/>标准 stdio JSON-RPC 2.0<br/>（纯 Python 3 标准库）"]
    IPC["本机私有 IPC<br/>0600 Unix Socket + 256-bit 令牌<br/>（零公网/局域网端口）"]
    Host["Native Messaging Host<br/>com.hongyan.agent"]
    Ext["红研 MV3 浏览器扩展<br/>真实桌面浏览器会话<br/>（Chrome · Edge · Ego Lite · Brave · Dia）"]
    Disk[".hongyan/runs/<br/>digest.md · works.json · works.csv<br/>details/*.md · manifest.json"]

    Agent <-->|"MCP stdio"| MCP
    MCP <-->|"双向令牌鉴权"| IPC
    IPC <-->|"4 字节长度前缀帧"| Host
    Host <-->|"锁定 32 位扩展 ID"| Ext
    MCP -->|"结构化落盘 & 零请求回查"| Disk
```

---

## 5 分钟快速上手

### 第一步：安装红研桌面浏览器扩展

1. 安装红研扩展并打开浏览器侧栏：
   - **官网 5 分钟图文教程**：https://extensions.zhangxun.org/hongyan/ai-agent-mcp/
   - **4 大实战对比案例（含输入、有无 MCP 对比与可视化成品）**：https://extensions.zhangxun.org/hongyan/mcp-cases/
   - **Chrome 应用商店**：[前往安装](https://chromewebstore.google.com/detail/pjdbnlfpofkgcglogmdgplamgabooceo)
   - **Microsoft Edge 加载项**：[前往安装](https://microsoftedge.microsoft.com/addons/detail/hongyan-%E2%80%94-content-researc/gbdlhnjghmnfhcmndcpjnhbgnfiojdfn)
   - **GitHub 官方签名离线包**：[zhangxun-ai/Hongyan-extension](https://github.com/zhangxun-ai/Hongyan-extension/releases)
2. 在红研侧栏进入 **「设置 → 自动化与设备 → AI Agent 连接」**，打开「连接桌面 AI」，使用时保持浏览器打开。

> **开源范围说明**：本仓库（`hongyan-mcp`：MCP Server、CLI、Native Messaging Host、安装脚本与 `SKILL.md`）按 **MIT 协议完全开源免费**。浏览器侧的在线采集、批量补采、逐字稿与 AI Agent 连接执行依赖红研桌面扩展及专业版权限；本地离线工具（`hongyan_preflight`、`hongyan_evidence`、`hongyan doctor`）无需联网即可独立运行。

### 第二步：选你用的 AI

以下步骤适用于扩展 `26.12.26.2` 和助手 `2026.12.26.13`。如果商店仍提供 26.12.26.1，点「下载助手并复制安装指引」按原流程操作，也可看下方「独立安装与排障」。更新到 26.12.26.2 后才会看到 23 款应用的选择列表。使用电脑上的本地对话，普通网页聊天、手机 App 和云电脑无法连接这台电脑的助手。

1. 初次连接时，在「先选你用的电脑应用」里选一款。点「下载助手并复制安装提示词」，把安装包留在「下载」文件夹，不用解压。
2. 按红研提示打开能执行本机命令的 AI，新建对话并粘贴发送。只允许本次安装需要的操作。装好后回红研点「我装好了，重新检测」。
3. 已显示「已连接本机助手」时，直接在「选择你用的 AI」里选应用。若已有 `hongyan`，先验证，避免重复添加。

| 你用的应用 | 在哪里验证 |
| --- | --- |
| DeepSeek Harness | 点「新建会话」。找不到工具时到「插件 → 连接器」测试 `hongyan`。默认模型会消耗 DeepSeek 开放平台余额。 |
| TRAE 中国版 | 点「新建任务」，用内置 Agent。未添加时，若红研显示「在 TRAE 中国版中添加红研」，点开后核对名称再确认。在「设置 → MCP」检查开关。 |
| 豆包工作电脑版 | 先按下面的步骤添加连接器。点「新工作任务」，选择「本地电脑」。 |
| WorkBuddy | 点「新建任务」。首次提示信任时，核对名称，只信任本次添加的 `hongyan`。 |

**豆包工作电脑版**　需要账号支持自定义本地连接器。若还没有 `hongyan`，在「插件 · 技能 → 插件 → + 添加 → 新建自定义连接器」把传输类型改成 **STDIO**。在红研依次点「复制名称」「复制命令」「复制参数 1」「复制参数 2」，每次复制后立即粘贴到豆包对应框。两个参数分别点「+ 添加」，第一个是以 `cli.py` 结尾的完整路径，第二个是 `mcp`。环境变量留空，保存后到「插件 · 技能 → 管理 → 连接器 → 个人」确认开关已打开。

### 第三步：验证连接

点红研的「复制验证提示词」（豆包为「复制连接验证提示词」），发给刚才选的 AI。看到「已连通」和助手版本号后，在同一对话试一句。发送消息可能消耗所选 AI 的额度。

> 请用红研核对 B 站「影视飓风」（UID 946974），在本次主页样本中比较最近 5 条有发布日期的视频。列出标题、日期和播放量，标明约数和缺失项，给一个选题建议。不要额外搜索、转录、付费或保存选题。

想换博主，可将名字和 UID 换成公开主页链接。只分析一篇作品时，打开详情页，问「请用红研读取当前页，提炼开场和结构，附原帖链接，不要额外搜索」。

<details>
<summary>独立安装与排障（22 个客户端代码，豆包工作手动添加）</summary>

普通会员用上面的扩展步骤即可。独立安装请保留 Python 3.10+ 环境。使用 PyPI 时运行 `python -m pip install --upgrade hongyan-mcp==2026.12.26.13`，把下面的 `python3 install.py` 换成 `hongyan-install`。从源码安装时，先运行 `git clone https://github.com/zhangxun-ai/hongyan-mcp.git` 和 `cd hongyan-mcp`。

按浏览器选一条命令，换成你用的客户端代码，先预览。以下 ID 用于对应商店版，自加载扩展请核对浏览器中的实际 ID。

```bash
# Chrome + DeepSeek Harness
python3 install.py --extension-id pjdbnlfpofkgcglogmdgplamgabooceo --browser chrome --clients dsh --dry-run
```

```bash
# Edge + TRAE 中国版
python3 install.py --extension-id gbdlhnjghmnfhcmndcpjnhbgnfiojdfn --browser edge --clients trae-cn --dry-run
```

确认路径和目标应用后，把同一条命令末尾的 `--dry-run` 换成 `--selftest` 运行，重启 AI 并验证。多选时用英文逗号，例如 `--clients claude,codex,workbuddy`。可重复传入 `--browser` 注册多个浏览器。手动添加豆包时，把 `--clients` 和后面的代码一起换成 `--bridge-only`，从结果里的 `mcpConfig → mcpServers → hongyan` 取得命令和两个参数。

| 应用 | `--clients` | 应用 | `--clients` |
| --- | --- | --- | --- |
| DeepSeek Harness | `dsh` | WorkBuddy | `workbuddy` |
| TRAE 中国版 | `trae-cn` | TRAE 国际版 | `trae` |
| Codex | `codex` | Claude Desktop | `claude-desktop` |
| Antigravity | `antigravity` | Cursor | `cursor` |
| Windsurf | `windsurf` | Windsurf Next | `windsurf-next` |
| Devin / Cascade | `devin` | CodeBuddy IDE | `codebuddy` |
| Claude Code | `claude` | TRAE CLI | `trae-cli` |
| CodeBuddy CLI | `codebuddy-cli` | Gemini CLI | `gemini` |
| Qwen Code | `qwen` | Kimi Code CLI | `kimi` |
| Qoder CLI | `qoder` | OpenCode | `opencode` |
| Cline CLI | `cline` | GitHub Copilot CLI | `copilot` |

运行 `hongyan doctor` 检查配置，用 `hongyan status --connection-only` 检查连接和版本。若提示找不到命令，使用安装结果中 `cliBin` 的完整路径。`hongyan_status(connectionOnly=true)` 不列出已打开的标签页或转录设置。

</details>

<details>
<summary>早期界面截图，仅供参考</summary>

<p align="center">
  <img src="assets/ag-setup.webp" alt="红研 AI Agent 安装指引" width="48%" />
  <img src="assets/ag-connected.webp" alt="红研 AI Agent 已连接状态" width="48%" />
</p>
</details>

---

## 12 个 MCP 工具

| 工具名 | 用途 |
| --- | --- |
| `hongyan_preflight` | 搜索前确认能否拿到所需数据，如商品逐日销量。 |
| `hongyan_status` | 传 `connectionOnly=true` 只检查连接和版本。完整状态还包含专业版权限、费用设置和已打开的标签页。 |
| `hongyan_read_current_page` | 读取当前页、可用的免费字幕和缓存稿。小红书图文可选保存原图和本机 OCR。 |
| `hongyan_search_sample` | 默认采样 8 篇，最多 80 篇。追新可用 `sort="latest"` 和 `timeRange="week"`。双池 `dual` 仅支持小红书和抖音。 |
| `hongyan_keyword_suggest` | 读取平台提供的下拉词或相关搜索词。 |
| `hongyan_author_overview` | 在公开主页样本中选取 1–50 条作品，可按发布时间、主页顺序或可见互动量排序。按 `selectedWorks` 回答，核对 `selection` 的样本范围。用 `profileRunDir` 在原样本中重选。 |
| `hongyan_enrich_works` | 每批最多补采 10 篇，可分别指定逐字稿和评论。 |
| `hongyan_evidence` | 按日期、粉丝数、图页、口播时间戳或评论父链回查已保存的证据。 |
| `hongyan_read_library` | 查看对标监控 `monitor`、选题 `topics`、拆解报告 `reports`、精读笔记 `study` 或 YouTube 生词本 `vocab`。 |
| `hongyan_save_topic` | 将选题存入本地灵感暂存箱。凭返回的 `briefId` 回查。 |
| `hongyan_resume_task` | 完成平台验证或确认有效报价后，按原任务编号续跑。 |
| `hongyan_task_status` | 重试前查看任务进度、已保存的作品、失败原因和计费状态。 |

仅 `hongyan_preflight`、`hongyan_status`、`hongyan_evidence` 和 `hongyan_task_status` 标为 `readOnlyHint: true`。其余工具可能在本地保存回执。只有 `hongyan_save_topic` 会向扩展的灵感暂存箱写入选题。所有工具都不会在平台发帖、点赞或评论。

### 比较同一位博主的作品

打开主页，先问「这个博主最近发布了哪 5 条作品？」（`sort="latest"`、`limit=5`）。再问「刚才的样本里，互动最高的 3 条是什么？」第二次将上次的 `runDir` 传给 `profileRunDir`，就能在本地重新排序，无需再次访问平台。

`latest` 只计算能核实发布日期的作品，`page` 按主页显示顺序保留置顶，`top` 按可见互动指标比较。结果仅覆盖已读取的样本，缺少日期或排名不确定时可在 `selection` 查看原因。

### 逐字稿与费用

优先使用已有字幕和缓存稿。YouTube 不支持本地转录，云端获取原稿和语音转录都可能消耗积分。只允许本地转录时传 `asrMode="local"`。五平台版扩展会汇总同批费用，按你设置的自动放行额度判断是否需要确认。

任务等待确认时，先查看 `costEstimate`。用户同意后，用原 `taskId` 续跑，传入 `confirmCloudAsr=true`，并将 `costEstimate.quoteId` 传给 `asrQuoteId`。报价过期或有变动时，先去掉确认参数续跑，获取新报价。结算不明时先核对原任务和账单，避免重复提交。

---

## 实战提示词库

查看 [examples/prompts.md](examples/prompts.md) 可获取 7 组中英双语示例。

- 单篇爆款深度拆解（图文 OCR + 视频毫秒口播引用）
- 近期低粉高赞对标博主筛选（严格粉丝口径与保守约数上界）
- 评论区痛点与付费意向挖掘（可追溯评论父链）
- 搜索框原生下拉长尾需求地图
- 提取抖音逐字稿并定位金句
- 盘活红研已有对标监控、选题库与历史报告
- 从 YouTube 生词本找到原句，保存带时间点的选题

---

## Glama MCP 目录与在线检验

可在 [Glama MCP 目录页](https://glama.ai/mcp/servers/zhangxun-ai/hongyan-mcp) 查看已收录工具的 Schema、安全注解与质量评分，或通过 [Glama MCP Inspector](https://glama.ai/mcp/inspector) 在线测试离线工具（如 `hongyan_preflight`）。

---

## 本地测试与开发

```bash
# 运行零依赖完整单元测试与集成测试
python3 -m unittest discover -s tests -v

# 在临时隔离环境检查已构建的 wheel
python3 tests/check_wheel.py dist/hongyan_mcp-2026.12.26.13-py3-none-any.whl
```

---

## 官方入口

- **红研官网**：https://extensions.zhangxun.org/hongyan/
- **AI Agent 与 MCP 连接图文教程**：https://extensions.zhangxun.org/hongyan/ai-agent-mcp/
- **红研扩展官方发行仓库**：https://github.com/zhangxun-ai/Hongyan-extension
- **开源协议**：[MIT](LICENSE)
