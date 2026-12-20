"""Room timing and registration maths. All times are local, same day."""
from datetime import datetime


def options(args):
    return {k: getattr(args, k) for k in ("venue_limit","seating","ticket","show_rate","cautious_rate")
            if getattr(args, k) is not None}


def policy(seats, fmt, *, planning=False):
    ticket = seats.get("ticket", "free")
    seating = seats.get("seating", "seated")
    if ticket not in ("free","paid") or seating not in ("seated","standing"):
        raise ValueError("Check ticket and seating.")
    flexible = seating == "standing" and fmt.strip().lower() not in ("dinner","workshop")
    limit = seats.get("venue_limit", None if flexible else seats.get("capacity"))
    if not (planning and "venue_limit" not in seats and "capacity" not in seats) and (type(limit) is not int or limit < 1):
        raise ValueError("Set a positive --venue-limit for this room.")
    rate = seats.get("show_rate", 80 if ticket == "paid" else 50)
    high = seats.get("cautious_rate", 100 if ticket == "paid" else 65)
    if type(rate) is not int or type(high) is not int or not 1 <= rate <= high <= 100:
        raise ValueError("Use whole percentages: 1 <= show rate <= cautious rate <= 100.")
    return dict(ticket=ticket, flexible=flexible, venue_limit=limit, show_rate=rate, cautious_rate=high)


