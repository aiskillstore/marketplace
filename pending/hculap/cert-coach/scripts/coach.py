#!/usr/bin/env python3
"""Cert Coach: free, unofficial practice for the five Claude certification exams.

  coach.py exams                              the exams, their domains and question counts
  coach.py study EXAM [--domain N|--task N.M] notes, study steps and sources for a topic
  coach.py start EXAM [--mode M] [--count N] [--domain N]
                                              start a set and print its first question
                                              modes: diagnostic, practice (default), review, mock
  coach.py next                               print the current question (never its key)
  coach.py answer ID B   (or: answer ID A,C)  grade the question with that ID; in a mock, only record the choice
  coach.py answer ID skip                     give up on it: shows the key, counts as missed
  coach.py finish                             close the set and print the summary
  coach.py status [EXAM]                      progress by domain, reviews due, readiness
  coach.py plan EXAM --date YYYY-MM-DD        a day-by-day plan up to the exam
  coach.py export [FILE] | import FILE [--yes] | reset EXAM --yes
  coach.py quiet [--off]                      hide (or show) the line about who makes this

Progress is one JSON file, ~/.cert-coach/progress.json. Where that folder can't be written (an agent's sandbox), it is
.cert-coach/ in the working folder. CERT_COACH_HOME sets another folder. Nothing is sent anywhere.
Python 3.8+, standard library only.
"""
import argparse
import errno
import hashlib
import json
import os
import random
import re
import sys
import tempfile
import time
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data"
HOME = None                       # set by open_home() before a command touches the progress
LETTERS = "ABCDEFGH"
GAPS = (1, 3, 7, 16, 35)          # days until a question comes back, by how many times in a row it went right
MODES = ("diagnostic", "practice", "review", "mock")
MIN_FOR_LINE = 5                  # questions really answered, in a set seen through, before the summary names the program
MADE_BY = ("Cert Coach is free and unofficial. Szymon Paluch also runs the Certified AI Consultant Program, a paid membership with "
           "selection for people who want to sit the Claude exams without a partner employer (exam fees are separate): "
           "https://szymonpaluch.com/go/coach")


def fail(message):
    raise SystemExit(f"cert-coach: {message}")


def today():
    return date.fromisoformat(os.environ["CERT_COACH_TODAY"]) if os.environ.get("CERT_COACH_TODAY") else date.today()


def exam_ids():
    return sorted(p.stem for p in (DATA / "questions").glob("*.json"))


def load(kind, exam):
    return json.loads((DATA / kind / f"{exam}.json").read_text(encoding="utf-8"))


def exam_id(text):
    known = exam_ids()
    wanted = (text or "").strip().lower()
    if wanted not in known:
        fail(f"unknown exam {text!r}. Use one of: {', '.join(known)}")
    return wanted


# ---- progress ---------------------------------------------------------------------------------

def writable(folder):
    try:
        folder.mkdir(parents=True, exist_ok=True)
        fd, probe = tempfile.mkstemp(dir=str(folder), suffix=".tmp")
    except OSError:
        return False
    os.close(fd)
    os.unlink(probe)
    return True


def open_home():
    """Choose the progress folder. The project's own folder wins once it holds progress, so every agent there shares it."""
    global HOME
    usual, local = Path.home() / ".cert-coach", Path.cwd() / ".cert-coach"
    if os.environ.get("CERT_COACH_HOME"):
        choices = [Path(os.environ["CERT_COACH_HOME"]).expanduser()]
    elif (local / "progress.json").exists():
        choices = [local]
    else:
        choices = [usual, local]
    HOME = next((c for c in choices if writable(c)), None)
    if HOME is None:
        fail(f"can't write to {' or '.join(map(str, choices))}. Set CERT_COACH_HOME to a folder this agent may write to")


def in_project():
    return not os.environ.get("CERT_COACH_HOME") and HOME != Path.home() / ".cert-coach"


