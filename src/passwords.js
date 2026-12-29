// =============================================
// AERO BROWSER — Gestionnaire de mots de passe sécurisé
// =============================================

let editingPasswordId = null;
let pendingSavePrompt = null;
let pendingFillGuestId = null;
let revealedPasswordIds = new Set();
let revealedSecrets = new Map();
let winHelloStatus = { available: false, status: 'Unknown', unlocked: false, unlockedUntil: 0 };
const guestPasswordState = new Map();

function isWinHelloProtectionActive() {
  return Boolean(state.settings.passwordWinHelloEnabled !== false && winHelloStatus.available);
}

function isEntrySecretAccessibleSync(entry) {
  if (revealedSecrets.has(entry.id)) return true;
  if (entry.locked || !entry.password) return false;
  if (isWinHelloProtectionActive() && !winHelloStatus.unlocked) return false;
  return true;
}

function formatWinHelloStatusText() {
  if (!winHelloStatus.available) {
    if (winHelloStatus.status === 'Unsupported') return 'Disponible uniquement sous Windows';
    if (winHelloStatus.status === 'NotConfiguredForUser') return 'Configurez un code PIN ou Windows Hello dans Windows';
    return 'Indisponible sur cet appareil (chiffrement système actif)';
  }
  if (state.settings.passwordWinHelloEnabled === false) {
    return 'Désactivé — code PIN, empreinte ou visage disponibles';
  }
  return winHelloStatus.unlocked
    ? 'Déverrouillé pour cette session (code PIN / biométrie / clé Windows)'
    : 'Verrouillé — code PIN, empreinte, visage ou clé Windows requis';
}

function refreshWinHelloUI() {
  const desc = document.getElementById('win-hello-status-desc');
  if (desc) desc.textContent = formatWinHelloStatusText();

  const autofillToggle = document.getElementById('setting-password-win-hello-autofill');
  if (autofillToggle) {
    autofillToggle.disabled = !winHelloStatus.available || state.settings.passwordWinHelloEnabled === false;
  }

  const lockBtn = document.getElementById('pwd-vault-lock-btn');
  if (lockBtn) {
    const show = isWinHelloProtectionActive();
    lockBtn.classList.toggle('hidden', !show);
    lockBtn.classList.toggle('is-unlocked', show && winHelloStatus.unlocked);
    lockBtn.textContent = winHelloStatus.unlocked ? 'Verrouiller' : 'Déverrouiller';
  }
}

async function refreshWinHelloStatus() {
  try {
    const status = await window.api.invoke('get-win-hello-status');
    if (status && typeof status === 'object') {
      winHelloStatus = {
        available: Boolean(status.available),
        status: status.status || 'Unknown',
        unlocked: Boolean(status.unlocked),
        unlockedUntil: Number(status.unlockedUntil) || 0
      };
    }
  } catch {
    winHelloStatus = { available: false, status: 'Unavailable', unlocked: false, unlockedUntil: 0 };
  }
  refreshWinHelloUI();
  return winHelloStatus;
}

async function getEntrySecret(entry, reason) {
  if (revealedSecrets.has(entry.id)) {
    return { ok: true, password: revealedSecrets.get(entry.id) };
  }
  if (isEntrySecretAccessibleSync(entry)) {
    return { ok: true, password: entry.password };
  }
  try {
    const res = await window.api.invoke('reveal-password', { id: entry.id, reason });
    if (res?.ok && typeof res.password === 'string') {
      revealedSecrets.set(entry.id, res.password);
      winHelloStatus.unlocked = true;
      winHelloStatus.unlockedUntil = Number(res.unlockedUntil) || 0;
      refreshWinHelloUI();
      return { ok: true, password: res.password };
    }
    showToast(res?.status === 'Canceled' ? 'Vérification Windows annulée' : 'Échec de la vérification Windows');
    return { ok: false, status: res?.status || 'Canceled' };
  } catch {
    showToast('Vérification Windows impossible');
    return { ok: false, status: 'Error' };
  }
}

function getActivePasswordGuestInfo() {
  const tab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
  if (!tab || tab.private) return { tab: null, guestId: null, gState: null };
  const wv = getActiveWebview(getFocusedPanel());
  let guestId = null;
  if (wv) {
    try { guestId = wv.getWebContentsId(); } catch {}
  }
  return {
    tab,
    guestId,
    gState: Number.isSafeInteger(guestId) ? (guestPasswordState.get(guestId) || null) : null
  };
}

