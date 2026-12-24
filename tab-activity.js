// Only a boolean leaves the isolated world. No input values or page API are exposed.
const pageState = new WeakMap();
const dirtyCheck = `(() => {
  if (globalThis.edited) return true;
  if (document.activeElement?.isContentEditable && document.activeElement.textContent.trim().length > 0) return true;
  for (const field of document.querySelectorAll('input, textarea, option')) {
    if (field.tagName === 'OPTION') {
      if (field.selected !== field.defaultSelected && field.closest('select')?.selectedIndex !== 0) return true;
    } else if (field.type === 'checkbox' || field.type === 'radio') {
      if (field.checked !== field.defaultChecked) return true;
    } else if (field.type !== 'hidden' && field.value !== field.defaultValue) return true;
  }
  return false;
})()`;

function track(page) {
  const state = {playing:false, media:false, downloads:0, edited:false, ready:false};
  pageState.set(page, state);
  page.on('media-started-playing', () => { state.playing = true; });
  page.on('media-paused', () => { state.playing = false; });
  page.on('did-navigate', () => {
    state.ready = state.edited = state.playing = state.media = false;
  });
  page.on('dom-ready', async () => {
    try {
      await page.executeJavaScriptInIsolatedWorld(1001, [{code:`
        globalThis.edited = false;
        for (const name of ['input','change']) addEventListener(name, () => { globalThis.edited = true; }, true);
        addEventListener('keydown', e => {
          if (e.isComposing || (!e.ctrlKey && !e.metaKey && e.key.length === 1) ||
              ['Backspace','Delete','Enter'].includes(e.key) || ((e.ctrlKey || e.metaKey) && /^[vxz]$/i.test(e.key))) {
            if (e.target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) {
              globalThis.edited = true;
            }
          }
        }, true);
      `}]);
      state.ready = true;
    } catch { /* Leave uninspectable pages awake. */ }
  });
}

function busy(page, state) {
  return !state?.ready || state.edited || state.playing || state.media || state.downloads ||
    page.isDestroyed() || page.isLoading() || page.isCurrentlyAudible() || page.isBeingCaptured() || page.isDevToolsOpened();
}

async function canSleep(page) {
  const state = pageState.get(page);
  let timeout;
  try {
    if (busy(page, state)) return false;
    // A stalled page must not prevent other tabs from being reclaimed.
    const modified = await Promise.race([
      page.executeJavaScriptInIsolatedWorld(1001, [{code:dirtyCheck}]),
      new Promise(resolve => { timeout = setTimeout(() => resolve(true), 1500); })
    ]);
    return modified === false && !busy(page, state);
  } catch { return false; }
  finally { clearTimeout(timeout); }
}

function mediaAccess(page) {
  const state = pageState.get(page);
  if (state) state.media = true;
}
function download(page, item) {
  const state = pageState.get(page);
  if (!state) return;
  state.downloads++;
  item.once('done', () => { state.downloads--; });
}
module.exports = {track, canSleep, mediaAccess, download};
