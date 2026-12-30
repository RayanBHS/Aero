const {webURL} = require('./security');
const AUTO_ALLOW = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock']);
const labels = {
  media: 'Caméra et microphone',
  geolocation: 'Position',
  notifications: 'Notifications',
  'clipboard-read': 'Lecture du presse-papiers'
};
function origin(url) {
  if (!webURL(url)) return null;
  const parsed = new URL(url);
  return parsed.protocol === 'https:' ? parsed.origin : null;
}

module.exports = function installPermissions(session, isGuest, ask, store = null) {
  const grants = new Map();
  let generation = 0;
  let prompting = false;

  function canAutoAllow(page, permission, url, details) {
    if (!page || page.isDestroyed() || !isGuest(page) || !AUTO_ALLOW.has(permission)) return false;
    const pageOrigin = origin(page.getURL());
    if (!pageOrigin) return false;
    if (permission === 'fullscreen') {
      if (!url) return true;
      return Boolean(origin(url));
    }
    const site = origin(url || page.getURL());
    if (!site || site !== pageOrigin || details?.isMainFrame === false) return false;
    if (details?.embeddingOrigin && origin(details.embeddingOrigin) !== site) return false;
    return true;
  }

  function keyFor(page, permission, url, details) {
    if (!page || page.isDestroyed() || !isGuest(page) || !Object.hasOwn(labels, permission)) return;
    const site = origin(url);
    if (!site || site !== origin(page.getURL()) || details?.isMainFrame === false) return;
    if (details?.embeddingOrigin && origin(details.embeddingOrigin) !== site) return;
    return site + ' ' + permission;
  }

  session.setPermissionCheckHandler((page, permission, url, details) => {
    if (canAutoAllow(page, permission, url, details)) return true;
    const key = keyFor(page, permission, url, details);
    if (!key) return false;
    if (grants.has(key)) return grants.get(key) === true;
    return Boolean(store?.has?.(key));
  });

  session.setPermissionRequestHandler(async (page, permission, done, details) => {
    if (canAutoAllow(page, permission, details?.requestingUrl, details)) {
      return done(true);
    }
    const key = keyFor(page, permission, details?.requestingUrl, details);
    if (!key || !details?.isMainFrame) return done(false);
    function finish(allowed) {
      if (allowed && permission === 'media') require('./tab-activity').mediaAccess(page);
      done(allowed);
    }
    if (grants.has(key)) return finish(grants.get(key));
    if (store?.has?.(key)) return finish(true);
    if (prompting) return done(false);
    prompting = true;
    const current = generation;
    let allowed = false;
    try {
      const site = origin(details.requestingUrl);
      const result = await ask(site, labels[permission], permission, page);
      if (current === generation && keyFor(page, permission, details.requestingUrl, details) === key) {
        if (result === 'always') {
          allowed = true;
          grants.set(key, true);
          store?.add?.(key);
        } else if (result === true || result === 'session') {
          allowed = true;
          grants.set(key, true);
        } else {
          allowed = false;
          grants.set(key, false);
        }
      }
    } catch { /* Fail closed if the prompt is dismissed. */ }
    finally { prompting = false; }
    finish(allowed);
  });

  session.setDevicePermissionHandler(() => false);
  session.setDisplayMediaRequestHandler((_request, reply) => reply({}));
  const revokeAll = () => {
    generation++;
    grants.clear();
    store?.clear?.();
  };
  revokeAll.listForOrigin = siteOrigin => {
    const target = origin(siteOrigin);
    if (!target) return [];
    const prefix = target + ' ';
    const out = [];
    const seen = new Set();
    if (store && typeof store.values === 'function') {
      for (const k of store.values()) {
        if (typeof k === 'string' && k.startsWith(prefix)) {
          const perm = k.slice(prefix.length);
          if (Object.hasOwn(labels, perm) && !seen.has(perm)) {
            seen.add(perm);
            out.push({ permission: perm, label: labels[perm], scope: 'always' });
          }
        }
      }
    }
    for (const [k, allowed] of grants.entries()) {
      if (allowed === true && k.startsWith(prefix)) {
        const perm = k.slice(prefix.length);
        if (Object.hasOwn(labels, perm) && !seen.has(perm)) {
          seen.add(perm);
          out.push({ permission: perm, label: labels[perm], scope: 'session' });
        }
      }
    }
    return out;
  };
  revokeAll.revokeForOrigin = (siteOrigin, permission) => {
    const target = origin(siteOrigin);
    if (!target || !Object.hasOwn(labels, permission)) return false;
    const key = target + ' ' + permission;
    let removed = false;
    if (grants.delete(key)) removed = true;
    if (store?.has?.(key)) {
      store.delete?.(key);
      removed = true;
    }
    if (removed) generation++;
    return removed;
  };
  return revokeAll;
};
