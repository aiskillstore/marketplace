#!/usr/bin/env node
// Validate Instagram captions, hashtag sets, alt text and a first comment against Instagram's
// published limits (see references/instagram-limits.md for sources and check dates).
// Zero dependencies. Node 18+.

import { readFileSync } from "node:fs";
import { basename } from "node:path";

const LIMITS = {
  captionChars: 2200, // Instagram Platform API reference, IG User Media
  hashtagsPerPost: 5, // Instagram Help Center: "You can use up to 5 tags on a post."
  mentionsPerCaption: 20, // Instagram Platform API reference, IG User Media
  altTextChars: 1000, // Instagram Platform API reference, alt_text
};

const GUIDANCE = {
  firstLineChars: 125, // feed shows roughly the first line or two before "more" (guidance, not a rule)
  altTextComfortChars: 250, // screen-reader comfort (guidance)
  ranges: {
    "caption-short": [1, 300],
    "caption-medium": [250, 1000],
    "caption-long": [900, 2200],
  },
};

const HELP = `check-caption.mjs - check Instagram caption kits against Instagram's limits

Usage:
  node scripts/check-caption.mjs <file> [--json]
  node scripts/check-caption.mjs --text "caption text" [--json]

<file> is either
  - a Markdown kit with fenced blocks whose info string is one of:
      caption-short, caption-medium, caption-long, caption (any number),
      hashtags (an alternate hashtag set), first-comment, alt-text, alt-text-1 ... alt-text-20
  - or a plain-text file, read as one caption.

Hard limits (errors, exit code 1):
  caption > ${LIMITS.captionChars} characters, > ${LIMITS.hashtagsPerPost} hashtags in a caption,
  caption + first comment > ${LIMITS.hashtagsPerPost} hashtags together, > ${LIMITS.mentionsPerCaption} @mentions,
  alt text > ${LIMITS.altTextChars} characters, empty block.
Guidance (warnings): first line > ${GUIDANCE.firstLineChars} characters, hashtags in the first line,
  hashtags in the first comment, broken hashtags (#self-care becomes #self), duplicate tags,
  alt text > ${GUIDANCE.altTextComfortChars} characters or starting with "image of".

Options:
  --json   print a machine-readable report
  --help   show this help`;

function parseArgs(argv) {
  const args = { file: null, text: null, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--json") args.json = true;
    else if (arg === "--text") {
      if (argv[i + 1] === undefined) throw new Error("--text needs a value");
      args.text = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--")) throw new Error(`unknown option ${arg} (see --help)`);
    else if (args.file === null) args.file = arg;
    else throw new Error(`only one file can be checked at a time (got ${args.file} and ${arg})`);
  }
  return args;
}

const FENCE = /^(`{3,}|~{3,})[ \t]*([A-Za-z0-9_-]+)?[^\n]*\n([\s\S]*?)\n\1[ \t]*$/gm;
const KNOWN_KIND = /^(caption(-short|-medium|-long)?|hashtags|first-comment|alt-text(-\d{1,2})?)$/;

/** Labeled blocks from a Markdown kit, or the whole text as one caption. */
function readBlocks(text, source = "input") {
  const blocks = [];
  for (const match of text.matchAll(FENCE)) {
    const label = (match[2] ?? "").toLowerCase();
    if (KNOWN_KIND.test(label)) blocks.push({ label, body: match[3] });
  }
  if (blocks.length > 0) return blocks;
  if (/```|~~~/.test(text)) {
    throw new Error(
      `${source}: found code fences but none labeled caption-short / caption-medium / caption-long / caption / hashtags / first-comment / alt-text`,
    );
  }
  return [{ label: "caption", body: text.replace(/\s+$/, "") }];
}

const HASHTAG_TOKEN = /(^|[^\p{L}\p{N}_&/])#([^\s#]*)/gu;
const HASHTAG_BODY = /^[\p{L}\p{M}\p{N}_]+/u;
const MENTION = /(^|[^\p{L}\p{N}_.])@([A-Za-z0-9._]{1,30})/gu;

