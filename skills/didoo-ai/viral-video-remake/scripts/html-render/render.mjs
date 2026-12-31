#!/usr/bin/env node
// The Skill needs a local frame loop but cannot depend on an external renderer
// package; the scene contract is in references/html/scenes.md.

import { existsSync, mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { findBrowser, launchBrowser } from './lib/browser.mjs';
import { cacheKey, copyCached, storeCached } from './lib/cache.mjs';
import { encodeVideo, ensureMediaTools, hasAudioStream } from './lib/media.mjs';

const INITIAL_WIDTH = 1280;
const INITIAL_HEIGHT = 720;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const BLOCKED_BROWSER_FEATURES = `(() => {
  const fail = (name) => { throw new Error(name + ' is not supported in HTML local mode'); };
  const block = (target, name, value) => {
    try {
      Object.defineProperty(target, name, { configurable: false, writable: false, value });
      return true;
    } catch {
      return false;
    }
  };
  for (const name of ['Worker', 'SharedWorker']) {
    const constructor = function () { fail(name); };
    if (!block(window, name, constructor)) {
      try { window[name] = constructor; } catch {}
    }
  }
  if (navigator.serviceWorker) {
    const container = navigator.serviceWorker;
    const register = () => Promise.reject(new Error('Service workers are not supported in HTML local mode'));
    if (!block(Object.getPrototypeOf(container), 'register', register)) {
      try { container.register = register; } catch {}
    }
  }
  const open = () => { fail('window.open'); };
  if (!block(window, 'open', open)) {
    try { window.open = open; } catch {}
  }
})();`;

main().catch((error) => {
  console.error(`html-render: ${error.message}`);
  process.exitCode = 1;
});

async function main() {
  const { values, positionals } = parseArgs({
    options: {
      out: { type: 'string' },
      entry: { type: 'string', default: 'index.html' },
      width: { type: 'string' },
      height: { type: 'string' },
      fps: { type: 'string' },
      duration: { type: 'string' },
      check: { type: 'boolean', default: false },
      'no-cache': { type: 'boolean', default: false },
    },
    allowPositionals: true,
  });
  if (positionals.length !== 1) {
    throw new Error('usage: node render.mjs <project-dir> --out <file.mp4> [--entry index.html] [--width N --height N --fps N --duration S] [--check] [--no-cache]');
  }

  const projectDir = resolve(positionals[0]);
  assertDirectory(projectDir, 'project directory');
  const projectRoot = realpathSync(projectDir);
  const entryPath = resolve(projectDir, values.entry);
  if (!isInside(projectDir, entryPath)) throw new Error('--entry must stay inside the project directory');
  assertFile(entryPath, 'entry HTML');
  const entryReal = realpathSync(entryPath);
  if (!isInside(projectRoot, entryReal)) throw new Error('entry HTML must stay inside the project directory');

  const outputPath = values.out ? resolve(values.out) : null;
  if (!values.check && !outputPath) throw new Error('--out is required unless --check is used');

  const cli = {
    width: optionalNumber(values.width, 'width'),
    height: optionalNumber(values.height, 'height'),
    fps: optionalNumber(values.fps, 'fps'),
    duration: optionalNumber(values.duration, 'duration'),
  };

  ensureMediaTools();
  const browserPath = findBrowser();
  const initialWidth = cli.width ?? INITIAL_WIDTH;
  const initialHeight = cli.height ?? INITIAL_HEIGHT;
  const browser = await launchBrowser({ width: initialWidth, height: initialHeight, browserPath });
  let framesDir;
  let cleaned = false;
  // A failed render or an interrupt must not leave the browser or frame directory behind.
  const cleanup = async () => {
    if (cleaned) return;
    cleaned = true;
    try {
      if (framesDir) rmSync(framesDir, { recursive: true, force: true });
    } catch {}
    try {
      await browser.close();
    } catch {}
  };
  const onInterrupt = (signal) => {
    cleanup().finally(() => process.exit(signal === 'SIGINT' ? 130 : 143));
  };
  process.once('SIGINT', onInterrupt);
  process.once('SIGTERM', onInterrupt);

  try {
    const { cdp, sessionId } = browser;
    const externalRequests = new Set();
    const fileRequests = new Set();
    const pageErrors = [];
    cdp.on('Network.requestWillBeSent', (params, eventSession) => {
      if (eventSession !== sessionId) return;
      const url = params.request?.url ?? '';
      if (/^file:/i.test(url)) fileRequests.add(url);
      else if (!/^(data|blob|about):/i.test(url)) externalRequests.add(url);
    });
    cdp.on('Network.webSocketCreated', (params, eventSession) => {
      if (eventSession === sessionId) {
        externalRequests.add(params.url);
      }
    });
    cdp.on('Runtime.exceptionThrown', (params, eventSession) => {
      if (eventSession === sessionId) {
        pageErrors.push(params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text ?? 'page exception');
      }
    });

    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Network.enable', {}, sessionId);
    // Workers run in separate CDP targets; block their creation before page scripts run.
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: BLOCKED_BROWSER_FEATURES }, sessionId);
    await cdp.send('Network.setBlockedURLs', {
      urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'ftp://*'],
    }, sessionId);
    await setViewport(cdp, sessionId, initialWidth, initialHeight);

    const entryUrl = pathToFileURL(entryPath).href;
    let spec = await loadPage(cdp, sessionId, entryUrl);
    let resolved = resolveSpec(spec, cli);

    if (resolved.width !== initialWidth || resolved.height !== initialHeight) {
      await setViewport(cdp, sessionId, resolved.width, resolved.height);
      spec = await reloadPage(cdp, sessionId, entryUrl);
      const reloaded = resolveSpec(spec, cli);
      if (reloaded.width !== resolved.width || reloaded.height !== resolved.height) {
        throw new Error('scene width/height changed after resizing; keep them stable in window.__localVideo');
      }
      resolved = reloaded;
    }

    await waitForVideos(cdp, sessionId);
    const audioTracks = await collectAudioTracks(cdp, sessionId, projectDir, projectRoot);
    await mutePageMedia(cdp, sessionId);
    assertPageClean(externalRequests, pageErrors);
    assertLocalFiles(projectDir, projectRoot, fileRequests);
    await checkMissingImages(cdp, sessionId);

    if (values.check) {
      process.stdout.write(`${JSON.stringify({
        ok: true,
        check: true,
        entry: entryPath,
        width: resolved.width,
        height: resolved.height,
        fps: resolved.fps,
        frames: resolved.frames,
        duration: resolved.duration,
        renderFrame: resolved.hasRenderFrame,
        audioTracks: audioTracks.length,
      })}\n`);
      return;
    }

    let cacheKeyValue = null;
    let fileRequestsAtKey = null;
    let cacheFiles = null;
    if (!values['no-cache']) {
      try {
        const usedFiles = new Set([entryReal]);
        for (const url of fileRequests) {
          try {
            usedFiles.add(realpathSync(fileURLToPath(url)));
          } catch {
            // A request for a missing file is reported by the later asset checks.
          }
        }
        for (const track of audioTracks) {
          try {
            usedFiles.add(realpathSync(track.path));
          } catch {
            // The media check already validated the track.
          }
        }
        cacheFiles = usedFiles;
        fileRequestsAtKey = new Set(fileRequests);
        cacheKeyValue = cacheKey({ projectRoot, entryPath: entryReal, resolved, browserPath, files: usedFiles });
      } catch {
        // The cache is optional; an unreadable extra file must not block a render.
      }
      if (cacheKeyValue && copyCached(cacheKeyValue, outputPath)) {
        process.stdout.write(`${JSON.stringify({
          ok: true,
          cached: true,
          output: outputPath,
          width: resolved.width,
          height: resolved.height,
          fps: resolved.fps,
          frames: resolved.frames,
          duration: resolved.frames / resolved.fps,
          audioTracks: audioTracks.length,
        })}\n`);
        return;
      }
    }

    framesDir = mkdtempSync(join(tmpdir(), 'didoo-html-frames-'));
    await renderFrames({ cdp, sessionId, framesDir, resolved });

    assertPageClean(externalRequests, pageErrors);
    assertLocalFiles(projectDir, projectRoot, fileRequests);
    if (cacheKeyValue && [...fileRequests].some((url) => !fileRequestsAtKey.has(url))) {
      // A file discovered only while drawing frames is outside the key; do not store an incomplete result.
      cacheKeyValue = null;
    }
    await encodeVideo({
      framesDir,
      fps: resolved.fps,
      frames: resolved.frames,
      duration: resolved.frames / resolved.fps,
      audioTracks,
      outputPath,
    });
    if (cacheKeyValue) {
      try {
        // Media and source files are read after the first hash; do not cache if they changed.
        if (cacheKey({ projectRoot, entryPath: entryReal, resolved, browserPath, files: cacheFiles }) !== cacheKeyValue) {
          cacheKeyValue = null;
        }
      } catch {
        cacheKeyValue = null;
      }
    }
    if (cacheKeyValue) storeCached(cacheKeyValue, outputPath);
    process.stdout.write(`${JSON.stringify({
      ok: true,
      cached: false,
      output: outputPath,
      width: resolved.width,
      height: resolved.height,
      fps: resolved.fps,
      frames: resolved.frames,
      duration: resolved.frames / resolved.fps,
      audioTracks: audioTracks.length,
    })}\n`);
  } finally {
    process.removeListener('SIGINT', onInterrupt);
    process.removeListener('SIGTERM', onInterrupt);
    await cleanup();
  }
}

