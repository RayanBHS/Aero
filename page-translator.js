// =============================================
// AERO BROWSER — Zero-API-Key Page Translator
// Primary: clients5.google.com/translate_a/t?client=dict-chrome-ex (multi-q POST)
// Fallback: translate.googleapis.com/translate_a/single?client=gtx
// =============================================
'use strict';

const https = require('node:https');

const SUPPORTED_TRANSLATE_LANGS = [
  'fr', 'en', 'es', 'de', 'it', 'pt', 'nl', 'ar', 'ru', 'ja', 'ko', 'zh-CN'
];

const MAX_UNIQUE_STRINGS = 450;
const MAX_STRING_CHARS = 2000;
const MAX_SNIPPET_CHARS = 4000;
const MAX_BATCH_ITEMS = 24;
const MAX_BATCH_CHARS = 2400;
const MAX_RESPONSE_BYTES = 512 * 1024;
const REQUEST_TIMEOUT_MS = 8000;
const BATCH_CONCURRENCY = 3;
const FALLBACK_CONCURRENCY = 4;

function normalizeTargetLang(lang) {
  const s = typeof lang === 'string' ? lang.trim() : '';
  return SUPPORTED_TRANSLATE_LANGS.includes(s) ? s : 'fr';
}

function parseTranslateResponse(data) {
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    return { text: '', detectedLang: '' };
  }
  const text = data[0]
    .map(seg => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
    .join('');
  const detectedLang = typeof data[2] === 'string' ? data[2] : '';
  return { text, detectedLang };
}

function parseDictBatchResponse(data, expectedCount) {
  const count = Number.isInteger(expectedCount) && expectedCount >= 0 ? expectedCount : -1;
  if (count < 0) return null;

  let translations = [];
  const langCounts = new Map();
  const recordLang = code => {
    if (typeof code !== 'string') return;
    const trimmed = code.trim();
    if (!trimmed) return;
    langCounts.set(trimmed, (langCounts.get(trimmed) || 0) + 1);
  };

  if (typeof data === 'string') {
    if (count !== 1) return null;
    translations = [data];
  } else if (Array.isArray(data)) {
    for (const item of data) {
      if (typeof item === 'string') {
        translations.push(item);
      } else if (Array.isArray(item) && typeof item[0] === 'string') {
        translations.push(item[0]);
        if (typeof item[1] === 'string') recordLang(item[1]);
      } else {
        return null;
      }
    }
  } else {
    return null;
  }

  if (translations.length !== count) return null;

  let detectedLang = '';
  let bestCount = 0;
  for (const [code, c] of langCounts.entries()) {
    if (c > bestCount) {
      bestCount = c;
      detectedLang = code;
    }
  }

  return { translations, detectedLang };
}

function normalizeBatchItem(raw, maxLen = MAX_STRING_CHARS) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function packTextBatches(texts, { maxItems = MAX_BATCH_ITEMS, maxChars = MAX_BATCH_CHARS } = {}) {
  const list = Array.isArray(texts) ? texts : [];
  const batches = [];
  let current = [];
  let currentChars = 0;

  for (let i = 0; i < list.length; i++) {
    const text = normalizeBatchItem(list[i]);
    if (!text) continue;
    const cost = text.length + (current.length > 0 ? 1 : 0);
    if (current.length > 0 && (current.length >= maxItems || currentChars + cost > maxChars)) {
      batches.push(current);
      current = [];
      currentChars = 0;
    }
    current.push({ index: i, text });
    currentChars += text.length + (current.length > 1 ? 1 : 0);
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

function postFormJson(url, bodyStr, { requestImpl = https.request, timeoutMs = REQUEST_TIMEOUT_MS, userAgent = 'Mozilla/5.0' } = {}) {
  const bodyBuf = Buffer.from(bodyStr, 'utf8');
  return new Promise(resolve => {
    let settled = false;
    const finish = result => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    try {
      const req = requestImpl(url, {
        method: 'POST',
        timeout: timeoutMs,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'Content-Length': bodyBuf.length,
          'User-Agent': userAgent,
          'Accept': 'application/json, text/plain, */*'
        }
      }, res => {
        if (res.statusCode !== 200) {
          res.resume();
          return finish({ ok: false, error: `HTTP ${res.statusCode || 0}` });
        }
        let raw = '';
        let total = 0;
        res.setEncoding('utf8');
        res.on('data', chunk => {
          total += Buffer.byteLength(chunk, 'utf8');
          if (total > MAX_RESPONSE_BYTES) {
            req.destroy();
            return finish({ ok: false, error: 'Réponse trop volumineuse' });
          }
          raw += chunk;
        });
        res.on('end', () => {
          try {
            finish({ ok: true, data: JSON.parse(raw) });
          } catch {
            finish({ ok: false, error: 'Réponse invalide' });
          }
        });
        res.on('error', () => finish({ ok: false, error: 'Erreur réseau' }));
      });

      req.on('timeout', () => {
        req.destroy();
        finish({ ok: false, error: 'Délai dépassé' });
      });
      req.on('error', () => finish({ ok: false, error: 'Hors-ligne ou service inaccessible' }));
      if (typeof req.write === 'function') req.write(bodyBuf);
      if (typeof req.end === 'function') req.end();
    } catch {
      finish({ ok: false, error: 'Erreur de requête' });
    }
  });
}

async function translateBatchViaDict(items, targetLang, opts = {}) {
  const lang = normalizeTargetLang(targetLang);
  const list = Array.isArray(items) ? items : [];
  if (!list.length) {
    return { ok: true, translations: [], detectedLang: '', targetLang: lang };
  }
  const bodyStr = list.map(s => `q=${encodeURIComponent(typeof s === 'string' ? s : '')}`).join('&');
  const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${encodeURIComponent(lang)}`;
  const res = await postFormJson(url, bodyStr, {
    requestImpl: opts.requestImpl,
    timeoutMs: opts.timeoutMs,
    userAgent: 'Mozilla/5.0'
  });
  if (!res.ok) return { ok: false, error: res.error || 'Traduction indisponible', targetLang: lang };
  const parsed = parseDictBatchResponse(res.data, list.length);
  if (!parsed) return { ok: false, error: 'Réponse invalide', targetLang: lang };
  return { ok: true, translations: parsed.translations, detectedLang: parsed.detectedLang, targetLang: lang };
}

async function translateSingleString(text, targetLang, opts = {}) {
  const lang = normalizeTargetLang(targetLang);
  const input = typeof text === 'string' ? text : '';
  if (!input.trim()) {
    return { ok: true, text: input, detectedLang: '', targetLang: lang };
  }
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(lang)}&dt=t`;
  const res = await postFormJson(url, `q=${encodeURIComponent(input)}`, {
    requestImpl: opts.requestImpl,
    timeoutMs: opts.timeoutMs,
    userAgent: 'Aero-Browser'
  });
  if (!res.ok) return { ok: false, error: res.error || 'Traduction indisponible', targetLang: lang };
  const parsed = parseTranslateResponse(res.data);
  if (!parsed.text && input.trim()) {
    return { ok: false, error: 'Réponse vide', targetLang: lang };
  }
  return { ok: true, text: parsed.text, detectedLang: parsed.detectedLang, targetLang: lang };
}

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const count = Math.max(1, Math.min(limit, items.length));
  const runners = [];
  for (let r = 0; r < count; r++) {
    runners.push((async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        results[idx] = await worker(items[idx], idx);
      }
    })());
  }
  await Promise.all(runners);
  return results;
}

