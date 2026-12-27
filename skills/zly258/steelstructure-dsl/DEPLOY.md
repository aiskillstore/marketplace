# 部署到本机 Agent skills

把整个 steelstructure-dsl 目录复制（或 junction）到 Agent skills 目录（如 C:\Users\<you>\.agents\skills\steelstructure-dsl）。

- SKILL.md 为 AI 工作说明书；resources/ 为能力清单快照（随版本重新生成）
- 独立 exe 发布（默认输出到仓库外 `%LOCALAPPDATA%\SteelStructureSuite\DslCli\`，不依赖 .NET 运行时）：`pwsh tools/Publish-DslCli.ps1`
- 能力清单再生成：`%LOCALAPPDATA%\SteelStructureSuite\DslCli\SteelStructureSuite.DslCli.exe catalog --out resources`
- 如需自定义输出目录：`pwsh tools/Publish-DslCli.ps1 -OutDir D:\tools\SteelStructureSuite\DslCli`，并设置环境变量 `STEELSUITE_DSL_CLI`
- 插件版本发布后应同步重发 DslCli 并刷新 `resources/`，运行 `SteelStructureSuite.DslCli.exe --version` 核对 `suiteVersion` 与 `capability-index.json` 一致

