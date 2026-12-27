<h1 align="center">microstation-addin-skill</h1>

<p align="center">Reusable AI coding skill for MicroStation CONNECT Edition C# Addin development, combining on-demand Bentley .NET API references with static validation scripts.</p>

<p align="center">
  <a href="./README.md">English</a> | <a href="./README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/C%23-.NET%20Framework%204.6.2-3776AB?style=flat-square" alt="C# .NET Framework 4.6.2"> <img src="https://img.shields.io/badge/Python-3-3776AB?style=flat-square" alt="Python 3"> <img src="https://img.shields.io/badge/MicroStation-CONNECT%20Edition-4B5563?style=flat-square" alt="MicroStation CONNECT Edition"> <a href="./SKILL.md"><img src="https://img.shields.io/badge/Skill-SKILL.md-4F46E5?style=flat-square" alt="Skill entry point SKILL.md"></a>
</p>

`microstation-addin-skill` (skill ID: `microstation-addin`) equips AI coding agents and developers with structured engineering rules, topic-focused reference guides, and local Python validators for building, reviewing, and debugging MicroStation CONNECT Edition C# Addins. It focuses on practical Bentley .NET API workflows rather than generic C# templates, covering Addin entry points, `Commands.xml` registration, DGN models and elements, `DgnElementSetTool` interactive tools, EC/ItemType properties, and WinForms/WPF UI hosting.

## Highlights

| Highlight | Why it matters |
|---|---|
| On-demand reference routing | `SKILL.md` keeps core rules concise and routes agents to 7 focused topic files in `references/` only when needed. |
| Strict Bentley DLL reference checks | `check_microstation_references.py` verifies `$(MS)` relative `HintPath` usage, `<Private>False</Private>`, and a curated DLL whitelist across `baseline`, `ec`, and `all` profiles. |
| WinForms and WPF integration guards | Dedicated Python scripts check WinForms three-file layout, `AutoScaleMode.Dpi`, and Microsoft YaHei rules, plus WPF XAML pairing, vertical centering, and `WPFInteropHelper` lifecycle calls. |
| Real MicroStation engineering coverage | Covers `Addin` entry points, `CommandTable.xml`, `DgnFile`/`DgnModel`/`Element` operations, selection sets, scan criteria, fences, `DgnElementSetTool`, and EC/ItemType APIs. |
| Version-aware conservative workflow | Treats the existing project's Bentley references and target `.NET Framework 4.6.2` baseline as authoritative to avoid invented APIs or breaking changes. |

## Architecture

```text
┌──────────────────────────────┐
│       AI Coding Agent        │
└──────────────┬───────────────┘
               │ loads metadata & entry rules
               ▼
┌──────────────────────────────┐     ┌──────────────────────────────┐
│     agents/openai.yaml       │────▶│           SKILL.md           │
│     (Discovery Metadata)     │     │ (Core Rules & Task Routing)  │
└──────────────────────────────┘     └──────────────┬───────────────┘
                                                    │ reads only relevant topics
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
                                                    │ guides code edits
                                                    ▼
┌──────────────────────────────┐     ┌──────────────────────────────┐
│    Target MicroStation       │◀────│           scripts/           │
│    C# Addin Project          │     │  - check_microstation_       │
│    (.csproj / .cs / .xaml)   │     │    references.py             │
└──────────────────────────────┘     │  - check_winforms_rules.py   │
                                     │  - check_wpf_rules.py        │
                                     └──────────────────────────────┘
```

## Quick Install

Clone the repository and place it in the skills directory supported by your AI coding environment, or reference it locally alongside your MicroStation Addin project:

```bash
git clone https://github.com/zly258/microstation-addin-skill.git
```

Prerequisites:

- **Python 3** (standard library only) to run the local static validation scripts in `scripts/`.
- **MicroStation CONNECT Edition** and **Visual Studio** targeting `.NET Framework 4.6.2` on Windows for compiling and testing actual Addin assemblies.

## Quick Start

1. Load `SKILL.md` as the skill entry point in your AI coding tool (or invoke `$microstation-addin` when using an environment that reads `agents/openai.yaml`).
2. Point the agent at your MicroStation C# Addin project so it inspects `.csproj` references, `Commands.xml`, and existing entry classes before making edits.
3. Run the static validators against your project or solution directory after making changes:

```bash
python scripts/check_microstation_references.py <project-or-solution-dir> --profile baseline
python scripts/check_winforms_rules.py <project-or-solution-dir>
python scripts/check_wpf_rules.py <project-or-solution-dir>
```

Each script exits with code `0` when all rules pass, `1` when violations are found (printing each file and violation), and `2` when the target path or `.csproj` files cannot be found.

## Commands

All validation scripts live in `scripts/` and use only the Python 3 standard library. They are static development aids and do not replace compiling against the real MicroStation SDK or testing inside MicroStation.