def set_up_project():
    """First use of the project's own folder: keep it out of git and start from the usual progress. Call it under the lock."""
    if not in_project():
        return
    if not (HOME / ".gitignore").exists():
        save(HOME / ".gitignore", b"*\n")
    usual = Path.home() / ".cert-coach" / "progress.json"
    if not (HOME / "progress.json").exists() and usual.exists():
        save(HOME / "progress.json", usual.read_bytes())


def where():
    if in_project():
        print(f"[Progress is kept in {HOME}, not in ~/.cert-coach. Run the coach from this folder next time too.]\n")


@contextmanager
def locked():
    """One command at a time: two chats may share the progress. Without a lock nothing is read or written."""
    with open(HOME / "lock", "a+", encoding="utf-8") as f:
        if os.name == "nt":
            import msvcrt

            def lock(kind=msvcrt.LK_NBLCK):
                f.seek(0)
                msvcrt.locking(f.fileno(), kind, 1)
        else:
            import fcntl

            def lock(kind=fcntl.LOCK_EX | fcntl.LOCK_NB):
                fcntl.flock(f, kind)
        for left in range(60, -1, -1):
            try:
                lock()
                break
            except OSError as error:
                if error.errno not in (errno.EACCES, errno.EAGAIN, errno.EDEADLK):
                    fail(f"{HOME} doesn't support file locks ({error}). Set CERT_COACH_HOME to a folder on a local disk")
                if not left:
                    fail("another coach command is still running. Nothing was recorded. Try again")
                time.sleep(0.25)
        try:
            yield
        finally:
            lock(msvcrt.LK_UNLCK if os.name == "nt" else fcntl.LOCK_UN)


def read_state():
    path = HOME / "progress.json"
    if not path.exists():
        return {"version": 1, "exams": {}, "set": None}
    return check_state(parse(path.read_bytes(), path))


def parse(raw, name):
    try:
        return json.loads(raw)  # bytes: UTF-8 and UTF-16, with or without a byte order mark
    except ValueError:
        fail(f"{name} is not valid JSON")


def check_state(state):
    """Accept only a whole, consistent progress file, so that a bad one never replaces good progress."""
    def need(ok, what):
        if not ok:
            fail(f"not a usable Cert Coach progress file: {what}")

    def number(x):
        return isinstance(x, int) and not isinstance(x, bool) and x >= 0

    def day(x):
        try:
            return bool(date.fromisoformat(x))
        except (TypeError, ValueError):
            return False
    known = exam_ids()
    need(isinstance(state, dict) and state.get("version") == 1 and isinstance(state.get("exams"), dict), "wrong format or version")
    for exam, p in state["exams"].items():
        need(exam in known, f"unknown exam {exam!r}")
        need(isinstance(p, dict) and isinstance(p.get("answers"), dict) and isinstance(p.get("sets"), list), f"{exam} is incomplete")
        need(p.get("exam_date") is None or day(p["exam_date"]), f"{exam}, exam date")
        for q, a in p["answers"].items():
            need(isinstance(a, dict) and all(number(a.get(k)) for k in ("seen", "right", "streak"))
                 and isinstance(a.get("last"), bool) and day(a.get("due"))
                 and a["streak"] <= a["right"] <= a["seen"] > 0 and a["last"] == (a["streak"] > 0), f"{exam}, question {q}")
        for x in p["sets"]:
            need(isinstance(x, dict) and day(x.get("on")) and x.get("mode") in MODES and number(x.get("right"))
                 and number(x.get("of")) and x["right"] <= x["of"] > 0, f"{exam}, finished sets")
    s = state.setdefault("set", None)
    if s is not None:
        need(isinstance(s, dict) and s.get("exam") in known and s.get("mode") in MODES and number(s.get("started"))
             and all(isinstance(s.get(k), str) for k in ("code", "edition")), "the open set")
        asked, answers = s.get("questions"), s.get("answers")
        need(isinstance(asked, list) and asked and all(isinstance(q, str) for q in asked) and len(set(asked)) == len(asked),
             "the open set's questions")
        by_id = {q["id"]: q for q in load("questions", s["exam"])["questions"]}
        same = all(q in by_id for q in asked) and edition(by_id, asked) == s["edition"]  # if not, `current` stops the set
        options = {q: len(by_id[q]["options"]) if same else len(LETTERS) for q in asked}
        need(isinstance(answers, list) and len(answers) <= len(asked) and all(
            isinstance(x, list) and all(number(i) and i < options[q] for i in x) and x == sorted(set(x))
            for q, x in zip(asked, answers)), "the open set's answers")
    return state


