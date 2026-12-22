"""How run.sh picks Python or Node, and the client library's answers (transcript as text, split letters).

Run: python3 -m pytest -q tests/test_start_and_client.py   (Node parts need scripts/node/node_modules)"""

import asyncio
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest
from aiohttp import web

from test_reconnect import NODE, SCRIPTS

posix_only = pytest.mark.skipif(os.name == "nt", reason="builds a PATH out of links and shell scripts")
STORE_STUB = "#!/bin/sh\necho 'Python was not found; install it from the Microsoft Store' >&2\nexit 9009\n"
STUB_JOIN = "import sys; print('PYTHON', sys.argv[1:], sys.stdin.read().strip()); sys.exit(7)"
STUB_NODE_JOIN = ("let s = ''; process.stdin.on('data', (d) => { s += d; }).on('end', () => {"
                  "console.log('NODE', JSON.stringify(process.argv.slice(2)), s.trim()); process.exit(5); });")


@pytest.fixture
def start(tmp_path):
    """run.sh with stand-ins for join, and a PATH that holds only what a test puts there."""
    skill = tmp_path / "my skill"
    (skill / "python").mkdir(parents=True)
    (skill / "node").mkdir()
    shutil.copy(SCRIPTS / "run.sh", skill / "run.sh")
    (skill / "python" / "join.py").write_text(STUB_JOIN)
    (skill / "node" / "package.json").write_text('{"type": "module"}')
    (skill / "node" / "join.js").write_text(STUB_NODE_JOIN)
    path = tmp_path / "bin"
    path.mkdir()
    for tool in ("bash", "dirname"):
        (path / tool).symlink_to(shutil.which(tool))

    class Start:
        def program(self, name, script):
            (path / name).write_text(script)
            (path / name).chmod(0o755)

        def python(self, name, works=True):
            self.program(name, f'#!/bin/sh\nexec "{sys.executable}" "$@"\n' if works else STORE_STUB)

        def node(self, version="", ws="whole"):
            if version:  # an older Node, as far as the version check can see
                self.program("node", f"#!/bin/sh\nexec \"{shutil.which('node')}\" --import "
                                     f"'data:text/javascript,Object.defineProperty(process.versions,\"node\",{{value:\"{version}\"}})' \"$@\"\n")
            else:
                (path / "node").symlink_to(shutil.which("node"))
            module = skill / "node" / "node_modules" / "ws"
            module.mkdir(parents=True)
            if ws == "whole":
                (module / "package.json").write_text('{"name": "ws", "main": "i.js"}')
                (module / "i.js").write_text("module.exports = {}")

        def run(self, *args):
            return subprocess.run([str(path / "bash"), str(skill / "run.sh"), *args], input="a command\n",
                                  env={"PATH": str(path)}, capture_output=True, text=True, timeout=30)
    return Start()


@posix_only
@pytest.mark.parametrize("python3", ["works", "store stub", "missing"])
def test_run_sh_finds_python_under_either_name(start, python3):
    """On Windows `python3` is often only a link to the Store; the real one is `python`."""
    if python3 != "missing":
        start.python("python3", works=python3 == "works")
    start.python("python")
    done = start.run("https://meet.google.com/a", "--context", 'say "hi" to $HOME', "--voice", "")
    assert done.stdout.startswith("PYTHON"), done.stderr
    assert """'say "hi" to $HOME', '--voice', ''] a command""" in done.stdout and done.returncode == 7


needs_node = pytest.mark.skipif(not shutil.which("node"), reason="node not installed")


@posix_only
@needs_node
def test_run_sh_uses_node_without_python(start):
    start.python("python3", works=False)
    start.node()
    done = start.run("https://meet.google.com/a", "--context", 'say "hi"')
    assert done.stdout == 'NODE ["https://meet.google.com/a","--context","say \\"hi\\""] a command\n', done.stderr
    assert done.returncode == 5


