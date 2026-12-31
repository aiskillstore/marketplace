// The calendar file (iCalendar, RFC 5545). Times are converted to UTC, so every calendar app shows
// the right local time.

import { createHash } from "node:crypto";
import { blanksOf, parseDate } from "./plan.mjs";

const PRODID = "-//Content plan//EN";
const DEFAULT_MINUTES = 30;
export const DEFAULT_REMINDER = 30;
const ALL_DAY_REMINDER = "PT9H"; // an all-day entry starts at midnight: remind at 9:00 on the day

const escapeText = (value) =>
  String(value).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Fold a line at 75 bytes without splitting a character. */
function fold(line) {
  const parts = [];
  let current = "";
  let bytes = 0;
  for (const char of line) {
    const size = Buffer.byteLength(char);
    if (bytes + size > (parts.length === 0 ? 75 : 74)) {
      parts.push(current);
      current = "";
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  return [...parts, current].join("\r\n ");
}

function zoneOffset(utcMs, zone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(utcMs))
      .map((part) => [part.type, part.value]),
  );
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second) - utcMs;
}

/** UTC milliseconds of a wall-clock time in a time zone; right on both sides of a clock change. */
export function zonedToUtc(date, time, zone) {
  const { year, month, day } = parseDate(date);
  const [hour, minute] = time.split(":").map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  return guess - zoneOffset(guess - zoneOffset(guess, zone), zone);
}

export const utcStamp = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

function eventTimes(plan, post) {
  if (post.time) {
    const start = zonedToUtc(post.date, post.time, plan.timezone);
    return [`DTSTART:${utcStamp(start)}`, `DTEND:${utcStamp(start + (plan.eventMinutes ?? DEFAULT_MINUTES) * 60000)}`];
  }
  const day = parseDate(post.date).utc.getTime();
  const dateOnly = (ms) => utcStamp(ms).slice(0, 8);
  return [`DTSTART;VALUE=DATE:${dateOnly(day)}`, `DTEND;VALUE=DATE:${dateOnly(day + 86400000)}`];
}

/** What the person reads in the event: gaps first, then what to make, then the caption to copy. */
function description(post, labels) {
  const blanks = blanksOf(post);
  const makeLabel = labels[`make${post.format[0].toUpperCase()}${post.format.slice(1)}`];
  return [
    blanks.length > 0 && `${labels.fillIn}: ${blanks.join(", ")}`,
    `${makeLabel}\n${post.make.trim()}`,
    post.caption && `${labels.caption}\n${post.caption.trim()}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Every event has exactly one reminder, so the reply can say so. */
const alarm = (plan, post) => [
  "BEGIN:VALARM",
  "ACTION:DISPLAY",
  `DESCRIPTION:${escapeText(post.title)}`,
  `TRIGGER:${post.time ? `-PT${plan.reminderMinutes ?? DEFAULT_REMINDER}M` : ALL_DAY_REMINDER}`,
  "END:VALARM",
];

export function toIcs(plan, labels) {
  const now = utcStamp(Date.now());
  const events = plan.posts.flatMap((post) => {
    const uid = createHash("sha256").update(`${plan.title}|${post.date}|${post.time ?? ""}|${post.title}`).digest("hex").slice(0, 24);
    return [
      "BEGIN:VEVENT",
      `UID:${uid}@content-plan`,
      `DTSTAMP:${now}`,
      ...eventTimes(plan, post),
      `SUMMARY:${escapeText(`IG ${labels[post.format]}: ${post.title}`)}`,
      `DESCRIPTION:${escapeText(description(post, labels))}`,
      "TRANSP:TRANSPARENT",
      ...alarm(plan, post),
      "END:VEVENT",
    ];
  });
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${PRODID}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(plan.title)}`,
    `X-WR-TIMEZONE:${plan.timezone}`,
    ...events,
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
