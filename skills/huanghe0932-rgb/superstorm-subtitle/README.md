# Superstorm Subtitle

[Download v0.1.0](https://github.com/huanghe0932-rgb/superstorm-subtitle/releases/tag/v0.1.0) · [Optional MCP / 可选 MCP](MCP.md) · [Codex skill](SKILL.md) · [MIT](LICENSE)

**0.1.0 · Offline LRC / SRT cleanup · Python 3.11+ · Standard library**

Turn timed text into a new UTF-8 SRT. Merge bilingual lines that start together, remove repeats and clip captions to the length of an edit. All files stay on your computer.

**[中文快速开始](#中文快速开始)** · [Chinese LRC](examples/harbor.zh.lrc) + [English SRT](examples/harbor.en.srt) → [Bilingual result](examples/harbor.dual.srt)

![The first two cues from Harbor Walk. The overlapping English line is shortened by 200 ms.](examples/timeline.svg)

**Try the 11-second example.** The first English line ends at 4.200 s but the next starts at 4.000 s. The output ends the first cue at 4.000 s, keeps both languages and removes one duplicate line. If two speakers overlap intentionally, review that cut. [Share a minimal timing example](https://github.com/huanghe0932-rgb/superstorm-subtitle/issues/new?template=bug.md).

## Quick start

Extract the folder. On Windows with Python and Tk installed, double-click **Start.cmd**. Elsewhere run `python app.py` with Tk available. The desktop interface uses Chinese. Select **载入示例** to preview the harbor walk example. It combines three bilingual captions, drops a repeated line, and trims a 200 ms overlap. Choose **另存为 SRT** and enter a new filename.

For your own project, click **选择文件** in the first row, optionally load a second aligned track, then **更新预览**. Look at the timing, warnings and line breaks before saving. No video files are required.

## Command line

Run in the extracted folder. On Windows, replace `python` with `py -3` if needed. No package install or Tk needed for the CLI.

```sh
python superstorm_subtitle.py examples/harbor.zh.lrc examples/harbor.en.srt -o walk.srt
python superstorm_subtitle.py examples/harbor.zh.lrc --shift-ms -250 --duration-ms 8500 --strict -o short.srt
python -m unittest -v
```

- Positive `--shift-ms` delays all cues. Negative values advance them. For LRC, the last file-wide `[offset:…]` in milliseconds is added first.
- `--duration-ms` cuts the shifted timeline at the specified video length. Content before time zero is clipped. Empty output is rejected.
- `--tail-ms` controls the last LRC cue length, default 3000 ms. A blank timed LRC line ends the previous cue.
- `--strict` blocks saving if there are parsing warnings. Normal mode prints line numbers and keeps usable cues. CLI exits with 0 on success and 2 on input or output errors. Existing files are never replaced.

## Python

Place `superstorm_subtitle.py` next to your script or on the Python import path.

```python
from superstorm_subtitle import convert, save

track = convert(["examples/harbor.zh.lrc", "examples/harbor.en.srt"], shift_ms=120)
if track.warnings:
    print(*track.warnings, sep="\n")
else:
    save(track, "delayed.srt")
```

## Timing rules

- Inputs may use UTF-8, UTF-16 or GB18030. Detection without a byte-order mark is heuristic. If characters look wrong, re-save the source as UTF-8.
- File order sets the top-to-bottom line order. Only exact start matches merge. Distinct text lines at that time share the latest end. Overlaps are shortened at the next cue. This can cut concurrent dialogue or create a very short cue if track offsets differ. Use aligned tracks and inspect the result.
- No translation, audio recognition, automatic drift correction, word-by-word karaoke or editing-project integration. The preview shows SRT text, including markup, without rendering its styling. Import the SRT using your editor's subtitle import feature. Direct Jianying or CapCut compatibility has not been tested.

## 中文快速开始

解压后在装有 Python 3.11 及以上版本和 Tk 的 Windows 电脑上双击 **Start.cmd**。其他系统可运行 `python app.py`。命令行和 Python 库只需标准库，无需 Tk。

1. 点「载入示例」体验港口散步解说。中文 LRC 与英文 SRT 合成 3 段双语字幕，删除 1 行重复文字，截短 1 处 200 毫秒的重叠。
2. 换成自己的字幕时，第一行选主字幕，第二行可选已对齐的译文。只要一份时记得清除第二行示例。
3. 偏移填毫秒，正值延后，负值提前。片长留空则保留全部，填 8500 会在移动后的第 8.5 秒截断。LRC 末句默认保留 3 秒，空时间行可让前句提前结束。
4. 点「更新预览」，核对警告行号、字幕长度和换行。点「另存为 SRT」并选新文件名。程序拒绝覆盖任何已有文件。
5. 在剪辑软件中尝试导入 SRT，再检查首尾同步。尚未在剪映或 CapCut 实测导入。

仅合并起点完全一致的行，按文件选择顺序排列，同起点重复行只保留一次。结束时间取同起点中最晚的一个，最多到下一句开始。遇到多人同时说话或两轨时间不同步时，前句可能变短。请先检查时间轴。本工具不做翻译、语音识别或自动纠正两轨漂移。

支持 UTF-8、UTF-16、GB18030。编码自动判断存在局限，乱码时请先另存为 UTF-8。命令行可加 `--strict`，发现格式警告时不写文件。

For layered artwork with editable type, see [Superstorm PSD](https://github.com/huanghe0932-rgb/superstorm-psd). Both projects were developed with Codex assistance.