function isGuestVisibleInActiveView(guestId) {
  if (!Number.isSafeInteger(guestId)) return false;
  const sides = state.splitActive && typeof activePanes === 'function' ? activePanes() : [getFocusedPanel()];
  for (const side of sides) {
    const wv = getActiveWebview(side);
    if (!wv) continue;
    try {
      if (wv.getWebContentsId() === guestId) return true;
    } catch {}
  }
  return false;
}

function getMatchingVaultEntries(rawHost) {
  const cleanHost = normalizePwdHost(rawHost);
  if (!cleanHost) return [];
  return (state.passwords || [])
    .filter(item => hostMatchesVault(cleanHost, item.host))
    .sort((a, b) => {
      const aExact = normalizePwdHost(a.host) === cleanHost ? 1 : 0;
      const bExact = normalizePwdHost(b.host) === cleanHost ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
}

function syncOmniboxPasswordButton() {
  const btns = [
    document.getElementById('omnibox-pwd-btn'),
    document.getElementById('top-pwd-btn')
  ].filter(Boolean);
  if (!btns.length) return;

  if (state.settings.passwordsEnabled === false) {
    for (const btn of btns) {
      btn.classList.add('hidden');
      btn.classList.remove('has-draft', 'has-matches');
    }
    return;
  }

  const { tab, guestId, gState } = getActivePasswordGuestInfo();
  const prompt = document.getElementById('password-prompt');
  const fillView = document.getElementById('password-prompt-fill-view');
  if (prompt && fillView && !prompt.classList.contains('hidden') && !fillView.classList.contains('hidden')) {
    if (!isGuestVisibleInActiveView(pendingFillGuestId)) {
      hidePasswordPrompt();
    }
  }

  const hasDraft = Boolean(gState?.hasDraft && gState.password);
  const hasMatches = Boolean(gState?.host && getMatchingVaultEntries(gState.host).length > 0);
  const show = Boolean(tab && !tab.private && gState && (hasDraft || gState.hasVisiblePw || (gState.hasLoginEmail && hasMatches)));
  const title = hasDraft
    ? 'Mot de passe détecté — Cliquer pour enregistrer'
    : (hasMatches ? 'Cliquer pour remplir le mot de passe' : 'Mots de passe pour ce site');

  for (const btn of btns) {
    btn.classList.toggle('hidden', !show);
    btn.classList.toggle('has-draft', show && hasDraft);
    btn.classList.toggle('has-matches', show && !hasDraft && hasMatches && (gState.hasVisiblePw || gState.hasLoginEmail));
    btn.title = title;
  }
}

function normalizePwdHost(raw) {
  let clean = String(raw || '').trim().toLowerCase();
  try {
    if (/^https?:\/\//i.test(clean)) clean = new URL(clean).hostname.toLowerCase();
  } catch {}
  return clean.replace(/^www\./, '').replace(/\/.*$/, '').replace(/\.$/, '');
}

const SHARED_PWD_SUFFIXES = new Set([
  'github.io', 'gitlab.io', 'vercel.app', 'netlify.app', 'pages.dev',
  'herokuapp.com', 'onrender.com', 'web.app', 'firebaseapp.com',
  'appspot.com', 'azurewebsites.net', 'cloudfront.net', 's3.amazonaws.com',
  'workers.dev', 'fly.dev', 'railway.app', 'up.railway.app', 'supabase.co',
  'replit.app', 'glitch.me', 'pythonanywhere.com', 'deno.dev'
]);
const TWO_PART_PWD_TLDS = new Set([
  'co.uk', 'org.uk', 'ac.uk', 'com.au', 'com.br', 'co.jp', 'co.kr',
  'com.cn', 'com.mx', 'com.tr', 'co.in', 'com.ar', 'co.za',
  'gouv.fr', 'asso.fr', 'edu.fr', 'tm.fr',
  'co.nz', 'com.sg', 'com.hk', 'co.id', 'com.tw', 'com.my',
  'org.au', 'net.au', 'co.il', 'com.ua'
]);

function isPublicOrSharedPwdSuffix(h) {
  if (!h) return true;
  if (SHARED_PWD_SUFFIXES.has(h) || TWO_PART_PWD_TLDS.has(h)) return true;
  return h !== 'localhost' && !h.includes('.');
}

function registrablePwdDomain(rawHost) {
  const h = normalizePwdHost(rawHost);
  if (!h || h === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(h)) return h;
  const parts = h.split('.').filter(Boolean);
  if (parts.length < 2) return h;
  const last2 = parts.slice(-2).join('.');
  if (SHARED_PWD_SUFFIXES.has(last2) || TWO_PART_PWD_TLDS.has(last2)) {
    return parts.length >= 3 ? parts.slice(-3).join('.') : h;
  }
  return last2;
}

function hostMatchesVault(pageHost, entryHost) {
  const p = normalizePwdHost(pageHost);
  const e = normalizePwdHost(entryHost);
  if (!p || !e) return false;
  if (p === e) return true;
  const pIsIp = /^\d+\.\d+\.\d+\.\d+$/.test(p);
  const eIsIp = /^\d+\.\d+\.\d+\.\d+$/.test(e);
  if (pIsIp || eIsIp) return false;
  if (isPublicOrSharedPwdSuffix(e) || isPublicOrSharedPwdSuffix(p)) return false;
  const pParts = p.split('.').filter(Boolean);
  const eParts = e.split('.').filter(Boolean);
  if (pParts.length >= 2 && eParts.length >= 2) {
    const pReg = registrablePwdDomain(p);
    const eReg = registrablePwdDomain(e);
    if (pReg && eReg && pReg === eReg) return true;
  }
  return false;
}

function cleanupPasswordDraftForTab(_tabId, wv) {
  if (!wv) return;
  let guestId = null;
  try { guestId = wv.getWebContentsId(); } catch {}
  if (!Number.isSafeInteger(guestId)) return;
  guestPasswordState.delete(guestId);
  if (typeof pendingFillGuestId !== 'undefined' && pendingFillGuestId === guestId && typeof hidePasswordPrompt === 'function') {
    hidePasswordPrompt();
  }
}

function generateStrongPassword(length = 18) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*?-_+=';
  const all = upper + lower + digits + symbols;
  const buf = new Uint32Array(length);
  crypto.getRandomValues(buf);
  const chars = [
    upper[buf[0] % upper.length],
    lower[buf[1] % lower.length],
    digits[buf[2] % digits.length],
    symbols[buf[3] % symbols.length]
  ];
  for (let i = 4; i < length; i++) {
    chars.push(all[buf[i] % all.length]);
  }
  const shuffle = new Uint32Array(chars.length);
  crypto.getRandomValues(shuffle);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = shuffle[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

function updatePasswordsCountUI() {
  const count = Array.isArray(state.passwords) ? state.passwords.length : 0;
  const badge = document.getElementById('passwords-count-badge');
  if (badge) badge.textContent = String(count);
  const settingsCount = document.getElementById('settings-passwords-count');
  if (settingsCount) {
    settingsCount.textContent = count <= 1 ? `${count} mot de passe` : `${count} mots de passe`;
  }
}

async function loadPasswords() {
  try {
    const list = await window.api.invoke('load-passwords');
    state.passwords = Array.isArray(list) ? list : [];
  } catch {
    state.passwords = [];
  }
  updatePasswordsCountUI();
  return state.passwords;
}

function resetPasswordEditorForm() {
  editingPasswordId = null;
  const form = document.getElementById('pwd-editor-form');
  if (!form) return;
  document.getElementById('pwd-field-host').value = '';
  document.getElementById('pwd-field-user').value = '';
  const passEl = document.getElementById('pwd-field-pass');
  passEl.value = '';
  passEl.type = 'password';
  document.getElementById('pwd-field-note').value = '';
  document.getElementById('pwd-form-submit').textContent = 'Enregistrer';
}

function showPasswordEditor(entry = null) {
  const form = document.getElementById('pwd-editor-form');
  if (!form) return;
  resetPasswordEditorForm();
  if (entry) {
    editingPasswordId = entry.id || null;
    document.getElementById('pwd-field-host').value = entry.host || '';
    document.getElementById('pwd-field-user').value = entry.username || '';
    document.getElementById('pwd-field-pass').value = entry.password || '';
    document.getElementById('pwd-field-note').value = entry.note || '';
    document.getElementById('pwd-form-submit').textContent = entry.id ? 'Mettre à jour' : 'Enregistrer';
  }
  form.classList.remove('hidden');
  setTimeout(() => {
    const target = entry?.host ? 'pwd-field-user' : 'pwd-field-host';
    document.getElementById(target)?.focus();
  }, 40);
}

function hidePasswordEditor() {
  document.getElementById('pwd-editor-form')?.classList.add('hidden');
  resetPasswordEditorForm();
}

function renderPasswordsList() {
  const listEl = document.getElementById('passwords-list');
  if (!listEl) return;
  updatePasswordsCountUI();
  const query = (document.getElementById('pwd-search-input')?.value || '').trim().toLowerCase();
  const entries = (state.passwords || []).filter(item => {
    if (!query) return true;
    return (item.host || '').toLowerCase().includes(query) ||
      (item.username || '').toLowerCase().includes(query) ||
      (item.note || '').toLowerCase().includes(query);
  });

  listEl.innerHTML = '';
  if (!entries.length) {
    const empty = document.createElement('div');
    empty.className = 'pwd-empty';
    empty.textContent = query
      ? 'Aucun identifiant ne correspond à cette recherche.'
      : 'Aucun mot de passe enregistré pour le moment.';
    listEl.appendChild(empty);
    return;
  }

  const PWD_ICONS = {
    eye: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
    copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>'
  };

  for (const entry of entries) {
    const row = document.createElement('div');
    row.className = 'pwd-item';
    row.dataset.id = entry.id;

    const avatar = document.createElement('div');
    avatar.className = 'pwd-avatar';
    const rawChar = (entry.host || '?').charAt(0).toUpperCase();
    const safeChar = /[A-Z0-9]/.test(rawChar) ? rawChar : '?';
    const targetUrl = entry.url && /^https?:\/\//i.test(entry.url) ? entry.url : (entry.host ? `https://${entry.host}` : '');
    if (targetUrl && typeof renderSiteFaviconInto === 'function') {
      renderSiteFaviconInto(avatar, targetUrl, { fallbackHtml: `<span class="pwd-avatar-letter">${safeChar}</span>` });
    } else {
      const letter = document.createElement('span');
      letter.className = 'pwd-avatar-letter';
      letter.textContent = safeChar;
      avatar.appendChild(letter);
    }
    row.appendChild(avatar);

    const meta = document.createElement('div');
    meta.className = 'pwd-meta';
    const hostEl = document.createElement('div');
    hostEl.className = 'pwd-host';
    hostEl.textContent = entry.host;
    meta.appendChild(hostEl);

    const subRow = document.createElement('div');
    subRow.className = 'pwd-subrow';
    const userEl = document.createElement('span');
    userEl.className = 'pwd-user';
    userEl.textContent = entry.username || 'Sans identifiant';
    subRow.appendChild(userEl);

    const sepEl = document.createElement('span');
    sepEl.className = 'pwd-subsep';
    sepEl.textContent = '·';
    subRow.appendChild(sepEl);

    const passPreview = document.createElement('span');
    passPreview.className = 'pwd-secret';
    const revealed = revealedPasswordIds.has(entry.id);
    const knownSecret = revealedSecrets.get(entry.id) ?? entry.password;
    passPreview.textContent = (revealed && knownSecret) ? knownSecret : '••••••••';
    subRow.appendChild(passPreview);
    meta.appendChild(subRow);

    if (entry.note) {
      const noteEl = document.createElement('div');
      noteEl.className = 'pwd-note';
      noteEl.textContent = entry.note;
      meta.appendChild(noteEl);
    }
    row.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'pwd-actions';

    const makeBtn = (content, title, onClick, { cls = '', isHtml = false } = {}) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `pwd-action-btn${cls ? ' ' + cls : ''}`;
      if (isHtml) b.innerHTML = content;
      else b.textContent = content;
      b.title = title;
      b.setAttribute('aria-label', title);
      b.addEventListener('click', e => {
        e.stopPropagation();
        onClick();
      });
      return b;
    };

    actions.appendChild(makeBtn('Remplir', 'Remplir dans la page active', async () => {
      const res = await fillPasswordInActiveTab(entry.id);
      if (res?.ok) closePasswordsModal();
    }));
    actions.appendChild(makeBtn(
      revealed ? PWD_ICONS.eyeOff : PWD_ICONS.eye,
      revealed ? 'Masquer le mot de passe' : 'Afficher le mot de passe',
      async () => {
        if (revealedPasswordIds.has(entry.id)) {
          revealedPasswordIds.delete(entry.id);
          renderPasswordsList();
          return;
        }
        if (isEntrySecretAccessibleSync(entry)) {
          revealedPasswordIds.add(entry.id);
          renderPasswordsList();
          return;
        }
        const res = await getEntrySecret(entry, `Afficher le mot de passe pour ${entry.host}`);
        if (res.ok) {
          revealedPasswordIds.add(entry.id);
          renderPasswordsList();
        }
      },
      { cls: `pwd-action-btn--icon${revealed ? ' is-active' : ''}`, isHtml: true }
    ));
    actions.appendChild(makeBtn(
      PWD_ICONS.copy,
      'Copier le mot de passe',
      async () => {
        const res = await getEntrySecret(entry, `Copier le mot de passe pour ${entry.host}`);
        if (!res.ok) return;
        try {
          await navigator.clipboard.writeText(res.password);
          showToast('Mot de passe copié');
        } catch {
          showToast('Copie impossible');
        }
      },
      { cls: 'pwd-action-btn--icon', isHtml: true }
    ));
    actions.appendChild(makeBtn(
      PWD_ICONS.edit,
      'Modifier cet identifiant',
      async () => {
        const res = await getEntrySecret(entry, `Modifier le mot de passe pour ${entry.host}`);
        if (!res.ok) return;
        showPasswordEditor({ ...entry, password: res.password, locked: false });
      },
      { cls: 'pwd-action-btn--icon', isHtml: true }
    ));
    actions.appendChild(makeBtn(
      PWD_ICONS.trash,
      'Supprimer',
      async () => {
        if (isWinHelloProtectionActive() && !winHelloStatus.unlocked) {
          try {
            const auth = await window.api.invoke('unlock-password-vault', `Supprimer le mot de passe pour ${entry.host}`);
            if (!auth?.ok) {
              showToast(auth?.status === 'Canceled' ? 'Vérification Windows annulée' : 'Échec de la vérification Windows');
              return;
            }
            winHelloStatus.unlocked = true;
            winHelloStatus.unlockedUntil = Number(auth.unlockedUntil) || 0;
            if (Array.isArray(auth.list)) state.passwords = auth.list;
            refreshWinHelloUI();
          } catch {
            showToast('Vérification Windows impossible');
            return;
          }
        }
        const okConfirm = await showAeroConfirm({
          title: 'Supprimer ce mot de passe ?',
          message: `L’identifiant enregistré pour ${entry.host} sera définitivement supprimé.`,
          confirmLabel: 'Supprimer',
          danger: true
        });
        if (!okConfirm) return;
        try {
          const res = await window.api.invoke('delete-password', entry.id);
          state.passwords = Array.isArray(res?.list) ? res.list : state.passwords.filter(p => p.id !== entry.id);
          revealedPasswordIds.delete(entry.id);
          revealedSecrets.delete(entry.id);
          renderPasswordsList();
          syncOmniboxPasswordButton();
          showToast('Mot de passe supprimé');
        } catch {
          showToast('Suppression impossible');
        }
      },
      { cls: 'pwd-action-btn--icon is-danger', isHtml: true }
    ));

    row.appendChild(actions);
    listEl.appendChild(row);
  }
}

function resetPasswordsSessionState() {
  revealedPasswordIds.clear();
  revealedSecrets.clear();
  if (winHelloStatus.unlocked) {
    winHelloStatus.unlocked = false;
    winHelloStatus.unlockedUntil = 0;
    window.api.invoke('lock-password-vault').catch(() => {});
  }
  refreshWinHelloUI();
  hidePasswordEditor();
}

async function openPasswordsModal(prefill = null) {
  hidePasswordPrompt();
  if (typeof openSettingsModal === 'function') {
    openSettingsModal('passwords');
  } else {
    document.getElementById('settings-modal')?.classList.add('show');
  }
  await refreshWinHelloStatus();
  await loadPasswords();
  const search = document.getElementById('pwd-search-input');
  if (search) search.value = '';
  if (prefill) showPasswordEditor(prefill);
  else hidePasswordEditor();
  renderPasswordsList();
}

function closePasswordsModal() {
  resetPasswordsSessionState();
  const modal = document.getElementById('settings-modal');
  if (modal) modal.classList.remove('show');
}

function hidePasswordPrompt() {
  document.getElementById('password-prompt')?.classList.add('hidden');
  pendingSavePrompt = null;
  pendingFillGuestId = null;
  const passEl = document.getElementById('pwd-prompt-pass');
  if (passEl) {
    passEl.value = '';
    passEl.type = 'password';
  }
}

function showPasswordSavePrompt({ host, url = '', username = '', password = '', force = false }) {
  const prompt = document.getElementById('password-prompt');
  const saveView = document.getElementById('password-prompt-save-view');
  const fillView = document.getElementById('password-prompt-fill-view');
  if (!prompt || !saveView || !fillView) return;

  const cleanHost = normalizePwdHost(host);
  const existing = (state.passwords || []).find(item =>
    hostMatchesVault(cleanHost, item.host) &&
    (item.username || '').toLowerCase() === (username || '').toLowerCase()
  );
  if (!force && existing && !existing.locked && existing.password === password) return;

  pendingSavePrompt = { id: existing?.id, host: cleanHost, url, username, password };
  document.getElementById('pwd-prompt-title').textContent = existing ? 'Mettre à jour le mot de passe ?' : 'Enregistrer ce mot de passe ?';
  document.getElementById('pwd-prompt-host').textContent = cleanHost;
  document.getElementById('pwd-prompt-user').value = username || '';
  const passEl = document.getElementById('pwd-prompt-pass');
  passEl.value = password || '';
  passEl.type = 'password';

  fillView.classList.add('hidden');
  saveView.classList.remove('hidden');
  prompt.classList.remove('hidden');
}

function showPasswordAutofillPrompt(guestId, host, { force = false } = {}) {
  const prompt = document.getElementById('password-prompt');
  const saveView = document.getElementById('password-prompt-save-view');
  const fillView = document.getElementById('password-prompt-fill-view');
  const listEl = document.getElementById('pwd-fill-list');
  if (!prompt || !saveView || !fillView || !listEl) return;
  if (!force && !prompt.classList.contains('hidden') && !saveView.classList.contains('hidden')) return;

  const cleanHost = normalizePwdHost(host);
  const matches = getMatchingVaultEntries(cleanHost);
  if (!matches.length) return;

  pendingFillGuestId = guestId;
  document.getElementById('pwd-fill-title').textContent = `Remplir · ${cleanHost}`;
  listEl.innerHTML = '';
  for (const entry of matches.slice(0, 5)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pwd-fill-item';
    const meta = document.createElement('span');
    meta.className = 'pwd-fill-meta';
    const u = document.createElement('span');
    u.className = 'pwd-fill-user';
    u.textContent = entry.username || entry.host;
    meta.appendChild(u);
    if (normalizePwdHost(entry.host) !== cleanHost) {
      const sub = document.createElement('span');
      sub.className = 'pwd-fill-subhost';
      sub.textContent = entry.host;
      meta.appendChild(sub);
    }
    const h = document.createElement('span');
    h.className = 'pwd-fill-hint';
    h.textContent = 'Remplir';
    btn.appendChild(meta);
    btn.appendChild(h);
    btn.addEventListener('click', async () => {
      const res = await fillPasswordInActiveTab(entry.id, pendingFillGuestId);
      if (res?.ok) hidePasswordPrompt();
    });
    listEl.appendChild(btn);
  }
  saveView.classList.add('hidden');
  fillView.classList.remove('hidden');
  prompt.classList.remove('hidden');
}

async function fillPasswordInActiveTab(entryId, explicitGuestId = null) {
  let guestId = explicitGuestId;
  if (!Number.isSafeInteger(guestId)) {
    const wv = getActiveWebview(getFocusedPanel());
    if (!wv) {
      showToast('Ouvrez la page du site pour remplir');
      return { ok: false };
    }
    try { guestId = wv.getWebContentsId(); } catch { return { ok: false }; }
  }
  try {
    const res = await window.api.invoke('fill-guest-password', { guestId, id: entryId });
    if (res?.ok) showToast('Identifiants remplis');
    else if (res?.reason === 'win-hello-denied') showToast('Vérification Windows annulée');
    else if (res?.reason === 'origin-mismatch') showToast('Ce mot de passe appartient à un autre site');
    else showToast('Aucun champ mot de passe détecté');
    return res;
  } catch {
    showToast('Remplissage impossible');
    return { ok: false };
  }
}

function setupPasswordManager() {
  document.getElementById('setting-passwords-enabled')?.addEventListener('change', e => {
    state.settings.passwordsEnabled = e.target.checked;
    if (!e.target.checked) hidePasswordPrompt();
    syncOmniboxPasswordButton();
    saveSettings();
  });

  document.getElementById('setting-password-win-hello')?.addEventListener('change', async e => {
    const next = e.target.checked;
    if (!next && winHelloStatus.available && !winHelloStatus.unlocked) {
      try {
        const auth = await window.api.invoke('unlock-password-vault', 'Désactiver la protection Windows Hello');
        if (!auth?.ok) {
          e.target.checked = true;
          showToast(auth?.status === 'Canceled' ? 'Vérification Windows annulée' : 'Échec de la vérification Windows');
          return;
        }
        winHelloStatus.unlocked = true;
        winHelloStatus.unlockedUntil = Number(auth.unlockedUntil) || 0;
        if (Array.isArray(auth.list)) state.passwords = auth.list;
      } catch {
        e.target.checked = true;
        showToast('Vérification Windows impossible');
        return;
      }
    }
    state.settings.passwordWinHelloEnabled = next;
    saveSettings();
    await loadPasswords();
    refreshWinHelloUI();
    renderPasswordsList();
    showToast(next ? 'Sécurité Windows activée' : 'Sécurité Windows désactivée');
  });

  document.getElementById('setting-password-win-hello-autofill')?.addEventListener('change', e => {
    state.settings.passwordWinHelloAutofill = e.target.checked;
    saveSettings();
  });

  document.getElementById('pwd-vault-lock-btn')?.addEventListener('click', async () => {
    if (winHelloStatus.unlocked) {
      revealedPasswordIds.clear();
      revealedSecrets.clear();
      winHelloStatus.unlocked = false;
      winHelloStatus.unlockedUntil = 0;
      await window.api.invoke('lock-password-vault').catch(() => {});
      await loadPasswords();
      refreshWinHelloUI();
      renderPasswordsList();
      showToast('Coffre-fort verrouillé');
      return;
    }
    try {
      const auth = await window.api.invoke('unlock-password-vault', 'Déverrouiller les mots de passe Aero');
      if (!auth?.ok) {
        showToast(auth?.status === 'Canceled' ? 'Vérification Windows annulée' : 'Échec de la vérification Windows');
        return;
      }
      winHelloStatus.unlocked = !auth.unavailable;
      winHelloStatus.unlockedUntil = Number(auth.unlockedUntil) || 0;
      if (Array.isArray(auth.list)) state.passwords = auth.list;
      refreshWinHelloUI();
      renderPasswordsList();
      showToast('Coffre-fort déverrouillé');
    } catch {
      showToast('Vérification Windows impossible');
    }
  });

  refreshWinHelloStatus();

  const onKeyButtonClick = e => {
    e.stopPropagation();
    const { guestId, gState } = getActivePasswordGuestInfo();
    if (gState?.hasDraft && gState.password) {
      showPasswordSavePrompt({
        host: gState.host,
        url: gState.url || '',
        username: gState.username || '',
        password: gState.password,
        force: true
      });
      return;
    }
    const cleanHost = normalizePwdHost(gState?.host || '');
    const hasMatches = cleanHost && getMatchingVaultEntries(cleanHost).length > 0;
    if (hasMatches && Number.isSafeInteger(guestId)) {
      showPasswordAutofillPrompt(guestId, cleanHost, { force: true });
      return;
    }
    openPasswordsModal(cleanHost ? { host: cleanHost, username: gState?.username || '', password: '' } : null);
  };
  document.getElementById('omnibox-pwd-btn')?.addEventListener('click', onKeyButtonClick);
  document.getElementById('top-pwd-btn')?.addEventListener('click', onKeyButtonClick);

  document.getElementById('pwd-add-toggle-btn')?.addEventListener('click', () => {
    const form = document.getElementById('pwd-editor-form');
    if (form?.classList.contains('hidden')) {
      const tab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
      const host = tab && /^https?:\/\//i.test(tab.url || '') ? normalizePwdHost(tab.url) : '';
      showPasswordEditor(host ? { host, username: '', password: '' } : null);
    } else {
      hidePasswordEditor();
    }
  });
  document.getElementById('pwd-form-cancel')?.addEventListener('click', hidePasswordEditor);
  document.getElementById('pwd-search-input')?.addEventListener('input', renderPasswordsList);
  document.getElementById('pwd-field-toggle')?.addEventListener('click', () => {
    const passEl = document.getElementById('pwd-field-pass');
    if (passEl) passEl.type = passEl.type === 'password' ? 'text' : 'password';
  });
  document.getElementById('pwd-generate-btn')?.addEventListener('click', () => {
    const passEl = document.getElementById('pwd-field-pass');
    if (!passEl) return;
    passEl.value = generateStrongPassword(18);
    passEl.type = 'text';
    passEl.focus();
  });

  document.getElementById('pwd-editor-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const host = normalizePwdHost(document.getElementById('pwd-field-host').value);
    const username = document.getElementById('pwd-field-user').value.trim();
    const password = document.getElementById('pwd-field-pass').value;
    const note = document.getElementById('pwd-field-note').value.trim();
    if (!host || !/^[a-z0-9.-]+$/i.test(host)) {
      return showToast('Nom de domaine invalide');
    }
    if (!password) {
      return showToast('Saisissez un mot de passe');
    }
    const wasEditing = Boolean(editingPasswordId);
    const payload = { host, username, password, note };
    if (editingPasswordId) payload.id = editingPasswordId;
    try {
      const res = await window.api.invoke('save-password', payload);
      state.passwords = Array.isArray(res?.list) ? res.list : state.passwords;
      hidePasswordEditor();
      renderPasswordsList();
      syncOmniboxPasswordButton();
      showToast(wasEditing ? 'Mot de passe mis à jour' : 'Mot de passe enregistré');
    } catch {
      showToast('Enregistrement impossible');
    }
  });

  // Floating prompt actions
  document.getElementById('pwd-prompt-close-btn')?.addEventListener('click', hidePasswordPrompt);
  document.getElementById('pwd-fill-close-btn')?.addEventListener('click', hidePasswordPrompt);
  document.getElementById('pwd-prompt-dismiss')?.addEventListener('click', hidePasswordPrompt);
  document.getElementById('pwd-prompt-toggle')?.addEventListener('click', () => {
    const passEl = document.getElementById('pwd-prompt-pass');
    if (passEl) passEl.type = passEl.type === 'password' ? 'text' : 'password';
  });
  document.getElementById('pwd-prompt-save')?.addEventListener('click', async () => {
    if (!pendingSavePrompt) return;
    const username = document.getElementById('pwd-prompt-user').value.trim();
    const password = document.getElementById('pwd-prompt-pass').value;
    if (!password) return showToast('Mot de passe vide');
    const payload = {
      host: pendingSavePrompt.host,
      url: pendingSavePrompt.url || '',
      username,
      password
    };
    if (pendingSavePrompt.id) payload.id = pendingSavePrompt.id;
    try {
      const res = await window.api.invoke('save-password', payload);
      state.passwords = Array.isArray(res?.list) ? res.list : state.passwords;
      updatePasswordsCountUI();
      syncOmniboxPasswordButton();
      hidePasswordPrompt();
      showToast(`Mot de passe enregistré pour ${payload.host}`);
    } catch {
      showToast('Enregistrement impossible');
    }
  });

  // Guest observers
  window.api.receive('password-draft-state', payload => {
    if (!payload || !Number.isSafeInteger(payload.id)) return;
    if (state.settings.passwordsEnabled === false) return;
    const tab = typeof findSourceTabByGuestId === 'function' ? findSourceTabByGuestId(payload.id) : null;
    if (tab?.private) return;
    if (!payload.hasDraft && !payload.hasVisiblePw && !payload.hasLoginEmail) {
      guestPasswordState.delete(payload.id);
    } else {
      guestPasswordState.set(payload.id, payload);
    }
    if (payload.hasDraft && pendingFillGuestId === payload.id) {
      const prompt = document.getElementById('password-prompt');
      const fillView = document.getElementById('password-prompt-fill-view');
      if (prompt && fillView && !prompt.classList.contains('hidden') && !fillView.classList.contains('hidden')) {
        hidePasswordPrompt();
      }
    }
    syncOmniboxPasswordButton();
  });
  window.api.receive('password-form-detected', payload => {
    if (state.settings.passwordsEnabled === false || !payload?.id || !payload?.host) return;
    const tab = typeof findSourceTabByGuestId === 'function' ? findSourceTabByGuestId(payload.id) : null;
    if (tab?.private || !isGuestVisibleInActiveView(payload.id)) return;
    const prev = guestPasswordState.get(payload.id) || {};
    guestPasswordState.set(payload.id, {
      ...prev,
      id: payload.id,
      host: payload.host,
      hasVisiblePw: Boolean(payload.hasVisiblePw || prev.hasVisiblePw),
      hasLoginEmail: Boolean(payload.hasLoginEmail || prev.hasLoginEmail)
    });
    syncOmniboxPasswordButton();
    showPasswordAutofillPrompt(payload.id, payload.host, { force: payload.reason === 'focus' });
  });
  window.api.receive('password-form-submitted', payload => {
    if (state.settings.passwordsEnabled === false || !payload?.host || !payload?.password) return;
    const tab = typeof findSourceTabByGuestId === 'function' ? findSourceTabByGuestId(payload.id) : null;
    if (tab?.private) return;
    const prev = guestPasswordState.get(payload.id);
    if (prev) {
      guestPasswordState.set(payload.id, { ...prev, hasDraft: false, password: '' });
      syncOmniboxPasswordButton();
    }
    showPasswordSavePrompt(payload);
  });
}
