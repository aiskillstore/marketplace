# Superstorm PSD · MCP over stdio

Install this optional dependency set in a Python 3.11 virtual environment from the project directory.

```sh
python -m pip install -r requirements-mcp.txt
```

Set your MCP client's command to the absolute path of that environment's Python executable. Replace both paths below with your own. Give the server a dedicated folder containing only trusted test files. The server opens no network port.

```json
{
  "command": "/absolute/path/to/python",
  "args": ["-B", "/absolute/path/to/mcp_server.py", "--root", "/absolute/path/to/work"]
}
```

Use plain filenames directly in that folder. Nested paths, absolute paths, linked inputs and overwriting existing files are blocked. Do not share the folder with other writers during a run. Review your client's data handling before letting an assistant see the returned layer names or text.

Copy `demo/print.json` into the folder. Call `create_psd` with

```json
{"manifest":"print.json","output":"echo.psd","variables":{"title":"ECHO"}}
```

This creates `echo.psd` and `echo.png`. Use `inspect_layers` with `{"filename":"echo.psd"}` to read top-level layer names, kinds and text. Inspect the preview for clipping. Check actual typography in your target app.

MCP accepts templates up to 256 KiB with at most 32 solid and text layers and fixed font names. Use the local CLI for image layers. Inspection is limited to 128 MiB per PSD.

中文 · 把示例模板复制到单独的工作目录，按上面的参数注册本地 MCP。生成时用全新文件名，读取结果包含文字内容。MCP 仅接收纯色和文字图层，请用本地命令行处理含图片的模板。
