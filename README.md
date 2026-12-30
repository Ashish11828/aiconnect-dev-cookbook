# AI Connect Dev Cookbook

[![CI](https://github.com/Ashish11828/aiconnect-dev-cookbook/actions/workflows/ci.yml/badge.svg)](https://github.com/Ashish11828/aiconnect-dev-cookbook/actions/workflows/ci.yml)
[![Open in StackBlitz](https://developer.stackblitz.com/img/open_in_stackblitz.svg)](https://stackblitz.com/github/Ashish11828/aiconnect-dev-cookbook?file=index.html)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)

A zero-build-step developer cookbook and interactive docs assistant powered by **[AI Connect](https://github.com/tensorpass/aiconnect)** (`0.1.30`) Web Components, **strict Content-Security-Policy** headers, **SEP-2127 Final MCP Server Discovery**, a stateless **Streamable HTTP MCP server**, and a **Live MCP Activity Inspector**.

Visitors ask questions across **all 5 AI Connect modules** (`inline`, `search`, `panel`, `page`, and `popup`) using their own AI account (ChatGPT, Claude, Gemini, or OpenRouter via AI Wallet or TensorPass) — with zero provider API keys on the server — while the site serves 10 curated integration recipes and read-only tools at `/api/mcp`.

![AI Connect Dev Cookbook UI showing the inline assistant, strict CSP and SEP-2127 v1.0 badges, all 5 module switchers, 5-language RTL and theme toggles, 10 recipes, and Live MCP Log](docs/preview.png)

## Architecture

```mermaid
sequenceDiagram
    participant Visitor as Visitor Browser (AI Connect UI)
    participant Wallet as Visitor's AI Wallet / Web Account
    participant Server as Dev Cookbook Server (/api/mcp)
    participant Inspector as Live MCP Inspector (/api/mcp-log)
    Visitor->>Server: GET / (strict CSP) + /app.js
    Visitor->>Server: GET /.well-known/ai-catalog.json & Server Card (SEP-2127 v1.0)
    Visitor->>Wallet: Connect & send question
    Visitor->>Server: POST /api/mcp (tools/list)
    Server-->>Inspector: SSE event (tools/list, latency)
    Wallet-->>Visitor: Streamed tool call (search_docs / get_snippet)
    Visitor->>Server: POST /api/mcp (tools/call)
    Server-->>Inspector: SSE event (tool name, args, latency)
    Server-->>Visitor: Recipe JSON result
    Visitor->>Wallet: Final answer with recipe IDs & snippet
```

## Features

- **All 5 AI Connect modules**: Switch live between `<aiconnect-chat variant="inline">`, `<aiconnect-search>`, `<aiconnect-chat variant="panel">`, `<aiconnect-chat variant="page">`, and `<aiconnect-chat variant="popup">` backed by the same `/api/mcp` server.
- **Native `--aic-*` design tokens & 5-language RTL support**: Toggle `Auto / Light / Dark` via `data-aic-theme` and switch across AI Connect's 5 built-in locales (`EN`, `FR`, `AR`, `HE`, `ZH`), setting both `lang` and `dir` (`dir="rtl"` for Arabic and Hebrew).
- **Strict Content-Security-Policy (no `'unsafe-inline'` scripts)**: Client JS lives in `/app.js`, and responses send `script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval'`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data:`, and Android loopback ports `ws://127.0.0.1:47760`–`47769`.
- **10 verified `0.1.30` cookbook recipes**: Covers Web Components CDN embed, `aiconnect-loader.js` + `aiconnect-callback.js`, React 19 `AiConnectProvider` + `AiChatPopup`, stateless Streamable HTTP MCP, SEP-2127 Final discovery, MCP CORS headers, `site-key` CLI (`--no-browser`, `--gateway`), Content-Security-Policy, read-only tool annotations & approval modes, and `foreignAddresses: 'text'` guards.
- **Stateless Streamable HTTP MCP server (`/api/mcp`)**: Enforces MCP Origin/CORS rules (`403` for disallowed cross-origin browsers, `204` dynamic header preflight for `mcp-method`/`mcp-name`/`Mcp-Param-*`, `mcp-session-id` exposed) with 3 annotated read-only tools:
  - `list_recipes(category?)` — browse recipes (`frontend`, `backend`, `mcp`, `security`)
  - `search_docs(query, category?)` — multi-word keyword search across titles, summaries, tags, and code snippets
  - `get_snippet(id)` — retrieve the full runnable snippet for a recipe ID
- **Interactive MCP Tool Runner & Live SSE Inspector (`/api/mcp-log`)**: Run JSON-RPC 2.0 `tools/list` and `tools/call` requests directly from the browser with HTTP status + round-trip latency, copy endpoints/outputs, clear the log, and watch tool traffic stream live over SSE — works even without AI Wallet installed.
- **SEP-2127 Final MCP Discovery**: Serves `/.well-known/ai-catalog.json` (`specVersion: "1.0"`, `urn:` identifier), `/.well-known/mcp-server-card.json` (`$schema`, `version`), `<link rel="mcp">`, `HEAD` support, and `405` on disallowed methods, with sanitized `Host` / `X-Forwarded-Proto` handling.
- **Single-command site-key wiring**: Set `TENSORPASS_SITE_KEY=tpk_...` to inject `data-site-key` into `index.html` and serve `/.well-known/tensorpass-site.txt`.

## Run Locally

Requires Node.js 22 or later.

```bash
npm ci
npm audit --audit-level=high
npm test
npm start
```

Open http://localhost:7108.

## Verified Against AI Connect 0.1.30

- `npm audit --audit-level=high`: `0` vulnerabilities.
- `npm test`: `16/16` unit and integration tests passing (CORS, 10-recipe catalog & `AiChatPopup` export integrity, strict CSP without `'unsafe-inline'` in `script-src`, SEP-2127 Final schema & `HEAD`/`405`, malformed `Host` handling, MCP JSON-RPC, and live SSE event push).
- `discoverMcpServer()` interoperability (`@tensorpass/aiconnect` `0.1.30` on Node.js `v26.15.1`): discovered `/api/mcp` via both `<link rel="mcp">` (`found: "link"`) and `/.well-known/ai-catalog.json` (`found: "catalog"`).
- Browser check: verified all 5 modules, Arabic RTL (`dir="rtl"`, `lang="ar"`), Dark theme, recipe filters, `AiChatPopup` snippet, and MCP Tool Runner with zero JavaScript errors and zero CSP violations.

## Configuration

Copy `.env.example` or pass environment variables directly:

| Environment Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port (default: `7108`) |
| `TENSORPASS_SITE_KEY` | Optional public `tpk_...` site key (injected into `index.html` and served at `/.well-known/tensorpass-site.txt`) |
| `ALLOWED_ORIGIN` | Optional comma-separated list of external origins (or `*`) permitted to call `/api/mcp` cross-origin |

## Files

| File | Responsibility |
| --- | --- |
| `index.html` | Strict-CSP markup using `--aic-*` tokens, 5-module/locale/theme switchers, mobile-friendly touch targets, and Recipe/Inspector panels |
| `app.js` | External client logic for module switching (`lang` + `dir`), recipe explorer, live SEP-2127 v1.0 validator, MCP tool runner, and SSE log |
| `server.mjs` | HTTP server, CSP headers, hardened `requestOrigin`, stateless MCP endpoint, recipe API, SSE stream, `/healthz`, and SEP-2127 discovery routes |
| `docs.mjs` | 10 curated `0.1.30` recipes and annotated read-only MCP tool handlers |
| `cors.mjs` | MCP Streamable HTTP Origin validation (case-insensitive Host check) and CORS preflight handling |
| `cors.test.mjs` | Unit tests for Origin validation, uppercase Host headers, `sec-fetch-site`, dynamic preflight headers, and 403/204/405 enforcement |
| `docs.test.mjs` | Unit tests for the 10-recipe catalog, SDK export integrity (`AiChatPopup`), read-only annotations, and prototype-property edge cases |
| `server.test.mjs` | Integration tests for strict CSP, `/app.js`, SEP-2127 Final schema, `HEAD`/`405`, malformed `Host`, MCP JSON-RPC, CORS, and live SSE push |
| `.env.example` | Sample environment configuration for `PORT`, `TENSORPASS_SITE_KEY`, and `ALLOWED_ORIGIN` |
| `.github/workflows/ci.yml` | GitHub Actions workflow running `npm ci`, `npm audit --audit-level=high`, and `npm test` |
| `docs/preview.png` | Screenshot of the running cookbook UI |
| `LICENSE` | Apache License 2.0 |

## License

Licensed under the [Apache License 2.0](LICENSE).
