#!/usr/bin/env node

// offline/skill-preview.mjs
import { parseArgs } from "node:util";
import { createHash } from "node:crypto";

// offline/preview-input.mjs
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from "node:fs";
import { isAbsolute, parse, relative, resolve, sep } from "node:path";
var limit = 2 * 1024 * 1024;
var maxOffline = 32 * 1024 * 1024;
var sameFile = (a, b) => a.dev === b.dev && a.ino === b.ino;
var fail = () => {
  throw Error("Unapproved export");
};
function sizeError(source, size) {
  return Object.assign(new Error("The free preview accepts up to 2 MiB per CSV."), { source, code: "FILE_LIMIT", overBoth: size > maxOffline });
}
function localExport(p) {
  const base = process.cwd();
  if (base === parse(base).root || !/\.csv$/i.test(p)) fail();
  const dest = resolve(base, p), rel = relative(base, dest);
  if (!rel || isAbsolute(rel) || rel === ".." || rel.startsWith(".." + sep) || rel.includes(":")) fail();
  const root = realpathSync.native(base);
  if (root === parse(root).root) fail();
  let target = root;
  for (const part of rel.split(sep)) {
    target = resolve(target, part);
    if (lstatSync(target).isSymbolicLink()) fail();
  }
  if (relative(target, realpathSync.native(target)) !== "") fail();
  return target;
}
function readPreview(p, source, skill = false) {
  const target = skill ? localExport(p) : p;
  const before = lstatSync(target, { bigint: true });
  if (!before.isFile() || skill && before.nlink !== 1n) fail();
  const fd = openSync(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const st = fstatSync(fd, { bigint: true });
    if (!st.isFile() || !sameFile(before, st)) fail();
    if (skill && (st.nlink !== 1n || !sameFile(st, lstatSync(localExport(p), { bigint: true })))) fail();
    if (st.size > limit) throw sizeError(source, st.size);
    const n = Number(st.size), bytes = Buffer.alloc(n + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, offset);
      if (!count) break;
      offset += count;
    }
    if (offset > limit) throw sizeError(source, offset);
    const after = fstatSync(fd, { bigint: true });
    if (offset !== n || st.size !== after.size || st.mtimeNs !== after.mtimeNs || st.ctimeNs !== after.ctimeNs) fail();
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, n));
  } finally {
    closeSync(fd);
  }
}

