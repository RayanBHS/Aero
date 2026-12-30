// =============================================
// AERO BROWSER — Aero IA Assistant & Settings
// =============================================

const AI_PROVIDER_PRESETS = {
  gemini: {
    label: 'Gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    defaultModel: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    requiresKey: true,
    keyPlaceholder: 'AIza…',
    docHint: 'Clé gratuite via Google AI Studio'
  },
  openai: {
    label: 'OpenAI',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'o4-mini'],
    requiresKey: true,
    keyPlaceholder: 'sk-…',
    docHint: 'Clé API depuis platform.openai.com'
  },
  anthropic: {
    label: 'Anthropic',
    endpoint: 'https://api.anthropic.com/v1/messages',
    defaultModel: 'claude-3-5-haiku-latest',
    models: ['claude-3-5-haiku-latest', 'claude-sonnet-4-20250514'],
    requiresKey: true,
    keyPlaceholder: 'sk-ant-…',
    docHint: 'Clé API depuis console.anthropic.com'
  },
  groq: {
    label: 'Groq',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'llama-3.3-70b-versatile',
    models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    requiresKey: true,
    keyPlaceholder: 'gsk_…',
    docHint: 'Clé rapide depuis console.groq.com'
  },
  openrouter: {
    label: 'OpenRouter',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'openrouter/auto',
    models: ['openrouter/auto', 'google/gemini-2.5-flash', 'anthropic/claude-3.5-haiku', 'openai/gpt-4o-mini'],
    requiresKey: true,
    keyPlaceholder: 'sk-or-v1-…',
    docHint: 'Clé multi-modèles depuis openrouter.ai/keys'
  },
  ollama: {
    label: 'Ollama',
    endpoint: 'http://localhost:11434/v1/chat/completions',
    defaultModel: 'llama3.2',
    models: ['llama3.2', 'qwen2.5:7b', 'mistral'],
    requiresKey: false,
    keyPlaceholder: 'Facultative en local',
    docHint: 'Serveur local Ollama (aucune clé requise)'
  },
  lmstudio: {
    label: 'LM Studio',
    endpoint: 'http://localhost:1234/v1/chat/completions',
    defaultModel: 'local-model',
    models: ['local-model', 'llama-3.2-3b-instruct', 'qwen2.5-7b-instruct'],
    requiresKey: false,
    keyPlaceholder: 'Facultative en local',
    docHint: 'Serveur local LM Studio (port 1234 par défaut)'
  },
  custom: {
    label: 'Personnalisé',
    endpoint: '',
    defaultModel: 'gpt-4o-mini',
    models: [],
    requiresKey: false,
    keyPlaceholder: 'Facultative selon le serveur',
    docHint: 'Tout endpoint compatible OpenAI'
  }
};

const aiAssistantState = {
  open: false,
  busy: false,
  includePage: true,
  includeTabs: false,
  history: [], // { role: 'user'|'assistant', content: string }
  sidebarWidth: 360
};

function isAiUnlocked() {
  return Boolean(state.aiStatus?.configured);
}

function getCurrentAiProviderPreset(providerId = null) {
  const id = providerId || state.settings.aiProvider || 'gemini';
  return AI_PROVIDER_PRESETS[id] || AI_PROVIDER_PRESETS.gemini;
}

function getActiveTabForAi() {
  const panel = getFocusedPanel();
  return state.tabs.find(t => t.id === state.activeTabId[panel]) || null;
}

function getActiveHostLabel() {
  const tab = getActiveTabForAi();
  if (!tab?.url || (typeof isNewTabUrl === 'function' && isNewTabUrl(tab.url))) return '';
  if (typeof isAerologieUrl === 'function' && isAerologieUrl(tab.url)) {
    const app = typeof getAerologieAppByUrl === 'function' ? getAerologieAppByUrl(tab.url) : null;
    return app ? (app.tileLabel || app.name) : 'L’Aérologie';
  }
  try {
    const u = new URL(tab.url);
    if (u.protocol === 'file:') return 'Fichier local';
    return u.hostname.replace(/^www\./i, '') || 'Page active';
  } catch {
    return 'Page active';
  }
}

