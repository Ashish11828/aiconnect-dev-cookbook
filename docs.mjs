// Curated developer cookbook recipes and MCP tool definitions aligned with @tensorpass/aiconnect 0.1.30.

export const CATEGORIES = ['frontend', 'backend', 'mcp', 'security'];

export const RECIPES = [
  {
    id: 'wc-inline-chat',
    title: 'Embed AI Connect with Web Components',
    category: 'frontend',
    summary: 'Add a bring-your-own-AI chat to any HTML page with a single script tag and zero build step.',
    tags: ['html', 'web-components', 'aiconnect-chat', 'cdn'],
    snippet: `<script src="https://cdn.jsdelivr.net/npm/@tensorpass/aiconnect-elements@0.1/dist/aiconnect-elements.js"
  data-site-key="tpk_your_site_key" defer></script>
<aiconnect-chat variant="inline" mcp="/api/mcp"
  heading="Docs assistant"
  system="Answer using this site's MCP tools. Cite recipe IDs when helpful.">
</aiconnect-chat>`,
  },
  {
    id: 'wc-loader-callback',
    title: 'Lazy-Load with the Loader and Static Sign-In Return Page',
    category: 'frontend',
    summary: 'Keep initial page weight under 10 KB with aiconnect-loader.js and handle web sign-ins with aiconnect-callback.js.',
    tags: ['web-components', 'loader', 'callback', 'performance', 'oauth'],
    snippet: `<!-- 1. Main page: loads the full bundle when the visitor reaches for the chat -->
<script src="/aiconnect-loader.js" data-site-key="tpk_your_site_key" defer></script>
<aiconnect-chat variant="popup" mcp="/api/mcp" heading="Help"></aiconnect-chat>

<!-- 2. Static callback page (e.g. /callback.html) for OpenRouter / TensorPass sign-in -->
<!doctype html>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<title>Signing in</title>
<script src="/aiconnect-callback.js" defer></script>`,
  },
  {
    id: 'react-popup-chat',
    title: 'Mount AiConnectProvider and AiChatPopup in React',
    category: 'frontend',
    summary: 'Wrap your React 19+ app in AiConnectProvider and mount any of the five exported interface modules.',
    tags: ['react', 'provider', 'popup', 'typescript'],
    snippet: `import { AiConnectProvider, AiChatPopup } from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';

export function App() {
  return (
    <AiConnectProvider siteKey={import.meta.env.VITE_TENSORPASS_SITE_KEY}>
      <AiChatPopup mcp="/api/mcp" heading="Help" />
    </AiConnectProvider>
  );
}`,
  },
  {
    id: 'stateless-mcp-http',
    title: 'Serve a Stateless MCP Server over Streamable HTTP',
    category: 'mcp',
    summary: 'Create one MCP Server and StreamableHTTPServerTransport per request so scaling stays simple.',
    tags: ['mcp', 'node', 'streamable-http', 'stateless'],
    snippet: `import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

async function handleMcp(req, res, createServer) {
  const server = createServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res);
}`,
  },
  {
    id: 'mcp-discovery-card',
    title: 'Publish SEP-2127 MCP Server Discovery Metadata',
    category: 'mcp',
    summary: 'Expose /.well-known/ai-catalog.json, a schema-tagged Server Card, and <link rel="mcp"> for auto-discovery.',
    tags: ['mcp', 'discovery', 'sep-2127', 'ai-catalog', 'well-known'],
    snippet: `<!-- In your HTML <head> -->
<link rel="mcp" href="/.well-known/mcp-server-card.json" />

// GET /.well-known/ai-catalog.json (application/ai-catalog+json)
{
  "specVersion": "1.0",
  "entries": [
    {
      "identifier": "urn:air:example.com:mcp:cookbook",
      "type": "application/mcp-server-card+json",
      "url": "/.well-known/mcp-server-card.json"
    }
  ]
}

// GET /.well-known/mcp-server-card.json (application/mcp-server-card+json)
{
  "$schema": "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
  "name": "example.com/cookbook",
  "title": "Dev Cookbook MCP",
  "version": "1.0.0",
  "description": "Search curated recipes and fetch runnable snippets.",
  "remotes": [{ "type": "streamable-http", "url": "https://example.com/api/mcp" }]
}`,
  },
  {
    id: 'mcp-cors-headers',
    title: 'Handle MCP Streamable HTTP Origin Checks and CORS',
    category: 'mcp',
    summary: 'Reject unknown cross-origin browsers with 403 and echo requested MCP headers on 204 preflights.',
    tags: ['mcp', 'cors', 'preflight', 'origin', 'security'],
    snippet: `function corsHeaders({ origin, allowed, requestedHeaders }) {
  const list = (allowed ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!origin || (!list.includes('*') && !list.includes(origin))) {
    return {};
  }
  const anyOrigin = list.includes('*');
  return {
    'Access-Control-Allow-Origin': anyOrigin ? '*' : origin,
    ...(anyOrigin ? {} : { Vary: 'Origin' }),
    'Access-Control-Allow-Methods': 'POST',
    // Echoes mcp-method, mcp-name, and Mcp-Param-* headers dynamically.
    ...(requestedHeaders ? { 'Access-Control-Allow-Headers': requestedHeaders } : {}),
    'Access-Control-Max-Age': '600',
    'Access-Control-Expose-Headers': 'mcp-session-id',
  };
}`,
  },
  {
    id: 'site-key-cli',
    title: 'Create a TensorPass Site Key (with CLI Flags)',
    category: 'backend',
    summary: 'Generate your public tpk_ site key from the CLI (including --no-browser and --gateway) and verify your domain.',
    tags: ['cli', 'site-key', 'well-known', 'dns', 'free-answers'],
    snippet: `# 1. Create a site key for your domain
npx @tensorpass/aiconnect site-key docs.example.com

# Optional flags for headless environments or alternate gateways:
npx @tensorpass/aiconnect site-key docs.example.com --no-browser
npx @tensorpass/aiconnect site-key docs.example.com --gateway https://plan.tensorpass.app

# 2. Publish it at https://docs.example.com/.well-known/tensorpass-site.txt
tensorpass-key=tpk_your_site_key`,
  },
  {
    id: 'csp-headers',
    title: 'Configure Content Security Policy for AI Connect',
    category: 'security',
    summary: 'Allow jsDelivr, inline styles for Web Components, data: provider marks, and Android loopback ports without wildcards.',
    tags: ['csp', 'security', 'headers', 'android', 'local-sources'],
    snippet: `// Node / Next.js server middleware:
import { LOCAL_CONNECT_SOURCES } from '@tensorpass/aiconnect/local-connection';

const connectSrc = [
  "'self'",
  'https://openrouter.ai',
  'https://plan.tensorpass.app',
  ...LOCAL_CONNECT_SOURCES, // ws://127.0.0.1:47760 .. 47769
].join(' ');

const csp = [
  "default-src 'self'",
  "script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  \`connect-src \${connectSrc}\`,
].join('; ');

// Or print the exact loopback list for Caddy / nginx:
// npx @tensorpass/aiconnect local-sources`,
  },
  {
    id: 'tool-approval-read-only',
    title: 'Annotate Read-Only MCP Tools and Approval Modes',
    category: 'security',
    summary: 'Mark query tools with readOnlyHint: true and control write confirmations with ask, auto, or trust.',
    tags: ['security', 'annotations', 'approval', 'mcp'],
    snippet: `// On the MCP server:
{
  name: 'search_docs',
  description: 'Search the documentation cookbook by keyword or category.',
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  inputSchema: {
    type: 'object',
    properties: { query: { type: 'string' }, category: { type: 'string' } },
  },
}

// On the element: approval="ask" | "auto" | "trust"
// <aiconnect-chat variant="inline" mcp="/api/mcp" approval="auto"></aiconnect-chat>`,
  },
  {
    id: 'guards-foreign-addresses',
    title: 'Keep Unapproved Links as Plain Text with Guards',
    category: 'security',
    summary: 'Use foreignAddresses: "text" in custom React UIs and configure GuardPolicy bounds without stopping answers.',
    tags: ['security', 'guards', 'foreign-addresses', 'react', 'policy'],
    snippet: `import { useAiChat } from '@tensorpass/aiconnect-react';

// Built-in modules already enable foreignAddresses: 'text' since 0.1.30.
// Custom UIs using useAiChat opt in explicitly when rendering safe links:
const chat = useAiChat({
  system: 'Answer questions using our docs tools.',
  tools,
  foreignAddresses: 'text',
  guards: {
    allowedLinkHosts: ['docs.example.com'],
    maxInputLength: 4000,
    visibleTools: ['list_recipes', 'search_docs', 'get_snippet'],
  },
});`,
  },
];

