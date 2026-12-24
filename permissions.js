const {webURL} = require('./security');
const labels = {
  media: 'Caméra et microphone', geolocation: 'Position', notifications: 'Notifications',
  'clipboard-read': 'Lecture du presse-papiers', fullscreen: 'Plein écran',
  'clipboard-sanitized-write': 'Copie dans le presse-papiers'
};
function origin(url) {
  if (!webURL(url)) return null;
  const parsed = new URL(url);
  return parsed.protocol === 'https:' ? parsed.origin : null;
}

module.exports = function installPermissions(session, isGuest, ask) {
  const grants = new Map();
  let generation = 0;
  let prompting = false;
  function keyFor(page, permission, url, details) {
    if (!page || page.isDestroyed() || !isGuest(page) || !Object.hasOwn(labels, permission)) return;
    const site = origin(url);
    if (!site || site !== origin(page.getURL()) || details.isMainFrame === false) return;
    if (details.embeddingOrigin && origin(details.embeddingOrigin) !== site) return;
    return site + ' ' + permission;
  }
  session.setPermissionCheckHandler((page, permission, url, details) =>
    grants.get(keyFor(page, permission, url, details)) === true);
  session.setPermissionRequestHandler(async (page, permission, done, details) => {
    const key = keyFor(page, permission, details.requestingUrl, details);
    if (!key || !details.isMainFrame) return done(false);
    function finish(allowed) {
      if (allowed && permission === 'media') require('./tab-activity').mediaAccess(page);
      done(allowed);
    }
    if (grants.has(key)) return finish(grants.get(key));
    if (prompting) return done(false);
    prompting = true;
    const current = generation;
    let allowed = false;
    try {
      const result = await ask(origin(details.requestingUrl), labels[permission]);
      if (current === generation && keyFor(page, permission, details.requestingUrl, details) === key) {
        allowed = result === true;
        grants.set(key, allowed);
      }
    } catch { /* Fail closed if the prompt is dismissed. */ }
    finally { prompting = false; }
    finish(allowed);
  });
  session.setDevicePermissionHandler(() => false);
  session.setDisplayMediaRequestHandler((_request, reply) => reply({}));
  return () => { generation++; grants.clear(); };
};
