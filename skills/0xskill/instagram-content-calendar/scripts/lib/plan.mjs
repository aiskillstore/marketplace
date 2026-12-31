// The content plan: which fields it has, what must be true of it, and how its weeks are counted.

import { captionProblems } from "./caption.mjs";

export const FEED_FORMATS = ["reel", "carousel", "photo"];
export const FORMATS = [...FEED_FORMATS, "story", "live"];

/** Words the files show. A plan in another language replaces them through "labels". */
export const DEFAULT_LABELS = {
  reel: "Reel",
  carousel: "Carousel",
  photo: "Photo",
  story: "Story",
  live: "Live",
  makeReel: "FILM",
  makeCarousel: "SLIDES",
  makePhoto: "PHOTO",
  makeStory: "STORY",
  makeLive: "LIVE",
  caption: "CAPTION",
  fillIn: "FILL IN FIRST",
  needs: "GOOD TO ADD",
  week: "Week",
  date: "Date",
  time: "Time",
  format: "Format",
  post: "Post",
};

const DAY_MS = 86400000;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseDate(value) {
  const match = DATE.exec(value ?? "");
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) return null;
  return { year, month, day, utc };
}

const isFilled = (value) => typeof value === "string" && value.trim() !== "";
const daysBetween = (from, to) => Math.round((parseDate(to).utc - parseDate(from).utc) / DAY_MS);
const addDays = (date, days) => new Date(parseDate(date).utc.getTime() + days * DAY_MS).toISOString().slice(0, 10);

function isTimeZone(zone) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return isFilled(zone);
  } catch {
    return false;
  }
}

/** Facts only the user has, left as [BRACKETS] in a caption or in the instructions. */
export function blanksOf(post) {
  return [...new Set(`${post.make ?? ""}\n${post.caption ?? ""}`.match(/\[[^\][\n]*\p{L}[^\][\n]*\]/gu) ?? [])];
}

/** Every missing fact once, with the posts that wait for it. */
export function missingFacts(plan) {
  const posts = new Map();
  for (const post of plan.posts) for (const blank of blanksOf(post)) posts.set(blank, [...(posts.get(blank) ?? []), post]);
  return [...posts].map(([fact, waiting]) => ({ fact, posts: waiting }));
}

/** Weeks are blocks of seven days counted from the first day of the plan, whatever weekday that is. */
export function weeksOf(plan) {
  const count = Math.ceil((daysBetween(plan.start, plan.end) + 1) / 7);
  return Array.from({ length: count }, (_, index) => {
    const from = addDays(plan.start, index * 7);
    const last = addDays(from, 6);
    const to = last < plan.end ? last : plan.end;
    return { number: index + 1, from, to, whole: to === last, posts: plan.posts.filter((post) => post.date >= from && post.date <= to) };
  });
}

