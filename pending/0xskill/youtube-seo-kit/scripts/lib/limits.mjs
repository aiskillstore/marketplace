// YouTube's published limits (references/youtube-limits.md has the sources) as checks on a pack.
// Each check returns findings: `{ level: "error" | "warn" | "info" | "ok", field, message }`.

const LIMITS = {
  titleChars: 100,
  descriptionChars: 5000,
  descriptionApiBytes: 5000,
  tagsChars: 500,
  hashtagsIgnoredAbove: 60,
  minChapters: 3,
  minChapterSeconds: 10,
};
const GUIDANCE = { titleVisibleChars: 60, maxCapsWords: 2, maxEmoji: 2, maxHashtags: 5 };
const LONG_VIDEO_SECONDS = 180;

const INVALID = /[<>]/;
const EMOJI = /\p{Extended_Pictographic}/gu;
const HASHTAG = /(^|[^\p{L}\p{N}_&])#([\p{L}\p{N}_]+)/gu;
const CHAPTER_LINE = /^\s*(?:[-*•]\s*)?\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?(?=\s|$)\s*[-–—:|]?\s*(.*)$/;
const ANY_TIME = /(?<![\d:])(?:\d{1,2}:)?\d{1,2}:\d{2}(?![\d:])/;
const CHAPTER_TO_FILL = /^\s*\?\?:\?\?\s+\S/;

const chars = (text) => [...text].length;
const collect = (field) => {
  const found = [];
  return { found, add: (level, message) => found.push({ level, field, message }) };
};

export function parseTime(value) {
  if (!/^\d{1,2}(:\d{1,2}){1,2}$/.test(String(value).trim())) return null;
  return String(value)
    .trim()
    .split(":")
    .map(Number)
    .reduce((total, part) => total * 60 + part, 0);
}

/** Length of the tag list as the YouTube Data API counts it. */
export function tagsLength(tags) {
  const quoted = tags.map((tag) => chars(tag) + (/\s/.test(tag) ? 2 : 0));
  return quoted.reduce((sum, length) => sum + length, 0) + Math.max(0, tags.length - 1);
}

export const extractHashtags = (text) => [...text.matchAll(HASHTAG)].map((match) => `#${match[2]}`);

export function extractChapters(description) {
  return description
    .split("\n")
    .map((line) => CHAPTER_LINE.exec(line))
    .filter(Boolean)
    .map((match) => ({ time: match[1], seconds: parseTime(match[1]), label: match[2].trim() }));
}

export function checkTitle(title, field) {
  const { found, add } = collect(field);
  if (!title) {
    add("error", "is missing or empty");
    return found;
  }
  const length = chars(title);
  if (length > LIMITS.titleChars) add("error", `${length} characters; YouTube allows ${LIMITS.titleChars}`);
  else add("ok", `${length}/${LIMITS.titleChars} characters`);
  if (length > GUIDANCE.titleVisibleChars && length <= LIMITS.titleChars) {
    add("info", `viewers may see only the start: "${[...title].slice(0, GUIDANCE.titleVisibleChars).join("")}"`);
  }
  if (INVALID.test(title)) add("error", "contains < or >, which YouTube rejects");
  const caps = title.split(/\s+/).filter((word) => /\p{Lu}{2,}/u.test(word) && word === word.toUpperCase());
  if (caps.length > GUIDANCE.maxCapsWords) add("warn", `${caps.length} ALL-CAPS words; YouTube advises limiting them`);
  const emoji = title.match(EMOJI) ?? [];
  if (emoji.length > GUIDANCE.maxEmoji) add("warn", `${emoji.length} emoji; YouTube advises limiting them`);
  return found;
}

function checkOrder(chapters, videoLength, add) {
  chapters.forEach((chapter, index) => {
    const next = chapters[index + 1];
    const end = next ? next.seconds : videoLength;
    if (chapter.label === "") add("warn", `${chapter.time} has no chapter title`);
    const isPastEnd = videoLength !== null && chapter.seconds >= videoLength;
    if (isPastEnd) add("error", `${chapter.time} is at or after the end of the video`);
    if (next && next.seconds <= chapter.seconds) {
      add("error", `${next.time} is not after ${chapter.time}; timestamps must ascend`);
    } else if (!isPastEnd && end !== null && end - chapter.seconds < LIMITS.minChapterSeconds) {
      add("error", `"${chapter.label}" lasts ${end - chapter.seconds}s; a chapter needs ${LIMITS.minChapterSeconds}s`);
    }
  });
}

