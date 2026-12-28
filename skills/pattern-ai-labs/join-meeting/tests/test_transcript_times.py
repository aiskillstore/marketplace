"""Realtime: transcript lines in the --output file carry the time they were spoken; stdout does not.
Real bridges against the fake server of test_reconnect.py. Run: pytest tests/"""

import asyncio
import json

import pytest

import test_reconnect as T

ASKED = {"event": "transcript.final", "type": "transcript.final", "text": "Name one planet.", "is_final": True,
         "speaker": {"name": "Dana", "id": ""}, "timestamp": "2026-12-16T11:37:50.123456789Z"}
ANSWER = {"event": "voice.text", "text": "Mars.", "timestamp": "2026-12-16T11:37:53.4Z"}
OLD_BACKEND = {"event": "voice.text", "text": "No time."}
LINES = [{"event": "user.message", "speaker": "Dana", "text": "Name one planet."},
         {"event": "voice.text", "text": "Mars."}, {"event": "voice.text", "text": "No time."}]


def transcript(events):
    return [e for e in events if e["event"] in ("user.message", "voice.text")]


@pytest.mark.parametrize("stdout", [False, True], ids=["file only", "--transcript-events"])
@pytest.mark.parametrize("cmd", T.BRIDGES)
def test_times_only_in_the_file(cmd, stdout, tmp_path):
    out = tmp_path / "events.jsonl"

    async def body(srv, bridge):
        for e in (ASKED, ANSWER, OLD_BACKEND):
            await srv.ws.send_json(e)
        read = lambda: transcript(json.loads(l) for l in out.read_text().splitlines()) if out.exists() else []
        await T.until(lambda: len(read()) == 3, "three lines in the file", bridge)
        *known, unknown = read()
        assert known == [{**LINES[0], "timestamp": "2026-12-16T11:37:50.123Z"},
                         {**LINES[1], "timestamp": "2026-12-16T11:37:53.400Z"}]
        assert unknown.pop("timestamp") and unknown == LINES[2]  # no time from the server: the time of writing
        await asyncio.sleep(0.2)
        assert transcript(bridge.events) == (LINES if stdout else [])
    T.scenario([*cmd, "--output", str(out), *(["--transcript-events"] if stdout else [])], body)
