// =============================================
// AERO BROWSER — Live Search Suggestions (HTTPS)
// Google · DuckDuckGo · Bing · Qwant
// =============================================
'use strict';

const https = require('node:https');

const MAX_SUGGESTIONS = 5;
const MAX_RESPONSE_BYTES = 64 * 1024;
const REQUEST_TIMEOUT_MS = 2400;

function buildSuggestUrl(query, engine = 'google') {
  const q = String(query || '').trim();
  if (!q || q.length > 200) return '';
  const enc = encodeURIComponent(q);
  switch (engine) {
    case 'duckduckgo':
      return `https://duckduckgo.com/ac/?q=${enc}&type=list`;
    case 'bing':
      return `https://api.bing.com/osjson.aspx?query=${enc}`;
    case 'qwant':
      return `https://api.qwant.com/v3/suggest?q=${enc}&locale=fr_FR`;
    case 'google':
    default:
      return `https://suggestqueries.google.com/complete/search?client=firefox&hl=fr&q=${enc}`;
  }
}

function cleanSuggestionText(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
}

function parseSuggestPayload(engine, data, originalQuery = '') {
  let rawItems = [];
  if (engine === 'qwant') {
    const items = data?.data?.items;
    if (Array.isArray(items)) {
      rawItems = items.map(item => (item && typeof item === 'object' ? item.value : ''));
    }
  } else if (Array.isArray(data) && Array.isArray(data[1])) {
    // OpenSearch format: [query, [suggestions...]]
    rawItems = data[1];
  } else if (Array.isArray(data)) {
    rawItems = data.map(item => (item && typeof item === 'object' ? item.phrase : item));
  }

  const origNorm = cleanSuggestionText(originalQuery).toLowerCase();
  const seen = new Set();
  const out = [];
  for (const raw of rawItems) {
    if (out.length >= MAX_SUGGESTIONS) break;
    const text = cleanSuggestionText(raw);
    if (!text) continue;
    const norm = text.toLowerCase();
    if (norm === origNorm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(text);
  }
  return out;
}

function fetchSearchSuggestions(query, engine = 'google', { requestImpl = https.get, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  const safeEngine = ['google', 'duckduckgo', 'bing', 'qwant'].includes(engine) ? engine : 'google';
  const url = buildSuggestUrl(query, safeEngine);
  if (!url) return Promise.resolve([]);

  return new Promise(resolve => {
    let settled = false;
    const finish = list => {
      if (settled) return;
      settled = true;
      resolve(list);
    };
    try {
      const req = requestImpl(url, {
        timeout: timeoutMs,
        headers: {
          'User-Agent': 'Aero-Browser',
          'Accept': 'application/json, text/plain, */*'
        }
      }, res => {
        if (res.statusCode !== 200) {
          res.resume();
          return finish([]);
        }
        let body = '';
        let total = 0;
        res.setEncoding('utf8');
        res.on('data', chunk => {
          total += Buffer.byteLength(chunk, 'utf8');
          if (total > MAX_RESPONSE_BYTES) {
            req.destroy();
            return finish([]);
          }
          body += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            finish(parseSuggestPayload(safeEngine, parsed, query));
          } catch {
            finish([]);
          }
        });
        res.on('error', () => finish([]));
      });
      req.on('error', () => finish([]));
      req.on('timeout', () => {
        try { req.destroy(); } catch {}
        finish([]);
      });
    } catch {
      finish([]);
    }
  });
}

module.exports = {
  buildSuggestUrl,
  parseSuggestPayload,
  fetchSearchSuggestions
};