export const TOOL_DEFINITIONS = [
  {
    name: 'list_recipes',
    title: 'List cookbook recipes',
    description: 'List available recipes with their ID, title, category, and summary. Filter by category if given.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string', enum: CATEGORIES, description: 'Optional category filter.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'search_docs',
    title: 'Search cookbook docs',
    description: 'Search recipes by keyword across title, summary, tags, and snippet text.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search keyword or phrase.' },
        category: { type: 'string', enum: CATEGORIES, description: 'Optional category filter.' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_snippet',
    title: 'Get recipe code snippet',
    description: 'Fetch the full runnable code snippet for a specific recipe ID.',
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'The recipe ID, e.g. wc-inline-chat.' },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
];

function summaryOf(recipe) {
  return {
    id: recipe.id,
    title: recipe.title,
    category: recipe.category,
    summary: recipe.summary,
    tags: recipe.tags,
  };
}

export function listRecipes(args = {}) {
  const input = args && typeof args === 'object' ? args : {};
  const { category } = input;
  if (category !== undefined && (typeof category !== 'string' || !CATEGORIES.includes(category))) {
    return { error: `Unknown category "${String(category)}". Use one of: ${CATEGORIES.join(', ')}.` };
  }
  const items = category ? RECIPES.filter((r) => r.category === category) : RECIPES;
  return { recipes: items.map(summaryOf) };
}

export function searchDocs(args = {}) {
  const input = args && typeof args === 'object' ? args : {};
  const { query, category } = input;
  if (typeof query !== 'string' || !query.trim()) {
    return { error: 'Please provide a non-empty search query.' };
  }
  if (category !== undefined && (typeof category !== 'string' || !CATEGORIES.includes(category))) {
    return { error: `Unknown category "${String(category)}". Use one of: ${CATEGORIES.join(', ')}.` };
  }
  const terms = query.toLowerCase().trim().split(/\s+/);
  const matches = RECIPES.filter((recipe) => {
    if (category && recipe.category !== category) {
      return false;
    }
    const haystack = [recipe.id, recipe.title, recipe.summary, ...recipe.tags, recipe.snippet].join(' ').toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
  return { recipes: matches.map(summaryOf) };
}

export function getSnippet(args = {}) {
  const input = args && typeof args === 'object' ? args : {};
  const { id } = input;
  if (typeof id !== 'string' || !id.trim()) {
    return { error: 'Please provide a recipe id.' };
  }
  const recipe = RECIPES.find((r) => r.id === id.trim());
  if (!recipe) {
    return { error: `No recipe found with id "${id}".` };
  }
  return { recipe };
}
