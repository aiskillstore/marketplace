# VS Code

[简体中文](vscode.zh-CN.md)

```sh
python -B "<skill directory>/scripts/open_review.py" "<Before path>" "<After path>" --viewer vscode
```

Requires VS Code 1.96 or later. On Linux, use a non-Snap build of VS Code or use Beyond Compare.

A temporary extension opens the built-in comparison views. For a single file it uses `vscode.diff`. For directories it uses `vscode.changes` to group added, deleted, and modified files in one tab.

The script checks PATH and common Windows installation locations. Use `--executable "<executable path>"` for a custom installation. On Windows, specify `Code.exe` or the actual VS Code executable. On macOS and Linux, point custom installations at the application executable.

Split layout, narrow-window layout, and trim-whitespace settings are written to the temporary workspace. The extension also applies them to existing language-specific overrides before opening the diff. For a case-only rename, the directory view shows a deletion and an addition.

Read the returned `status_file`. The `opened` status means the extension found the tab. Closing or reloading the review window cleans up the temporary workspace, extension, and status file. On Windows, the launcher also cleans up when the actual VS Code host process exits. The caller owns the two original snapshots. After reloading, use those snapshots to reopen the comparison.

When the snapshots change, return to the original tab and verify the new contents. Directory changes are collected at startup. Reopen the comparison with the same snapshots if the tab is closed or cannot load the update.

Before reporting that the review is ready, confirm that `Before` is on the left, `After` is on the right, and the file list matches the proposal. Check indentation and trailing whitespace if they changed. A change to line endings alone, such as CRLF to LF, may have no visible marker. Report any failure to open or verify the view.

[VS Code CLI](https://code.visualstudio.com/docs/configure/command-line) · [Built-in commands](https://code.visualstudio.com/api/references/commands)
