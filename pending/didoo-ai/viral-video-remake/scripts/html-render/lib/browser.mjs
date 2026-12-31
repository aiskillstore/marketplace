// The Skill never downloads a browser; launch the host browser and report a
// missing one as an environment gap.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

const BROWSER_ENV = 'CHROME_PATH';

export function findBrowser() {
  if (!['darwin', 'linux', 'win32'].includes(process.platform)) {
    throw new Error(`Unsupported platform for HTML rendering: ${process.platform}`);
  }

  const configured = process.env[BROWSER_ENV];
  if (configured) {
    if (!existsSync(configured)) {
      throw new Error(`${BROWSER_ENV} does not point to an installed browser: ${configured}`);
    }
    return configured;
  }

  for (const candidate of browserCandidates()) {
    if (existsSync(candidate)) return candidate;
  }

  throw new Error(
    `No Chromium-based browser found. Use an installed Google Chrome, Chromium or Edge, or set ${BROWSER_ENV}.`,
  );
}

function browserCandidates() {
  if (process.platform === 'darwin') {
    return [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    ];
  }
  if (process.platform === 'win32') {
    const roots = [
      process.env.PROGRAMFILES,
      process.env['PROGRAMFILES(X86)'],
      process.env.LOCALAPPDATA,
    ].filter(Boolean);
    const relative = [
      'Google\\Chrome\\Application\\chrome.exe',
      'Chromium\\Application\\chrome.exe',
      'Microsoft\\Edge\\Application\\msedge.exe',
    ];
    return roots.flatMap((root) => relative.map((file) => join(root, file)));
  }

  return ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser']
    .flatMap((name) => pathCandidates(name));
}

function pathCandidates(name) {
  return (process.env.PATH ?? '').split(delimiter).filter(Boolean).map((dir) => join(dir, name));
}

export class CDP {
  constructor(url) {
    if (typeof WebSocket !== 'function') {
      throw new Error('This Skill needs a Node.js runtime with built-in WebSocket (Node 22.4 or newer).');
    }
    this.nextId = 0;
    this.pending = new Map();
    this.events = [];
    this.ws = new WebSocket(url);
    this.opened = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const text = typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString();
      this.#message(JSON.parse(text));
    });
    this.ws.addEventListener('close', () => {
      for (const pending of this.pending.values()) pending.reject(new Error('browser connection closed'));
      this.pending.clear();
    });
    this.ws.addEventListener('error', () => {
      for (const pending of this.pending.values()) pending.reject(new Error('browser connection error'));
      this.pending.clear();
    });
  }

  async send(method, params = {}, sessionId, timeoutMs = 60_000) {
    await this.opened;
    const id = ++this.nextId;
    const message = { id, method, params };
    if (sessionId) message.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.pending.delete(id)) return;
        reject(new Error(`${method} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (value) => { clearTimeout(timer); resolve(value); },
        reject: (error) => { clearTimeout(timer); reject(error); },
        method,
      });
      this.ws.send(JSON.stringify(message));
    });
  }

  on(method, handler) {
    this.events.push({ method, handler });
  }

  #message(message) {
    if (message.id) {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(`${pending.method}: ${message.error.message}`));
      else pending.resolve(message.result);
      return;
    }
    for (const event of this.events) {
      if (event.method === message.method) event.handler(message.params, message.sessionId);
    }
  }

  close() {
    this.ws.close();
  }
}

export async function launchBrowser({ width, height, browserPath }) {
  const profile = mkdtempSync(join(tmpdir(), 'didoo-html-render-'));
  const args = [
    '--headless=new',
    // Headless Chrome otherwise follows the host display profile; capture is sRGB.
    '--force-color-profile=srgb',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    // A dead proxy also stops child-target network paths the page-session block list misses.
    '--proxy-server=http://127.0.0.1:9',
    '--proxy-bypass-list=<-loopback>',
    '--hide-scrollbars',
    '--mute-audio',
    '--allow-file-access-from-files',
    `--window-size=${width},${height}`,
    'about:blank',
  ];
  const child = spawn(browserPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  let cdp;
  try {
    const endpoint = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`browser did not expose a DevTools endpoint: ${stderr.trim() || 'no output'}`));
      }, 30_000);
      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
        const match = /DevTools listening on (ws:\/\/\S+)/.exec(stderr);
        if (match) {
          clearTimeout(timer);
          resolve(match[1]);
        }
      });
      child.on('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.on('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`browser exited before opening DevTools (status ${code}): ${stderr.trim()}`));
      });
    });

    cdp = new CDP(endpoint);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });

    return {
      cdp,
      sessionId,
      async close() {
        try {
          await cdp.send('Browser.close');
        } catch {
          // A browser that is already gone has still served its purpose.
        }
        if (child.exitCode === null) {
          child.kill();
          await new Promise((resolve) => {
            const timer = setTimeout(resolve, 2000);
            child.once('exit', () => {
              clearTimeout(timer);
              resolve();
            });
          });
        }
        cdp.close();
        try {
          rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
        } catch {
          // The disposable browser profile is outside the product output.
        }
      },
    };
  } catch (error) {
    if (child.exitCode === null) child.kill();
    cdp?.close();
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // The launch already failed; the temporary profile is outside the product output.
    }
    throw error;
  }
}
