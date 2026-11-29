const fs = require("node:fs");
const path = require("node:path");
const vscode = require("vscode");

/**
 * 将审阅设置写到已有覆盖的语言作用域，优先于用户的同语言设置
 */
async function applyLanguageSettings() {
  const configuration = vscode.workspace.getConfiguration("diffEditor");
  for (const key of ["renderSideBySide", "useInlineViewWhenSpaceIsLimited", "ignoreTrimWhitespace"]) {
    const setting = configuration.inspect(key);
    for (const languageId of setting.languageIds ?? []) {
      const scoped = vscode.workspace.getConfiguration("diffEditor", { languageId });
      if (scoped.get(key) !== setting.workspaceValue) {
        await scoped.update(key, setting.workspaceValue, vscode.ConfigurationTarget.Workspace, true);
      }
    }
  }
}

/**
 * VS Code 启动后打开本次单文件或目录 Diff
 */
async function activate() {
  const resultPath = path.join(__dirname, "result.json");
  try {
    const { directory, pairs, title: reviewTitle } = JSON.parse(fs.readFileSync(path.join(__dirname, "review.json"), "utf8"));
    await applyLanguageSettings();

    // 单文件保留原生 Diff，目录用 Changes 编辑器表示缺少一侧的文件。
    const title = (reviewTitle || (directory ? "Diff 审阅" : path.basename(pairs[0][1]))) + "（Before ↔ After）";
    if (directory) {
      const resources = pairs.map(([before, proposed]) => [
        vscode.Uri.file(proposed || before),
        before ? vscode.Uri.file(before) : undefined,
        proposed ? vscode.Uri.file(proposed) : undefined,
      ]);
      await vscode.commands.executeCommand("vscode.changes", title, resources);
    } else {
      const [before, proposed] = pairs[0];
      await vscode.commands.executeCommand("vscode.diff", vscode.Uri.file(before), vscode.Uri.file(proposed), title);
    }

    // 等实际标签页打开，再报告显示结果。
    // 标签页 API 只枚举两侧都有文件的对比。新增和删除仍在原生编辑器中显示。
    const expectedPaired = pairs.filter(([before, proposed]) => before && proposed).length;
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
      const paired = tab?.input?.textDiffs?.length;
      const opened = (
        directory
          ? tab?.label.startsWith(title) && (paired === undefined || paired === expectedPaired)
          : tab?.label === title
      );
      if (opened) {
        fs.writeFileSync(resultPath, JSON.stringify({
          status: "opened", title: tab.label, requested: pairs.length, paired,
          host_pid: process.platform === "win32" ? process.ppid : undefined,
        }));
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error("The native Diff tab could not be verified.");
  } catch (error) {
    fs.writeFileSync(resultPath, JSON.stringify({ status: "error", message: String(error) }));
  }
}

module.exports = { activate };