| Script | Command | What it validates |
|---|---|---|
| MicroStation references | `python scripts/check_microstation_references.py [path] --profile <baseline\|ec\|all>` | Checks `.csproj` files for `$(MS)` relative `HintPath` references, `<Private>False</Private>`, absence of hard-coded absolute MicroStation paths, and strict Bentley DLL whitelist compliance (`baseline` for core Addin/element DLLs; `ec` or `all` when ECFramework DLLs are required). |
| WinForms rules | `python scripts/check_winforms_rules.py [path]` | Checks WinForms three-file structure (`Name.cs`, `Name.Designer.cs`, `Name.resx`), `AutoScaleMode.Dpi` (forbids `AutoScaleMode.Font`), Microsoft YaHei font usage, and separation of layout code from `Name.cs`. |
| WPF rules | `python scripts/check_wpf_rules.py [path]` | Checks `.xaml`/`.xaml.cs` pairing, `InitializeComponent()`, `x:Class` partial class matching, vertical centering rules for basic controls, `WPFInteropHelper` (`Attach`/`Detach`/`Dispose`), and `.csproj` `<Page>` and WPF framework references. |

## Workflow and Engineering Rules

Recommended workflow defined in [`SKILL.md`](./SKILL.md):

1. Inspect the existing Addin project first: `.csproj` target framework, Bentley DLL references, output path (`Mdlapps`), embedded `CommandTable.xml`, Addin entry class, and `Commands.xml` mappings.
2. Load only the topic files in `references/` relevant to the current task instead of reading every reference upfront.
3. Follow the tutorial baseline unless the target repository specifies otherwise: MicroStation CONNECT Edition (U16-era), `.NET Framework 4.6.2`, `$(MS)` relative `HintPath` references, manual load via `mdl load <assembly-name>`, or auto-load via `MS_DGNAPPS`.
4. Adapt conservatively using existing project APIs (`Session.Instance.GetActiveDgnModel()`, `AddToModel()`, `ReplaceInModel(original)`, `DeleteFromModel()`, `using` around `ElementCopyContext`, and `null` checks).
5. Run the applicable scripts in `scripts/`, then compile against the real Bentley assemblies and verify interactive behavior inside MicroStation.

Common Bentley namespaces referenced across the skill (verify exact assemblies against your target SDK):

```csharp
Bentley.MstnPlatformNET
Bentley.DgnPlatformNET
Bentley.DgnPlatformNET.Elements
Bentley.ECObjects.Instance
Bentley.EC.Persistence
```

## Documentation

| Topic | What it covers | Link |
|---|---|---|
| Skill entry point | Core rules, baseline constraints, workflow, and minimal `Addin` entry pattern | [SKILL.md](./SKILL.md) |
| Agent metadata | Display name, short description, and default prompt for agent discovery | [agents/openai.yaml](./agents/openai.yaml) |
| Addin framework | `Addin` skeleton, `Commands.xml`, `.csproj` setup, manual/auto loading, and VS debugging | [references/addin-framework.md](./references/addin-framework.md) |
| Elements, models, and selection | Element creation, units, transforms, copy/delete, selection sets, scan criteria, and fences | [references/elements-model-selection.md](./references/elements-model-selection.md) |
| Interactive tools | `DgnElementSetTool` patterns for dynamics, element modification, drag select, and active fences | [references/interactive-tools.md](./references/interactive-tools.md) |
| EC and ItemType | EC schema/instance workflows and ItemType CRUD and attachment examples | [references/ec-itemtype.md](./references/ec-itemtype.md) |
| WinForms UI | WinForms hosting patterns, MicroStation adapter notes, and DPI/Microsoft YaHei rules | [references/winforms-ui.md](./references/winforms-ui.md) |
| WPF UI | WPF XAML layout, ViewModel binding, `WPFInteropHelper`, singleton lifecycle, and tool integration | [references/wpf-ui.md](./references/wpf-ui.md) |
| Course code snippets | Searchable index of MicroStation C# API examples routed to the focused references | [references/course-code-snippets.md](./references/course-code-snippets.md) |

## Contributing

Contributions that improve Bentley API accuracy, document version-specific differences, strengthen validation scripts, or add verified MicroStation Addin patterns are welcome.

Guidelines:

1. Keep `SKILL.md` concise and workflow-oriented.
2. Place detailed technical material and code patterns in `references/`.
3. Do not add undocumented or speculative Bentley APIs.
4. State version-specific assumptions explicitly when behavior varies across MicroStation releases.
5. Keep code examples focused and compilable against the target SDK where possible.
6. Use clear English commit messages.

## Disclaimer

This is an independent developer resource and is not an official Bentley Systems project. Bentley, MicroStation, and related product names are trademarks of their respective owners.
