/* film.js: a small timeline for launch videos made with HTML. No packages and no build step.
 * Every time is in seconds from the start of the film. The preview and the render run the same code.
 *
 *   film({ duration: 28 }, (f) => {                            // width and height: 1920 and 1080 if you do not give them
 *     f.shot("#hook", 0, 4);                                   // this part is visible from 0 to 4 s
 *     f.words("#pain h1", 4);                                  // the words arrive one after the other
 *     f.from(".row", { opacity: 0, translate: "0 24px" }, 4.2, 0.5, { stagger: 0.08 });   // enters
 *     f.to("#total", { scale: 1.2 }, 6, 0.4);                  // changes, and stays changed
 *     f.pulse("#status", 9);                                   // grows a little and goes back: "this changed"
 *     f.type("#prompt", "Approve refunds under $50", 5);       // types, with a caret and key sounds
 *     f.click("#send", 7);                                     // the cursor travels and presses at 7 s (a finger with touch: true)
 *     f.zoom("#app", "#row9", 1.8, 8, 1);                      // moves the camera to an element
 *     f.zoom("#app", null, 1, 11, 0.8);                        // and back
 *     f.count("#total", 0, 1284, 9, 1.2, (n) => "$" + Math.round(n).toLocaleString("en-US"));
 *     f.text("#status", "Refunded", 9);                        // changes the words at 9 s
 *     f.class("#row9", "done", 9);                             // adds a class from 9 s
 *     f.video("#take", 12, { from: 3 });                       // plays a recording from its third second
 *     f.sound("whoosh", 8);                                    // click, key, tick, pop, chime, thud, whoosh, and 320 files: references/sounds.md
 *     f.frame((t) => draw(t));                                 // anything else, for each frame
 *   });
 *
 * The film must look the same each time: take no value from Date.now(), Math.random() or a timer.
 * CSS animations also work: write animation-delay as the time in the film. CSS transitions do not. */
