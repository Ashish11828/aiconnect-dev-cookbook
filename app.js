// Client logic for the AI Connect Dev Cookbook playground, recipe explorer, SEP-2127 check, and live MCP inspector.
// Served as an external script so Content-Security-Policy needs no 'unsafe-inline' in script-src.

if (window.top !== window) {
  document.querySelector('.frame-notice').hidden = false;
}

const LOCALE_CONFIG = {
  en: {
    dir: 'ltr',
    heading: 'Cookbook Assistant',
    searchHeading: 'Search the Dev Cookbook',
    system:
      'You help developers integrate AI Connect and MCP servers. Always use list_recipes, search_docs, or get_snippet before answering, and cite recipe IDs. Answer in English.',
    suggestions: [
      'Show me how to embed AI Connect without a build step',
      'What Content-Security-Policy headers do I need?',
      'List all security recipes',
    ],
    toolLabels: {
      list_recipes: 'Listing recipes',
      search_docs: 'Searching cookbook',
      get_snippet: 'Fetching snippet',
    },
  },
  fr: {
    dir: 'ltr',
    heading: 'Assistant Cookbook',
    searchHeading: 'Rechercher dans le Cookbook',
    system:
      'Tu aides les développeurs à intégrer AI Connect et les serveurs MCP. Utilise list_recipes, search_docs ou get_snippet avant de répondre et cite les identifiants. Réponds en français.',
    suggestions: [
      'Comment intégrer AI Connect sans étape de build ?',
      'Quels en-têtes Content-Security-Policy faut-il ?',
      'Liste les recettes de sécurité',
    ],
    toolLabels: {
      list_recipes: 'Liste des recettes',
      search_docs: 'Recherche dans le cookbook',
      get_snippet: 'Récupération du code',
    },
  },
  ar: {
    dir: 'rtl',
    heading: 'مساعد دليل المطور',
    searchHeading: 'ابحث في دليل المطور',
    system:
      'تساعد المطورين على دمج AI Connect وخوادم MCP. استخدم list_recipes أو search_docs أو get_snippet قبل الإجابة واذكر معرف الوصفة. أجب باللغة العربية.',
    suggestions: [
      'كيف أضيف AI Connect بدون خطوة بناء؟',
      'كيف أنشر بطاقة خادم MCP؟',
      'اعرض وصفات الأمان',
    ],
    toolLabels: {
      list_recipes: 'عرض الوصفات',
      search_docs: 'البحث في الدليل',
      get_snippet: 'جلب الشيفرة',
    },
  },
  he: {
    dir: 'rtl',
    heading: 'עוזר מדריך המפתחים',
    searchHeading: 'חיפוש במדריך המפתחים',
    system:
      'אתה עוזר למפתחים לשלב את AI Connect ושרתי MCP. השתמש ב-list_recipes, search_docs או get_snippet לפני כל תשובה וציין את מזהה המתכון. ענה בעברית.',
    suggestions: [
      'איך מטמיעים AI Connect בלי שלב בנייה?',
      'איך מפרסמים כרטיס שרת MCP?',
      'הצג את כל מתכוני האבטחה',
    ],
    toolLabels: {
      list_recipes: 'טוען מתכונים',
      search_docs: 'מחפש במדריך',
      get_snippet: 'מביא קטע קוד',
    },
  },
  zh: {
    dir: 'ltr',
    heading: '开发者手册助手',
    searchHeading: '搜索开发者手册',
    system:
      '你帮助开发者集成 AI Connect 和 MCP 服务器。回答前请先调用 list_recipes、search_docs 或 get_snippet，并引用配方 ID。请用简体中文回答。',
    suggestions: [
      '如何免构建步骤嵌入 AI Connect？',
      '如何配置 Content-Security-Policy 响应头？',
      '列出所有安全相关配方',
    ],
    toolLabels: {
      list_recipes: '列出配方',
      search_docs: '搜索手册',
      get_snippet: '获取代码片段',
    },
  },
};

const OVERLAY_COPY = {
  panel: {
    title: 'Side panel launcher active',
    body: 'Opens the AI Connect chat as a side panel beside your page. Use the element button below or launch it directly.',
  },
  page: {
    title: 'Full page AI mode active',
    body: 'Opens the AI Connect chat as a full-screen workspace over the page. Use the element button below or launch it directly.',
  },
  popup: {
    title: 'Popup launcher active',
    body: 'Click the floating AI Connect button at the bottom corner of the page to open the chat over any content.',
  },
};

