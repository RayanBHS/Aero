// =============================================
// AERO BROWSER — Arc Boosts (Site Restyler & Element Zapper)
// =============================================

function getBoostHost(url) {
  try {
    const u = new URL(url);
    return /^https?:$/i.test(u.protocol) ? u.hostname.toLowerCase() : '';
  } catch {
    return '';
  }
}

function findBoost(host) {
  if (!host) return null;
  return state.boosts.find(b => b.host === host) || null;
}

function ensureBoost(host) {
  let b = findBoost(host);
  if (!b) {
    b = { host, css: '', js: '', font: '', tint: '', invert: false, zaps: [] };
    state.boosts.push(b);
  }
  return b;
}

function isBoostEmpty(b) {
  return !b.css?.trim() && !b.js?.trim() && !b.font && !b.tint && !b.invert && (!b.zaps || b.zaps.length === 0);
}

function compileBoostCSS(b) {
  if (!b || isBoostEmpty(b)) return '';
  const rules = [];
  if (b.invert) {
    rules.push('html { filter: invert(0.92) hue-rotate(180deg) !important; background: #111 !important; }');
    rules.push('img, video, picture, canvas, iframe, svg { filter: invert(1) hue-rotate(180deg) !important; }');
  }
  if (b.tint) {
    rules.push(`body::after { content: ""; position: fixed; inset: 0; pointer-events: none; z-index: 2147483646; background: ${b.tint}; mix-blend-mode: color; opacity: 0.16; }`);
  }
  if (b.font) {
    const stack = b.font === 'serif'
      ? 'Georgia, "Times New Roman", serif'
      : b.font === 'mono'
        ? '"Cascadia Code", Consolas, monospace'
        : b.font === 'sans'
          ? 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
          : '';
    if (stack) rules.push(`body, p, li, article, div, span, h1, h2, h3, h4 { font-family: ${stack} !important; }`);
  }
  if (Array.isArray(b.zaps) && b.zaps.length) {
    rules.push(`${b.zaps.join(', ')} { display: none !important; }`);
  }
  if (b.css?.trim()) {
    rules.push(b.css);
  }
  return rules.join('\n');
}

async function applyBoostToWebview(wv, url) {
  if (!wv) return;
  const host = getBoostHost(url);
  const boost = findBoost(host);
  try {
    if (wv._boostCssKey) {
      await wv.removeInsertedCSS(wv._boostCssKey).catch(() => {});
      wv._boostCssKey = null;
    }
    const css = compileBoostCSS(boost);
    if (css) {
      wv._boostCssKey = await wv.insertCSS(css);
    }
    if (boost?.js?.trim()) {
      window.api.invoke('apply-boost-js', { id: wv.getWebContentsId(), code: boost.js }).catch(() => {});
    }
  } catch {}
  updateBoostIndicator();
}

function refreshBoostForHost(host) {
  document.querySelectorAll('webview').forEach(wv => {
    const t = state.tabs.find(item => item.id === wv.dataset.id);
    if (t && getBoostHost(t.url) === host) {
      applyBoostToWebview(wv, t.url);
    }
  });
}

function updateBoostIndicator() {
  const btn = document.getElementById('omnibox-boost-btn');
  if (!btn) return;
  const tab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
  const host = tab ? getBoostHost(tab.url) : '';
  const boost = findBoost(host);
  btn.classList.toggle('active', !!(boost && !isBoostEmpty(boost)));
}

let activeBoostHost = '';

const BOOST_FONT_LABELS = {
  '': 'Originale du site',
  sans: 'Inter / Moderne',
  serif: 'Georgia / Lecture',
  mono: 'Monospace / Code'
};

function syncBoostFontButton(fontVal = '') {
  const btn = document.getElementById('boost-font-btn');
  if (btn) btn.textContent = BOOST_FONT_LABELS[fontVal] || BOOST_FONT_LABELS[''];
}

function openBoostPanel() {
  const panel = document.getElementById('boost-panel');
  const tab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
  const host = tab ? getBoostHost(tab.url) : '';
  if (!panel || !host) return showToast('Ouvrez un site web pour créer un Boost.');

  activeBoostHost = host;
  const b = findBoost(host) || { host, css: '', js: '', font: '', tint: '', invert: false, zaps: [] };

  document.getElementById('boost-host-label').textContent = host;
  document.getElementById('boost-invert-toggle').checked = !!b.invert;
  document.getElementById('boost-font-select').value = b.font || '';
  syncBoostFontButton(b.font || '');
  document.getElementById('boost-tint-color').value = b.tint || '#6366f1';
  document.getElementById('boost-tint-enabled').checked = !!b.tint;
  document.getElementById('boost-css-input').value = b.css || '';
  document.getElementById('boost-js-input').value = b.js || '';
  document.getElementById('boost-zap-count').textContent = `${(b.zaps || []).length} élément(s) masqué(s)`;

  panel.classList.add('show');
}