async function refreshAiStatus() {
  try {
    const status = await window.api.invoke('get-ai-status');
    if (status && typeof status === 'object') {
      state.aiStatus = status;
    }
  } catch {}
  syncAiSettingsUI();
  syncAiAssistantUI();
  return state.aiStatus;
}

function renderAiModelChips(providerId) {
  const container = document.getElementById('ai-model-chips');
  const modelInput = document.getElementById('setting-ai-model');
  if (!container) return;
  container.innerHTML = '';
  const preset = getCurrentAiProviderPreset(providerId);
  if (!preset.models.length) {
    container.classList.add('hidden');
    return;
  }
  container.classList.remove('hidden');
  const current = (modelInput?.value || state.settings.aiModel || preset.defaultModel).trim();
  preset.models.forEach(modelName => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `ai-model-chip ${current === modelName ? 'is-active' : ''}`;
    chip.textContent = modelName;
    chip.addEventListener('click', () => {
      if (modelInput) modelInput.value = modelName;
      state.settings.aiModel = modelName;
      saveSettings();
      renderAiModelChips(providerId);
      refreshAiStatus();
    });
    container.appendChild(chip);
  });
}

function syncAiSettingsUI() {
  const providerId = state.settings.aiProvider || (state.settings.aiEndpoint ? 'custom' : 'gemini');
  const preset = getCurrentAiProviderPreset(providerId);
  const status = state.aiStatus || {};
  const unlocked = isAiUnlocked();

  const provSelect = document.getElementById('setting-ai-provider');
  if (provSelect && provSelect.value !== providerId) provSelect.value = providerId;

  const badge = document.getElementById('settings-ai-mode-badge');
  const desc = document.getElementById('ai-status-desc');
  const card = document.getElementById('ai-status-card');
  if (card) card.classList.toggle('is-unlocked', unlocked);
  if (badge) {
    badge.textContent = unlocked ? 'Connecté' : 'Hors-ligne';
    badge.classList.toggle('is-ok', unlocked);
  }
  if (desc) {
    if (unlocked) {
      desc.textContent = `${preset.label} · ${status.model || state.settings.aiModel || preset.defaultModel} prêt pour toutes les fonctions IA`;
    } else if (preset.requiresKey && !status.hasKey) {
      desc.textContent = `Ajoutez une clé API ${preset.label} ou choisissez Ollama / LM Studio pour débloquer Aero IA.`;
    } else {
      desc.textContent = 'Renseignez une adresse de serveur valide pour activer Aero IA.';
    }
  }

  const keyInput = document.getElementById('setting-ai-key');
  if (keyInput) keyInput.placeholder = status.hasKey ? `Clé enregistrée (${status.keyHint})` : preset.keyPlaceholder;

  const keyHint = document.getElementById('ai-key-hint');
  if (keyHint) {
    if (status.hasKey) {
      const encLabel = status.encrypted ? 'Chiffrée localement' : 'Stockée localement';
      keyHint.textContent = `${encLabel} · ${status.keyHint}`;
    } else {
      keyHint.textContent = preset.docHint;
    }
  }

  const clearBtn = document.getElementById('btn-clear-ai-key');
  if (clearBtn) clearBtn.classList.toggle('hidden', !status.hasKey);

  const endpointRow = document.getElementById('row-ai-endpoint');
  if (endpointRow) {
    const showEndpoint = providerId === 'ollama' || providerId === 'lmstudio' || providerId === 'custom' || Boolean(state.settings.aiEndpoint);
    endpointRow.classList.toggle('hidden', !showEndpoint);
  }
  const endpointInput = document.getElementById('setting-ai-endpoint');
  if (endpointInput && !endpointInput.matches(':focus')) {
    endpointInput.placeholder = preset.endpoint || 'https://api.example.com/v1/chat/completions';
  }

  const modelInput = document.getElementById('setting-ai-model');
  if (modelInput && !modelInput.matches(':focus') && !modelInput.value) {
    modelInput.value = state.settings.aiModel || preset.defaultModel;
  }
  if (modelInput) modelInput.placeholder = preset.defaultModel;

  renderAiModelChips(providerId);

  const featuresSec = document.getElementById('ai-features-section');
  if (featuresSec) featuresSec.classList.toggle('is-locked', !unlocked);
}