def save(path, raw):
    """Write a file of the progress folder whole or not at all, readable by its owner only."""
    fd, tmp = tempfile.mkstemp(dir=str(HOME), suffix=".tmp")
    with os.fdopen(fd, "wb") as f:
        f.write(raw)
    os.replace(tmp, path)


def write_state(state):
    save(HOME / "progress.json", json.dumps(state, ensure_ascii=False, indent=1).encode("utf-8"))


def back_up():
    if (HOME / "progress.json").exists():
        copy = HOME / f"progress-{datetime.now():%Y%m%d-%H%M%S-%f}.bak.json"
        save(copy, (HOME / "progress.json").read_bytes())
        print(f"The progress so far is kept in {copy}")


def exam_state(state, exam):
    return state["exams"].setdefault(exam, {"answers": {}, "sets": []})


def record(progress, qid, right):
    a = progress["answers"].setdefault(qid, {"seen": 0, "right": 0, "streak": 0})
    a["seen"] += 1
    a["right"] += right
    a["streak"] = a["streak"] + 1 if right else 0
    a["last"] = bool(right)
    a["due"] = (today() + timedelta(days=GAPS[min(a["streak"], len(GAPS) - 1)] if right else 1)).isoformat()


def is_right(q, picked):
    return picked == sorted(q["answer"])


def due(bank, progress):
    """Questions to repeat. Answers to questions that have left the bank since are kept but not asked."""
    answers = progress["answers"]
    return {q["id"] for q in bank["questions"] if q["id"] in answers and answers[q["id"]]["due"] <= today().isoformat()}


def domain_stats(bank, progress):
    """{domain: (questions in the bank, answered, right on the last try)}"""
    out = {}
    for q in bank["questions"]:
        total, seen, right = out.get(q["domain"], (0, 0, 0))
        a = progress["answers"].get(q["id"])
        out[q["domain"]] = (total + 1, seen + bool(a), right + bool(a and a["last"]))
    return out


# ---- choosing questions -----------------------------------------------------------------------

def share(weights, count):
    """Split `count` over the keys of `weights` in proportion (largest remainder)."""
    total = sum(weights.values()) or 1
    exact = {k: count * w / total for k, w in weights.items()}
    out = {k: int(v) for k, v in exact.items()}
    for k in sorted(exact, key=lambda k: out[k] - exact[k])[:count - sum(out.values())]:
        out[k] += 1
    return out


def need(topics, stats):
    """How much each domain deserves: its weight in the exam times how often answers there go wrong."""
    out = {}
    for d in topics["domains"]:
        _, seen, right = stats.get(d["id"], (0, 0, 0))
        out[d["id"]] = d["weight"] * (1 - (right + 1) / (seen + 2))
    return out


