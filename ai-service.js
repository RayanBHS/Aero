const http = require('node:http');
const https = require('node:https');
const security = require('./security');

const AI_PROVIDERS = {
  gemini: {
    id: 'gemini',
    label: 'Gemini',
    kind: 'openai',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    defaultModel: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    requiresKey: true
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    kind: 'openai',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'o4-mini'],
    requiresKey: true
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    kind: 'anthropic',
    endpoint: 'https://api.anthropic.com/v1/messages',
    defaultModel: 'claude-3-5-haiku-latest',
    models: ['claude-3-5-haiku-latest', 'claude-sonnet-4-20250514'],
    requiresKey: true
  },
  groq: {
    id: 'groq',
    label: 'Groq',
    kind: 'openai',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'llama-3.3-70b-versatile',
    models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    requiresKey: true
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    kind: 'openai',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'openrouter/auto',
    models: ['openrouter/auto', 'google/gemini-2.5-flash', 'anthropic/claude-3.5-haiku', 'openai/gpt-4o-mini'],
    requiresKey: true
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama',
    kind: 'openai',
    endpoint: 'http://localhost:11434/v1/chat/completions',
    defaultModel: 'llama3.2',
    models: ['llama3.2', 'qwen2.5:7b', 'mistral'],
    requiresKey: false
  },
  lmstudio: {
    id: 'lmstudio',
    label: 'LM Studio',
    kind: 'openai',
    endpoint: 'http://localhost:1234/v1/chat/completions',
    defaultModel: 'local-model',
    models: ['local-model', 'llama-3.2-3b-instruct', 'qwen2.5-7b-instruct'],
    requiresKey: false
  },
  custom: {
    id: 'custom',
    label: 'Personnalisé',
    kind: 'openai',
    endpoint: '',
    defaultModel: 'gpt-4o-mini',
    models: [],
    requiresKey: false
  }
};

const SYSTEM_PROMPTS = {
  ask: 'Tu es Aero IA, intégré au navigateur Aero. Réponds de façon concise, fiable et directe en français à partir du contenu de la page fourni.',
  chat: 'Tu es Aero IA, assistant intégré au navigateur Aero. Réponds en français de façon claire, structurée et concise (listes courtes, gras léger, blocs de code si utile). Si du contexte de page ou d’onglets est fourni, appuie-toi dessus.',
  summarize: 'Tu es Aero IA. Résume en français le contenu fourni de manière concise et claire (3 à 5 points ou un court paragraphe).',
  keypoints: 'Tu es Aero IA. Extrais les 4 à 6 points clés essentiels du contenu fourni sous forme de liste à puces concise en français.',
  translate: 'Tu es Aero IA. Traduis fidèlement et naturellement le contenu fourni en français, sans ajouter de commentaire superflu.',
  explain: 'Tu es Aero IA. Explique simplement et pédagogiquement en français le texte ou concept fourni, avec des mots accessibles.',
  rewrite: 'Tu es Aero IA. Reformule et corrige le texte fourni en français pour le rendre plus clair, fluide et professionnel. Donne directement la version réécrite.',
  preview: 'Tu es Aero IA. En 1 ou 2 phrases très courtes en français, résume de quoi parle cette page pour un aperçu rapide au survol.',
  'boost-css': 'Tu es Aero IA spécialisé en CSS. Génère UNIQUEMENT du code CSS valide et propre pour personnaliser le site demandé. N’ajoute AUCUNE explication et AUCUN bloc markdown (pas de ```css).',
  'tidy-tabs': 'Tu es Aero IA. Regroupe les onglets fournis en 2 à 6 catégories thématiques courtes en français (ex: Dev & Docs, Médias, Recherche, Social, Achats, Travail). Réponds UNIQUEMENT avec du JSON strict au format {"groups":[{"category":"Nom","tabIds":["id1","id2"]}]} sans markdown ni texte autour.'
};

function maskApiKey(key) {
  const s = typeof key === 'string' ? key.trim() : '';
  if (!s) return '';
  if (s.length <= 8) return '••••' + s.slice(-2);
  return s.slice(0, 4) + '••••' + s.slice(-4);
}

