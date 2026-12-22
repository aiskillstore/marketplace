# 在 ChatGPT 对话中使用

这是完整 Skill 文件包；ChatGPT 是否提供原生安装入口与代码执行、生图能力，取决于账号、工作区和当前对话。

## 插件包上传（Plugins 入口）

在 ChatGPT 网页端的管理控制台选择工作区，进入 **Plugins → Add → Upload plugin**。更新之前手工上传的插件时，从插件详情选择 **Upload new version**。上传入口取决于账号和工作区权限。[ChatGPT 插件官方说明](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt)

如果页面提示 `Plugin archive must contain ... plugin.json ... skills/*/SKILL.md`，当前使用的是插件上传入口。应上传 **`kiraify-card-studio-plugin.zip`**，其 ZIP 根目录直接包含：

```text
.codex-plugin/plugin.json
skills/kiraify-card-studio/SKILL.md
skills/kiraify-card-studio/scripts/...
skills/kiraify-card-studio/assets/...
```

不要把单个 Skill 文件夹直接作为插件包上传，也不要在这个结构外再套一层目录。插件清单只声明随包 Skill，不声明额外 App 或服务连接。创建插件包：

```bash
python scripts/package_skill.py --out /path/to/kiraify-card-studio-plugin.zip
```

默认输出插件格式，包含同一份完整 Skill、字体与依赖。上传和安装成功仍以 ChatGPT 页面实际结果为准。

生成的插件包会自动通过完整的本地清单与 ZIP 检查。规则来源、验证命令和范围见 [plugin-packaging.md](plugin-packaging.md)。

## 原生独立 Skill 安装

在 ChatGPT 侧栏打开 **Plugins**，在插件目录打开 **Skills → Create → Upload from your computer**，选择单独的 `kiraify-card-studio-skill.zip`。等待扫描完成后，在对话中说“用 Kiraify 名片工作室做一张名片”。[ChatGPT Skills 官方说明](https://help.openai.com/en/articles/20001066-skills-in-chatgpt)

官方目前列出的适用账号是符合条件的 Business、Enterprise、Healthcare 和 Edu。工作区设置可能限制上传。独立包通过 `python scripts/package_skill.py --format skill --out /path/to/kiraify-card-studio-skill.zip` 创建。

## 普通对话加载

无原生入口但有 Python/数据分析能力时，将 ZIP 作为附件上传，并粘贴随包 `chatgpt-start.txt` 的提示词。让模型先通过 Python 解压并实际读取 SKILL.md，再运行 doctor。若该对话拒绝 ZIP，可上传解压后的 `SKILL.md`、所需 references、脚本和素材；若不能给脚本提供字体/二维码库，则使用本地包执行，不能声称云端已加载全部依赖。

无需先创建自定义 GPT。普通附件只对实际可访问文件的对话生效，不能承诺自动安装或跨所有新对话持续可用。

## 开始制作

全新制作：

> 用 Kiraify 名片工作室给我做一套横版双面名片，名字林星遥，视觉设计师，墨绿和米白风格。需要原创插画背景、可编辑 JSON、正反面 PNG 和打包文件。

上传图片复刻：

> 用 Kiraify 名片工作室复刻附件的名片，把文字和布局做成可编辑 JSON。看不清的内容标出，只有正面的背面按同风格补充，并给我渲染预览。

继续修改：

> 只把背面的背景改成米白，邮箱改为 hello@example.com，正面完全保留。更新 JSON 后重新渲染。

如需生图，当前对话还须有图片生成能力；如需真正导出 PNG，须有可执行脚本的环境。官方能力说明：[ChatGPT capabilities overview](https://help.openai.com/en/articles/9260256-chatgpt-capabilities-overview)。这些能力不由 Skill 自身授予。

## 开发者和现有 App 关系

单独使用 Skill 可免费制作双面名片并导出文件。在线导入时，在宿主连接 Kiraify MCP，用 Kiraify 账号授权，再打开私有草稿链接预览。可在 Kiraify 选择保存为新名片或覆盖现有主名片设计。免费账号可导入双面卡面并调整默认列表底色和页面纯色背景。 [详见导入选项](page-design.md)
