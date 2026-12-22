#!/usr/bin/env python3
"""Validate a list of email addresses with the email-validation.org bulk API.

Python 3.8 or later, standard library only. The API key is read from the EV_API_KEY environment variable and never
from the command line, so it does not end up in a shell history or a chat transcript.

  validate_list.py check FILE [--column C] [--eu]     upload the list without starting it; prints the cost
  validate_list.py start JOB_ID [--out PATH] [--eu]   start a checked list, wait for it, download the results
  validate_list.py status JOB_ID [--eu]               print the job
  validate_list.py results JOB_ID [--out PATH] [--eu] download the results of a completed job

FILE is a CSV file (any columns; the email column is detected, or name it with --column) or a text file with one
address per line; "-" reads one address per line from standard input. Every command prints one JSON object on
standard output; "check" also writes {"job_id": ...} to standard error as soon as the job exists, so a command that
is cut off still names its job. Exit codes: 0 done, 1 error (an API refusal, or a job that failed, was cancelled or
expired), 2 usage, 3 the job needs action (it stays "ready" with an error_code, for example insufficient_credits),
4 not finished when --wait ran out (default 90 s; each request's timeout is what is left of it, at most 60 s, and none
is sent once it has run out: the job is still running, or was not started or its results not downloaded), or the job may be running but the connection was lost while
following it: the output names the job; run "status JOB_ID" or "start JOB_ID" again, never "check" again for the
same list (that would upload a second job). Every error that happens once a job exists names it ("job_id").

The key goes only to https://api.email-validation.org or https://api-eu.email-validation.org (--eu: the list is
stored and checked in the EU), in the Authorization header; redirects are not followed. EV_API_BASE may name a
loopback address for tests and nothing else.
"""

import argparse
import http.client
import json
import os
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

VERSION = "1.0.4"
API_ORIGINS = ("https://api.email-validation.org", "https://api-eu.email-validation.org")
LOOPBACK = ("127.0.0.1", "localhost", "::1")
TERMINAL = ("completed", "failed", "cancelled", "expired")
EXIT_ERROR, EXIT_USAGE, EXIT_ACTION, EXIT_WAITING = 1, 2, 3, 4
# inside the default 2-minute timeout of an agent's shell tool, so every command returns its job id
DEFAULT_WAIT_S = 90
# answers a poll may get while the job keeps going: retried until the deadline (polls are GETs, never charged)
RETRY_STATUSES = (429, 500, 502, 503, 504)
# what must be left of --wait to send a start or a results download (half of a --wait shorter than twice this): one
# sent with less would likely time out, a start then unknown and a finished job's download a failure
MIN_LONG_S = 3.0


class ApiError(Exception):
    def __init__(self, status, code, message, request_id=None):
        super().__init__(message)
        self.status, self.code, self.message, self.request_id = status, code, message, request_id
        self.job_id = None

    def as_json(self):
        out = {"error": {"http_status": self.status, "code": self.code, "message": self.message,
                         "request_id": self.request_id}}
        if self.job_id:
            out["job_id"] = self.job_id
        return out

    def transient(self):
        """A lost connection or an answer that a later try may not get: the request's effect is unknown."""
        return self.code == "network_error" or self.status in RETRY_STATUSES


class OutOfTime(ApiError):
    """`--wait` ran out before a request could start: it was not sent."""

    def __init__(self):
        super().__init__(None, "wait_exceeded", "--wait ran out before the next request could be sent.")


def _shares_key(text, key):
    """True when `text` holds 12 or more characters of the key in a row: such a value is never kept."""
    run = 12
    if len(key) < run:
        return key != "" and key in text
    return any(key[i : i + run] in text for i in range(len(key) - run + 1))


_LOWER = frozenset("abcdefghijklmnopqrstuvwxyz")
_CODE_CHARS = _LOWER | frozenset("0123456789_")


def _code_of(value, key):
    """Our error code as sent (lowercase, digits, `_`), never cleaned into shape: anything else is no code."""
    ok = isinstance(value, str) and 0 < len(value) <= 64 and value[0] in _LOWER and set(value) <= _CODE_CHARS
    return value if ok and not _shares_key(value, key) else ""