function syncAiAssistantUI() {
  const unlocked = isAiUnlocked();
  const modelBadge = document.getElementById('ai-panel-model-badge');
  if (modelBadge) {
    const preset = getCurrentAiProviderPreset(state.aiStatus?.provider || state.settings.aiProvider);
    modelBadge.textContent = unlocked
      ? (state.aiStatus?.model || state.settings.aiModel || preset.defaultModel)
      : 'Clé requise';
  }
  const hasMessages = aiAssistantState.history.length > 0;
  document.getElementById('ai-panel-locked')?.classList.toggle('hidden', unlocked);
  document.getElementById('ai-panel-messages')?.classList.toggle('hidden', !unlocked || !hasMessages);
  document.getElementById('ai-panel-form')?.classList.toggle('hidden', !unlocked);
  document.getElementById('ai-context-bar')?.classList.toggle('hidden', !unlocked);
  document.getElementById('omnibox-ai-btn')?.classList.toggle('is-ai-ready', unlocked);
  document.getElementById('top-max-btn')?.classList.toggle('is-ai-ready', unlocked);
  document.getElementById('omnibox-ai-btn')?.classList.toggle('is-open', aiAssistantState.open);
  const topMaxBtn = document.getElementById('top-max-btn');
  if (topMaxBtn) {
    topMaxBtn.classList.toggle('is-open', aiAssistantState.open);
    topMaxBtn.setAttribute('aria-expanded', String(aiAssistantState.open));
  }
  document.getElementById('boost-ai-bar')?.classList.toggle('hidden', !unlocked);

  const hostLabel = getActiveHostLabel();
  const emptyHost = document.getElementById('ai-empty-host');
  if (emptyHost) {
    emptyHost.textContent = hostLabel ? `Page active · ${hostLabel}` : 'Prêt à répondre';
  }
  const pageBtn = document.getElementById('ai-ctx-page-btn');
  if (pageBtn) {
    pageBtn.classList.toggle('is-active', aiAssistantState.includePage);
    pageBtn.setAttribute('aria-pressed', String(aiAssistantState.includePage));
    pageBtn.title = aiAssistantState.includePage
      ? 'Contexte actif : la page est envoyée à Aero IA (cliquer pour désactiver)'
      : 'Cliquer pour envoyer le contenu de cette page à Aero IA';
    const lbl = document.getElementById('ai-ctx-page-label');
    if (lbl) lbl.textContent = hostLabel ? `Lire · ${hostLabel}` : 'Lire la page';
  }
  const tabsBtn = document.getElementById('ai-ctx-tabs-btn');
  if (tabsBtn) {
    tabsBtn.classList.toggle('is-active', aiAssistantState.includeTabs);
    tabsBtn.setAttribute('aria-pressed', String(aiAssistantState.includeTabs));
    tabsBtn.title = aiAssistantState.includeTabs
      ? 'Contexte actif : vos onglets ouverts sont envoyés à Aero IA (cliquer pour désactiver)'
      : 'Cliquer pour inclure la liste de vos onglets ouverts';
  }
  const quickBar = document.getElementById('ai-quick-actions');
  if (quickBar) {
    quickBar.classList.toggle('hidden', !unlocked || hasMessages);
  }
}

function setAiTestFeedback(text, kind = '') {
  const el = document.getElementById('ai-test-feedback');
  if (!el) return;
  if (!text) {
    el.textContent = '';
    el.className = 'ai-test-feedback hidden';
    return;
  }
  el.textContent = text;
  el.className = `ai-test-feedback ${kind ? `is-${kind}` : ''}`.trim();
}

// =============================================
// SAFE DOM MARKDOWN RENDERER (Zero innerHTML)
// =============================================
function appendInlineMarkdown(parent, text) {
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIdx = 0;
  let match;
  while ((match = re.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parent.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      const strong = document.createElement('strong');
      strong.textContent = token.slice(2, -2);
      parent.appendChild(strong);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      const code = document.createElement('code');
      code.textContent = token.slice(1, -1);
      parent.appendChild(code);
    }
    lastIdx = re.lastIndex;
  }
  if (lastIdx < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIdx)));
  }
}

