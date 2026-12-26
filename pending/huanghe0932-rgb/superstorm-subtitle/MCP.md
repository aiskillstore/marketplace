# Superstorm Subtitle · MCP over stdio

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

Use plain filenames directly in that folder. Nested paths, absolute paths, linked inputs and overwriting existing files are blocked. Do not share the folder with other writers during a run. Review your client's data handling before letting an assistant see the returned file names or diagnostics.

Copy `examples/harbor.zh.lrc` and `examples/harbor.en.srt` into the folder. Call `clean_subtitles` with

```json
{"inputs":["harbor.zh.lrc","harbor.en.srt"],"output":"harbor.srt","shift_ms":0}
```

Omit `output` to check without writing. A positive shift delays captions. Timing values use milliseconds. Strict mode defaults to true. Warnings suppress export unless you explicitly choose `"strict":false`. The report includes up to ten warnings. Maximum eight inputs and 4 MiB total.

中文 · 将示例字幕复制到单独的工作目录，按上面的参数注册本地 MCP。省略 output 可先检查，添加全新 SRT 文件名即可导出。时间单位为毫秒，正值延后。默认有解析警告就不写出文件。
