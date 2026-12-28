// =============================================
// AERO BROWSER — Arc Max (Tidy Tabs, Ask on Page, 5-Second Previews)
// =============================================

const STOP_WORDS = new Set([
  'le','la','les','un','une','des','de','du','dans','sur','pour','avec','sans','est','sont',
  'que','qui','quoi','quel','quelle','quels','quelles','comment','pourquoi','cette','cet','ces',
  'the','and','for','with','what','how','why','from','this','that','are','was','were'
]);

function classifyTabCategory(tab) {
  const hay = `${tab.url} ${tab.title}`.toLowerCase();
  if (/(github|gitlab|stackoverflow|developer\.mozilla|localhost|127\.0\.0\.1|npm|docs\.|api\.)/.test(hay)) return '1_Dev & Docs';
  if (/(youtube|twitch|spotify|netflix|soundcloud|vimeo|music)/.test(hay)) return '2_Médias';
  if (/(google\.com\/search|duckduckgo|bing\.com\/search|qwant|wikipedia)/.test(hay)) return '3_Recherche';
  if (/(mail|gmail|outlook|slack|discord|teams|linkedin|notion|figma)/.test(hay)) return '4_Productivité';
  if (/(amazon|ebay|fnac|cdiscount|shop|store|cart)/.test(hay)) return '5_Shopping';
  return '6_Web';
}

async function tidyOpenTabs() {
  const space = state.activeSpace;
  const todayTabs = state.tabs.filter(t => !t.favorite && !t.pinned && t.space === space);
  if (todayTabs.length < 2) {
    return showToast('Ouvrez au moins 2 onglets pour les ranger.');
  }

  // Try AI grouping when unlocked & enabled
  if (typeof isAiUnlocked === 'function' && isAiUnlocked() && state.settings.aiTidyTabsEnabled !== false) {
    try {
      const payloadTabs = todayTabs.slice(0, 60).map(t => {
        let host = '';
        try { host = new URL(t.url).hostname.replace(/^www\./i, ''); } catch {}
        return { id: String(t.id), title: String(t.title || '').slice(0, 300), host: host.slice(0, 253) };
      });
      const aiRes = await window.api.invoke('ai-tidy-tabs', { tabs: payloadTabs });
      if (aiRes?.ok && Array.isArray(aiRes.order) && aiRes.order.length >= 2) {
        const byId = new Map(todayTabs.map(t => [String(t.id), t]));
        const reordered = [];
        for (const tid of aiRes.order) {
          const match = byId.get(tid);
          if (match) { reordered.push(match); byId.delete(tid); }
        }
        for (const rest of byId.values()) reordered.push(rest);
        let cursor = 0;
        state.tabs = state.tabs.map(tab => {
          if (!tab.favorite && !tab.pinned && tab.space === space) return reordered[cursor++];
          return tab;
        });
        renderTabs();
        saveTabs();
        const catLabel = Array.isArray(aiRes.categories) && aiRes.categories.length
          ? aiRes.categories.join(', ')
          : 'IA';
        showToast(`Tidy Tabs IA : ${todayTabs.length} onglets rangés (${catLabel})`);
        return;
      }
    } catch {}
  }

  const buckets = new Map();
  todayTabs.forEach(t => {
    const cat = classifyTabCategory(t);
    buckets.set(cat, (buckets.get(cat) || 0) + 1);
  });

  const sortedToday = [...todayTabs].sort((a, b) => {
    const ca = classifyTabCategory(a);
    const cb = classifyTabCategory(b);
    if (ca !== cb) return ca.localeCompare(cb);
    try {
      return new URL(a.url).hostname.localeCompare(new URL(b.url).hostname);
    } catch {
      return a.title.localeCompare(b.title);
    }
  });

  let cursor = 0;
  state.tabs = state.tabs.map(tab => {
    if (!tab.favorite && !tab.pinned && tab.space === space) {
      return sortedToday[cursor++];
    }
    return tab;
  });

  renderTabs();
  saveTabs();
  const labels = [...buckets.keys()].map(k => k.split('_')[1]).join(', ');
  showToast(`Tidy Tabs : ${todayTabs.length} onglets rangés (${labels})`);
}