function renderMarkdownSafe(container, rawText) {
  container.replaceChildren();
  const src = String(rawText || '');
  const parts = src.split(/(```[\s\S]*?```)/g);

  parts.forEach(part => {
    if (!part) return;
    if (part.startsWith('```') && part.endsWith('```') && part.length >= 6) {
      const inner = part.slice(3, -3).replace(/^[a-z0-9_-]+\n/i, '');
      const pre = document.createElement('pre');
      pre.className = 'ai-md-pre';
      const code = document.createElement('code');
      code.textContent = inner.replace(/\n$/, '');
      pre.appendChild(code);
      container.appendChild(pre);
      return;
    }

    const lines = part.split(/\r?\n/);
    let listEl = null;
    let listTag = '';
    const flushList = () => {
      if (listEl) {
        container.appendChild(listEl);
        listEl = null;
        listTag = '';
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushList();
        continue;
      }
      const hMatch = line.match(/^#{1,3}\s+(.*)$/);
      if (hMatch) {
        flushList();
        const h = document.createElement('div');
        h.className = 'ai-md-heading';
        appendInlineMarkdown(h, hMatch[1]);
        container.appendChild(h);
        continue;
      }
      const ulMatch = line.match(/^[-*•]\s+(.*)$/);
      if (ulMatch) {
        if (listTag !== 'ul') {
          flushList();
          listEl = document.createElement('ul');
          listTag = 'ul';
        }
        const li = document.createElement('li');
        appendInlineMarkdown(li, ulMatch[1]);
        listEl.appendChild(li);
        continue;
      }
      const olMatch = line.match(/^\d+\.\s+(.*)$/);
      if (olMatch) {
        if (listTag !== 'ol') {
          flushList();
          listEl = document.createElement('ol');
          listTag = 'ol';
        }
        const li = document.createElement('li');
        appendInlineMarkdown(li, olMatch[1]);
        listEl.appendChild(li);
        continue;
      }
      flushList();
      const p = document.createElement('p');
      appendInlineMarkdown(p, line);
      container.appendChild(p);
    }
    flushList();
  });
}

// =============================================
// CONTEXT COLLECTION & CHAT EXECUTION
// =============================================
async function gatherActivePageContext() {
  const tab = getActiveTabForAi();
  if (tab?.url === 'aero:pdf' && typeof getActivePdfTextForAi === 'function') {
    try {
      const text = await getActivePdfTextForAi(tab.id);
      return {
        text: typeof text === 'string' ? text.slice(0, 18000) : '',
        title: tab.title || 'Lecteur PDF',
        url: tab.url
      };
    } catch {
      return { text: '', title: tab.title || 'Lecteur PDF', url: tab.url };
    }
  }
  const wv = getActiveWebview(getFocusedPanel());
  if (!tab || !wv || (typeof isNewTabUrl === 'function' && isNewTabUrl(tab.url))) {
    return { text: '', title: '', url: '' };
  }
  try {
    const guestId = wv.getWebContentsId();
    const text = await window.api.invoke('query-page-text', guestId);
    return {
      text: typeof text === 'string' ? text.slice(0, 18000) : '',
      title: tab.title || '',
      url: tab.url || ''
    };
  } catch {
    return { text: '', title: tab.title || '', url: tab.url || '' };
  }
}

async function gatherAllTabsContext() {
  const spaceTabs = state.tabs
    .filter(t => t.space === state.activeSpace && (typeof isNewTabUrl !== 'function' || !isNewTabUrl(t.url)))
    .slice(0, 20);
  if (!spaceTabs.length) return '';
  const lines = ['Onglets ouverts dans cet espace :'];
  for (const t of spaceTabs) {
    let host = t.url;
    try { host = new URL(t.url).hostname; } catch {}
    lines.push(`- ${t.title || host} (${t.url})`);
  }
  return lines.join('\n');
}

function appendAiMessageBubble(role, text, { mode = 'chat', isError = false, selection = '' } = {}) {
  const list = document.getElementById('ai-panel-messages');
  if (!list) return null;

  const bubble = document.createElement('div');
  bubble.className = `ai-msg ai-msg--${role} ${isError ? 'is-error' : ''}`.trim();

  if (selection && role === 'user') {
    const quote = document.createElement('div');
    quote.className = 'ai-msg-quote';
    quote.textContent = selection.length > 180 ? `${selection.slice(0, 180)}…` : selection;
    bubble.appendChild(quote);
  }

  const body = document.createElement('div');
  body.className = 'ai-msg-body';
  if (role === 'assistant' && !isError) {
    renderMarkdownSafe(body, text);
  } else {
    body.textContent = text;
  }
  bubble.appendChild(body);

  if (role === 'assistant' && !isError && text) {
    const actions = document.createElement('div');
    actions.className = 'ai-msg-actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'ai-msg-action-btn';
    copyBtn.textContent = 'Copier';
    copyBtn.addEventListener('click', () => {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast('Réponse copiée')).catch(() => {});
      }
    });

    const noteBtn = document.createElement('button');
    noteBtn.type = 'button';
    noteBtn.className = 'ai-msg-action-btn';
    noteBtn.textContent = 'Vers une Note';
    noteBtn.addEventListener('click', () => {
      const tab = getActiveTabForAi();
      if (typeof appendSelectionToNote === 'function') {
        appendSelectionToNote(text, tab?.url || '');
      }
    });

    actions.appendChild(copyBtn);
    actions.appendChild(noteBtn);
    bubble.appendChild(actions);
  }

  list.appendChild(bubble);
  list.scrollTop = list.scrollHeight;
  return bubble;
}

