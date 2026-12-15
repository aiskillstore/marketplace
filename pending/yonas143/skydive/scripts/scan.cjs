#!/usr/bin/env node
// Scan one rendered state. Also usable on an existing Chromium Page in a test.
const { createRequire } = require("node:module");
const { resolve } = require("node:path");
const { parseArgs } = require("node:util");

const selector = [
  "button",
  "a[href]",
  "input:not([type=hidden])",
  "textarea",
  "select",
  "summary",
  "dialog[open]",
  '[role="dialog"]',
  '[role="alertdialog"]',
  "[contenteditable=true]",
  "[onclick]",
  '[tabindex]:not([tabindex="-1"])',
  ..."button link checkbox switch radio tab textbox combobox searchbox slider menuitem spinbutton"
    .split(" ")
    .map((r) => '[role="' + r + '"]'),
].join(",");

function measure(selector) {
  const visible = (el) =>
    el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
    !!el.getClientRects().length &&
    !el.closest("[inert]");
  const elements = [...document.querySelectorAll(selector)];
  const controls = [];
  elements.forEach((el, index) => {
    if (!visible(el)) return;
    const { x, y, width: w, height: h } = el.getBoundingClientRect();
    if (w < 1 || h < 1) return;
    const cx = x + w / 2,
      cy = y + h / 2;
    const centerVisible =
      cx >= 0 && cy >= 0 && cx < innerWidth && cy < innerHeight;
    const hit = centerVisible && document.elementFromPoint(cx, cy);
    const dialog = el.matches("dialog,[role=dialog],[role=alertdialog]");
    const modal = dialog && el.matches(":modal,[aria-modal=true]");
    const field = el.matches(
      "input:not([type=button],[type=submit],[type=reset],[type=image]),textarea,select,[contenteditable=true],[role=textbox],[role=combobox],[role=searchbox]",
    );
    const labels = [...(el.labels || [])].filter(visible);
    if (field && !labels.length) {
      for (const id of (el.getAttribute("aria-labelledby") || "").split(
        /\s+/,
      )) {
        const label = document.getElementById(id);
        if (label && label !== el && visible(label)) labels.push(label);
      }
    }
    const labelText = labels
      .map((l) => {
        // Ignore field values and nested option text in wrapping labels.
        const copy = l.cloneNode(true);
        copy
          .querySelectorAll("input,textarea,select,button,[contenteditable]")
          .forEach((child) => child.remove());
        return copy.textContent;
      })
      .join(" ");
    const disabled = !!el.closest(":disabled,[aria-disabled=true]");
    controls.push({
      index,
      tag: el.localName,
      box: [x, y, w, h].map(Math.round),
      dialog,
      modalFocusOutside: modal && !el.contains(document.activeElement),
      text: dialog
        ? ""
        : field
          ? labelText
          : el.matches(
                "input[type=button],input[type=submit],input[type=reset]",
              )
            ? el.value
            : el.innerText || "",
      field,
      disabled,
      outsideTabOrder: el.tabIndex < 0,
      small: w < 24 || h < 24,
      covered: centerVisible && !el.contains(hit),
      clickable: el.hasAttribute("onclick"),
      hiddenFromAT: !!el.closest("[aria-hidden=true]"),
    });
  });
  return {
    titlePresent: !!document.title.trim(),
    h1Present: [
      ...document.querySelectorAll('h1,[role=heading][aria-level="1"]'),
    ].some(visible),
    overflowPx: Math.max(0, document.documentElement.scrollWidth - innerWidth),
    frames: document.querySelectorAll("iframe").length,
    canvases: document.querySelectorAll("canvas").length,
    count: elements.length,
    controls,
  };
}

const normalize = (s) => (s || "").replace(/\s+/g, " ").trim().toLowerCase();

