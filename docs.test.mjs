import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATEGORIES, getSnippet, listRecipes, searchDocs, TOOL_DEFINITIONS } from './docs.mjs';

test('tool definitions mark every cookbook tool read-only and idempotent', () => {
  assert.equal(TOOL_DEFINITIONS.length, 3);
  for (const tool of TOOL_DEFINITIONS) {
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.annotations.destructiveHint, false);
    assert.equal(tool.annotations.idempotentHint, true);
  }
});

test('listRecipes returns all recipes or filters by category', () => {
  const all = listRecipes();
  assert.ok(all.recipes.length >= 6);
  const mcpOnly = listRecipes({ category: 'mcp' });
  assert.ok(mcpOnly.recipes.length > 0);
  assert.ok(mcpOnly.recipes.every((recipe) => recipe.category === 'mcp'));
  const invalid = listRecipes({ category: 'unknown' });
  assert.match(invalid.error, new RegExp(CATEGORIES[0]));
});

test('searchDocs matches multi-word queries across metadata and snippets', () => {
  const found = searchDocs({ query: 'streamable http' });
  assert.ok(found.recipes.some((recipe) => recipe.id === 'stateless-mcp-http'));
  const filtered = searchDocs({ query: 'site key', category: 'backend' });
  assert.deepEqual(filtered.recipes.map((recipe) => recipe.id), ['site-key-cli']);
  assert.ok('error' in searchDocs({ query: '   ' }));
});

test('getSnippet returns full recipe or a clear error for unknown IDs', () => {
  const found = getSnippet({ id: 'wc-inline-chat' });
  assert.equal(found.recipe.id, 'wc-inline-chat');
  assert.match(found.recipe.snippet, /<aiconnect-chat/);
  assert.ok('error' in getSnippet({ id: 'does-not-exist' }));
});

test('handles null, non-string, and prototype-property inputs without throwing', () => {
  assert.ok(listRecipes(null).recipes.length >= 6);
  assert.ok('error' in listRecipes({ category: '__proto__' }));
  assert.ok('error' in listRecipes({ category: 42 }));
  assert.ok('error' in searchDocs(null));
  assert.ok('error' in searchDocs({ query: 123 }));
  assert.ok('error' in getSnippet(null));
  assert.ok('error' in getSnippet({ id: 'constructor' }));
  assert.ok('error' in getSnippet({ id: 'toString' }));
});
