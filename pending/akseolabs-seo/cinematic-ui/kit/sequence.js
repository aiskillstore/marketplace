/* A scroll/seek-driven image sequence. No animation clock of its own.
 *
 *   const shot = createSequence(canvas, { poster: './poster.webp', manifest: './manifest.json',
 *     onError: (error, detail) => console.warn(detail.kind, error.message) });
 *   reel.scene('open', ({ main }) => main.fromTo(shot, { p: 0 }, { p: 1 }, 0));
 *
 * Start the reel without awaiting the sequence. `first` resolves on the first painted
 * poster/frame. `ready` resolves with the actor when all requested frames decode, or
 * rejects on frame/manifest failure. Use `status` to inspect progress and degraded loads.
 * In reduced motion only the selected still is loaded. `still` is 1-based, `frame` is 0-based.
 * Use a responsive <picture> behind the canvas for a fallback that also works without JS.
 */
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const pad = (n) => String(n + 1).padStart(4, '0');
const validCount = (n) => Number.isSafeInteger(n) && n > 0;
const validUrl = (url) => typeof url === 'string' && Boolean(url.trim());

function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  // Callback/status-only consumers need not catch a second error channel.
  promise.catch(() => {});
  return { promise, resolve, reject };
}

function loadImage(url) {
  if (!validUrl(url)) return Promise.reject(new Error('Missing image URL.'));
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  return img.decode().then(() => {
    if (!img.naturalWidth) throw new Error('Image has no drawable pixels.');
    return img;
  });
}

function manifestFrames(manifest, base, desiredWidth, maxWidth) {
  if (!validCount(manifest?.frames) || !Array.isArray(manifest.sizes) || !manifest.sizes.length ||
      manifest.sizes.some((s) => !validCount(s?.width) || !validUrl(s.dir) || !validUrl(s.ext))) {
    throw new Error('Sequence manifest needs a positive frame count and sizes with width, dir and ext.');
  }
  const sizes = [...manifest.sizes].sort((a, b) => a.width - b.width);
  const usable = sizes.filter((size) => size.width <= maxWidth);
  const size = usable.find((entry) => entry.width >= desiredWidth) || usable.at(-1) || sizes[0];
  return Array.from({ length: manifest.frames }, (_, i) => new URL(`${size.dir}/${pad(i)}.${size.ext}`, base).href);
}

function frameOrder(count, stillIndex, reduced) {
  if (reduced) return [stillIndex];
  const order = new Set([stillIndex, 0, count - 1]);
  for (let step = 2 ** Math.floor(Math.log2(count)); step >= 1; step /= 2) {
    for (let i = 0; i < count; i += step) order.add(i);
  }
  return [...order];
}

