// Remembers for a day what YouTube answered, in the system's temporary folder, so the pack check
// can tell a confirmed phrase from a guess without asking again and without leaving files behind.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const KEEP_MS = 24 * 60 * 60 * 1000;
const FILE = "phrase-check.json";

export const defaultFolder = () => join(tmpdir(), "youtube-seo-kit");

/** Every answer of the last day: `{ phrase, real, lang, country, checkedAt }`. */
export async function recall(folder = defaultFolder(), now = Date.now()) {
  try {
    const entries = JSON.parse(await readFile(join(folder, FILE), "utf8"));
    return entries.filter((entry) => now - Date.parse(entry.checkedAt) < KEEP_MS);
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return [];
    throw error;
  }
}

/** Adds the answers that came; a newer answer for the same phrase and place replaces the older. */
export async function remember(results, { lang, country }, folder = defaultFolder(), now = Date.now()) {
  const checkedAt = new Date(now).toISOString();
  const fresh = results
    .filter(({ real }) => real !== null)
    .map(({ phrase, real }) => ({ phrase, real, lang, country, checkedAt }));
  const key = (entry) => [entry.phrase, entry.lang, entry.country].join("\n");
  const replaced = new Set(fresh.map(key));
  const kept = (await recall(folder, now)).filter((entry) => !replaced.has(key(entry)));
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, FILE), `${JSON.stringify([...kept, ...fresh], null, 1)}\n`);
}