async function translateTexts(texts, targetLang, opts = {}) {
  const lang = normalizeTargetLang(targetLang);
  const inputList = Array.isArray(texts) ? texts.slice(0, MAX_UNIQUE_STRINGS) : [];
  if (!inputList.length) {
    return { ok: true, translations: [], detectedLang: '', targetLang: lang };
  }

  const out = inputList.map(t => (typeof t === 'string' ? t : ''));
  const batches = packTextBatches(inputList, { maxItems: MAX_BATCH_ITEMS, maxChars: MAX_BATCH_CHARS });
  if (!batches.length) {
    return { ok: true, translations: out, detectedLang: '', targetLang: lang };
  }

  const langCounts = new Map();
  const recordLang = code => {
    if (!code) return;
    langCounts.set(code, (langCounts.get(code) || 0) + 1);
  };

  let succeededBatches = 0;
  let lastError = 'Traduction indisponible';

  await runWithConcurrency(batches, BATCH_CONCURRENCY, async batch => {
    // 1. Primary: native multi-q POST batching via dict-chrome-ex
    const dictRes = await translateBatchViaDict(batch.map(item => item.text), lang, opts);
    if (dictRes.ok) {
      for (let i = 0; i < batch.length; i++) {
        out[batch[i].index] = dictRes.translations[i].trim();
      }
      recordLang(dictRes.detectedLang);
      succeededBatches++;
      return;
    }
    if (dictRes.error) lastError = dictRes.error;

    // 2. Fallback: gtx newline-joined batch with per-item fallback on line-count mismatch
    const joined = batch.map(item => item.text).join('\n');
    const res = await translateSingleString(joined, lang, opts);
    if (res.ok) {
      const lines = res.text.split('\n');
      if (lines.length === batch.length) {
        for (let i = 0; i < batch.length; i++) {
          out[batch[i].index] = lines[i].trim();
        }
        recordLang(res.detectedLang);
        succeededBatches++;
        return;
      }
      let fallbackOk = 0;
      await runWithConcurrency(batch, FALLBACK_CONCURRENCY, async item => {
        const single = await translateSingleString(item.text, lang, opts);
        if (single.ok) {
          out[item.index] = single.text.trim();
          recordLang(single.detectedLang);
          fallbackOk++;
        } else if (single.error) {
          lastError = single.error;
        }
      });
      if (fallbackOk > 0) succeededBatches++;
    } else if (res.error) {
      lastError = res.error;
    }
  });

  if (succeededBatches === 0) {
    return { ok: false, error: lastError, targetLang: lang };
  }

  let detectedLang = '';
  let bestCount = 0;
  for (const [code, count] of langCounts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      detectedLang = code;
    }
  }

  return { ok: true, translations: out, detectedLang, targetLang: lang };
}

async function translateTextSnippet(text, targetLang, opts = {}) {
  const lang = normalizeTargetLang(targetLang);
  const cleaned = typeof text === 'string' ? text.trim().slice(0, MAX_SNIPPET_CHARS) : '';
  if (!cleaned) return { ok: false, error: 'Aucun texte à traduire', targetLang: lang };

  const dictRes = await translateBatchViaDict([cleaned], lang, opts);
  if (dictRes.ok && typeof dictRes.translations[0] === 'string' && dictRes.translations[0].trim()) {
    return { ok: true, text: dictRes.translations[0], detectedLang: dictRes.detectedLang, targetLang: lang };
  }

  const res = await translateSingleString(cleaned, lang, opts);
  if (!res.ok) return { ok: false, error: res.error || dictRes.error || 'Traduction indisponible', targetLang: lang };
  return { ok: true, text: res.text, detectedLang: res.detectedLang, targetLang: lang };
}

module.exports = {
  SUPPORTED_TRANSLATE_LANGS,
  normalizeTargetLang,
  parseTranslateResponse,
  parseDictBatchResponse,
  packTextBatches,
  translateBatchViaDict,
  translateSingleString,
  translateTexts,
  translateTextSnippet
};
