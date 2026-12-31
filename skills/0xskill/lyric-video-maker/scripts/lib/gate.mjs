// What stands between a film and its export: the check must have seen this very film, and every fault must be repaired or accepted in words.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const LEAST = 25; // letters of a reason
const file = (dir) => join(dir, "check.json");
const files = (dir, path) => readdirSync(join(dir, path), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(dir, `${path}/${e.name}`) : [`${path}/${e.name}`])).sort();
/** One number for everything the picture depends on. */
export const printOf = (dir) => { const hash = createHash("sha256"); for (const name of [...files(dir, "film"), ...files(dir, "kit"), "song/words.json"]) if (name !== "film/clarity.json") hash.update(name).update(readFileSync(join(dir, name))); return hash.digest("hex").slice(0, 16); };
export const readCheck = (dir) => (existsSync(file(dir)) ? JSON.parse(readFileSync(file(dir), "utf8")) : null);
/** faults: { key: "37" or "chorus", what, kind }. A reason holds for the kind of fault it was given for. */
export const openFaults = ({ faults, accepted }) => faults.filter(({ key, kind }) => !accepted.some((a) => a.key === key && a.kinds.includes(kind)));
export const saveCheck = (dir, check) => { writeFileSync(file(dir), `${JSON.stringify(check, null, 1)}\n`); return check; };

/** "37=The word is smoke on purpose; chorus=…" → reasons, one of its own for every word. */
export const accept = (dir, text) => {
  const check = readCheck(dir); if (!check) throw new Error("run check.mjs first: only a fault it has found can be accepted");
  const given = text.split(/;\s*(?=[\w-]+=)/).filter(Boolean).map((part) => { const [, key, why] = part.trim().match(/^([\w-]+)=(.+)$/s) ?? []; const own = check.faults.filter((f) => f.key === key); if (!own.length) throw new Error(`cannot read "${part}", or there is no such fault; write number=reason; number=reason`); if (why.trim().length < LEAST) throw new Error(`${key}: say in a full sentence why this may stay; the user will read it`); return { key, kinds: [...new Set(own.map((f) => f.kind))], what: own.map((f) => f.what).join("; "), why: why.trim() }; });
  const all = [...check.accepted.filter((a) => !given.some((g) => g.key === a.key)), ...given];
  const twice = all.find((a, i) => all.findIndex((b) => b.why === a.why) !== i); if (twice) throw new Error(`${twice.key}: the same reason as for another word; look at each one and say what is true of it`);
  return saveCheck(dir, { ...check, accepted: all });
};
/** Null if the film may be exported, otherwise why not. */
export const barred = (dir) => {
  const check = readCheck(dir);
  if (!check?.whole || check.print !== printOf(dir)) return "stale";
  const open = openFaults(check);
  return open.length ? `${open.length} fault(s) are open, so there is no export:\n${open.slice(0, 30).map((f) => `  ${f.what}`).join("\n")}\nrepair them, or accept each one with a reason of its own that the user will read: check.mjs <project> --accept "37=…; 41=…"` : null;
};