// lib/engine.mjs
var ledgerMaxRows = 1e5;
var ledgerDayMs = 864e5;
var ledgerHeaders = {
  resolved: ["resolution_id", "customer_key", "topic", "resolved_at", "ai_fee_usd"],
  followup: ["ticket_id", "customer_key", "topic", "opened_at", "human_minutes", "channel"]
};
function ledgerFail(code, message, source = "options", row = null, field = null) {
  const name = {
    resolved: "Resolutions CSV",
    followup: "Follow-ups CSV",
    options: "Settings",
    decisions: "Decisions"
  }[source];
  const where = name + (row === null ? "" : " record " + row) + (field ? " (" + field + ")" : "");
  const error = new Error(where + " \u2014 " + message);
  Object.assign(error, { code, source, row, field });
  throw error;
}
function ledgerCheckLimit(maxRows) {
  if (!Number.isInteger(maxRows) || maxRows < 1 || maxRows > ledgerMaxRows) {
    ledgerFail("INVALID_LIMIT", "Choose an integer between 1 and 100,000.", "options", null, "maxRows");
  }
}
function ledgerReadCsv(text, source, maxRows, receive) {
  if (!["resolved", "followup", "decisions"].includes(source)) {
    ledgerFail("INVALID_SOURCE", "Choose a recognized file type.");
  }
  ledgerCheckLimit(maxRows);
  if (typeof text !== "string") ledgerFail("INVALID_CSV", "Supply CSV text.", source);
  if (text.length > 33554432) ledgerFail("FILE_LIMIT", "The file exceeds the text limit.", source);
  if (/[\u0000\uFFFD\uD800-\uDFFF]/u.test(text)) {
    ledgerFail("INVALID_ENCODING", "Check the UTF-8 encoding and remove null characters.", source);
  }
  let at = text.charCodeAt(0) === 65279 ? 1 : 0;
  let row = 0;
  let width = 0;
  let cells = 0;
  const newline = (c) => c === "\n" || c === "\r";
  const tooLong = () => ledgerFail("FIELD_LIMIT", "A field exceeds 65,536 characters.", source, row);
  while (at < text.length) {
    if (newline(text[at])) {
      at++;
      continue;
    }
    row++;
    if (row > maxRows + 1) ledgerFail("ROW_LIMIT", "The file exceeds the data row limit.", source, row);
    const fields = [];
    for (; ; ) {
      if (fields.length >= 256) ledgerFail("COLUMN_LIMIT", "Use at most 256 columns.", source, row);
      if (++cells > 2e6) ledgerFail("CELL_LIMIT", "The file exceeds 2,000,000 fields.", source, row);
      let value = "";
      if (text[at] === '"') {
        at++;
        for (; ; ) {
          const end = text.indexOf('"', at);
          if (end < 0) ledgerFail("CSV_QUOTE", "Close the quoted field.", source, row);
          if (value.length + end - at > 65536) tooLong();
          value += text.slice(at, end);
          at = end + 1;
          if (text[at] !== '"') break;
          if (value.length === 65536) tooLong();
          value += '"';
          at++;
        }
        if (at < text.length && text[at] !== "," && !newline(text[at])) {
          ledgerFail("CSV_QUOTE", "Unexpected text after a closing quote.", source, row);
        }
      } else {
        const start = at;
        while (at < text.length && text[at] !== "," && !newline(text[at])) {
          if (text[at] === '"') ledgerFail("CSV_QUOTE", "Quote the entire field and double embedded quotes.", source, row);
          if (++at - start > 65536) tooLong();
        }
        value = text.slice(start, at);
      }
      fields.push(value);
      if (text[at] !== ",") break;
      at++;
    }
    if (row === 1) {
      width = fields.length;
      if (fields.some((field) => !field.trim() || /[\r\n]/.test(field))) {
        ledgerFail("INVALID_HEADER", "Use nonempty single-line column names.", source, row);
      }
      if (new Set(fields).size !== width) ledgerFail("DUPLICATE_HEADER", "Use unique column names.", source, row);
    } else if (fields.length !== width) {
      ledgerFail("ROW_WIDTH", "The record width differs from the header.", source, row);
    }
    receive(fields, row);
  }
  if (!row) ledgerFail("MISSING_HEADER", "Include a header row.", source, 1);
}
function ledgerInstant(value, source, row, field) {
  const bad = () => ledgerFail(
    "INVALID_TIME",
    "Use an ISO date and time with Z or an explicit numeric offset.",
    source,
    row,
    field
  );
  if (typeof value !== "string" || value.length > 40) bad();
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/.exec(value.trim());
  if (!m) bad();
  const [year, month, day, hour, minute] = m.slice(1, 6).map(Number);
  const second = Number(m[6] || "0");
  const ms = Number((m[7] || "").padEnd(3, "0"));
  if (year === 0 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) bad();
  const local = /* @__PURE__ */ new Date(0);
  local.setUTCFullYear(year, month - 1, day);
  local.setUTCHours(hour, minute, second, ms);
  if (local.getUTCMonth() !== month - 1) bad();
  let offset = 0;
  if (m[8] !== "Z") {
    const hours = Number(m[8].slice(1, 3));
    const minutes = Number(m[8].slice(4));
    if (minutes > 59 || hours > 14 || hours === 14 && minutes) bad();
    offset = (m[8][0] === "-" ? -1 : 1) * (hours * 60 + minutes);
  }
  return local.getTime() - offset * 6e4;
}
function ledgerAmount(value, maximum, source, row, field, optional = true) {
  const bad = () => ledgerFail(
    "INVALID_AMOUNT",
    "Use a nonnegative decimal up to " + maximum.toLocaleString("en-US") + " with at most two decimal places.",
    source,
    row,
    field
  );
  if (typeof value !== "string" && typeof value !== "number") bad();
  const text = String(value).trim();
  if (!text && optional) return null;
  if (text.length > 24) bad();
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!m) bad();
  const n = Number(m[1]) * 100 + Number((m[2] || "").padEnd(2, "0"));
  if (!Number.isSafeInteger(n) || n > maximum * 100) bad();
  return n;
}
function ledgerLaborCents(minutes100, hourlyCents) {
  const hours = Math.floor(minutes100 / 6e3);
  const fractional = minutes100 % 6e3 * hourlyCents;
  return hours * hourlyCents + Math.floor((fractional + 3e3) / 6e3);
}
function ledgerLabel(value, source, row, field, id = false) {
  if (value.length > 160 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/.test(value)) {
    ledgerFail("INVALID_LABEL", "Use a short identifier or category without hidden characters.", source, row, field);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    if (id && field !== "customer_key") ledgerFail("MISSING_ID", "Supply a unique ID.", source, row, field);
    return "";
  }
  if (/\S+@\S+/.test(trimmed) || /^(?:\+\d|[(]\d)[\d ().-]{6,}\d$/.test(trimmed) || /^\d{3}[-. ]\d{3}[-. ]\d{4}$/.test(trimmed)) {
    ledgerFail("PERSONAL_DATA", "Replace contact information with pseudonymous IDs and category labels.", source, row, field);
  }
  if (id) {
    if (/\s/.test(value)) ledgerFail("INVALID_ID", "IDs must not contain whitespace.", source, row, field);
    return value;
  }
  return trimmed.replace(/\s+/g, " ");
}
function ledgerLoad(text, source, cutoff, maxRows) {
  const required = ledgerHeaders[source];
  const resolution = source === "resolved";
  const records = /* @__PURE__ */ new Map();
  let duplicates = 0;
  let positions;
  ledgerReadCsv(text, source, maxRows, (fields, row) => {
    if (row === 1) {
      positions = required.map((name) => {
        const index = fields.indexOf(name);
        if (index < 0) ledgerFail("MISSING_COLUMN", "Add the required column.", source, 1, name);
        return index;
      });
      return;
    }
    const get = (i) => fields[positions[i]];
    const label = (i, id2 = false) => ledgerLabel(get(i), source, row, required[i], id2);
    const id = label(0, true);
    const key = label(1, true);
    const topic = label(2).toLowerCase();
    const time = ledgerInstant(get(3), source, row, required[3]);
    if (time > cutoff) ledgerFail("AFTER_CUTOFF", "The timestamp is after the shared data-through cutoff.", source, row, required[3]);
    const amount = ledgerAmount(get(4), resolution ? 1e6 : 1e5, source, row, required[4]);
    const channel = resolution ? null : label(5);
    const prior = records.get(id);
    if (prior) {
      if (prior.key !== key || prior.topic !== topic || prior.time !== time || prior.amount !== amount || prior.channel !== channel) {
        ledgerFail("CONFLICTING_ID", "A previous record with this ID has different values.", source, row, required[0]);
      }
      duplicates++;
    } else {
      records.set(id, { id, key, topic, time, amount, channel });
    }
  });
  if (resolution && records.size === 0) ledgerFail("NO_RESOLUTIONS", "Include at least one resolution.", source);
  return { records, duplicates };
}
function ledgerCheckDecisions(decisions) {
  if (!decisions || typeof decisions !== "object" || ![Object.prototype, null].includes(Object.getPrototypeOf(decisions))) {
    ledgerFail("INVALID_DECISIONS", "Supply a plain object keyed by ticket ID.", "decisions");
  }
  const ids = Object.keys(decisions);
  if (ids.length > ledgerMaxRows) ledgerFail("DECISION_LIMIT", "Use at most 100,000 decisions.", "decisions");
  const values = /* @__PURE__ */ new Map();
  for (const id of ids) {
    ledgerLabel(id, "decisions", null, "ticket_id", true);
    const decision = Object.getOwnPropertyDescriptor(decisions, id).value;
    if (!["confirmed", "unrelated", "pending"].includes(decision)) {
      ledgerFail("INVALID_DECISION", "Use confirmed, unrelated or pending.", "decisions", null, "decision");
    }
    values.set(id, decision);
  }
  return values;
}
function ledgerIndex(resolutions) {
  const keys = /* @__PURE__ */ new Map();
  for (const item of resolutions.values()) {
    item.tickets = [];
    item.confirmed = 0;
    item.pending = 0;
    item.confirmed100 = 0;
    item.pending100 = 0;
    item.unknownMinutes = 0;
    item.reason = !item.key ? "no_key" : !item.topic ? "no_topic" : null;
    if (item.reason) continue;
    if (!keys.has(item.key)) keys.set(item.key, /* @__PURE__ */ new Map());
    const topics = keys.get(item.key);
    if (!topics.has(item.topic)) topics.set(item.topic, []);
    topics.get(item.topic).push(item);
  }
  for (const topics of keys.values()) {
    for (const list of topics.values()) {
      list.sort((a, b) => a.time - b.time);
      for (let i = 0; i < list.length; i++) {
        list[i].start = i && list[i - 1].time === list[i].time ? list[i - 1].start : i;
      }
    }
  }
  return keys;
}
function ledgerNearest(keys, ticket, windowMs) {
  const topics = keys.get(ticket.key);
  if (!topics) return { reason: "no_key" };
  const list = topics.get(ticket.topic);
  if (!list) return { reason: "no_topic" };
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = lo + hi >>> 1;
    if (list[mid].time < ticket.time) lo = mid + 1;
    else hi = mid;
  }
  if (!lo) return { reason: "no_prior" };
  const nearest = list[lo - 1];
  const earliest = ticket.time - windowMs;
  if (nearest.time < earliest) return { reason: "outside_window" };
  const size = lo - nearest.start;
  if (size > 1) {
    if (!nearest.reason) {
      for (let i = nearest.start; i < lo; i++) list[i].reason = "tie";
    }
    return { reason: "tie", candidateCount: size };
  }
  return { nearest, overlap: lo > 1 && list[lo - 2].time >= earliest };
}
function ledgerCosts(feeCents, confirmed100, pending100, rate) {
  const confirmedCents = ledgerLaborCents(confirmed100, rate);
  const possibleCents = ledgerLaborCents(confirmed100 + pending100, rate);
  return {
    confirmedMinutes: confirmed100 / 100,
    pendingMinutes: pending100 / 100,
    confirmedLabor: confirmedCents / 100,
    possibleLabor: possibleCents / 100,
    knownCost: (feeCents + confirmedCents) / 100,
    possibleCost: (feeCents + possibleCents) / 100
  };
}
function ledgerCohort(resolutions, cutoff, windowMs, rate) {
  const rows = [];
  const counts = {
    complete: 0,
    immature: 0,
    unassessable: 0,
    confirmedTickets: 0,
    pendingTickets: 0,
    unrelatedTickets: 0,
    confirmedResolutions: 0,
    pendingResolutions: 0,
    unrelatedResolutions: 0,
    noCandidateResolutions: 0,
    unknownFees: 0,
    unknownMinutes: 0
  };
  let fees = 0;
  let confirmed = 0;
  let pending = 0;
  for (const r of resolutions.values()) {
    const eligible = !r.reason;
    const windowEnd = r.time + windowMs;
    const complete2 = windowEnd <= cutoff;
    const status = !eligible ? "unassessable" : r.confirmed ? "confirmed" : r.pending ? "pending" : r.tickets.length ? "unrelated" : "none";
    if (!eligible) counts.unassessable++;
    else if (!complete2) counts.immature++;
    else {
      counts.complete++;
      counts.confirmedTickets += r.confirmed;
      counts.pendingTickets += r.pending;
      counts.unrelatedTickets += r.tickets.length - r.confirmed - r.pending;
      if (status === "confirmed") counts.confirmedResolutions++;
      else if (status === "pending") counts.pendingResolutions++;
      else if (status === "unrelated") counts.unrelatedResolutions++;
      else counts.noCandidateResolutions++;
      if (r.amount === null) counts.unknownFees++;
      counts.unknownMinutes += r.unknownMinutes;
      fees += r.amount ?? 0;
      confirmed += r.confirmed100;
      pending += r.pending100;
    }
    rows.push({
      resolutionId: r.id,
      customerKey: r.key,
      topic: r.topic,
      resolvedAt: new Date(r.time).toISOString(),
      windowEnd: new Date(windowEnd).toISOString(),
      eligible,
      eligibilityReason: r.reason,
      complete: complete2,
      aiFee: r.amount === null ? null : r.amount / 100,
      status,
      ticketIds: r.tickets,
      unknownMinutes: r.unknownMinutes,
      ...ledgerCosts(r.amount ?? 0, r.confirmed100, r.pending100, rate)
    });
  }
  const { complete, confirmedResolutions, pendingResolutions } = counts;
  return {
    rows,
    metrics: {
      ...counts,
      confirmedRate: complete ? confirmedResolutions / complete : null,
      possibleRate: complete ? (confirmedResolutions + pendingResolutions) / complete : null,
      aiFees: fees / 100,
      ...ledgerCosts(fees, confirmed, pending, rate)
    }
  };
}
function audit(options = {}) {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    ledgerFail("INVALID_OPTIONS", "Supply reconciliation settings.");
  }
  const { resolvedCsv, followupCsv, asOf, windowDays, hourlyRate, decisions = {}, maxRows = 1e5 } = options;
  if (![1, 2, 3, 7, 14, 30].some((days) => windowDays === days || windowDays === String(days))) {
    ledgerFail("INVALID_WINDOW", "Choose 1, 2, 3, 7, 14 or 30 days.", "options", null, "windowDays");
  }
  const windowMs = Number(windowDays) * ledgerDayMs;
  const cutoff = ledgerInstant(asOf, "options", null, "asOf");
  const rate = ledgerAmount(hourlyRate, 1e5, "options", null, "hourlyRate", false);
  const reviews = ledgerCheckDecisions(decisions);
  const { records: resolutions, duplicates: duplicateResolutions } = ledgerLoad(resolvedCsv, "resolved", cutoff, maxRows);
  const { records: followups, duplicates: duplicateFollowups } = ledgerLoad(followupCsv, "followup", cutoff, maxRows);
  const keys = ledgerIndex(resolutions);
  const matches = [];
  const ambiguous = [];
  const unmatched = [];
  let overlap = 0;
  let sharedKeys = 0;
  let sharedTopics = 0;
  for (const t of followups.values()) {
    const ticket = {
      ticketId: t.id,
      customerKey: t.key,
      topic: t.topic,
      openedAt: new Date(t.time).toISOString(),
      humanMinutes: t.amount === null ? null : t.amount / 100,
      channel: t.channel || "unknown"
    };
    const found = ledgerNearest(keys, t, windowMs);
    if (found.reason !== "no_key") sharedKeys++;
    if (found.reason !== "no_key" && found.reason !== "no_topic") sharedTopics++;
    if (!found.nearest) {
      const queue = found.reason === "tie" ? ambiguous : unmatched;
      queue.push({ ...ticket, reason: found.reason, candidateCount: found.candidateCount || 0 });
      continue;
    }
    const r = found.nearest;
    if (found.overlap) overlap++;
    const decision = reviews.get(t.id) ?? "pending";
    reviews.delete(t.id);
    r.tickets.push(t.id);
    if (decision !== "unrelated") {
      if (t.amount === null) r.unknownMinutes++;
      if (decision === "confirmed") {
        r.confirmed++;
        r.confirmed100 += t.amount ?? 0;
      } else {
        r.pending++;
        r.pending100 += t.amount ?? 0;
      }
    }
    matches.push({
      ...ticket,
      resolutionId: r.id,
      resolvedAt: new Date(r.time).toISOString(),
      elapsedHours: (t.time - r.time) / 36e5,
      complete: r.time + windowMs <= cutoff,
      decision
    });
  }
  const { rows, metrics } = ledgerCohort(resolutions, cutoff, windowMs, rate);
  const summary = {
    resolutions: resolutions.size,
    followups: followups.size,
    duplicateResolutions,
    duplicateFollowups,
    matchedTickets: matches.length,
    unmatchedTickets: unmatched.length,
    ambiguousTickets: ambiguous.length,
    ...metrics
  };
  const warnings = [];
  const warn = (code, count, message) => {
    if (count > 0) warnings.push({ code, count, message });
  };
  const missing = (records, field) => {
    let count = 0;
    for (const r of records.values()) if (r[field] === "" || r[field] === null) count++;
    return count;
  };
  warn("DUPLICATE_RESOLUTIONS", duplicateResolutions, "Duplicate resolution records were counted once.");
  warn("DUPLICATE_FOLLOWUPS", duplicateFollowups, "Duplicate ticket records were counted once.");
  warn("MISSING_RESOLUTION_KEY", missing(resolutions, "key"), "Resolutions without a customer key were excluded.");
  warn("MISSING_RESOLUTION_TOPIC", missing(resolutions, "topic"), "Resolutions without a topic were excluded.");
  warn("MISSING_FOLLOWUP_KEY", missing(followups, "key"), "Tickets without a customer key cannot be matched.");
  warn("MISSING_FOLLOWUP_TOPIC", missing(followups, "topic"), "Tickets without a topic cannot be matched.");
  warn("MISSING_FEES", missing(resolutions, "amount"), "Some fees are unknown. Totals use supplied fees only.");
  warn("MISSING_MINUTES", missing(followups, "amount"), "Some handling times are unknown. Labor uses supplied minutes only.");
  warn("MISSING_CHANNELS", missing(followups, "channel"), "Blank ticket channels are labeled unknown.");
  warn("AMBIGUOUS_TICKETS", ambiguous.length, "Nearest resolution times tied. The tickets and tied resolutions were excluded.");
  warn("OVERLAPPING_WINDOWS", overlap, "Multiple windows covered a ticket. Only the closest earlier resolution received it.");
  warn("IMMATURE_RESOLUTIONS", summary.immature, "Open observation windows were excluded from cohort totals.");
  if (!summary.complete) warn("NO_COMPLETE_COHORT", resolutions.size, "No eligible resolution has a complete observation window.");
  if (!followups.size) warn("NO_FOLLOWUPS", resolutions.size, "No follow-ups were supplied. Verify export coverage before interpreting rates.");
  else if (!sharedKeys) warn("NO_SHARED_KEYS", followups.size, "No ticket key appears on an eligible resolution. Check key mapping and export coverage.");
  else if (!sharedTopics) warn("NO_SHARED_TOPICS", followups.size, "No ticket shares both key and topic with a resolution. Check topic mapping.");
  else if (!matches.length && !ambiguous.length) warn("NO_MATCHES", followups.size, "No tickets fell inside a matching window. Check dates and coverage.");
  warn("UNMATCHED_TICKETS", unmatched.length, "Tickets without a matching prior resolution in the window were left out.");
  warn("IGNORED_DECISIONS", reviews.size, "Decisions for absent or unassigned tickets were ignored.");
  return {
    asOf: new Date(cutoff).toISOString(),
    windowDays: Number(windowDays),
    hourlyRate: rate / 100,
    summary,
    rows,
    matches,
    unmatched,
    ambiguous,
    warnings
  };
}

