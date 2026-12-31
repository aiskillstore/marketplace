// YouTube's own search suggestions: the list its search box offers while someone types.
// Each request carries the phrase, a language code and a country code, and nothing else: no
// cookie, no account, no key, and a client name that says nothing about the user's machine.

const ENDPOINT = "https://suggestqueries.google.com/complete/search";
const CLIENT_NAME = "node";
const TIMEOUT_MS = 15_000;
const PAUSE_MS = 150;
const TRIES = 2;
const FAILURES_BEFORE_STOP = 3;

/** Letters typed after a seed to see its longer phrases, for the languages that need their own. */
const LETTERS = {
  ja: [..."あかさたなはまやらわ"],
  ko: [..."ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ"],
  default: [..."abcdefghijklmnopqrstuvwxyz"],
};

class NoAnswer extends Error {}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The form phrases are compared in: suggestions come in lower case with single spaces. */
export const normalise = (phrase) => String(phrase).trim().toLowerCase().replace(/\s+/g, " ");

const unique = (items) => [...new Set(items)];

function reason(error) {
  if (error.name === "TimeoutError") return `no answer within ${TIMEOUT_MS / 1000} seconds`;
  return error.cause?.code ?? error.cause?.message ?? error.message;
}

/** One request: the phrases YouTube offers for `query`, in its order. */
export async function ask(query, { lang, country }) {
  const parameters = new URLSearchParams({
    client: "firefox", // the plain JSON form of the answer
    ds: "yt", // YouTube, not Google web search
    ie: "utf-8",
    oe: "utf-8",
    hl: lang,
    gl: country,
    q: query,
  });
  const response = await fetch(`${ENDPOINT}?${parameters}`, {
    headers: { "user-agent": CLIENT_NAME },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`the service answered ${response.status}`);
  const body = await response.json();
  if (!Array.isArray(body?.[1])) throw new Error("the answer was not a list of phrases");
  return body[1].map(normalise);
}

async function askTwice(query, options) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await options.ask(query, options);
    } catch (error) {
      if (attempt === TRIES) throw new NoAnswer(reason(error));
      await wait(options.pause);
    }
  }
}

/**
 * Asks every query in turn with a short pause. Gives `{ query, offered }`, or `{ query, error }`
 * where no answer came. When the very first query fails there is no network to speak of, and after
 * three failures in a row there is none left, so the rest is not tried.
 */
export async function askAll(queries, given) {
  const options = { ask, pause: PAUSE_MS, ...given };
  const answers = [];
  let failedInARow = 0;
  let isGone = false;
  for (const query of queries) {
    if (isGone) {
      answers.push({ query, error: answers.at(-1).error });
      continue;
    }
    if (answers.length > 0) await wait(options.pause);
    try {
      answers.push({ query, offered: await askTwice(query, options) });
      failedInARow = 0;
    } catch (error) {
      if (!(error instanceof NoAnswer)) throw error;
      answers.push({ query, error: error.message });
      failedInARow += 1;
      isGone = answers.length === 1 || failedInARow === FAILURES_BEFORE_STOP;
    }
  }
  return answers;
}

/** The seed itself, then the seed followed by each letter of the language. */
export const withLetters = (seed, lang) => [
  seed,
  ...(LETTERS[lang] ?? LETTERS.default).map((letter) => `${seed} ${letter}`),
];

/**
 * Phrases YouTube offers for each seed, each phrase listed under the first seed that brought it.
 * The seeds in `letters` are also asked with every letter after them.
 */
export async function findPhrases(seeds, options) {
  const seen = new Set();
  const groups = [];
  const deep = (options.letters ?? []).map(normalise);
  for (const seed of unique([...deep, ...seeds.map(normalise)])) {
    const queries = deep.includes(seed) ? withLetters(seed, options.lang) : [seed];
    const answers = await askAll(queries, options);
    const phrases = unique(answers.flatMap(({ offered }) => offered ?? [])).filter(
      (phrase) => !seen.has(phrase),
    );
    phrases.forEach((phrase) => seen.add(phrase));
    const failed = answers.filter(({ error }) => error);
    groups.push({ seed, phrases, asked: answers.length, failed: failed.length, error: failed[0]?.error });
    if (failed.length === answers.length && groups.every((group) => group.failed === group.asked)) break;
  }
  return groups;
}

/**
 * A phrase is confirmed when YouTube, asked for exactly that phrase, offers it word for word.
 * `real` is null when no answer came: unchecked is not the same as not offered.
 */
export async function checkPhrases(phrases, options) {
  const answers = await askAll(unique(phrases.map(normalise)), options);
  return answers.map(({ query, offered, error }) =>
    offered
      ? { phrase: query, real: offered.includes(query), offered }
      : { phrase: query, real: null, offered: [], error },
  );
}
