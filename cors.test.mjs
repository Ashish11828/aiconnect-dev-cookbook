import assert from 'node:assert/strict';
import { test } from 'node:test';
import { corsHeaders, MCP_EXPOSE_HEADERS, originAllowed, prepareMcp } from './cors.mjs';

function mockResponse() {
  const headers = new Map();
  let status = null;
  let ended = false;
  return {
    headers,
    get status() { return status; },
    get ended() { return ended; },
    setHeader(name, value) { headers.set(name.toLowerCase(), value); },
    writeHead(code, extra = {}) {
      status = code;
      for (const [k, v] of Object.entries(extra)) {
        headers.set(k.toLowerCase(), v);
      }
      return { end() { ended = true; } };
    },
  };
}

test('originAllowed matches exact origins, comma-separated lists, and wildcards', () => {
  assert.equal(originAllowed('https://a.example', 'https://a.example, https://b.example'), true);
  assert.equal(originAllowed('https://c.example', 'https://a.example, https://b.example'), false);
  assert.equal(originAllowed('https://any.example', '*'), true);
  assert.equal(originAllowed('https://any.example', ''), false);
});

test('corsHeaders omits Vary for wildcard and echoes requested MCP headers', () => {
  const exact = corsHeaders({
    origin: 'https://site.example',
    allowed: 'https://site.example',
    requestedHeaders: 'content-type, mcp-method, mcp-name',
  });
  assert.equal(exact['Access-Control-Allow-Origin'], 'https://site.example');
  assert.equal(exact.Vary, 'Origin');
  assert.equal(exact['Access-Control-Allow-Headers'], 'content-type, mcp-method, mcp-name');
  assert.equal(exact['Access-Control-Expose-Headers'], MCP_EXPOSE_HEADERS);

  const wild = corsHeaders({ origin: 'https://site.example', allowed: '*', requestedHeaders: 'content-type' });
  assert.equal(wild['Access-Control-Allow-Origin'], '*');
  assert.equal('Vary' in wild, false);
});

test('prepareMcp permits same-origin POST, rejects foreign origin with 403, and handles OPTIONS/GET', () => {
  const sameRes = mockResponse();
  assert.equal(
    prepareMcp({ method: 'POST', headers: { host: 'localhost:7108', origin: 'http://localhost:7108' } }, sameRes, ''),
    false,
  );

  const foreignRes = mockResponse();
  assert.equal(
    prepareMcp({ method: 'POST', headers: { host: 'localhost:7108', origin: 'https://evil.example' } }, foreignRes, ''),
    true,
  );
  assert.equal(foreignRes.status, 403);

  const optionsRes = mockResponse();
  assert.equal(
    prepareMcp(
      { method: 'OPTIONS', headers: { host: 'localhost:7108', origin: 'https://ok.example' } },
      optionsRes,
      'https://ok.example',
    ),
    true,
  );
  assert.equal(optionsRes.status, 204);

  const getRes = mockResponse();
  assert.equal(prepareMcp({ method: 'GET', headers: { host: 'localhost:7108' } }, getRes, ''), true);
  assert.equal(getRes.status, 405);
});

test('prepareMcp handles uppercase Host headers, sec-fetch-site same-origin, and malformed Origin values', () => {
  const upperHostRes = mockResponse();
  assert.equal(
    prepareMcp({ method: 'POST', headers: { host: 'LocalHost:7108', origin: 'http://localhost:7108' } }, upperHostRes, ''),
    false,
  );

  const sameSiteRes = mockResponse();
  assert.equal(
    prepareMcp(
      { method: 'POST', headers: { host: 'proxy.internal', origin: 'https://public.example', 'sec-fetch-site': 'same-origin' } },
      sameSiteRes,
      '',
    ),
    false,
  );

  const badOriginRes = mockResponse();
  assert.equal(
    prepareMcp({ method: 'POST', headers: { host: 'localhost:7108', origin: 'not-a-valid-origin' } }, badOriginRes, ''),
    true,
  );
  assert.equal(badOriginRes.status, 403);
});