// lib/report.mjs
function summaryReport(r) {
  const s = r.summary;
  return {
    format: "recontact-ledger/1",
    asOf: r.asOf,
    windowDays: r.windowDays,
    hourlyRateUSD: r.hourlyRate,
    summary: s,
    warnings: r.warnings,
    reviewScope: { eligibleResolutions: s.complete, allAssignedTickets: s.matchedTickets, eligibleAssignedTickets: s.confirmedTickets + s.pendingTickets + s.unrelatedTickets, needsReviewTickets: s.pendingTickets, excludedAssignedTickets: s.matchedTickets - s.confirmedTickets - s.pendingTickets - s.unrelatedTickets, costInputsPartial: !!(s.unknownFees || s.unknownMinutes), note: "matchedTickets includes open windows. Use pendingTickets for the active review queue and possibleRate for the share of eligible resolutions with a confirmed or pending match." },
    interpretation: ["Only eligible resolutions with complete observation windows contribute to costs and rates.", "A candidate shares a key and topic. The reviewer determines whether it concerns the same issue.", "Known cost includes supplied AI fees plus modeled labor on confirmed minutes. Possible cost includes pending minutes too. Missing amounts make both partial.", "No visible follow-up cannot establish success. This report does not establish a billing error or a refund amount."]
  };
}

