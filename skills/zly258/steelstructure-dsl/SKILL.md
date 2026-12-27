---
name: steelstructure-dsl
description: SteelStructureSuite AI 建模 DSL（SteelStructureDSL v1.0）使用技能。当用户要求"用 DSL 建模/生成构件/批量建模/增量改图"、需要调用 SteelStructureSuite.DslCli 无头 CLI（catalog/validate/apply/diff）生成并校验 DSL JSON、或要在 AutoCAD/ZWCAD 中通过 SS_DSL_APPLY 执行 AI 生成的参数化构件（156 类）与深化节点（51 类）建模时使用。基于能力清单（capability-index）选型与参数边界生成，经工程门禁与 ≤2 轮自修复闭环保证 DSL 可执行。
---
# Skill: steelstructure-dsl

用 SteelStructureSuite 的 AI 建模 DSL（SteelStructureDSL v1.0）生成、校验、修复并执行钢结构建模任务。当用户要求"用 DSL 建模"、"AI 生成构件/节点/轴网"、"批量建模"、"改图/增量更新"时使用本 skill。

## 核心事实（先读）

- **DSL 是 JSON**（SteelStructureDSL v1.0），校验/编译全部走无头 CLI，**不需要打开 AutoCAD** 即可完成 生成→校验→自修复→出执行计划。
- **真实三维落图**必须在 AutoCAD 宿主执行 SS_DSL_APPLY（人工操作或提示用户执行）。CLI apply 只输出执行计划 JSON，不画图。
- **207 类可建模实体**：156 类参数化构件（ParametricStructureType 0..155）+ 51 类深化节点（ConnectionType 0..50），全部走与人工命令完全相同的服务层，产物与人工建模逐字段一致（可被 SS_EDIT/算量/出图/NC 导出正常处理）。
- **工程门禁是真的**：GB 50017 挠度/稳定/焊缝/构造边界（BND-*）校核，strict 模式任一 Fail 阻断。你的 DSL 参数必须在能力清单的边界范围内，否则会被拒。

## CLI（唯一入口）

发布独立单文件 exe（默认输出到仓库外 `%LOCALAPPDATA%\SteelStructureSuite\DslCli\`，不依赖目标机安装 .NET 运行时，且禁止输出到 `SteelStructureSuite\` / `skills\` / `tools\`）：

```powershell
pwsh tools/Publish-DslCli.ps1
```

查找优先级（按顺序使用第一个存在的入口）：

1. 环境变量 `STEELSUITE_DSL_CLI`（指向 `SteelStructureSuite.DslCli.exe` 绝对路径）
2. 本机默认安装位置 `%LOCALAPPDATA%\SteelStructureSuite\DslCli\SteelStructureSuite.DslCli.exe`
3. 开发者本地构建回退 `dotnet <repoRoot>\dist\DslCli\SteelStructureSuite.DslCli.dll`

| 命令 | 用途 |
|---|---|
| `--version` | 输出版本指纹、`suiteVersion`、`dslVersion`、目录数量与 `exeSha256`（可与 `resources/capability-index.json` 比对） |
| `catalog --out <dir>` | 导出能力清单 4 件套（本 skill `resources/` 里已有最新副本） |
| `validate <file> [--repair] [--out fixed.json]` | 校验；`--repair` 跑 ≤2 轮自修复闭环并把修复后 DSL 写盘 |
| `apply <file> [--out plan.json]` | 无头编译执行计划（exit 0 = 门禁通过可执行；exit 2 = 门禁拒绝） |
| `diff <old> <new>` | 字段级差分 → 增量计划（不重建未变更节点） |

## 标准工作流（必须按顺序）

1. **选型**：读 resources/capability-index.json，按用户需求找 structureType/connectionType，**只允许用清单里存在的类型**（207 类之外的类型不存在，禁止编造）
2. **取参**：同一条目的 constructionBounds 给出参数合法范围（如高炉 HeightMm ∈ [25000, 95000]），**参数必须取在范围内**；截面代号只允许用 catalog-sections.compact.json / catalog-bolts.compact.json 里存在的代号
3. **生成 DSL**：按 resources/dsl-v1.0.schema.json 结构生成；顶层必须有 dslVersion: "1.0.0"；构件用 structures（支持 options 中的对齐/柱脚 `baseType`、楼梯 `stairLayout`、支吊架 `supportRoot`/`pipeClamp`/`pipeNominalDia`/`pipeCount`/`pipeSpecsText`/`pipeSpacingsText`、管廊与分段 `rackTierCount`/`rackBaySpacingsText`/`rackBraceMode`/`zoneBaysXText`/`zoneBaysYText`）、节点用 connections（节点通过 "@struct:<id>" 引用上游构件）、轴网用 axisGrids + gridModelings、编组用 assemblyGroups；完整示例见 resources/example.dsl.json
4. **校验**：CLI validate；若有 Fail，读输出 JSON 的 nodeResults[].findings[]（含 findingId/actualValue/requiredValue），**先自行调整参数重新生成**（注意哪些失败项与截面无关，如顶部位移/锚栓抗拔依赖几何与荷载，需改 geometry/loads 而不是换截面）
5. **执行计划**：apply 通过（exit 0）后把 DSL 交给用户，提示用户在 AutoCAD 运行 SS_DSL_APPLY 选该文件落图；或 CLI apply --out plan.json 把计划交给下游工具
6. **改图**（增量）：SS_DSL_EXPORT_SELECTION（AutoCAD 里）导出现状 DSL → 修改参数 → CLI diff old new 确认变更集 → 用户在 AutoCAD 重新 SS_DSL_APPLY 走增量更新（未变更图元 Handle/XData 保持不变）

## 结果解读

- validate 输出 JSON 顶层：ok / canExecute / passCount / warningCount / failCount / irOpCount / repairConverged / repairStagnated / repairRounds / nodeResults / repairSuggestions
- canExecute=true 才可以交给 SS_DSL_APPLY；repairStagnated=true 表示剩余 Fail 无法自动修复，需人工调整（把失败项原文转述给用户）
- repairRounds[].appliedLogs 是真实修复日志（截面来自真实目录）

## 红线

- 禁止编造 structureType/connectionType/截面代号/螺栓代号
- 禁止把 constructionBounds 范围外的参数当作"能建"交付
- canExecute=false 时不得声称建模完成；如实转述 Fail 项
- DSL 覆盖**创建/批量/增量**；拾取交互类命令（线转构件、修剪、对齐等）与编辑窗口不在 DSL 范围，提示用户用对应 AutoCAD 命令
- XData/存储格式零改动是产品红线；不要建议用户改 XData 或绕过门禁

## AutoCAD 宿主命令（提示用户执行，AI 不直接调用）

- SS_DSL_APPLY：选 DSL 文件 → 门禁 → 原子事务建模
- SS_DSL_DRYRUN：只预检不画图
- SS_DSL_EXPORT_CAP：在 CAD 内导出能力清单
- SS_DSL_EXPORT_SELECTION：框选既有图元反向导出 DSL（自动 Round-Trip 自检）