export function checkChapters(description, videoLength) {
  const { found, add } = collect("chapters");
  const chapters = extractChapters(description);
  const toFill = description.split("\n").filter((line) => CHAPTER_TO_FILL.test(line)).length;
  if (chapters.length + toFill === 0) {
    const isLong = videoLength !== null && videoLength >= LONG_VIDEO_SECONDS;
    add(isLong ? "warn" : "info", "no chapter timestamps in the description");
    return found;
  }
  if (chapters[0]?.seconds !== 0) add("error", "the first timestamp must be 00:00");
  const firstTime = description.match(ANY_TIME)?.[0];
  if (chapters.length > 0 && firstTime !== chapters[0].time) {
    add("warn", `${firstTime} stands before the list; YouTube wants 00:00 to be the first timestamp, so say it without the time or below the list`);
  }
  if (chapters.length + toFill < LIMITS.minChapters) {
    add("error", `${chapters.length + toFill} chapters; YouTube needs at least ${LIMITS.minChapters}`);
  }
  checkOrder(chapters, toFill > 0 ? null : videoLength, add);
  if (toFill > 0) add("info", `${toFill} times still say ??:??; the user must fill them in before pasting`);
  else if (videoLength === null) add("info", "no --length given, so the last chapter was not measured");
  if (!found.some(({ level }) => level === "error")) {
    add("ok", `${chapters.length + toFill} chapters: ${chapters.map(({ time }) => time).join(", ")}`);
  }
  return found;
}

export function checkDescription(description) {
  const { found, add } = collect("description");
  if (!description?.trim()) {
    add("error", "is missing or empty");
    return found;
  }
  const length = chars(description);
  const bytes = Buffer.byteLength(description, "utf8");
  if (length > LIMITS.descriptionChars) add("error", `${length} characters; YouTube allows ${LIMITS.descriptionChars}`);
  else add("ok", `${length}/${LIMITS.descriptionChars} characters`);
  if (bytes > LIMITS.descriptionApiBytes && length <= LIMITS.descriptionChars) {
    add("warn", `${bytes} bytes; Studio takes it, but upload tools that use YouTube's API stop at ${LIMITS.descriptionApiBytes} bytes`);
  }
  if (INVALID.test(description)) add("error", "contains < or >, which YouTube rejects");
  if (description.split("\n").some((line) => /^\s*tags?\s*:/i.test(line) || line.split(",").length >= 10)) {
    add("warn", "a line looks like a list of tags; YouTube's spam policy forbids those in a description");
  }
  return found;
}

export function checkHashtags(title, description) {
  const { found, add } = collect("hashtags");
  const all = extractHashtags(`${title ?? ""}\n${description ?? ""}`);
  const count = new Set(all.map((tag) => tag.toLowerCase())).size;
  if (count > LIMITS.hashtagsIgnoredAbove) {
    add("error", `${count}; above ${LIMITS.hashtagsIgnoredAbove} YouTube ignores all of them`);
  } else if (count > GUIDANCE.maxHashtags) {
    add("warn", `${count}; YouTube shows at most three by the title, and more make each less relevant`);
  } else add(count === 0 ? "info" : "ok", count === 0 ? "none" : `${count}: ${[...new Set(all)].join(" ")}`);
  return found;
}

export function checkTags(tags) {
  const { found, add } = collect("tags");
  if (!tags?.length) {
    add("info", "none");
    return found;
  }
  const length = tagsLength(tags);
  const isOver = length > LIMITS.tagsChars;
  add(isOver ? "error" : "ok", `${tags.length} tags, ${length}/${LIMITS.tagsChars} characters as YouTube counts them`);
  tags.filter((tag) => INVALID.test(tag)).forEach((tag) => add("error", `"${tag}" contains < or >`));
  tags.filter((tag) => tag.startsWith("#")).forEach((tag) => add("error", `"${tag}" starts with #; tags are not hashtags`));
  const lower = tags.map((tag) => tag.toLowerCase());
  tags.filter((_, i) => lower.indexOf(lower[i]) < i).forEach((tag) => add("warn", `"${tag}" is there twice`));
  return found;
}
