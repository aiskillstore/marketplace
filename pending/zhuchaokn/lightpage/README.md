# lightpage（轻页）

**让 AI 做出来的网页和文档，变成可以直接发给别人的链接。**

lightpage 是一个免费的网页和文档发布 Skill。你可以让支持 Skill 的 AI 助手制作小游戏、小工具或交互页面，再用轻页发布并分享。发布后的网页可以在浏览器里直接打开，访问者无需安装 Skill。

[轻页官网](https://lightpage.hqdx.store/) · [管理我的作品](https://lightpage.hqdx.store/manage/) · [Skill 使用指南](SKILL.md)

## 怎么开始

把下面这段话发给支持 Skill 的 AI 助手：

> 请从 https://api.skillhub.cn/api/v1/download?slug=lightpage&namespace=user_063afd65 下载并安装 LightPage Skill。把完整包放到你实际加载的 skills 目录，确认里面有 SKILL.md、references 和 scripts。安装完成后，告诉我 SKILL.md 里的版本，以及是否需要重新加载 Skill。

### 直接下载完整包

[下载 LightPage Skill ZIP](https://api.skillhub.cn/api/v1/download?slug=lightpage&namespace=user_063afd65)。将 ZIP 解压到名为 `lightpage` 的目录，把整个目录放到 AI 工具实际加载的 skills 目录。安装时不需要 Node.js、npm 或 Git。

已有 SkillHub CLI 时，也可以把下面的目录替换成 AI 工具实际加载的 skills 目录：

```bash
skillhub install @user_063afd65/lightpage --dir "<你的 skills 目录>"
```

### 使用 GitHub 和 Skills CLI

如果已经使用 Skills CLI，可以从 GitHub 安装：

```bash
npx skills add zhuchaokn/lightpage --skill lightpage
```

首次运行时，`Need to install skills@…` 显示的是 Skills CLI 的版本。LightPage 的版本见安装包里 `SKILL.md` 的 `metadata.version`。命令显示 `Source: https://github.com/…` 后会克隆仓库。如果这一步很慢或显示 `Canceled`，改用上面的 ZIP 或 SkillHub CLI。

目前脚本支持 macOS、Linux 的 Python 3.6–3.12；Windows 可在 WSL 中使用。日常发布无需安装 uv、pip 或第三方 Python 依赖。

## 可以这样和 AI 说

- “帮我做一个接水果小游戏，用 lightpage 发布，给我一个能发到微信里的链接。”
- “把这个 HTML 页面发布出去，标题叫旅行计划。”
- “把这份 Markdown 文档发成分享链接。”
- “更新我之前发布的这个作品，保留原来的链接。”
- “给这个页面设置访问密码，分别告诉我链接和密码。”
- “把这个页面设置为需要审批，收到申请后先问我，再批准指定人。”
- “看看我这个作品最近 7 天的访问情况。”

首次发布无需提前扫码登录。发布后，AI 会提供作品链接和只给你的微信认领入口；你可以自行确认认领，之后在官网管理作品。认领入口不能分享给访客。新作品默认仅链接访问，不出现在首页；需要公开展示或密码保护时，可在作品管理中调整。

用 `capabilities list` 查看当前实例的 SDK、接入状态和说明。按需读取对应指南，作品通过官方 SDK 调用受保护的接口。

## 能做什么

- 发布 HTML、Markdown、TXT 或静态网站目录，生成分享链接。
- 按需读取作品原文，支持分片续读。
- 更新已有作品并保留链接，管理分享方式、密码和下架。
- 永久删除单篇作品：先展示只读预览，用户二次确认后才删除，不提供批量删除。
- 查看访问申请，按用户许可批准、拒绝、主动授权或撤销。审批沿现有作品链接使用，独立作品域名可作为可选隔离配置。
- 按标题、范围或作者 UID 查找可访问的作品，查看访问统计。
- 按昵称模糊查找自己曾发信的联系人，不带筛选返回最近 20 位。
- 接收新评论通知，查看自己作品的评论并在原评论下回复。
- 按需为页面接入微信登录和位置评论。
- 申请 PostgreSQL 数据库、建表，并为作品绑定已登记的数据库操作。

平台免费，作品不设置到期时间；上传大小、文件数和平台资源有上限，具体以当前服务返回为准。平台托管静态产物，构建工程需先在本地构建。页面交互与外部服务能否正常运行，需要在发布前检查。

## 读取网页正文

给 Agent 一个公开网页或公众号文章链接，轻页可以把静态正文转成 Markdown。读取轻页作品时，优先取得作者提供的 Agent.md。

## 一体两面

想让作品也适合 AI 阅读，可以在 index.html 旁附赠自由编写的 Agent.md。单独发布或更新 HTML 时，Skill 会把它一起上传；同一个作品 URL 用 Accept: text/html 读取网页，用 Accept: text/markdown 读取 Agent.md。没有 Agent.md 时保留原有页面行为，无需新参数。

## 推广来源与贡献

通过专属链接推广轻页或作品，可以查看带来的访问和后续成果。安装文案只携带公开 `lp_ref` 推广码，保存到 `~/.cache/lightpage/lp_ref`，文件内只放纯推广码；首次使用自动读取。`referral source` 可写入同一文件，旧来源继续兼容；`referral link` 获取本人链接，作者用 `referral configure` 开启作品推广，`referral links` 与 `referral report` 分页查看贡献。来源码不授予登录或作品访问权限，复制安装文案不等于安装成功；先确认当前实例已提供 referrals 能力。

## 手动使用

下列命令从本仓库根目录运行，文件路径替换为你自己的作品。先本地检查，再发布：

```bash
python3 scripts/litepage.py publish /你的作品/index.html --check
python3 scripts/litepage_preview.py /你的作品/index.html
python3 scripts/litepage.py publish /你的作品/index.html --title "我的作品"
python3 scripts/litepage.py mail contacts --filter "Wayne"
```

预览命令启动本机预览服务，按输出的 `preview_url` 打开并检查页面。完整操作、账号恢复及失败重试见 [SKILL.md](SKILL.md) 和 [常见问答](references/faq.md)。

## 版本与项目范围

当前 Skill 版本见 [SKILL.md 的发行元数据](SKILL.md)（`metadata.version`）。

本仓库发布 lightpage Skill、参考文档和运行必需的客户端脚本。后端服务、官网工程、业务数据库和部署配置由轻页平台维护。请通过 [Issues](https://github.com/zhuchaokn/lightpage/issues) 提交使用问题，不要上传账号凭证或私有认领入口。

## 开源许可

本仓库采用 [MIT-0](LICENSE) 许可证，第三方二维码实现继续遵循其原有 MIT 许可，详见 [第三方声明](THIRD_PARTY_NOTICES.md)。

## English

lightpage is an Agent Skill for publishing and sharing HTML, Markdown, TXT and static websites through the free LightPage service. Install this repository as a skill, ask your agent to create or publish a page, and share the resulting URL. It includes the skill instructions, references, and the Python client required to run it.

Requires an agent with local Python execution. Supports Python 3.6–3.12 on macOS/Linux, or Windows through WSL. Routine publishing uses the Python standard library; optional screenshot processing may require additional tools. See [SKILL.md](SKILL.md) for the complete workflow.

推荐安装文案中的 `lp_ref` 使用推荐者 UID，安装时将纯 UID 保存到 `~/.cache/lightpage/lp_ref`，首次使用自动携带来源。首次有效加入会建立双向联系人，`mail contacts` 可分页查找朋友和曾发信对象；关系不等于自动发信许可。
