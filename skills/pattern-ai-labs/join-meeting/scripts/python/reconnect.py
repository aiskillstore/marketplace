"""Coming back after a network drop (shared by join.py and tunnel.py; the bridges have their own copy).

A network drop does not end the call: the bot stays in the meeting. So we keep trying to
come back until AgentCall says the call has ended.
"Can't reach AgentCall" is never taken as "the call is over".
"""

import aiohttp

# Waits between reconnect attempts (seconds); the last one repeats until the call has ended.
RETRY_DELAYS = [1, 2, 4, 8, 15]


def retry_delay(attempt: int) -> int:
    return RETRY_DELAYS[min(attempt, len(RETRY_DELAYS) - 1)]


def log_retry(attempt: int) -> bool:
    """Log the first attempts, then about every 5 minutes (a long outage must not flood stderr)."""
    return attempt < 5 or attempt % 20 == 0


def handshake_status(exc: Exception) -> int:
    """HTTP status of a refused WebSocket handshake (websockets 12 through 17), 0 if it was something else."""
    return getattr(exc, "status_code", 0) or getattr(getattr(exc, "response", None), "status_code", 0) or 0


async def check_call_active(base_url: str, api_key: str, call_id: str) -> tuple:
    """Is the call still on? Returns (active, reason); reason "api_unreachable" = we don't know."""
    try:
        async with aiohttp.ClientSession(headers={"Authorization": f"Bearer {api_key}"},
                                         timeout=aiohttp.ClientTimeout(total=10)) as session:
            async with session.get(f"{base_url}/v1/calls/{call_id}") as resp:
                if resp.status == 404:
                    return False, "call_not_found"
                if resp.status in (401, 403):
                    return False, "unauthorized"
                if resp.status != 200:
                    return False, "api_unreachable"
                data = await resp.json()
                if data.get("status") in ("ended", "error"):
                    return False, data["status"]
                return True, ""
    except Exception:
        return False, "api_unreachable"
