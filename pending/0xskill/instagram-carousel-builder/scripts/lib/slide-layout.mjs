// Runs inside the page. Every function here is sent to the browser as text, so each one must be
// self-contained: no imports, nothing from the outer scope.

/** Stop motion, so every slide is drawn in its final state, and count the slides. */
export function prepareSlides() {
  const style = document.createElement("style");
  style.textContent =
    "html{scroll-behavior:auto!important}*,*::before,*::after{animation:none!important;transition:none!important}";
  document.head.append(style);
  const glyphs = document.createElement("style");
  glyphs.id = "hide-glyphs";
  glyphs.media = "not all";
  // Hides letters only: boxes, lines and pictures stay, so the two screenshots differ by the text.
  glyphs.textContent = `*{-webkit-text-fill-color:transparent!important;-webkit-text-stroke-color:transparent!important;text-shadow:none!important;text-decoration-color:transparent!important}
svg text,svg tspan,svg textPath{fill:transparent!important;stroke:transparent!important}
[data-clip-text]{background:none!important}`;
  document.head.append(glyphs);
  for (const element of document.querySelectorAll(".slide *")) {
    if (getComputedStyle(element).backgroundClip === "text") element.setAttribute("data-clip-text", "");
  }
  return document.querySelectorAll(".slide").length;
}

export function showGlyphs(visible) {
  document.getElementById("hide-glyphs").media = visible ? "not all" : "all";
}