def pick(bank, topics, progress, mode, count, domain, rng):
    pool = [q for q in bank["questions"] if domain is None or q["domain"] == domain]
    if not pool:
        fail(f"no questions in domain {domain}")
    if mode == "mock":
        ids = [q["id"] for q in pool]
        rng.shuffle(ids)
        return ids
    waiting = due(bank, progress)
    if mode == "review":
        rng.shuffle(pool)
        missed = [q["id"] for q in pool if not progress["answers"].get(q["id"], {"last": True})["last"]]
        return (missed + [q["id"] for q in pool if q["id"] in waiting and q["id"] not in missed])[:count]
    count = min(count, len(pool))

    def order(q):  # unseen first, then the ones answered wrong, then the longest waiting
        a = progress["answers"].get(q["id"])
        return (0, "") if a is None else (1, "") if not a["last"] else (2, a["due"])
    rng.shuffle(pool)
    pool.sort(key=order)
    chosen = []
    if mode == "practice":
        chosen = [q["id"] for q in pool if q["id"] in waiting][:count // 3]
    if mode == "diagnostic":
        domains = {d["id"]: d["weight"] for d in topics["domains"] if domain in (None, d["id"])}
        each = 1 if count >= len(domains) else 0
        quota = {k: each + v for k, v in share(domains, count - each * len(domains)).items()}
    else:
        stats = domain_stats(bank, progress)
        quota = share({k: v for k, v in need(topics, stats).items() if domain in (None, k)}, count - len(chosen))
    for k, wanted in quota.items():
        chosen += [q["id"] for q in pool if q["domain"] == k and q["id"] not in chosen][:wanted]
    chosen += [q["id"] for q in pool if q["id"] not in chosen][:count - len(chosen)]
    rng.shuffle(chosen)
    return chosen


# ---- printing ---------------------------------------------------------------------------------

def edition(by_id, asked):
    """Changes when an update of the skill touches one of these questions: a letter may then mean another option."""
    text = json.dumps([[by_id[i][k] for k in ("stem", "options", "answer")] for i in asked], ensure_ascii=False)
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:8]


def current(state):
    s = state["set"]
    if not s:
        fail("no set is running. Begin with: coach.py start EXAM")
    bank = load("questions", s["exam"])
    by_id = {q["id"]: q for q in bank["questions"]}
    if not all(q in by_id for q in s["questions"]) or edition(by_id, s["questions"]) != s["edition"]:
        fail("this version of the skill changed questions of the open set, so it can't go on. "
             "Begin a new one with: coach.py start EXAM --discard")
    return s, bank, by_id


def minutes_used(s):
    return max(0, int(time.time()) - s["started"]) // 60


def show_question(s, bank, by_id, topics=None):
    i = len(s["answers"])
    if i >= len(s["questions"]):
        print("All questions in this set are answered. Next: coach.py finish")
        return
    q = by_id[s["questions"][i]]
    topics = topics or load("topics", s["exam"])
    name = next(d["name"] for d in topics["domains"] if d["id"] == q["domain"])
    print(f"Question {i + 1} of {len(s['questions'])} · {bank['code']} · Domain {q['domain']}: {name}")
    if s["mode"] == "mock":
        print(f"Time used: {minutes_used(s)} of {bank['minutes']} minutes")
    if q["scenario"]:
        print(f"Scenario: {q['scenario']}")
    print(f"\n{q['stem']}\n")
    for letter, option in zip(LETTERS, q["options"]):
        print(f"{letter}) {option}")
    if len(q["answer"]) > 1:
        print(f"\nSelect {len(q['answer'])}. It counts only when every pick is right.")
    print(f"\n[Show this to the user and wait for their answer. Then: coach.py answer {q['id']}-{s['code']} <letters>]")


def percent(right, seen):
    return f"{round(100 * right / seen)}%" if seen else "–"


def readiness(topics, stats):
    seen = sum(s for _, s, _ in stats.values())
    total = sum(t for t, _, _ in stats.values())
    known = [d for d in topics["domains"] if stats.get(d["id"], (0, 0, 0))[1]]
    if not known:
        return None, "nothing answered yet: start with a diagnostic set"
    score = sum(d["weight"] * stats[d["id"]][2] / stats[d["id"]][1] for d in known) / sum(d["weight"] for d in known)
    thin = [d["id"] for d in topics["domains"] if stats.get(d["id"], (0, 0, 0))[1] < 3]
    if seen < total / 2 or thin:
        return score, "too early to tell: answer at least half of the bank and three questions in every domain"
    weak = [str(d["id"]) for d in known if stats[d["id"]][2] / stats[d["id"]][1] < 0.7]
    if score >= 0.8 and not weak:
        return score, "on track: confirm it with a full timed mock"
    return score, "keep going" + (f": work on domain {', '.join(weak)}" if weak else ": aim for 80% or more")