async function inspect(page) {
  const cdp = await page.context().newCDPSession(page);
  try {
    // Use Chromium's computed names. Discard samples if controls changed mid-read.
    for (let attempt = 0; attempt < 3; attempt++) {
      const { root } = await cdp.send("DOM.getDocument", { depth: -1 });
      const backend = new Map();
      const visit = (n) => {
        backend.set(n.nodeId, n.backendNodeId);
        n.children?.forEach(visit);
      };
      visit(root);
      const ids = async () =>
        (
          await cdp.send("DOM.querySelectorAll", {
            nodeId: root.nodeId,
            selector,
          })
        ).nodeIds;
      const before = await ids();
      const { controls, count, ...state } = await page.evaluate(
        measure,
        selector,
      );
      const { nodes } = await cdp.send("Accessibility.getFullAXTree");
      const after = await ids();
      if (
        before.length !== count ||
        after.length !== count ||
        before.some((id, i) => id !== after[i] || !backend.has(id))
      )
        continue;
      const ax = new Map(
        nodes.filter((n) => !n.ignored).map((n) => [n.backendDOMNodeId, n]),
      );
      const groups = new Map(),
        findings = [];
      for (const c of controls) {
        const node = ax.get(backend.get(before[c.index]));
        const role = node?.role?.value || c.tag;
        const name = normalize(node?.name?.value);
        const label = normalize(c.text);
        // Do not print labels, field contents, links or page text.
        const example = { index: c.index, role, box: c.box };
        const flags = [];
        if (!node || c.hiddenFromAT) flags.push("check-accessibility-exposure");
        else if (!name) flags.push("missing-name");
        else {
          const key = JSON.stringify([role, name]);
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(c.index);
          if (label && !name.includes(label))
            flags.push("compare-label-and-name");
        }
        if (c.field && !label) flags.push("check-persistent-label");
        if (c.clickable && (!node || ["generic", "none"].includes(role)))
          flags.push("check-action-role");
        if (c.modalFocusOutside) flags.push("check-modal-focus");
        if (!c.disabled && !c.dialog) {
          if (c.outsideTabOrder) flags.push("check-keyboard-route");
          if (c.small) flags.push("check-size-and-spacing");
          if (c.covered) flags.push("check-covered-center");
        }
        if (flags.length) findings.push({ ...example, flags });
      }
      return {
        ...state,
        renderedControls: controls.length,
        findings,
        repeatedRoleAndName: [...groups.values()].filter((g) => g.length > 1),
      };
    }
    throw Error(
      "Controls changed during sampling. Inspect a stable app state manually.",
    );
  } finally {
    await cdp.detach();
  }
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      narrow: { type: "boolean" },
      help: { type: "boolean" },
      ready: { type: "string" },
    },
  });
  if (values.help || !positionals.length) {
    console.log(
      'From a trusted Playwright project: node scan.cjs [--narrow] [--ready "main"] URL [URL ...]',
    );
    if (!values.help) process.exitCode = 1;
    return;
  }
  const targets = positionals.map((s) => {
    const u = new URL(s);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password)
      throw Error("Provide HTTP(S) page addresses without credentials.");
    return u;
  });
  let chromium;
  const project = createRequire(resolve("package.json"));
  for (const pkg of ["playwright", "@playwright/test"]) {
    try {
      chromium = project(pkg).chromium;
      if (chromium) break;
    } catch {}
  }
  if (!chromium)
    throw Error(
      "Run from a trusted project with Playwright or use the interactive UI review.",
    );
  const browser = await chromium.launch();
  const reports = [];
  try {
    for (const [index, url] of targets.entries()) {
      const sizes = [[1440, 900]];
      if (values.narrow) sizes.push([390, 844]);
      for (const [width, height] of sizes) {
        const page = await browser.newPage({
          viewport: { width, height },
          acceptDownloads: false,
        });
        const report = { target: index + 1, width, height };
        reports.push(report);
        let phase = "navigation";
        try {
          const response = await page.goto(url.href, {
            waitUntil: "load",
            timeout: 20000,
          });
          report.httpStatus = response?.status();
          report.redirected = page.url() !== url.href;
          if (!response?.ok()) throw Error();
          phase = "readiness";
          if (values.ready)
            await page
              .locator(values.ready)
              .filter({ visible: true })
              .first()
              .waitFor({ state: "visible", timeout: 10000 });
          await page.evaluate(
            () =>
              new Promise((done) =>
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => done()),
                ),
              ),
          );
          phase = "inspection";
          Object.assign(report, await inspect(page));
        } catch (error) {
          report.incomplete = phase;
          report.error = error.name;
          process.exitCode = 1;
        } finally {
          await page.close();
        }
      }
    }
    console.log(JSON.stringify(reports, null, 2));
  } finally {
    await browser.close();
  }
}

module.exports = { inspect, selector };
if (require.main === module)
  main().catch((error) => {
    console.error(
      error.code === "ERR_INVALID_URL" ? "Invalid URL" : error.message,
    );
    process.exitCode = 1;
  });
