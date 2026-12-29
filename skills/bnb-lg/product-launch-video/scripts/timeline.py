"""One beat clock feeds the animation, sound designer, editor and QA."""

from pathlib import Path
import math, json, re, csv

TYPES = {
    "gallery": ("title",),
    "card": ("title", "subtitle"),
    "hook": ("title", "subtitle"),
    "canvas": ("title", "subtitle", "button", "done"),
    "sample": ("title", "colors", "points"),
    "code": ("title", "button", "lines", "done"),
    "prompt": ("title", "input", "button", "done"),
    "choices": ("title", "options", "selected"),
    "terminal": ("title", "command", "lines"),
    "reveal": ("title", "subtitle"),
    "focus": ("title", "subtitle", "media", "target"),
    "compare": ("title", "media", "after", "left", "right"),
    "result": ("title", "subtitle", "rows"),
    "end": (),
}


def need(v, msg):
    if not v:
        raise ValueError(msg)


def check_text(v):
    return isinstance(v, str) and v.strip() and not any(ord(i) < 32 for i in v)


def ishex(s):
    return isinstance(s, str) and re.fullmatch("[0-9a-fA-F]{6}", s)


def load(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    return compile_plan(data)


def compile_plan(b):
    need(isinstance(b, dict), "Supply a product object")
    need(
        b.get("category", "other")
        in ("physical", "software", "platform", "tool", "service", "skill", "mcp", "other"),
        "Unknown product category",
    )

    def guard(value):
        if isinstance(value, dict):
            for key, val in value.items():
                clean = re.sub(r"[^a-z0-9]", "", str(key).lower())
                need(
                    clean
                    not in {
                        "authorization",
                        "token",
                        "accesstoken",
                        "refreshtoken",
                        "cookie",
                        "password",
                        "secret",
                        "privatekey",
                        "secretkey",
                    }
                    and not clean.endswith("apikey"),
                    "Do not include credentials in project fields",
                )
                guard(val)
        elif isinstance(value, list):
            for entry in value:
                guard(entry)
        elif isinstance(value, float):
            need(math.isfinite(value), "Invalid numeric field")

    guard(b)
    text = json.dumps(b, ensure_ascii=False)
    need(
        not re.search(
            r"(?i)(?:sk-[a-z0-9_-]{14,}|gh[pousr]_[a-z0-9]{12,}|bearer +[^ ]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY|(?:api[ _-]?key|password) *[=:])",
            text,
        ),
        "Possible credential in brief. Remove sensitive data before review.",
    )
    for key in ("brand", "feature", "cta", "status"):
        need(check_text(b.get(key)), key + " is required")
    need(b["status"] in ("concept", "beta", "live"), "status must be concept, beta or live")
    if b["status"] != "concept":
        need(check_text(b.get("evidence")), "Record the approved launch source in evidence")
    for k in ("accent", "ink", "paper"):
        need(ishex(b.get(k)), k + " must be 6 hexadecimal digits")
    need(b.get("art", "signal") in ("sunset", "signal", "orbit", "clock"), "unknown art preset")
    need(b.get("theme", "dark") in ("dark", "light"), "theme must be dark or light")
    need(b.get("locale", "en") in ("zh", "en"), "locale must be zh or en")
    if "logo" in b:
        need(check_text(b["logo"]), "Logo must be a local path")
    bpm = float(b.get("bpm", 120))
    fps = 30
    offset = float(b.get("offset_ms", 0))
    need(90 <= bpm <= 145 and abs(offset) <= 200, "Check tempo or phase")

    def at(beat):
        return round((beat * 60 / bpm + offset * 0.001) * fps)

    def validate_xy(q):
        return (
            type(q) is list
            and len(q) == 2
            and all(isinstance(x, (float, int)) and 0.03 < x < 0.97 for x in q)
        )

    items = b.get("shots")
    need(isinstance(items, list) and 4 <= len(items) <= 14, "Use 4 to 14 shots")
    need(
        all(isinstance(i, dict) and isinstance(i.get("type"), str) for i in items),
        "Each shot needs a type",
    )
    need(items[0]["type"] == "hook" and items[-1]["type"] == "end", "Start on hook and close on end")
    need(
        any(
            i["type"]
            in ("canvas", "prompt", "choices", "sample", "terminal", "focus", "compare", "code")
            for i in items
        )
        or any(i["type"] == "reveal" and i.get("media") for i in items[1:-1]),
        "Show an interaction or product in use",
    )
    need(
        any(i["type"] in ("reveal", "result", "compare", "code") for i in items[1:-1]),
        "Show the outcome",
    )
    beats = 0
    events = []
    shots = []
    for idx, s in enumerate(items):
        k = s["type"]
        tag = f"{idx + 1:02d}-{k}"
        need(k in TYPES, tag + " unknown scene type")
        layouts = {
            "hook": ["optic"],
            "canvas": ["player"],
            "reveal": ["film"],
            "card": ["horizon", "iris", "screen", "stripes"],
        }
        if "layout" in s or k == "card":
            need(s.get("layout") in layouts.get(k, []), tag + " choose a compatible layout")
        if s.get("layout") in ("optic", "player"):
            need(
                not any(name in s for name in ("fit", "media", "caption")),
                tag + " procedural layout does not accept media or caption",
            )
        if s.get("layout") == "film":
            need("palette" not in s, tag + " film leaves the artwork clean")
        if "portrait_caption" in s:
            need(check_text(s["portrait_caption"]), tag + " invalid portrait caption")
        if k == "gallery":
            need(
                isinstance(s.get("films"), list)
                and len(s["films"]) == 3
                and all(check_text(name) for name in s["films"]),
                tag + " needs three short film names",
            )
        if "after" in s:
            need(k in ("compare", "focus"), tag + " after requires compare or focus")
        if "media" in s:
            need(
                k in ("hook", "canvas", "sample", "result", "reveal", "compare", "focus"),
                tag + " has no media slot",
            )
        if "fit" in s:
            need(
                k in ("hook", "canvas", "result") and s["fit"] in ("cover", "contain"),
                tag + " check fit mode",
            )
        if "zoom" in s:
            need(k == "focus" and 1 <= float(s["zoom"]) <= 2.3, tag + " check zoom")
        if "palette" in s:
            need(
                k == "reveal" and 3 <= len(s["palette"]) <= 6 and all(ishex(c) for c in s["palette"]),
                tag + " needs 3–6 swatches",
            )
        if "caption" in s:
            need(k == "hook" and check_text(s["caption"]), tag + " check caption")
        for key in TYPES[k]:
            need(key in s, tag + " missing " + key)
            if key not in ("colors", "points", "options", "selected", "lines", "target", "rows"):
                need(check_text(s[key]), tag + " bad " + key)
        need(
            isinstance(s.get("beats"), int) and 4 <= s["beats"] <= 20, tag + " requires 4–20 whole beats"
        )
        n = s["beats"]
        start = at(beats) if idx else 0
        end = at(beats + n)
        need(end - start >= 44, tag + " too short")
        scene = {**s, "id": tag, "start": start, "end": end, "at": {}, "index": idx}

        def mark(key, beat, sound, event=None):
            f = start if beat == 0 else at(beats + beat)
            need(start <= f < end, tag + " event beyond scene")
            scene["at"][key] = f
            events.append(dict(frame=f, event=event or key, shot=tag, sound=sound))

        mark(
            "cut",
            0,
            {"hook": "hit", "end": "end", "result": "notify", "reveal": "reveal"}.get(k, "whoosh"),
            k + " entrance",
        )
        if k in ("card", "gallery"):
            mark("line", 1, "tick")
            if s.get("layout") in ("optic", "player"):
                need(
                    not any(name in s for name in ("fit", "media", "caption")),
                    tag + " procedural layout does not accept media or caption",
                )
        if s.get("layout") == "film":
            need("palette" not in s, tag + " film leaves the artwork clean")
        if "portrait_caption" in s:
            need(check_text(s["portrait_caption"]), tag + " invalid portrait caption")
        if k == "gallery":
            mark("select", 2, "tick")
        elif k == "end":
            need(idx == len(items) - 1, "end can only close the film")
        elif k in ("hook", "reveal", "result"):
            mark("line", 1, "tick")
            if k == "reveal" and "palette" in s:
                need(n >= len(s["palette"]) + 2, tag + " allow time to reveal colors")
                for j in range(len(s["palette"])):
                    mark("swatch" + str(j), 2 + j * 0.75, "tick")
            if k == "result":
                need(
                    isinstance(s["rows"], list)
                    and 1 <= len(s["rows"]) <= 4
                    and all(
                        isinstance(pair, list) and len(pair) == 2 and all(check_text(z) for z in pair)
                        for pair in s["rows"]
                    ),
                    tag + " needs label/value pairs",
                )
                for j in range(len(s["rows"])):
                    mark("row" + str(j), 1.6 + j * 0.5, "tick")
        elif k == "sample":
            need(
                3 <= len(s["colors"]) <= 6
                and len(s["points"]) == len(s["colors"])
                and all(ishex(x) for x in s["colors"])
                and all(validate_xy(p) for p in s["points"]),
                tag + " use 3–6 colors and matching points",
            )
            need(n > len(s["colors"]), tag + " allow at least one beat per color and a hold")
            for j in range(len(s["colors"])):
                mark("pick" + str(j), 1 + j, "tick")
        elif k in ("code", "terminal"):
            need(
                isinstance(s["lines"], list)
                and 1 <= len(s["lines"]) <= 7
                and all(check_text(z) for z in s["lines"]),
                tag + " use 1–7 short lines",
            )
            if k == "code":
                need(n >= 4 + 0.43 * (len(s["lines"]) - 1), tag + " allow more time for code")
            if k == "terminal":
                need(n >= max(7, 3 + 0.85 * len(s["lines"])), tag + " terminal requires 7+ beats")
                mark("click", round(n * 0.48), "click", "execute")
            else:
                mark("click", n - 2, "click", "button pressed")
            for j in range(len(s["lines"])):
                pos = (round(n * 0.48) + 0.45) if k == "terminal" else 0.55
                each = min(
                    0.75,
                    ((n - 1.65 if k == "terminal" else n - 2.6) - pos) / max(1, len(s["lines"]) - 1),
                )
                mark("row" + str(j), pos + j * each, "tick")
        elif k == "choices":
            need(
                type(s["selected"]) is int
                and n >= len(s["options"]) + 1
                and 2 <= len(s["options"]) <= 4
                and 0 <= s["selected"] < len(s["options"])
                and all(
                    isinstance(pair, list) and len(pair) == 2 and all(check_text(z) for z in pair)
                    for pair in s["options"]
                ),
                tag + " check options / zero based selected",
            )
            for j in range(len(s["options"])):
                mark("row" + str(j), 0.5 + j * 0.5, "tick")
            mark("click", n - 2, "click", "select option")
        elif k == "compare":
            mark("sliding", 1, "click")
            mark("stop", n - 1.5, "tick")
        elif k in ("focus", "prompt", "canvas"):
            if k == "focus":
                q = s["target"]
                need(
                    len(q) == 4
                    and all(0 <= x <= 1 for x in q)
                    and q[2] > 0.01
                    and q[3] > 0.01
                    and q[0] + q[2] <= 1
                    and q[1] + q[3] <= 1,
                    tag + " target outside source",
                )
            mark("click", n - 2.5 if k == "focus" else n - 2, "click", "control activated")
        if k in ("terminal", "prompt"):
            words = s["command" if k == "terminal" else "input"]
            click = scene["at"]["click"]
            first = at(beats + 0.7)
            last = click - 8
            need(
                1 <= len(words) <= last - first + 1, tag + " too many characters for the typing interval"
            )
            for j, letter in enumerate(words):
                key = "key" + str(j)
                fr = first + round(j * (last - first) / max(1, len(words) - 1))
                scene["at"][key] = fr
                events.append(dict(frame=fr, shot=tag, event=key, sound="key"))
        for key in ("media", "after"):
            if key in s:
                need(check_text(s[key]), tag + " invalid media reference")
        shots.append(scene)
        beats += n
    frames = at(beats)
    need(
        12 * fps <= frames <= 60 * fps,
        "Choose shot lengths totaling 12–60 seconds including phase offset",
    )
    events.sort(key=lambda x: x["frame"])
    return dict(
        fps=fps,
        bpm=bpm,
        offset_ms=offset,
        frames=frames,
        events=events,
        shots=shots,
        brand={k: v for k, v in b.items() if k != "shots"},
    )


def write(plan, out):
    (out / "plan.json").write_text(json.dumps(plan, ensure_ascii=False, indent=2))
    with (out / "cues.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["frame", "event", "shot", "sound"])
        w.writeheader()
        w.writerows(plan["events"])
    with (out / "beats.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(
            [
                "shot",
                "start_frame",
                "end_exclusive",
                "seconds_in",
                "seconds_out",
                "first_beat",
                "beats",
                "layout",
            ]
        )
        beat = 0
        for s in plan["shots"]:
            w.writerow(
                [
                    s["id"],
                    s["start"],
                    s["end"],
                    round(s["start"] / 30, 5),
                    round(s["end"] / 30, 5),
                    beat,
                    s["beats"],
                    s.get("layout", s["type"]),
                ]
            )
            beat += s["beats"]
