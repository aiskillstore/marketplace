"""send_chat: the request_id goes out, a message that was not posted comes back as chat.failed, one that was
posted says nothing, and the bot's own messages stay hidden however many are waiting.
Real bridges against the fake server of test_reconnect.py. Run: pytest tests/"""

import asyncio

import pytest

import test_reconnect as T

LINK = "Žofie: https://example.com/a?b=1&c=2"


def chats(bridge):
    return [e for e in bridge.events if e["event"].startswith("chat.") or e["event"] == "command.error"]


def sent(srv):
    return [c for c in srv.commands if c["type"] == "meeting.send_chat"]


@pytest.mark.parametrize("cmd", T.BRIDGES)
def test_request_id_goes_out_only_when_given(cmd):
    async def body(srv, bridge):
        await bridge.send(command="send_chat", message=LINK, request_id="r1")
        await bridge.send(command="send_chat", message="no id")
        await T.until(lambda: len(sent(srv)) == 2, "two messages", bridge)
        assert sent(srv) == [{"type": "meeting.send_chat", "message": LINK, "request_id": "r1"},
                             {"type": "meeting.send_chat", "message": "no id"}]
    T.scenario(cmd, body)


@pytest.mark.parametrize("cmd", T.BRIDGES)
def test_failures_reach_the_agent_and_successes_do_not(cmd):
    async def body(srv, bridge):
        await bridge.send(command="send_chat", message=LINK, request_id="r1")
        await T.until(lambda: sent(srv), "the message", bridge)
        for e in ({"type": "chat.sent", "request_id": "r0", "message": "fine", "timestamp": "t"},
                  {"type": "chat.failed", "request_id": "r1", "message": LINK, "reason": "chat_disabled", "timestamp": "t"},
                  {"type": "chat.failed", "message": "b", "reason": "not_confirmed"},
                  {"event": "command.error", "command": "meeting.send_chat", "reason": "bot_not_connected",
                   "message": "Retry after call.bot_ready.", "request_id": "r2"}):
            await srv.ws.send_json(e)
        await T.until(lambda: len(chats(bridge)) >= 3, "three failures", bridge)
        await asyncio.sleep(0.2)
        got = chats(bridge)
        assert got[0] == {"event": "chat.failed", "message": LINK, "reason": "chat_disabled", "request_id": "r1"}
        assert "Don't resend" in got[1].pop("hint")
        assert got[1] == {"event": "chat.failed", "message": "b", "reason": "not_confirmed"}
        assert got[2] == {"event": "command.error", "command": "send_chat", "reason": "bot_not_connected",
                          "message": "Retry after call.bot_ready.", "request_id": "r2"}
        assert len(got) == 3
    T.scenario(cmd, body)


@pytest.mark.parametrize("cmd", T.BRIDGES)
def test_own_messages_stay_hidden(cmd):
    """12 messages wait, then are posted late: none may look like a person's. A failed one leaves no trace:
    a person with the bot's name who writes the same text is still heard."""
    async def body(srv, bridge):
        for i in range(12):
            await bridge.send(command="send_chat", message=f"m{i}")
        await bridge.send(command="send_chat", message="lost")
        await T.until(lambda: len(sent(srv)) == 13, "13 messages", bridge)
        await srv.ws.send_json({"type": "chat.failed", "message": "lost", "reason": "timeout"})
        for i in range(12):
            await srv.ws.send_json({"type": "chat.message", "sender": "Juno", "message": f"m{i}"})
        await srv.ws.send_json({"type": "chat.message", "sender": "Juno", "message": "lost"})
        await srv.ws.send_json({"type": "chat.message", "sender": "Dana", "message": "m3"})
        await T.until(lambda: any(e.get("sender") == "Dana" for e in bridge.events), "Dana's message", bridge)
        assert [(e["sender"], e["message"]) for e in chats(bridge) if e["event"] == "chat.received"] == [("Juno", "lost"), ("Dana", "m3")]
    T.scenario(cmd, body)