export function createSequence(target, options = {}) {
  const o = { fit: 'contain', still: null, maxWidth: Infinity, dpr: null, reducedMotion: null, ...options };
  const isImg = target instanceof HTMLImageElement;
  const ctx = isImg ? null : target.getContext('2d');
  if (!isImg && !ctx) throw new Error('createSequence needs a drawable 2D canvas or an img.');
  const reduced = o.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dpr = () => o.dpr || Math.min(devicePixelRatio || 1, 2);
  const first = deferred();
  const ready = deferred();
  const network = new AbortController();
  const state = { state: 'loading', loaded: 0, failed: 0, total: 0, error: null, posterError: null };
  const frameErrors = [];
  const images = new Map();

  let p = 0, urls = [], meta = null, stillIndex = 0;
  let drawn = -1, drawnKey = '', dead = false, painted = false;
  let poster = null, posterLoad = null;

  const frameAt = (value) => Math.round(clamp(value) * Math.max(0, urls.length - 1));
  const desiredFrame = () => reduced ? stillIndex : frameAt(p);

  function closestFrame(wanted) {
    if (images.has(wanted)) return wanted;
    let closest = -1;
    for (const index of images.keys()) {
      if (closest < 0 || Math.abs(index - wanted) < Math.abs(closest - wanted) ||
          (Math.abs(index - wanted) === Math.abs(closest - wanted) && index < closest)) closest = index;
    }
    return closest;
  }

  function paintCanvas(img, key) {
    const rect = target.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * dpr()));
    const h = Math.max(1, Math.round(rect.height * dpr()));
    if (target.width !== w) { target.width = w; drawnKey = ''; }
    if (target.height !== h) { target.height = h; drawnKey = ''; }
    if (key === drawnKey) return;
    const scale = (o.fit === 'cover' ? Math.max : Math.min)(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }

  function draw() {
    if (dead) return;
    const i = closestFrame(desiredFrame());
    const img = images.get(i) || poster;
    if (!img) return;
    const key = i < 0 ? 'poster' : String(i);
    if (isImg) {
      if (key !== drawnKey && target.src !== img.src) target.src = img.src;
    } else paintCanvas(img, key);
    drawnKey = key;
    drawn = i;
    painted = true;
    first.resolve();
  }

  function report(error, detail) {
    if (!o.onError) { console.error('[sequence]', error); return; }
    try { o.onError(error, detail); }
    catch (callbackError) { console.error('[sequence] onError threw:', callbackError, error); }
  }

  function startPoster(url) {
    if (url == null) return;
    posterLoad = loadImage(url).then((img) => {
      if (!dead) { poster = img; draw(); }
    }).catch((cause) => {
      if (dead) return;
      state.posterError = new Error(`Cannot load sequence poster: ${url}`, { cause });
      report(state.posterError, { kind: 'poster', url });
    });
  }

  async function loadFrame(index) {
    const url = urls[index];
    let image;
    try {
      image = await loadImage(url);
    } catch (cause) {
      if (dead) return;
      const error = new Error(`Cannot load sequence frame ${index + 1}/${urls.length}: ${url}`, { cause });
      frameErrors.push(error);
      state.failed++;
      report(error, { kind: 'frame', frame: index, url });
      return;
    }
    if (dead) return;
    state.loaded++;
    images.set(index, image);
    draw();
  }

  async function readSource() {
    if (o.manifest) {
      let base = location.href;
      let manifest = o.manifest;
      if (typeof manifest === 'string') {
        base = new URL(manifest, base).href;
        const response = await fetch(base, { signal: network.signal });
        if (!response.ok) throw new Error(`Sequence manifest HTTP ${response.status}: ${base}`);
        manifest = await response.json();
      }
      if (dead) return;
      urls = manifestFrames(manifest, base, target.getBoundingClientRect().width * dpr() || Infinity, o.maxWidth);
      meta = manifest;
      if (o.poster == null && validUrl(meta.poster?.file)) startPoster(new URL(meta.poster.file, base).href);
    } else {
      const frames = o.frames;
      if (Array.isArray(frames) && validCount(frames.length)) urls = [...frames];
      else if (validCount(frames?.count) && typeof frames.url === 'function') {
        urls = Array.from({ length: frames.count }, (_, i) => frames.url(i));
      } else throw new Error('createSequence needs a manifest or a non-empty frames source.');
    }
    const still = o.still ?? meta?.poster?.frame ?? Math.ceil(urls.length / 2);
    if (!Number.isInteger(still)) throw new Error('Sequence still must be a 1-based frame number.');
    stillIndex = clamp(still - 1, 0, urls.length - 1);
  }

  function fail(error, detail) {
    state.state = state.loaded ? 'degraded' : 'error';
    state.error = error;
    if (detail) report(error, detail);
    ready.reject(error);
    // The manifest and poster load independently. A late poster may still be a valid first paint.
    if (!painted) (posterLoad || Promise.resolve()).then(() => { if (!painted) first.reject(error); });
  }

  async function init() {
    startPoster(o.poster);
    await readSource();
    if (dead) return;
    const order = frameOrder(urls.length, stillIndex, reduced);
    state.total = order.length;
    for (let offset = 0; offset < order.length && !dead; offset += 6) {
      await Promise.all(order.slice(offset, offset + 6).map(loadFrame));
    }
    if (dead) return;
    if (frameErrors.length) {
      fail(new AggregateError(frameErrors, `Sequence failed to load ${state.failed} of ${state.total} requested frame(s).`));
    } else {
      state.state = 'ready';
      ready.resolve(api);
    }
  }

  let ro = null;
  const api = {
    ready: ready.promise,
    first: first.promise,
    get status() { return { ...state }; },
    get p() { return p; },
    set p(value) { p = clamp(+value || 0); if (!reduced) draw(); },
    get frame() { return frameAt(p); },
    set frame(index) { api.p = urls.length > 1 ? index / (urls.length - 1) : 0; },
    get count() { return urls.length; },
    get drawn() { return drawn; },
    get manifest() { return meta; },
    get reduced() { return reduced; },
    draw() { drawnKey = ''; draw(); },
    destroy() {
      if (dead) return;
      dead = true;
      state.state = 'destroyed';
      network.abort();
      ro?.disconnect();
      images.clear();
      poster = null;
      const error = new DOMException('Sequence destroyed.', 'AbortError');
      first.reject(error);
      ready.reject(error);
      window.__sequences = (window.__sequences || []).filter((sequence) => sequence !== api);
    },
  };
  if (!isImg && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => draw());
    ro.observe(target);
  }
  (window.__sequences = window.__sequences || []).push(api); // screening hook
  init().catch((error) => { if (!dead) fail(error, { kind: 'source' }); });
  return api;
}