async function answerQuestionOnText(question, pageText) {
  if (!pageText || pageText.length < 20) {
    return 'Cette page contient trop peu de texte lisible pour répondre.';
  }

  // Try configured AI endpoint first (when unlocked & enabled)
  if (state.settings.aiAskPageEnabled !== false) {
    try {
      const remote = await window.api.invoke('ask-ai', { prompt: question, context: pageText, mode: 'ask' });
      if (remote && remote.answer) return remote.answer;
    } catch {}
  }

  // Instant local extractive fallback (100% offline, zero API key required)
  const sentences = pageText
    .split(/(?<=[.!?])\s+|\n+/)
    .map(s => s.trim())
    .filter(s => s.length >= 30 && s.length <= 420);

  if (!sentences.length) {
    return pageText.slice(0, 320) + (pageText.length > 320 ? '…' : '');
  }

  const lowerQ = question.toLowerCase();
  if (/^(r[ée]sume|r[ée]sum[ée]|summary|tldr|synth[èe]se)/i.test(lowerQ)) {
    return 'Résumé rapide : ' + sentences.slice(0, 3).join(' ');
  }

  const terms = lowerQ
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOP_WORDS.has(w));

  if (!terms.length) {
    return sentences.slice(0, 2).join(' ');
  }

  const scored = sentences.map((sentence, idx) => {
    const sLow = sentence.toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (sLow.includes(term)) score += 3;
    }
    if (idx < 5) score += 0.5;
    return { sentence, score };
  }).sort((a, b) => b.score - a.score);

  if (scored[0].score === 0) {
    return 'Aucun passage exact trouvé ; aperçu de la page : ' + sentences.slice(0, 2).join(' ');
  }
  return scored.filter(s => s.score > 0).slice(0, 2).map(s => s.sentence).join(' ');
}

// --- 5-SECOND PREVIEWS ---
let previewTimer = null;

async function showFiveSecPreview(url, x = 240, y = 120) {
  if (state.settings.fiveSecPreviewEnabled === false) return;
  const card = document.getElementById('five-sec-preview');
  const titleEl = document.getElementById('five-sec-title');
  const bodyEl = document.getElementById('five-sec-body');
  if (!card || !titleEl || !bodyEl) return;

  titleEl.textContent = 'Aperçu 5 secondes…';
  bodyEl.textContent = 'Chargement du résumé de la page…';
  card.classList.remove('hidden');

  const maxX = window.innerWidth - 320;
  const maxY = window.innerHeight - 160;
  card.style.left = `${Math.max(12, Math.min(maxX, x + 12))}px`;
  card.style.top = `${Math.max(12, Math.min(maxY, y + 12))}px`;

  const res = await window.api.invoke('preview-url', url).catch(() => null);
  if (!res) {
    hideFiveSecPreview();
    return;
  }
  titleEl.textContent = res.title || url;
  bodyEl.textContent = res.summary || '';
  if (res.summary && typeof isAiUnlocked === 'function' && isAiUnlocked() && state.settings.aiPreviewEnabled !== false) {
    try {
      const aiRes = await window.api.invoke('ask-ai', {
        mode: 'preview',
        prompt: 'Résume cette page en 1 ou 2 phrases courtes.',
        context: res.summary,
        pageTitle: res.title || '',
        pageUrl: url,
        maxTokens: 140
      });
      if (aiRes?.answer && !card.classList.contains('hidden')) {
        bodyEl.textContent = aiRes.answer;
      }
    } catch {}
  }
}

function hideFiveSecPreview() {
  clearTimeout(previewTimer);
  document.getElementById('five-sec-preview')?.classList.add('hidden');
}

function setupArcMax() {
  document.getElementById('tidy-tabs-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    tidyOpenTabs();
  });
  document.getElementById('five-sec-close')?.addEventListener('click', hideFiveSecPreview);

  // Shift + Hover on any sidebar tab or favorite triggers 5-Second Preview
  const sidebar = document.getElementById('sidebar');
  if (sidebar) {
    sidebar.addEventListener('pointerover', e => {
      if (!e.shiftKey || state.settings.fiveSecPreviewEnabled === false) return;
      const item = e.target.closest('[data-id]');
      if (!item) return;
      const tab = state.tabs.find(t => t.id === item.dataset.id);
      if (!tab || !/^https?:\/\//i.test(tab.url)) return;
      clearTimeout(previewTimer);
      const rect = item.getBoundingClientRect();
      previewTimer = setTimeout(() => {
        showFiveSecPreview(tab.url, rect.right + 6, rect.top);
      }, 420);
    });
    sidebar.addEventListener('pointerout', e => {
      if (e.target.closest('[data-id]')) clearTimeout(previewTimer);
    });
  }
}
