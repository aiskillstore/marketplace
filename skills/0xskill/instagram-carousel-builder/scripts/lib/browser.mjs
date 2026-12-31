// Find a Chromium-family browser on this machine and drive it headless over the DevTools pipe
// (file descriptors 3 and 4), so no npm package is needed. Node 18+.

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";

const COMMAND_TIMEOUT_MS = 60_000;

const MAC_APPS = ["Google Chrome", "Microsoft Edge", "Chromium", "Brave Browser"];
const WINDOWS_PATHS = [
  ["Google", "Chrome", "Application", "chrome.exe"],
  ["Microsoft", "Edge", "Application", "msedge.exe"],
  ["Chromium", "Application", "chrome.exe"],
  ["BraveSoftware", "Brave-Browser", "Application", "brave.exe"],
];
const LINUX_COMMANDS = ["google-chrome", "google-chrome-stable", "microsoft-edge", "brave-browser", "chromium", "chromium-browser"];
const DOWNLOADED_NAMES = new Set([
  "chrome-headless-shell",
  "chrome-headless-shell.exe",
  "headless_shell",
  "headless_shell.exe",
  "Google Chrome for Testing",
  "Chromium",
  "chrome",
  "chrome.exe",
]);

export const NO_BROWSER = `No Chrome, Edge, Chromium or Brave was found on this machine, so the slides cannot be drawn yet.
Do one of these, then run the same command again:
  - install Google Chrome (free): https://www.google.com/chrome/
  - or download only the drawing part, without installing an app:
      npx @puppeteer/browsers install chrome-headless-shell@stable
    and pass the path it prints: --browser <path>
  - or, if a browser is installed somewhere unusual: --browser <path to the program>`;

function installedPaths() {
  const home = homedir();
  if (process.platform === "darwin") {
    return ["/Applications", join(home, "Applications")].flatMap((folder) =>
      MAC_APPS.map((app) => join(folder, `${app}.app`, "Contents", "MacOS", app)),
    );
  }
  if (process.platform === "win32") {
    const roots = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean);
    return WINDOWS_PATHS.flatMap((parts) => roots.map((root) => join(root, ...parts)));
  }
  const folders = (process.env.PATH ?? "").split(delimiter).filter(Boolean);
  return LINUX_COMMANDS.flatMap((command) => folders.map((folder) => join(folder, command)));
}

/** Browsers that Playwright or Puppeteer already downloaded. */
function downloadedPath() {
  const home = homedir();
  const roots = [
    join(home, "Library", "Caches", "ms-playwright"),
    join(home, ".cache", "ms-playwright"),
    join(process.env.LOCALAPPDATA ?? home, "ms-playwright"),
    join(home, ".cache", "puppeteer"),
  ];
  const search = (folder, depth) => {
    if (depth === 0 || !existsSync(folder)) return null;
    const entries = readdirSync(folder, { withFileTypes: true });
    const file = entries.find((entry) => entry.isFile() && DOWNLOADED_NAMES.has(entry.name));
    if (file) return join(folder, file.name);
    for (const entry of entries.filter((item) => item.isDirectory()).reverse()) {
      const found = search(join(folder, entry.name), depth - 1);
      if (found) return found;
    }
    return null;
  };
  for (const root of roots) {
    const found = search(root, 7);
    if (found) return found;
  }
  return null;
}

export function findBrowser(explicit) {
  return [explicit, process.env.CHROME_PATH, ...installedPaths()].find((path) => path && existsSync(path)) ?? downloadedPath();
}

