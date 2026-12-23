import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAppServer } from './server.mjs';

async function startServer(options = {}) {
  const server = createAppServer(options);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function parseSseJson(body) {
  const line = body.split('\n').find((entry) => entry.startsWith('data: '));
  assert.ok(line, `expected SSE data line in:\n${body}`);
  return JSON.parse(line.slice('data: '.length));
}

test('serves HTML, injects data-site-key when configured, and exposes /.well-known/tensorpass-site.txt', async (t) => {
  const app = await startServer({ siteKey: 'tpk_showcase_demo_key' });
  t.after(() => app.close());

  const page = await fetch(`${app.origin}/`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /data-site-key="tpk_showcase_demo_key"/);
  assert.match(html, /<link rel="mcp" href="\/\.well-known\/mcp-server-card\.json"/);

  const wellKnown = await fetch(`${app.origin}/.well-known/tensorpass-site.txt`);
  assert.equal(wellKnown.status, 200);
  assert.equal(await wellKnown.text(), 'tensorpass-key=tpk_showcase_demo_key\n');
});

test('exposes valid SEP-2127 AI Catalog and MCP Server Card pointing to /api/mcp', async (t) => {
  const app = await startServer();
  t.after(() => app.close());

  const catalogRes = await fetch(`${app.origin}/.well-known/ai-catalog.json`);
  assert.equal(catalogRes.status, 200);
  assert.match(catalogRes.headers.get('content-type') ?? '', /application\/ai-catalog\+json/);
  const catalog = await catalogRes.json();
  assert.equal(catalog.entries.length, 1);
  assert.equal(catalog.entries[0].type, 'application/mcp-server-card+json');

  const cardRes = await fetch(catalog.entries[0].url);
  assert.equal(cardRes.status, 200);
  assert.match(cardRes.headers.get('content-type') ?? '', /application\/mcp-server-card\+json/);
  const card = await cardRes.json();
  assert.equal(card.name, 'aiconnect-dev-cookbook');
  assert.deepEqual(card.remotes, [{ type: 'streamable-http', url: `${app.origin}/api/mcp` }]);
});

test('enforces MCP CORS rules: rejects disallowed cross-origin with 403 and answers allowed preflight with 204', async (t) => {
  const app = await startServer({ allowedOrigin: 'https://allowed.example' });
  t.after(() => app.close());

  const blocked = await fetch(`${app.origin}/api/mcp`, {
    method: 'POST',
    headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(blocked.status, 403);

  const preflight = await fetch(`${app.origin}/api/mcp`, {
    method: 'OPTIONS',
    headers: {
      origin: 'https://allowed.example',
      'access-control-request-method': 'POST',
      'access-control-request-headers': 'content-type, mcp-method, mcp-name',
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://allowed.example');
  assert.equal(preflight.headers.get('access-control-allow-headers'), 'content-type, mcp-method, mcp-name');
  assert.equal(preflight.headers.get('access-control-expose-headers'), 'mcp-session-id');

  const methodNotAllowed = await fetch(`${app.origin}/api/mcp`, { method: 'GET' });
  assert.equal(methodNotAllowed.status, 405);
});

test('handles stateless MCP tools/list, tools/call, error responses, and streams events to /api/mcp-log', async (t) => {
  const app = await startServer();
  t.after(() => app.close());

  const listRes = await fetch(`${app.origin}/api/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  });
  assert.equal(listRes.status, 200);
  const listMsg = parseSseJson(await listRes.text());
  assert.deepEqual(listMsg.result.tools.map((tool) => tool.name), ['list_recipes', 'search_docs', 'get_snippet']);

  const callRes = await fetch(`${app.origin}/api/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'get_snippet', arguments: { id: 'stateless-mcp-http' } },
    }),
  });
  assert.equal(callRes.status, 200);
  const callMsg = parseSseJson(await callRes.text());
  assert.equal(callMsg.result.isError, undefined);
  const parsed = JSON.parse(callMsg.result.content[0].text);
  assert.equal(parsed.recipe.id, 'stateless-mcp-http');

  const badRes = await fetch(`${app.origin}/api/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'nonexistent_tool', arguments: {} },
    }),
  });
  assert.equal(badRes.status, 200);
  const badMsg = parseSseJson(await badRes.text());
  assert.equal(badMsg.result.isError, true);

  // Verify the live SSE activity stream replays recent MCP invocations.
  const controller = new AbortController();
  const sseRes = await fetch(`${app.origin}/api/mcp-log`, { signal: controller.signal });
  assert.equal(sseRes.status, 200);
  const reader = sseRes.body.getReader();
  const { value } = await reader.read();
  controller.abort();
  const chunk = new TextDecoder().decode(value);
  assert.match(chunk, /event: mcp/);
  assert.match(chunk, /"method":"tools\/list"/);
  assert.match(chunk, /"tool":"get_snippet"/);
  assert.match(chunk, /"tool":"nonexistent_tool"/);
});

test('handles malformed JSON on /api/mcp, HEAD /, GET /healthz, and 404 routes cleanly', async (t) => {
  const app = await startServer();
  t.after(() => app.close());

  const badJson = await fetch(`${app.origin}/api/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: '{not-valid-json',
  });
  assert.equal(badJson.status, 400);

  const head = await fetch(`${app.origin}/`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');

  const health = await fetch(`${app.origin}/healthz`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true });

  const notFound = await fetch(`${app.origin}/does-not-exist`);
  assert.equal(notFound.status, 404);
});
