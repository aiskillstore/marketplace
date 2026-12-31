// The plan as a document to read (Markdown) and as a table (CSV, RFC 4180).

import { blanksOf, missingFacts, parseDate, weeksOf } from "./plan.mjs";

const weekday = (plan, date) => new Intl.DateTimeFormat(plan.language ?? "en", { weekday: "short", timeZone: "UTC" }).format(parseDate(date).utc);
const cell = (value) => String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

function postSection(plan, post, labels) {
  const blanks = blanksOf(post);
  return [
    `### ${weekday(plan, post.date)} ${post.date}${post.time ? ` ${post.time}` : ""} · ${labels[post.format]} · ${post.title}`,
    "",
    ...(blanks.length > 0 ? [`**${labels.fillIn}:** ${blanks.join(", ")}`, ""] : []),
    post.make.trim().replace(/(?<!\n)\n(?!\n)/g, "  \n"), // keep each shot or slide on its own line
    "",
    ...(post.caption ? [`**${labels.caption}**`, "", "```text", post.caption.trim(), "```", ""] : []),
  ];
}

/** What only the user knows, once, before the first post. */
function factsSection(plan, labels) {
  const list = (label, lines) => (lines.length > 0 ? [`**${label}**`, "", ...lines.map((line) => `- ${line}`), ""] : []);
  return [
    ...list(labels.fillIn, missingFacts(plan).map(({ fact, posts }) => `${fact}: ${posts.map((post) => `${post.date} ${post.title}`).join("; ")}`)),
    ...list(labels.needs, plan.needs ?? []),
  ];
}

export function toMarkdown(plan, labels) {
  const weeks = weeksOf(plan);
  const heading = (week) => `## ${labels.week} ${week.number} (${week.from} – ${week.to})`;
  const lines = [
    `# ${plan.title}`,
    "",
    [plan.account, `${plan.start} – ${plan.end}`, plan.timezone].filter(Boolean).join(" · "),
    "",
    ...(plan.overview ? [plan.overview.trim(), ""] : []),
    ...factsSection(plan, labels),
    ...weeks.flatMap((week) => [
      heading(week),
      "",
      `| ${[labels.date, labels.time, labels.format, labels.post].join(" | ")} |`,
      "| --- | --- | --- | --- |",
      ...week.posts.map((post) => `| ${weekday(plan, post.date)} ${post.date} | ${post.time ?? ""} | ${labels[post.format]} | ${cell(post.title)} |`),
      "",
      ...week.posts.flatMap((post) => postSection(plan, post, labels)),
    ]),
  ];
  return `${lines.join("\n").trimEnd()}\n`;
}

const csvField = (value) => {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function toCsv(plan, labels, dateStyle) {
  const dateText = (date) => (dateStyle === "us" ? `${date.slice(5, 7)}/${date.slice(8, 10)}/${date.slice(0, 4)}` : date);
  // The first column becomes the page title in Notion.
  const header = ["Name", "Date", "Time", "Day", "Week", "Format", "What to make", "Caption", "Fill in first", "Status"];
  const rows = weeksOf(plan).flatMap((week) =>
    week.posts.map((post) => [
      post.title,
      dateText(post.date),
      post.time,
      weekday(plan, post.date),
      week.number,
      labels[post.format],
      post.make.trim(),
      post.caption?.trim(),
      blanksOf(post).join(", "),
      "To do",
    ]),
  );
  return `${[header, ...rows].map((row) => row.map(csvField).join(",")).join("\r\n")}\r\n`;
}