def _request_id_of(value, key):
    """A request id of our shape (`req_` and letters or digits), else None."""
    rest = value[4:] if isinstance(value, str) and value.startswith("req_") else ""
    ok = 0 < len(rest) <= 60 and rest.isascii() and rest.isalnum()
    return value if ok and not _shares_key(value, key) else None


_DROPPED = object()


def _without_key(value, key):
    """A copy of an answer without any string that holds a run of the key (dropped from objects and lists): a broken
    or hostile proxy in front of our API could quote the key anywhere."""
    if isinstance(value, str):
        return _DROPPED if _shares_key(value, key) else value
    if isinstance(value, list):
        return [kept for kept in (_without_key(v, key) for v in value) if kept is not _DROPPED]
    if isinstance(value, dict):
        copy = {}
        for name, v in value.items():
            kept = _without_key(v, key)
            if kept is not _DROPPED and not _shares_key(name, key):
                copy[name] = kept
        return copy
    return value


def _network_error(origin, err, key=""):
    text = f"Could not reach {origin} or read its answer: {err}"
    if _shares_key(text, key):
        # the failure's text quotes what the server sent (a status line, say): never with the key in it
        text = f"Could not reach {origin} or read its answer."
    return ApiError(None, "network_error", text)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ApiError(code, "redirect_refused", "The server answered with a redirect; it was not followed.")


_OPENER = urllib.request.build_opener(_NoRedirect)


def api_origin(env, eu):
    override = env.get("EV_API_BASE")
    if not override:
        return API_ORIGINS[1] if eu else API_ORIGINS[0]
    url = urllib.parse.urlsplit(override)
    origin = f"{url.scheme}://{url.netloc}"
    if origin in API_ORIGINS or (url.scheme == "http" and url.hostname in LOOPBACK):
        return origin
    raise ApiError(None, "invalid_base", "EV_API_BASE may only name an email-validation.org API host or a loopback "
                   "address.")


def api_key(env):
    key = (env.get("EV_API_KEY") or "").strip()
    if not key:
        raise ApiError(None, "missing_key", "Set EV_API_KEY to an API key with the bulk scope (dashboard → API keys).")
    if any(c.isspace() for c in key):
        raise ApiError(None, "invalid_key", "EV_API_KEY must hold the key alone, without \"Bearer \" or spaces.")
    return key


class Client:
    def __init__(self, origin, key, timeout=60):
        self.origin, self.key, self.timeout = origin, key, timeout
        # time.monotonic() at which the command's `--wait` ends; None: no `--wait` (status, results, the upload)
        self.deadline = None
        # what must be left of `--wait` to send a start or a download (set_wait)
        self.long_left = 0.0

    def set_wait(self, seconds):
        """From now on each request's timeout is what is left of `seconds` (at most `timeout`), none is sent once they
        have run out, and a start or a download (`long=True`) only with MIN_LONG_S left (half of a shorter --wait)."""
        self.deadline = time.monotonic() + seconds
        self.long_left = min(MIN_LONG_S, seconds / 2)

    def request(self, method, path, body=None, content_type=None, accept="application/json", long=False):
        timeout = self.timeout
        if self.deadline is not None:
            # urllib's timeout bounds each socket operation (connect, each read), not the whole request
            left = self.deadline - time.monotonic()
            if left <= 0 or (long and left < self.long_left):
                raise OutOfTime()
            timeout = min(timeout, left)
        req = urllib.request.Request(self.origin + path, data=body, method=method)
        # unredirected: never copied onto another request, whatever happens
        req.add_unredirected_header("Authorization", f"Bearer {self.key}")
        req.add_header("Accept", accept)
        req.add_header("User-Agent", f"email-validation-claude-skill/{VERSION}")
        if content_type:
            req.add_header("Content-Type", content_type)
        try:
            return _OPENER.open(req, timeout=timeout)
        except urllib.error.HTTPError as err:
            raise _api_error(err, self.key) from None
        except urllib.error.URLError as err:
            raise _network_error(self.origin, err.reason, self.key) from None
        except (OSError, http.client.HTTPException) as err:
            # a connection dropped or timed out while the answer was awaited (not wrapped in URLError)
            raise _network_error(self.origin, err, self.key) from None

    def json(self, method, path, body=None, content_type=None, long=False):
        with self.request(method, path, body, content_type, long=long) as res:
            try:
                raw = res.read()
            except (OSError, http.client.HTTPException) as err:
                raise _network_error(self.origin, err, self.key) from None
        answer = _without_key(json.loads(raw.decode("utf-8")), self.key)
        return None if answer is _DROPPED else answer


