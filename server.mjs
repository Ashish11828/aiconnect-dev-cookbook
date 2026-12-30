// Serves the AI Connect Dev Cookbook UI, static client script, recipe API, live MCP activity SSE stream,
// SEP-2127 discovery metadata, Content-Security-Policy headers, and a stateless Streamable HTTP MCP server.

import { EventEmitter } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { prepareMcp } from './cors.mjs';
import { CATEGORIES, getSnippet, listRecipes, RECIPES, searchDocs, TOOL_DEFINITIONS } from './docs.mjs';

const DEFAULT_PORT = Number(process.env.PORT ?? 7108);
const MAX_ACTIVITY_HISTORY = 25;

export const SERVER_CARD_PATH = '/.well-known/mcp-server-card.json';
export const AI_CATALOG_PATH = '/.well-known/ai-catalog.json';
const SERVER_CARD_TYPE = 'application/mcp-server-card+json';
const AI_CATALOG_TYPE = 'application/ai-catalog+json';
const SERVER_CARD_SCHEMA = 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json';

// Matches @tensorpass/aiconnect 0.1.30 README CSP guidance, including Android loopback ports 47760-47769.
const LOCAL_CONNECT_SOURCES = Array.from({ length: 10 }, (_, i) => `ws://127.0.0.1:${47760 + i}`);
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  `connect-src 'self' https://openrouter.ai https://plan.tensorpass.app ${LOCAL_CONNECT_SOURCES.join(' ')}`,
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
].join('; ');

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

function forwardedProto(request) {
  const header = request.headers?.['x-forwarded-proto'];
  if (typeof header !== 'string') {
    return null;
  }
  const first = header.split(',')[0].trim().toLowerCase();
  return first === 'https' || first === 'http' ? first : null;
}