# ---- commands ---------------------------------------------------------------------------------

def cmd_exams(a):
    for exam in exam_ids():
        bank, topics = load("questions", exam), load("topics", exam)
        print(f"{exam}  {bank['name']} ({bank['code']}): {len(bank['questions'])} questions, "
              f"{sum(len(d['tasks']) for d in topics['domains'])} topics. Guide: {bank['guide']['edition']}")
        for d in topics["domains"]:
            print(f"    {d['id']}. {d['name']} ({d['weight']:g}%)")


def cmd_study(a):
    topics = load("topics", exam_id(a.exam))
    if a.task and not re.fullmatch(r"\d+\.\d+", a.task):
        fail("--task takes a topic number such as 2.3. See them with: coach.py study EXAM")
    domain = int(a.task.split(".")[0]) if a.task else a.domain
    chosen = [d for d in topics["domains"] if domain in (None, d["id"])]
    if not chosen or (a.task and all(t["id"] != a.task for t in chosen[0]["tasks"])):
        fail("no such topic. See: coach.py study EXAM")
    print(f"{topics['name']} ({topics['code']}). Official guide, {topics['guide']['edition']}: {topics['guide']['url']}")
    for d in chosen:
        print(f"\n## {d['id']}. {d['name']} ({d['weight']:g}% of the exam)")
        for t in d["tasks"]:
            if a.task and t["id"] != a.task:
                continue
            print(f"\n{t['id']} {t['name']}")
            if domain is None:
                continue
            for note in t["notes"]:
                print(f"- {note['text']}\n  Sources: {' '.join(note['sources'])}")
        if domain is not None and not a.task:
            print("\nStudy steps")
            for i, step in enumerate(d["study"], 1):
                print(f"{i}. {step}")
    if domain is None:
        print("\n[Notes for one domain: coach.py study EXAM --domain N]")


def cmd_start(a):
    exam = exam_id(a.exam)
    state = read_state()
    if state["set"] and not a.discard:
        s = state["set"]
        fail(f"a {s['mode']} set for {s['exam']} is open ({len(s['answers'])} of {len(s['questions'])} answered). "
             "Go on with `next`, close it with `finish`, or drop it with `start ... --discard`")
    if a.count is not None and a.count < 1:
        fail("--count must be 1 or more")
    bank, topics = load("questions", exam), load("topics", exam)
    if a.domain is not None and a.domain not in {d["id"] for d in topics["domains"]}:
        fail(f"{exam} has domains 1 to {len(topics['domains'])}")
    rng = random.Random(a.seed)
    asked = pick(bank, topics, exam_state(state, exam), a.mode, a.count or 10, a.domain, rng)
    if not asked:
        if state["set"]:
            state["set"] = None
            write_state(state)
        print("Nothing to review: no question is due and none was answered wrong.")
        return
    by_id = {q["id"]: q for q in bank["questions"]}
    state["set"] = {"exam": exam, "mode": a.mode, "questions": asked, "answers": [], "started": int(time.time()),
                    "code": os.urandom(3).hex(), "edition": edition(by_id, asked)}
    write_state(state)
    where()
    show_question(state["set"], bank, by_id, topics)


def cmd_next(a):
    show_question(*current(read_state()))