async function sendAiChatMessage({ prompt, mode = 'chat', selectionText = '', displayPrompt = '' } = {}) {
  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt && !selectionText) return;

  if (!isAiUnlocked()) {
    openAiSidebar();
    syncAiAssistantUI();
    return;
  }
  if (aiAssistantState.busy) return;

  aiAssistantState.busy = true;
  const sendBtn = document.getElementById('ai-panel-send');
  if (sendBtn) sendBtn.disabled = true;

  const userLabel = displayPrompt || cleanPrompt;
  appendAiMessageBubble('user', userLabel, { mode, selection: selectionText });
  const userEntry = { role: 'user', content: selectionText ? `${cleanPrompt}\n\n« ${selectionText.slice(0, 4000)} »` : cleanPrompt };
  aiAssistantState.history.push(userEntry);
  if (aiAssistantState.history.length > 20) aiAssistantState.history = aiAssistantState.history.slice(-20);
  syncAiAssistantUI();

  const typing = appendAiMessageBubble('assistant', 'Réflexion…', { mode });
  if (typing) typing.classList.add('is-loading');

  try {
    const contextParts = [];
    let pageTitle = '';
    let pageUrl = '';

    if (selectionText) {
      contextParts.push(`Extrait sélectionné :\n${selectionText.slice(0, 12000)}`);
      const tab = getActiveTabForAi();
      pageTitle = tab?.title || '';
      pageUrl = tab?.url || '';
    } else if (aiAssistantState.includePage) {
      const pageCtx = await gatherActivePageContext();
      if (pageCtx.text) contextParts.push(pageCtx.text);
      pageTitle = pageCtx.title;
      pageUrl = pageCtx.url;
    }

    if (aiAssistantState.includeTabs) {
      const tabsCtx = await gatherAllTabsContext();
      if (tabsCtx) contextParts.push(tabsCtx);
    }

    const res = await window.api.invoke('ask-ai', {
      mode,
      prompt: cleanPrompt,
      context: contextParts.join('\n\n').slice(0, 24000),
      pageTitle,
      pageUrl,
      messages: mode === 'chat' ? aiAssistantState.history.slice(-12) : undefined
    });

    typing?.remove();
    if (res && res.answer) {
      aiAssistantState.history.push({ role: 'assistant', content: res.answer });
      appendAiMessageBubble('assistant', res.answer, { mode });
    } else {
      if (aiAssistantState.history[aiAssistantState.history.length - 1] === userEntry) {
        aiAssistantState.history.pop();
      }
      appendAiMessageBubble('assistant', res?.error || 'Impossible d’obtenir une réponse pour le moment.', { mode, isError: true });
    }
  } catch {
    if (aiAssistantState.history[aiAssistantState.history.length - 1] === userEntry) {
      aiAssistantState.history.pop();
    }
    typing?.remove();
    appendAiMessageBubble('assistant', 'Erreur lors de la communication avec Aero IA.', { mode, isError: true });
  } finally {
    aiAssistantState.busy = false;
    if (sendBtn) sendBtn.disabled = false;
  }
}