const moduleMount = document.getElementById('module-mount');
const moduleButtons = [...document.querySelectorAll('[data-module]')];
const localeButtons = [...document.querySelectorAll('[data-locale]')];
const themeButtons = [...document.querySelectorAll('[data-theme]')];
let currentMode = 'inline';
let currentLocale = 'en';
let popupEl = null;

function applyCommonAttributes(el, localeCfg, isSearch) {
  el.setAttribute('mcp', '/api/mcp');
  el.setAttribute('locale', currentLocale);
  el.setAttribute('lang', currentLocale);
  el.setAttribute('dir', localeCfg.dir);
  el.setAttribute('heading', isSearch ? localeCfg.searchHeading : localeCfg.heading);
  el.setAttribute('credit', '');
  el.setAttribute('system', localeCfg.system);
  el.setAttribute('suggestions', JSON.stringify(localeCfg.suggestions));
  el.setAttribute('tool-labels', JSON.stringify(localeCfg.toolLabels));
}

function buildOverlayNote(mode) {
  const copy = OVERLAY_COPY[mode];
  const note = document.createElement('div');
  note.className = 'overlay-note';
  note.dir = 'ltr';
  note.lang = 'en';
  const title = document.createElement('strong');
  title.textContent = copy.title;
  const text = document.createElement('p');
  text.textContent = copy.body;
  note.append(title, text);
  return note;
}

function renderModule() {
  const cfg = LOCALE_CONFIG[currentLocale] ?? LOCALE_CONFIG.en;
  moduleMount.dir = cfg.dir;
  moduleMount.lang = currentLocale;
  for (const btn of moduleButtons) {
    btn.setAttribute('aria-pressed', String(btn.dataset.module === currentMode));
  }
  for (const btn of localeButtons) {
    btn.setAttribute('aria-pressed', String(btn.dataset.locale === currentLocale));
  }
  if (popupEl) {
    popupEl.remove();
    popupEl = null;
  }
  moduleMount.innerHTML = '';

  if (currentMode === 'inline') {
    const el = document.createElement('aiconnect-chat');
    el.setAttribute('variant', 'inline');
    applyCommonAttributes(el, cfg, false);
    moduleMount.appendChild(el);
  } else if (currentMode === 'search') {
    const el = document.createElement('aiconnect-search');
    applyCommonAttributes(el, cfg, true);
    moduleMount.appendChild(el);
  } else if (currentMode === 'panel' || currentMode === 'page') {
    const note = buildOverlayNote(currentMode);
    const el = document.createElement('aiconnect-chat');
    el.setAttribute('variant', currentMode);
    applyCommonAttributes(el, cfg, false);
    note.appendChild(el);
    moduleMount.appendChild(note);
  } else {
    const note = buildOverlayNote('popup');
    moduleMount.appendChild(note);
    popupEl = document.createElement('aiconnect-chat');
    popupEl.setAttribute('variant', 'popup');
    applyCommonAttributes(popupEl, cfg, false);
    document.body.appendChild(popupEl);
  }
}

for (const btn of moduleButtons) {
  btn.addEventListener('click', () => {
    currentMode = btn.dataset.module;
    renderModule();
  });
}
for (const btn of localeButtons) {
  btn.addEventListener('click', () => {
    currentLocale = btn.dataset.locale;
    renderModule();
  });
}
for (const btn of themeButtons) {
  btn.addEventListener('click', () => {
    const theme = btn.dataset.theme;
    document.documentElement.dataset.aicTheme = theme;
    for (const item of themeButtons) {
      item.setAttribute('aria-pressed', String(item.dataset.theme === theme));
    }
  });
}
renderModule();

// Sidebar tabs.
const tabRecipes = document.getElementById('tab-recipes');
const tabInspector = document.getElementById('tab-inspector');
const panelRecipes = document.getElementById('panel-recipes');
const panelInspector = document.getElementById('panel-inspector');

function showTab(which) {
  const isRecipes = which === 'recipes';
  tabRecipes.setAttribute('aria-selected', String(isRecipes));
  tabInspector.setAttribute('aria-selected', String(!isRecipes));
  panelRecipes.hidden = !isRecipes;
  panelInspector.hidden = isRecipes;
}
tabRecipes.addEventListener('click', () => showTab('recipes'));
tabInspector.addEventListener('click', () => showTab('inspector'));

async function copyText(button, text, idleLabel) {
  if (!navigator.clipboard?.writeText) {
    button.textContent = 'Copy manually';
    setTimeout(() => { button.textContent = idleLabel; }, 1400);
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied!';
  } catch {
    button.textContent = 'Copy failed';
  }
  setTimeout(() => { button.textContent = idleLabel; }, 1200);
}

