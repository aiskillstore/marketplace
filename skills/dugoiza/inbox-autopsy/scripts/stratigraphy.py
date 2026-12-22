"""Build an offline calendar in UTC. Month offsets count 16-byte records."""
import base64
import json
import re
import struct

from itertools import groupby

VEINS = ("detonators", "money", "synchronicity", "knowledge", "spam")
RECORD = struct.Struct("<QIBBBB")


def build_stratigraphy(messages, links, meta, chains=()):
    ordered = sorted(messages, key=lambda m: (not bool(m["date_utc"]), m["timestamp"], m["msg_key"]))
    coverage = json.loads(meta["coverage"]) if meta.get("coverage") else {
        "source": meta.get("source", "unknown"), "scope": "existing index", "discovered": None,
        "indexed_unique": len(ordered), "duplicates": None, "undated": sum(not m["date_utc"] for m in ordered),
        "failed": None, "limited": None, "complete": False,
    }
    raw = bytearray()
    letters, months, years = [], [], []
    indices = {}
    by_rfc = {}
    primary_codes = []
    for i, m in enumerate(ordered):
        key = m["msg_key"]
        indices[key] = i
        if m["rfc_msg_id"]:
            by_rfc[m["rfc_msg_id"]] = i
        linked = links.get(key, ())
        veins = {v for v, _ in linked}
        night = bool(m["date_utc"]) and (m["local_hour"] >= 22 or m["local_hour"] <= 4)
        if m["mail_class"] in {"bulk_noise", "spam", "trash"} or m["injection_flags"]:
            veins.add("spam")
        elif night and m["mail_class"] != "draft":
            veins.add("knowledge")
        codes = [j for j, vein in enumerate(VEINS, 1) if vein in veins]
        primary = min(codes, default=0)
        mask = sum(1 << (j-1) for j in codes)
        urgent = any(fid.startswith("fnd_unpaid_booking_") for _, fid in linked)
        flags = int(urgent) | bool(m["injection_flags"]) << 1 | bool(m["is_from_me"]) << 2 | night << 3 | bool(linked) << 4
        flags |= bool(m.get("is_starred")) << 5
        flags |= (m["mail_class"] == "draft") << 6
        date = m["date_utc"]
        seconds = ((int(date[8:10])-1)*86400 + int(date[11:13])*3600 + int(date[14:16])*60 + int(date[17:19])) if date else 0
        score = min(255, 24*len(codes) + 70*bool(linked) + 65*urgent + 64*(primary==1))
        raw.extend(RECORD.pack(int(key, 16), seconds, primary, mask, flags, score))
        primary_codes.append(primary)
        letters.append([m["from_name"] or m["from_email"], m["subject"][:140], m["snippet"][:280], m["gmail_link"]])

    dated = [(i, m) for i,m in enumerate(ordered) if m["date_utc"]]
    def bucket(group, **period):
        counts = [0]*6
        threads = set()
        days = set()
        for i,m in group:
            counts[primary_codes[i]] += 1
            threads.add(m["thread_id"])
            days.add(m["date_utc"][:10])
        return dict(period, total=len(group), primary_counts=counts[1:], neutral_count=counts[0],
                    active_days=len(days), active_threads=len(threads))

    for year, entries in groupby(dated, key=lambda pair: pair[1]["year"]):
        group = list(entries)
        years.append(bucket(group, year=year, offset=group[0][0]))
        for month, entries2 in groupby(group, key=lambda pair: int(pair[1]["date_utc"][5:7])):
            group2 = list(entries2)
            mo = bucket(group2, year=year, month=month, offset=group2[0][0])
            mo["days"] = []
            for day, entries3 in groupby(group2, key=lambda pair: int(pair[1]["date_utc"][8:10])):
                group3 = list(entries3)
                mo["days"].append(bucket(group3, day=day, offset=group3[0][0]))
            months.append(mo)
    edges = {}
    for chain in chains:
        nodes = [indices[s["msg_key"]] for s in chain["steps"] if s.get("msg_key") in indices]
        for a,b in zip(nodes, nodes[1:]):
            if a != b:
                edges[a,b] = 0
    for i,m in enumerate(ordered):
        parent = by_rfc.get(m.get("in_reply_to"))
        if parent is not None and parent != i and all(ordered[j]["mail_class"] not in {"draft","spam","trash"} for j in (i,parent)):
            edges[parent,i] = 1
    model = dict(schema_version=2, timezone="UTC", index=base64.b64encode(raw).decode("ascii"),
                letters=letters, edges=[[a,b,v] for (a,b),v in edges.items()], months=months, years=years,
                coverage=coverage, undated_offset=len(dated), total=len(ordered))
    from scripts.topics import term_links
    model["word_counts"] = [len(re.findall(r"[A-Za-zА-Яа-яЁё0-9-]{2,}", str(m.get("clean_body") or ""))) for m in ordered]
    model["topics"] = term_links(model)
    model["senders"] = [m["from_email"] if m["from_name"] else "" for m in ordered]
    return model