function openAiSidebar({ focusInput = true } = {}) {
  const drawer = document.getElementById('ai-sidebar');
  const resizer = document.getElementById('ai-sidebar-resizer');
  if (!drawer) return;
  aiAssistantState.open = true;
  drawer.classList.remove('hidden');
  resizer?.classList.remove('hidden');
  document.documentElement.style.setProperty('--ai-sidebar-width', `${aiAssistantState.sidebarWidth}px`);
  syncAiAssistantUI();
  if (typeof syncDevToolsBounds === 'function') syncDevToolsBounds();
  if (focusInput && isAiUnlocked()) {
    requestAnimationFrame(() => document.getElementById('ai-panel-input')?.focus());
  }
}

function closeAiSidebar() {
  const drawer = document.getElementById('ai-sidebar');
  const resizer = document.getElementById('ai-sidebar-resizer');
  if (!drawer) return;
  aiAssistantState.open = false;
  drawer.classList.add('hidden');
  resizer?.classList.add('hidden');
  if (typeof syncDevToolsBounds === 'function') syncDevToolsBounds();
}

function toggleAiSidebar() {
  if (aiAssistantState.open) closeAiSidebar();
  else openAiSidebar();
}

function resetAiConversation() {
  aiAssistantState.history = [];
  const list = document.getElementById('ai-panel-messages');
  if (list) list.replaceChildren();
  syncAiAssistantUI();
}

function runAiActionOnPage(mode = 'summarize') {
  const labels = {
    summarize: { display: 'Résumer cette page', prompt: 'Résume cette page de façon claire et concise.' },
    keypoints: { display: 'Extraire les points clés', prompt: 'Extrais les points clés essentiels de cette page.' },
    translate: { display: 'Traduire en français', prompt: 'Traduis le contenu principal de cette page en français.' },
    explain: { display: 'Expliquer simplement', prompt: 'Explique simplement le contenu de cette page.' }
  };
  const cfg = labels[mode] || labels.summarize;
  openAiSidebar({ focusInput: false });
  if (!isAiUnlocked()) return;
  aiAssistantState.includePage = true;
  syncAiAssistantUI();
  sendAiChatMessage({ prompt: cfg.prompt, displayPrompt: cfg.display, mode });
}

function runAiActionOnSelection(mode = 'explain', text = '') {
  const clean = String(text || '').trim();
  if (!clean) return;
  const labels = {
    explain: { display: 'Expliquer la sélection', prompt: 'Explique clairement cet extrait.' },
    summarize: { display: 'Résumer la sélection', prompt: 'Résume brièvement cet extrait.' },
    translate: { display: 'Traduire en français', prompt: 'Traduis cet extrait en français.' },
    rewrite: { display: 'Reformuler / Corriger', prompt: 'Reformule et corrige cet extrait en français.' }
  };
  const cfg = labels[mode] || labels.explain;
  openAiSidebar({ focusInput: false });
  if (!isAiUnlocked()) return;
  sendAiChatMessage({ prompt: cfg.prompt, displayPrompt: cfg.display, mode, selectionText: clean });
}

