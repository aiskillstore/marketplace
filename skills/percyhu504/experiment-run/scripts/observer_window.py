"""Read-only handoff for ONE observer and one active local attempt.

Coordinator: --root DIR [--seconds 600] to check state and issue a window.
Relay: same --root, --stage, --monitor, --require-locks, --watchdog-state
and --epoch options plus --watch WINDOW, once. The active observation.json
registration, when present, is also bound to the window.
Coordinator: --check WINDOW, adding --timeout-reply ID only for a plain
WAIT_TIMEOUT from the assigned agent. Missing/late replies fall back to direct
observation. Preserve reported signals even if the fresh snapshot changed.
Window IDs correlate replies. Only the active coordinator may issue or renew.
"""
import hashlib
import json
import secrets
import time

from wait_for_decision import Observer, Parser, from_options, wait


GRACE = 60


def binding(observer):
    scope = [str(observer.root), str(observer.stage), observer.require_locks]
    if observer.monitor or observer.digest or observer.watchdog_state:
        scope.extend([str(observer.monitor), observer.digest, str(observer.watchdog_state), observer.epoch])
    return hashlib.sha256(json.dumps(scope).encode()).hexdigest()[:16]


def deadline(window, observer):
    end, nonce, scope = window.split('.')
    if not nonce or scope != binding(observer):
        raise ValueError('wrong observation window or scope')
    return int(end)


def run(observer, *, seconds=600, watch=None, check=None, timeout_reply=None):
    if watch is not None:
        left = deadline(watch, observer) - GRACE - time.time()
        if not 0 < left <= 3600 - GRACE:
            return dict(window=watch, status='WINDOW_EXPIRED')
        _, result = wait(observer, left)
        return dict(window=watch, **result)

    # The coordinator checks persistent state even on transport loss or a normal
    # timeout. A missing observer never implies a failed training process.
    if check is not None:
        end = deadline(check, observer)
    _, snapshot = wait(observer, 0)
    if snapshot != {'status': 'WAIT_TIMEOUT'}:
        return dict(action='RECONCILE', observation=snapshot)
    now = time.time()
    if not 90 <= seconds <= 3600:
        return dict(action='DIRECT', reason='window_out_of_range')
    if check is not None:
        if timeout_reply != check or not end - GRACE <= now < end:
            return dict(action='DIRECT', reason='unconfirmed_window')
        # Anchor the successor to the prior scheduled return. Replaying the
        # same quiet reply with the same budget cannot buy another window.
        end = end - GRACE + seconds
        if end - GRACE <= now:
            return dict(action='DIRECT', reason='insufficient_time')
        nonce = hashlib.sha256(check.encode()).hexdigest()[:16]
    else:
        end = int(now) + seconds
        nonce = secrets.token_hex(8)
    window = f'{end}.{nonce}.{binding(observer)}'
    return dict(action='DELEGATE', window=window, observer_until=end - GRACE,
                parent_deadline=end)


def main():
    parser = Parser(description=__doc__)
    parser.observation_options()
    parser.add_argument('--seconds', type=int, default=600)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--watch')
    mode.add_argument('--check')
    parser.add_argument('--timeout-reply')
    try:
        args = parser.parse_args()
        if args.timeout_reply is not None and args.check is None:
            raise ValueError('a timeout reply needs an active window')
        observer = from_options(args)
        return run(observer, seconds=args.seconds, watch=args.watch, check=args.check,
                   timeout_reply=args.timeout_reply)
    except (OSError, KeyError, TypeError, ValueError, AttributeError, RuntimeError, OverflowError) as exc:
        return dict(status='OBSERVER_ERROR', error=str(exc)[:160])


if __name__ == '__main__':
    print(json.dumps(main()))