def _api_error(err, key=""):
    retry_after = err.headers.get("Retry-After") if err.headers else None
    try:
        e = json.loads(err.read().decode("utf-8"))["error"]
        # only our code and request id, and a message that holds no run of the key: a broken or hostile proxy could
        # quote the key in any of them
        message = e.get("message", "")
        if not isinstance(message, str) or _shares_key(message, key):
            message = f"HTTP {err.code}"
        code, request_id = _code_of(e.get("code"), key) or None, _request_id_of(e.get("request_id"), key)
        api = ApiError(err.code, code, message, request_id)
    except Exception:
        api = ApiError(err.code, "http_error", f"HTTP {err.code}")
    api.retry_after = None if isinstance(retry_after, str) and _shares_key(retry_after, key) else retry_after
    return api


def read_list(path, stdin=sys.stdin):
    """The upload body and its type: the file's bytes as they are, or standard input's addresses as text."""
    if path == "-":
        lines = [ln.strip() for ln in stdin.read().splitlines() if ln.strip()]
        if not lines:
            raise ApiError(None, "empty_list", "No addresses on standard input.")
        return ("\n".join(lines) + "\n").encode("utf-8"), "text/plain"
    with open(path, "rb") as f:
        body = f.read()
    if not body.strip():
        raise ApiError(None, "empty_list", f"{path} is empty.")
    return body, ("text/csv" if path.lower().endswith(".csv") else "text/plain")


def summary(job):
    """The job's fields an agent needs, plus the credits a start holds: one per unique address that needs a check,
    which is `unique_emails` (duplicates, malformed and sandbox addresses are counted apart and cost nothing)."""
    keep = ("id", "status", "error_code", "total_rows", "unique_emails", "duplicates", "syntax_invalid",
            "local_answered", "processed", "credits_reserved", "credits_charged", "counts", "expires_at")
    out = {k: job.get(k) for k in keep if k in job}
    if job.get("unique_emails") is not None:
        out["credits_needed"] = job["unique_emails"]
    return out


def wait(client, job_id, until, max_wait):
    """Polls the job until `until(job)` holds or the job needs action; None when `max_wait` seconds ran out. A 429, a
    5xx or a lost connection is tried again until then; if the last poll failed that way, its error is raised."""
    deadline = time.monotonic() + max_wait
    delay = 2.0
    last_failed = None
    while True:
        failed = None
        try:
            job = client.json("GET", f"/v1/bulk/{urllib.parse.quote(job_id)}")
        except OutOfTime:
            # the command's `--wait` ended before this poll could start: as if it had ended after the last one
            if last_failed is not None:
                raise last_failed from None
            return None
        except ApiError as err:
            if not err.transient():
                raise
            job, failed = None, err
            if err.status == 429:
                delay = max(delay, float(getattr(err, "retry_after", None) or 5))
        if job is not None and (until(job) or job.get("status") in TERMINAL or
                                (job.get("status") == "ready" and job.get("error_code"))):
            return job
        if time.monotonic() + delay > deadline:
            if failed is not None:
                raise failed
            return None
        last_failed = failed
        time.sleep(delay)
        delay = min(delay * 1.5, 15.0)


