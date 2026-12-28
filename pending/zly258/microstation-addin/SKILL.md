---
name: microstation-addin
description: Develop and review MicroStation CONNECT Edition C# add-ins, including Bentley API references, Commands.xml key-ins, DGN operations, interactive tools, ItemType and WinForms/WPF integration. Use local static validators for supported project files; compiling or testing native add-ins requires a trusted compatible Windows MicroStation SDK.
metadata:
  version: "1.0.0"
license: MIT
---

# MicroStation Addin

## Core Rules

Use the local course references first. Do not invent MicroStation API names when an example exists in the focused references or is indexed by `references/course-code-snippets.md`.

Target the tutorial baseline unless the user's repo proves otherwise:

- MicroStation CONNECT Edition U16-era C# Addin.
- `.NET Framework 4.6.2`.
- Build/debug in an ordinary non-administrator session, with DLL output in a user-writable project build folder. `Mdlapps` is an optional deployment location, not the required build output. Protected installation folders and machine-wide configuration require separate user-authorized deployment after reviewing the exact trusted artifact and destination.
- Inspect project/solution files, imported build targets, pre/post-build steps and dependencies before executing a build from untrusted source. Static checkers only read source; they do not execute project build commands.
- Reference MicroStation/Bentley DLLs through `$(MS)` plus relative `HintPath`; do not hard-code absolute DLL paths in `<Reference>`.
- Treat DLL references as a strict whitelist from `references/addin-framework.md`; never invent DLL names from namespaces, classes, examples, or error messages.
- Command XML embedded as `CommandTable.xml`.
- First manually load the exact trusted assembly into a disposable DGN/model under a normal user account. Only enable persistent `MS_DGNAPPS` for explicitly authorized deployment after verifying the DLL and configuration scope; preserve other entries.
- For DGN/EC mutations, confirm the intended file, model, element(s), library/type/property identity and user approval immediately before modifying or deleting. A reference attachment or unrelated active model may not be the intended target. Test on a copy; preview exact targets and refuse stale, absent, ambiguous or fixed placeholder IDs. Do not perform model-wide deletes or schema changes automatically.

For WinForms in a MicroStation Addin, enforce both requirements:

- Use the standard three-file WinForms structure for every form/user control: `Name.cs`, `Name.Designer.cs`, and `Name.resx`.
- Keep layout/control creation in `Name.Designer.cs`; keep constructors, events, commands, and business logic in `Name.cs`; keep resources in `Name.resx`.
- Set every form/user-control designer to `AutoScaleMode = System.Windows.Forms.AutoScaleMode.Dpi`.
- Set UI fonts to Microsoft YaHei: `new System.Drawing.Font("Microsoft YaHei", ...)`.

For WPF in a MicroStation Addin, keep layout in `.xaml`, logic in `.xaml.cs`, bind state through a ViewModel, vertically center content for all basic controls, and attach/detach the window with `Bentley.MstnPlatformNET.WPF.WPFInteropHelper` when the existing project supports it.

Run each validator against only the intended local project directory (or a specific .csproj for reference checking). Do not scan drive roots, home directories or follow links to unrelated files. The checkers report violations but do not prove SDK compatibility or authorize changes.

Before finalizing WinForms work, run `scripts/check_winforms_rules.py <project-or-solution-dir>` and fix any reported file.

Before finalizing WPF work, run `scripts/check_wpf_rules.py <project-or-solution-dir>` and fix any reported file.

Before finalizing `.csproj` reference work, run `scripts/check_microstation_references.py <project-or-solution-dir> --profile baseline`; use `--profile ec` when EC/ItemType APIs are used and `--profile all` for full course-template coverage.

## Reference Routing

Read only the relevant reference file(s):

- `references/addin-framework.md`: Addin skeleton, `Commands.xml`, `.csproj`, manual load, auto-load, and Visual Studio debugging.
- `references/elements-model-selection.md`: element creation, units, transforms, copy/delete, model/file operations, selection sets, scan criteria, and fences.
- `references/interactive-tools.md`: `DgnElementSetTool` patterns for dynamic drawing, element modification, drag select, and active fences.
- `references/ec-itemtype.md`: EC schema/instance flow and ItemType create/read/update/delete/attach examples.
- `references/winforms-ui.md`: WinForms patterns, MicroStation adapter/preview notes, and mandatory DPI/Microsoft YaHei UI rules.
- `references/wpf-ui.md`: WPF window patterns based on `PlaceSupportWindow` and `PlaceCustomSupportTool`: XAML layout, ViewModel binding, `WPFInteropHelper`, singleton window lifecycle, and DgnElementSetTool integration.
- `references/course-code-snippets.md`: searchable catalog of the course example groups and their routing to the focused references. Use it to locate the right API/topic before writing large code.

## Workflow

1. Inspect the existing project before editing:
   - `.csproj` target framework, references, output path, embedded resources.
   - Addin entry class and constructor signature.
   - `Commands.xml` key-in/function mappings.
   - Existing namespaces and helper classes.
2. Choose the closest course pattern:
   - Search `course-code-snippets.md` and the routed focused reference by API or task name, e.g. `LineElement`, `DTransform3d`, `SelectionSetManager`, `ScanCriteria`, `FenceManager`, `DgnElementSetTool`, `ItemTypeLibrary`, `DgnECManager`, `AutoScaleMode`.
3. Adapt conservatively:
   - Keep `Session.Instance.GetActiveDgnModel()`, `GetActiveDgnFile()`, and `GetActiveDgnModelRef()` patterns consistent with the verified reference.
   - Use `AddToModel()` for authorized new elements, `ReplaceInModel(original)` for authorized edits and `DeleteFromModel()` only after exact target identification and explicit confirmation. Do not use fixed deletion targets from examples.
   - Wrap `ElementCopyContext` in `using`.
   - Check for `null` when reading elements, ItemTypes, EC instances, and file/model objects.
4. Validate:
   - For C# compile work, build a trusted solution/project in a normal user session if the requested work requires compiling and MicroStation SDK references resolve locally.
   - For project references, run `scripts/check_microstation_references.py`.
   - For WinForms, run `scripts/check_winforms_rules.py`.
   - For WPF, run `scripts/check_wpf_rules.py`.
   - For command changes, verify `Commands.xml` is embedded with logical name `CommandTable.xml`.

## Minimal Addin Pattern

Use this only when the repo does not already have an entry class. The tutorial states the required Addin entry conditions: derive from `Bentley.MstnPlatformNET.Addin`, provide the single `IntPtr` MDL descriptor constructor, and override `Run()`.

```csharp
using System;
using System.Windows.Forms;
using Bentley.MstnPlatformNET;

namespace MyMicroStationAddin
{
    public sealed class MyAddin : Addin
    {
        private static MyAddin s_instance;

        public static MyAddin Instance => s_instance;

        public MyAddin(IntPtr mdlDesc) : base(mdlDesc)
        {
            s_instance = this;
        }

        protected override int Run(string[] commandLine)
        {
            return 0;
        }

        public static void HelloWorld(string unparsed)
        {
            MessageBox.Show("Hello World!");
        }
    }
}
```

Command handlers used from `Commands.xml` should be `public static void MethodName(string unparsed)` unless the existing project uses a different verified pattern.
