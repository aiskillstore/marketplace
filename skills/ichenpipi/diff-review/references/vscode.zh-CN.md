# VS Code

[English](vscode.md)

```powershell
python -B "<技能目录>/scripts/open_review.py" "<Before 路径>" "<After 路径>" --viewer vscode
```

VS Code 审阅要求 1.96 或更高版本。Linux Snap 版不支持单文件和目录审阅。Linux 可使用非 Snap 版 VS Code 或 Beyond Compare。

临时扩展使用内置命令打开对比。单文件使用 `vscode.diff`。目录使用 `vscode.changes`，把新增、删除和修改集中显示在一个标签页。

脚本从 PATH 和 Windows 常见安装位置查找 VS Code。自定义安装可传 `--executable "<可执行文件路径>"`。Windows 上指定 `Code.exe` 或实际的 VS Code 可执行文件。macOS 或 Linux 若使用自定义启动脚本，请将该参数指向 VS Code 应用本体。

双栏、窄窗口布局和行首尾空白设置仅写入临时工作区。扩展打开 Diff 前，在已有覆盖的语言作用域应用同样的设置。仅更改文件名大小写时，目录对比会将原路径显示为删除，将新路径显示为新增。

先读取脚本返回的 `status_file`。其中的 `opened` 表示扩展看到了对应的标签页。关闭或重载审阅窗口时，脚本会自动回收本次启动目录，包括临时工作区、扩展和状态文件。Windows 上，审阅打开后实际承载窗口的 VS Code 主进程退出也会触发回收。两份审阅快照由创建方管理。重载后如需继续审阅，请用原来的两份快照重新打开对比。

更新快照后，先回到已有的 Diff 标签页并核对当前内容。目录审阅的变更清单在启动时生成。清单变化或原标签页仍显示旧内容时，用同一对快照重新打开。

报告审阅已就绪前，确认左侧为 `Before`、右侧为 `After`，文件列表与提案一致。提案涉及缩进或行尾空格时，确认相应变更已显示。窗口打不开或显示与提案不符时，说明实际情况。

仅行结束符不同的文件（例如 CRLF 改为 LF）可能没有可见的差异标记。

[VS Code CLI](https://code.visualstudio.com/docs/configure/command-line) · [内置命令](https://code.visualstudio.com/api/references/commands)