def download(client, job_id, out_path):
    """Writes the results CSV to `out_path` only once all of it arrived (a cut-off download leaves no file)."""
    tmp = ""  # the part file, once created
    with client.request("GET", f"/v1/bulk/{urllib.parse.quote(job_id)}/results?filter=all&columns=original",
                        accept="text/csv", long=True) as res:
        length = res.headers.get("Content-Length")
        size = 0
        try:
            # a new file with a random name, created here and owned by us (never an existing file or link)
            fd, tmp = tempfile.mkstemp(prefix=os.path.basename(out_path) + ".", suffix=".part",
                                       dir=os.path.dirname(os.path.abspath(out_path)))
            with os.fdopen(fd, "wb") as f:
                while True:
                    try:
                        chunk = res.read(64 * 1024)
                    except (OSError, http.client.HTTPException) as err:
                        raise _network_error(client.origin, err, client.key) from None
                    if not chunk:
                        break
                    size += len(chunk)
                    f.write(chunk)
            if length is not None and length.isdigit() and size != int(length):
                raise _network_error(
                    client.origin, f"the results ended after {size} of {length} bytes", client.key
                )
        except BaseException:
            if os.path.exists(tmp):
                os.remove(tmp)
            raise
    os.replace(tmp, out_path)
    return out_path


def default_out(job_id):
    return os.path.join(os.getcwd(), f"{job_id}-results.csv")


def cmd_check(client, args):
    body, ctype = read_list(args.file)
    query = {"start": "false"}
    if args.column:
        query["column"] = args.column
    try:
        job = client.json("POST", "/v1/bulk?" + urllib.parse.urlencode(query), body, ctype)
    except ApiError as err:
        if err.transient():
            err.message += (" The upload may have created a job anyway; it is not started and holds no credits, so "
                            "running check again is safe.")
        raise
    print(json.dumps({"job_id": job["id"]}), file=sys.stderr, flush=True)
    # `--wait` starts once the list is uploaded: from here on each request's timeout is what is left of it
    client.set_wait(args.wait)
    try:
        done = wait(client, job["id"], lambda j: j.get("status") != "analyzing", args.wait)
    except ApiError as err:
        if not err.transient():
            err.job_id = job["id"]
            raise
        return {"job_id": job["id"], "error": err.as_json()["error"],
                "note": f"The list was uploaded as {job['id']} (not started); the connection was lost while it was "
                        f"analyzed. Run status {job['id']} later, never check again for this list."}, EXIT_WAITING
    if done is None:
        return {"job": summary(job), "note": f"Still analyzing: run status {job['id']} later (not check again: that "
                "would upload a second job)."}, EXIT_WAITING
    result = {"job": summary(done)}
    if done.get("status") == "ready":
        try:
            result["balance"] = client.json("GET", "/v1/credits").get("balance")
        except ApiError:
            pass  # a key without account:read still checks lists
        result["next"] = f"start {done['id']}"
    if done.get("status") in TERMINAL:
        return result, EXIT_ERROR
    return result, (EXIT_ACTION if done.get("error_code") else 0)


def _follow_note(job_id):
    return (f"Run status {job_id} (or start {job_id} again: it never starts a job twice) until it ends. Never check, "
            "upload or create this list again: that would hold and charge it a second time.")


def finish(client, job_id, args, deadline):
    """Follows a started job until it ends or `deadline` (time.monotonic(): the one `--wait` of the whole command)."""
    try:
        done = wait(client, job_id, lambda j: j.get("status") in TERMINAL, max(0.0, deadline - time.monotonic()))
    except ApiError as err:
        if not err.transient():
            err.job_id = job_id
            raise
        # the job was started (or was running already): losing the connection while following it changes nothing
        return {"job_id": job_id, "started": True, "error": err.as_json()["error"],
                "note": "The job is started; the connection was lost while following it. " + _follow_note(job_id)}, \
            EXIT_WAITING
    if done is None:
        return {"job_id": job_id, "started": True,
                "note": f"Still running after {args.wait} s. " + _follow_note(job_id)}, EXIT_WAITING
    result = {"job": summary(done)}
    if done.get("status") == "completed":
        out = args.out or default_out(job_id)
        try:
            result["results_csv"] = download(client, job_id, out)
        except ApiError as err:
            result["next"] = f"results {job_id}"
            # not sent for lack of time, or timed out as --wait ran out: --wait ran out, nothing failed
            if isinstance(err, OutOfTime) or (err.transient() and time.monotonic() >= deadline):
                result["note"] = (f"The job is completed; --wait ran out before its results were downloaded (no file "
                                  f"was written). Run results {job_id} to download them (free).")
                return result, EXIT_WAITING
            result["error"] = err.as_json()["error"]
            result["note"] = (f"The job is completed; downloading its results failed and no file was written. Run "
                              f"results {job_id} to download them (free).")
            return result, EXIT_ERROR
        return result, 0
    return result, (EXIT_ACTION if done.get("status") == "ready" else EXIT_ERROR)