function closeBoostPanel() {
  document.getElementById('boost-panel')?.classList.remove('show');
}

function persistCurrentBoostFromUI() {
  if (!activeBoostHost) return;
  const b = ensureBoost(activeBoostHost);
  b.invert = document.getElementById('boost-invert-toggle').checked;
  b.font = document.getElementById('boost-font-select').value;
  const tintOn = document.getElementById('boost-tint-enabled').checked;
  b.tint = tintOn ? document.getElementById('boost-tint-color').value : '';
  b.css = document.getElementById('boost-css-input').value;
  b.js = document.getElementById('boost-js-input').value;

  if (isBoostEmpty(b)) {
    state.boosts = state.boosts.filter(item => item.host !== activeBoostHost);
  }
  saveBoosts();
  refreshBoostForHost(activeBoostHost);
}

function setupBoostPanel() {
  document.getElementById('omnibox-boost-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    const panel = document.getElementById('boost-panel');
    if (panel?.classList.contains('show')) closeBoostPanel();
    else openBoostPanel();
  });
  document.getElementById('boost-close-btn')?.addEventListener('click', closeBoostPanel);

  document.getElementById('boost-font-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    const sel = document.getElementById('boost-font-select');
    if (!sel || typeof openModePickerPopup !== 'function') return;
    openModePickerPopup({
      title: 'Typographie du Boost',
      anchorEl: e.currentTarget,
      currentValue: sel.value || '',
      items: [
        { value: '', label: 'Originale du site', desc: 'Conserver la police du site' },
        { value: 'sans', label: 'Inter / Moderne', desc: 'Sans-serif lisible et moderne' },
        { value: 'serif', label: 'Georgia / Lecture', desc: 'Serif confortable pour longs textes' },
        { value: 'mono', label: 'Monospace / Code', desc: 'Police à chasse fixe' }
      ],
      onSelect: val => {
        sel.value = val;
        syncBoostFontButton(val);
        persistCurrentBoostFromUI();
      }
    });
  });

  for (const id of ['boost-invert-toggle', 'boost-font-select', 'boost-tint-color', 'boost-tint-enabled']) {
    document.getElementById(id)?.addEventListener('change', persistCurrentBoostFromUI);
  }
  document.getElementById('boost-css-input')?.addEventListener('input', persistCurrentBoostFromUI);
  document.getElementById('boost-apply-js-btn')?.addEventListener('click', () => {
    persistCurrentBoostFromUI();
    showToast('Boost appliqué sur ' + activeBoostHost);
  });

  document.getElementById('boost-zap-btn')?.addEventListener('click', async () => {
    const wv = getActiveWebview(getFocusedPanel());
    const tab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
    const host = tab ? getBoostHost(tab.url) : '';
    if (!wv || !host) return;
    closeBoostPanel();
    showToast('Cliquez sur un élément de la page à masquer (Échap pour annuler)');
    try {
      const selector = await window.api.invoke('start-zap', wv.getWebContentsId());
      if (selector) {
        const b = ensureBoost(host);
        if (!b.zaps.includes(selector)) b.zaps.push(selector);
        saveBoosts();
        refreshBoostForHost(host);
        showToast('Élément masqué via Zap !');
      }
    } catch {}
  });

  document.getElementById('boost-reset-zaps-btn')?.addEventListener('click', () => {
    if (!activeBoostHost) return;
    const b = findBoost(activeBoostHost);
    if (!b) return;
    b.zaps = [];
    document.getElementById('boost-zap-count').textContent = '0 élément(s) masqué(s)';
    if (isBoostEmpty(b)) state.boosts = state.boosts.filter(item => item.host !== activeBoostHost);
    saveBoosts();
    refreshBoostForHost(activeBoostHost);
    showToast('Éléments masqués restaurés');
  });

  document.getElementById('boost-reset-all-btn')?.addEventListener('click', () => {
    if (!activeBoostHost) return;
    state.boosts = state.boosts.filter(item => item.host !== activeBoostHost);
    saveBoosts();
    refreshBoostForHost(activeBoostHost);
    closeBoostPanel();
    showToast('Boost réinitialisé pour ' + activeBoostHost);
  });
}
