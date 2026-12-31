// The cache is an output cache, not a second source of truth. It is consulted
// only after the current scene has passed validation.

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';

// Bump when frame capture, encoding or cache-key behavior changes; a stale cache would
// otherwise hide the renderer fix.
const CACHE_VERSION = 3;
const CACHE_ENV = 'DIDOO_HTML_RENDER_CACHE';
const CACHE_MAX_ENTRIES = 32;
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';

export function cacheDirectory() {
  if (process.env[CACHE_ENV]) return resolve(process.env[CACHE_ENV]);
  const home = homedir();
  if (process.platform === 'darwin') return join(home, 'Library', 'Caches', 'didoo-html-render');
  if (process.platform === 'win32') {
    return join(process.env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'didoo-html-render');
  }
  return join(process.env.XDG_CACHE_HOME || join(home, '.cache'), 'didoo-html-render');
}

export function cacheKey({ projectRoot, entryPath, resolved, browserPath, files }) {
  const hash = createHash('sha256');
  const browserMtime = safeMtime(browserPath);
  hash.update(JSON.stringify({
    version: CACHE_VERSION,
    platform: process.platform,
    arch: process.arch,
    entry: relative(projectRoot, entryPath),
    resolved,
    browserPath,
    browserMtime,
  }));
  hash.update('\0');
  const entries = [...files]
    .map((path) => ({ path, relative: relative(projectRoot, path) }))
    .sort((left, right) => (left.relative < right.relative ? -1 : left.relative > right.relative ? 1 : 0));
  for (const file of entries) {
    hash.update(file.relative);
    hash.update('\0');
    hash.update(readFileSync(file.path));
    hash.update('\0');
  }
  return hash.digest('hex');
}

export function copyCached(key, outputPath) {
  const source = join(cacheDirectory(), `${key}.mp4`);
  const temporary = `${outputPath}.cache-${process.pid}`;
  try {
    if (!existsSync(source)) return false;
    // A cache write is atomic, but disk corruption must not become a successful delivery.
    if (!isValidVideo(source)) {
      try {
        rmSync(source, { force: true });
      } catch {
        // A read-only cache must not block a fresh render.
      }
      return false;
    }
    mkdirSync(dirname(outputPath), { recursive: true });
    copyFileSync(source, temporary);
    renameSync(temporary, outputPath);
    return true;
  } catch {
    try {
      rmSync(temporary, { force: true });
    } catch {}
    return false;
  }
}

export function storeCached(key, outputPath) {
  const directory = cacheDirectory();
  const target = join(directory, `${key}.mp4`);
  const temporary = `${target}.partial-${process.pid}`;
  try {
    mkdirSync(directory, { recursive: true });
    copyFileSync(outputPath, temporary);
    renameSync(temporary, target);
    pruneCache(directory);
  } catch {
    rmSync(temporary, { force: true });
  }
}

function pruneCache(directory) {
  const entries = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^[a-f0-9]{64}\.mp4$/.test(entry.name))
    .map((entry) => ({ path: join(directory, entry.name), mtime: statSync(join(directory, entry.name)).mtimeMs }))
    .sort((left, right) => right.mtime - left.mtime);
  for (const entry of entries.slice(CACHE_MAX_ENTRIES)) rmSync(entry.path, { force: true });
}

function isValidVideo(path) {
  const result = spawnSync(
    FFMPEG,
    ['-v', 'error', '-xerror', '-i', path, '-f', 'null', '-'],
    { encoding: 'utf8' },
  );
  return !result.error && result.status === 0 && result.stderr.trim().length === 0;
}

function safeMtime(path) {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return null;
  }
}