(() => {
  const EASE = { out: "cubic-bezier(.16,1,.3,1)", inOut: "cubic-bezier(.65,0,.35,1)", in: "cubic-bezier(.5,0,.75,0)", pop: "cubic-bezier(.34,1.4,.64,1)", linear: "linear" };
  const ARROW = '<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M3 1.5 20 12.6l-7.6 1.3 4.3 7.7-3.1 1.7-4.2-7.8L3.7 21z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const INTERFACE = "[data-interface], [data-camera], .camera";
  const make = (tag, name, html = "") => Object.assign(document.createElement(tag), { className: name, innerHTML: html });
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const opacityOf = (el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
  /** True if you cannot see through this element. */
  const solid = (el) => {
    if (opacityOf(el) < 0.6) return false;
    if (/^(img|video|canvas|path|rect|circle)$/i.test(el.tagName)) return true;
    const { backgroundColor: color, backgroundImage: image } = getComputedStyle(el), alpha = color.match(/[,/]\s*([\d.]+)\)$/);
    return image !== "none" || (color !== "rgba(0, 0, 0, 0)" && !(color.startsWith("rgba") && alpha && Number(alpha[1]) < 0.6));
  };

  class Film {
    constructor({ duration, width = 1920, height = 1080, fps = 30, touch = false }) {
      if (!(duration > 0)) throw new Error("film() needs a duration in seconds, for example film({ duration: 24 }, ...)");
      Object.assign(this, { duration, width, height, fps, touch, cues: [], plan: [], frames: [], moves: new Set(), cursors: new Map(), changes: new Map() });
      this.stage = document.querySelector("#stage");
      if (!this.stage) throw new Error('The page needs <div id="stage">. Put all parts of the film in it.');
    }
    all(target) {
      const list = typeof target === "string" ? [...this.stage.querySelectorAll(target)] : target instanceof Element ? [target] : [...target];
      if (!list.length) throw new Error(`Nothing on the stage matches "${target}".`);
      return list;
    }

    // Movement
    move(kind, target, props, at, seconds, { ease = "out", stagger = 0 } = {}) {
      this.all(target).forEach((el, i) => this.plan.push({ kind, el, props, at: at + i * stagger, seconds, ease }));
      return this;
    }
    /** An entrance: from these values to the normal look. Before `at`, the element has these values. */
    from(target, props, at, seconds = 0.6, options) { return this.move("from", target, props, at, seconds, options); }
    /** A change: from the current look to these values. It stays changed. */
    to(target, props, at, seconds = 0.6, options) { return this.move("to", target, props, at, seconds, options); }
    /** A short sign that something changed. Before and after it, the element looks normal. */
    pulse(target, at, scale = 1.15, seconds = 0.4) { return this.move("pulse", target, { scale }, at, seconds); }
    shot(target, start, end) {
      this.all(target).forEach((el) => {
        if (getComputedStyle(el).position === "static") el.classList.add("film-full"); // A part without its own place fills the picture.
        el.classList.add("shot"); this.frames.push((t) => { el.style.visibility = t >= start && (t < end || end >= this.duration) ? "visible" : "hidden"; });
      });
      return this;
    }
    words(target, at, { each = 0.055, seconds = 0.5 } = {}) {
      this.all(target).forEach((el) => {
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
        while (walk.nextNode()) nodes.push(walk.currentNode);
        for (const node of nodes) node.replaceWith(...node.textContent.split(/(\s+)/).filter(Boolean).map((part) => (part.trim() ? Object.assign(make("span", "film-word"), { textContent: part }) : part)));
        this.from(el.querySelectorAll(".film-word"), { opacity: 0, translate: "0 .45em" }, at, seconds, { stagger: each });
      });
      return this;
    }

    // Content
    type(target, text, at, { speed = 20, caret = true, sound = true } = {}) {
      this.all(target).forEach((el) => {
        const done = make("span", ""), mark = make("span", "film-caret"), rest = make("span", "");
        rest.style.visibility = "hidden"; // It keeps its place, so that no line jumps while the text arrives.
        el.replaceChildren(done, ...(caret ? [mark] : []), rest);
        const end = at + text.length / speed;
        this.frames.push((t) => {
          const n = clamp(Math.floor((t - at) * speed), 0, text.length);
          done.textContent = text.slice(0, n); rest.textContent = text.slice(n);
          mark.style.opacity = t < end + 0.1 || Math.floor((t - end) / 0.53) % 2 === 0 ? 1 : 0;
        });
        if (sound) [...text].forEach((c, i) => { if (c.trim() && i % Math.ceil(speed / 14) === 0 && at + i / speed >= 0) this.sound("key", at + i / speed); });
      });
      return this;
    }
    text(target, text, at) {
      this.all(target).forEach((el) => {
        if (!this.changes.has(el)) {
          const list = [{ at: -1, text: el.textContent }];
          this.changes.set(el, list);
          this.frames.push((t) => { const now = list.filter((c) => t >= c.at).reduce((a, b) => (b.at >= a.at ? b : a)); if (el.textContent !== now.text) el.textContent = now.text; });
        }
        this.changes.get(el).push({ at, text });
      });
      return this;
    }
    class(target, name, at, until = Infinity, { stagger = 0 } = {}) {
      this.all(target).forEach((el, i) => this.frames.push((t) => el.classList.toggle(name, t >= at + i * stagger && t < until)));
      return this;
    }
    count(target, from, to, at, seconds = 1.2, show = (n) => Math.round(n).toLocaleString("en-US")) {
      this.all(target).forEach((el) => this.frames.push((t) => { const p = clamp((t - at) / seconds, 0, 1); el.textContent = show(from + (to - from) * (1 - (1 - p) ** 3)); }));
      return this;
    }
    video(target, at, { from = 0, rate = 1 } = {}) {
      this.all(target).forEach((el) => {
        el.muted = true;
        this.frames.push(async (t) => {
          const want = clamp(from + (t - at) * rate, 0, Math.max(0, (el.duration || 0) - 0.02));
          if (Math.abs(el.currentTime - want) < 0.004) return;
          const seeked = new Promise((done) => el.addEventListener("seeked", done, { once: true }));
          el.currentTime = want; await seeked;
        });
      });
      return this;
    }
    sound(name, at, gain = 1) { this.cues.push({ name, at: Math.max(0, Math.round(at * 1000) / 1000), gain }); return this; }
    frame(draw) { this.frames.push(draw); return this; }

    // Camera and cursor
    /** The place of an element inside another one, before any animation. */
    place(el, inside) {
      let x = 0, y = 0, width = el.offsetWidth, height = el.offsetHeight, node = el;
      if (!(el instanceof HTMLElement)) { // A part of a drawing (SVG) has no offset values. Measure it from its parent.
        node = (el.ownerSVGElement ?? el).parentElement;
        const a = el.getBoundingClientRect(), b = node.getBoundingClientRect(), k = node.offsetWidth / b.width;
        x = (a.left - b.left) * k; y = (a.top - b.top) * k; width = a.width * k; height = a.height * k;
      }
      for (; node && node !== inside; node = node.offsetParent) { x += node.offsetLeft + (node.offsetParent?.clientLeft ?? 0); y += node.offsetTop + (node.offsetParent?.clientTop ?? 0); }
      return { x, y, width, height };
    }
    /** Moves the camera so that an element is in the middle. A parent with overflow: clip is the window, and nothing goes out of it. */
    zoom(camera, target, scale, at, seconds = 1, { ease = "inOut" } = {}) {
      const [cam] = this.all(camera);
      if (getComputedStyle(cam).position === "static") cam.style.position = "relative";
      cam.style.transformOrigin = "0 0"; cam.dataset.camera = "";
      let x = 0, y = 0;
      if (target) {
        let frame = cam.parentElement;
        while (frame !== this.stage && getComputedStyle(frame).overflowX === "visible") frame = frame.parentElement;
        const w = this.place(frame, this.stage), home = this.place(cam, this.stage), p = this.place(this.all(target)[0], cam);
        const middle = (start, size, limit) => [Math.max(0, start), Math.min(limit, start + size)];
        const [left, right] = middle(w.x, frame.offsetWidth, this.width), [top, bottom] = middle(w.y, frame.offsetHeight, this.height);
        x = (left + right) / 2 - home.x - scale * (p.x + p.width / 2); y = (top + bottom) / 2 - home.y - scale * (p.y + p.height / 2);
        // What fills the window must still fill it after the zoom.
        if (home.x <= left + 4 && home.x + cam.offsetWidth >= right - 4) x = clamp(x, right - home.x - scale * cam.offsetWidth, left - home.x);
        if (home.y <= top + 4 && home.y + cam.offsetHeight >= bottom - 4) y = clamp(y, bottom - home.y - scale * cam.offsetHeight, top - home.y);
      }
      return this.to(cam, { translate: `${x}px ${y}px`, scale: target ? scale : 1 }, at, seconds, { ease });
    }
    ground(el) { return el.closest("[data-camera], .camera") ?? el.closest(".shot") ?? this.stage; }
    /** Moves the cursor so that it arrives at this time. */
    point(target, at, { from } = {}) {
      const [el] = this.all(target), ground = this.ground(el);
      if (!this.cursors.has(ground)) {
        const across = make("div", "film-cursor"), down = make("div", "film-cursor-y", ARROW);
        across.append(down); ground.append(across);
        const [x, y] = from ?? [ground.offsetWidth * 0.8, Math.min(ground.offsetHeight, this.height) * 0.75];
        across.style.translate = `${x}px 0`; down.style.translate = `0 ${y}px`;
        this.cursors.set(ground, { across, down, x, y, fresh: true });
      }
      const c = this.cursors.get(ground), p = this.place(el, ground), x = p.x + p.width * (p.width > 400 ? 0.3 : 0.78), y = p.y + p.height * 0.62;
      const seconds = clamp(Math.hypot(x - c.x, y - c.y) / 1300, 0.35, 0.9), start = Math.max(0, at - seconds);
      if (c.fresh) this.from(c.across, { opacity: 0 }, Math.max(0, start - 0.2), 0.2);
      // Two different curves make a small arc, like a hand.
      this.to(c.across, { translate: `${x}px 0` }, start, at - start, { ease: "inOut" });
      this.to(c.down, { translate: `0 ${y}px` }, start, at - start, { ease: "cubic-bezier(.45,.05,.25,1)" });
      Object.assign(c, { x, y, fresh: false });
      return this;
    }
    click(target, at, options) {
      const [el] = this.all(target);
      if (this.touch) { // A finger does not travel. It comes down on the place and goes away.
        const ground = this.ground(el), p = this.place(el, ground), finger = make("div", "film-touch");
        finger.style.left = `${p.x + p.width / 2}px`; finger.style.top = `${p.y + p.height / 2}px`;
        ground.append(finger);
        this.from(finger, { opacity: 0, scale: 1.6 }, at - 0.3, 0.3).to(finger, { opacity: 0, scale: 1.25 }, at + 0.1, 0.25);
      } else {
        this.point(target, at - 0.12, options);
        const c = this.cursors.get(this.ground(el));
        this.to(c.down, { scale: 0.84 }, at - 0.07, 0.07).to(c.down, { scale: 1 }, at + 0.03, 0.18);
      }
      this.to(el, { scale: 0.965 }, at - 0.04, 0.06).to(el, { scale: 1 }, at + 0.05, 0.25);
      return this.sound("click", at - 0.02);
    }

    // Playing
    /** Makes the real animations. If two of them change the same thing, the last one that started wins. */
    start() {
      const list = (kind, order) => this.plan.filter((m) => m.kind === kind).sort((a, b) => order * (a.at - b.at));
      for (const m of [...list("to", 1), ...list("from", -1), ...list("pulse", 1)]) {
        const a = m.el.animate([{ ...m.props, offset: m.kind === "to" ? 1 : 0 }], { delay: m.at * 1000, duration: m.seconds * 1000, easing: EASE[m.ease] ?? m.ease, fill: { to: "forwards", from: "backwards", pulse: "none" }[m.kind] });
        a.pause(); a.persist(); this.moves.add(a);
      }
    }
    async seek(t) {
      this.now = t;
      for (const a of document.getAnimations()) this.moves.add(a); // CSS animations too
      for (const a of this.moves) { a.pause(); a.currentTime = t * 1000; }
      await Promise.all(this.frames.map((draw) => draw(t)));
    }

    /** All text that a viewer can see now, with its real size in the picture. render.mjs --check uses this. */
    readable() {
      const box = this.stage.getBoundingClientRect(), k = this.width / box.width, found = [], blocks = new Map();
      const walk = document.createTreeWalker(this.stage, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const node = walk.currentNode, el = node.parentElement;
        if (!node.textContent.trim() || !el.checkVisibility({ visibilityProperty: true })) continue;
        let block = el;
        while (block !== this.stage && getComputedStyle(block).display.startsWith("inline")) block = block.parentElement;
        blocks.set(block, [...(blocks.get(block) ?? []), node]);
      }
      for (const [block, nodes] of blocks) {
        const range = document.createRange(), lines = nodes.flatMap((n) => { range.selectNodeContents(n); return [...range.getClientRects()]; }).filter((r) => r.width > 1);
        if (!lines.length) continue;
        const [left, top, right, bottom] = [Math.min(...lines.map((r) => r.left)) - box.left, Math.min(...lines.map((r) => r.top)) - box.top, Math.max(...lines.map((r) => r.right)) - box.left, Math.max(...lines.map((r) => r.bottom)) - box.top].map((n) => n * k);
        const el = nodes.at(-1).parentElement, opacity = opacityOf(el), style = getComputedStyle(block), own = !block.closest(INTERFACE);
        if (opacity < 0.05 || right < 0 || bottom < 0 || left > this.width || top > this.height) continue;
        // Text is hidden when something solid is in front of it. Look at 9 points of each line.
        const points = own ? lines.flatMap((r) => [0.3, 0.5, 0.72].flatMap((y) => [0.1, 0.5, 0.9].map((x) => [r.left + r.width * x, r.top + r.height * y]))).filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight) : [];
        const hidden = points.filter(([x, y]) => {
          for (const front of document.elementsFromPoint(x, y)) { if (block.contains(front) || front.contains(block)) return false; if (solid(front)) return true; }
          return false;
        }).length;
        const scale = block.offsetWidth ? block.getBoundingClientRect().width / block.offsetWidth : 1;
        found.push({ text: nodes.map((n) => n.textContent).join("").replace(/\s+/g, " ").trim(), opacity, size: parseFloat(getComputedStyle(el).fontSize) * scale * k, box: [left, top, right, bottom], interface: !own, covered: !hidden ? "" : hidden === points.length ? "all" : "part", cut: style.overflow === "hidden" && (block.scrollWidth > block.clientWidth + 2 || block.scrollHeight > block.clientHeight + 2) });
      }
      return found;
    }

    preview() {
      const bar = make("div", "film-bar", '<button type="button">Play</button><input type="range" min="0" step="0.01" aria-label="Time"><output></output>');
      const [button, range, time] = bar.children; range.max = this.duration; document.body.append(bar);
      let playing = false, began = 0;
      const fit = () => { const s = Math.min(innerWidth / this.width, (innerHeight - 48) / this.height); this.stage.style.transform = `translate(${(innerWidth - this.width * s) / 2}px, 0) scale(${s})`; };
      const show = async (t) => { await this.seek(t); range.value = t; time.textContent = `${t.toFixed(2)} / ${this.duration} s`; };
      const step = async () => { if (!playing) return; const t = (performance.now() - began) / 1000; if (t >= this.duration) { await show(this.duration); toggle(); return; } await show(t); requestAnimationFrame(step); };
      const toggle = () => { playing = !playing; button.textContent = playing ? "Pause" : "Play"; if (playing) { began = performance.now() - (this.now >= this.duration - 0.05 ? 0 : this.now) * 1000; step(); } };
      const stop = (t) => { playing = false; button.textContent = "Play"; show(t); };
      button.onclick = toggle; range.oninput = () => stop(Number(range.value));
      addEventListener("keydown", (e) => {
        const jump = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (e.key === " " && e.target !== button) { e.preventDefault(); toggle(); }
        else if (jump && e.target !== range) stop(clamp(this.now + jump * (e.shiftKey ? 1 : 1 / this.fps), 0, this.duration));
      });
      addEventListener("resize", fit); fit(); show(0);
    }
  }

  const css = (w, h) => `html,body{margin:0;height:100%;overflow:hidden;background:#1a1a1a}
    #stage{position:absolute;left:0;top:0;width:${w}px;height:${h}px;overflow:hidden;transform-origin:0 0}
    #stage,#stage *{box-sizing:border-box;transition:none!important}
    .shot{visibility:hidden}
    .film-full{position:absolute;inset:0}
    .film-word{display:inline-block}
    .film-caret{display:inline-block;width:.09em;height:1.05em;margin:0 .04em -.16em;background:currentColor}
    .film-cursor{position:absolute;left:0;top:0;z-index:999;pointer-events:none}
    .film-cursor-y{width:54px;height:54px;transform-origin:12% 6%;filter:drop-shadow(0 5px 8px rgb(0 0 0/.28))}
    .film-touch{position:absolute;z-index:999;width:92px;height:92px;margin:-46px 0 0 -46px;border-radius:50%;border:5px solid #fff;background:rgb(20 20 20/.35);box-shadow:0 5px 14px rgb(0 0 0/.25);pointer-events:none}
    .film-bar{position:fixed;inset:auto 0 0;height:48px;display:flex;align-items:center;gap:12px;padding:0 16px;background:#000;color:#fff;font:14px system-ui;z-index:9999}
    .film-bar input{flex:1}`;

  const loaded = (v) => v.readyState >= 2 || new Promise((done, fail) => {
    v.addEventListener("loadeddata", done, { once: true });
    v.addEventListener("error", () => fail(new Error(`Cannot play the video ${v.currentSrc || v.src}. Make an H.264 MP4 or a VP9 WebM.`)), { once: true });
    v.preload = "auto"; v.load();
  });

  window.film = (options, build) => {
    document.head.prepend(Object.assign(document.createElement("style"), { textContent: css(options.width ?? 1920, options.height ?? 1080) }));
    window.filmReady = (async () => {
      if (document.readyState !== "complete") await new Promise((done) => addEventListener("load", done, { once: true }));
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode().catch(() => { throw new Error(`Cannot load the picture ${i.src}`); })));
      await Promise.all([...document.querySelectorAll("video")].map(loaded));
      const f = new Film(options);
      await build(f);
      f.start();
      await f.seek(0);
      if (!window.__rendering) f.preview();
      return f;
    })();
    window.filmReady.catch((e) => { document.body.append(Object.assign(make("pre", ""), { textContent: `film.js: ${e.message}`, style: "position:fixed;inset:0;margin:0;padding:40px;background:#300;color:#fff;font:20px monospace;white-space:pre-wrap;z-index:99999" })); });
    return window.filmReady;
  };
})();
