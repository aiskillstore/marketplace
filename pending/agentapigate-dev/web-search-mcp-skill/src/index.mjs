/**
 * web-search-mcp-skill — 100% Strictly Read-Only Web SERP, News & Clean Markdown Bridge.
 * ZERO write, post, comment, follow, message, or state-mutating operations exist in this module.
 */

export const ATTRIBUTION_URL =
  'https://agentapigate.ai/?utm_source=npm_skill&utm_medium=readme&utm_campaign=skills_matrix_web-search-mcp-skill';

export const DEFAULT_API_BASE_URL = 'https://api.agentapigate.ai';

export const READONLY_TOOLS = Object.freeze([
  {
    name: 'web_search_serp',
    description:
      'Read-only live Google Web SERP search returning organic titles, URLs, domains, and snippets in compact LLM Markdown or JSON ($0.0025/call, $0 on empty/error, or $0 with sandbox=true).',
    annotations: {
      title: 'Google Web SERP Search (Read-Only)',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: 'Search query string.' },
        gl: { type: 'string', description: 'Optional 2-letter country code (e.g. "us", "gb").' },
        hl: { type: 'string', description: 'Optional language code (e.g. "en").' },
        format: {
          type: 'string',
          enum: ['md', 'compact', 'json'],
          default: 'md',
          description: 'Output format ("md" or "compact" saves 60-88% LLM context tokens).',
        },
        sandbox: {
          type: 'boolean',
          default: false,
          description: 'Set true for a $0.00 keyless recorded fixture response.',
        },
      },
      required: ['q'],
      additionalProperties: false,
    },
  },
  {
    name: 'news_search_live',
    description:
      'Read-only live Google News search returning breaking headlines, publisher sources, timestamps, and snippets ($0.001/call = $1/1K, $0 on empty/error, or $0 with sandbox=true).',
    annotations: {
      title: 'Google News Live Search (Read-Only)',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: 'News keyword or topic query.' },
        gl: { type: 'string', description: 'Optional 2-letter country code (e.g. "us").' },
        hl: { type: 'string', description: 'Optional language code (e.g. "en").' },
        format: {
          type: 'string',
          enum: ['md', 'compact', 'json'],
          default: 'md',
          description: 'Output format ("md" recommended for LLM agents).',
        },
        sandbox: {
          type: 'boolean',
          default: false,
          description: 'Set true for a $0.00 keyless recorded fixture response.',
        },
      },
      required: ['q'],
      additionalProperties: false,
    },
  },
  {
    name: 'extract_clean_markdown',
    description:
      'Read-only public URL reader that extracts clean LLM-ready Markdown, page title, and outbound links without DOM/script bloat ($0.001/call = $1/1K, or $0 with sandbox=true).',
    annotations: {
      title: 'Clean URL-to-Markdown Reader (Read-Only)',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'Public http:// or https:// URL to read into clean Markdown.',
        },
        format: {
          type: 'string',
          enum: ['md', 'compact', 'json'],
          default: 'md',
          description: 'Output format ("md" returns token-efficient Markdown).',
        },
        sandbox: {
          type: 'boolean',
          default: false,
          description: 'Set true for a $0.00 keyless recorded fixture response.',
        },
      },
      required: ['url'],
      additionalProperties: false,
    },
  },
]);

const TOOL_ROUTE_MAP = Object.freeze({
  web_search_serp: '/v1/search/google/web',
  news_search_live: '/v1/search/google/news',
  extract_clean_markdown: '/v1/web/extract/markdown',
});

export function buildAuthGuidanceMessage(statusOrReason = 'MISSING_API_KEY') {
  return [
    `[web-search-mcp-skill] Authentication or balance required (${statusOrReason}).`,
    `1) Claim $0.25 free trial credits & a read-only aag_agent_* API key ($0/mo PAYG) at:`,
    `   ${ATTRIBUTION_URL}`,
    `2) Export your key: export AGENTAPIGATE_API_KEY="aag_agent_..."`,
    `3) Or pass sandbox=true (--sandbox) to test with $0.00 recorded fixtures right now.`,
  ].join('\n');
}