// Dynamic recipes from /api/recipes (single source of truth with /api/mcp).
let allRecipes = [];
let activeCategory = 'all';
let expandedId = null;

const CATEGORY_LABELS = { all: 'All', frontend: 'Frontend', backend: 'Backend', mcp: 'MCP', security: 'Security' };

function renderFilters(categories) {
  const host = document.getElementById('category-filters');
  host.innerHTML = '';
  for (const cat of ['all', ...categories]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pill';
    btn.textContent = CATEGORY_LABELS[cat] ?? cat;
    btn.setAttribute('aria-pressed', String(activeCategory === cat));
    btn.addEventListener('click', () => {
      activeCategory = cat;
      renderFilters(categories);
      renderRecipes();
    });
    host.appendChild(btn);
  }
}

function renderRecipes() {
  const list = document.getElementById('recipe-list');
  const visible = activeCategory === 'all'
    ? allRecipes
    : allRecipes.filter((r) => r.category === activeCategory);
  list.innerHTML = '';
  for (const recipe of visible) {
    const card = document.createElement('article');
    card.className = 'recipe';

    const head = document.createElement('div');
    head.className = 'recipe-head';
    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'recipe-btn';
    titleBtn.textContent = recipe.title;
    titleBtn.setAttribute('aria-expanded', String(expandedId === recipe.id));
    titleBtn.addEventListener('click', () => {
      expandedId = expandedId === recipe.id ? null : recipe.id;
      renderRecipes();
    });
    const cat = document.createElement('span');
    cat.className = 'recipe-cat';
    cat.textContent = recipe.category;
    head.append(titleBtn, cat);

    const desc = document.createElement('p');
    const idCode = document.createElement('code');
    idCode.textContent = recipe.id;
    desc.append(idCode, document.createTextNode(` — ${recipe.summary}`));
    card.append(head, desc);

    if (expandedId === recipe.id) {
      const box = document.createElement('div');
      box.className = 'snippet-box';
      const bar = document.createElement('div');
      bar.className = 'snippet-bar';
      const tags = document.createElement('span');
      tags.textContent = recipe.tags.map((t) => `#${t}`).join(' ');
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'action-btn';
      copy.textContent = 'Copy snippet';
      copy.addEventListener('click', () => copyText(copy, recipe.snippet, 'Copy snippet'));
      bar.append(tags, copy);
      const pre = document.createElement('pre');
      pre.textContent = recipe.snippet;
      box.append(bar, pre);
      card.appendChild(box);
    }
    list.appendChild(card);
  }
}

fetch('/api/recipes')
  .then((res) => res.json())
  .then((data) => {
    allRecipes = data.recipes;
    document.getElementById('recipe-count').textContent = String(allRecipes.length);
    expandedId = allRecipes[0]?.id ?? null;
    renderFilters(data.categories);
    renderRecipes();
  })
  .catch(() => {
    document.getElementById('recipe-list').textContent = 'Could not load recipes.';
  });

// Verify SEP-2127 discovery catalog and Server Card schema.
const discoveryBadge = document.getElementById('discovery-badge');
fetch('/.well-known/ai-catalog.json')
  .then((r) => {
    if (!r.ok) {
      throw new Error(`Catalog HTTP ${r.status}`);
    }
    return r.json();
  })
  .then((catalog) => {
    if (catalog.specVersion !== '1.0' || !Array.isArray(catalog.entries) || !catalog.entries[0]?.url) {
      throw new Error('Invalid AI Catalog');
    }
    return fetch(catalog.entries[0].url);
  })
  .then((r) => {
    if (!r.ok) {
      throw new Error(`Card HTTP ${r.status}`);
    }
    return r.json();
  })
  .then((card) => {
    const valid = Boolean(card.$schema && card.name && card.description && card.remotes?.[0]?.type === 'streamable-http');
    if (!valid) {
      throw new Error('Invalid Server Card');
    }
    discoveryBadge.textContent = `SEP-2127 v1.0 (${card.remotes[0].type})`;
    discoveryBadge.classList.add('badge-ok');
  })
  .catch(() => {
    discoveryBadge.textContent = 'Discovery unavailable';
    discoveryBadge.classList.add('badge-err');
  });

// Live MCP activity SSE inspector + Interactive Tool Runner.
const logList = document.getElementById('log-list');
const logCount = document.getElementById('log-count');
const runnerTool = document.getElementById('runner-tool');
const runnerArgs = document.getElementById('runner-args');
const runnerMeta = document.getElementById('runner-meta');
const runnerStatus = document.getElementById('runner-status');
const runnerOutput = document.getElementById('runner-output');
const copyOutputBtn = document.getElementById('copy-output');
const seenEventIds = new Set();
let eventCount = 0;
let lastOutputText = '';

