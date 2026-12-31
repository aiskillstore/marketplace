/*
  Captions for a HyperFrames composition, timed by the cues.json that scripts/sound.mjs writes.
  2-5 words at a time on a dark backing, the spoken word marked, inside the safe area of Shorts,
  Reels and TikTok (nothing in the bottom 20 % or the right 12 % of the frame).

  1. Copy this file next to index.html and add, inside #root:
       <div id="captions" class="clip captions" data-start="0" data-duration="LENGTH"
            data-track-index="9" data-track-kind="captions"></div>
       <script src="captions.js"></script>
     data-track-kind="captions" tells `hyperframes check` these lines follow a voice, not reading time.
  2. Load the cues that `sound.mjs voice` writes (cues.js sets window.SOUND_CUES; a composition
     may not fetch at render time) and add the captions to the timeline:
       <script src="cues.js"></script>
       const cues = window.SOUND_CUES;
       const tl = gsap.timeline({ paused: true });
       // … the picture, timed from cues.lines[].start and words[] …
       Captions.add(tl, cues, "#captions");
       window.__timelines = window.__timelines || {};
       window.__timelines.main = tl;
  3. Brand it with CSS variables on #captions: --cap-font, --cap-size, --cap-ink, --cap-back,
     --cap-mark (the marked word's backing), --cap-mark-ink. Move it with left, right and bottom,
     keeping clear of the bottom 20 % and the right 12 %. The box is 3.2 em tall and each group
     sits on its bottom edge; keep the height, since HyperFrames does not draw a clip of height 0.
*/
(() => {
  const STYLE = `
.captions { position: absolute; top: auto; left: 6%; right: 12%; bottom: 22%; height: 3.2em; pointer-events: none;
  font-family: var(--cap-font, "Inter", sans-serif); font-size: var(--cap-size, 64px); font-weight: 800;
  line-height: 1.18; color: var(--cap-ink, #fff); }
.captions .cap-group { position: absolute; left: 0; right: 0; bottom: 0; text-align: center; visibility: hidden; }
.captions .cap-line { display: inline-block; max-width: 100%; padding: 0.12em 0.3em 0.16em; border-radius: 0.32em;
  background: var(--cap-back, rgba(12, 12, 16, 0.82)); }
.captions .cap-word { display: inline-block; padding: 0 0.12em; border-radius: 0.2em; }
.captions .cap-word[data-on="1"] { background: var(--cap-mark, #ffd23f); color: var(--cap-mark-ink, #111); }
`;

  /** When each word of a group is marked: from its start until the next word starts or the group leaves. */
  const marks = (group) =>
    group.words.map((word, i) => {
      const next = i + 1 < group.words.length ? group.words[i + 1].start : group.end;
      return { w: word.w, from: Math.min(word.start, group.end), to: Math.min(next, group.end) };
    });

  /** Add every caption group of `cues` to the GSAP timeline `tl`, drawn inside `target`. */
  const add = (tl, cues, target) => {
    const box = typeof target === "string" ? document.querySelector(target) : target;
    if (!box) throw new Error(`Captions.add: no element ${target}`);
    if (!document.getElementById("cap-style")) {
      const style = document.createElement("style");
      style.id = "cap-style";
      style.textContent = STYLE;
      document.head.appendChild(style);
    }
    for (const group of cues.captions) {
      const node = document.createElement("div");
      node.className = "cap-group";
      const line = document.createElement("span");
      line.className = "cap-line";
      node.appendChild(line);
      const spans = marks(group).map((mark, i) => {
        const span = document.createElement("span");
        span.className = "cap-word";
        span.textContent = mark.w;
        line.append(i ? " " : "", span);
        return { span, mark };
      });
      box.appendChild(node);
      tl.set(node, { visibility: "visible" }, group.start);
      tl.set(node, { visibility: "hidden" }, group.end);
      for (const { span, mark } of spans) {
        if (mark.to <= mark.from) continue;
        tl.set(span, { attr: { "data-on": "1" } }, mark.from);
        tl.set(span, { attr: { "data-on": "0" } }, mark.to);
      }
    }
  };

  globalThis.Captions = { add, marks };
})();