function resolveConfig(cfg = {}) {
  const rawProvider = typeof cfg.provider === 'string' ? cfg.provider.toLowerCase().trim() : '';
  let providerId = Object.hasOwn(AI_PROVIDERS, rawProvider) ? rawProvider : '';
  if (!providerId) {
    providerId = (typeof cfg.endpoint === 'string' && cfg.endpoint.trim()) ? 'custom' : 'gemini';
  }
  const preset = AI_PROVIDERS[providerId];
  const rawEndpoint = typeof cfg.endpoint === 'string' ? cfg.endpoint.trim() : '';
  const endpoint = ((providerId === 'ollama' || providerId === 'lmstudio' || providerId === 'custom') && rawEndpoint)
    ? rawEndpoint
    : (preset.endpoint || rawEndpoint);
  const rawModel = typeof cfg.model === 'string' ? cfg.model.trim() : '';
  const model = rawModel || preset.defaultModel;
  const apiKey = typeof cfg.apiKey === 'string' ? cfg.apiKey.trim() : '';
  const configured = Boolean(
    endpoint &&
    security.webURL(endpoint) &&
    (!preset.requiresKey || Boolean(apiKey))
  );
  return {
    provider: providerId,
    label: preset.label,
    kind: preset.kind,
    endpoint,
    model,
    apiKey,
    requiresKey: preset.requiresKey,
    configured
  };
}

function stripThinkTags(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function buildRequest(resolved, { system, messages, maxTokens = 1400, temperature = 0.3, reasoningEffort = null }) {
  const safeMaxTokens = Math.max(16, Math.min(8192, Number.isSafeInteger(maxTokens) ? maxTokens : 1400));
  if (resolved.kind === 'anthropic') {
    const body = JSON.stringify({
      model: resolved.model,
      max_tokens: safeMaxTokens,
      system: String(system || ''),
      messages
    });
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
      'anthropic-version': '2023-06-01'
    };
    if (resolved.apiKey) headers['x-api-key'] = resolved.apiKey;
    return { headers, body };
  }
  const payloadObj = {
    model: resolved.model,
    messages: [{ role: 'system', content: String(system || '') }, ...messages],
    max_tokens: safeMaxTokens,
    temperature
  };
  if (resolved.provider === 'openrouter') {
    payloadObj.reasoning = { effort: reasoningEffort || 'low', exclude: true };
  }
  const body = JSON.stringify(payloadObj);
  const headers = {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body)
  };
  if (resolved.apiKey) headers['Authorization'] = `Bearer ${resolved.apiKey}`;
  if (resolved.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://github.com/RayanBHS/Aero';
    headers['X-Title'] = 'Aero Browser';
  }
  return { headers, body };
}

function extractText(json, kind = 'openai') {
  if (!json || typeof json !== 'object') return '';
  if (kind === 'anthropic') {
    if (Array.isArray(json.content)) {
      const joined = json.content
        .filter(part => part && part.type === 'text' && typeof part.text === 'string')
        .map(part => part.text)
        .join('\n');
      return stripThinkTags(joined);
    }
    return '';
  }
  const choiceContent = json.choices?.[0]?.message?.content;
  if (typeof choiceContent === 'string') {
    const cleaned = stripThinkTags(choiceContent);
    if (cleaned) return cleaned;
  }
  if (Array.isArray(choiceContent)) {
    const joined = choiceContent
      .filter(part => !(part && typeof part === 'object' && (part.type === 'thinking' || part.type === 'reasoning')))
      .map(part => (typeof part === 'string' ? part : (typeof part?.text === 'string' ? part.text : (typeof part?.content === 'string' ? part.content : ''))))
      .join('');
    const cleaned = stripThinkTags(joined);
    if (cleaned) return cleaned;
  }
  if (typeof json.choices?.[0]?.text === 'string') {
    const cleaned = stripThinkTags(json.choices[0].text);
    if (cleaned) return cleaned;
  }
  if (typeof json.output_text === 'string') {
    const cleaned = stripThinkTags(json.output_text);
    if (cleaned) return cleaned;
  }
  if (Array.isArray(json.output)) {
    const outParts = [];
    for (const item of json.output) {
      if (!item || typeof item !== 'object') continue;
      if (typeof item.text === 'string') outParts.push(item.text);
      else if (Array.isArray(item.content)) {
        for (const c of item.content) {
          if (c && (c.type === 'output_text' || c.type === 'text') && typeof c.text === 'string') {
            outParts.push(c.text);
          }
        }
      }
    }
    const cleaned = stripThinkTags(outParts.join('\n'));
    if (cleaned) return cleaned;
  }
  if (typeof json.message?.content === 'string') {
    const cleaned = stripThinkTags(json.message.content);
    if (cleaned) return cleaned;
  }
  if (typeof json.response === 'string') {
    const cleaned = stripThinkTags(json.response);
    if (cleaned) return cleaned;
  }
  return '';
}