@posix_only
@needs_node
@pytest.mark.parametrize("node", [{"version": "16.20.0"}, {"ws": "half installed"}], ids=["old", "broken ws"])
def test_run_sh_says_what_node_needs(start, node):
    start.node(**node)
    done = start.run("https://meet.google.com/a")
    assert done.returncode == 1 and done.stdout == ""
    assert "older than 18 or missing deps" in done.stderr and "npm install" in done.stderr


ENTRIES = {"entries": [{"speaker": {"id": "1", "name": "Zoë"}, "text": "Hello 山田"}]}
TEXT = "[10:00:01] Zoë: Hello 山田\n"


async def serve(ask):
    """A small server: transcripts in both formats, and a Zoom list cut in the middle of the é."""
    async def transcript(req):
        if req.query.get("format") == "text":
            return web.Response(text=TEXT, content_type="text/plain", charset="utf-8")
        return web.json_response(ENTRIES)

    async def zoom(req):
        body = json.dumps({"connections": [{"zoom_name": "José 山田"}]}, ensure_ascii=False).encode()
        cut = body.index("é".encode()) + 1
        out = web.StreamResponse(headers={"Content-Type": "application/json"})
        await out.prepare(req)
        await out.write(body[:cut])
        await asyncio.sleep(0.3)
        await out.write(body[cut:])
        return out

    app = web.Application()
    app.router.add_get("/v1/calls/c1/transcript", transcript)
    app.router.add_get("/v1/zoom/connections", zoom)
    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, "127.0.0.1", 0)
    await site.start()
    try:
        return await ask(f"http://127.0.0.1:{site._server.sockets[0].getsockname()[1]}")
    finally:
        await runner.cleanup()


async def output(*cmd, **env):
    p = await asyncio.create_subprocess_exec(*cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
                                             env=dict(os.environ, AGENTCALL_API_KEY="ak_test", PYTHONIOENCODING="utf-8", **env))
    out, err = await asyncio.wait_for(p.communicate(), 30)
    assert p.returncode == 0, err.decode()
    return json.loads(out)


PY_CLIENT = """
import asyncio, json, sys
sys.path.insert(0, sys.argv[1])
from agentcall import AgentCallClient
async def main():
    c = AgentCallClient("k", sys.argv[2])
    out = [await c.get_transcript("c1"), await c.get_transcript("c1", fmt="text"), c._session.timeout.total]
    await c.close()
    print(json.dumps(out))
asyncio.run(main())"""
JS_CLIENT = """
const limits = []; const limit = AbortSignal.timeout; AbortSignal.timeout = (ms) => { limits.push(ms / 1000); return limit.call(AbortSignal, ms); };
const { AgentCallClient } = await import(process.argv[1]); const c = new AgentCallClient('k', process.argv[2]);
console.log(JSON.stringify([await c.getTranscript('c1'), await c.getTranscript('c1', 'text'), limits[0] ?? null]));"""


@pytest.mark.parametrize("lang", ["python", "node"])
def test_transcript_as_json_and_as_text(lang):
    """The text format ended in a JSON error before 1.1.31."""
    if lang == "node" and not NODE:
        pytest.skip("node / ws not installed")
    cmd = ([sys.executable, "-c", PY_CLIENT, str(SCRIPTS / "python")] if lang == "python" else
           ["node", "--input-type=module", "-e", JS_CLIENT, (SCRIPTS / "node" / "agentcall.js").as_uri()])
    assert asyncio.run(serve(lambda url: output(*cmd, url))) == [ENTRIES, TEXT, 60]


@pytest.mark.parametrize("lang", ["python", "node"])
def test_letters_split_over_two_pieces(lang):
    """Node showed "Jos\ufffd\ufffd" when an answer was cut inside the é."""
    if lang == "node" and not shutil.which("node"):
        pytest.skip("node not installed")
    cmd = [sys.executable, str(SCRIPTS / "python" / "zoom.py")] if lang == "python" else ["node", str(SCRIPTS / "node" / "zoom.js")]
    assert asyncio.run(serve(lambda url: output(*cmd, "list", AGENTCALL_API_URL=url))) == {"connections": [{"zoom_name": "José 山田"}]}
