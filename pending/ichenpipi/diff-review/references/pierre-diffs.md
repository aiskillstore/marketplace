# Pierre Diffs

[简体中文](pierre-diffs.zh-CN.md)

Requires Git, npm, and Node.js 22 or later. Run this command from the skill directory when the dependencies are missing or after updating the skill.

```sh
npm ci --ignore-scripts --prefix assets/pierre-diffs
```

```sh
python -B scripts/open_review.py "<Before path>" "<After path>" --viewer pierre-diffs --language en
```

Use `--language en` for English or `--language zh-CN` for simplified Chinese. Choose the language that matches the conversation. The report defaults to English. You can switch languages in the settings menu.

For remote review, send the HTML file with the applicable third-party notices. The HTML contains the viewer and patch and opens offline in a phone or desktop browser.

Offline reports display Ada, Gnuplot, Nginx, Org, Racket, APL, DAX, Dream Maker, and Tcl as plain text. The report keeps the diff markers and the available full-file context for these files.

The skill includes [third-party notices and MPL-licensed grammar sources](../assets/pierre-diffs/licenses/README.md) for grammars such as HCL and Terraform. If you share a report that embeds these grammars, tell recipients how to obtain the corresponding source files.

By default, the generator starts with the smallest packed files and adds up to 1 MiB of full-file context, within a 4 MiB total budget. If the report already reaches 4 MiB before adding full-file context, it keeps the entire diff with its usual context. Use `--include-full-files` to embed all changed text files in full or `--diff-only` to keep the diff and its usual context.

The script asks the default browser to open the report. The sidebar shows the changed files. Use search to find a file or filter by additions, modifications, deletions, and renames. Alt-click a status to show that status alone. Search and filters affect the file tree. Select a file to jump to its diff. The current file header stays visible while you scroll.

- On desktop, drag the right edge of the file tree to resize it. Use Tab to focus the divider and the arrow keys to adjust it.
- Use the layout control at the top to switch between split and unified views.
- Select **Show full file** on a file header to expand its embedded context. Select it again to return to the diff.
- Use the arrow next to a file heading to collapse or expand that file. Use the top controls to collapse or expand files together.
- The theme menu offers automatic, light, and dark modes. The light and dark submenus offer palettes. Reset restores `pierre-light` and `pierre-dark`.
- Use settings to adjust the background, line numbers, font size, wrapping, change markers, inline highlighting, and language.
- In the diff, hold Ctrl while scrolling or use Ctrl with plus or minus to zoom. You can use the plus key on the numeric keypad or the key that shares the equals sign. On macOS, you can also use Command.
- Pass `--original-path` to enable copying original absolute paths. For a directory review, the report joins each relative diff path to the supplied original directory. Renames use the new name and deletions use the original name. The report contains the supplied local path.
- Drag to select and copy code, including unchanged lines. Click a line number to select one line. Drag across line numbers or hold Shift and click to select a range.
- The lower-left summary shows changed files, additions, deletions, and unified diff lines including context. Click its heading to show or hide the counts.

On a phone, the report opens in unified view. Use the top control to switch layouts. Open the file tree from its icon. The file panel initially collapses the summary. Selecting a file closes the panel and jumps to that diff.

Verify the changes, including whitespace and both spellings of renamed files. The script returns the report path. If it returns `generated`, the HTML is ready to share or open manually. Verify the report in a browser before reporting that it is open.

When the proposal changes, generate a new report from the same two snapshot paths and open the new HTML file. The old report still shows the patch it was generated with.

The toolbar uses Pierre Icons 0.9.0. Menu styles and color rules are adapted from the [DiffsHub source](https://github.com/pierrecomputer/pierre/tree/e03a4b80b5df6fcb3b7666809d7840bd40e6083a/apps/diffshub) under the [Apache 2.0 license](../assets/pierre-diffs/LICENSE-pierre.txt). The report embeds the Geist 1.9.2 fonts under the [SIL Open Font License](../assets/pierre-diffs/LICENSE-geist.txt). Code uses local Berkeley Mono when available and Geist Mono otherwise.

[Pierre Diffs](https://diffs.com/docs) · [Pierre Trees](https://trees.software/docs)