// offline/skill-preview.mjs

// Exact results are reserved for the two published synthetic files at the
// documented example settings. Paths and filenames never establish provenance.
const publicExample = "7bf069a17c11c3dcaf83046eac00d9fa4aeb7b0b48ee8a0b4955724cc9944a0d";
function isPublishedExample(a, b, report) {
  if (report.asOf !== "2026-10-31T23:59:59.000Z" || report.hourlyRate !== 48) return false;
  const lf = text => text.replaceAll("\r\n", "\n").replace(/\n+$/, "");
  return createHash("sha256").update(lf(a)).update("\0").update(lf(b)).digest("hex") === publicExample;
}
function band(value, step, cap = Infinity) {
  const min = Math.floor(value / step) * step;
  return { minInclusive: min, maxExclusive: Math.min(cap, min + step) };
}
// Distinct keys, not rows, qualify a group. Keys present on both sides never
// contribute to either minimum. Withhold all complementary fields together.
function agentReport(result, minKeys) {
  const fmt = "recontact-ledger/agent-2";
  const withheld = { format: fmt, status: "withheld", minKeys,
    guidance: "No publishable estimate. Check coverage and review privately. Do not infer zero or combine overlapping runs." };
  const yes = new Set(), no = new Set(), minutesByKey = new Map();
  let timeKnown = true;
  for (const row of result.rows) {
    if (!row.eligible || !row.complete) continue;
    if (row.status === "none") no.add(row.customerKey);
    else if (row.status === "pending") {
      yes.add(row.customerKey);
      if (row.unknownMinutes) timeKnown = false;
      const subtotal = minutesByKey.get(row.customerKey) || 0;
      minutesByKey.set(row.customerKey, subtotal + Math.round(row.pendingMinutes * 100));
    } else return withheld;
  }
  const uniqueTo = (a,b) => [...a].filter(key => !b.has(key)).length;
  if (uniqueTo(yes,no) < minKeys || uniqueTo(no,yes) < minKeys) return withheld;
  const s=result.summary;
  const out = {
    format: fmt, status: "grouped", minKeys, windowDays: result.windowDays,
    bands: {
      eligibleResolutions: band(s.complete, 10, 251),
      candidateRatePercent: band(100 * s.pendingResolutions / s.complete, 5, 100),
      ticketsForReview: band(s.pendingTickets, 10, 251),
      pendingMinutes: null, potentialLaborUSD: null
    },
    guidance: "Ranges only. Candidate contacts require human review. Missing ranges are withheld, not zero. Avoid comparing overlapping reports or logging private inputs."
  };
  out.bands.ticketsForReview.minInclusive = Math.max(minKeys, out.bands.ticketsForReview.minInclusive);
  out.bands.eligibleResolutions.minInclusive = Math.max(2 * minKeys, out.bands.eligibleResolutions.minInclusive);
  // No exact fees, cost totals, row-level diagnostics or small complementary cells.
  // Use a single rounded time range for both labor estimates. Do not reveal
  // the contribution of a single key that dominates the group.
  const contributions = [...minutesByKey.values()].filter(n => n > 0);
  const sum = contributions.reduce((a,b) => a+b,0);
  if (timeKnown && contributions.length >= minKeys && Math.max(...contributions)*4 <= sum) {
    const minutes = band(sum/100,30);
    out.bands.pendingMinutes = minutes;
    if(result.hourlyRate>0){
      const cents = Math.round(result.hourlyRate*100);
      out.bands.potentialLaborUSD = {
        minInclusive: Math.floor(minutes.minInclusive*cents/6000),
        maxExclusive: Math.ceil(minutes.maxExclusive*cents/6000)
      };
    }
  }
  return out;
}

