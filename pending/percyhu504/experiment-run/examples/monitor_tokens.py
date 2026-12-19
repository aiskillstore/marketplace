"""Replay the same 240 samples through two modes of wait_for_decision.wait.

Optional demo dependency: tiktoken==0.12.0 (o200k_base). Its first use
may fetch the encoding table. No model calls, GPUs or real run data.
Run from the repository root with python3 -B examples/monitor_tokens.py.
"""
import json
from pathlib import Path
import sys
from unittest.mock import patch

import tiktoken

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import wait_for_decision as monitor


INTERVAL = 15
DURATION = 3600


class Trace:
    """Simulate the clock and the monitor's signal source, one sample per tick."""

    def __init__(self, alert_every):
        self.alert_every = alert_every
        self.now = INTERVAL
        self.samples = []

    def monotonic(self):
        return self.now

    def sleep(self, seconds):
        self.now += seconds

    def inspect(self):
        self.samples.append(self.now)
        if self.alert_every and self.now % self.alert_every == 0:
            return dict(status='GPU_CAPACITY_REVIEW', source='gpu-admission/events.sqlite',
                        event_id=f'event-{self.now}')


def replay(encoding, alert_every, timeout):
    trace = Trace(alert_every)
    messages = []
    alerts = []
    with patch.object(monitor, 'time', trace):
        while trace.now <= DURATION:
            remaining = DURATION - trace.now
            code, result = monitor.wait(trace, min(timeout, remaining), interval=INTERVAL)
            # Match the CLI's print(json.dumps(result)), including its newline.
            messages.append(json.dumps(result) + '\n')
            if code == 0:
                alerts.append((trace.now, result))
            elif (code, result) != (1, {'status': 'WAIT_TIMEOUT'}):
                raise RuntimeError(result)
            # Resume on the next scheduled tick. Each alert occurs just once.
            trace.sleep(INTERVAL)
    if trace.samples != list(range(INTERVAL, DURATION + 1, INTERVAL)):
        raise RuntimeError('Sample times changed')
    tokens = sum(len(encoding.encode(message)) for message in messages)
    return len(messages), tokens, alerts


def main():
    encoding = tiktoken.get_encoding('o200k_base')
    print('alerts | returns (poll/wait) | JSON tokens (poll/wait) | reduction')
    for cadence in (None, 300, 60, 15):
        polls, before, expected = replay(encoding, cadence, timeout=0)
        waits, after, actual = replay(encoding, cadence, timeout=600)
        if expected != actual or len(actual) != (DURATION // cadence if cadence else 0):
            raise RuntimeError('Alert times or contents changed')
        print(f'{len(actual):6} | {polls:5} / {waits:<7} | {before:7} / {after:<10} | '
              f'{1 - after / before:.1%}')


if __name__ == '__main__':
    main()