def cmd_answer(a):
    state = read_state()
    s, bank, by_id = current(state)
    (qid, _, code), given = a.answer[0].lower().partition("-"), a.answer[1:]
    asked = s["questions"]
    if qid not in by_id or not code or not given:
        fail("say which question: coach.py answer ID LETTERS. The ID is in the last line of the question. Nothing was recorded")
    if code != s["code"]:
        fail("that question was asked in another set. Nothing was recorded. See the open one with: coach.py next")
    if len(s["answers"]) == len(asked) or qid != asked[len(s["answers"])]:
        fail(f"{qid} is " + ("already answered" if qid in asked[:len(s["answers"])] else "not the open question") +
             ". Nothing was recorded. See where the set is with: coach.py next")
    q = by_id[qid]
    skipped = [x.lower() for x in given] == ["skip"]
    letters = [] if skipped else sorted({c for c in "".join(given).upper() if c.isalnum()})
    valid = LETTERS[:len(q["options"])]
    if not skipped and (not letters or any(c not in valid for c in letters)):
        fail(f"answer with letters {valid[0]} to {valid[-1]}, or skip")
    if not skipped and len(letters) != len(q["answer"]):
        fail(f"this question takes {len(q['answer'])} answer(s), got {len(letters)}. Nothing was recorded")
    s["answers"].append([LETTERS.index(c) for c in letters])
    if s["mode"] == "mock":  # graded by finish, so that neither status nor the file tells before that
        write_state(state)
        print("Recorded. A mock gives no feedback until the end.\n")
        show_question(s, bank, by_id)
        return
    right = is_right(q, s["answers"][-1])
    record(exam_state(state, s["exam"]), qid, right)
    write_state(state)
    key = ", ".join(LETTERS[i] for i in sorted(q["answer"]))
    if skipped:
        print(f"Skipped, counted as missed. Correct: {key}")
    else:
        print(f"{'Right' if right else 'Wrong'}. Correct: {key}. Picked: {', '.join(letters)}")
    explain(q)
    score = sum(is_right(by_id[i], x) for i, x in zip(asked, s["answers"]))
    print(f"\nTopic {q['task']}. Score so far: {score} of {len(s['answers'])}")
    print("[Next: coach.py " + ("next]" if len(s["answers"]) < len(asked) else "finish]"))


def explain(q):
    print(f"\n{q['explanation']}")
    if q["sources"]:
        print(f"\nSources: {' '.join(q['sources'])}")


def cmd_finish(a):
    state = read_state()
    s, bank, by_id = current(state)
    topics = load("topics", s["exam"])
    done = [(by_id[i], picked, is_right(by_id[i], picked)) for i, picked in zip(s["questions"], s["answers"])]
    if not done:
        state["set"] = None
        write_state(state)
        print("Set closed. Nothing was answered, so there is no summary.")
        return
    right = sum(ok for _, _, ok in done)
    print(f"{bank['name']} ({bank['code']}) · {s['mode']} · {right} of {len(done)} right ({percent(right, len(done))})")
    if len(done) < len(s["questions"]):
        print(f"Closed early: {len(s['questions']) - len(done)} not answered.")
    if s["mode"] == "mock":
        print(f"Time: {minutes_used(s)} minutes, limit {bank['minutes']}.")
    rows = []
    for d in topics["domains"]:
        here = [ok for q, _, ok in done if q["domain"] == d["id"]]
        if here:
            rows.append((sum(here) / len(here), -d["weight"], d, sum(here), len(here)))
            print(f"  {d['id']}. {d['name']} ({d['weight']:g}%): {sum(here)} of {len(here)}")
    missed = [(q, picked) for q, picked, ok in done if not ok]
    if missed:
        names = {t["id"]: t["name"] for d in topics["domains"] for t in d["tasks"]}
        print("\nTopics to go over")
        for task in sorted({q["task"] for q, _ in missed}):
            print(f"  {task} {names[task]}")
        if s["mode"] == "mock":
            print("\nMissed questions, for you to go through with the user one at a time")
            for q, picked in missed:
                print(f"\n### {q['task']} {q['scenario']}\n{q['stem']}")
                for i, option in enumerate(q["options"]):
                    if i in picked or i in q["answer"]:
                        print(f"{LETTERS[i]}) {option} [{'correct' if i in q['answer'] else 'picked'}]")
                explain(q)
        worst = min(rows, key=lambda r: r[:2])[2]
        print(f"\nNext: coach.py study {s['exam']} --domain {worst['id']}, then practise that domain. "
              "Missed questions come back tomorrow.")
    progress = exam_state(state, s["exam"])
    if s["mode"] == "mock":
        for q, _, ok in done:
            record(progress, q["id"], ok)
    progress["sets"].append({"on": today().isoformat(), "mode": s["mode"], "right": right, "of": len(done)})
    _, verdict = readiness(topics, domain_stats(bank, progress))
    print(f"\nReadiness: {verdict}. This is a study estimate, not Anthropic's scoring.")
    print(f"Full timed mock in the browser: {bank['mock']}?utm_source=cert-coach&utm_medium=summary")
    if len(done) == len(s["questions"]) and sum(1 for _, picked, _ in done if picked) >= MIN_FOR_LINE and not state.get("quiet") and state.get("line_on") != today().isoformat():
        print(f"\n{MADE_BY}")
        state["line_on"] = today().isoformat()
    state["set"] = None
    write_state(state)