// Validates Host and X-Forwarded-Proto so malformed headers fall back safely to localhost.
export function requestOrigin(request, fallbackPort = DEFAULT_PORT) {
  const scheme = request.socket?.encrypted || forwardedProto(request) === 'https' ? 'https' : 'http';
  const host = typeof request.headers?.host === 'string' ? request.headers.host.trim() : '';
  if (host && !/[\s/@?#\\]/.test(host)) {
    try {
      const parsed = new URL(`${scheme}://${host}`);
      if (
        parsed.origin !== 'null'
        && parsed.hostname
        && !parsed.username
        && !parsed.password
        && parsed.pathname === '/'
        && !parsed.search
        && !parsed.hash
      ) {
        return parsed.origin;
      }
    } catch {
      // Fall through to the local fallback below.
    }
  }
  return `http://localhost:${fallbackPort}`;
}

function sendJson(request, response, payload, contentType = 'application/json; charset=utf-8', status = 200) {
  const body = `${JSON.stringify(payload, null, 2)}\n`;
  response.writeHead(status, { ...SECURITY_HEADERS, 'content-type': contentType, 'cache-control': 'no-store' });
  response.end(request.method === 'HEAD' ? undefined : body);
}

function allowGetHead(request, response) {
  if (request.method === 'GET' || request.method === 'HEAD') {
    return true;
  }
  response.writeHead(405, { ...SECURITY_HEADERS, allow: 'GET, HEAD' }).end();
  return false;
}

function serverCard(origin) {
  return {
    $schema: SERVER_CARD_SCHEMA,
    name: 'aiconnect-dev-cookbook',
    title: 'AI Connect Dev Cookbook',
    version: '1.0.0',
    description: 'Search curated AI Connect & MCP recipes and retrieve runnable code snippets.',
    remotes: [{ type: 'streamable-http', url: new URL('/api/mcp', origin).href }],
  };
}

function aiCatalog() {
  return {
    specVersion: '1.0',
    entries: [
      {
        identifier: 'urn:air:aiconnect-dev-cookbook:mcp:docs',
        type: SERVER_CARD_TYPE,
        url: SERVER_CARD_PATH,
      },
    ],
  };
}

function escapeHtmlAttribute(value) {
  return value.replace(/[&"<>]/g, (ch) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[ch]);
}

function summarizeToolResult(name, result) {
  if ('error' in result) {
    return result.error;
  }
  if (name === 'get_snippet') {
    return `Returned snippet for ${result.recipe.id}`;
  }
  return `Matched ${result.recipes.length} recipe${result.recipes.length === 1 ? '' : 's'}`;
}

export function createAppServer({
  allowedOrigin = process.env.ALLOWED_ORIGIN ?? '',
  siteKey = process.env.TENSORPASS_SITE_KEY ?? '',
  port = DEFAULT_PORT,
} = {}) {
  const activity = new EventEmitter();
  activity.setMaxListeners(100);
  const recentActivity = [];
  let nextEventId = 1;

  function recordActivity(entry) {
    const event = { id: nextEventId++, at: new Date().toISOString(), ...entry };
    recentActivity.push(event);
    if (recentActivity.length > MAX_ACTIVITY_HISTORY) {
      recentActivity.shift();
    }
    activity.emit('event', event);
  }

  function createMcpServer() {
    const server = new Server({ name: 'aiconnect-dev-cookbook', version: '1.0.0' }, { capabilities: { tools: {} } });
    server.setRequestHandler(ListToolsRequestSchema, async () => {
      const started = performance.now();
      const durationMs = Number((performance.now() - started).toFixed(2));
      recordActivity({
        method: 'tools/list',
        tool: null,
        args: null,
        ok: true,
        summary: `Listed ${TOOL_DEFINITIONS.length} tools`,
        durationMs,
      });
      return { tools: TOOL_DEFINITIONS };
    });
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      const started = performance.now();
      const args = params.arguments ?? {};
      let result;
      if (params.name === 'list_recipes') {
        result = listRecipes(args);
      } else if (params.name === 'search_docs') {
        result = searchDocs(args);
      } else if (params.name === 'get_snippet') {
        result = getSnippet(args);
      } else {
        const message = `Unknown tool ${params.name}`;
        recordActivity({
          method: 'tools/call',
          tool: params.name,
          args,
          ok: false,
          summary: message,
          durationMs: Number((performance.now() - started).toFixed(2)),
        });
        return { isError: true, content: [{ type: 'text', text: message }] };
      }

      const durationMs = Number((performance.now() - started).toFixed(2));
      const ok = !('error' in result);
      recordActivity({
        method: 'tools/call',
        tool: params.name,
        args,
        ok,
        summary: summarizeToolResult(params.name, result),
        durationMs,
      });
      if (!ok) {
        return { isError: true, content: [{ type: 'text', text: result.error }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(result) }] };
    });
    return server;
  }

  async function handleMcp(request, response) {
    if (prepareMcp(request, response, allowedOrigin)) {
      return;
    }
    const mcpServer = createMcpServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    response.on('close', () => {
      void transport.close();
      void mcpServer.close();
    });
    await mcpServer.connect(transport);
    await transport.handleRequest(request, response);
  }

  function handleMcpLog(request, response) {
    response.writeHead(200, {
      ...SECURITY_HEADERS,
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    // Flush headers immediately even when no prior MCP events exist.
    response.write(': connected\n\n');
    const write = (event) => {
      response.write(`id: ${event.id}\nevent: mcp\ndata: ${JSON.stringify(event)}\n\n`);
    };
    for (const event of recentActivity) {
      write(event);
    }
    const heartbeat = setInterval(() => {
      response.write(': keep-alive\n\n');
    }, 25_000);
    heartbeat.unref();
    let closed = false;
    const cleanup = () => {
      if (closed) {
        return;
      }
      closed = true;
      clearInterval(heartbeat);
      activity.off('event', write);
    };
    activity.on('event', write);
    response.on('close', cleanup);
  }

  async function handlePage(request, response) {
    let html = await readFile(new URL('./index.html', import.meta.url), 'utf8');
    if (siteKey.trim()) {
      const escaped = escapeHtmlAttribute(siteKey.trim());
      html = html.replace(
        'data-aiconnect-script',
        () => `data-aiconnect-script data-site-key="${escaped}"`,
      );
    }
    response.writeHead(200, {
      ...SECURITY_HEADERS,
      'content-security-policy': CONTENT_SECURITY_POLICY,
      'content-type': 'text/html; charset=utf-8',
    });
    response.end(request.method === 'HEAD' ? undefined : html);
  }

  async function handleScript(request, response) {
    const script = await readFile(new URL('./app.js', import.meta.url), 'utf8');
    response.writeHead(200, {
      ...SECURITY_HEADERS,
      'content-type': 'text/javascript; charset=utf-8',
      'cache-control': 'no-cache',
    });
    response.end(request.method === 'HEAD' ? undefined : script);
  }

  const httpServer = createServer((request, response) => {
    const origin = requestOrigin(request, port);
    let url;
    try {
      url = new URL(request.url ?? '/', origin);
    } catch {
      response.writeHead(400, SECURITY_HEADERS).end('Bad Request\n');
      return;
    }
    let task;
    if (url.pathname === '/api/mcp') {
      task = handleMcp(request, response);
    } else if (url.pathname === '/healthz') {
      if (!allowGetHead(request, response)) {
        return;
      }
      sendJson(request, response, { ok: true });
      return;
    } else if (url.pathname === '/api/recipes') {
      if (!allowGetHead(request, response)) {
        return;
      }
      sendJson(request, response, { categories: CATEGORIES, recipes: RECIPES, tools: TOOL_DEFINITIONS });
      return;
    } else if (url.pathname === '/api/mcp-log' && request.method === 'GET') {
      handleMcpLog(request, response);
      return;
    } else if (url.pathname === SERVER_CARD_PATH) {
      if (!allowGetHead(request, response)) {
        return;
      }
      sendJson(request, response, serverCard(origin), `${SERVER_CARD_TYPE}; charset=utf-8`);
      return;
    } else if (url.pathname === AI_CATALOG_PATH) {
      if (!allowGetHead(request, response)) {
        return;
      }
      sendJson(request, response, aiCatalog(), `${AI_CATALOG_TYPE}; charset=utf-8`);
      return;
    } else if (url.pathname === '/.well-known/tensorpass-site.txt') {
      if (!allowGetHead(request, response)) {
        return;
      }
      if (!siteKey.trim()) {
        response.writeHead(404, SECURITY_HEADERS).end('Not configured\n');
        return;
      }
      response.writeHead(200, { ...SECURITY_HEADERS, 'content-type': 'text/plain; charset=utf-8' });
      response.end(request.method === 'HEAD' ? undefined : `tensorpass-key=${siteKey.trim()}\n`);
      return;
    } else if (url.pathname === '/app.js') {
      if (!allowGetHead(request, response)) {
        return;
      }
      task = handleScript(request, response);
    } else if (url.pathname === '/' || url.pathname === '/index.html') {
      if (!allowGetHead(request, response)) {
        return;
      }
      task = handlePage(request, response);
    } else {
      response.writeHead(404, SECURITY_HEADERS).end('Not found\n');
      return;
    }

    task.catch((error) => {
      console.error(error);
      if (!response.headersSent) {
        response.writeHead(500, SECURITY_HEADERS).end('Internal Server Error\n');
      }
    });
  });

  return httpServer;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createAppServer();
  server.listen(DEFAULT_PORT, () => {
    console.log(`AI Connect Dev Cookbook listening on http://localhost:${DEFAULT_PORT}`);
  });
}
