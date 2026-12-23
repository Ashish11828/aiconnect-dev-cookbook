// Serves the AI Connect Dev Cookbook UI, recipe API, live MCP activity SSE stream,
// SEP-2127 discovery metadata, and a stateless Streamable HTTP MCP server at /api/mcp.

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

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

function requestOrigin(request, fallbackPort) {
  const protoHeader = request.headers['x-forwarded-proto'];
  const proto = typeof protoHeader === 'string' && protoHeader.split(',')[0].trim() === 'https' ? 'https' : 'http';
  const host = request.headers.host ?? `localhost:${fallbackPort}`;
  return `${proto}://${host}`;
}

function sendJson(response, payload, contentType = 'application/json; charset=utf-8', status = 200) {
  response
    .writeHead(status, { ...SECURITY_HEADERS, 'content-type': contentType, 'cache-control': 'no-store' })
    .end(JSON.stringify(payload, null, 2));
}

function serverCard(origin) {
  return {
    name: 'aiconnect-dev-cookbook',
    title: 'AI Connect Dev Cookbook',
    description: 'Search curated AI Connect & MCP recipes and retrieve runnable code snippets.',
    remotes: [{ type: 'streamable-http', url: `${origin}/api/mcp` }],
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
    });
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
    request.on('close', cleanup);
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
    response.writeHead(200, { ...SECURITY_HEADERS, 'content-type': 'text/html; charset=utf-8' });
    response.end(request.method === 'HEAD' ? undefined : html);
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
    } else if (url.pathname === '/healthz' && (request.method === 'GET' || request.method === 'HEAD')) {
      response.writeHead(200, { ...SECURITY_HEADERS, 'content-type': 'application/json; charset=utf-8' });
      response.end(request.method === 'HEAD' ? undefined : JSON.stringify({ ok: true }));
      return;
    } else if (url.pathname === '/api/recipes' && request.method === 'GET') {
      sendJson(response, { categories: CATEGORIES, recipes: RECIPES, tools: TOOL_DEFINITIONS });
      return;
    } else if (url.pathname === '/api/mcp-log' && request.method === 'GET') {
      handleMcpLog(request, response);
      return;
    } else if (url.pathname === '/.well-known/mcp-server-card.json' && request.method === 'GET') {
      sendJson(response, serverCard(origin), 'application/mcp-server-card+json; charset=utf-8');
      return;
    } else if (url.pathname === '/.well-known/ai-catalog.json' && request.method === 'GET') {
      sendJson(
        response,
        {
          entries: [
            { type: 'application/mcp-server-card+json', url: `${origin}/.well-known/mcp-server-card.json` },
          ],
        },
        'application/ai-catalog+json; charset=utf-8',
      );
      return;
    } else if (url.pathname === '/.well-known/tensorpass-site.txt' && request.method === 'GET') {
      if (!siteKey.trim()) {
        response.writeHead(404, SECURITY_HEADERS).end('Not configured\n');
        return;
      }
      response
        .writeHead(200, { ...SECURITY_HEADERS, 'content-type': 'text/plain; charset=utf-8' })
        .end(`tensorpass-key=${siteKey.trim()}\n`);
      return;
    } else if (
      (request.method === 'GET' || request.method === 'HEAD')
      && (url.pathname === '/' || url.pathname === '/index.html')
    ) {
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