def cmd_start(client, args):
    # one deadline for the whole command: waiting for the analysis and then for the job share `--wait`
    client.set_wait(args.wait)
    deadline = client.deadline
    try:
        job = wait(client, args.job_id, lambda j: j.get("status") != "analyzing", args.wait)
    except ApiError as err:
        err.job_id = args.job_id
        raise
    if job is None:
        return {"job_id": args.job_id, "note": "Still analyzing: run start again later."}, EXIT_WAITING
    # a ready job starts; one waiting with an error_code (for example after buying credits) is started again; any
    # other status was started before (a second run of this command) and is followed
    if job.get("status") == "ready":
        try:
            client.json("POST", f"/v1/bulk/{urllib.parse.quote(args.job_id)}/start", long=True)
        except OutOfTime:
            return {"job_id": args.job_id, "started": False,
                    "note": f"--wait ran out before the job was started (nothing is held). Run start {args.job_id} "
                            "again."}, EXIT_WAITING
        except ApiError as err:
            if not err.transient():
                err.job_id = args.job_id
                raise
            return {"job_id": args.job_id, "started": "unknown", "error": err.as_json()["error"],
                    "note": "The start may have reached the API. " + _follow_note(args.job_id)}, EXIT_WAITING
    return finish(client, args.job_id, args, deadline)


def cmd_status(client, args):
    try:
        return {"job": summary(client.json("GET", f"/v1/bulk/{urllib.parse.quote(args.job_id)}"))}, 0
    except ApiError as err:
        err.job_id = args.job_id
        raise


def cmd_results(client, args):
    try:
        return {"results_csv": download(client, args.job_id, args.out or default_out(args.job_id))}, 0
    except ApiError as err:
        err.job_id = args.job_id
        raise


def _wait_seconds(text):
    # no request is sent once --wait has run out, so with no time at all the command could send none (not even the start)
    try:
        seconds = int(text)
    except ValueError:
        raise argparse.ArgumentTypeError("must be a whole number of seconds") from None
    if seconds < 1:
        raise argparse.ArgumentTypeError("must be at least 1")
    return seconds


def parser():
    p = argparse.ArgumentParser(prog="validate_list.py", description=__doc__.split("\n\n")[0])
    sub = p.add_subparsers(dest="command", required=True)
    for name, target in (("check", "file"), ("start", "job_id"), ("status", "job_id"), ("results", "job_id")):
        s = sub.add_parser(name)
        s.add_argument(target)
        s.add_argument("--eu", action="store_true", help="use the EU API (the list is stored and checked in the EU)")
        if target == "file":
            s.add_argument("--column", help="the email column: a 1-based index or the header name")
        if name in ("start", "results"):
            s.add_argument("--out", help="where to write the results CSV (default: ./<job_id>-results.csv)")
        if name in ("check", "start"):
            s.add_argument("--wait", type=_wait_seconds, default=DEFAULT_WAIT_S,
                           help=f"seconds to wait for the job (default {DEFAULT_WAIT_S})")
    return p


COMMANDS = {"check": cmd_check, "start": cmd_start, "status": cmd_status, "results": cmd_results}


def main(argv=None, env=None):
    args = parser().parse_args(argv)
    env = os.environ if env is None else env
    try:
        client = Client(api_origin(env, args.eu), api_key(env))
        result, code = COMMANDS[args.command](client, args)
    except ApiError as err:
        print(json.dumps(err.as_json()))
        return EXIT_ERROR
    except OSError as err:
        print(json.dumps({"error": {"code": "file_error", "message": str(err)}}))
        return EXIT_ERROR
    print(json.dumps(result, indent=2))
    return code


if __name__ == "__main__":
    sys.exit(main())
