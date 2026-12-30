import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATEGORIES, getSnippet, listRecipes, RECIPES, searchDocs, TOOL_DEFINITIONS } from './docs.mjs';

test('tool definitions mark every cookbook tool read-only and idempotent', () => {
  assert.equal(TOOL_DEFINITIONS.length, 3);
  for (const tool of TOOL_DEFINITIONS) {
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.annotations.destructiveHint, false);
    assert.equal(tool.annotations.idempotentHint, true);
  }
});

test('recipe catalog has 10 unique recipes with valid categories and current SDK exports', () => {
  assert.equal(RECIPES.length, 10);
  const ids = new Set(RECIPES.map((recipe) => recipe.id));
  assert.equal(ids.size, RECIPES.length);
  for (const recipe of RECIPES) {
    assert.ok(CATEGORIES.includes(recipe.category), `invalid category for ${recipe.id}`);
    assert.ok(recipe.snippet.trim().length > 0, `empty snippet for ${recipe.id}`);
    assert.ok(Array.isArray(recipe.tags) && recipe.tags.length > 0, `missing tags for ${recipe.id}`);
  }
  const reactRecipe = getSnippet({ id: 'react-popup-chat' }).recipe;
  assert.match(reactRecipe.snippet, /\bAiChatPopup\b/);
  assert.doesNotMatch(reactRecipe.snippet, /\bAiChat\b(?!Popup|Inline|Panel|Page)/);
  const discoveryRecipe = getSnippet({ id: 'mcp-discovery-card' }).recipe;
  assert.match(discoveryRecipe.snippet, /"specVersion":\s*"1\.0"/);
  assert.match(discoveryRecipe.snippet, /"\$schema":\s*"https:\/\/static\.modelcontextprotocol\.io/);
});

test('listRecipes returns all recipes or filters by category', () => {
  const all = listRecipes();
  assert.equal(all.recipes.length, 10);
  const mcpOnly = listRecipes({ category: 'mcp' });
  assert.ok(mcpOnly.recipes.length >= 3);
  assert.ok(mcpOnly.recipes.every((recipe) => recipe.category === 'mcp'));
  const invalid = listRecipes({ category: 'unknown' });
  assert.match(invalid.error, new RegExp(CATEGORIES[0]));
});

test('searchDocs matches multi-word queries across metadata and snippets', () => {
  const found = searchDocs({ query: 'streamable http' });
  assert.ok(found.recipes.some((recipe) => recipe.id === 'stateless-mcp-http'));
  const filtered = searchDocs({ query: 'site key', category: 'backend' });
  assert.deepEqual(filtered.recipes.map((recipe) => recipe.id), ['site-key-cli']);
  const csp = searchDocs({ query: 'LOCAL_CONNECT_SOURCES' });
  assert.deepEqual(csp.recipes.map((recipe) => recipe.id), ['csp-headers']);
  assert.ok('error' in searchDocs({ query: '   ' }));
});

test('getSnippet returns full recipe or a clear error for unknown IDs', () => {
  const found = getSnippet({ id: 'wc-inline-chat' });
  assert.equal(found.recipe.id, 'wc-inline-chat');
  assert.match(found.recipe.snippet, /<aiconnect-chat/);
  assert.ok('error' in getSnippet({ id: 'does-not-exist' }));
});

test('handles null, non-string, and prototype-property inputs without throwing', () => {
  assert.equal(listRecipes(null).recipes.length, 10);
  assert.ok('error' in listRecipes({ category: '__proto__' }));
  assert.ok('error' in listRecipes({ category: 42 }));
  assert.ok('error' in searchDocs(null));
  assert.ok('error' in searchDocs({ query: 123 }));
  assert.ok('error' in getSnippet(null));
  assert.ok('error' in getSnippet({ id: 'constructor' }));
  assert.ok('error' in getSnippet({ id: 'toString' }));
});