async function setViewport(cdp, sessionId, width, height) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  }, sessionId);
}

async function loadPage(cdp, sessionId, url) {
  const result = await cdp.send('Page.navigate', { url }, sessionId);
  if (result.errorText) throw new Error(`could not open ${url}: ${result.errorText}`);
  await waitForReady(cdp, sessionId, url);
  return readSpec(cdp, sessionId);
}

async function reloadPage(cdp, sessionId, url) {
  await cdp.send('Page.reload', { ignoreCache: true }, sessionId);
  await waitForReady(cdp, sessionId, url);
  return readSpec(cdp, sessionId);
}

async function waitForReady(cdp, sessionId, url) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const state = await evaluate(cdp, sessionId, `({ href: location.href, state: document.readyState })`);
      if (state?.href && sameUrl(state.href, url) && state.state === 'complete') {
        await evaluate(cdp, sessionId, `(async () => {
          await document.fonts.ready;
          await Promise.all([...document.images].map((img) => img.complete ? null : new Promise((resolve) => {
            img.addEventListener('load', resolve, { once: true });
            img.addEventListener('error', resolve, { once: true });
          })));
          return true;
        })()`, { awaitPromise: true });
        return;
      }
    } catch {
      // A navigation in progress can briefly make the old context unavailable.
    }
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${url}`);
}

function sameUrl(actual, expected) {
  try {
    return new URL(actual).href === new URL(expected).href;
  } catch {
    return actual === expected;
  }
}

async function readSpec(cdp, sessionId) {
  return evaluate(cdp, sessionId, `(() => {
    const spec = window.__localVideo;
    if (!spec || typeof spec !== 'object') return null;
    const finite = (value) => typeof value === 'number' && Number.isFinite(value) ? value : null;
    return {
      width: finite(spec.width),
      height: finite(spec.height),
      fps: finite(spec.fps),
      duration: finite(spec.duration),
      hasRenderFrame: typeof spec.renderFrame === 'function',
    };
  })()`);
}

function resolveSpec(spec, cli) {
  if (!spec) {
    throw new Error('the scene must define window.__localVideo with width, height, fps and duration');
  }
  const width = cli.width ?? spec.width;
  const height = cli.height ?? spec.height;
  const fps = cli.fps ?? spec.fps;
  const duration = cli.duration ?? spec.duration;
  if (!Number.isInteger(width) || width < 16 || width > 7680) {
    throw new Error('width must be an integer between 16 and 7680; set window.__localVideo.width or pass --width');
  }
  if (!Number.isInteger(height) || height < 16 || height > 4320) {
    throw new Error('height must be an integer between 16 and 4320; set window.__localVideo.height or pass --height');
  }
  if (!Number.isFinite(fps) || fps <= 0 || fps > 120) {
    throw new Error('fps must be a positive number no greater than 120; set window.__localVideo.fps or pass --fps');
  }
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error('duration must be a positive number; set window.__localVideo.duration or pass --duration');
  }
  const frames = Math.round(duration * fps);
  if (frames < 1 || frames > 100_000) throw new Error('scene duration/fps produces an unsupported frame count');
  return { width, height, fps, duration: frames / fps, frames, hasRenderFrame: Boolean(spec.hasRenderFrame) };
}

async function waitForVideos(cdp, sessionId) {
  const result = await evaluate(cdp, sessionId, `(async () => {
    const videos = [...document.querySelectorAll('video')];
    await Promise.all(videos.map((video) => {
      if (video.readyState >= 1) return null;
      return new Promise((resolve) => {
        const timer = setTimeout(resolve, 5000);
        const done = () => { clearTimeout(timer); resolve(); };
        video.addEventListener('loadedmetadata', done, { once: true });
        video.addEventListener('error', done, { once: true });
        video.preload = 'auto';
        video.load();
      });
    }));
    return videos.map((video) => ({ error: video.error?.message ?? null, duration: video.duration }));
  })()`, { awaitPromise: true });
  const failed = (result ?? []).find((video) => video.error);
  if (failed) throw new Error(`video could not be loaded: ${failed.error}`);
}

async function collectAudioTracks(cdp, sessionId, projectDir, projectRoot) {
  const media = await evaluate(cdp, sessionId, `(() => {
    const number = (value, fallback) => {
      if (value === undefined || value === null || value === '') return fallback;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    return [...document.querySelectorAll('audio,video')].map((element) => {
      const source = element.getAttribute('src')
        || element.querySelector('source')?.getAttribute('src')
        || element.currentSrc;
      return {
        tag: element.tagName.toLowerCase(),
        url: source ? new URL(source, document.baseURI).href : null,
        start: number(element.dataset.start, 0),
        volume: number(element.dataset.volume, 1),
        duration: number(element.dataset.duration, null),
        muted: element.muted || element.hasAttribute('muted'),
      };
    });
  })()`);

  const tracks = [];
  for (const item of media) {
    if (!item.url || item.muted) continue;
    if (item.start === null || item.start < 0) throw new Error(`invalid data-start on <${item.tag}>`);
    if (item.volume === null || item.volume < 0) throw new Error(`invalid data-volume on <${item.tag}>`);
    if (item.volume === 0) continue;
    if (item.duration !== null && (!Number.isFinite(item.duration) || item.duration <= 0)) {
      throw new Error(`invalid data-duration on <${item.tag}>`);
    }
    if (!item.url.startsWith('file:')) throw new Error(`media must be local: ${item.url}`);
    const path = fileURLToPath(item.url);
    if (!isInside(projectDir, path)) throw new Error(`media must stay inside the project directory: ${path}`);
    assertFile(path, `media for <${item.tag}>`);
    if (!isInside(projectRoot, realpathSync(path))) throw new Error(`media must stay inside the project directory: ${path}`);
    if (item.tag === 'video' && !hasAudioStream(path)) continue;
    if (item.tag === 'audio' && !hasAudioStream(path)) throw new Error(`audio file has no audio stream: ${path}`);
    tracks.push({
      path,
      start: item.start,
      volume: item.volume,
      duration: item.duration ?? undefined,
    });
  }
  return tracks;
}

async function mutePageMedia(cdp, sessionId) {
  await evaluate(cdp, sessionId, `(() => {
    for (const element of document.querySelectorAll('audio,video')) {
      element.muted = true;
      element.pause();
    }
    return true;
  })()`);
}

async function checkMissingImages(cdp, sessionId) {
  const missing = await evaluate(cdp, sessionId, `[...document.images]
    .filter((img) => !img.complete || img.naturalWidth === 0)
    .map((img) => img.currentSrc || img.src)`);
  if (missing?.length) throw new Error(`image failed to load: ${missing.join(', ')}`);
}

function assertPageClean(externalRequests, pageErrors) {
  if (externalRequests.size > 0) {
    throw new Error(`external network requests are not allowed in HTML mode: ${[...externalRequests].join(', ')}`);
  }
  if (pageErrors.length > 0) throw new Error(`page exception: ${pageErrors[0]}`);
}

function assertLocalFiles(projectDir, projectRoot, fileRequests) {
  const outside = [];
  for (const url of fileRequests) {
    let path;
    try {
      path = fileURLToPath(url);
    } catch {
      outside.push(url);
      continue;
    }
    if (!isInside(projectDir, path)) {
      outside.push(path);
      continue;
    }
    try {
      if (!isInside(projectRoot, realpathSync(path))) outside.push(path);
    } catch {
      // A missing file is reported by the later image/media checks.
    }
  }
  if (outside.length > 0) {
    throw new Error(`scene loaded files outside the project directory: ${outside.join(', ')}`);
  }
}

async function renderFrames({ cdp, sessionId, framesDir, resolved }) {
  const { fps, frames, hasRenderFrame } = resolved;
  await evaluate(cdp, sessionId, `(() => { for (const animation of document.getAnimations()) animation.pause(); return true; })()`);
  for (let frame = 0; frame < frames; frame += 1) {
    if (hasRenderFrame) {
      await evaluate(cdp, sessionId, `(async () => {
        await window.__localVideo.renderFrame(${frame}, ${fps});
        return true;
      })()`, { awaitPromise: true });
    } else {
      await evaluate(cdp, sessionId, `(() => {
        const time = ${(frame / fps) * 1000};
        for (const animation of document.getAnimations()) {
          animation.pause();
          animation.currentTime = time;
        }
        return true;
      })()`);
    }
    await seekVideos(cdp, sessionId, frame / fps);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }, sessionId);
    if (!shot?.data) throw new Error('browser returned no frame image');
    writeFileSync(join(framesDir, `frame-${String(frame).padStart(5, '0')}.png`), Buffer.from(shot.data, 'base64'));
    if (frame === 0 || (frame + 1) % Math.max(1, Math.round(fps)) === 0 || frame === frames - 1) {
      console.error(`rendered ${frame + 1}/${frames}`);
    }
  }
}

async function seekVideos(cdp, sessionId, time) {
  await evaluate(cdp, sessionId, `(async () => {
    const videos = [...document.querySelectorAll('video')];
    if (videos.length === 0) return true;
    await Promise.all(videos.map(async (video) => {
      const start = Number(video.dataset.start ?? 0);
      const local = ${time} - start;
      if (!Number.isFinite(local) || local < 0 || !Number.isFinite(video.duration) || local > video.duration) return;
      video.pause();
      const target = Math.min(local, Math.max(0, video.duration - 0.001));
      if (Math.abs(video.currentTime - target) <= 1e-4) return;
      await new Promise((resolve) => {
        const onSeeked = () => resolve();
        video.addEventListener('seeked', onSeeked, { once: true });
        video.currentTime = target;
      });
    }));
    return true;
  })()`, { awaitPromise: true });
}

async function evaluate(cdp, sessionId, expression, { awaitPromise = false } = {}) {
  const result = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise,
    returnByValue: true,
  }, sessionId);
  if (result.exceptionDetails) {
    const description = result.exceptionDetails.exception?.description
      ?? result.exceptionDetails.text
      ?? 'page evaluation failed';
    throw new Error(description);
  }
  return result.result?.value;
}

function optionalNumber(value, name) {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`--${name} must be a number`);
  return parsed;
}

function assertDirectory(path, label) {
  if (!existsSync(path) || !statSync(path).isDirectory()) throw new Error(`${label} not found: ${path}`);
}

function assertFile(path, label) {
  if (!existsSync(path) || !statSync(path).isFile()) throw new Error(`${label} not found: ${path}`);
}

function isInside(root, candidate) {
  const rel = relative(root, candidate);
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel));
}