/** Hashtags as Instagram would read them, plus tokens that would be cut short. */
function findHashtags(text) {
  const tags = [];
  const broken = [];
  for (const match of text.matchAll(HASHTAG_TOKEN)) {
    const raw = match[2];
    const body = HASHTAG_BODY.exec(raw)?.[0];
    if (!body) {
      if (raw.length > 0 && /[\p{L}\p{N}]/u.test(raw)) broken.push({ raw: `#${raw}`, becomes: null });
      continue;
    }
    tags.push(`#${body}`);
    const rest = raw.slice(body.length);
    if (/[\p{L}\p{N}]/u.test(rest)) broken.push({ raw: `#${raw}`, becomes: `#${body}` });
  }
  return { tags, broken };
}

function findMentions(text) {
  return [...text.matchAll(MENTION)].map((match) => `@${match[2]}`);
}

function measure(text) {
  return { chars: [...text].length, utf16: text.length };
}

function checkCaption(block, firstCommentTags) {
  const errors = [];
  const warnings = [];
  const { chars, utf16 } = measure(block.body);
  const { tags, broken } = findHashtags(block.body);
  const mentions = findMentions(block.body);
  const firstLine = block.body.split("\n")[0];

  if (block.body.trim() === "") errors.push("empty caption");
  if (chars > LIMITS.captionChars) {
    errors.push(`${chars} characters; Instagram allows ${LIMITS.captionChars}`);
  } else if (utf16 > LIMITS.captionChars) {
    warnings.push(
      `${chars} characters but ${utf16} UTF-16 units (emoji count double in some tools); trim to be safe`,
    );
  }
  if (tags.length > LIMITS.hashtagsPerPost) {
    errors.push(`${tags.length} hashtags; Instagram allows ${LIMITS.hashtagsPerPost} per post`);
  }
  const combined = tags.length + firstCommentTags.length;
  if (firstCommentTags.length > 0 && combined > LIMITS.hashtagsPerPost) {
    errors.push(
      `${combined} hashtags with the first comment; the ${LIMITS.hashtagsPerPost}-tag limit covers caption and comments together`,
    );
  }
  if (mentions.length > LIMITS.mentionsPerCaption) {
    errors.push(`${mentions.length} @mentions; the limit is ${LIMITS.mentionsPerCaption}`);
  }
  for (const item of broken) {
    warnings.push(
      item.becomes
        ? `${item.raw} will be read as ${item.becomes} (only letters, numbers and _ work in hashtags)`
        : `${item.raw} is not a working hashtag`,
    );
  }
  const lower = tags.map((tag) => tag.toLowerCase());
  const duplicates = [...new Set(lower.filter((tag, index) => lower.indexOf(tag) !== index))];
  if (duplicates.length > 0) warnings.push(`duplicate hashtags: ${duplicates.join(", ")}`);
  if ([...firstLine].length > GUIDANCE.firstLineChars) {
    warnings.push(
      `first line is ${[...firstLine].length} characters; the feed preview may cut it before ${GUIDANCE.firstLineChars}`,
    );
  }
  if (findHashtags(firstLine).tags.length > 0) warnings.push("hashtags in the first line push the hook out of the preview");
  const range = GUIDANCE.ranges[block.label];
  if (range && (chars < range[0] || chars > range[1])) {
    warnings.push(`${block.label} is ${chars} characters; aim for ${range[0]}-${range[1]}`);
  }
  return {
    label: block.label,
    chars,
    utf16,
    hashtags: tags,
    mentions: mentions.length,
    firstLineChars: [...firstLine].length,
    errors,
    warnings,
  };
}

function checkHashtagSet(block) {
  const { tags, broken } = findHashtags(block.body);
  const errors = [];
  const warnings = [];
  if (tags.length === 0) errors.push("no hashtags in this set");
  if (tags.length > LIMITS.hashtagsPerPost) {
    errors.push(`${tags.length} hashtags; Instagram allows ${LIMITS.hashtagsPerPost} per post`);
  }
  for (const item of broken) warnings.push(`${item.raw} will be read as ${item.becomes ?? "nothing"}`);
  return { label: block.label, hashtags: tags, errors, warnings };
}

