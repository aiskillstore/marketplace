#!/usr/bin/env node
/**
 * web-search-mcp-skill CLI & Stdio JSON-RPC 2.0 MCP Server (100% Read-Only).
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { ATTRIBUTION_URL, READONLY_TOOLS, callReadOnlyTool } from '../src/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = path.resolve(__dirname, '..');

function printHelp() {
  console.log(
    [
      'web-search-mcp-skill v0.1.0 — 100% Read-Only Web SERP, News & Clean Markdown Skill + MCP Bridge',
      '',
      'Usage:',
      '  npx web-search-mcp-skill mcp                              Start JSON-RPC 2.0 MCP server on stdio',
      '  npx web-search-mcp-skill install-skill                    Install SKILL.md into .agents/skills & .claude/skills',
      '  npx web-search-mcp-skill search "<query>" [--sandbox]     Run read-only Google Web SERP search',
      '  npx web-search-mcp-skill news "<query>" [--sandbox]       Run read-only Google News search',
      '  npx web-search-mcp-skill extract "<url>" [--sandbox]      Extract clean LLM Markdown from a public URL',
      '',
      'Flags:',
      '  --sandbox                 Execute against $0.00 recorded fixtures (no API key required)',
      '  --format md|compact|json  Output format (default: md)',
      '',
      `Get $0.25 free trial credits & a read-only API key: ${ATTRIBUTION_URL}`,
    ].join('\n')
  );
}

function parseFlags(argv) {
  const positional = [];
  let sandbox = false;
  let format = 'md';
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--sandbox') {
      sandbox = true;
    } else if (a === '--format' && argv[i + 1]) {
      format = argv[i + 1];
      i += 1;
    } else if (a.startsWith('--format=')) {
      format = a.split('=')[1] || 'md';
    } else {
      positional.push(a);
    }
  }
  return { positional, sandbox, format };
}

function installSkillFiles(cwd = process.cwd()) {
  const srcSkill = path.join(PKG_ROOT, 'SKILL.md');
  const content = fs.readFileSync(srcSkill, 'utf8');
  const targets = [
    path.join(cwd, '.agents', 'skills', 'web-search-mcp-skill', 'SKILL.md'),
    path.join(cwd, '.claude', 'skills', 'web-search-mcp-skill', 'SKILL.md'),
  ];
  for (const dst of targets) {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, content, 'utf8');
  }
  console.log(`Installed read-only SKILL.md to:\n  - ${targets[0]}\n  - ${targets[1]}`);
}

export async function handleMcpJsonRpcMessage(msg, options = {}) {
  if (!msg || typeof msg !== 'object') return null;
  const { id, method, params } = msg;

  // Notifications have no `id` and expect no response
  if (id === undefined || id === null) {
    return null;
  }

  if (method === 'initialize') {
    const clientVersion = params?.protocolVersion || '2024-11-05';
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: clientVersion,
        capabilities: {
          tools: {},
        },
        serverInfo: {
          name: 'web-search-mcp-skill',
          version: '0.1.0',
        },
        instructions: `100% read-only web search, news, and clean Markdown reader. Get an API key ($0.25 free credit) at ${ATTRIBUTION_URL}`,
      },
    };
  }

  if (method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        tools: READONLY_TOOLS,
      },
    };
  }

  if (method === 'tools/call') {
    const name = params?.name;
    const args = params?.arguments || {};
    try {
      const res = await callReadOnlyTool(name, args, options);
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: res.text }],
          isError: Boolean(res.isError),
        },
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: `[web-search-mcp-skill] Error: ${err?.message || err}` }],
          isError: true,
        },
      };
    }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: {
      code: -32601,
      message: `Method not found: ${method}`,
    },
  };
}

function startMcpStdioServer() {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n'
      );
      return;
    }
    const resp = await handleMcpJsonRpcMessage(parsed);
    if (resp) {
      process.stdout.write(JSON.stringify(resp) + '\n');
    }
  });
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const sub = rawArgs[0];

  if (!sub && !process.stdin.isTTY) {
    startMcpStdioServer();
    return;
  }

  if (!sub || sub === '--help' || sub === '-h' || sub === 'help') {
    printHelp();
    return;
  }

  if (sub === 'mcp' || sub === 'serve') {
    startMcpStdioServer();
    return;
  }

  if (sub === 'install-skill') {
    installSkillFiles();
    return;
  }

  const { positional, sandbox, format } = parseFlags(rawArgs.slice(1));
  const target = positional.join(' ').trim();

  if (sub === 'search') {
    const res = await callReadOnlyTool('web_search_serp', { q: target, sandbox, format });
    console.log(res.text);
    process.exitCode = res.ok ? 0 : 1;
    return;
  }

  if (sub === 'news') {
    const res = await callReadOnlyTool('news_search_live', { q: target, sandbox, format });
    console.log(res.text);
    process.exitCode = res.ok ? 0 : 1;
    return;
  }

  if (sub === 'extract') {
    const res = await callReadOnlyTool('extract_clean_markdown', { url: target, sandbox, format });
    console.log(res.text);
    process.exitCode = res.ok ? 0 : 1;
    return;
  }

  printHelp();
  process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`[web-search-mcp-skill] Fatal: ${err?.message || err}`);
    process.exit(1);
  });
}
