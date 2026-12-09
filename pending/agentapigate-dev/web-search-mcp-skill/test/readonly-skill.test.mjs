import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { handleMcpJsonRpcMessage } from '../bin/cli.mjs';
import { ATTRIBUTION_URL, READONLY_TOOLS, callReadOnlyTool } from '../src/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = path.resolve(__dirname, '..');

test('all exposed MCP tools are strictly read-only with zero write/post/follow capabilities', () => {
  assert.equal(READONLY_TOOLS.length, 3);
  for (const tool of READONLY_TOOLS) {
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.annotations.destructiveHint, false);
    assert.doesNotMatch(
      `${tool.name} ${tool.description}`,
      /\b(post|tweet|reply|comment|follow|unfollow|dm|delete|update|create|write|mutate)\b/i
    );
  }
});

test('README.md, SKILL.md, and package.json carry exact UTM attribution URL and valid SKILL.md frontmatter', () => {
  const expectedUtm =
    'https://agentapigate.ai/?utm_source=npm_skill&utm_medium=readme&utm_campaign=skills_matrix_web-search-mcp-skill';
  assert.equal(ATTRIBUTION_URL, expectedUtm);

  for (const rel of ['package.json', 'README.md', 'SKILL.md', 'src/index.mjs']) {
    const txt = fs.readFileSync(path.join(PKG_ROOT, rel), 'utf8');
    assert.ok(txt.includes(expectedUtm), `${rel} must contain exact UTM attribution URL`);
  }

  const skillMd = fs.readFileSync(path.join(PKG_ROOT, 'SKILL.md'), 'utf8');
  assert.match(skillMd, /^---\nname:\s*web-search-mcp-skill\ndescription:\s*.+\n---/);
});

test('missing API key and HTTP 401/402 return self-healing guidance with exact UTM attribution URL', async () => {
  const noKeyRes = await callReadOnlyTool('web_search_serp', { q: 'mcp tools' }, { apiKey: '' });
  assert.equal(noKeyRes.isError, true);
  assert.equal(noKeyRes.status, 401);
  assert.ok(noKeyRes.text.includes(ATTRIBUTION_URL));

  const mock402Fetch = async () =>
    new Response(JSON.stringify({ ok: false, error: { code: 'INSUFFICIENT_BALANCE' } }), {
      status: 402,
      headers: { 'content-type': 'application/json' },
    });
  const res402 = await callReadOnlyTool(
    'news_search_live',
    { q: 'ai agents' },
    { apiKey: 'aag_agent_expired', fetchImpl: mock402Fetch }
  );
  assert.equal(res402.isError, true);
  assert.equal(res402.status, 402);
  assert.ok(res402.text.includes(ATTRIBUTION_URL));
});

test('MCP JSON-RPC server handles initialize, tools/list, and sandbox tools/call cleanly', async () => {
  const initResp = await handleMcpJsonRpcMessage({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-03-26' },
  });
  assert.equal(initResp.result.serverInfo.name, 'web-search-mcp-skill');
  assert.ok(initResp.result.instructions.includes(ATTRIBUTION_URL));

  const listResp = await handleMcpJsonRpcMessage({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/list',
  });
  assert.equal(listResp.result.tools.length, 3);

  let capturedMethod = '';
  let capturedHeaders = {};
  const mock200Fetch = async (_url, init) => {
    capturedMethod = init.method;
    capturedHeaders = init.headers;
    return new Response(
      JSON.stringify({ ok: true, markdown: '# Top Result\n- https://modelcontextprotocol.io' }),
      {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'x-aag-cost-usd': '0.000000',
          'x-aag-tokens-est': '42',
        },
      }
    );
  };

  const callResp = await handleMcpJsonRpcMessage(
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'web_search_serp',
        arguments: { q: 'Model Context Protocol', sandbox: true },
      },
    },
    { fetchImpl: mock200Fetch, apiKey: '' }
  );
  assert.equal(capturedMethod, 'GET');
  assert.equal(capturedHeaders['X-Sandbox'], '1');
  assert.equal(callResp.result.isError, false);
  assert.match(callResp.result.content[0].text, /modelcontextprotocol\.io/);
});

test('extract_clean_markdown blocks private/localhost SSRF URLs locally before network dispatch', async () => {
  await assert.rejects(
    () =>
      callReadOnlyTool(
        'extract_clean_markdown',
        { url: 'http://127.0.0.1:8080/admin', sandbox: true },
        { apiKey: '' }
      ),
    /Blocked local\/private hostname/
  );
});
