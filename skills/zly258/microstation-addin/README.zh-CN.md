<h1 align="center">microstation-addin-skill</h1>

<p align="center">面向 MicroStation CONNECT Edition C# Addin 开发的可复用 AI 编程 Skill，结合按需加载的 Bentley .NET API 参考文档与本地静态校验脚本。</p>

<p align="center">
  <a href="./README.md">English</a> | <a href="./README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/C%23-.NET%20Framework%204.6.2-3776AB?style=flat-square" alt="C# .NET Framework 4.6.2"> <img src="https://img.shields.io/badge/Python-3-3776AB?style=flat-square" alt="Python 3"> <img src="https://img.shields.io/badge/MicroStation-CONNECT%20Edition-4B5563?style=flat-square" alt="MicroStation CONNECT Edition"> <a href="./SKILL.md"><img src="https://img.shields.io/badge/Skill-SKILL.md-4F46E5?style=flat-square" alt="Skill 入口 SKILL.md"></a>
</p>

`microstation-addin-skill`（Skill 标识：`microstation-addin`）为 AI 编程 Agent 与开发者提供一套聚焦真实工程实践的规则、分主题参考文档与 Python 静态检查脚本，用于辅助创建、审查、调试和维护 MicroStation CONNECT Edition C# Addin。内容覆盖 Addin 入口框架、`Commands.xml` 命令注册、DGN 模型与元素操作、`DgnElementSetTool` 交互工具、EC/ItemType 工程属性以及 WinForms/WPF 宿主界面集成。

## 核心特性

| 特性 | 价值说明 |
|---|---|
| 按需路由参考文档 | `SKILL.md` 保持主流程精简，按当前任务定向读取 `references/` 下的 7 份主题文档，避免上下文冗余。 |
| 严格的 Bentley DLL 引用校验 | `check_microstation_references.py` 检查 `.csproj` 中的 `$(MS)` 相对 `HintPath`、`<Private>False</Private>` 及白名单程序集，支持 `baseline`、`ec`、`all` 三种配置档。 |
| WinForms 与 WPF 集成规范检查 | 内置脚本自动检查 WinForms 三文件结构、`AutoScaleMode.Dpi` 与微软雅黑字体规范，以及 WPF XAML 配对、基础控件垂直居中与 `WPFInteropHelper` 生命周期调用。 |
| 覆盖核心 MicroStation 开发场景 | 涵盖 `Addin` 入口、`CommandTable.xml`、`DgnFile`/`DgnModel`/`Element` 操作、选择集、扫描条件、围栅、`DgnElementSetTool` 与 EC/ItemType API。 |
| 版本感知的保守修改策略 | 以目标仓库现有的 Bentley 程序集引用与 `.NET Framework 4.6.2` 基线为准，避免臆造 API 或引入破坏性改动。 |

## 架构概览

```text
┌──────────────────────────────┐
│       AI Coding Agent        │
└──────────────┬───────────────┘
               │ 读取元数据与主入口规则
               ▼
┌──────────────────────────────┐     ┌──────────────────────────────┐
│     agents/openai.yaml       │────▶│           SKILL.md           │
│     (Discovery Metadata)     │     │ (Core Rules & Task Routing)  │
└──────────────────────────────┘     └──────────────┬───────────────┘
                                                    │ 按任务按需加载主题文档
                                                    ▼
                                     ┌──────────────────────────────┐
                                     │         references/          │
                                     │  - addin-framework.md        │
                                     │  - elements-model-selection  │
                                     │  - interactive-tools.md      │
                                     │  - ec-itemtype.md            │
                                     │  - winforms-ui.md            │
                                     │  - wpf-ui.md                 │
                                     │  - course-code-snippets.md   │
                                     └──────────────┬───────────────┘
                                                    │ 指导代码编写与修改
                                                    ▼
┌──────────────────────────────┐     ┌──────────────────────────────┐
│    Target MicroStation       │◀────│           scripts/           │
│    C# Addin Project          │     │  - check_microstation_       │
│    (.csproj / .cs / .xaml)   │     │    references.py             │
└──────────────────────────────┘     │  - check_winforms_rules.py   │
                                     │  - check_wpf_rules.py        │
                                     └──────────────────────────────┘
```

## 快速安装

克隆本仓库并将其放入 AI 编程工具支持的 Skills 目录，或在本地直接作为 MicroStation Addin 工程的参考仓库使用：

```bash
git clone https://github.com/zly258/microstation-addin-skill.git
```

前置要求：

- **Python 3**（仅依赖标准库），用于运行 `scripts/` 下的静态校验脚本。
- Windows 环境下的 **MicroStation CONNECT Edition** 与 **Visual Studio**（目标框架 `.NET Framework 4.6.2`），用于实际 Addin 程序集的编译与运行测试。

## 快速开始

1. 在 AI 编程环境中加载主入口文件 `SKILL.md`（若工具支持读取 `agents/openai.yaml`，可使用 `$microstation-addin` 触发）。
2. 让 Agent 先检查目标 MicroStation C# Addin 工程中的 `.csproj` 引用、`Commands.xml` 以及现有入口类，再进行代码修改。
3. 完成修改后，针对项目或解决方案目录运行本地静态校验脚本：

```bash
python scripts/check_microstation_references.py <project-or-solution-dir> --profile baseline
python scripts/check_winforms_rules.py <project-or-solution-dir>
python scripts/check_wpf_rules.py <project-or-solution-dir>
```

脚本退出码含义：`0` 表示全部规则通过；`1` 表示存在违规项并逐条输出文件路径与原因；`2` 表示目标路径不存在或未找到 `.csproj` 文件。