def cmd_status(a):
    state = read_state()
    exams = [exam_id(a.exam)] if a.exam else [e for e, p in state["exams"].items() if p["answers"] or p.get("exam_date")]
    where()
    if not exams and not state["set"]:
        print("No progress yet. Begin with: coach.py start EXAM --mode diagnostic")
    for exam in exams:
        bank, topics = load("questions", exam), load("topics", exam)
        progress = state["exams"].get(exam, {"answers": {}, "sets": []})
        stats = domain_stats(bank, progress)
        score, verdict = readiness(topics, stats)
        seen = sum(s for _, s, _ in stats.values())
        print(f"{bank['name']} ({bank['code']}): {seen} of {len(bank['questions'])} questions seen, {len(due(bank, progress))} due for review")
        for d in topics["domains"]:
            total, s, r = stats.get(d["id"], (0, 0, 0))
            print(f"  {d['id']}. {d['name']} ({d['weight']:g}%): {r} of {s} right on the last try ({percent(r, s)}), {total - s} new")
        if score is not None:
            print(f"  Weighted by domain: {round(100 * score)}%")
        print(f"  Readiness: {verdict}. A study estimate, not Anthropic's scoring.")
        for last in progress["sets"][-3:]:
            print(f"  {last['on']} {last['mode']}: {last['right']} of {last['of']}")
        if progress.get("exam_date"):
            print(f"  Exam date: {progress['exam_date']} ({(date.fromisoformat(progress['exam_date']) - today()).days} days)")
    s = state["set"]
    if s:
        print(f"\nOpen set: {s['mode']}, {s['exam']}, {len(s['answers'])} of {len(s['questions'])} answered. Go on with: coach.py next")