export function sortPosts(posts) {
  const key = (post) => `${post.date} ${post.time ?? ""}`;
  return [...posts].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

function postProblems(post, plan) {
  const problems = [];
  const isFeed = FEED_FORMATS.includes(post.format);
  if (!parseDate(post.date)) problems.push(`"date" must be a real date as YYYY-MM-DD (got ${JSON.stringify(post.date)})`);
  else if (post.date < plan.start || post.date > plan.end) problems.push(`${post.date} is outside the plan (${plan.start} to ${plan.end})`);
  if (!FORMATS.includes(post.format)) problems.push(`"format" must be one of ${FORMATS.join(", ")} (got ${JSON.stringify(post.format)})`);
  if (post.time === undefined ? post.format !== "story" : !TIME.test(post.time)) problems.push(`"time" must be HH:MM in 24-hour time (got ${JSON.stringify(post.time)})`);
  if (!isFilled(post.title)) problems.push('"title" is missing');
  if (!isFilled(post.make)) problems.push('"make" is missing: say what to film, design or show, with the words on it');
  if (isFeed && !isFilled(post.caption)) problems.push('"caption" is missing: write the full caption, ready to paste');
  if (isFilled(post.caption)) {
    problems.push(...captionProblems(post.caption).map((problem) => `the caption ${problem}`));
  }
  return problems;
}

function weekProblems(plan) {
  if (plan.perWeek === undefined) return ['"perWeek" is missing: the number of posts asked for, such as 5 or {"reel": 2, "carousel": 1}'];
  // A format that was not asked for is asked for zero times.
  const wanted = typeof plan.perWeek === "number" ? { posts: plan.perWeek } : { reel: 0, carousel: 0, photo: 0, ...plan.perWeek };
  const unknown = Object.keys(wanted).filter((key) => key !== "posts" && !FORMATS.includes(key));
  if (unknown.length > 0) return [`"perWeek" has unknown formats: ${unknown.join(", ")}`];
  return weeksOf(plan).flatMap((week) =>
    Object.entries(wanted).flatMap(([format, target]) => {
      const count = week.posts.filter((post) => (format === "posts" ? FEED_FORMATS.includes(post.format) : post.format === format)).length;
      if (week.whole ? count === target : count <= target) return [];
      return [`week ${week.number} (${week.from} to ${week.to}) has ${count} ${format === "posts" ? "posts" : `x ${format}`}, asked for ${target}`];
    }),
  );
}

/** While people can sign up, order or book, most captions have to say how. */
function goalProblems({ goal, start, end, posts }) {
  if (goal === undefined) return [];
  const { say, from = start, until = end } = goal ?? {};
  if (!Array.isArray(say) || say.length === 0 || !say.every(isFilled)) return ['"goal" needs "say": the words that tell people how to act, such as ["book", "link in bio"]'];
  if (!parseDate(from) || !parseDate(until) || from > until) return ['"goal" has a wrong "from" or "until": the first and last day people can act, as YYYY-MM-DD'];
  const open = posts.filter((post) => FEED_FORMATS.includes(post.format) && post.date >= from && post.date <= until);
  const silent = open.filter((post) => !say.some((words) => post.caption.toLowerCase().includes(words.toLowerCase())));
  if (silent.length * 2 < open.length || open.length === 0) return [];
  return [`${silent.length} of the ${open.length} posts from ${from} to ${until} do not say how to act (${say.join(" / ")}): ${silent.map((post) => `${post.date} "${post.title}"`).join(", ")}`];
}

const openingOf = (post) => (post.caption?.trim().split("\n")[0].toLowerCase().match(/[\p{L}\p{N}'’]+/gu) ?? []).slice(0, 3).join(" ");

function repeated(posts, keyOf, describe) {
  const seen = new Map();
  return posts.flatMap((post) => {
    const key = keyOf(post);
    if (!key) return [];
    const first = seen.get(key);
    seen.set(key, first ?? post);
    return first ? [describe(first, post)] : [];
  });
}

/** Everything wrong with the plan, one plain sentence each. An empty list means it can be exported. */
export function planProblems(plan) {
  if (typeof plan !== "object" || plan === null || Array.isArray(plan)) return ["the plan must be a JSON object"];
  const problems = [];
  if (!isFilled(plan.title)) problems.push('"title" is missing');
  if (!isTimeZone(plan.timezone)) problems.push(`"timezone" must be a zone name such as "Australia/Sydney" or "America/Toronto" (got ${JSON.stringify(plan.timezone)})`);
  if (!parseDate(plan.start) || !parseDate(plan.end) || plan.start > plan.end) problems.push('"start" and "end" must be the first and last day of the plan as YYYY-MM-DD');
  if (!Array.isArray(plan.posts) || plan.posts.length === 0) problems.push('"posts" must be a list with at least one post');
  for (const key of ["eventMinutes", "reminderMinutes"]) {
    if (plan[key] !== undefined && !(Number.isInteger(plan[key]) && plan[key] > 0 && plan[key] <= 1440)) problems.push(`"${key}" must be a whole number of minutes from 1 to 1440`);
  }
  if (plan.needs !== undefined && !(Array.isArray(plan.needs) && plan.needs.every(isFilled))) problems.push('"needs" must be a list of texts, one fact each');
  const unknownLabels = Object.keys(plan.labels ?? {}).filter((key) => !(key in DEFAULT_LABELS));
  if (unknownLabels.length > 0) problems.push(`"labels" has unknown names: ${unknownLabels.join(", ")} (known: ${Object.keys(DEFAULT_LABELS).join(", ")})`);
  if (problems.length > 0) return problems;

  plan.posts.forEach((post, index) => {
    const name = `post ${index + 1}${isFilled(post?.title) ? ` "${post.title}"` : ""}`;
    if (typeof post !== "object" || post === null) problems.push(`${name} must be an object`);
    else problems.push(...postProblems(post, plan).map((problem) => `${name}: ${problem}`));
  });
  if (problems.length > 0) return problems;

  return [
    ...weekProblems(plan),
    ...goalProblems(plan),
    ...repeated(plan.posts, (post) => post.time && `${post.date} ${post.time}`, (a, b) => `"${a.title}" and "${b.title}" are at the same time, ${b.date} ${b.time}`),
    ...repeated(plan.posts, (post) => post.caption?.trim(), (a, b) => `"${a.title}" and "${b.title}" have the same caption`),
    ...repeated(plan.posts, openingOf, (a, b) => `"${a.title}" and "${b.title}" open with the same words: "${openingOf(b)}"`),
  ];
}