## 校验命令

以下脚本位于 `scripts/` 目录，均仅使用 Python 3 标准库。它们用于开发期辅助校验，不能替代真实 MicroStation SDK 编译与宿主环境运行测试。

| 脚本 | 命令 | 检查内容 |
|---|---|---|
| MicroStation 引用检查 | `python scripts/check_microstation_references.py [path] --profile <baseline\|ec\|all>` | 检查 `.csproj` 是否通过 `$(MS)` 相对 `HintPath` 引用 Bentley DLL、是否设置 `<Private>False</Private>`、是否存在硬编码绝对路径，以及是否符合白名单约束（`baseline` 检查基础 Addin/元素 DLL；涉及 EC/ItemType 时使用 `ec` 或 `all`）。 |
| WinForms 规则检查 | `python scripts/check_winforms_rules.py [path]` | 检查 WinForms 三文件结构（`Name.cs`、`Name.Designer.cs`、`Name.resx`）、`AutoScaleMode.Dpi`（禁止 `AutoScaleMode.Font`）、微软雅黑字体设置，以及界面布局代码是否与 `Name.cs` 分离。 |
| WPF 规则检查 | `python scripts/check_wpf_rules.py [path]` | 检查 `.xaml` 与 `.xaml.cs` 配对、`InitializeComponent()`、`x:Class` 分部类一致性、基础控件垂直居中规则、`WPFInteropHelper`（`Attach`/`Detach`/`Dispose`）调用，以及 `.csproj` 中的 `<Page>` 和 WPF 框架引用。 |

## 工作流程与工程规范

[`SKILL.md`](./SKILL.md) 定义的推荐工作流程如下：

1. 修改前先核查现有工程：`.csproj` 目标框架、Bentley DLL 引用、输出路径（`Mdlapps`）、嵌入资源 `CommandTable.xml`、Addin 入口类与 `Commands.xml` 映射。
2. 仅按当前任务需要加载 `references/` 下的对应主题文档，避免一次性全量读取。
3. 除非目标项目另有约定，否则默认遵循教程基线：MicroStation CONNECT Edition（U16 时代）、`.NET Framework 4.6.2`、`$(MS)` 相对 `HintPath` 引用、使用 `mdl load <assembly-name>` 手动加载或通过 `MS_DGNAPPS` 自动加载。
4. 保守适配已有工程模式：保持 `Session.Instance.GetActiveDgnModel()`、`AddToModel()`、`ReplaceInModel(original)`、`DeleteFromModel()`、`using` 包裹 `ElementCopyContext` 以及必要的 `null` 检查。
5. 运行对应的静态检查脚本后，使用目标 MicroStation 环境的真实程序集编译并在软件内验证交互行为。

本 Skill 常见涉及的 Bentley 命名空间（具体程序集以目标 SDK 和现有工程为准）：

```csharp
Bentley.MstnPlatformNET
Bentley.DgnPlatformNET
Bentley.DgnPlatformNET.Elements
Bentley.ECObjects.Instance
Bentley.EC.Persistence
```

## 文档导航

| 主题 | 内容说明 | 链接 |
|---|---|---|
| Skill 主入口 | 核心规范、基线约束、推荐工作流程与最小 `Addin` 入口模板 | [SKILL.md](./SKILL.md) |
| Agent 元数据 | 用于 Agent 发现和调用的显示名称、简介与默认提示词 | [agents/openai.yaml](./agents/openai.yaml) |
| Addin 框架 | `Addin` 骨架、`Commands.xml`、`.csproj` 配置、手动/自动加载与 VS 调试 | [references/addin-framework.md](./references/addin-framework.md) |
| 元素、模型与选择集 | 元素创建、单位换算、几何变换、复制删除、选择集、扫描条件与围栅 | [references/elements-model-selection.md](./references/elements-model-selection.md) |
| 交互工具 | `DgnElementSetTool` 动态绘制、元素修改、框选与活动围栅模式 | [references/interactive-tools.md](./references/interactive-tools.md) |
| EC 与 ItemType | EC Schema/Instance 流程以及 ItemType 增删改查与附加示例 | [references/ec-itemtype.md](./references/ec-itemtype.md) |
| WinForms 界面 | WinForms 宿主集成模式、MicroStation 适配说明与 DPI/微软雅黑规则 | [references/winforms-ui.md](./references/winforms-ui.md) |
| WPF 界面 | WPF XAML 布局、ViewModel 绑定、`WPFInteropHelper`、单例生命周期与工具集成 | [references/wpf-ui.md](./references/wpf-ui.md) |
| 课程代码片段索引 | 可检索的 MicroStation C# API 示例目录及对应专题文档路由 | [references/course-code-snippets.md](./references/course-code-snippets.md) |

## 贡献指南

欢迎提交 PR 以补充经过验证的 Bentley API 用法、不同 MicroStation 版本的差异说明、校验规则改进或真实 Addin 工程模式。

贡献约定：

1. `SKILL.md` 保持精简，聚焦工作流程与核心约束。
2. 详细技术说明与代码范例放入 `references/`。
3. 不引入未经验证或推测的 Bentley API。
4. 涉及版本差异的内容需明确标注适用的 MicroStation 版本。
5. 示例代码尽量聚焦，并可在目标 SDK 环境下编译。
6. Git Commit 使用清晰、规范的英文描述。

## 免责声明

本仓库为独立开发者资源，并非 Bentley Systems 官方项目。Bentley、MicroStation 及相关产品名称和商标归其各自权利人所有。