/** Bring one slide into the window and describe it and every line of text on it. */
export function measureSlide(index) {
  const slide = document.querySelectorAll(".slide")[index];
  const place = slide.getBoundingClientRect();
  window.scrollTo(window.scrollX + place.left, window.scrollY + place.top);
  const frame = slide.getBoundingClientRect();

  // The part of a text box that holds ink: fonts reserve empty space above and below the letters.
  const ink = (rect) => ({
    left: rect.left - frame.left,
    right: rect.right - frame.left,
    top: rect.top - frame.top + rect.height * 0.18,
    bottom: rect.bottom - frame.top - rect.height * 0.08,
  });
  const alpha = (color) => {
    const parts = color.match(/[\d.]+/g) ?? [];
    return color === "transparent" ? 0 : parts.length > 3 ? Number(parts[3]) : 1;
  };
  const isBox = (style) =>
    alpha(style.backgroundColor) > 0 ||
    style.backgroundImage !== "none" ||
    ["Top", "Right", "Bottom", "Left"].every((side) => parseFloat(style[`border${side}Width`]) > 0);
  const scaleOf = (element) => {
    let matrix = element.ownerSVGElement ? element.getScreenCTM() : new DOMMatrix();
    if (!element.ownerSVGElement) {
      for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
        const { transform } = getComputedStyle(node);
        if (transform !== "none") matrix = new DOMMatrix(transform).multiply(matrix);
      }
    }
    return { scale: Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c)), rotated: Math.abs(matrix.b) > 0.01 };
  };
  const blockOf = (element) => {
    let node = element;
    while (node !== slide && getComputedStyle(node).display.startsWith("inline") && !node.ownerSVGElement) node = node.parentElement;
    return node;
  };

  const texts = [];
  const blocks = [];
  const walker = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement;
    if (!node.data.trim() || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()].filter((rect) => rect.width > 1 && rect.height > 1).map(ink);
    if (lines.length === 0) continue;

    const style = getComputedStyle(element);
    const { scale, rotated } = scaleOf(element);
    let cutBy = null;
    let spillsFrom = null;
    let box = null;
    let floating = false;
    for (let up = element; up !== slide.parentElement; up = up.parentElement) {
      const upStyle = getComputedStyle(up);
      const edge = up.getBoundingClientRect();
      const outside = (side) => {
        const limits = {
          x: [edge.left - frame.left + up.clientLeft, edge.right - frame.left - parseFloat(upStyle.borderRightWidth)],
          y: [edge.top - frame.top + up.clientTop, edge.bottom - frame.top - parseFloat(upStyle.borderBottomWidth)],
        }[side];
        const [from, to] = side === "x" ? ["left", "right"] : ["top", "bottom"];
        return lines.some((line) => line[from] < limits[0] - 2 || line[to] > limits[1] + 2);
      };
      const cuts = (upStyle.overflowX !== "visible" && outside("x")) || (upStyle.overflowY !== "visible" && outside("y"));
      if (!cutBy && up !== slide && cuts) cutBy = "box";
      if (!box && up !== slide && !up.ownerSVGElement && isBox(upStyle)) {
        box = up;
        if (!floating && !rotated && (outside("x") || outside("y"))) spillsFrom = "box";
      }
      if (["absolute", "fixed"].includes(upStyle.position)) floating = true;
    }
    if (lines.some((line) => line.left < -1 || line.top < -1 || line.right > frame.width + 1 || line.bottom > frame.height + 1)) {
      cutBy = "slide";
    }
    blocks.push(blockOf(element));
    texts.push({
      text: node.data.trim().replace(/\s+/g, " "),
      size: parseFloat(style.fontSize) * scale,
      weight: Number(style.fontWeight),
      decor: Boolean(element.closest("[data-decor]")),
      cutBy,
      spills: Boolean(spillsFrom),
      rotated,
      lines,
    });
  }
  // How far the whole text runs, all its lines laid end to end, also when parts of it are bold.
  const widthOf = (text) => text.lines.reduce((sum, line) => sum + line.right - line.left, 0);
  const runs = texts.map((_, i) => texts.reduce((sum, text, j) => (blocks[j] === blocks[i] ? sum + widthOf(text) : sum), 0));

  const overlaps = [];
  texts.forEach((a, i) =>
    texts.slice(i + 1).forEach((b, offset) => {
      const other = i + 1 + offset;
      if (a.decor || b.decor || a.rotated || b.rotated || blocks[i] === blocks[other]) return;
      const touching = a.lines.some((p) =>
        b.lines.some((q) => {
          const width = Math.min(p.right, q.right) - Math.max(p.left, q.left);
          const height = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
          return width > 6 && height > 0.2 * Math.min(p.bottom - p.top, q.bottom - q.top);
        }),
      );
      if (touching) overlaps.push([a.text, b.text]);
    }),
  );

  // Shapes and boxes that the edge of the slide cuts, unless marked with data-bleed. Whatever runs
  // across the whole width or height (a background, a floor, a horizon) is meant to.
  const NOT_DRAWN = /^(defs|symbol|clippath|mask|pattern|marker|lineargradient|radialgradient|filter|style|script|title|desc)$/;
  const SHAPES = /^(path|rect|circle|ellipse|polygon|polyline|line|image|use|img|video|canvas)$/;
  const edgesOf = (rect, clip) => {
    const [left, top, right, bottom] = [rect.left - frame.left, rect.top - frame.top, rect.right - frame.left, rect.bottom - frame.top];
    const visible = Math.min(right, clip.right) - Math.max(left, clip.left) > 4 && Math.min(bottom, clip.bottom) - Math.max(top, clip.top) > 4;
    if (!visible || (left < 1 && right > frame.width - 1) || (top < 1 && bottom > frame.height - 1)) return [];
    return [
      left < -3 && clip.left < 1 && "left",
      right > frame.width + 3 && clip.right > frame.width - 1 && "right",
      top < -3 && clip.top < 1 && "top",
      bottom > frame.height + 3 && clip.bottom > frame.height - 1 && "bottom",
    ].filter(Boolean);
  };
  const nameOf = (element) => {
    const label = element.id || (element.getAttribute("class") ?? "").trim().split(/\s+/)[0];
    const text = (element.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
    return `<${element.tagName.toLowerCase()}${label ? ` ${element.id ? "id" : "class"}="${label}"` : ""}>${text ? ` with "${text}"` : ""}`;
  };
  const cutParts = new Map();
  const findCutParts = (parent, clip) => {
    for (const element of parent.children) {
      const tag = element.tagName.toLowerCase();
      if (NOT_DRAWN.test(tag) || element.matches("[data-bleed], [data-decor]") || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const style = getComputedStyle(element);
      if (style.clipPath !== "none" || style.maskImage !== "none") continue; // its real outline is unknown
      const rect = element.getBoundingClientRect();
      const inSvg = Boolean(element.ownerSVGElement);
      const drawn = SHAPES.test(tag) ? !inSvg || style.fill !== "none" || style.stroke !== "none" : !inSvg && isBox(style);
      const edges = drawn ? edgesOf(rect, clip) : [];
      if (edges.length > 0) {
        const owner = element.ownerSVGElement ?? element;
        if (!cutParts.has(owner)) cutParts.set(owner, `${nameOf(element)}${inSvg && nameOf(owner) !== "<svg>" ? ` in ${nameOf(owner)}` : ""}, ${edges.join(" and ")} edge`);
        continue;
      }
      const clips = style.overflowX !== "visible" || style.overflowY !== "visible";
      findCutParts(element, clips ? {
        left: Math.max(clip.left, rect.left - frame.left),
        top: Math.max(clip.top, rect.top - frame.top),
        right: Math.min(clip.right, rect.right - frame.left),
        bottom: Math.min(clip.bottom, rect.bottom - frame.top),
      } : clip);
    }
  };
  findCutParts(slide, { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity });

  return {
    width: frame.width,
    height: frame.height,
    inView: Math.abs(frame.left) < 1 && Math.abs(frame.top) < 1,
    alt: (slide.dataset.alt ?? "").trim(),
    asks: [...slide.querySelectorAll("[data-cta]")].map((element) => element.innerText.trim()),
    copy: slide.innerText.replace(/\s+/g, " ").trim(),
    hasPictures: slide.querySelector("img, image, video") !== null,
    cutParts: [...cutParts.values()],
    brokenImages: [...slide.querySelectorAll("img")].filter((image) => image.naturalWidth === 0).map((image) => image.getAttribute("src")),
    texts: texts.map((text, i) => ({ ...text, run: runs[i] })),
    overlaps,
  };
}

/** One element per font asked for on the slides, so the caller can see which font really drew it. */
export function fontSamples() {
  const generic = /^(system-ui|ui-[a-z-]+|-apple-system|BlinkMacSystemFont|serif|sans-serif|monospace|cursive|fantasy|emoji|math)$/i;
  const samples = new Map();
  for (const element of document.querySelectorAll(".slide, .slide *")) {
    const hasText = [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.data.trim());
    const family = getComputedStyle(element).fontFamily.split(",")[0].replace(/["']/g, "").trim();
    if (hasText && !generic.test(family) && !samples.has(family)) {
      element.setAttribute("data-font-sample", family);
      samples.set(family, element);
    }
  }
  return [...samples.keys()];
}
