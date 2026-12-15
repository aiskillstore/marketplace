#!/usr/bin/env node
// Offline renderer. The same scoring function runs in Node and in the report.
const fs = require("node:fs");
const path = require("node:path");
const { parseArgs } = require("node:util");
const areas = require("../assets/checks.json");

function score(areas, review) {
  const points = { pass: 1, friction: 0.5, fail: 0 };
  const rows = areas.flatMap((group, i) =>
    group.checks.map((rule) => {
      const item = review.checks[rule.id] || { status: "untested" };
      return { ...rule, area: i, areaName: group.name, ...item };
    }),
  );
  function totals(list) {
    const counts = { pass: 0, friction: 0, fail: 0, untested: 0, na: 0, blockers: 0 };
    for (const row of list) {
      counts[row.status]++;
      if (row.blocker) counts.blockers++;
    }
    const applicable = list.length - counts.na;
    const tested = applicable - counts.untested;
    const earned = list.reduce((sum, v) => sum + (points[v.status] || 0), 0);
    return {
      ...counts,
      earned,
      applicable,
      tested,
      score: tested ? Math.round((100 * earned) / tested) : null,
    };
  }
  return {
    rows,
    total: totals(rows),
    groups: areas.map((area, i) => ({
      name: area.name,
      ...totals(rows.filter((r) => r.area === i)),
    })),
  };
}

function validate(areas, review) {
  function error(msg) {
    throw new Error(msg);
  }
  function object(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }
  function text(v, field, limit = 1200) {
    if (typeof v !== "string" || !v.trim() || v.length > limit)
      error("Enter " + field + " (1–" + limit + " characters).");
    return v.trim();
  }
  const ids = new Set(areas.flatMap((a) => a.checks.map((c) => c.id)));
  if (!object(review) || !object(review.checks))
    error("Expected a review object with checks keyed by ID. Scanner flags require review first.");
  const clean = {};
  for (const key of Object.keys(review))
    if (!["project", "scope", "method", "date", "checks"].includes(key))
      error("Unknown review field " + key);
  clean.project = text(review.project, "project", 90);
  clean.scope = text(review.scope, "scope", 400);
  clean.method = text(review.method, "test method", 260);
  clean.date = text(review.date, "review date", 10);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(clean.date) ||
    !Number.isFinite(Date.parse(clean.date)) ||
    new Date(clean.date).toISOString().slice(0, 10) !== clean.date
  )
    error("Use a real date in YYYY-MM-DD format.");
  clean.checks = {};
  for (const [id, row] of Object.entries(review.checks)) {
    if (!ids.has(id)) error("Unknown check " + id);
    if (!object(row)) error(id + " requires a status and evidence.");
    for (const key of Object.keys(row))
      if (!["status", "evidence", "fix", "source", "retest", "blocker"].includes(key))
        error(id + " has unknown field " + key);
    if (!["pass", "friction", "fail", "untested", "na"].includes(row.status))
      error(id + " has an invalid status.");
    if (
      row.blocker !== undefined &&
      (typeof row.blocker !== "boolean" || (row.blocker && row.status !== "fail"))
    )
      error(id + " can only be a blocker if it failed.");
    const item = { status: row.status };
    if (row.status !== "untested" || row.evidence !== undefined)
      item.evidence = text(row.evidence, id + " evidence or reason");
    const issue = ["fail", "friction"].includes(row.status);
    if (issue) {
      item.fix = text(row.fix, id + " proposed change");
      if (row.blocker) item.blocker = true;
    } else if (row.fix !== undefined) error(id + " only needs a fix for friction or failure.");
    for (const key of ["source", "retest"])
      if (row[key] !== undefined) item[key] = text(row[key], id + " " + key);
    clean.checks[id] = item;
  }
  return clean;
}

function inline(value) {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
}

function render(review) {
  const template = fs.readFileSync(path.join(__dirname, "../assets/scoreboard.html"), "utf8");
  return template
    .replace("/*SCORING*/", () => [score, validate, inline].map((fn) => fn.toString()).join("\n"))
    .replace("/*PAYLOAD*/", () => inline({ areas, review: validate(areas, review) }));
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      html: { type: "string" },
      blank: { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help || positionals.length !== (values.blank ? 0 : 1)) {
    console.log("Usage: node score.cjs (review.json | --blank) [--html report.html]");
    if (!values.help) process.exitCode = 1;
    return;
  }
  const today = new Date();
  const review = validate(
    areas,
    values.blank
      ? {
          project: "New review",
          scope: "Choose the screens and tasks to evaluate.",
          method: "Set the test method and devices.",
          date: new Date(today.getTime() - today.getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 10),
          checks: {},
        }
      : JSON.parse(fs.readFileSync(positionals[0], "utf8")),
  );
  const { total, groups } = score(areas, review);
  if (values.html) {
    if (!/\.html?$/i.test(values.html)) throw Error("Use an HTML output path.");
    fs.writeFileSync(values.html, render(review), { flag: "wx", mode: 0o600 });
  }
  console.log(JSON.stringify({ project: review.project, total, groups }, null, 2));
}
module.exports = { areas, validate, score, render };
if (require.main === module)
  try {
    main();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
