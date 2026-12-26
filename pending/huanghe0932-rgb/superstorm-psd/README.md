# Superstorm PSD

[Download v0.1.0](https://github.com/huanghe0932-rgb/superstorm-psd/releases/tag/v0.1.0) · [Editable sample PSD](https://github.com/huanghe0932-rgb/superstorm-psd/releases/download/v0.1.0/tide.psd) · [MCP](MCP.md) · [Codex skill](SKILL.md) · [MIT](LICENSE)

Build layered PSDs locally from a JSON layout. Change a title, swap a photo or export a series in one batch. The text stays in native type layers, with an accompanying PNG for quick review.

用一份 JSON 模板批量替换文案、颜色和图片，导出分层 PSD 和配套 PNG。文字保留为原生文字层，图片和色块各自独立。生成过程在本机完成，无需启动 Photoshop。

| [TIDE · 01](demo/print.json) | [ECHO · 02](demo/editions.json) |
| --- | --- |
| ![TIDE, the first edition](demo/tide.png) | ![ECHO, the second edition](demo/echo.png) |

**Try a real edit.** Open the sample PSD, select the Title layer, type WAVE, save a copy and reopen it. This worked in Photoshop 2024 on Windows with Arial installed. The sample has 12 layers, including five native type layers. [Tell us how it opens in your editor](https://github.com/huanghe0932-rgb/superstorm-psd/issues/new?template=bug.md).

下载上面的 PSD 示例，选中 Title 文字层，把 TIDE 改成 WAVE，另存副本再打开。已在 Windows 的 Photoshop 2024 中实测。两张图共用一份模板，只改标题和期号。

## First export · 首次导出

Use Python 3.11 x64 on Windows. From this folder, run these commands once. The desktop interface requires Tk. The CLI works without it.

建议使用 Windows 64 位 Python 3.11。在解压后的目录执行以下命令。安装依赖后，可双击 `Start.cmd`。在桌面窗口中修改示例文案，选择「导出」，保存到新文件名。

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\Start.cmd
```

## Command line · 命令行

Use the environment's Python. The CLI prints a JSON report. The batch example generates two PSD and PNG pairs. Use fresh output names when running again.

以下命令使用虚拟环境中的 Python。单张导出后可核对画布、图层名称和文字。批量示例会生成两组作品。已有 PSD 或 PNG 时程序会拒绝覆盖。

```powershell
$python = ".\.venv\Scripts\python.exe"
& $python superstorm_psd.py batch demo/print.json demo/editions.json out/harbor
& $python superstorm_psd.py build examples/card.json out/card.psd --set "title=Ink Studio"
& $python superstorm_psd.py inspect out/card.psd
& $python superstorm_psd.py batch examples/card.json examples/jobs.json out/series
& $python -m unittest -v test_superstorm_psd
```

## Templates · 自定义模板

Start with [card.json](examples/card.json) and [jobs.json](examples/jobs.json). The list runs from the bottom layer to the top. Coordinates start at the upper left. Every layer needs a unique name. Substitute variables in text, color, font or image path with `${key}`.

从下到上排列图层。左上角为坐标原点，尺寸以整数像素表示。每个图层名称唯一。使用 `${key}` 替换文字、颜色、字体名或图片相对路径。下面的图片示例需要你在模板同目录准备一张 `item.png`。

```json
{
  "width": 800,
  "height": 480,
  "variables": {"photo": "item.png", "title": "Field notes"},
  "layers": [
    {"name": "Paper", "type": "solid", "color": "#F9F6ED"},
    {"name": "Image", "type": "image", "path": "${photo}", "fit": "cover",
     "x": 32, "y": 32, "width": 320, "height": 416},
    {"name": "Headline", "type": "text", "text": "${title}", "font": "Arial-BoldMT",
     "x": 388, "y": 190, "size": 58, "color": "#18282F"}
  ]
}
```

- Use an installed PostScript font name. Keep enough space for edited text. The PNG uses local preview fonts, so spacing and line breaks may vary in Photoshop. Check warnings and the actual document before delivery.
- Use local PNG, JPEG or WebP files inside the template directory. Choose `contain` for a centered fit or `cover` for a center crop. Solid colors use `#RRGGBB`.
- Up to 18 MP per canvas, 8192 px per side, 100 layers and 80 MP total layer area. Each completed batch output is kept if a later job fails.
- 导出前请确认字体已安装。中文可试用 `MicrosoftYaHei`。预览可能使用替代字体，交付前请在目标软件中检查换行和字距。图片须置于模板目录内，`contain` 保持全图，`cover` 居中裁切。批量任务中，后续任务失败时已完成的文件仍会保留。

## Python and agent tools · Python 与智能体

```python
from superstorm_psd import build, inspect_psd, batch

info = build("examples/card.json", "out/studio.psd", {"title": "Studio 08"})
print(info["warnings"])
print(inspect_psd("out/studio.psd")["layers"])
```

[Agent instructions](SKILL.md) · [Optional local MCP server](MCP.md)

The exporter uses PhotoshopAPI to write type descriptors, Pillow and NumPy for pixels, and psd-tools to add text preview channels and verify dimensions, layer order, names, types and text. The inspector lists top-level layers. This version builds new documents and supports a flat stack of text and pixel layers. The source code uses the [MIT license](LICENSE). Supply your own licensed fonts and images.

程序会回读新文件，核对画布、图层顺序、名称、类型和文字。当前版本生成新文档，检查已有 PSD 时只列顶层图层。字体和图片由使用者自行准备。

For timed bilingual text, see [Superstorm Subtitle](https://github.com/huanghe0932-rgb/superstorm-subtitle). Both projects were developed with Codex assistance.
