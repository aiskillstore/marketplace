// One large file from the web: never begun without room for it, goes on where it was cut off, and is checked byte for byte.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, renameSync, rmSync, statSync, statfsSync } from "node:fs";
import { dirname } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { setTimeout as pause } from "node:timers/promises";

const SPARE = 300e6; // bytes that stay free beside the file
export const MB = (bytes) => (bytes < 1e6 ? `${Math.round(bytes / 1e3)} kB` : `${Math.round(bytes / 1e6)} MB`);
const sizeOf = (path) => (existsSync(path) ? statSync(path).size : 0);
const partOf = (path) => `${path}.part`;

/** Throws before anything is fetched if the disk cannot take what is still to come. files: [{ path, bytes }] in one folder. */
export const checkRoom = (files, spare = SPARE) => {
  const folder = dirname(files[0].path), disk = statfsSync(folder), free = disk.bavail * disk.bsize; const need = files.reduce((sum, { path, bytes }) => sum + Math.max(0, bytes - sizeOf(partOf(path))), 0);
  if (free < need + spare) throw new Error(`not enough room in ${folder}: ${MB(need)} are still to come and ${MB(spare)} should stay free, but only ${MB(free)} are. Nothing was downloaded. Free some space, or set LYRIC_MODELS to a folder on another disk`);
};

/** One attempt, from where the last one stopped. Resolves when the server has sent everything it wanted to. */
const attempt = async ({ url, path, bytes, name }, signal) => {
  const part = partOf(path), have = sizeOf(part);
  const reply = await fetch(url, { signal, headers: have ? { range: `bytes=${have}-` } : {} });
  if (reply.status === 416) { rmSync(part, { force: true }); throw new Error("the part on disk does not fit the file"); }
  if (!reply.ok) throw Object.assign(new Error(`${url} answered ${reply.status}`), { final: reply.status < 500 && reply.status !== 429 });
  const from = reply.status === 206 ? have : 0; let [seen, told] = [from, from]; // a server that cannot go on sends it all again
  if (from) console.log(`  ${name}: going on from ${MB(from)} of ${MB(bytes)}`);
  const count = new Transform({ transform(chunk, _, next) { seen += chunk.length; if (seen > bytes) return next(Object.assign(new Error(`${name} is larger than it should be`), { spoiled: true })); if (seen - told > bytes / 10) { told = seen; console.log(`  ${name}: ${MB(seen)} of ${MB(bytes)}`); } next(null, chunk); } });
  await pipeline(Readable.fromWeb(reply.body), count, createWriteStream(part, { flags: from ? "a" : "w" }), { signal });
};
const hashOf = async (path) => { const hash = createHash("sha256"); await pipeline(createReadStream(path), hash); return hash.digest("hex"); };

/** { url, path, bytes, sha256, name } → the file at path, whole and right, or an error that says what to do. tries: attempts in a row that bring nothing; quiet: ms without a byte after which a connection counts as broken. */
export const download = async (file, { tries = 5, wait = 2000, quiet = 60000 } = {}) => {
  const { url, path, bytes, sha256, name } = file, part = partOf(path), host = new URL(url).host;
  if (sizeOf(part)) { const before = sizeOf(part); await pause(Math.min(wait, 2000)); if (sizeOf(part) > before) throw new Error(`${name} is being downloaded by another run; wait for that one, then try again`); }
  for (let idle = 0; sizeOf(part) < bytes;) {
    const before = sizeOf(part), stop = new AbortController(); let last = before; const watch = setInterval(() => { const now = sizeOf(part); if (now === last) stop.abort(new Error("no data")); last = now; }, quiet);
    const error = await attempt(file, stop.signal).then(() => null, (e) => e).finally(() => clearInterval(watch));
    if (error?.code === "ENOSPC") throw new Error(`the disk is full. ${MB(sizeOf(part))} of ${name} are kept; free ${MB(bytes - sizeOf(part) + SPARE)} and run the same command again, it goes on from there`);
    if (error?.spoiled) { rmSync(part, { force: true }); throw new Error(`${error.message}; nothing was kept. ${host} is sending something else; try again, or another HF_ENDPOINT`); }
    if (error?.final) throw error;
    idle = sizeOf(part) > before ? 0 : idle + 1;
    if (sizeOf(part) >= bytes) break;
    if (idle >= tries) throw new Error(sizeOf(part) ? `the connection to ${host} broke at ${MB(sizeOf(part))} of ${MB(bytes)}. That part is kept: run the same command again and it goes on from there` : `could not reach ${host} (${error?.cause?.code ?? error?.message ?? "no data"}); check the network, set HF_ENDPOINT to a mirror, or put ${url} into ${dirname(path)} as ${name}`);
    await pause(wait * Math.max(1, idle));
  }
  if ((await hashOf(part)) !== sha256) { rmSync(part, { force: true }); throw new Error(`${name} does not match its checksum, so it was deleted. Run the same command again; if it happens twice, the network or the mirror changes the file`); }
  renameSync(part, path);
};
