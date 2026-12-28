# Batch Execution, Multi-File DWG & Analysis

## 1. Single-Drawing Transactional Batch (`cad_batch_execute`)

- Prefer `cad_batch_execute` whenever performing 3+ drawing steps (layer setup + geometry + copies/arrays + fillet/chamfer + chain/angular dimensions) in one turn.
- Arguments: `operations: [{ "tool": "cad_...", "arguments": { ... } }, ...]`, `stop_on_error: true` (default).
- Runs sequentially inside ONE active AutoCAD transaction; returns per-step `{ index, tool, ok, result }`. Never call `cad_batch_execute` recursively inside `operations`. Do not nest saves, exports, background tools or native queued commands. Do not assume a failed step reverses disk effects.

## 2. Multi-File Offline Batch Tools (Side Database)

Operate only on the explicit approved list of closed `.dwg` files. Side-database writes are not part of drawing undo. Preview and report precise files/matches, then run the approved writes with backups enabled.
- `cad_batch_summary` — sheet statistics across files.
- `cad_batch_read_texts` / `cad_batch_replace_texts` — read or replace text strings (`dryRun: true` default; pass false only to apply).
- `cad_batch_set_layer_states` — turn layers on/off/frozen/locked across files.
- `cad_batch_export_dxf` / `cad_batch_export_pdf` — batch conversion to an approved output directory. Existing files require explicit approval and `overwrite: true`.
- `cad_compare_drawings` — diff entities and text changes between two DWG files.

## 3. Measurement, Analysis & Office Data

- Geometry measurements: `cad_measure_area`, `cad_measure_length`, `cad_layer_isolate`, `cad_export_dxf`.
- External data: `cad_excel_list_sheets`, `cad_excel_read_sheet`, `cad_excel_write_data`, `cad_excel_export_table`, `cad_pdf_get_info`, `cad_pdf_read_text`, `cad_pdf_merge`, `cad_pdf_split`.

Office/PDF tools are scoped to workspace roots. For Excel use a new output path, or explicitly approved `overwrite: true` (replace workbook) / `update_existing: true` (update sheet). PDF merging/splitting must use a destination distinct from every input.
