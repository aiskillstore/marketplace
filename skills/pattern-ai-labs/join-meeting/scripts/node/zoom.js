#!/usr/bin/env node
/**
 * Connect the user's Zoom account so the bot joins Zoom meetings on their behalf.
 *
 * Zero third-party deps (Node stdlib only).
 *
 * Zoom lets a bot in reliably when it joins on behalf of a connected person who is in
 * the meeting, signed in to the Zoom account they connected. If they leave, the bot
 * leaves too (it waits 5 minutes for them to come back). Connect once; every Zoom call
 * then uses the default connection unless the bridge names others (--zoom-connections)
 * or says the user won't attend (--zoom-join browser).
 *
 * Subcommands (each prints the JSON response to stdout; exit 1 on an error):
 *   connect                    -> a link for the user: open within 10 minutes (works once), approve on Zoom
 *   list                       -> connected Zoom accounts: zoom_name, connection_id, is_default, status
 *   default <connection_id>    -> make one the default
 *   disconnect <connection_id> -> disconnect one (also removes the app's access in Zoom)
 *
 * Reads the API key from AGENTCALL_API_KEY or ~/.agentcall/config.json, and the
 * API URL from AGENTCALL_API_URL, the config, or https://api.agentcall.dev.
 */

import https from 'https';
import http from 'http';
import { readFileSync, realpathSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';

const CONFIG_PATH = join(homedir(), '.agentcall', 'config.json');
const DEFAULT_API_URL = 'https://api.agentcall.dev';

// What the agent tells the user with the connect link.
export const SAY_TO_USER = "Open this link within 10 minutes and approve on Zoom. I'll then join Zoom meetings on your "
  + 'behalf; you need to be in the meeting, signed in to that Zoom account.';

// Short explanations for the errors the Zoom API returns.
const HINTS = {
  400: 'invalid request',
  401: 'API key not valid',
  404: 'no such active Zoom connection (see: zoom.js list)',
  429: 'too many connect links; try again later',
  503: 'Zoom connect is temporarily unavailable; try again in a few minutes',
};

const USAGE = 'usage: zoom.js connect | list | default <connection_id> | disconnect <connection_id>';

function config() {
  try { return JSON.parse(readFileSync(CONFIG_PATH, 'utf8')); } catch { return {}; }
}

function apiUrl() {
  return process.env.AGENTCALL_API_URL || config().api_url || DEFAULT_API_URL;
}

function apiKey() {
  return process.env.AGENTCALL_API_KEY || config().api_key || '';
}

// Send a request, resolve { status, body }. status 0 = network error.
function request(method, path) {
  return new Promise((resolve) => {
    const url = `${apiUrl()}${path}`;
    const lib = url.startsWith('http://') ? http : https;
    const headers = { Authorization: `Bearer ${apiKey()}` };
    if (method === 'POST' || method === 'PUT') headers['Content-Length'] = 0;
    const req = lib.request(url, { method, headers, timeout: 30000 }, (res) => {
      res.setEncoding('utf8'); // a letter can be split over two pieces
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        let parsed;
        try { parsed = JSON.parse(raw || 'null'); } catch { parsed = { error: raw.trim() }; }
        resolve({ status: res.statusCode || 0, body: parsed });
      });
    });
    req.on('error', (e) => resolve({ status: 0, body: { error: String(e) } }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, body: { error: 'timeout' } }); });
    req.end();
  });
}

function finish({ status, body }) {
  if (status >= 200 && status < 300) {
    process.stdout.write(JSON.stringify(body) + '\n');
    process.exit(0);
  }
  const message = (body && typeof body === 'object' ? body.error : String(body)) || HINTS[status] || 'request failed';
  const out = { event: 'error', status, message };
  if (HINTS[status]) out.hint = HINTS[status];
  process.stdout.write(JSON.stringify(out) + '\n');
  process.exit(1);
}

function usage(msg) {
  if (msg) process.stderr.write(`zoom.js: ${msg}\n`);
  process.stderr.write(USAGE + '\n');
  process.exit(2);
}

async function main() {
  const [cmd, id] = process.argv.slice(2);
  if (!['connect', 'list', 'default', 'disconnect'].includes(cmd)) usage();
  if (!apiKey()) {
    finish({ status: 0, body: { error: 'API key not found. Set AGENTCALL_API_KEY or save it to ~/.agentcall/config.json' } });
  }
  if (cmd === 'connect') {
    const res = await request('POST', '/v1/zoom/connect');
    if (res.status >= 200 && res.status < 300 && res.body && typeof res.body === 'object') res.body.say_to_user = SAY_TO_USER;
    finish(res);
  } else if (cmd === 'list') {
    finish(await request('GET', '/v1/zoom/connections'));
  } else {
    const cid = (id || '').trim();
    if (!cid) usage(`${cmd} needs a connection_id`);
    const path = `/v1/zoom/connections/${encodeURIComponent(cid)}`;
    finish(await request(cmd === 'default' ? 'PUT' : 'DELETE', cmd === 'default' ? `${path}/default` : path));
  }
}

// Run only when executed directly (tests import SAY_TO_USER).
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