function formatHttpError(statusCode, raw = '') {
  let detail = '';
  try {
    const parsed = JSON.parse(raw);
    const msg = parsed?.error?.message || parsed?.message || (typeof parsed?.error === 'string' ? parsed.error : '');
    if (typeof msg === 'string' && msg.trim()) detail = msg.trim().slice(0, 180);
  } catch {}
  const suffix = detail ? ` (${detail})` : '';
  if (statusCode === 401 || statusCode === 403) return `Clé API refusée ou non autorisée (${statusCode})${suffix}.`;
  if (statusCode === 404) return `Modèle ou adresse API introuvable (404)${suffix}.`;
  if (statusCode === 429) return `Quota dépassé ou trop de requêtes (429)${suffix}.`;
  if (statusCode >= 500) return `Erreur serveur du fournisseur IA (${statusCode})${suffix}.`;
  return `Erreur API (${statusCode})${suffix}.`;
}

function chat(cfg, payload = {}, { transport = null, _retried = false } = {}) {
  const resolved = resolveConfig(cfg);
  if (!resolved.configured) {
    return Promise.resolve({
      ok: false,
      offline: true,
      error: resolved.requiresKey && !resolved.apiKey
        ? 'Aucune clé API enregistrée.'
        : 'Configuration IA incomplète ou invalide.'
    });
  }

  const mode = Object.hasOwn(SYSTEM_PROMPTS, payload.mode) ? payload.mode : 'ask';
  const system = SYSTEM_PROMPTS[mode];
  const maxTokens = Number.isSafeInteger(payload.maxTokens)
    ? payload.maxTokens
    : (mode === 'preview' ? 512 : (mode === 'ask' ? 1400 : 2400));
  const temperature = (mode === 'tidy-tabs' || mode === 'boost-css') ? 0.1 : 0.3;

  const contextStr = typeof payload.context === 'string' ? payload.context.slice(0, 24000).trim() : '';
  const metaParts = [];
  if (typeof payload.pageTitle === 'string' && payload.pageTitle.trim()) metaParts.push(`Titre : ${payload.pageTitle.trim().slice(0, 200)}`);
  if (typeof payload.pageUrl === 'string' && payload.pageUrl.trim()) metaParts.push(`URL : ${payload.pageUrl.trim().slice(0, 400)}`);
  const metaPrefix = metaParts.length ? metaParts.join('\n') + '\n' : '';

  const messages = [];
  if (Array.isArray(payload.messages) && payload.messages.length) {
    for (const m of payload.messages.slice(-16)) {
      if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') continue;
      const content = m.content.trim().slice(0, 12000);
      if (!content) continue;
      const prev = messages[messages.length - 1];
      if (prev && prev.role === m.role) {
        prev.content = `${prev.content}\n\n${content}`.slice(0, 16000);
      } else {
        messages.push({ role: m.role, content });
      }
    }
  }

  const promptText = typeof payload.prompt === 'string' ? payload.prompt.trim().slice(0, 8000) : '';
  if (messages.length === 0) {
    const userContent = contextStr
      ? `${metaPrefix}Contenu :\n${contextStr}\n\nDemande : ${promptText || 'Résume ce contenu.'}`
      : (metaPrefix ? `${metaPrefix}${promptText}` : promptText);
    messages.push({ role: 'user', content: userContent || 'Bonjour' });
  } else if (contextStr || metaPrefix) {
    const last = messages[messages.length - 1];
    if (last.role === 'user' && !last.content.includes(contextStr.slice(0, 80))) {
      last.content = `${metaPrefix}${contextStr ? `Contexte :\n${contextStr}\n\n` : ''}${last.content}`;
    }
  }

  const { headers, body } = buildRequest(resolved, { system, messages, maxTokens, temperature });
  const startedAt = Date.now();

  return new Promise(resolve => {
    try {
      const parsed = new URL(resolved.endpoint);
      const client = transport || (parsed.protocol === 'https:' ? https : http);
      const req = client.request(parsed, { method: 'POST', headers, timeout: 45000 }, res => {
        let raw = '';
        if (typeof res.setEncoding === 'function') res.setEncoding('utf8');
        res.on('data', chunk => {
          if (raw.length < 1048576) raw += chunk;
        });
        res.on('end', () => {
          const latencyMs = Math.max(1, Date.now() - startedAt);
          const status = Number(res.statusCode) || 0;
          if (status >= 400) {
            resolve({ ok: false, offline: true, error: formatHttpError(status, raw) });
            return;
          }
          try {
            const json = JSON.parse(raw);
            const bodyErr = json?.error || json?.choices?.[0]?.error;
            if (bodyErr) {
              const errCode = Number(bodyErr?.code) || status;
              resolve({ ok: false, offline: true, error: formatHttpError(errCode, JSON.stringify({ error: bodyErr })) });
              return;
            }
            const answer = extractText(json, resolved.kind);
            if (answer) {
              resolve({ ok: true, answer, model: resolved.model, provider: resolved.provider, latencyMs });
              return;
            }
            const finishReason = String(
              json?.choices?.[0]?.finish_reason ||
              json?.choices?.[0]?.native_finish_reason ||
              json?.stop_reason ||
              ''
            ).toLowerCase();
            if ((finishReason === 'length' || finishReason === 'max_tokens') && !_retried) {
              const retryTokens = Math.min(8192, Math.max(4096, maxTokens * 2));
              chat(cfg, { ...payload, maxTokens: retryTokens }, { transport, _retried: true }).then(resolve);
              return;
            }
            const refusal = json?.choices?.[0]?.message?.refusal;
            if (typeof refusal === 'string' && refusal.trim()) {
              resolve({ ok: false, offline: true, error: refusal.trim().slice(0, 240) });
              return;
            }
            if (finishReason === 'content_filter') {
              resolve({ ok: false, offline: true, error: 'Réponse filtrée par le fournisseur IA.' });
              return;
            }
            if (finishReason === 'length' || finishReason === 'max_tokens') {
              resolve({ ok: false, offline: true, error: 'Limite de tokens atteinte pendant la réflexion du modèle. Réessayez ou choisissez un modèle plus rapide.' });
              return;
            }
            resolve({ ok: false, offline: true, error: 'Réponse vide du fournisseur IA.' });
          } catch {
            resolve({ ok: false, offline: true, error: 'Réponse JSON invalide du fournisseur IA.' });
          }
        });
      });
      req.on('error', err => {
        resolve({ ok: false, offline: true, error: err?.message ? `Connexion impossible : ${err.message}` : 'Connexion impossible au fournisseur IA.' });
      });
      req.on('timeout', () => {
        req.destroy();
        resolve({ ok: false, offline: true, error: 'Le fournisseur IA met trop de temps à répondre.' });
      });
      req.write(body);
      req.end();
    } catch {
      resolve({ ok: false, offline: true, error: 'Adresse du serveur IA invalide.' });
    }
  });
}

function testConnection(cfg, { transport = null } = {}) {
  return chat(
    cfg,
    { prompt: 'Réponds uniquement OK.', context: '', mode: 'ask', maxTokens: 128 },
    { transport }
  );
}

module.exports = {
  AI_PROVIDERS,
  SYSTEM_PROMPTS,
  maskApiKey,
  resolveConfig,
  buildRequest,
  extractText,
  formatHttpError,
  chat,
  testConnection
};
