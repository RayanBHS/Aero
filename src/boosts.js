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

function sanitizeGeneratedBoostCss(rawCss) {
  if (typeof rawCss !== 'string' || !rawCss) return '';
  let css = rawCss.replace(/^```(?:css)?\s*/i, '').replace(/\s*```$/i, '').trim();
  css = css.replace(/@import\b[^;]*(?:;|$)/gi, '');
  css = css.replace(/expression\s*\([^)]*\)/gi, 'none');
  css = css.replace(/-moz-binding\s*:[^;]*(?:;|$)/gi, '');
  css = css.replace(/url\(\s*(['"]?)([\s\S]*?)\1\s*\)/gi, (_m, _q, inner) => {
    const val = String(inner || '').trim();
    if (/^#[a-z0-9_-]+$/i.test(val)) return `url(${val})`;
    if (/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(val)) return `url("${val}")`;
    return 'none';
  });
  return css.trim();
}

async function applyBoostToWebview(wv, url, { applyJs = true } = {}) {
  if (!wv) return;
  const host = getBoostHost(url);
  const boost = findBoost(host);
  if (!boost && !wv._boostCssKey) {
    if (typeof getActiveWebview === 'function' && wv === getActiveWebview()) updateBoostIndicator();
    return;
  }
  try {
    if (wv._boostCssKey) {
      await wv.removeInsertedCSS(wv._boostCssKey).catch(() => {});
      wv._boostCssKey = null;
    }
    const css = compileBoostCSS(boost);
    if (css) {
      wv._boostCssKey = await wv.insertCSS(css);
    }
    if (applyJs && boost?.js?.trim()) {
      window.api.invoke('apply-boost-js', { id: wv.getWebContentsId(), code: boost.js }).catch(() => {});
    }
  } catch {}
  updateBoostIndicator();
  if (state.splitActive) {
    try {
      window.api.send('request-guest-top-color', { id: wv.getWebContentsId(), force: true });
    } catch {}
  }
}

function refreshBoostForHost(host, { applyJs = false } = {}) {
  document.querySelectorAll('webview').forEach(wv => {
    const t = state.tabs.find(item => item.id === wv.dataset.id);
    if (t && getBoostHost(t.url) === host) {
      applyBoostToWebview(wv, t.url, { applyJs });
    }
  });
}

function updateBoostIndicator() {
  const tab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
  const host = tab ? getBoostHost(tab.url) : '';
  const boost = findBoost(host);
  const isActive = !!(boost && !isBoostEmpty(boost));
  document.getElementById('omnibox-boost-btn')?.classList.toggle('active', isActive);
  document.getElementById('top-boost-btn')?.classList.toggle('active', isActive);
}

let activeBoostHost = '';

function syncBoostFontPills(fontVal = '') {
  const val = String(fontVal || '');
  const sel = document.getElementById('boost-font-select');
  if (sel && sel.value !== val) sel.value = val;
  document.querySelectorAll('#boost-panel .boost-font-pill[data-font]').forEach(btn => {
    const active = btn.dataset.font === val;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function syncBoostTintSwatches(tintVal = '#6366f1', enabled = false) {
  const hex = String(tintVal || '#6366f1').toLowerCase();
  const picker = document.getElementById('boost-tint-color');
  if (picker && picker.value.toLowerCase() !== hex) picker.value = hex;
  const strip = document.querySelector('#boost-panel .boost-swatches');
  if (strip) strip.classList.toggle('is-disabled', !enabled);
  document.querySelectorAll('#boost-panel .boost-swatch[data-tint]').forEach(btn => {
    const active = enabled && btn.dataset.tint.toLowerCase() === hex;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function syncBoostZapUI(count = 0) {
  const n = Math.max(0, Number(count) || 0);
  const label = document.getElementById('boost-zap-count');
  if (label) {
    label.textContent = n === 0
      ? 'Aucun élément masqué'
      : (n === 1 ? '1 élément masqué' : `${n} éléments masqués`);
  }
  const resetBtn = document.getElementById('boost-reset-zaps-btn');
  if (resetBtn) resetBtn.classList.toggle('hidden', n === 0);
}

function syncBoostCodeSection(css = '', js = '', { autoOpen = false } = {}) {
  const hasCode = Boolean((css && css.trim()) || (js && js.trim()));
  const dot = document.getElementById('boost-code-dot');
  if (dot) dot.classList.toggle('hidden', !hasCode);
  if (autoOpen) {
    const section = document.querySelector('#boost-panel .boost-code-section');
    const body = document.getElementById('boost-code-body');
    const toggle = document.getElementById('boost-code-toggle');
    if (section) section.classList.toggle('is-open', hasCode);
    if (body) body.classList.toggle('hidden', !hasCode);
    if (toggle) toggle.setAttribute('aria-expanded', String(hasCode));
  }
}

function setBoostCodeTab(tabName = 'css') {
  const tab = tabName === 'js' ? 'js' : 'css';
  document.querySelectorAll('#boost-panel .boost-code-tab').forEach(btn => {
    const active = btn.dataset.codeTab === tab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.getElementById('boost-css-input')?.classList.toggle('hidden', tab !== 'css');
  document.getElementById('boost-js-input')?.classList.toggle('hidden', tab !== 'js');
}

function positionBoostPanel(anchorEl = null) {
  const panel = document.getElementById('boost-panel');
  const container = panel?.offsetParent || document.getElementById('split-container');
  if (!panel || !container) return;

  const shell = document.getElementById('app-shell');
  const isTop = shell?.classList.contains('tabs-top');
  const isRight = shell?.classList.contains('sidebar-right');
  const trigger = anchorEl || document.getElementById(isTop ? 'top-boost-btn' : 'omnibox-boost-btn');
  const containerRect = container.getBoundingClientRect();
  const w = panel.offsetWidth || 310;
  const h = panel.offsetHeight || 360;

  let left = 10;
  let top = 10;
  const anchorRect = trigger && trigger.offsetParent !== null ? trigger.getBoundingClientRect() : null;

  if (isTop && anchorRect) {
    left = anchorRect.right - containerRect.left - w;
    top = anchorRect.bottom - containerRect.top + 8;
  } else if (isRight) {
    left = containerRect.width - w - 10;
    top = anchorRect ? anchorRect.top - containerRect.top : 10;
  } else {
    left = 10;
    top = anchorRect ? anchorRect.top - containerRect.top : 10;
  }

  left = Math.max(8, Math.min(Math.max(8, containerRect.width - w - 8), left));
  top = Math.max(8, Math.min(Math.max(8, containerRect.height - h - 8), top));
  panel.style.left = `${Math.round(left)}px`;
  panel.style.top = `${Math.round(top)}px`;
  panel.style.right = 'auto';
}

function syncBoostQuickActions(tab) {
  const trBtn = document.getElementById('boost-action-translate');
  if (trBtn) {
    const active = Boolean(tab && typeof isTabTranslated === 'function' && isTabTranslated(tab.id));
    trBtn.classList.toggle('is-active', active);
    trBtn.setAttribute('aria-pressed', String(active));
  }
  const zoomBtn = document.getElementById('boost-zoom-reset');
  if (zoomBtn) {
    const factor = tab && typeof getZoomForUrl === 'function' ? getZoomForUrl(tab.url) : 1.0;
    zoomBtn.textContent = `${Math.round(factor * 100)}%`;
  }
  const muteBtn = document.getElementById('boost-action-mute');
  if (muteBtn) {
    const muted = Boolean(tab && state.mutedTabs?.has(tab.id));
    muteBtn.classList.toggle('is-active', muted);
    muteBtn.setAttribute('aria-pressed', String(muted));
    muteBtn.title = muted ? 'Rétablir le son' : 'Couper le son';
  }
}

function openBoostPanel(anchorEl = null) {
  const panel = document.getElementById('boost-panel');
  const tab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
  const host = tab ? getBoostHost(tab.url) : '';
  if (!panel || !host) return showToast('Ouvrez un site web pour créer un Boost.');

  activeBoostHost = host;
  const b = findBoost(host) || { host, css: '', js: '', font: '', tint: '', invert: false, zaps: [] };

  document.getElementById('boost-host-label').textContent = host;
  document.getElementById('boost-invert-toggle').checked = !!b.invert;
  document.getElementById('boost-font-select').value = b.font || '';
  syncBoostFontPills(b.font || '');
  const tintHex = b.tint || '#6366f1';
  document.getElementById('boost-tint-color').value = tintHex;
  document.getElementById('boost-tint-enabled').checked = !!b.tint;
  syncBoostTintSwatches(tintHex, !!b.tint);
  const cssVal = b.css || '';
  const jsVal = b.js || '';
  document.getElementById('boost-css-input').value = cssVal;
  document.getElementById('boost-js-input').value = jsVal;
  syncBoostZapUI((b.zaps || []).length);
  syncBoostCodeSection(cssVal, jsVal, { autoOpen: true });
  setBoostCodeTab(jsVal.trim() && !cssVal.trim() ? 'js' : 'css');
  document.getElementById('boost-ai-bar')?.classList.toggle('hidden', typeof isAiUnlocked !== 'function' || !isAiUnlocked());
  syncBoostQuickActions(tab);

  panel.classList.add('show');
  positionBoostPanel(anchorEl);
  requestAnimationFrame(() => positionBoostPanel(anchorEl));
}

function closeBoostPanel() {
  document.getElementById('boost-panel')?.classList.remove('show');
}

function persistCurrentBoostFromUI({ applyJs = false } = {}) {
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
  refreshBoostForHost(activeBoostHost, { applyJs });
}

function setupBoostPanel() {
  document.getElementById('omnibox-boost-btn')?.addEventListener('click', e => {
    e.stopPropagation();
    const panel = document.getElementById('boost-panel');
    if (panel?.classList.contains('show')) closeBoostPanel();
    else openBoostPanel(e.currentTarget);
  });
  document.addEventListener('click', e => {
    const panel = document.getElementById('boost-panel');
    if (!panel?.classList.contains('show')) return;
    if (!e.target.closest('#boost-panel') && !e.target.closest('#omnibox-boost-btn') && !e.target.closest('#top-boost-btn') && !e.target.closest('#mode-picker-overlay')) {
      closeBoostPanel();
    }
  });
  document.getElementById('boost-close-btn')?.addEventListener('click', closeBoostPanel);

  const getCurrentBoostTab = () => state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]) || null;
  document.getElementById('boost-action-translate')?.addEventListener('click', () => {
    closeBoostPanel();
    if (typeof translateCurrentPage === 'function') translateCurrentPage();
  });
  document.getElementById('boost-action-reader')?.addEventListener('click', () => {
    closeBoostPanel();
    if (typeof openReaderMode === 'function') openReaderMode();
  });
  document.getElementById('boost-action-capture')?.addEventListener('click', () => {
    closeBoostPanel();
    if (typeof startRegionCapture === 'function') startRegionCapture();
  });
  document.getElementById('boost-action-print')?.addEventListener('click', () => {
    closeBoostPanel();
    if (typeof printActiveGuestPage === 'function') printActiveGuestPage();
  });
  for (const [btnId, act] of [['boost-zoom-out', 'zoom-out'], ['boost-zoom-reset', 'zoom-reset'], ['boost-zoom-in', 'zoom-in']]) {
    document.getElementById(btnId)?.addEventListener('click', () => {
      if (typeof adjustZoom === 'function') adjustZoom(act);
      syncBoostQuickActions(getCurrentBoostTab());
    });
  }
  document.getElementById('boost-action-find')?.addEventListener('click', () => {
    closeBoostPanel();
    if (typeof openFindBar === 'function') openFindBar();
  });
  document.getElementById('boost-action-mute')?.addEventListener('click', () => {
    const tab = getCurrentBoostTab();
    if (!tab) return;
    if (typeof toggleTabMute === 'function') toggleTabMute(tab.id);
    syncBoostQuickActions(tab);
  });
  document.getElementById('boost-action-copy-url')?.addEventListener('click', () => {
    const tab = getCurrentBoostTab();
    if (!tab?.url) return;
    window.api?.invoke?.('page-context-command', { action: 'copy-text', text: tab.url }).catch(() => {});
    if (typeof showToast === 'function') showToast('Lien copié');
  });
  document.getElementById('boost-action-qr')?.addEventListener('click', () => {
    closeBoostPanel();
    if (typeof openQrModalForActiveTab === 'function') openQrModalForActiveTab();
  });
  document.getElementById('boost-action-capture-full')?.addEventListener('click', () => {
    closeBoostPanel();
    if (typeof captureFullActivePage === 'function') captureFullActivePage();
  });

  document.querySelectorAll('#boost-panel .boost-font-pill[data-font]').forEach(btn => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.font || '';
      syncBoostFontPills(val);
      persistCurrentBoostFromUI();
    });
  });

  document.querySelectorAll('#boost-panel .boost-swatch[data-tint]').forEach(btn => {
    btn.addEventListener('click', () => {
      const hex = btn.dataset.tint;
      const enabledEl = document.getElementById('boost-tint-enabled');
      if (enabledEl) enabledEl.checked = true;
      syncBoostTintSwatches(hex, true);
      persistCurrentBoostFromUI();
    });
  });

  const tintColorEl = document.getElementById('boost-tint-color');
  const handleTintColorChange = () => {
    const enabledEl = document.getElementById('boost-tint-enabled');
    if (enabledEl) enabledEl.checked = true;
    syncBoostTintSwatches(tintColorEl?.value || '#6366f1', true);
    persistCurrentBoostFromUI();
  };
  tintColorEl?.addEventListener('input', handleTintColorChange);
  tintColorEl?.addEventListener('change', handleTintColorChange);

  document.getElementById('boost-tint-enabled')?.addEventListener('change', e => {
    syncBoostTintSwatches(tintColorEl?.value || '#6366f1', e.target.checked);
    persistCurrentBoostFromUI();
  });

  document.getElementById('boost-code-toggle')?.addEventListener('click', () => {
    const section = document.querySelector('#boost-panel .boost-code-section');
    const body = document.getElementById('boost-code-body');
    const toggle = document.getElementById('boost-code-toggle');
    if (!section || !body) return;
    const nextOpen = body.classList.contains('hidden');
    body.classList.toggle('hidden', !nextOpen);
    section.classList.toggle('is-open', nextOpen);
    if (toggle) toggle.setAttribute('aria-expanded', String(nextOpen));
    requestAnimationFrame(() => positionBoostPanel());
  });

  document.querySelectorAll('#boost-panel .boost-code-tab').forEach(btn => {
    btn.addEventListener('click', () => setBoostCodeTab(btn.dataset.codeTab));
  });

  document.getElementById('boost-invert-toggle')?.addEventListener('change', persistCurrentBoostFromUI);
  document.getElementById('boost-font-select')?.addEventListener('change', e => {
    syncBoostFontPills(e.target.value);
    persistCurrentBoostFromUI();
  });
  document.getElementById('boost-css-input')?.addEventListener('input', () => {
    syncBoostCodeSection(
      document.getElementById('boost-css-input')?.value || '',
      document.getElementById('boost-js-input')?.value || ''
    );
    persistCurrentBoostFromUI();
  });
  document.getElementById('boost-js-input')?.addEventListener('input', () => {
    syncBoostCodeSection(
      document.getElementById('boost-css-input')?.value || '',
      document.getElementById('boost-js-input')?.value || ''
    );
  });
  document.getElementById('boost-apply-js-btn')?.addEventListener('click', () => {
    persistCurrentBoostFromUI({ applyJs: true });
    showToast('Boost appliqué sur ' + activeBoostHost);
  });

  const runBoostAiGenerate = async () => {
    const promptInp = document.getElementById('boost-ai-prompt');
    const genBtn = document.getElementById('boost-ai-generate');
    const req = (promptInp?.value || '').trim();
    if (!req || !activeBoostHost) return;
    if (genBtn) { genBtn.disabled = true; genBtn.textContent = '…'; }
    try {
      let snippet = '';
      const wv = getActiveWebview(getFocusedPanel());
      if (wv) {
        try {
          snippet = await window.api.invoke('query-page-text', wv.getWebContentsId());
        } catch {}
      }
      const res = await window.api.invoke('ask-ai', {
        mode: 'boost-css',
        prompt: `Génère du CSS propre pour le site ${activeBoostHost} : ${req}`,
        context: String(snippet || '').slice(0, 6000),
        pageTitle: activeBoostHost
      });
      if (res?.answer) {
        const css = sanitizeGeneratedBoostCss(res.answer);
        if (!css) {
          showToast('Le CSS généré ne contient aucune règle sûre.');
          return;
        }
        const cssInp = document.getElementById('boost-css-input');
        if (cssInp) {
          cssInp.value = cssInp.value.trim() ? `${cssInp.value.trim()}\n\n${css}` : css;
        }
        setBoostCodeTab('css');
        syncBoostCodeSection(cssInp?.value || '', document.getElementById('boost-js-input')?.value || '', { autoOpen: true });
        persistCurrentBoostFromUI();
        if (promptInp) promptInp.value = '';
        showToast('CSS IA généré et appliqué !');
      } else {
        showToast(res?.error || 'Impossible de générer le CSS.');
      }
    } catch {
      showToast('Erreur lors de la génération CSS.');
    } finally {
      if (genBtn) { genBtn.disabled = false; genBtn.textContent = 'Générer'; }
    }
  };
  document.getElementById('boost-ai-generate')?.addEventListener('click', runBoostAiGenerate);
  document.getElementById('boost-ai-prompt')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); runBoostAiGenerate(); }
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
    syncBoostZapUI(0);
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
