# AI Connect Dev Cookbook

[![Open in StackBlitz](https://developer.stackblitz.com/img/open_in_stackblitz.svg)](https://stackblitz.com/github/Ashish11828/aiconnect-dev-cookbook?file=index.html)

A zero-build-step developer cookbook and interactive docs assistant powered by **[AI Connect](https://github.com/tensorpass/aiconnect)** Web Components, **SEP-2127 MCP Server Discovery**, a stateless **Streamable HTTP MCP server**, and a **Live MCP Activity Inspector**.

Visitors ask questions in `<aiconnect-chat>` or `<aiconnect-search>` using their own AI account (ChatGPT, Claude, Gemini, Grok, or OpenRouter via AI Wallet or TensorPass) — with zero provider API keys on the server — while the site serves its recipes and read-only tools at `/api/mcp`.

## Architecture

```mermaid
sequenceDiagram
    participant Visitor as Visitor Browser (AI Connect UI)
    participant Wallet as Visitor's AI Wallet / Web Account
    participant Server as Dev Cookbook Server (/api/mcp)
    participant Inspector as Live MCP Inspector (/api/mcp-log)
    Visitor->>Server: GET /.well-known/ai-catalog.json & Server Card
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

- **Multi-module AI Connect playground**: Switch live between `<aiconnect-chat variant="inline">`, `<aiconnect-search>`, and `<aiconnect-chat variant="popup">` backed by the same `/api/mcp` server.
- **Native `--aic-*` design tokens & 5-language RTL support**: Toggle `Auto / Light / Dark` via `data-aic-theme` and switch across AI Connect's 5 built-in locales (`EN`, `FR`, `AR`, `HE`, `ZH`, with automatic `dir="rtl"` for Arabic and Hebrew).
- **Stateless Streamable HTTP MCP server (`/api/mcp`)** with MCP-compliant Origin/CORS enforcement (`403` for disallowed cross-origin requests, `204` dynamic header preflight, `mcp-session-id` exposed) and 3 annotated read-only tools:
  - `list_recipes(category?)` — browse recipes (`frontend`, `backend`, `mcp`, `security`)
  - `search_docs(query, category?)` — multi-word keyword search across titles, summaries, tags, and code snippets
  - `get_snippet(id)` — retrieve the full runnable snippet for a recipe ID
- **Interactive MCP Tool Runner & Live SSE Inspector (`/api/mcp-log`)**: Run custom JSON-RPC 2.0 `tools/list` and `tools/call` payloads directly from the browser and watch live MCP tool latency & payloads stream over SSE — works even without AI Wallet installed.
- **SEP-2127 MCP Discovery**: Serves `/.well-known/ai-catalog.json`, `/.well-known/mcp-server-card.json`, and `<link rel="mcp">`.
- **Single-command site-key wiring**: Set `TENSORPASS_SITE_KEY=tpk_...` to automatically inject `data-site-key` into `index.html` and publish `/.well-known/tensorpass-site.txt`.

## Run Locally

```bash
npm install
npm test
npm start
```

Open http://localhost:7108.

## Configuration

| Environment Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port (default: `7108`) |
| `TENSORPASS_SITE_KEY` | Optional public `tpk_...` site key (injected into `index.html` and served at `/.well-known/tensorpass-site.txt`) |
| `ALLOWED_ORIGIN` | Optional comma-separated list of external origins (or `*`) permitted to call `/api/mcp` cross-origin |

## Files

| File | Responsibility |
| --- | --- |
| `index.html` | Responsive UI using `--aic-*` tokens, module/locale/theme switchers, Recipe Explorer, and Interactive MCP Runner + SSE Log |
| `server.mjs` | HTTP server, stateless MCP endpoint, recipe API, SSE telemetry stream, `/healthz`, and `.well-known` discovery routes |
| `docs.mjs` | Curated recipe catalog and MCP tool handlers |
| `cors.mjs` | MCP Streamable HTTP Origin validation and CORS preflight handling |
| `cors.test.mjs` | Unit tests for Origin validation, dynamic preflight headers, and 403/204/405 enforcement |
| `docs.test.mjs` | Unit tests for recipe tools, read-only annotations, and null/prototype edge cases |
| `server.test.mjs` | End-to-end HTTP, MCP JSON-RPC, CORS, SEP-2127 discovery, and SSE integration tests |
