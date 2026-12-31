// A small Chrome driver over the DevTools protocol: no npm packages, Node 22+ (built-in WebSocket).
// Opens the finished index.html from disk, the way a double-click does.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const START_MS = 20000;
const CALL_MS = 120000;
const CLOSE_MS = 5000;

const cached = () => {
  const root = join(homedir(), ".cache", "puppeteer", "chrome");
  if (!existsSync(root)) return [];
  const inside = { darwin: ["Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"], win32: ["chrome.exe"], linux: ["chrome"] }[process.platform] ?? ["chrome"];
  const folders = (path) => readdirSync(path, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => join(path, entry.name));
  return folders(root).sort().reverse().flatMap(folders).map((folder) => join(folder, ...inside));
};

export const findChrome = () => {
  const known = {
    darwin: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"],
    win32: [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean).flatMap((root) => [join(root, "Google", "Chrome", "Application", "chrome.exe"), join(root, "Microsoft", "Edge", "Application", "msedge.exe")]),
    linux: ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"],
  };
  const found = [process.env.CHROME_PATH, ...(known[process.platform] ?? known.linux), ...cached()].find((file) => file && existsSync(file));
  if (!found) throw new Error("Chrome was not found. Install Google Chrome, or run `npx --yes @puppeteer/browsers install chrome@stable --path ~/.cache/puppeteer`, or set CHROME_PATH.");
  return found;
};

const GPU = { darwin: ["--use-angle=metal"], win32: ["--use-angle=d3d11"], linux: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] };

const connect = (url) =>
  new Promise((done, fail) => {
    const socket = new WebSocket(url);
    socket.addEventListener("open", () => done(socket));
    socket.addEventListener("error", () => fail(new Error("could not connect to Chrome")));
  });

export const launchChrome = async () => {
  if (typeof WebSocket === "undefined") throw new Error(`Node.js 22 or newer is needed; this is ${process.version}.`);
  const profile = mkdtempSync(join(tmpdir(), "travel-map-"));
  const child = spawn(findChrome(), ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--hide-scrollbars", "--mute-audio", "--force-color-profile=srgb", ...(GPU[process.platform] ?? GPU.linux), "about:blank"], { stdio: "ignore" });
  const portFile = join(profile, "DevToolsActivePort");
  const deadline = Date.now() + START_MS;
  while (!existsSync(portFile) || !readFileSync(portFile, "utf8").includes("\n")) {
    if (child.exitCode !== null || Date.now() > deadline) throw new Error("Chrome did not start; close it if it is updating, or set CHROME_PATH to another Chrome.");
    await new Promise((r) => setTimeout(r, 60));
  }
  const [port, path] = readFileSync(portFile, "utf8").trim().split("\n");
  const socket = await connect(`ws://127.0.0.1:${port}${path}`);

  let nextId = 1;
  const waiting = new Map();
  const listeners = new Set();
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (!message.id) {
      listeners.forEach((listen) => listen(message));
      return;
    }
    const call = waiting.get(message.id);
    if (!call) return;
    waiting.delete(message.id);
    clearTimeout(call.timer);
    if (message.error) call.fail(new Error(`${call.method}: ${message.error.message}`));
    else call.done(message.result);
  });
  const send = (method, params = {}, sessionId = undefined) =>
    new Promise((done, fail) => {
      const id = nextId++;
      const timer = setTimeout(() => fail(new Error(`${method} did not answer within ${CALL_MS / 1000} s`)), CALL_MS);
      waiting.set(id, { done, fail, method, timer });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });

  /** A page of a given screen: { width, height, scale, touch }. Collects errors and network requests. */
  const openPage = async (file, { width, height, scale = 1, touch = false, quiet = false, before = "" }, url = pathToFileURL(file).href) => {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    const problems = [];
    const requests = [];
    let loaded = () => {};
    const ready = new Promise((r) => { loaded = r; });
    const listen = (message) => {
      if (message.sessionId !== sessionId) return;
      const { method, params } = message;
      if (method === "Page.loadEventFired") loaded();
      if (method === "Runtime.exceptionThrown") problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      if (method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(params.type)) problems.push(`console.${params.type}: ${params.args.map((a) => a.value ?? a.description ?? "").join(" ")}`);
      if (method === "Log.entryAdded" && ["error", "warning"].includes(params.entry.level)) problems.push(`${params.entry.level}: ${params.entry.text}`);
      if (method === "Network.requestWillBeSent" && !/^(data|blob|about):/.test(params.request.url)) requests.push(params.request.url);
    };
    listeners.add(listen);
    await Promise.all([call("Page.enable"), call("Runtime.enable"), call("Log.enable"), call("Network.enable")]);
    const setSize = (size) => call("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: size.scale ?? 1, mobile: Boolean(size.touch) });
    await setSize({ width, height, scale, touch });
    if (touch) await call("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 3 });
    await call("Emulation.setFocusEmulationEnabled", { enabled: true });
    const run = async (expression) => {
      const { result, exceptionDetails } = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    // Set before any script runs, so no real time passes before a recording takes over the clock.
    if (quiet) await call("Page.addScriptToEvaluateOnNewDocument", { source: "window.__MANUAL__ = true;" });
    if (before) await call("Page.addScriptToEvaluateOnNewDocument", { source: before });
    await call("Page.navigate", { url });
    await ready;
    await run("document.fonts.ready.then(() => true)");
    return {
      call, run, problems, requests,
      resize: async (size) => {
        await setSize(size);
        await run("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))"); // the canvas follows a frame later
      },
      wait: (ms) => new Promise((r) => setTimeout(r, ms)),
      shot: async ({ format = "png", quality } = {}) => Buffer.from((await call("Page.captureScreenshot", { format, quality, optimizeForSpeed: true, captureBeyondViewport: false })).data, "base64"),
      key: async (code, holdMs = 40) => {
        const key = code === "Space" ? " " : code;
        await call("Input.dispatchKeyEvent", { type: "keyDown", code, key, windowsVirtualKeyCode: code === "Space" ? 32 : 0 });
        await new Promise((r) => setTimeout(r, holdMs));
        await call("Input.dispatchKeyEvent", { type: "keyUp", code, key });
      },
      tap: async (x, y, holdMs = 40) => {
        await call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        await new Promise((r) => setTimeout(r, holdMs));
        await call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      },
      drag: async (from, to, steps = 8) => {
        await call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
        for (let i = 1; i <= steps; i += 1) await call("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }] });
        await call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      },
      close: async () => {
        listeners.delete(listen);
        await send("Target.closeTarget", { targetId });
      },
    };
  };

  const close = async () => {
    const gone = new Promise((r) => child.once("exit", r));
    const stuck = setTimeout(() => child.kill("SIGKILL"), CLOSE_MS);
    socket.send(JSON.stringify({ id: nextId++, method: "Browser.close" }));
    await gone;
    clearTimeout(stuck);
    // Chrome's helpers may still write for a moment. A leftover folder must not fail finished work.
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch((error) => console.warn(`could not delete the temporary folder ${profile}: ${error.code}`));
  };
  return { openPage, close };
};