def cmd_plan(a):
    exam = exam_id(a.exam)
    try:
        exam_day = date.fromisoformat(a.date)
    except ValueError:
        fail("give the date as YYYY-MM-DD")
    days = (exam_day - today()).days
    if days < 1:
        fail("the exam date has to be in the future")
    state = read_state()
    bank, topics = load("questions", exam), load("topics", exam)
    progress = exam_state(state, exam)
    progress["exam_date"] = exam_day.isoformat()
    write_state(state)
    needs = need(topics, domain_stats(bank, progress))
    closing = [d for d, _ in zip(("mock", "review"), range(min(2, days - 1)))]
    study_days = days - len(closing)
    ranked = sorted(topics["domains"], key=lambda d: -needs[d["id"]])
    kept = ranked[:study_days]
    extra = share({d["id"]: needs[d["id"]] for d in kept}, study_days - len(kept))
    print(f"{bank['name']} ({bank['code']}): {days} day(s) until {exam_day.isoformat()}")
    if len(kept) < len(ranked):
        print("Too few days for every domain, so the plan takes the ones that cost you most points.")
    if not progress["answers"]:
        print("Based on the exam's weights only. Run a diagnostic set first and the plan follows your weak spots.")
    day = today()

    def span(length):
        nonlocal day
        first, day = day, day + timedelta(days=length)
        last = day - timedelta(days=1)
        return first.isoformat() if length == 1 else f"{first.isoformat()} to {last.isoformat()}"
    for d in kept:
        print(f"\n{span(1 + extra[d['id']])}: {d['id']}. {d['name']} ({d['weight']:g}%)")
        for step in d["study"]:
            print(f"  - {step}")
    if "mock" in closing:
        print(f"\n{span(1)}: full timed mock ({len(bank['questions'])} questions, {bank['minutes']} minutes), "
              "then the explanations of everything you missed")
    if "review" in closing:
        print(f"\n{span(1)}: a short review set and the exam-day details. Nothing new.")
    print("\nEvery study day also takes 10 practice questions. Questions you miss come back the next day.")


def cmd_export(a):
    text = json.dumps(read_state(), ensure_ascii=False)
    if a.file:
        Path(a.file).write_text(text, encoding="utf-8")
        print(f"Progress saved to {a.file}")
    else:
        print(text)


def cmd_import(a):
    state = check_state(parse(a.raw, "the file"))
    if not a.yes and read_state()["exams"]:
        fail("there is progress here already. Add --yes to replace it")
    back_up()
    write_state(state)
    print("Progress imported.")


def cmd_reset(a):
    exam = exam_id(a.exam)
    if not a.yes:
        fail(f"this deletes your progress for {exam}. Add --yes to confirm")
    state = read_state()
    back_up()
    state["exams"].pop(exam, None)
    if state["set"] and state["set"]["exam"] == exam:
        state["set"] = None
    write_state(state)
    print(f"Progress for {exam} deleted.")


def cmd_quiet(a):
    state = read_state()
    state["quiet"] = not a.off
    write_state(state)
    print("The line about who makes this coach is " + ("back." if a.off else "off."))


def main():
    for stream in (sys.stdout, sys.stderr):  # a Windows console may default to a code page without these characters
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="command", required=True)

    def add(name, run, *args):
        c = sub.add_parser(name)
        c.set_defaults(run=run)
        for flags, kw in args:
            c.add_argument(*flags, **kw)
    exam, domain, yes = (("exam",), {}), (("--domain",), {"type": int}), (("--yes",), {"action": "store_true"})
    add("exams", cmd_exams)
    add("study", cmd_study, exam, domain, (("--task",), {}))
    add("start", cmd_start, exam, domain, (("--mode",), {"choices": MODES, "default": "practice"}),
        (("--count",), {"type": int}), (("--seed",), {"type": int}), (("--discard",), {"action": "store_true"}))
    add("next", cmd_next)
    add("answer", cmd_answer, (("answer",), {"nargs": "+", "metavar": "ID LETTERS"}))
    add("finish", cmd_finish)
    add("status", cmd_status, (("exam",), {"nargs": "?"}))
    add("plan", cmd_plan, exam, (("--date",), {"required": True}))
    add("export", cmd_export, (("file",), {"nargs": "?"}))
    add("import", cmd_import, (("file",), {}), yes)
    add("reset", cmd_reset, exam, yes)
    add("quiet", cmd_quiet, (("--off",), {"action": "store_true"}))
    a = p.parse_args()
    try:
        if a.run in (cmd_exams, cmd_study):
            return a.run(a)
        if a.run is cmd_import:  # before the lock: a pipe may take its time
            a.raw = sys.stdin.buffer.read() if a.file == "-" else Path(a.file).read_bytes()
        open_home()
        with locked():
            set_up_project()
            a.run(a)
    except OSError as error:
        fail(error)


if __name__ == "__main__":
    main()