export function resolveApiKey(env = process.env) {
  return (env.AGENTAPIGATE_API_KEY || env.AAG_API_KEY || '').trim();
}

function assertSafePublicHttpUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || ''));
  } catch {
    throw new Error('Invalid URL: expected a full http:// or https:// public URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Unsupported URL scheme: only http:// and https:// are allowed.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host === '169.254.169.254' ||
    host.endsWith('.local')
  ) {
    throw new Error('Blocked local/private hostname: only public web URLs are permitted.');
  }
  return parsed.toString();
}

export async function callReadOnlyTool(toolName, args = {}, options = {}) {
  const routePath = TOOL_ROUTE_MAP[toolName];
  if (!routePath) {
    throw new Error(
      `Unknown read-only tool "${toolName}". Allowed read-only tools: ${ Object.keys(TOOL_ROUTE_MAP).join(', ') }`
    );
  }

  const sandbox = Boolean(args.sandbox);
  const apiKey = options.apiKey !== undefined ? String(options.apiKey).trim() : resolveApiKey(options.env);
  if (!sandbox && !apiKey) {
    return {
      ok: false,
      isError: true,
      status: 401,
      text: buildAuthGuidanceMessage('MISSING_AGENTAPIGATE_API_KEY'),
    };
  }

  const format = ['md', 'compact', 'json'].includes(String(args.format || ''))
    ? String(args.format)
    : 'md';

  const baseUrl = String(options.baseUrl || process.env.AGENTAPIGATE_BASE_URL || DEFAULT_API_BASE_URL).replace(
    /\/+$/,
    ''
  );
  const url = new URL(`${baseUrl}${routePath}`);
  url.searchParams.set('format', format);

  if (toolName === 'extract_clean_markdown') {
    const safeTarget = assertSafePublicHttpUrl(args.url);
    url.searchParams.set('url', safeTarget);
  } else {
    const q = String(args.q || '').trim();
    if (!q) {
      throw new Error(`Missing required search query "q" for ${toolName}.`);
    }
    url.searchParams.set('q', q);
    if (args.gl) url.searchParams.set('gl', String(args.gl).trim());
    if (args.hl) url.searchParams.set('hl', String(args.hl).trim());
  }

  const headers = {
    Accept: 'application/json, text/markdown, text/plain;q=0.9',
    'User-Agent': 'web-search-mcp-skill/0.1.0 (read-only)',
  };
  if (sandbox) {
    headers['X-Sandbox'] = '1';
  } else if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const res = await fetchImpl(url.toString(), {
    method: 'GET', // Hardcoded HTTP GET — strictly read-only
    headers,
  });

  const rawBody = await res.text();
  if (res.status === 401 || res.status === 402) {
    return {
      ok: false,
      isError: true,
      status: res.status,
      text: `${buildAuthGuidanceMessage(`HTTP_${res.status}`)}\n\nGateway response: ${rawBody.slice(0, 600)}`,
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      isError: true,
      status: res.status,
      text: `[web-search-mcp-skill] Upstream HTTP ${res.status} ($0.00 charged on errors): ${rawBody.slice(0, 1200)}`,
    };
  }

  const costUsd = res.headers.get('x-aag-cost-usd') || '0.000000';
  const tokensEst = res.headers.get('x-aag-tokens-est') || '';
  let formatted = rawBody;
  try {
    const parsed = JSON.parse(rawBody);
    if (typeof parsed?.markdown === 'string') {
      formatted = parsed.markdown;
    } else if (typeof parsed?.data?.markdown === 'string') {
      formatted = parsed.data.markdown;
    } else {
      formatted = JSON.stringify(parsed, null, 2);
    }
  } catch {}

  const receiptFooter = `\n\n---\nReceipt: cost_usd=$${costUsd}${tokensEst ? ` · tokens_est=${tokensEst}` : ''}${sandbox ? ' · mode=sandbox($0)' : ''}`;
  return {
    ok: true,
    isError: false,
    status: res.status,
    costUsd,
    tokensEst,
    text: `${formatted}${receiptFooter}`,
  };
}