def forecast(seats, fmt):
    result = policy(seats, fmt)
    confirmed, held, offers = (seats[k] for k in ("confirmed","held","offers"))
    chairs, limit = seats["capacity"], result["venue_limit"]
    if not result["flexible"]:
        limit = min(chairs, limit)
    rate = result["cautious_rate"] if result["flexible"] else 100
    # Holds are reserved in full. Count every live offer as accepted.
    high = held + ((confirmed + offers)*rate + 99)//100
    ceiling = max(0, (limit-held)*100//rate)
    result.update(expected=(confirmed*result["show_rate"]+50)//100, cautious=high,
                  standing=max(0, high-chairs) if result["flexible"] else 0,
                  registration_limit=ceiling, available=max(0,ceiling-confirmed-offers),
                  deficit=max(0,high-limit))
    return result


def booking_status(s):
    if s["deficit"]:
        if s["flexible"]:
            return (f"BLOCKED: Cautious forecast {s['cautious']} exceeds the venue limit "
                    f"by {s['deficit']}. Stop bookings and arrange more space or a second session.")
        return (f"BLOCKED: Room short by {s['deficit']} seats. Stop bookings. "
                "Secure a larger room or agree releases with affected guests. Recheck all counts.")
    if not s["available"]:
        return "Waitlist only. Close registration and offer released places one at a time."
    if s["flexible"]:
        return f"Up to {s['available']} more registrations. Stop entry at {s['venue_limit']} guests."
    return f"Free to offer: {s['available']}."


def seat_check(event, data):
    seats = event.get("seats", {})
    data["seats"] = seats.copy()
    try:
        checked = datetime.fromisoformat(seats.get("checked_at") or "").tzinfo is not None
    except (TypeError, ValueError):
        checked = False
    values = [seats.get(k) for k in ("capacity","confirmed","held","offers")]
    errors = []
    if not checked or any(type(v) is not int or v < 0 for v in values) or not values[0]:
        return ["BLOCKED: Recheck seats with change: --capacity N --confirmed N --held N --offers N. "
                "For standing add --seating standing --venue-limit N. Stop bookings."]
    try:
        result = forecast(seats, event.get("format","meetup"))
    except ValueError as exc:
        return ["BLOCKED: Recheck seats. " + str(exc)]
    data["seats"].update(result)
    if result["deficit"]:
        errors.append(booking_status(result))
    return errors


def registrations(target, rates, current, capacity, confirmed, data, held=0, offers=0, replacements=0, waitlisted=None,
                  fmt="meetup", settings=None):
    if min(target, capacity) < 1 or min(current, held, offers, replacements) < 0:
        raise ValueError("Use positive targets and capacity, and non-negative counts.")
    if rates is not None and (len(rates) != 3 or sorted(set(rates)) != rates or not 0 < rates[0] < rates[-1] <= 100):
        raise ValueError("Use three rising percentages from 1 to 100, for example --rates 40,50,60.")
    if confirmed is None:
        if replacements or waitlisted is not None:
            raise ValueError("Set --confirmed before modelling releases or a waitlist.")
        if offers > current:
            raise ValueError("Offers cannot exceed applications.")
    else:
        pending = current - confirmed - offers
        if waitlisted is None:
            waitlisted = pending
        if confirmed < 0 or not 0 <= waitlisted <= pending or replacements > min(confirmed, waitlisted):
            raise ValueError("Check applications, confirmed, offers, waitlist and replacement counts.")
    counts = dict(capacity=capacity, confirmed=confirmed or 0, held=held, offers=offers, **(settings or {}))
    result = forecast(counts, fmt)
    rate, high = result["show_rate"], result["cautious_rate"]
    ceiling = result["registration_limit"]
    if confirmed is None:
        result.update(available=None, expected=None, cautious=None, standing=None)
    data.update(target=target, capacity=capacity, current=current, applications=current,
                confirmed=confirmed, waitlisted=waitlisted, held=held, offers=offers, **result, scenarios=[])
    mode = "standing allowed" if result["flexible"] else "seat required"
    lines = [f"Seats: {capacity}. Venue limit: {result['venue_limit']}. Entry: {mode}. Ticket: {result['ticket']}.",
             f"Applications: {current}. Confirmed: {confirmed if confirmed is not None else 'unknown'}. "
             f"Held: {held}. Live offers: {offers}."]
    need = (target*100+rate-1)//rate
    if result["flexible"]:
        lines.append(f"Goal: {target} guests. At {rate}%: {need} registrations. Booking limit: {ceiling}.")
    else:
        lines.append(f"Goal: {target} guests. Booking limit: {ceiling}. Reconfirm two days before.")
    if confirmed is None:
        lines.append("REVIEW: Set --confirmed to estimate attendance. Check the waitlist separately.")
    else:
        lines.append(f"Waitlisted: {waitlisted}. Expected at {rate}%: {result['expected']}.")
        if result["flexible"]:
            lines.append(f"Cautious at {high}%: {result['cautious']}. May need to stand: {result['standing']}.")
        else:
            lines.append(f"Places needed including holds and offers: {result['cautious']}.")
    low = 78 if result["ticket"] == "paid" else 40
    for rate in rates or [low, rate, high]:
        need = (target * 100 + rate - 1) // rate
        gap = None if confirmed is None else max(0, need-confirmed)
        expected = None if confirmed is None else (confirmed*rate+50)//100
        fits = need <= ceiling
        data["scenarios"].append(dict(rate=rate, needed=need, remaining=gap, expected=expected,
                                      expected_attendance=expected, fits=fits))
        if rates:
            lines.append(f"  At {rate}%: need {need} registrations, expect {expected if expected is not None else '?'}. "
                         + ("Target fits." if fits else "Above booking limit."))
    if confirmed is not None or result["deficit"]:
        if confirmed is None:
            lines.append("BLOCKED: Holds and live offers alone exceed the limit.")
        else:
            lines.append(booking_status(result))
    if replacements:
        data["replacement_scenario"] = dict(released=replacements, accepted=replacements,
                                             confirmed=confirmed, waitlisted=waitlisted-replacements)
        lines.append(f"If {replacements} cancel and as many accept, confirmations stay at {confirmed}.")
    return lines


def minutes(value):
    try:
        v = datetime.strptime(value, "%H:%M")
    except (ValueError, TypeError):
        raise ValueError("Use local time in HH:MM format, for example 18:30.")
    return v.hour * 60 + v.minute


def clock(n):
    return f"{n//60:02}:{n%60:02}"


def starter(start, end, clear, modules, pitch_count=None, judges=0, pitch_mode=None):
    if not start or not end:
        raise ValueError("Give both times: --start 18:00 --end 20:00. Include pack-up time.")
    total = minutes(end) - minutes(start) - clear
    if clear < 0 or total < 20:
        raise ValueError("Allow 20 minutes or more on the same day plus --clear minutes for pack-up.")
    if pitch_count is not None and (pitch_count < 1 or "pitches" not in modules):
        raise ValueError("Choose a positive --pitch-count for a plan with the pitches module.")
    if judges < 0 or (judges and not pitch_count):
        raise ValueError("Set --pitch-count with a non-negative judge count.")
    if pitch_mode and not pitch_count:
        raise ValueError("Set --pitch-count for this round.")
    contest = pitch_mode == "contest" or (not pitch_mode and judges > 0)
    if contest and judges < 3:
        raise ValueError("A contest needs --judges 3 or more, plus an alternate.")
    if not contest and judges:
        raise ValueError("Use --pitch-mode contest for judges.")
    slots = (9 if contest else 8) * pitch_count if pitch_count else 30
    reserve = 5 if contest else 0
    intro = min(10, total // 5)
    pairs = min(15, (total - intro - 5) // 2)
    if contest:
        flexible = total - slots - 10 - reserve - 5 - (20 if "talks" in modules else 0)
        if flexible < 10:
            raise ValueError("Allow more time for a contest or reduce the number of teams.")
        intro = min(intro, flexible - 5)
        pairs = max(0, min(pairs, flexible - intro - 5))
    parts = [("Welcome", intro)]
    if pairs:
        parts.append(("Meet in pairs", pairs))
    remaining = total - intro - pairs - 5 - reserve
    for module, label, length in [("talks", "Talk and questions", 20), ("pitches", "Pitches and questions", slots + (10 if contest else 0))]:
        if module in modules:
            if remaining < length + 5:
                raise ValueError("Allow more time for talks or pitches, or set custom blocks under show in event.json.")
            if module == "pitches" and contest:
                parts.extend([("Rules",5), (label,slots), ("Count and check cards",5)])
            else:
                parts.append((label, length))
            remaining -= length
    parts += [("Open conversation", remaining), ("Thanks and goodbyes", 5)]
    blocks = [dict(name=name, minutes=n, crew={}) for name,n in parts]
    for block in blocks:
        if pitch_count and block["name"] == "Pitches and questions":
            block.pop("minutes")
            block.update(pitch=pitch_count, judges=judges, spares=pitch_count if contest else 0,
                         mode="contest" if contest else "showcase", writing=int(contest), talk=3, questions=4,
                         switch=1, handover=1, cue="After the last question, hand back to the host.")
    return dict(version="Draft 1", start=start, end=end, clear=clear, blocks=blocks)


def schedule(show, delay=0, data=None):
    if not show or not show.get("blocks"):
        return ["BLOCKED: Create a schedule first. Run run-show with --start 18:00 --end 20:00."]
    start = minutes(show["start"]) + delay
    end = minutes(show["end"])
    if delay < 0 or show["clear"] < 0:
        raise ValueError("Use zero or more minutes for the delay and pack-up.")
    page, rows, lines = 1, [], []
    if show.get("stale"):
        lines.append("BLOCKED: Check timing and the PDF after the change. Update the version and clear show.stale.")
    for block in show["blocks"]:
        length, count = block.get("minutes", 0), block.get("pages", 0)
        if "pitch" in block:
            n = block["pitch"]
            handover = block.get("handover", block["switch"])
            if any(type(x) is not int for x in (n, handover, block["talk"], block["questions"],
                                                 block["switch"], block["judges"], block["spares"])):
                raise ValueError("Use whole minutes and counts for pitches.")
            writing = block.get("writing", 0)
            if type(writing) is not int or writing < 0:
                raise ValueError("Use non-negative whole minutes for private writing.")
            if handover < 0 or n < 1 or block["talk"] < 1 or min(block["questions"], block["switch"], block["judges"], block["spares"]) < 0:
                raise ValueError("Give each team at least one minute. Use zero or more for other counts and times.")
            length = n * (block["talk"] + block["questions"] + writing) + (n-1)*block["switch"] + handover
            lines.append(f"  Team switches: {(n-1)*block['switch']} min. Final handover to host: {handover} min.")
            if block.get("mode") == "contest":
                if min(writing, handover, block["switch"]) < 1 or block["judges"] < 3 or block["spares"] < n:
                    lines.append("BLOCKED: Keep writing, switches, handover and a full alternate set.")
                lines.append(f"  Contest: {length} min for slots. Each team: {block['talk']} min to pitch, "
                             f"{block['questions']} min for questions, {writing} min to write, {block['switch']} min to switch.")
                lines.append(f"  {block['judges']} judges. One alternate scores every team separately.")
                if block["judges"] == 3:
                    lines.append("  One recusal stops the award with three judges. Hold unless a full eligible panel is allowed.")
                lines.append("  Mark conflicts X. Require 3 valid cards per team. With any X, require 3 teams scored by all judges. Hold if short.")
                lines.append("  If a team drops out, leave its slot open. Keep fixed starts and equal time.")
            if block["judges"]:
                lines.append(f"  Print {n*block['judges']+block['spares']} scorecards including spares.")
        if type(count) is not int or length <= 0 or count < 0:
            raise ValueError("Use positive minutes and zero or more pages for " + block["name"])
        crew = block["crew"]
        if len(set(crew.values())) != len(crew):
            lines.append("BLOCKED: Fix the double booking in " + block["name"] + ". Assign one job per person.")
        if block.get("at") and start != minutes(block["at"]):
            lines.append(f"BLOCKED: {block['name']} must start at {block['at']}. Adjust earlier blocks.")
        pages = f"{page}-{page+count-1}" if count > 1 else str(page) if count else ""
        rows.append(dict(start=clock(start), end=clock(start+length), name=block["name"],
                         crew=crew, pages=pages, cue=block.get("cue", "")))
        if "pitch" in block:
            rows[-1].update(switch_between_teams=block["switch"], handover_after_last_pitch=handover,
                            minutes=length)
        page += count
        start += length
    left = end - start - show["clear"]
    if data is not None:
        data.update(blocks=rows, version=show["version"], pages=page-1, spare=left,
                    clear=show["clear"], empty_by=clock(end))
    width = max(5, max(len(row["name"]) for row in rows))
    lines += ["", f"  Time           {'Plan':<{width}}  " + ("Slides" if page > 1 else "")]
    previous = None
    for row in rows:
        lines.append(f"  {row['start']} - {row['end']}  {row['name']:<{width}}  {row['pages']}".rstrip())
        if row["crew"] and row["crew"] != previous:
            lines.append("                 " + ", ".join(f"{k}: {v}" for k,v in row["crew"].items()))
            previous = row["crew"]
        if row["cue"]:
            lines.append("                 " + row["cue"])
    lines += ["", f"  Pack up: {show['clear']} min. Leave by {clock(end)}. Spare: {max(0,left)} min."]
    if page > 1:
        lines.append(f"  Check all {page-1} slides on both laptops.")
    if left < 0:
        lines.append(f"BLOCKED: The plan runs over by {-left} min. Cut optional items first.")
    return lines

def final_notes(event, data):
    show, facts = event["show"], event["facts"]
    notes = event.get("handover", {})
    errors = []
    def present(value):
        return isinstance(value, str) and value.strip().lower() not in ("","tbd","todo","?","-")
    for field in ("entrance","lead","backup","late","offline","rehearsal"):
        if not present(notes.get(field)):
            errors.append("BLOCKED: add handover." + field)
    if notes.get("lead") == notes.get("backup"):
        errors.append("BLOCKED: use a different backup lead")
    if not facts.get("venue") or not facts.get("date"):
        errors.append("BLOCKED: set the venue and date")
    if (not present(show.get("version")) or show["version"].lower().startswith("draft")
            or notes.get("version") != show["version"]):
        errors.append("BLOCKED: confirm the final show version in handover.version")
    if (not present(facts.get("deck")) or notes.get("deck") != facts["deck"] or
            type(notes.get("pages")) is not int or not data["pages"] or notes["pages"] != data["pages"]):
        errors.append("BLOCKED: confirm the deck version and all pages on both laptops")
    backups = notes.get("backups", {})
    roles = set()
    for block in show["blocks"]:
        crew = block.get("crew", {})
        roles.update(crew)
        if not crew or not all(present(v) for v in crew.values()):
            errors.append("BLOCKED: assign crew for " + block["name"])
        for job in crew:
            if not present(backups.get(job)) or backups[job] in crew.values():
                errors.append("BLOCKED: assign a free backup for " + job)
    if "pitches" in event["modules"] and not any("pitch" in b for b in show["blocks"]):
        errors.append("BLOCKED: replace the pitch placeholder with timed slots")
    if errors:
        return list(dict.fromkeys(errors))
    if "cautious" not in data["seats"]:
        return []
    seats = data["seats"]
    return ["", f"Entry: {notes['entrance']} | Seats: {seats['capacity']} | Limit: {seats['venue_limit']} | Confirmed: {seats['confirmed']} | "
            f"Held: {seats['held']} | Live offers: {seats['offers']} | Checked: {seats['checked_at']}",
            f"Lead: {notes['lead']} | Backup: {notes['backup']}",
            "Backups: " + ", ".join(k + ": " + backups[k] for k in sorted(roles)),
            f"Deck: {notes['deck']} | {notes['pages']} pages | Rehearsal: {notes['rehearsal']}",
            "Late start: " + notes["late"], "Offline: " + notes["offline"],
            "Return missing files, owner and due date in handover.md and promises.csv."]


def pack(event, role, data):
    rows = data["blocks"]
    lines = [""]
    if role == "host":
        lines += ["At the door", '  "Hi! Who would you like to meet tonight?"',
                  "  Ask both people before you introduce them. Find the exits and quiet seats.",
                  "", "Welcome", '  "Tell your neighbor what you are working on and ask one question."']
        if "talks" in event["modules"]:
            lines += ["", "Before each talk", "  Check the name and topic. Pass the mic. Save time for one question."]
        for block in event["show"]["blocks"]:
            if "pitch" in block:
                lines += ["", block["name"],
                          f"  {block['talk']} min per pitch, {block['questions']} min for questions per team.",
                          "  Start the timer on the first word. Give each team its notes in private."]
        lines += ["", f"At {clock(max(minutes(rows[0]['start']), minutes(rows[-1]['end'])-10))} - ten minutes left",
                  '  "If you want to stay in touch, now is a good time to swap details."',
                  f"  Thank the crew. Ask guests to leave by {rows[-1]['end']}."]
    elif role == "tech":
        lines += ["Before doors", "[ ] Open the slides offline on both laptops. Check the first and last pages.",
                  "[ ] Test both mics from the last row. Check the clicker and backup cable.",
                  "[ ] Scan each code with a phone. Keep short links on paper."]
        if "recording" in event["modules"]:
            lines.append("[ ] Check consent. Make a test recording and play it back.")
        lines += ["", "If the screen fails", "  Switch to the backup laptop. Give the host the paper notes."]
    else:
        s = data.get("seats", {})
        if "cautious" in s:
            if s["flexible"]:
                lines.append(f"Stop entry at {s['venue_limit']} guests. Plan for {s['cautious']}. "
                             f"Up to {s['standing']} may stand.")
            else:
                lines.append(f"Stop entry at {min(s['capacity'],s['venue_limit'])} guests. Check each reservation.")
        lines += ["Before doors", "[ ] Confirm the backup lead. Check the entrance, exits, chairs, standing area and venue limit.",
                  "[ ] Agree who controls entry and who can cut a late item.",
                  "", "Before you leave", "[ ] Return equipment. Record actual times. Guest count optional.",
                  "[ ] List missing files, promises and who will follow up."]
    return lines
