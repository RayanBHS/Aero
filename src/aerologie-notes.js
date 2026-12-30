// =============================================
// AERO BROWSER — L’Aérologie Notes & Easels
// Full-featured offline-first Markdown workspace
// Authentic Jamal « verre noir » OLED + Liquid Glass
// Zero external deps · strict CSP compliant (no inline styles)
// =============================================
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    Object.assign(root, api);
  }
}(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const ICONS = {
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    easel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="13" rx="2.5"/><path d="M8 21l4-4 4 4"/><path d="M12 17v4"/></svg>',
    template: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2.5"/><line x1="4" y1="10" x2="20" y2="10"/><line x1="10" y1="10" x2="10" y2="20"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>',
    sidebar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><line x1="9" y1="4" x2="9" y2="20"/></svg>',
    outline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="8" y1="6" x2="20" y2="6"/><line x1="8" y1="12" x2="20" y2="12"/><line x1="8" y1="18" x2="20" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 19h14"/></svg>',
    print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M6 15h12v6H6z"/></svg>',
    sort: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h10M4 12h7M4 18h4"/><path d="M17 6v12m0 0-3-3m3 3 3-3"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.5"/><path d="m21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L6 18.5"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07L11 4.93"/><path d="M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 0 0 7.07 7.07L13 19.07"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="9" y1="6" x2="20" y2="6"/><line x1="9" y1="12" x2="20" y2="12"/><line x1="9" y1="18" x2="20" y2="18"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/></svg>',
    task: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="4"/><polyline points="8.5 12 11 14.5 15.5 9.5"/></svg>',
    quote: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 11H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v7c0 2.5-1.5 4-4 5"/><path d="M20 11h-4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v7c0 2.5-1.5 4-4 5"/></svg>',
    code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
    table: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="12" y1="10" x2="12" y2="20"/></svg>',
    hr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="12" x2="20" y2="12"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2.5"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="16" y1="3" x2="16" y2="7"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>'
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function todayIsoFr() {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  const NOTE_TEMPLATES = [
    {
      id: 'meeting',
      name: 'Réunion',
      desc: 'Ordre du jour, décisions et actions',
      folder: 'Travail',
      tags: ['reunion'],
      content: `# Compte-rendu de réunion\n\n- **Date** : {{DATE}}\n- **Participants** : \n\n## Ordre du jour\n- \n- \n\n## Décisions\n> \n\n## Actions à suivre\n- [ ] Action 1\n- [ ] Action 2\n`
    },
    {
      id: 'tasks',
      name: 'Liste de tâches',
      desc: 'Priorités du jour et suivi',
      folder: '',
      tags: ['taches'],
      content: `# Tâches — {{DATE}}\n\n## Priorités\n- [ ] Tâche principale\n- [ ] \n\n## À faire ensuite\n- [ ] \n- [ ] \n\n## Terminé / Notes\n- \n`
    },
    {
      id: 'course',
      name: 'Fiche de cours',
      desc: 'Notions clés, définitions et exemples',
      folder: 'Cours',
      tags: ['cours'],
      content: `# Titre du chapitre\n\n## Idées essentielles\n- \n- \n\n## Définitions & formules\n| Notion | Explication |\n| --- | --- |\n| Terme | Définition |\n\n## Exemples\n> \n\n## À réviser\n- [ ] Relire le cours\n- [ ] Refaire les exercices\n`
    },
    {
      id: 'journal',
      name: 'Journal du jour',
      desc: 'Bilan rapide, idées et demain',
      folder: 'Perso',
      tags: ['journal'],
      content: `# Journal — {{DATE}}\n\n## Ce qui a bien avancé\n- \n\n## Idées & remarques\n\n\n## Demain\n- [ ] \n`
    },
    {
      id: 'tech',
      name: 'Note technique',
      desc: 'Contexte, snippets et vérifications',
      folder: 'Dev',
      tags: ['tech'],
      content: `# Note technique\n\n## Contexte\n\n\n## Commande / extrait\n\`\`\`bash\n# commande utile\n\`\`\`\n\n## Points de contrôle\n- [ ] Tester en local\n- [ ] Documenter\n`
    }
  ];

  // =============================================
  // PURE HELPERS (exported for unit tests)
  // =============================================
  function countWordsAndTasks(content) {
    const raw = typeof content === 'string' ? content : '';
    const trimmed = raw.trim();
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
    const chars = raw.length;
    const readingMin = words ? Math.max(1, Math.round(words / 220)) : 0;
    let tasksTotal = 0;
    let tasksDone = 0;
    const lines = raw.split(/\r?\n/);
    let inFence = false;
    for (const line of lines) {
      if (/^\s*```/.test(line)) { inFence = !inFence; continue; }
      if (inFence) continue;
      const m = line.match(/^\s*[-*]\s+\[([ xX])\]\s+/);
      if (m) {
        tasksTotal++;
        if (m[1].toLowerCase() === 'x') tasksDone++;
      }
    }
    return { words, chars, readingMin, tasksTotal, tasksDone };
  }

  function getNotesMetaLabel(item) {
    if (!item) return '';
    if (item.kind === 'easel') {
      const count = (item.items || []).length;
      return count <= 1 ? `${count} carte` : `${count} cartes`;
    }
    const { words } = countWordsAndTasks(item.content || '');
    return words <= 1 ? `${words} mot` : `${words} mots`;
  }

  function toggleChecklistLine(content, lineIndex) {
    const raw = typeof content === 'string' ? content : '';
    const lines = raw.split('\n');
    const idx = Number(lineIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= lines.length) return raw;
    lines[idx] = lines[idx].replace(/^(\s*[-*]\s+\[)([ xX])(\])/, (_all, p1, mark, p3) => {
      return `${p1}${mark.toLowerCase() === 'x' ? ' ' : 'x'}${p3}`;
    });
    return lines.join('\n');
  }

  function extractHeadings(content) {
    const raw = typeof content === 'string' ? content : '';
    const lines = raw.split(/\r?\n/);
    const out = [];
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*```/.test(line)) { inFence = !inFence; continue; }
      if (inFence) continue;
      const m = line.match(/^(#{1,4})\s+(.+?)\s*#*$/);
      if (m) {
        const text = m[2].trim();
        const id = `h-${i}-${text.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`;
        out.push({ level: m[1].length, text, lineIndex: i, id });
      }
    }
    return out;
  }

  function stripMarkdownSnippet(content, maxLen = 68) {
    const raw = typeof content === 'string' ? content : '';
    if (!raw.trim()) return 'Vide';
    const cleaned = raw
      .replace(/```[\s\S]*?```/g, ' [code] ')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^\s*[-*]\s+\[[ xX]\]\s+/gm, '')
      .replace(/^\s*[-*>]\s+/gm, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/(\*\*|__|~~|`+|==)/g, '')
      .replace(/\|/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return 'Vide';
    return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen).trim()}…` : cleaned;
  }

  function isSafeWebUrl(url) {
    if (typeof url !== 'string') return false;
    const trimmed = url.trim();
    return /^https?:\/\/\S+$/i.test(trimmed) && trimmed.length <= 2048;
  }

  function normalizeTag(raw) {
    if (typeof raw !== 'string') return '';
    const norm = raw.trim().replace(/^#+/, '').toLowerCase();
    if (!norm || norm.length > 28 || /[\s\x00-\x1f]/.test(norm)) return '';
    return norm;
  }

  // =============================================
  // SAFE MARKDOWN DOM RENDERER (Zero innerHTML, Zero inline style)
  // =============================================
  function appendInlineMarkdown(parent, text, opts = {}) {
    const tokenRe = /(\*\*[^*\n]+\*\*|~~[^~\n]+~~|==[^=\n]+==|`[^`\n]+`|\*[^*\n]+\*|\[[^\]\n]+\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>]+)|(^|[\s(])#([a-zA-Z0-9À-ÿ_-]{1,28})\b)/g;
    let last = 0;
    let m;
    while ((m = tokenRe.exec(text)) !== null) {
      if (m.index > last) {
        parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      }
      const tok = m[0];
      if (tok.startsWith('**') && tok.endsWith('**')) {
        parent.appendChild(el('strong', '', tok.slice(2, -2)));
      } else if (tok.startsWith('~~') && tok.endsWith('~~')) {
        parent.appendChild(el('del', '', tok.slice(2, -2)));
      } else if (tok.startsWith('==') && tok.endsWith('==')) {
        parent.appendChild(el('mark', 'an-md-mark', tok.slice(2, -2)));
      } else if (tok.startsWith('`') && tok.endsWith('`')) {
        parent.appendChild(el('code', 'an-md-code-inline', tok.slice(1, -1)));
      } else if (tok.startsWith('*') && tok.endsWith('*')) {
        parent.appendChild(el('em', '', tok.slice(1, -1)));
      } else if (m[2]) {
        const label = tok.slice(1, tok.indexOf(']('));
        const href = m[2];
        const a = el('a', 'an-md-link', label);
        a.href = href;
        a.rel = 'noopener noreferrer';
        a.title = href;
        a.addEventListener('click', ev => {
          ev.preventDefault();
          if (opts.onOpenUrl) opts.onOpenUrl(href);
        });
        parent.appendChild(a);
      } else if (m[3]) {
        let href = m[3];
        let trail = '';
        while (/[.,;:!?)]$/.test(href)) {
          trail = href.slice(-1) + trail;
          href = href.slice(0, -1);
        }
        if (isSafeWebUrl(href)) {
          const a = el('a', 'an-md-link', href);
          a.href = href;
          a.rel = 'noopener noreferrer';
          a.addEventListener('click', ev => {
            ev.preventDefault();
            if (opts.onOpenUrl) opts.onOpenUrl(href);
          });
          parent.appendChild(a);
          if (trail) parent.appendChild(document.createTextNode(trail));
        } else {
          parent.appendChild(document.createTextNode(m[3]));
        }
      } else if (m[5]) {
        if (m[4]) parent.appendChild(document.createTextNode(m[4]));
        const tag = normalizeTag(m[5]);
        if (tag) {
          const chip = el('button', 'an-md-tag', `#${tag}`);
          chip.type = 'button';
          chip.addEventListener('click', () => {
            if (opts.onClickTag) opts.onClickTag(tag);
          });
          parent.appendChild(chip);
        } else {
          parent.appendChild(document.createTextNode(`#${m[5]}`));
        }
      } else {
        parent.appendChild(document.createTextNode(tok));
      }
      last = m.index + tok.length;
    }
    if (last < text.length) {
      parent.appendChild(document.createTextNode(text.slice(last)));
    }
  }

  function splitTableCells(rowLine) {
    let s = rowLine.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|')) s = s.slice(0, -1);
    return s.split('|').map(c => c.trim());
  }

  function isTableSeparator(line) {
    const cells = splitTableCells(line);
    return cells.length > 0 && cells.every(c => /^:?-{2,}:?$/.test(c));
  }

  function renderMarkdownToFragment(content, opts = {}) {
    const frag = document.createDocumentFragment();
    const raw = typeof content === 'string' ? content : '';
    if (!raw.trim()) {
      frag.appendChild(el('div', 'an-md-empty', 'Rien à prévisualiser pour l’instant. Passez en mode Écrire ou Split.'));
      return frag;
    }

    const lines = raw.split(/\r?\n/);
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Blank line
      if (!line.trim()) { i++; continue; }

      // Fenced code block
      const fenceMatch = line.match(/^\s*```(\S*)\s*$/);
      if (fenceMatch) {
        const lang = fenceMatch[1] || 'code';
        const codeLines = [];
        i++;
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
          codeLines.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++;
        const codeText = codeLines.join('\n');
        const box = el('div', 'an-md-codebox');
        const head = el('div', 'an-md-codebox-head');
        head.appendChild(el('span', 'an-md-code-lang', lang));
        const copyBtn = el('button', 'an-md-code-copy', 'Copier');
        copyBtn.type = 'button';
        copyBtn.addEventListener('click', () => {
          if (opts.onCopyCode) opts.onCopyCode(codeText, copyBtn);
        });
        head.appendChild(copyBtn);
        const pre = el('pre', 'an-md-pre');
        pre.appendChild(el('code', '', codeText));
        box.append(head, pre);
        frag.appendChild(box);
        continue;
      }

      // Horizontal rule
      if (/^\s*(?:---+|===+|\*\*\*+)\s*$/.test(line)) {
        frag.appendChild(el('hr', 'an-md-hr'));
        i++;
        continue;
      }

      // ATX heading
      const hMatch = line.match(/^(#{1,4})\s+(.+?)\s*#*$/);
      if (hMatch) {
        const lvl = hMatch[1].length;
        const h = el(`h${lvl}`, `an-md-h an-md-h${lvl}`);
        h.dataset.headingLine = String(i);
        appendInlineMarkdown(h, hMatch[2].trim(), opts);
        frag.appendChild(h);
        i++;
        continue;
      }

      // GFM Table
      if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
        const headers = splitTableCells(line);
        const tableWrap = el('div', 'an-md-table-wrap');
        const table = el('table', 'an-md-table');
        const thead = document.createElement('thead');
        const htr = document.createElement('tr');
        headers.forEach(hText => {
          const th = document.createElement('th');
          appendInlineMarkdown(th, hText, opts);
          htr.appendChild(th);
        });
        thead.appendChild(htr);
        table.appendChild(thead);

        const tbody = document.createElement('tbody');
        i += 2;
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
          const cells = splitTableCells(lines[i]);
          const tr = document.createElement('tr');
          for (let c = 0; c < Math.max(headers.length, cells.length); c++) {
            const td = document.createElement('td');
            appendInlineMarkdown(td, cells[c] || '', opts);
            tr.appendChild(td);
          }
          tbody.appendChild(tr);
          i++;
        }
        table.appendChild(tbody);
        tableWrap.appendChild(table);
        frag.appendChild(tableWrap);
        continue;
      }

      // Blockquote
      if (/^\s*>\s?/.test(line)) {
        const bq = el('blockquote', 'an-md-quote');
        const qLines = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          qLines.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        qLines.forEach((ql, idx) => {
          if (idx > 0) bq.appendChild(document.createElement('br'));
          appendInlineMarkdown(bq, ql, opts);
        });
        frag.appendChild(bq);
        continue;
      }

      // Task list
      if (/^\s*[-*]\s+\[([ xX])\]\s+/.test(line)) {
        const ul = el('ul', 'an-md-tasks');
        while (i < lines.length) {
          const tm = lines[i].match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
          if (!tm) break;
          const lineIdx = i;
          const done = tm[1].toLowerCase() === 'x';
          const li = el('li', `an-md-task${done ? ' is-done' : ''}`);
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = done;
          cb.className = 'an-md-checkbox';
          cb.dataset.lineIndex = String(lineIdx);
          cb.addEventListener('change', () => {
            if (opts.onToggleTask) opts.onToggleTask(lineIdx);
          });
          const label = el('span', 'an-md-task-text');
          appendInlineMarkdown(label, tm[2], opts);
          li.append(cb, label);
          ul.appendChild(li);
          i++;
        }
        frag.appendChild(ul);
        continue;
      }

      // Unordered list
      if (/^\s*[-*]\s+/.test(line)) {
        const ul = el('ul', 'an-md-ul');
        while (i < lines.length) {
          const um = lines[i].match(/^\s*[-*]\s+(.*)$/);
          if (!um || /^\s*[-*]\s+\[[ xX]\]\s+/.test(lines[i])) break;
          const li = el('li', '');
          appendInlineMarkdown(li, um[1], opts);
          ul.appendChild(li);
          i++;
        }
        frag.appendChild(ul);
        continue;
      }

      // Ordered list
      if (/^\s*\d+\.\s+/.test(line)) {
        const ol = el('ol', 'an-md-ol');
        while (i < lines.length) {
          const om = lines[i].match(/^\s*\d+\.\s+(.*)$/);
          if (!om) break;
          const li = el('li', '');
          appendInlineMarkdown(li, om[1], opts);
          ol.appendChild(li);
          i++;
        }
        frag.appendChild(ol);
        continue;
      }

      // Paragraph
      const p = el('p', 'an-md-p');
      const pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^\s*```/.test(lines[i]) &&
        !/^(#{1,4})\s+/.test(lines[i]) &&
        !/^\s*>\s?/.test(lines[i]) &&
        !/^\s*[-*]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i]) &&
        !/^\s*(?:---+|===+|\*\*\*+)\s*$/.test(lines[i]) &&
        !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        pLines.push(lines[i]);
        i++;
      }
      pLines.forEach((pl, idx) => {
        if (idx > 0) p.appendChild(document.createElement('br'));
        appendInlineMarkdown(p, pl, opts);
      });
      frag.appendChild(p);
    }

    return frag;
  }

  function downloadTextFile(filename, content, mime = 'text/markdown;charset=utf-8') {
    try {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 1000);
      return true;
    } catch {
      return false;
    }
  }

  function safeExportName(title, ext) {
    const base = String(title || 'note')
      .trim()
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .replace(/\s+/g, '-')
      .slice(0, 64) || 'note';
    return `${base}.${ext}`;
  }

  function copyToClipboard(text, okMsg) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(() => {
        if (okMsg && typeof showToast === 'function') showToast(okMsg);
      }).catch(() => {});
    }
  }

  function openExternalUrl(url) {
    if (!isSafeWebUrl(url)) return;
    if (typeof createNewTab === 'function') {
      const t = createNewTab(url, false, state.activeSpace);
      if (t && typeof selectTab === 'function') selectTab(t.id, typeof getFocusedPanel === 'function' ? getFocusedPanel() : 'left');
    } else if (window.pwaApi && typeof window.pwaApi.notifyHost === 'function') {
      window.pwaApi.notifyHost('aerologie-open-url', url);
    }
  }

  // =============================================
  // MAIN WORKSPACE: mountNotesSurface(container)
  // =============================================
  function mountNotesSurface(container) {
    if (!container) return () => {};

    const ui = {
      filter: 'all',      // 'all' | 'note' | 'easel'
      pinnedOnly: false,
      folderFilter: '',
      tagFilter: '',
      sort: 'updated',    // 'updated' | 'created' | 'title'
      search: '',
      viewMode: 'write',  // 'write' | 'split' | 'read'
      focusMode: false,
      outlineOpen: false,
      findOpen: false,
      activeId: (typeof activeStudioId !== 'undefined' && activeStudioId && state.notes.some(n => n.id === activeStudioId))
        ? activeStudioId
        : (state.notes[0]?.id || null)
    };

    if (!state.notes.length && typeof createStudioItem === 'function') {
      const created = createStudioItem('note', 'Nouvelle note', '');
      ui.activeId = created.id;
    }

    container.replaceChildren();
    container.classList.add('aerologie-notes-host');

    const shell = el('div', 'aero-notes-shell');
    shell.dataset.view = ui.viewMode;
    const closeCompactMenu = () => {
      shell.classList.remove('is-menu-open');
    };

    // Popover close registry
    let openPopoverEl = null;
    const closePopover = () => {
      if (openPopoverEl) {
        openPopoverEl.remove();
        openPopoverEl = null;
      }
    };
    const showPopover = (anchorEl, contentEl, align = 'left', placement = 'bottom') => {
      const wasSame = openPopoverEl && openPopoverEl._anchor === anchorEl;
      closePopover();
      if (wasSame) return null;
      const pop = el('div', `an-popover aero-lg-verre${align === 'right' ? ' is-right' : ''}${placement === 'top' ? ' is-above' : ''}`);
      pop._anchor = anchorEl;
      pop.appendChild(contentEl);
      shell.appendChild(pop);
      const sRect = shell.getBoundingClientRect();
      const aRect = anchorEl.getBoundingClientRect();
      if (placement === 'top') {
        const bottom = Math.max(12, Math.round(sRect.bottom - aRect.top + 10));
        pop.style.bottom = `${bottom}px`;
      } else {
        const top = Math.max(8, Math.round(aRect.bottom - sRect.top + 8));
        pop.style.top = `${top}px`;
      }
      if (align === 'right') {
        const right = Math.max(8, Math.round(sRect.right - aRect.right));
        pop.style.right = `${right}px`;
      } else {
        const left = Math.max(8, Math.min(Math.round(sRect.width - 250), Math.round(aRect.left - sRect.left)));
        pop.style.left = `${left}px`;
      }
      openPopoverEl = pop;
      return pop;
    };

    // --- Left Sidebar ---
    const sidebar = el('aside', 'an-sidebar');

    const brandRow = el('div', 'an-brand-row');
    const brandText = el('div', 'an-brand-text');
    brandText.append(
      el('span', 'an-surtitre', 'Aérologie'),
      el('h1', 'an-brand-title', 'Notes')
    );
    const brandActions = el('div', 'an-brand-actions');
    const btnTemplates = el('button', 'an-icon-btn an-templates-btn aero-lg-verre verre-vivant');
    btnTemplates.type = 'button';
    btnTemplates.title = 'Modèles de note';
    btnTemplates.setAttribute('aria-label', 'Modèles de note');
    btnTemplates.innerHTML = ICONS.template;
    const importBtn = el('button', 'an-icon-btn aero-lg-verre verre-vivant');
    importBtn.type = 'button';
    importBtn.title = 'Importer un fichier .md ou .txt';
    importBtn.setAttribute('aria-label', 'Importer un fichier Markdown ou texte');
    importBtn.innerHTML = ICONS.upload;
    const importInput = document.createElement('input');
    importInput.type = 'file';
    importInput.accept = '.md,.markdown,.txt,text/plain,text/markdown';
    importInput.className = 'an-hidden-file';
    brandActions.append(btnTemplates, importBtn, importInput);
    brandRow.append(brandText, brandActions);

    const actions = el('div', 'an-actions');
    const btnNewNote = el('button', 'an-btn-primary verre-vivant');
    btnNewNote.type = 'button';
    btnNewNote.innerHTML = `${ICONS.plus}<span>Nouvelle note</span>`;
    const btnNewEasel = el('button', 'an-btn-glass aero-lg-verre verre-vivant');
    btnNewEasel.type = 'button';
    btnNewEasel.innerHTML = `${ICONS.easel}<span>Easel</span>`;
    actions.append(btnNewNote, btnNewEasel);

    const searchWrap = el('div', 'an-search-wrap');
    const searchIcon = el('span', 'an-search-ico');
    searchIcon.innerHTML = ICONS.search;
    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'an-search';
    searchInput.placeholder = 'Rechercher…';
    searchInput.spellcheck = false;
    searchInput.setAttribute('aria-label', 'Rechercher dans les notes');
    searchWrap.append(searchIcon, searchInput);

    // Exact Jamal Sliding-Lens filter (preserves .an-filter-sel .jam-selecteur__lentille contract)
    const filterEl = el('div', 'jam-selecteur an-filter-sel');
    filterEl.setAttribute('role', 'group');
    filterEl.setAttribute('aria-label', 'Filtrer les notes et Easels');
    const filterLens = el('span', 'jam-selecteur__lentille');
    filterLens.setAttribute('aria-hidden', 'true');
    filterEl.appendChild(filterLens);
    for (const [val, lbl] of [['all', 'Tout'], ['note', 'Notes'], ['easel', 'Easels']]) {
      const b = el('button', 'jam-selecteur__choix', lbl);
      b.type = 'button';
      b.dataset.notesFilter = val;
      filterEl.appendChild(b);
    }

    const subFilterRow = el('div', 'an-subfilters');
    const btnPinFilter = el('button', 'an-chip-filter');
    btnPinFilter.type = 'button';
    btnPinFilter.innerHTML = `${ICONS.pin}<span>Épinglées</span>`;
    const btnSort = el('button', 'an-chip-filter an-sort-btn');
    btnSort.type = 'button';
    const sortLabels = { updated: 'Récentes', created: 'Créées', title: 'A–Z' };
    btnSort.innerHTML = `${ICONS.sort}<span>Récentes</span>`;
    subFilterRow.append(btnPinFilter, btnSort);

    const facetsRow = el('div', 'an-facets hidden');
    const listEl = el('div', 'an-list');

    sidebar.append(brandRow, actions, searchWrap, filterEl, subFilterRow, facetsRow, listEl);

    // --- Main Workspace ---
    const main = el('section', 'an-main');

    const topbar = el('header', 'an-topbar');
    const topLeft = el('div', 'an-topbar-left');
    const btnBack = el('button', 'an-back-btn aero-lg-verre verre-vivant');
    btnBack.type = 'button';
    btnBack.title = 'Retour aux notes';
    btnBack.setAttribute('aria-label', 'Retour aux notes');
    btnBack.innerHTML = `${ICONS.back}<span>Notes</span>`;
    btnBack.addEventListener('click', () => {
      shell.classList.add('is-menu-open');
    });
    const btnFocus = el('button', 'an-icon-btn an-focus-btn aero-lg-verre verre-vivant');
    btnFocus.type = 'button';
    btnFocus.title = 'Mode Focus (Ctrl+\\)';
    btnFocus.setAttribute('aria-label', 'Basculer le mode Focus');
    btnFocus.innerHTML = ICONS.sidebar;
    topLeft.append(btnBack, btnFocus);

    // Jamal View Mode Selector (Write / Split / Read)
    const viewSel = el('div', 'an-view-sel aero-lg-verre');
    const viewLens = el('div', 'an-view-sel__lentille');
    viewLens.setAttribute('aria-hidden', 'true');
    viewSel.appendChild(viewLens);
    const VIEW_MODES = [['write', 'Écrire'], ['split', 'Split'], ['read', 'Lire']];
    VIEW_MODES.forEach(([id, label], idx) => {
      const vb = el('button', `an-view-sel__tab${idx === 0 ? ' is-active' : ''}`, label);
      vb.type = 'button';
      vb.dataset.viewMode = id;
      viewSel.appendChild(vb);
    });

    const topRight = el('div', 'an-topbar-right');
    const btnPin = el('button', 'an-icon-btn an-pin-btn aero-lg-verre verre-vivant');
    btnPin.type = 'button';
    btnPin.title = 'Épingler';
    btnPin.setAttribute('aria-label', 'Épingler cette note');
    btnPin.innerHTML = ICONS.pin;

    const btnFind = el('button', 'an-icon-btn an-find-btn aero-lg-verre verre-vivant');
    btnFind.type = 'button';
    btnFind.title = 'Rechercher dans la note (Ctrl+F)';
    btnFind.setAttribute('aria-label', 'Rechercher dans la note');
    btnFind.innerHTML = ICONS.search;

    const btnOutline = el('button', 'an-icon-btn an-outline-btn aero-lg-verre verre-vivant hidden');
    btnOutline.type = 'button';
    btnOutline.title = 'Sommaire';
    btnOutline.setAttribute('aria-label', 'Afficher le sommaire');
    btnOutline.innerHTML = ICONS.outline;

    const btnCopy = el('button', 'an-icon-btn an-copy-btn aero-lg-verre verre-vivant');
    btnCopy.type = 'button';
    btnCopy.title = 'Copier la note';
    btnCopy.setAttribute('aria-label', 'Copier la note');
    btnCopy.innerHTML = ICONS.copy;

    const btnMore = el('button', 'an-icon-btn an-more-btn aero-lg-verre verre-vivant');
    btnMore.type = 'button';
    btnMore.title = 'Options & Export';
    btnMore.setAttribute('aria-label', 'Options et export');
    btnMore.innerHTML = ICONS.more;

    topRight.append(btnPin, btnFind, btnOutline, btnCopy, btnMore);
    topbar.append(topLeft, viewSel, topRight);

    // Find & Replace Bar
    const findBar = el('div', 'an-findbar hidden');
    const findInp = document.createElement('input');
    findInp.type = 'text';
    findInp.className = 'an-find-inp';
    findInp.placeholder = 'Rechercher…';
    const findCount = el('span', 'an-find-count', '0 / 0');
    const findPrev = el('button', 'an-find-btn-sm'); findPrev.type = 'button'; findPrev.innerHTML = ICONS.up;
    const findNext = el('button', 'an-find-btn-sm'); findNext.type = 'button'; findNext.innerHTML = ICONS.down;
    const replaceInp = document.createElement('input');
    replaceInp.type = 'text';
    replaceInp.className = 'an-find-inp';
    replaceInp.placeholder = 'Remplacer par…';
    const btnReplaceOne = el('button', 'an-find-pill', 'Remplacer'); btnReplaceOne.type = 'button';
    const btnReplaceAll = el('button', 'an-find-pill', 'Tout'); btnReplaceAll.type = 'button';
    const findClose = el('button', 'an-find-btn-sm'); findClose.type = 'button'; findClose.innerHTML = ICONS.close;
    findBar.append(findInp, findCount, findPrev, findNext, replaceInp, btnReplaceOne, btnReplaceAll, findClose);

    // Document Header (title + quiet metadata ribbon + inline tags)
    const docHead = el('div', 'an-doc-head');
    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.className = 'an-title-input';
    titleInput.placeholder = 'Sans titre';
    titleInput.spellcheck = false;
    titleInput.setAttribute('aria-label', 'Titre de la note');

    const docMetaRow = el('div', 'an-doc-meta-row');
    const btnFolder = el('button', 'an-meta-chip an-folder-btn');
    btnFolder.type = 'button';
    btnFolder.title = 'Classer dans un dossier';
    btnFolder.innerHTML = `${ICONS.folder}<span>Dossier</span>`;

    const metaEl = el('span', 'an-meta');
    const metaExtraEl = el('span', 'an-meta-extra hidden');

    const tagsRow = el('div', 'an-tags-row');
    const tagsList = el('div', 'an-tags-list');
    const tagInput = document.createElement('input');
    tagInput.type = 'text';
    tagInput.className = 'an-tag-input';
    tagInput.placeholder = '+ tag';
    tagInput.spellcheck = false;
    tagInput.setAttribute('aria-label', 'Ajouter un tag');
    tagsRow.append(tagsList, tagInput);

    docMetaRow.append(
      btnFolder,
      el('span', 'an-meta-dot', '·'),
      metaEl,
      metaExtraEl,
      tagsRow
    );
    docHead.append(titleInput, docMetaRow);

    // Work Body (Editor + Preview + Outline)
    const workBody = el('div', 'an-work-body');
    const editorWrap = el('div', 'an-editor-wrap');
    const editor = document.createElement('textarea');
    editor.className = 'an-editor';
    editor.placeholder = 'Écrivez en Markdown librement… (tapez / pour les commandes)';
    editor.setAttribute('aria-label', 'Contenu de la note');
    editorWrap.appendChild(editor);

    const preview = el('article', 'an-preview');
    preview.setAttribute('aria-label', 'Aperçu Markdown');

    const outlineEl = el('aside', 'an-outline hidden');
    outlineEl.setAttribute('aria-label', 'Sommaire de la note');

    workBody.append(editorWrap, preview, outlineEl);

    // Floating Jamal Liquid-Glass Formatting Dock (compact, non-clipping)
    const formatDockWrap = el('div', 'an-format-dock-wrap');
    const formatDock = el('div', 'an-format-dock aero-lg-dock verre-vivant');
    const fmtItems = [
      { id: 'h1', label: 'H1', title: 'Titre 1' },
      { id: 'h2', label: 'H2', title: 'Titre 2 (Ctrl+Shift+H)' },
      { id: 'bold', label: 'G', title: 'Gras (Ctrl+B)' },
      { id: 'italic', label: 'I', title: 'Italique (Ctrl+I)' },
      { id: 'code', icon: ICONS.code, title: 'Code en ligne (Ctrl+E)' },
      { id: 'sep1', sep: true },
      { id: 'ul', icon: ICONS.list, title: 'Liste à puces' },
      { id: 'task', icon: ICONS.task, title: 'Checklist (Ctrl+Shift+L)' },
      { id: 'quote', icon: ICONS.quote, title: 'Citation' },
      { id: 'link', icon: ICONS.link, title: 'Lien (Ctrl+K)' },
      { id: 'insert-more', icon: ICONS.plus, title: 'Insérer…' }
    ];
    for (const f of fmtItems) {
      if (f.sep) {
        formatDock.appendChild(el('span', 'an-fmt-sep'));
        continue;
      }
      const b = el('button', `an-fmt-btn${f.id === 'bold' ? ' is-bold' : (f.id === 'italic' ? ' is-italic' : (f.id === 'strike' ? ' is-strike' : ''))}`);
      b.type = 'button';
      b.dataset.fmt = f.id;
      b.title = f.title;
      b.setAttribute('aria-label', f.title);
      if (f.icon) b.innerHTML = f.icon;
      else b.textContent = f.label;
      formatDock.appendChild(b);
    }
    formatDockWrap.appendChild(formatDock);

    // Upgraded Easel Workspace
    const easelWrap = el('div', 'an-easel-wrap hidden');
    const easelBar = el('div', 'an-easel-toolbar');
    const mkTool = (label, icon, fn, cls = 'an-btn-glass aero-lg-verre') => {
      const b = el('button', `${cls} verre-vivant`);
      b.type = 'button';
      b.innerHTML = `${icon || ''}<span>${label}</span>`;
      b.addEventListener('click', fn);
      return b;
    };
    const easelImageInput = document.createElement('input');
    easelImageInput.type = 'file';
    easelImageInput.accept = 'image/png,image/jpeg,image/webp';
    easelImageInput.className = 'an-hidden-file';

    easelBar.append(
      mkTool('Carte texte', ICONS.plus, () => {
        const cur = getActiveItem();
        if (!cur || cur.kind !== 'easel') return;
        activeStudioId = cur.id;
        addCardToEasel({ type: 'text', text: '' });
        renderMain();
        renderList();
      }),
      mkTool('Carte lien', ICONS.link, ev => {
        const box = el('div', 'an-pop-form');
        const urlInp = document.createElement('input');
        urlInp.type = 'url';
        urlInp.className = 'an-pop-input';
        urlInp.placeholder = 'https://…';
        const lblInp = document.createElement('input');
        lblInp.type = 'text';
        lblInp.className = 'an-pop-input';
        lblInp.placeholder = 'Libellé (optionnel)';
        const go = el('button', 'an-btn-primary', 'Ajouter le lien');
        go.type = 'button';
        const submit = () => {
          const u = urlInp.value.trim();
          if (!isSafeWebUrl(u)) return;
          const cur = getActiveItem();
          if (!cur || cur.kind !== 'easel') return;
          activeStudioId = cur.id;
          addCardToEasel({ type: 'link', text: lblInp.value.trim() || u, url: u });
          closePopover();
          renderMain();
          renderList();
        };
        go.addEventListener('click', submit);
        urlInp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
        lblInp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
        box.append(el('div', 'an-pop-title', 'Ajouter un lien'), urlInp, lblInp, go);
        showPopover(ev.currentTarget, box, 'left');
        setTimeout(() => urlInp.focus(), 10);
      }),
      mkTool('Image', ICONS.image, () => easelImageInput.click()),
      easelImageInput
    );

    if (document.getElementById('capture-overlay')) {
      if (typeof state !== 'undefined' && Array.isArray(state.tabs)) {
        easelBar.appendChild(mkTool('Onglet actif', ICONS.link, () => {
          const tab = state.tabs.find(t => t.id === state.activeTabId[getFocusedPanel()]);
          if (!tab) return typeof showToast === 'function' && showToast('Aucun onglet actif à épingler');
          const cur = getActiveItem();
          if (!cur || cur.kind !== 'easel') return;
          activeStudioId = cur.id;
          addCardToEasel({ type: 'link', text: tab.title, url: tab.url });
          renderMain();
          renderList();
        }));
      }
      if (typeof startRegionCapture === 'function') {
        easelBar.appendChild(mkTool('Capturer une zone', ICONS.image, () => startRegionCapture(), 'an-btn-primary'));
      }
    }

    const easelCanvas = el('div', 'studio-easel-canvas an-easel-canvas');
    easelWrap.append(easelBar, easelCanvas);

    // Empty state
    const emptyEl = el('div', 'an-empty hidden');
    const emptyTitle = el('div', 'an-empty-title', 'Aucune note ici');
    const emptySub = el('div', 'an-empty-sub', 'Créez une note, utilisez un modèle ou ajustez vos filtres.');
    const emptyCta = el('button', 'an-btn-primary', 'Nouvelle note');
    emptyCta.type = 'button';
    emptyCta.addEventListener('click', () => createNoteFromTemplate(null));
    emptyEl.append(emptyTitle, emptySub, emptyCta);

    // Slash Command Menu
    const slashMenu = el('div', 'an-slash-menu aero-lg-verre hidden');
    const SLASH_CMDS = [
      { id: 'h1', label: 'Titre 1', hint: '# ', insert: '# ' },
      { id: 'h2', label: 'Titre 2', hint: '## ', insert: '## ' },
      { id: 'h3', label: 'Titre 3', hint: '### ', insert: '### ' },
      { id: 'task', label: 'Checklist', hint: '- [ ] ', insert: '- [ ] ' },
      { id: 'ul', label: 'Liste à puces', hint: '- ', insert: '- ' },
      { id: 'ol', label: 'Liste numérotée', hint: '1. ', insert: '1. ' },
      { id: 'quote', label: 'Citation', hint: '> ', insert: '> ' },
      { id: 'codeblock', label: 'Bloc de code', hint: '```', insert: '```\n\n```' },
      { id: 'table', label: 'Tableau', hint: '| |', insert: '| Colonne 1 | Colonne 2 |\n| --- | --- |\n|  |  |' },
      { id: 'hr', label: 'Séparateur', hint: '---', insert: '---\n' },
      { id: 'date', label: 'Date du jour', hint: todayIsoFr(), insert: todayIsoFr() }
    ];
    let slashOpen = false;
    let slashIndex = 0;
    let slashStart = 0;
    let slashMatches = [];

    // Drop overlay
    const dropOverlay = el('div', 'an-drop-overlay hidden');
    dropOverlay.appendChild(el('div', 'an-drop-card', 'Déposez votre fichier .md ou .txt pour créer une note'));

    main.append(topbar, findBar, docHead, workBody, easelWrap, emptyEl, formatDockWrap);
    shell.append(sidebar, main, slashMenu, dropOverlay);
    container.appendChild(shell);

    const liquidGlass = window.AeroLiquidGlass?.mountLiquidGlass
      ? window.AeroLiquidGlass.mountLiquidGlass(shell)
      : { refresh() {}, destroy() {} };

    // --- State Helpers ---
    const getActiveItem = () => state.notes.find(n => n.id === ui.activeId) || null;

    const getAllFolders = () => {
      const set = new Set();
      for (const n of state.notes) {
        if (n.folder) set.add(n.folder);
      }
      return [...set].sort((a, b) => a.localeCompare(b, 'fr'));
    };

    const getAllTags = () => {
      const set = new Set();
      for (const n of state.notes) {
        if (Array.isArray(n.tags)) {
          for (const t of n.tags) if (t) set.add(t);
        }
      }
      return [...set].sort((a, b) => a.localeCompare(b, 'fr'));
    };

    const getFiltered = () => {
      const q = ui.search.trim().toLowerCase();
      const items = state.notes.filter(item => {
        if (ui.filter !== 'all' && item.kind !== ui.filter) return false;
        if (ui.pinnedOnly && !item.pinned) return false;
        if (ui.folderFilter && (item.folder || '') !== ui.folderFilter) return false;
        if (ui.tagFilter && !(Array.isArray(item.tags) && item.tags.includes(ui.tagFilter))) return false;
        if (!q) return true;
        return (
          (item.title || '').toLowerCase().includes(q) ||
          (item.content || '').toLowerCase().includes(q) ||
          (item.folder || '').toLowerCase().includes(q) ||
          (Array.isArray(item.tags) && item.tags.some(t => t.includes(q)))
        );
      });
      items.sort((a, b) => {
        const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        if (pinDiff !== 0) return pinDiff;
        if (ui.sort === 'title') return (a.title || '').localeCompare(b.title || '', 'fr');
        if (ui.sort === 'created') return (b.createdAt || b.updatedAt || 0) - (a.createdAt || a.updatedAt || 0);
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });
      return items;
    };

    const persistNotes = () => {
      if (typeof saveNotes === 'function') saveNotes();
      if (document.getElementById('studio-overlay')?.classList.contains('show') && typeof renderStudio === 'function') {
        renderStudio();
      }
    };

    let previewTimer = null;
    const renderPreviewNow = () => {
      const cur = getActiveItem();
      if (!cur || cur.kind !== 'note') return;
      preview.replaceChildren(
        renderMarkdownToFragment(cur.content || '', {
          onToggleTask: lineIdx => {
            cur.content = toggleChecklistLine(cur.content || '', lineIdx);
            cur.updatedAt = Date.now();
            editor.value = cur.content;
            persistNotes();
            updateStatsAndMeta(cur);
            updateRowPreview(cur);
            renderPreviewNow();
          },
          onOpenUrl: openExternalUrl,
          onCopyCode: (codeText, btn) => {
            copyToClipboard(codeText, 'Code copié');
            btn.textContent = 'Copié';
            setTimeout(() => { btn.textContent = 'Copier'; }, 1200);
          },
          onClickTag: tag => {
            ui.tagFilter = ui.tagFilter === tag ? '' : tag;
            renderAll();
          }
        })
      );
      renderOutline(cur);
    };

    const schedulePreview = () => {
      if (previewTimer) clearTimeout(previewTimer);
      previewTimer = setTimeout(() => {
        previewTimer = null;
        if (ui.viewMode !== 'write') renderPreviewNow();
      }, 80);
    };

    const renderOutline = cur => {
      const headings = cur && cur.kind === 'note' ? extractHeadings(cur.content || '') : [];
      btnOutline.classList.toggle('hidden', !headings.length);
      if (!headings.length || !ui.outlineOpen || !cur || cur.kind !== 'note') {
        outlineEl.classList.add('hidden');
        return;
      }
      outlineEl.classList.remove('hidden');
      outlineEl.replaceChildren(el('div', 'an-outline-title', 'Sommaire'));
      headings.forEach(h => {
        const b = el('button', `an-outline-item is-l${h.level}`, h.text);
        b.type = 'button';
        b.addEventListener('click', () => {
          if (ui.viewMode === 'write' || ui.viewMode === 'split') {
            const lines = (editor.value || '').split('\n');
            let pos = 0;
            for (let k = 0; k < h.lineIndex && k < lines.length; k++) pos += lines[k].length + 1;
            editor.focus();
            editor.setSelectionRange(pos, pos + (lines[h.lineIndex]?.length || 0));
          }
          if (ui.viewMode !== 'write') {
            const target = preview.querySelector(`[data-heading-line="${h.lineIndex}"]`);
            target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
        outlineEl.appendChild(b);
      });
    };

    const updateStatsAndMeta = cur => {
      if (!cur) { metaEl.textContent = ''; metaExtraEl.textContent = ''; return; }
      metaEl.textContent = getNotesMetaLabel(cur);
      if (cur.kind === 'note') {
        const st = countWordsAndTasks(cur.content || '');
        const parts = [];
        if (st.readingMin > 0) parts.push(`${st.readingMin} min`);
        if (st.tasksTotal > 0) parts.push(`${st.tasksDone}/${st.tasksTotal} tâches`);
        metaExtraEl.textContent = parts.join(' · ');
        metaExtraEl.classList.toggle('hidden', !parts.length);
      } else {
        metaExtraEl.textContent = '';
        metaExtraEl.classList.add('hidden');
      }
    };

    const updateRowPreview = item => {
      const row = listEl.querySelector(`.an-item[data-note-id="${item.id}"]`);
      if (!row) return;
      const t = row.querySelector('.an-item-title');
      if (t) t.textContent = item.title || 'Sans titre';
      const sub = row.querySelector('.an-item-sub');
      if (sub) {
        sub.textContent = item.kind === 'easel'
          ? `Easel · ${getNotesMetaLabel(item)}`
          : stripMarkdownSnippet(item.content || '');
      }
      const prog = row.querySelector('.an-item-task-badge');
      const st = item.kind === 'note' ? countWordsAndTasks(item.content || '') : null;
      if (prog && st && st.tasksTotal > 0) {
        prog.textContent = `${st.tasksDone}/${st.tasksTotal}`;
        prog.classList.remove('hidden');
      } else if (prog) {
        prog.classList.add('hidden');
      }
    };

    const renderFacets = () => {
      const folders = getAllFolders();
      const tags = getAllTags();
      facetsRow.replaceChildren();
      if (!folders.length && !tags.length) {
        facetsRow.classList.add('hidden');
        return;
      }
      facetsRow.classList.remove('hidden');
      folders.forEach(f => {
        const chip = el('button', `an-facet-chip${ui.folderFilter === f ? ' is-active' : ''}`, f);
        chip.type = 'button';
        chip.addEventListener('click', () => {
          ui.folderFilter = ui.folderFilter === f ? '' : f;
          renderAll();
        });
        facetsRow.appendChild(chip);
      });
      tags.forEach(t => {
        const chip = el('button', `an-facet-chip is-tag${ui.tagFilter === t ? ' is-active' : ''}`, `#${t}`);
        chip.type = 'button';
        chip.addEventListener('click', () => {
          ui.tagFilter = ui.tagFilter === t ? '' : t;
          renderAll();
        });
        facetsRow.appendChild(chip);
      });
    };

    const renderTagsStrip = cur => {
      tagsList.replaceChildren();
      if (!cur || cur.kind !== 'note') {
        tagsRow.classList.add('hidden');
        return;
      }
      tagsRow.classList.remove('hidden');
      const tags = Array.isArray(cur.tags) ? cur.tags : [];
      tags.forEach(tag => {
        const pill = el('span', 'an-tag-pill');
        pill.appendChild(el('span', '', `#${tag}`));
        const rm = el('button', 'an-tag-rm', '×');
        rm.type = 'button';
        rm.setAttribute('aria-label', `Retirer le tag ${tag}`);
        rm.addEventListener('click', () => {
          cur.tags = (cur.tags || []).filter(t => t !== tag);
          cur.updatedAt = Date.now();
          persistNotes();
          renderTagsStrip(cur);
          renderFacets();
          renderList();
        });
        pill.appendChild(rm);
        tagsList.appendChild(pill);
      });
    };

    const duplicateNote = item => {
      const now = Date.now();
      const copy = {
        id: (item.kind === 'easel' ? 'esl_' : 'nte_') + Math.random().toString(36).slice(2, 10),
        kind: item.kind,
        title: `${item.title || 'Sans titre'} (copie)`,
        content: item.content || '',
        items: Array.isArray(item.items) ? JSON.parse(JSON.stringify(item.items)) : [],
        pinned: false,
        folder: item.folder || '',
        tags: Array.isArray(item.tags) ? [...item.tags] : [],
        createdAt: now,
        updatedAt: now
      };
      state.notes.unshift(copy);
      ui.activeId = copy.id;
      if (typeof activeStudioId !== 'undefined') activeStudioId = copy.id;
      closeCompactMenu();
      persistNotes();
      renderAll();
      if (typeof showToast === 'function') showToast('Note dupliquée');
    };

    const deleteNote = item => {
      state.notes = state.notes.filter(n => n.id !== item.id);
      if (ui.activeId === item.id) ui.activeId = state.notes[0]?.id || null;
      if (typeof activeStudioId !== 'undefined' && activeStudioId === item.id) activeStudioId = ui.activeId;
      persistNotes();
      renderAll();
    };

    const renderList = () => {
      listEl.replaceChildren();
      const filtered = getFiltered();
      if (!filtered.length) {
        listEl.appendChild(el('div', 'an-list-empty', 'Aucun élément'));
        return;
      }
      filtered.forEach(item => {
        const row = el('div', `an-item${item.id === ui.activeId ? ' is-active' : ''}${item.pinned ? ' is-pinned' : ''}`);
        row.dataset.noteId = item.id;

        const textWrap = el('div', 'an-item-text');
        const headLine = el('div', 'an-item-head');
        if (item.pinned) {
          const pinIco = el('span', 'an-item-pin');
          pinIco.innerHTML = ICONS.pin;
          headLine.appendChild(pinIco);
        }
        headLine.appendChild(el('strong', 'an-item-title', item.title || 'Sans titre'));
        const ago = typeof formatTimeAgo === 'function' ? formatTimeAgo(item.updatedAt || Date.now()) : '';
        if (ago) headLine.appendChild(el('span', 'an-item-ago', ago));

        const snippet = item.kind === 'easel'
          ? `Easel · ${getNotesMetaLabel(item)}`
          : stripMarkdownSnippet(item.content || '');
        const subLine = el('div', 'an-item-subrow');
        subLine.appendChild(el('span', 'an-item-sub', snippet));
        if (item.folder) subLine.appendChild(el('span', 'an-item-pill', item.folder));
        const st = item.kind === 'note' ? countWordsAndTasks(item.content || '') : null;
        const taskBadge = el('span', `an-item-task-badge${st && st.tasksTotal > 0 ? '' : ' hidden'}`, st && st.tasksTotal > 0 ? `${st.tasksDone}/${st.tasksTotal}` : '');
        subLine.appendChild(taskBadge);

        textWrap.append(headLine, subLine);

        const del = el('button', 'an-item-del', '×');
        del.type = 'button';
        del.title = 'Supprimer';
        del.setAttribute('aria-label', 'Supprimer');
        del.addEventListener('click', e => {
          e.stopPropagation();
          deleteNote(item);
        });

        row.append(textWrap, del);
        row.addEventListener('click', () => {
          ui.activeId = item.id;
          if (typeof activeStudioId !== 'undefined') activeStudioId = item.id;
          closeCompactMenu();
          renderAll();
        });
        listEl.appendChild(row);
      });
    };

    const renderMain = () => {
      const filtered = getFiltered();
      let cur = getActiveItem();
      if ((!cur || (ui.filter !== 'all' && cur.kind !== ui.filter)) && filtered.length) {
        cur = filtered[0];
        ui.activeId = cur.id;
      }

      if (!cur) {
        topbar.classList.add('hidden');
        findBar.classList.add('hidden');
        docHead.classList.add('hidden');
        workBody.classList.add('hidden');
        easelWrap.classList.add('hidden');
        formatDockWrap.classList.add('hidden');
        emptyEl.classList.remove('hidden');
        return;
      }

      emptyEl.classList.add('hidden');
      topbar.classList.remove('hidden');
      docHead.classList.remove('hidden');

      if (document.activeElement !== titleInput) titleInput.value = cur.title || '';
      btnPin.classList.toggle('is-active', Boolean(cur.pinned));
      btnPin.title = cur.pinned ? 'Désépingler' : 'Épingler';
      btnFolder.querySelector('span').textContent = cur.folder || 'Dossier';
      updateStatsAndMeta(cur);
      renderTagsStrip(cur);

      if (cur.kind === 'note') {
        workBody.classList.remove('hidden');
        easelWrap.classList.add('hidden');
        viewSel.classList.remove('hidden');
        btnCopy.classList.remove('hidden');
        btnFind.classList.remove('hidden');
        formatDockWrap.classList.toggle('hidden', ui.viewMode === 'read');
        shell.dataset.view = ui.viewMode;
        if (document.activeElement !== editor) editor.value = cur.content || '';
        renderPreviewNow();
        renderOutline(cur);
      } else {
        workBody.classList.add('hidden');
        findBar.classList.add('hidden');
        ui.findOpen = false;
        easelWrap.classList.remove('hidden');
        viewSel.classList.add('hidden');
        btnCopy.classList.add('hidden');
        btnFind.classList.add('hidden');
        btnOutline.classList.add('hidden');
        formatDockWrap.classList.add('hidden');
        if (typeof renderEaselCards === 'function') renderEaselCards(cur, easelCanvas);
      }
    };

    const renderAll = () => {
      btnPinFilter.classList.toggle('is-active', ui.pinnedOnly);
      btnSort.querySelector('span').textContent = sortLabels[ui.sort] || 'Récentes';
      renderFacets();
      renderList();
      renderMain();
    };

    // --- Note Creation / Templates / Import ---
    const createNoteFromTemplate = tpl => {
      const dateStr = todayIsoFr();
      const body = tpl ? tpl.content.replace(/\{\{DATE\}\}/g, dateStr) : '';
      const title = tpl ? tpl.name : 'Nouvelle note';
      const item = createStudioItem('note', title, body);
      if (tpl) {
        if (tpl.folder) item.folder = tpl.folder;
        if (Array.isArray(tpl.tags)) item.tags = [...tpl.tags];
        persistNotes();
      }
      ui.activeId = item.id;
      ui.pinnedOnly = false;
      ui.folderFilter = '';
      ui.tagFilter = '';
      if (ui.filter === 'easel') { ui.filter = 'all'; filterSelector.synchroniser(0); }
      closeCompactMenu();
      renderAll();
      titleInput.focus();
      titleInput.select();
    };

    const importTextFile = file => {
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) {
        if (typeof showToast === 'function') showToast('Fichier trop volumineux (max 2 Mo)');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '').slice(0, 130000);
        const title = String(file.name || 'Note importée').replace(/\.(md|markdown|txt)$/i, '') || 'Note importée';
        const item = createStudioItem('note', title, text);
        ui.activeId = item.id;
        if (ui.filter === 'easel') { ui.filter = 'all'; filterSelector.synchroniser(0); }
        closeCompactMenu();
        renderAll();
        if (typeof showToast === 'function') showToast(`« ${title} » importée`);
      };
      reader.readAsText(file, 'utf-8');
    };

    // --- Editor Formatting & Slash Menu ---
    const wrapSelection = (before, after = before, placeholder = '') => {
      const cur = getActiveItem();
      if (!cur || cur.kind !== 'note') return;
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const val = editor.value;
      const selected = val.slice(start, end) || placeholder;
      const next = val.slice(0, start) + before + selected + after + val.slice(end);
      editor.value = next;
      editor.focus();
      editor.setSelectionRange(start + before.length, start + before.length + selected.length);
      commitEditorValue();
    };

    const prefixCurrentLine = prefix => {
      const cur = getActiveItem();
      if (!cur || cur.kind !== 'note') return;
      const start = editor.selectionStart;
      const val = editor.value;
      const lineStart = val.lastIndexOf('\n', start - 1) + 1;
      const next = val.slice(0, lineStart) + prefix + val.slice(lineStart);
      editor.value = next;
      editor.focus();
      editor.setSelectionRange(start + prefix.length, start + prefix.length);
      commitEditorValue();
    };

    const insertAtCursor = text => {
      const cur = getActiveItem();
      if (!cur || cur.kind !== 'note') return;
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const val = editor.value;
      editor.value = val.slice(0, start) + text + val.slice(end);
      const pos = start + text.length;
      editor.focus();
      editor.setSelectionRange(pos, pos);
      commitEditorValue();
    };

    const applyFormat = id => {
      if (ui.viewMode === 'read') setViewMode('split');
      switch (id) {
        case 'h1': prefixCurrentLine('# '); break;
        case 'h2': prefixCurrentLine('## '); break;
        case 'h3': prefixCurrentLine('### '); break;
        case 'bold': wrapSelection('**', '**', 'gras'); break;
        case 'italic': wrapSelection('*', '*', 'italique'); break;
        case 'strike': wrapSelection('~~', '~~', 'barré'); break;
        case 'code': wrapSelection('`', '`', 'code'); break;
        case 'ul': prefixCurrentLine('- '); break;
        case 'ol': prefixCurrentLine('1. '); break;
        case 'task': prefixCurrentLine('- [ ] '); break;
        case 'quote': prefixCurrentLine('> '); break;
        case 'codeblock': wrapSelection('\n```\n', '\n```\n', 'code'); break;
        case 'table': insertAtCursor('\n| Colonne 1 | Colonne 2 |\n| --- | --- |\n|  |  |\n'); break;
        case 'hr': insertAtCursor('\n---\n'); break;
        case 'date': insertAtCursor(todayIsoFr()); break;
        case 'link': {
          const sel = editor.value.slice(editor.selectionStart, editor.selectionEnd) || 'lien';
          wrapSelection('[', '](https://)', sel);
          break;
        }
        default: break;
      }
    };

    const closeSlashMenu = () => {
      slashOpen = false;
      slashMenu.classList.add('hidden');
    };

    const renderSlashMenu = () => {
      slashMenu.replaceChildren();
      slashMatches.forEach((cmd, idx) => {
        const b = el('button', `an-slash-item${idx === slashIndex ? ' is-active' : ''}`);
        b.type = 'button';
        b.append(el('span', 'an-slash-label', cmd.label), el('span', 'an-slash-hint', cmd.hint));
        b.addEventListener('mousedown', ev => {
          ev.preventDefault();
          applySlashCommand(cmd);
        });
        slashMenu.appendChild(b);
      });
    };

    const applySlashCommand = cmd => {
      const end = editor.selectionStart;
      const val = editor.value;
      editor.value = val.slice(0, slashStart) + cmd.insert + val.slice(end);
      const pos = slashStart + (cmd.id === 'codeblock' ? 4 : cmd.insert.length);
      editor.focus();
      editor.setSelectionRange(pos, pos);
      closeSlashMenu();
      commitEditorValue();
    };

    const updateSlashFromCursor = () => {
      const pos = editor.selectionStart;
      if (pos !== editor.selectionEnd) { closeSlashMenu(); return; }
      const val = editor.value;
      const lineStart = val.lastIndexOf('\n', pos - 1) + 1;
      const before = val.slice(lineStart, pos);
      const m = before.match(/^\/([a-zA-Z0-9]*)$/);
      if (!m) { closeSlashMenu(); return; }
      const q = m[1].toLowerCase();
      slashMatches = SLASH_CMDS.filter(c => !q || c.label.toLowerCase().includes(q) || c.id.includes(q));
      if (!slashMatches.length) { closeSlashMenu(); return; }
      slashStart = lineStart;
      slashIndex = 0;
      slashOpen = true;
      renderSlashMenu();
      slashMenu.classList.remove('hidden');
    };

    // --- Find & Replace ---
    let findMatches = [];
    let findIdx = 0;

    const computeFindMatches = () => {
      const q = findInp.value;
      findMatches = [];
      if (!q) { findCount.textContent = '0 / 0'; return; }
      const hay = editor.value.toLowerCase();
      const needle = q.toLowerCase();
      let from = 0;
      while (from <= hay.length) {
        const at = hay.indexOf(needle, from);
        if (at < 0) break;
        findMatches.push(at);
        from = at + Math.max(1, needle.length);
      }
      if (findIdx >= findMatches.length) findIdx = 0;
      findCount.textContent = findMatches.length ? `${findIdx + 1} / ${findMatches.length}` : '0 / 0';
    };

    const jumpToFindMatch = () => {
      if (!findMatches.length) return;
      const pos = findMatches[findIdx];
      const len = findInp.value.length;
      if (ui.viewMode === 'read') setViewMode('split');
      editor.focus();
      editor.setSelectionRange(pos, pos + len);
      findCount.textContent = `${findIdx + 1} / ${findMatches.length}`;
    };

    const openFind = () => {
      const cur = getActiveItem();
      if (!cur || cur.kind !== 'note') return;
      ui.findOpen = true;
      findBar.classList.remove('hidden');
      findInp.focus();
      findInp.select();
      computeFindMatches();
    };

    const closeFind = () => {
      ui.findOpen = false;
      findBar.classList.add('hidden');
    };

    // --- View Mode Switcher ---
    const setViewMode = (mode, syncLens = true) => {
      if (!['write', 'split', 'read'].includes(mode)) return;
      ui.viewMode = mode;
      shell.dataset.view = mode;
      const cur = getActiveItem();
      formatDockWrap.classList.toggle('hidden', !cur || cur.kind !== 'note' || mode === 'read');
      if (mode !== 'write') renderPreviewNow();
      if (syncLens && viewLensCtrl) {
        const idx = VIEW_MODES.findIndex(([id]) => id === mode);
        if (idx >= 0) viewLensCtrl.setIndex(idx, true);
      }
    };

    const viewLensCtrl = window.AeroLiquidGlass?.mountSlidingLens
      ? window.AeroLiquidGlass.mountSlidingLens(viewSel, {
          itemSel: '.an-view-sel__tab',
          lensSel: '.an-view-sel__lentille',
          initialIndex: 0,
          onChoose: idx => {
            const next = VIEW_MODES[idx]?.[0];
            if (next) setViewMode(next, false);
          }
        })
      : null;

    // --- Commit Edits ---
    const commitEditorValue = () => {
      const cur = getActiveItem();
      if (!cur || cur.kind !== 'note') return;
      cur.content = editor.value;
      cur.updatedAt = Date.now();
      persistNotes();
      updateStatsAndMeta(cur);
      updateRowPreview(cur);
      if (ui.viewMode !== 'write') schedulePreview();
      else renderOutline(cur);
      if (ui.findOpen) computeFindMatches();
    };

    // --- Event Bindings ---
    btnNewNote.addEventListener('click', () => createNoteFromTemplate(null));
    btnNewEasel.addEventListener('click', () => {
      const item = createStudioItem('easel', 'Nouvel Easel');
      ui.activeId = item.id;
      if (ui.filter === 'note') { ui.filter = 'all'; filterSelector.synchroniser(0); }
      closeCompactMenu();
      renderAll();
      titleInput.focus();
      titleInput.select();
    });

    btnTemplates.addEventListener('click', () => {
      const menu = el('div', 'an-pop-menu');
      menu.appendChild(el('div', 'an-pop-title', 'Modèles'));
      NOTE_TEMPLATES.forEach(tpl => {
        const item = el('button', 'an-pop-item');
        item.type = 'button';
        item.append(el('strong', '', tpl.name), el('span', '', tpl.desc));
        item.addEventListener('click', () => {
          closePopover();
          createNoteFromTemplate(tpl);
        });
        menu.appendChild(item);
      });
      showPopover(btnTemplates, menu, 'left');
    });

    importBtn.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', () => {
      const file = importInput.files?.[0];
      if (file) importTextFile(file);
      importInput.value = '';
    });

    easelImageInput.addEventListener('change', () => {
      const file = easelImageInput.files?.[0];
      easelImageInput.value = '';
      if (!file || file.size > 1.8 * 1024 * 1024) {
        if (file && typeof showToast === 'function') showToast('Image trop lourde (max 1,8 Mo)');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const cur = getActiveItem();
        if (!cur || cur.kind !== 'easel') return;
        const src = String(reader.result || '');
        if (!/^data:image\/(?:png|jpeg|webp);base64,/i.test(src)) return;
        activeStudioId = cur.id;
        addCardToEasel({ type: 'capture', src, w: 320 });
        renderMain();
        renderList();
      };
      reader.readAsDataURL(file);
    });

    searchInput.addEventListener('input', () => {
      ui.search = searchInput.value;
      renderAll();
    });

    btnPinFilter.addEventListener('click', () => {
      ui.pinnedOnly = !ui.pinnedOnly;
      renderAll();
    });

    btnSort.addEventListener('click', () => {
      const order = ['updated', 'created', 'title'];
      ui.sort = order[(order.indexOf(ui.sort) + 1) % order.length];
      renderAll();
    });

    btnFocus.addEventListener('click', () => {
      ui.focusMode = !ui.focusMode;
      shell.classList.toggle('is-focus', ui.focusMode);
      btnFocus.classList.toggle('is-active', ui.focusMode);
    });

    btnFolder.addEventListener('click', () => {
      const cur = getActiveItem();
      if (!cur) return;
      const box = el('div', 'an-pop-form');
      box.appendChild(el('div', 'an-pop-title', 'Dossier'));
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'an-pop-input';
      inp.placeholder = 'Nom du dossier…';
      inp.maxLength = 48;
      inp.value = cur.folder || '';
      const applyFolder = name => {
        cur.folder = String(name || '').trim().slice(0, 48);
        cur.updatedAt = Date.now();
        persistNotes();
        closePopover();
        renderAll();
      };
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') applyFolder(inp.value);
      });
      const existing = getAllFolders();
      if (existing.length) {
        const list = el('div', 'an-pop-chips');
        existing.forEach(f => {
          const c = el('button', `an-facet-chip${cur.folder === f ? ' is-active' : ''}`, f);
          c.type = 'button';
          c.addEventListener('click', () => applyFolder(f));
          list.appendChild(c);
        });
        box.appendChild(list);
      }
      const row = el('div', 'an-pop-row');
      const saveBtn = el('button', 'an-btn-primary', 'Appliquer'); saveBtn.type = 'button';
      saveBtn.addEventListener('click', () => applyFolder(inp.value));
      const clearBtn = el('button', 'an-btn-glass aero-lg-verre', 'Aucun'); clearBtn.type = 'button';
      clearBtn.addEventListener('click', () => applyFolder(''));
      row.append(saveBtn, clearBtn);
      box.append(inp, row);
      showPopover(btnFolder, box, 'left');
      setTimeout(() => inp.focus(), 10);
    });

    btnPin.addEventListener('click', () => {
      const cur = getActiveItem();
      if (!cur) return;
      cur.pinned = !cur.pinned;
      cur.updatedAt = Date.now();
      persistNotes();
      renderAll();
    });

    btnFind.addEventListener('click', () => {
      if (ui.findOpen) closeFind();
      else openFind();
    });

    btnOutline.addEventListener('click', () => {
      ui.outlineOpen = !ui.outlineOpen;
      btnOutline.classList.toggle('is-active', ui.outlineOpen);
      renderOutline(getActiveItem());
    });

    btnCopy.addEventListener('click', () => {
      const cur = getActiveItem();
      if (!cur || cur.kind !== 'note') return;
      copyToClipboard(cur.content || '', 'Note copiée');
    });

    btnMore.addEventListener('click', () => {
      const cur = getActiveItem();
      if (!cur) return;
      const menu = el('div', 'an-pop-menu');
      const addAction = (icon, label, fn, danger = false) => {
        const b = el('button', `an-pop-item is-inline${danger ? ' is-danger' : ''}`);
        b.type = 'button';
        b.innerHTML = `${icon}<span>${label}</span>`;
        b.addEventListener('click', () => { closePopover(); fn(); });
        menu.appendChild(b);
      };
      if (cur.kind === 'note') {
        addAction(ICONS.download, 'Exporter en Markdown (.md)', () => {
          downloadTextFile(safeExportName(cur.title, 'md'), cur.content || '', 'text/markdown;charset=utf-8');
        });
        addAction(ICONS.download, 'Exporter en texte (.txt)', () => {
          downloadTextFile(safeExportName(cur.title, 'txt'), cur.content || '', 'text/plain;charset=utf-8');
        });
        addAction(ICONS.print, 'Imprimer / PDF', () => {
          setViewMode('read');
          setTimeout(() => { try { window.print(); } catch {} }, 80);
        });
      }
      addAction(ICONS.copy, 'Dupliquer', () => duplicateNote(cur));
      addAction(ICONS.trash, 'Supprimer', () => deleteNote(cur), true);
      showPopover(btnMore, menu, 'right');
    });

    findInp.addEventListener('input', () => { findIdx = 0; computeFindMatches(); });
    findInp.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (findMatches.length) {
          findIdx = (findIdx + (e.shiftKey ? -1 : 1) + findMatches.length) % findMatches.length;
          jumpToFindMatch();
        }
      } else if (e.key === 'Escape') {
        closeFind();
      }
    });
    findPrev.addEventListener('click', () => {
      if (!findMatches.length) return;
      findIdx = (findIdx - 1 + findMatches.length) % findMatches.length;
      jumpToFindMatch();
    });
    findNext.addEventListener('click', () => {
      if (!findMatches.length) return;
      findIdx = (findIdx + 1) % findMatches.length;
      jumpToFindMatch();
    });
    btnReplaceOne.addEventListener('click', () => {
      const q = findInp.value;
      if (!q || !findMatches.length) return;
      const pos = findMatches[findIdx];
      const val = editor.value;
      editor.value = val.slice(0, pos) + replaceInp.value + val.slice(pos + q.length);
      commitEditorValue();
      computeFindMatches();
    });
    btnReplaceAll.addEventListener('click', () => {
      const q = findInp.value;
      if (!q) return;
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      editor.value = editor.value.replace(new RegExp(escaped, 'gi'), replaceInp.value);
      commitEditorValue();
      computeFindMatches();
    });
    findClose.addEventListener('click', closeFind);

    titleInput.addEventListener('input', () => {
      const cur = getActiveItem();
      if (!cur) return;
      cur.title = titleInput.value || 'Sans titre';
      cur.updatedAt = Date.now();
      persistNotes();
      updateRowPreview(cur);
    });

    tagInput.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        const cur = getActiveItem();
        if (!cur || cur.kind !== 'note') return;
        const norm = normalizeTag(tagInput.value);
        tagInput.value = '';
        if (!norm) return;
        cur.tags = Array.isArray(cur.tags) ? cur.tags : [];
        if (!cur.tags.includes(norm) && cur.tags.length < 12) {
          cur.tags.push(norm);
          cur.updatedAt = Date.now();
          persistNotes();
          renderTagsStrip(cur);
          renderFacets();
          renderList();
        }
      }
    });

    editor.addEventListener('input', () => {
      commitEditorValue();
      updateSlashFromCursor();
    });

    editor.addEventListener('paste', e => {
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      if (start === end) return;
      const pasted = e.clipboardData?.getData('text/plain')?.trim() || '';
      if (isSafeWebUrl(pasted)) {
        e.preventDefault();
        const label = editor.value.slice(start, end);
        editor.value = editor.value.slice(0, start) + `[${label}](${pasted})` + editor.value.slice(end);
        commitEditorValue();
      }
    });

    editor.addEventListener('keydown', e => {
      if (slashOpen) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          slashIndex = (slashIndex + 1) % slashMatches.length;
          renderSlashMenu();
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          slashIndex = (slashIndex - 1 + slashMatches.length) % slashMatches.length;
          renderSlashMenu();
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          applySlashCommand(slashMatches[slashIndex]);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          closeSlashMenu();
          return;
        }
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        const val = editor.value;
        if (e.shiftKey) {
          const lineStart = val.lastIndexOf('\n', start - 1) + 1;
          if (val.slice(lineStart, lineStart + 2) === '  ') {
            editor.value = val.slice(0, lineStart) + val.slice(lineStart + 2);
            editor.setSelectionRange(Math.max(lineStart, start - 2), Math.max(lineStart, end - 2));
            commitEditorValue();
          }
        } else {
          editor.value = val.slice(0, start) + '  ' + val.slice(end);
          editor.setSelectionRange(start + 2, start + 2);
          commitEditorValue();
        }
        return;
      }

      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        const pos = editor.selectionStart;
        if (pos === editor.selectionEnd) {
          const val = editor.value;
          const lineStart = val.lastIndexOf('\n', pos - 1) + 1;
          const line = val.slice(lineStart, pos);
          const taskM = line.match(/^(\s*[-*]\s+\[)[ xX](\]\s+)(.*)$/);
          const ulM = line.match(/^(\s*[-*]\s+)(.*)$/);
          const olM = line.match(/^(\s*)(\d+)(\.\s+)(.*)$/);
          if (taskM) {
            e.preventDefault();
            const insert = taskM[3].trim() ? `\n${taskM[1]} ${taskM[2]}` : '';
            if (!insert) {
              editor.value = val.slice(0, lineStart) + val.slice(pos);
              editor.setSelectionRange(lineStart, lineStart);
            } else {
              editor.value = val.slice(0, pos) + insert + val.slice(pos);
              editor.setSelectionRange(pos + insert.length, pos + insert.length);
            }
            commitEditorValue();
            return;
          }
          if (olM) {
            e.preventDefault();
            const insert = olM[4].trim() ? `\n${olM[1]}${Number(olM[2]) + 1}${olM[3]}` : '';
            if (!insert) {
              editor.value = val.slice(0, lineStart) + val.slice(pos);
              editor.setSelectionRange(lineStart, lineStart);
            } else {
              editor.value = val.slice(0, pos) + insert + val.slice(pos);
              editor.setSelectionRange(pos + insert.length, pos + insert.length);
            }
            commitEditorValue();
            return;
          }
          if (ulM) {
            e.preventDefault();
            const insert = ulM[2].trim() ? `\n${ulM[1]}` : '';
            if (!insert) {
              editor.value = val.slice(0, lineStart) + val.slice(pos);
              editor.setSelectionRange(lineStart, lineStart);
            } else {
              editor.value = val.slice(0, pos) + insert + val.slice(pos);
              editor.setSelectionRange(pos + insert.length, pos + insert.length);
            }
            commitEditorValue();
            return;
          }
        }
      }
    });

    formatDock.addEventListener('click', ev => {
      const btn = ev.target.closest('.an-fmt-btn');
      if (!btn || !btn.dataset.fmt) return;
      if (btn.dataset.fmt === 'insert-more') {
        const menu = el('div', 'an-pop-menu');
        menu.appendChild(el('div', 'an-pop-title', 'Insérer'));
        const extras = [
          { id: 'strike', icon: ICONS.hr, label: 'Texte barré' },
          { id: 'codeblock', icon: ICONS.code, label: 'Bloc de code' },
          { id: 'table', icon: ICONS.table, label: 'Tableau' },
          { id: 'hr', icon: ICONS.hr, label: 'Séparateur' },
          { id: 'date', icon: ICONS.calendar, label: 'Date du jour' }
        ];
        extras.forEach(ex => {
          const item = el('button', 'an-pop-item is-inline');
          item.type = 'button';
          item.innerHTML = `${ex.icon}<span>${ex.label}</span>`;
          item.addEventListener('click', () => { closePopover(); applyFormat(ex.id); });
          menu.appendChild(item);
        });
        showPopover(btn, menu, 'right', 'top');
        return;
      }
      applyFormat(btn.dataset.fmt);
    });

    const onGlobalKey = ev => {
      const mod = ev.ctrlKey || ev.metaKey;
      if (!mod) return;
      const k = ev.key.toLowerCase();
      if (k === 'b' && ev.target === editor) { ev.preventDefault(); applyFormat('bold'); }
      else if (k === 'i' && ev.target === editor) { ev.preventDefault(); applyFormat('italic'); }
      else if (k === 'e' && ev.target === editor) { ev.preventDefault(); applyFormat('code'); }
      else if (k === 'k' && ev.target === editor) { ev.preventDefault(); applyFormat('link'); }
      else if (ev.shiftKey && k === 's' && ev.target === editor) { ev.preventDefault(); applyFormat('strike'); }
      else if (ev.shiftKey && k === 'l' && ev.target === editor) { ev.preventDefault(); applyFormat('task'); }
      else if (ev.shiftKey && k === 'h' && ev.target === editor) { ev.preventDefault(); applyFormat('h2'); }
      else if (k === 'f') { ev.preventDefault(); openFind(); }
      else if (k === 'n') { ev.preventDefault(); createNoteFromTemplate(null); }
      else if (k === '\\') {
        ev.preventDefault();
        ui.focusMode = !ui.focusMode;
        shell.classList.toggle('is-focus', ui.focusMode);
        btnFocus.classList.toggle('is-active', ui.focusMode);
      }
    };
    shell.addEventListener('keydown', onGlobalKey);

    const onDocPointerDown = ev => {
      if (openPopoverEl && !openPopoverEl.contains(ev.target) && !openPopoverEl._anchor?.contains(ev.target)) {
        closePopover();
      }
      if (slashOpen && !slashMenu.contains(ev.target) && ev.target !== editor) {
        closeSlashMenu();
      }
    };
    document.addEventListener('pointerdown', onDocPointerDown);

    // Drag & Drop .md / .txt import
    let dragDepth = 0;
    const onDragEnter = ev => {
      if (ev.dataTransfer?.types?.includes('Files')) {
        ev.preventDefault();
        dragDepth++;
        dropOverlay.classList.remove('hidden');
      }
    };
    const onDragOver = ev => {
      if (ev.dataTransfer?.types?.includes('Files')) ev.preventDefault();
    };
    const onDragLeave = () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) dropOverlay.classList.add('hidden');
    };
    const onDrop = ev => {
      ev.preventDefault();
      dragDepth = 0;
      dropOverlay.classList.add('hidden');
      const file = ev.dataTransfer?.files?.[0];
      if (file && /\.(md|markdown|txt)$/i.test(file.name)) {
        importTextFile(file);
      }
    };
    shell.addEventListener('dragenter', onDragEnter);
    shell.addEventListener('dragover', onDragOver);
    shell.addEventListener('dragleave', onDragLeave);
    shell.addEventListener('drop', onDrop);

    const filterValues = ['all', 'note', 'easel'];
    const filterSelector = mountJamalSelector(filterEl, 0, idx => {
      ui.filter = filterValues[idx] || 'all';
      renderAll();
    });

    const syncExternal = () => {
      if (typeof activeStudioId !== 'undefined' && activeStudioId && state.notes.some(n => n.id === activeStudioId)) {
        ui.activeId = activeStudioId;
      }
      const typingInEditor = document.activeElement === editor;
      const typingInTitle = document.activeElement === titleInput;
      if (typingInEditor || typingInTitle) {
        const cur = getActiveItem();
        if (cur) {
          renderList();
          if (typingInEditor && cur.kind === 'note' && cur.content !== editor.value) {
            const s = editor.selectionStart;
            const e = editor.selectionEnd;
            const nextVal = cur.content || '';
            editor.value = nextVal;
            try {
              editor.setSelectionRange(Math.min(s, nextVal.length), Math.min(e, nextVal.length));
            } catch {}
            schedulePreview();
            updateStatsAndMeta(cur);
          }
          if (typingInTitle && (cur.title || '') !== titleInput.value) {
            const s = titleInput.selectionStart;
            const e = titleInput.selectionEnd;
            const nextTitle = cur.title || '';
            titleInput.value = nextTitle;
            try {
              titleInput.setSelectionRange(Math.min(s, nextTitle.length), Math.min(e, nextTitle.length));
            } catch {}
          }
          return;
        }
      }
      renderAll();
    };
    if (typeof notesSurfaceRefreshers !== 'undefined') {
      notesSurfaceRefreshers.add(syncExternal);
    }

    renderAll();

    return () => {
      closePopover();
      closeSlashMenu();
      if (previewTimer) { clearTimeout(previewTimer); previewTimer = null; }
      shell.removeEventListener('keydown', onGlobalKey);
      document.removeEventListener('pointerdown', onDocPointerDown);
      shell.removeEventListener('dragenter', onDragEnter);
      shell.removeEventListener('dragover', onDragOver);
      shell.removeEventListener('dragleave', onDragLeave);
      shell.removeEventListener('drop', onDrop);
      if (filterSelector) filterSelector.detruire();
      if (viewLensCtrl) viewLensCtrl.destroy();
      liquidGlass.destroy();
      if (typeof notesSurfaceRefreshers !== 'undefined') {
        notesSurfaceRefreshers.delete(syncExternal);
      }
    };
  }

  return {
    NOTE_TEMPLATES,
    countWordsAndTasks,
    getNotesMetaLabel,
    toggleChecklistLine,
    extractHeadings,
    stripMarkdownSnippet,
    renderMarkdownToFragment,
    mountNotesSurface
  };
}));