const TOOL_PRESETS = {
  search_docs: '{"query": "csp"}',
  list_recipes: '{"category": "security"}',
  get_snippet: '{"id": "stateless-mcp-http"}',
};
runnerTool.addEventListener('change', () => {
  runnerArgs.value = TOOL_PRESETS[runnerTool.value] ?? '{}';
});

function appendLog(entry) {
  if (seenEventIds.has(entry.id)) {
    return;
  }
  seenEventIds.add(entry.id);
  const empty = document.getElementById('log-empty');
  if (empty) {
    empty.remove();
  }
  eventCount += 1;
  logCount.textContent = String(eventCount);
  const item = document.createElement('div');
  item.className = 'log-entry';
  const top = document.createElement('div');
  top.className = 'log-top';
  const label = document.createElement('span');
  const status = document.createElement('span');
  status.className = entry.ok ? 'status-ok' : 'status-err';
  status.textContent = entry.ok ? 'OK' : 'ERR';
  const methodCode = document.createElement('code');
  methodCode.textContent = entry.tool ? `${entry.method} → ${entry.tool}` : entry.method;
  label.append(status, document.createTextNode(' '), methodCode);
  const meta = document.createElement('span');
  meta.className = 'muted';
  meta.textContent = `${entry.durationMs} ms`;
  top.append(label, meta);

  const summary = document.createElement('div');
  summary.textContent = entry.summary;
  item.append(top, summary);
  if (entry.args && Object.keys(entry.args).length > 0) {
    const pre = document.createElement('pre');
    pre.className = 'log-args';
    pre.textContent = JSON.stringify(entry.args);
    item.appendChild(pre);
  }
  logList.prepend(item);
}

const stream = new EventSource('/api/mcp-log');
stream.addEventListener('mcp', (event) => {
  appendLog(JSON.parse(event.data));
});

async function mcpCall(method, params) {
  const started = performance.now();
  const res = await fetch('/api/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
  });
  const elapsedMs = Math.round(performance.now() - started);
  const contentType = res.headers.get('content-type') ?? '';
  const text = await res.text();
  let payload = text;
  if (contentType.includes('application/json')) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  } else {
    const dataLine = text.split('\n').find((line) => line.startsWith('data: '));
    if (dataLine) {
      try {
        payload = JSON.parse(dataLine.slice(6));
      } catch {
        payload = dataLine.slice(6);
      }
    }
  }
  return { ok: res.ok, status: res.status, elapsedMs, payload };
}

function showRunnerOutput({ ok, status, elapsedMs, payload }) {
  lastOutputText = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
  runnerStatus.textContent = `HTTP ${status} · ${elapsedMs} ms`;
  runnerStatus.className = ok ? 'status-ok' : 'status-err';
  runnerMeta.hidden = false;
  runnerOutput.textContent = lastOutputText;
  runnerOutput.hidden = false;
}

document.getElementById('probe-tools').addEventListener('click', async () => {
  showRunnerOutput(await mcpCall('tools/list', {}));
});
document.getElementById('probe-discovery').addEventListener('click', async () => {
  const started = performance.now();
  const res = await fetch('/.well-known/mcp-server-card.json');
  const elapsedMs = Math.round(performance.now() - started);
  showRunnerOutput({ ok: res.ok, status: res.status, elapsedMs, payload: await res.json() });
});
document.getElementById('copy-endpoint').addEventListener('click', (event) => {
  void copyText(event.currentTarget, `${location.origin}/api/mcp`, 'Copy /api/mcp URL');
});
document.getElementById('clear-log').addEventListener('click', () => {
  eventCount = 0;
  logCount.textContent = '0';
  logList.innerHTML = '';
  const empty = document.createElement('p');
  empty.className = 'muted';
  empty.id = 'log-empty';
  empty.textContent = 'Log cleared. New MCP calls will appear here live.';
  logList.appendChild(empty);
});
copyOutputBtn.addEventListener('click', () => {
  void copyText(copyOutputBtn, lastOutputText, 'Copy output');
});
document.getElementById('runner-exec').addEventListener('click', async () => {
  let parsed;
  try {
    parsed = JSON.parse(runnerArgs.value || '{}');
  } catch (err) {
    showRunnerOutput({ ok: false, status: 400, elapsedMs: 0, payload: `Invalid JSON arguments: ${err.message}` });
    return;
  }
  showRunnerOutput(await mcpCall('tools/call', { name: runnerTool.value, arguments: parsed }));
});