/** Start the browser and open one blank page. Returns { send, on, close }. */
export async function openPage(executable) {
  const profile = mkdtempSync(join(tmpdir(), "carousel-browser-"));
  const flags = [
    "--headless",
    "--remote-debugging-pipe",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--hide-scrollbars",
    "--mute-audio",
    "--force-color-profile=srgb", // brand colours come out as written
    "--font-render-hinting=none",
    "--allow-file-access-from-files",
    ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), // Chrome refuses to start as root otherwise
    "about:blank",
  ];
  const child = spawn(executable, flags, { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
  const [, , stderr, input, output] = child.stdio;

  const waiting = new Map();
  const listeners = new Map();
  let nextId = 0;
  let sessionId;
  let log = "";
  let ended = null;

  const fail = (reason) => {
    ended ??= new Error(reason);
    for (const { reject, timer } of waiting.values()) {
      clearTimeout(timer);
      reject(ended);
    }
    waiting.clear();
  };
  stderr.on("data", (chunk) => {
    log = `${log}${chunk}`.slice(-1500);
  });
  child.on("error", (error) => fail(`could not start ${executable}: ${error.message}`));
  child.on("exit", (code) =>
    fail(
      `the browser closed by itself (exit ${code}). If your agent runs commands in a sandbox, allow this command to run outside it.\n${log.trim()}`,
    ),
  );
  input.on("error", () => {}); // the exit handler reports it

  const receive = (text) => {
    const message = JSON.parse(text);
    if (message.id === undefined) {
      for (const listener of listeners.get(message.method) ?? []) listener(message.params);
      return;
    }
    const entry = waiting.get(message.id);
    if (!entry) return;
    waiting.delete(message.id);
    clearTimeout(entry.timer);
    if (message.error) entry.reject(new Error(`${entry.method}: ${message.error.message}`));
    else entry.resolve(message.result);
  };
  let pending = [];
  output.on("data", (chunk) => {
    let rest = chunk;
    for (let end = rest.indexOf(0); end !== -1; end = rest.indexOf(0)) {
      receive(Buffer.concat([...pending, rest.subarray(0, end)]).toString("utf8"));
      pending = [];
      rest = rest.subarray(end + 1);
    }
    if (rest.length > 0) pending.push(rest);
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      if (ended) return reject(ended);
      const id = (nextId += 1);
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(new Error(`the browser did not answer ${method} within ${COMMAND_TIMEOUT_MS / 1000} s`));
      }, COMMAND_TIMEOUT_MS);
      waiting.set(id, { resolve, reject, timer, method });
      return input.write(`${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`);
    });
  const on = (method, listener) => listeners.set(method, [...(listeners.get(method) ?? []), listener]);
  const close = async () => {
    if (!ended) {
      const gone = new Promise((resolve) => child.once("exit", resolve));
      const timer = setTimeout(() => child.kill("SIGKILL"), 5000);
      sessionId = undefined; // the next command is for the browser, not for the page
      send("Browser.close").catch(() => {}); // it may be gone before it answers
      await gone;
      clearTimeout(timer);
    }
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch (error) {
      // Helper processes can hold the folder a moment longer. The slides are done; the system clears it.
      console.error(`note: could not delete the temporary folder ${profile} (${error.code})`);
    }
  };

  try {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    ({ sessionId } = await send("Target.attachToTarget", { targetId, flatten: true }));
    for (const domain of ["Page", "Runtime", "Network", "DOM", "CSS"]) await send(`${domain}.enable`);
  } catch (error) {
    await close();
    throw error;
  }
  return { send, on, close };
}

/** Load a file:// address and wait until its fonts and pictures are there. */
export async function loadPage(page, url, { width, height }) {
  await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  const loaded = new Promise((resolve) => page.on("Page.loadEventFired", resolve));
  const { errorText } = await page.send("Page.navigate", { url });
  if (errorText) throw new Error(`could not open ${url}: ${errorText}`);
  await loaded;
  await evaluate(page, async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode().catch(() => null)));
  });
}

/** Run a self-contained function inside the page and return its (JSON) result. */
export async function evaluate(page, fn, ...args) {
  const { result, exceptionDetails } = await page.send("Runtime.evaluate", {
    expression: `(${fn})(...${JSON.stringify(args)})`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

export async function screenshot(page) {
  const { data } = await page.send("Page.captureScreenshot", { format: "png" });
  return Buffer.from(data, "base64");
}
