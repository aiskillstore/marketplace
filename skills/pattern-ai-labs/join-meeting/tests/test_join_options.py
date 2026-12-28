"""Options of the run.sh entry (join.py): the documented realtime and timeout flags
reach the call request, and invalid combinations are refused. Run: pytest tests/"""

import importlib.util
import os
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "scripts" / "python"
MEET = "https://meet.google.com/abc-defg-hij"


def load():
    os.environ.setdefault("AGENTCALL_API_KEY", "test-key")
    if str(SCRIPTS) not in sys.path:
        sys.path.insert(0, str(SCRIPTS))
    spec = importlib.util.spec_from_file_location("agentcall_join_options_test", SCRIPTS / "join.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_realtime_and_timeout_flags_reach_the_call():
    join = load()
    args = join.parse_args([
        MEET, "--voice-strategy", "realtime", "--search", "off",
        "--languages", "Malayalam, English", "--interruption-loudness", "55",
        "--max-duration", "10", "--alone-timeout", "30", "--silence-timeout", "60",
    ])
    params = join.build_create_params(args)
    assert params["transcription"] is False
    assert params["max_duration"] == 600000
    assert params["alone_timeout"] == 30000
    assert params["silence_timeout"] == 60000
    rt = params["realtime"]
    assert rt["search"] is False
    assert rt["languages"] == ["Malayalam", "English"]
    assert rt["vad_confirm_ms"] == 500
    assert rt["vad_min_loud_frames"] == 14
    assert rt["voice"] == "female.breezy"


def test_collaborative_flags_reach_the_call():
    join = load()
    args = join.parse_args([
        MEET, "--voice-strategy", "collaborative", "--trigger-words", "juno, hey juno",
        "--context", "You help with code.", "--barge-in-prevention", "off", "--voice", "voice.bella",
        "--max-duration", "15",
    ])
    params = join.build_create_params(args)
    assert params["max_duration"] == 900000
    assert params["collaborative"] == {
        "trigger_words": ["juno", "hey juno"],
        "barge_in_prevention": False,
        "voice": "voice.bella",
        "context": "You help with code.",
    }


@pytest.mark.parametrize("extra", [
    ["--voice-strategy", "direct", "--languages", "English"],
    ["--voice-strategy", "direct", "--interruption-loudness", "55"],
    ["--voice-strategy", "realtime", "--interruption-loudness", "101"],
])
def test_invalid_option_combinations_are_refused(extra):
    join = load()
    with pytest.raises(SystemExit):
        join.parse_args([MEET, *extra])


def test_direct_voice_keeps_direct_strategy_by_default():
    join = load()
    args = join.parse_args([MEET, "--voice", "af_heart"])
    assert args.voice_strategy == "direct"
    params = join.build_create_params(args)
    assert "realtime" not in params and "collaborative" not in params


@pytest.mark.skipif(os.name == "nt", reason="Windows cannot start a .sh file directly")
def test_run_sh_lists_the_documented_options():
    p = subprocess.run([str(ROOT / "scripts" / "run.sh"), "--help"], capture_output=True, text=True, timeout=30)
    assert p.returncode == 0
    for flag in ("--search", "--languages", "--interruption-loudness", "--barge-in-prevention",
                 "--max-duration", "--alone-timeout", "--silence-timeout"):
        assert flag in p.stdout, flag
