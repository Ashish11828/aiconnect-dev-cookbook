// Curated developer cookbook recipes and MCP tool definitions for the AI Connect showcase.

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
    id: 'react-popup-chat',
    title: 'Mount AiConnectProvider in React',
    category: 'frontend',
    summary: 'Wrap your React app in AiConnectProvider and render a floating popup chat module.',
    tags: ['react', 'provider', 'popup', 'typescript'],
    snippet: `import { AiConnectProvider, AiChat } from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';

export function App() {
  return (
    <AiConnectProvider siteKey={import.meta.env.VITE_TENSORPASS_SITE_KEY}>
      <AiChat variant="popup" mcp="/api/mcp" heading="Help" />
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
    title: 'Publish MCP Server Discovery Metadata',
    category: 'mcp',
    summary: 'Expose /.well-known/ai-catalog.json and a Server Card so clients discover your endpoint automatically.',
    tags: ['mcp', 'discovery', 'ai-catalog', 'well-known'],
    snippet: `{
  "entries": [
    {
      "type": "application/mcp-server-card+json",
      "data": {
        "name": "example.com/cookbook",
        "title": "Dev Cookbook MCP",
        "description": "Search curated recipes and fetch runnable snippets.",
        "remotes": [{ "type": "streamable-http", "url": "https://example.com/api/mcp" }]
      }
    }
  ]
}`,
  },
  {
    id: 'site-key-cli',
    title: 'Create a TensorPass Site Key',
    category: 'backend',
    summary: 'Generate your public tpk_ site key from the CLI and publish it on your domain for Explore.',
    tags: ['cli', 'site-key', 'well-known', 'dns'],
    snippet: `# 1. Create a key for your domain
npx @tensorpass/aiconnect site-key docs.example.com

# 2. Publish it at https://docs.example.com/.well-known/tensorpass-site.txt
tensorpass-key=tpk_your_site_key`,
  },
  {
    id: 'tool-approval-read-only',
    title: 'Annotate Read-Only MCP Tools',
    category: 'security',
    summary: 'Mark query tools with readOnlyHint: true and keep destructive actions behind approval prompts.',
    tags: ['security', 'annotations', 'approval', 'mcp'],
    snippet: `{
  name: 'search_docs',
  description: 'Search the documentation cookbook by keyword or category.',
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  inputSchema: {
    type: 'object',
    properties: { query: { type: 'string' }, category: { type: 'string' } },
  },
}`,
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
    if (category && recipe.category !== category) return false;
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