function checkAltText(block) {
  const { chars } = measure(block.body.trim());
  const errors = [];
  const warnings = [];
  if (chars === 0) errors.push("empty alt text");
  if (chars > LIMITS.altTextChars) errors.push(`${chars} characters; the limit is ${LIMITS.altTextChars}`);
  else if (chars > GUIDANCE.altTextComfortChars) {
    warnings.push(`${chars} characters; screen-reader users are best served by 1-2 sentences`);
  }
  if (/^(an?\s+)?(image|photo|picture)\s+of\b/i.test(block.body.trim())) {
    warnings.push('starts with "image of"; screen readers already announce an image');
  }
  if (findHashtags(block.body).tags.length > 0) warnings.push("hashtags do not belong in alt text");
  return { label: block.label, chars, errors, warnings };
}

function checkFirstComment(block) {
  const { tags } = findHashtags(block.body);
  const errors = [];
  const warnings = [];
  if (block.body.trim() === "") errors.push("empty first comment");
  if (tags.length > 0) {
    warnings.push(
      `${tags.length} hashtag(s) in the first comment: they count toward the ${LIMITS.hashtagsPerPost}-tag limit and Instagram Search reads captions, not comments`,
    );
  }
  return { label: block.label, chars: measure(block.body).chars, hashtags: tags, errors, warnings };
}

function checkKit(blocks) {
  const firstComment = blocks.find((block) => block.label === "first-comment");
  const firstCommentTags = firstComment ? findHashtags(firstComment.body).tags : [];
  return blocks.map((block) => {
    if (block.label.startsWith("caption")) return checkCaption(block, firstCommentTags);
    if (block.label === "hashtags") return checkHashtagSet(block);
    if (block.label.startsWith("alt-text")) return checkAltText(block);
    return checkFirstComment(block);
  });
}

function formatReport(source, results) {
  const lines = [`Instagram caption check: ${source}`, ""];
  for (const result of results) {
    const facts = [
      result.chars !== undefined ? `${result.chars} chars` : null,
      result.hashtags ? `${result.hashtags.length} hashtags` : null,
      result.mentions !== undefined ? `${result.mentions} mentions` : null,
      result.firstLineChars !== undefined ? `first line ${result.firstLineChars} chars` : null,
    ].filter(Boolean);
    const status = result.errors.length > 0 ? "FAIL" : result.warnings.length > 0 ? "WARN" : "OK";
    lines.push(`[${status}] ${result.label}: ${facts.join(", ")}`);
    if (result.hashtags?.length) lines.push(`       tags: ${result.hashtags.join(" ")}`);
    for (const error of result.errors) lines.push(`       error: ${error}`);
    for (const warning of result.warnings) lines.push(`       warning: ${warning}`);
  }
  const errorCount = results.reduce((sum, result) => sum + result.errors.length, 0);
  const warningCount = results.reduce((sum, result) => sum + result.warnings.length, 0);
  lines.push("", `${results.length} block(s) checked: ${errorCount} error(s), ${warningCount} warning(s).`);
  return lines.join("\n");
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`error: ${error.message}`);
    process.exit(2);
  }
  if (args.help || (args.file === null && args.text === null)) {
    console.log(HELP);
    process.exit(args.help ? 0 : 2);
  }
  let text;
  let source;
  try {
    text = args.text ?? readFileSync(args.file, "utf8");
    source = args.text === null ? basename(args.file) : "--text";
  } catch (error) {
    console.error(`error: cannot read ${args.file}: ${error.code === "ENOENT" ? "file not found" : error.message}`);
    process.exit(2);
  }
  let results;
  try {
    results = checkKit(readBlocks(text.replace(/\r\n/g, "\n"), source));
  } catch (error) {
    console.error(`error: ${error.message}`);
    process.exit(2);
  }
  const failed = results.some((result) => result.errors.length > 0);
  if (args.json) console.log(JSON.stringify({ source, limits: LIMITS, results }, null, 2));
  else console.log(formatReport(source, results));
  process.exit(failed ? 1 : 0);
}

main();