// =============================================
// SETUP: SETTINGS & PANEL LISTENERS
// =============================================
function setupAiSettingsUI() {
  const provSelect = document.getElementById('setting-ai-provider');
  const modelInput = document.getElementById('setting-ai-model');
  const endpointInput = document.getElementById('setting-ai-endpoint');
  const keyInput = document.getElementById('setting-ai-key');
  const saveKeyBtn = document.getElementById('btn-save-ai-key');
  const clearKeyBtn = document.getElementById('btn-clear-ai-key');
  const testBtn = document.getElementById('btn-test-ai');
  const toggleKeyBtn = document.getElementById('btn-toggle-ai-key');
  const openAiBtn = document.getElementById('btn-open-ai-from-settings');

  provSelect?.addEventListener('change', () => {
    const nextProv = provSelect.value;
    const preset = getCurrentAiProviderPreset(nextProv);
    state.settings.aiProvider = nextProv;
    state.settings.aiModel = preset.defaultModel;
    if (modelInput) modelInput.value = preset.defaultModel;
    if (nextProv === 'ollama' || nextProv === 'lmstudio') {
      state.settings.aiEndpoint = preset.endpoint;
      if (endpointInput) endpointInput.value = preset.endpoint;
    } else if (nextProv !== 'custom') {
      state.settings.aiEndpoint = '';
      if (endpointInput) endpointInput.value = '';
    }
    setAiTestFeedback('');
    saveSettings();
    setTimeout(refreshAiStatus, 30);
  });

  modelInput?.addEventListener('change', () => {
    state.settings.aiModel = modelInput.value.trim();
    saveSettings();
    renderAiModelChips(state.settings.aiProvider);
    setTimeout(refreshAiStatus, 30);
  });

  endpointInput?.addEventListener('change', () => {
    const val = endpointInput.value.trim();
    state.settings.aiEndpoint = (!val || isInputUrl(val)) ? (val ? formatUrl(val) : '') : '';
    endpointInput.value = state.settings.aiEndpoint;
    saveSettings();
    setTimeout(refreshAiStatus, 30);
  });

  toggleKeyBtn?.addEventListener('click', () => {
    if (!keyInput) return;
    keyInput.type = keyInput.type === 'password' ? 'text' : 'password';
    toggleKeyBtn.setAttribute('aria-pressed', String(keyInput.type === 'text'));
  });

  const persistTypedAiKey = async ({ silentToast = false } = {}) => {
    const rawKey = (keyInput?.value || '').trim();
    if (!rawKey) {
      if (!silentToast) {
        showToast('Saisissez une clé API à enregistrer.');
        keyInput?.focus();
      }
      return false;
    }
    if (saveKeyBtn) saveKeyBtn.disabled = true;
    try {
      const res = await window.api.invoke('save-ai-key', { apiKey: rawKey });
      if (res?.ok) {
        state.aiStatus = res;
        if (keyInput) {
          keyInput.value = '';
          keyInput.type = 'password';
        }
        setAiTestFeedback('Clé enregistrée de façon sécurisée.', 'ok');
        if (!silentToast) showToast('Clé API enregistrée — Aero IA débloqué !');
        syncAiSettingsUI();
        syncAiAssistantUI();
        return true;
      }
      setAiTestFeedback('Impossible d’enregistrer la clé API.', 'error');
      return false;
    } catch {
      setAiTestFeedback('Impossible d’enregistrer la clé API.', 'error');
      return false;
    } finally {
      if (saveKeyBtn) saveKeyBtn.disabled = false;
    }
  };

  saveKeyBtn?.addEventListener('click', () => {
    persistTypedAiKey();
  });

  keyInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      persistTypedAiKey();
    }
  });

  clearKeyBtn?.addEventListener('click', async () => {
    const ok = await showAeroConfirm({
      title: 'Retirer la clé API ?',
      message: 'La clé enregistrée sera supprimée de cet appareil et les fonctions IA distantes seront désactivées.',
      confirmLabel: 'Retirer',
      danger: true
    });
    if (!ok) return;
    const res = await window.api.invoke('save-ai-key', { apiKey: '' }).catch(() => null);
    if (res?.ok) {
      state.aiStatus = res;
      if (keyInput) keyInput.value = '';
      setAiTestFeedback('');
      showToast('Clé API retirée');
      syncAiSettingsUI();
      syncAiAssistantUI();
    }
  });

  testBtn?.addEventListener('click', async () => {
    testBtn.disabled = true;
    setAiTestFeedback('Test de connexion…');
    try {
      const typedKey = (keyInput?.value || '').trim();
      const res = await window.api.invoke('test-ai-connection', {
        provider: state.settings.aiProvider || 'gemini',
        endpoint: state.settings.aiEndpoint || '',
        model: (modelInput?.value || state.settings.aiModel || '').trim(),
        apiKey: typedKey
      });
      if (res?.ok) {
        if (typedKey) {
          const saved = await persistTypedAiKey({ silentToast: true });
          setAiTestFeedback(
            saved ? `Connexion réussie (${res.latencyMs} ms) — clé enregistrée` : `Connexion réussie (${res.latencyMs} ms)`,
            'ok'
          );
        } else {
          setAiTestFeedback(`Connexion réussie (${res.latencyMs} ms)`, 'ok');
        }
      } else {
        setAiTestFeedback(res?.error || 'Échec du test de connexion.', 'error');
      }
    } catch {
      setAiTestFeedback('Échec du test de connexion.', 'error');
    } finally {
      testBtn.disabled = false;
    }
  });

  openAiBtn?.addEventListener('click', () => {
    document.getElementById('settings-modal')?.classList.remove('show');
    openAiSidebar();
  });

  const featureBindings = [
    ['setting-ai-sidebar', 'aiSidebarEnabled'],
    ['setting-ai-ask-page', 'aiAskPageEnabled'],
    ['setting-ai-tidy-tabs', 'aiTidyTabsEnabled'],
    ['setting-ai-preview', 'aiPreviewEnabled'],
    ['setting-ai-selection', 'aiSelectionActionsEnabled']
  ];
  for (const [id, key] of featureBindings) {
    document.getElementById(id)?.addEventListener('change', e => {
      state.settings[key] = e.target.checked;
      saveSettings();
    });
  }
}

