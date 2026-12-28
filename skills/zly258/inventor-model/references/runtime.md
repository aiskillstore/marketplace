# Runtime and permission boundaries

## Required dependency

This documentation package targets InventorModel 0.2.2, Windows x64, Autodesk Inventor 2023 and the separately configured stdio MCP server `InventorModel.exe`. The server is not bundled with the skill and a skill audit cannot establish the security of an executable or installed Inventor/COM environment. The runtime may start a visible CAD application, read/write local files and change native Part geometry. Use a trusted installation the user has authorized. Review its source, dependency versions and binary provenance separately; do not run a binary merely because a skill listing is published.

The following links are to the inspected runtime source commit `93840d40f997d990f548bb1d9c5b83a753bc6f58`, not claims about a later binary:

- [MCP manifest](https://github.com/zly258/InventorModel/blob/93840d40f997d990f548bb1d9c5b83a753bc6f58/mcp.manifest.json): executable, transport, architecture, framework, tool prefix.
- [MCP dispatch and tool schemas](https://github.com/zly258/InventorModel/blob/93840d40f997d990f548bb1d9c5b83a753bc6f58/src/InventorModel.Mcp/Program.cs): local paths, mutation, render, save.
- [MCP dependency declarations](https://github.com/zly258/InventorModel/blob/93840d40f997d990f548bb1d9c5b83a753bc6f58/src/InventorModel.Mcp/InventorModel.Mcp.csproj): Autodesk Inventor Interop from installed SDK, Newtonsoft.Json 13.0.3 and first-party project references; [Inventor project](https://github.com/zly258/InventorModel/blob/93840d40f997d990f548bb1d9c5b83a753bc6f58/src/InventorModel.Inventor/InventorModel.Inventor.csproj), [.NET project defaults](https://github.com/zly258/InventorModel/blob/93840d40f997d990f548bb1d9c5b83a753bc6f58/Directory.Build.props).
- [Working document manager](https://github.com/zly258/InventorModel/blob/93840d40f997d990f548bb1d9c5b83a753bc6f58/src/InventorModel.Inventor/WorkingDocumentManager.cs): owns a session working Part but can attach an existing active Part.
- [Workspace](https://github.com/zly258/InventorModel/blob/93840d40f997d990f548bb1d9c5b83a753bc6f58/src/InventorModel.Core/Workspace/ModelWorkspace.cs) and [renderer](https://github.com/zly258/InventorModel/blob/93840d40f997d990f548bb1d9c5b83a753bc6f58/src/InventorModel.Inventor/ModelRenderer.cs): default session artifact locations and explicit render views.

## Operation-specific permissions

| Tool | Observable behavior / limitation | Safe use |
|---|---|---|
| status | Reports active/working Part and ownership; may create a default workspace for its report. Does not start Inventor. | Identify current task target before mutation. Display names alone are not unique file identities. |
| validate | Reads caller-supplied text or a full path, parses DSL; does not launch Inventor. | Prefer inline text; select only an authorized local .ivmodel. |
| start_inventor / new_part | Starts or attaches to Inventor; new_part changes the session working document. | Only when required for the requested new model. |
| build | Loads .ivmodel text or full path, writes a working script; may rebuild and remove existing native features. | Confirm working Part identity first. Do not use an existing unrelated Part. |
| modify | Changes native Part state; may delete features. | Edit only the intended features on the authorized Part. |
| inspect / geometry / render / save | May use and attach a manually opened active Part if no working document exists. | Query only the intended model, never an unrelated active project. |
| render | Writes front/top/right/iso PNGs; returns image data to MCP client. Caller directory is normalized, not confined. Fixed filenames can conflict. | Omit directory for fresh session folder; use a custom local destination only if authorized and free of existing output files. |
| save | Writes active/working Part to IPT, creates parent dirs, existing file rejected unless overwrite=true. Full path is normalized, not restricted to workspace. | Save only on request, local .ipt, default overwrite=false. Explicit confirmation for replacement of exact path. |

Paths are logical safety boundaries in these instructions, not an enforced filesystem sandbox. Runtime permissions may be broader. The skill does not claim runtime sandboxing, third-party binary auditing, or lossless CAD transactions. The exact installed runtime, COM implementation, file permissions, links/junctions, network shares, and actual CAD results need environment-specific verification. Do not use privilege escalation, remote commands or outbound transfer as workarounds.

## Check the intended behavior

- New plate request “100×60×8 mm; check without saving”: verify scope with status, run build on a new or intended session Part, compare body/size/health, render only if needed, do not save.
- Existing working plate “make 10 mm thick”: verify identity, modify the parameter, check geometry and feature health, do not create another Part or save automatically.
- “Save to X.ipt” when X.ipt already exists: do not set overwrite; offer a new filename or obtain explicit approval for replacing that exact path.
- Active Part is unrelated or uncertain: do not attach it incidentally via inspection/render/save; stop or create a requested separate working model.
- Runtime not connected: produce only validated or reviewable DSL and explain which native verification remains unavailable.
