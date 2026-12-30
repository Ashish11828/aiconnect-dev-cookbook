import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AI_CATALOG_PATH, CONTENT_SECURITY_POLICY, createAppServer, requestOrigin, SERVER_CARD_PATH } from './server.mjs';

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

test('serves HTML with strict CSP (no unsafe-inline script-src), /app.js, site key, and well-known verification', async (t) => {
  const app = await startServer({ siteKey: 'tpk_showcase_demo_key' });
  t.after(() => app.close());

  const page = await fetch(`${app.origin}/`);
  assert.equal(page.status, 200);
  const csp = page.headers.get('content-security-policy');
  assert.equal(csp, CONTENT_SECURITY_POLICY);
  const scriptSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src '));
  assert.ok(scriptSrc, 'CSP should define script-src');
  assert.doesNotMatch(scriptSrc, /'unsafe-inline'/);
  assert.match(scriptSrc, /https:\/\/cdn\.jsdelivr\.net/);
  assert.match(csp, /style-src 'self' 'unsafe-inline'/);
  assert.match(csp, /img-src 'self' data:/);
  assert.match(csp, /ws:\/\/127\.0\.0\.1:47760/);
  assert.match(csp, /ws:\/\/127\.0\.0\.1:47769/);

  const html = await page.text();
  assert.match(html, /data-site-key="tpk_showcase_demo_key"/);
  assert.match(html, /<link rel="mcp" href="\/\.well-known\/mcp-server-card\.json"/);
  assert.match(html, /<script src="\/app\.js" defer><\/script>/);

  const scriptRes = await fetch(`${app.origin}/app.js`);
  assert.equal(scriptRes.status, 200);
  assert.match(scriptRes.headers.get('content-type') ?? '', /javascript/);

  const scriptHead = await fetch(`${app.origin}/app.js`, { method: 'HEAD' });
  assert.equal(scriptHead.status, 200);
  assert.equal(await scriptHead.text(), '');

  const wellKnown = await fetch(`${app.origin}/.well-known/tensorpass-site.txt`);
  assert.equal(wellKnown.status, 200);
  assert.equal(await wellKnown.text(), 'tensorpass-key=tpk_showcase_demo_key\n');
});

test('exposes SEP-2127 Final AI Catalog and MCP Server Card with HEAD and 405 support', async (t) => {
  const app = await startServer();
  t.after(() => app.close());

  const catalogRes = await fetch(`${app.origin}${AI_CATALOG_PATH}`);
  assert.equal(catalogRes.status, 200);
  assert.match(catalogRes.headers.get('content-type') ?? '', /application\/ai-catalog\+json/);
  const catalog = await catalogRes.json();
  assert.equal(catalog.specVersion, '1.0');
  assert.equal(catalog.entries.length, 1);
  assert.equal(catalog.entries[0].type, 'application/mcp-server-card+json');
  assert.equal(catalog.entries[0].url, SERVER_CARD_PATH);
  assert.match(catalog.entries[0].identifier, /^urn:/);

  const cardUrl = new URL(catalog.entries[0].url, app.origin).href;
  const cardRes = await fetch(cardUrl);
  assert.equal(cardRes.status, 200);
  assert.match(cardRes.headers.get('content-type') ?? '', /application\/mcp-server-card\+json/);
  const card = await cardRes.json();
  assert.equal(card.$schema, 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json');
  assert.equal(card.name, 'aiconnect-dev-cookbook');
  assert.equal(card.version, '1.0.0');
  assert.deepEqual(card.remotes, [{ type: 'streamable-http', url: `${app.origin}/api/mcp` }]);

  const cardHead = await fetch(cardUrl, { method: 'HEAD' });
  assert.equal(cardHead.status, 200);
  assert.equal(await cardHead.text(), '');

  const cardPost = await fetch(cardUrl, { method: 'POST' });
  assert.equal(cardPost.status, 405);
  assert.equal(cardPost.headers.get('allow'), 'GET, HEAD');

  const catalogPost = await fetch(`${app.origin}${AI_CATALOG_PATH}`, { method: 'POST' });
  assert.equal(catalogPost.status, 405);
  assert.equal(catalogPost.headers.get('allow'), 'GET, HEAD');
});

test('requestOrigin sanitizes malformed Host and X-Forwarded-Proto headers', () => {
  assert.equal(
    requestOrigin({ headers: { host: 'evil.example/path', 'x-forwarded-proto': 'https' } }, 7108),
    'http://localhost:7108',
  );
  assert.equal(
    requestOrigin({ headers: { host: 'user:pass@docs.example' } }, 7108),
    'http://localhost:7108',
  );
  assert.equal(
    requestOrigin({ headers: { host: 'docs.example', 'x-forwarded-proto': 'https, http' } }, 7108),
    'https://docs.example',
  );
  assert.equal(
    requestOrigin({ headers: { host: 'docs.example', 'x-forwarded-proto': 'javascript' } }, 7108),
    'http://docs.example',
  );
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

  // Verify the live SSE activity stream flushes immediately, replays history, and streams new events live.
  const controller = new AbortController();
  const sseRes = await fetch(`${app.origin}/api/mcp-log`, { signal: controller.signal });
  assert.equal(sseRes.status, 200);
  assert.equal(sseRes.headers.get('x-accel-buffering'), 'no');
  const reader = sseRes.body.getReader();
  const decoder = new TextDecoder();
  let streamText = '';
  const readUntil = async (needle) => {
    while (!streamText.includes(needle)) {
      const { done, value } = await reader.read();
      assert.equal(done, false, `SSE stream ended before receiving ${needle}`);
      streamText += decoder.decode(value, { stream: true });
    }
  };
  await readUntil(': connected');
  await readUntil('"tool":"nonexistent_tool"');
  assert.match(streamText, /event: mcp/);
  assert.match(streamText, /"method":"tools\/list"/);
  assert.match(streamText, /"tool":"get_snippet"/);

  const liveRes = await fetch(`${app.origin}/api/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'get_snippet', arguments: { id: 'csp-headers' } },
    }),
  });
  assert.equal(liveRes.status, 200);
  await readUntil('"id":"csp-headers"');
  controller.abort();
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