function setupAiSidebarResizer() {
  const handle = document.getElementById('ai-sidebar-resizer');
  const drawer = document.getElementById('ai-sidebar');
  if (!handle || !drawer) return;

  handle.addEventListener('pointerdown', e => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = drawer.offsetWidth || aiAssistantState.sidebarWidth;
    handle.classList.add('dragging');
    handle.setPointerCapture(e.pointerId);

    const onMove = ev => {
      const next = Math.max(300, Math.min(560, startW + (startX - ev.clientX)));
      aiAssistantState.sidebarWidth = next;
      document.documentElement.style.setProperty('--ai-sidebar-width', `${next}px`);
      if (typeof syncDevToolsBounds === 'function') syncDevToolsBounds();
    };
    const onUp = () => {
      handle.classList.remove('dragging');
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  });
}

function setupAiAssistant() {
  setupAiSettingsUI();
  setupAiSidebarResizer();

  document.getElementById('omnibox-ai-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    toggleAiSidebar();
  });
  document.getElementById('ai-panel-close')?.addEventListener('click', closeAiSidebar);
  document.getElementById('ai-panel-reset')?.addEventListener('click', resetAiConversation);
  document.getElementById('ai-panel-settings')?.addEventListener('click', () => {
    if (typeof openSettingsModal === 'function') openSettingsModal('ai');
  });
  document.getElementById('ai-panel-go-settings')?.addEventListener('click', () => {
    if (typeof openSettingsModal === 'function') openSettingsModal('ai');
  });

  document.getElementById('ai-ctx-page-btn')?.addEventListener('click', () => {
    aiAssistantState.includePage = !aiAssistantState.includePage;
    syncAiAssistantUI();
  });
  document.getElementById('ai-ctx-tabs-btn')?.addEventListener('click', () => {
    aiAssistantState.includeTabs = !aiAssistantState.includeTabs;
    syncAiAssistantUI();
  });

  document.querySelectorAll('#ai-quick-actions [data-ai-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      runAiActionOnPage(btn.dataset.aiMode);
    });
  });

  const form = document.getElementById('ai-panel-form');
  const input = document.getElementById('ai-panel-input');
  form?.addEventListener('submit', e => {
    e.preventDefault();
    const val = (input?.value || '').trim();
    if (!val) return;
    if (input) input.value = '';
    sendAiChatMessage({ prompt: val, mode: 'chat' });
  });
  input?.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      form?.dispatchEvent(new Event('submit', { cancelable: true }));
    }
  });

  refreshAiStatus();
}
