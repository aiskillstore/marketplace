#!/usr/bin/env node
// What people type into YouTube search, from YouTube's own suggestions. Run with --help for usage.

import { parseArgs } from "node:util";

import { remember } from "./lib/phrase-store.mjs";
import { checkPhrases, findPhrases } from "./lib/suggestions.mjs";

const HELP = `Usage:
  node search-phrases.mjs find  "<seed>" ["<seed>" ...]     what YouTube offers for each seed
  node search-phrases.mjs check "<phrase>" ["<phrase>" ...]  which phrases are real

check asks YouTube for each phrase exactly as written. REAL means YouTube offers it back word for
word. NOT OFFERED comes with what YouTube offers instead: check one of those if it fits.

Options:
  --lang <code>      language of the phrases (default en)
  --country <code>   where the viewers are (default US)
  --letters "<seed>" find only: ask for this seed followed by every letter too, for the longer
                     phrases (27 requests); can be given more than once

Only the phrase, the language and the country are sent, to suggestqueries.google.com. Answers hold
no search volumes. Exit code: 0 done, 1 wrong use, 3 some or all phrases got no answer.
Node >= 18, no packages.`;

const OFFERED_SHOWN = 4;
const NO_ANSWER_EXIT = 3;

const noNetwork = (error) => `
No answer from YouTube's suggestion service (${error}).
If this agent blocks network access, ask the user to allow suggestqueries.google.com and run it again.
Behind a proxy, Node 22.21 or newer uses HTTPS_PROXY when NODE_USE_ENV_PROXY=1 is set.
Until an answer comes, no phrase is confirmed: say so in the pack and list the phrases as unchecked.`;

function printFound(groups, place) {
  for (const { seed, phrases, failed, asked } of groups) {
    console.log(`\n# ${seed} (${place})${failed > 0 ? ` - ${failed} of ${asked} requests got no answer` : ""}`);
    console.log(phrases.length > 0 ? phrases.join("\n") : "(nothing new offered)");
  }
  const total = groups.reduce((sum, { phrases }) => sum + phrases.length, 0);
  console.log(`\n${total} phrases offered. Pick the ones this video answers and run check on them.`);
}

function printChecked(results, place) {
  for (const { phrase, real, offered } of results) {
    if (real) console.log(`REAL         ${phrase}`);
    else if (real === null) console.log(`UNCHECKED    ${phrase}`);
    else {
      const near = offered.slice(0, OFFERED_SHOWN).join(" | ") || "nothing";
      console.log(`NOT OFFERED  ${phrase}   (offered instead: ${near})`);
    }
  }
  const count = (value) => results.filter(({ real }) => real === value).length;
  console.log(
    `\n${place}: ${count(true)} real, ${count(false)} not offered, ${count(null)} unchecked. ` +
      "Only the REAL ones may be called phrases people search for.",
  );
}

function readArguments(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      lang: { type: "string", default: "en" },
      country: { type: "string", default: "US" },
      letters: { type: "string", multiple: true, default: [] },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  const [command, ...phrases] = positionals;
  const lang = values.lang.toLowerCase();
  const country = values.country.toUpperCase();
  if (values.help) return { command: "help" };
  const given = command === "find" ? [...phrases, ...values.letters] : phrases;
  if (!["find", "check"].includes(command) || !given.some((phrase) => phrase.trim())) {
    throw new Error("Say find or check, then at least one phrase in quotes. See --help.");
  }
  if (!/^[a-z]{2,3}(-[a-z0-9]+)*$/.test(lang)) throw new Error(`"${lang}" is not a language code.`);
  if (!/^[A-Z]{2}$/.test(country)) throw new Error(`"${country}" is not a two-letter country code.`);
  return {
    command,
    phrases: phrases.filter((phrase) => phrase.trim()),
    options: { lang, country, letters: values.letters },
  };
}

async function main(argv) {
  const { command, phrases, options } = readArguments(argv);
  if (command === "help") {
    console.log(HELP);
    return 0;
  }
  const place = `${options.lang}-${options.country}`;
  let failure;
  if (command === "find") {
    const groups = await findPhrases(phrases, options);
    printFound(groups, place);
    failure = groups.find(({ error }) => error)?.error;
  } else {
    const results = await checkPhrases(phrases, options);
    printChecked(results, place);
    await remember(results, options);
    failure = results.find(({ error }) => error)?.error;
  }
  if (failure) console.error(noNetwork(failure));
  return failure ? NO_ANSWER_EXIT : 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