var usage = "node /path/to/recontact-preview.mjs --resolved resolved.csv --followup followup.csv --as-of 2026-10-31T23:59:59Z --window 14 --hourly 48 [--min-keys 5]";
var names = ["resolved", "followup", "as-of", "window", "hourly"];
var sample = "Keep every row for the same small set of customer keys in both files. Keep the cutoff and label the sample.";
var phase = "options";
try {
  const options = Object.fromEntries(names.map((k) => [k, { type: "string" }]));
  const { values: v, tokens } = parseArgs({ options: { ...options, "min-keys": { type: "string" }, help: { type: "boolean" } }, tokens: true });
  if (v.help) {
    process.stdout.write(usage + "\nRun inside the approved export directory. Private reports require at least 5 distinct keys per group. Choose --min-keys from 5 to 100.\n");
    process.exit(0);
  }
  const customMinimum = Object.hasOwn(v,"min-keys");
  const minKeys = customMinimum ? Number(v["min-keys"]) : 5;
  if (names.some((k) => !v[k]) || tokens.length !== names.length + Number(customMinimum) ||
      minKeys < 5 || minKeys > 100 || !Number.isInteger(minKeys) ||
      (customMinimum && String(minKeys) !== v["min-keys"])) throw Error("options");
  phase = "files";
  const resolvedCsv = readPreview(v.resolved, "resolved", true);
  const followupCsv = readPreview(v.followup, "followup", true);
  const r = audit({
    resolvedCsv,
    followupCsv,
    asOf: v["as-of"],
    hourlyRate: v.hourly,
    windowDays: v.window,
    maxRows: 250
  });
  const out = !customMinimum && isPublishedExample(resolvedCsv, followupCsv, r)
    ? summaryReport(r) : agentReport(r, minKeys);
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
} catch (e) {
  const detail = phase === "options" ? { error: "Check the five required flags and optional --min-keys (5 to 100). This skill only supports aggregate output.", usage } : e.source ? { error: e.message, source: e.source, row: e.row ?? null, field: e.field ?? null, code: e.code } : { error: "Use two regular UTF-8 .csv files in the approved working directory. Check paths, permissions and links." };
  if (e.source && (e.code === "ROW_LIMIT" || e.code === "FILE_LIMIT")) {
    if (e.code === "ROW_LIMIT") detail.error += " The preview accepts up to 250 data rows per CSV.";
    detail.freeSample = sample;
  }
  process.stderr.write(JSON.stringify(detail) + "\n");
  process.exitCode = 2;
}
