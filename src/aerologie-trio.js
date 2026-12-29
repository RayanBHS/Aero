// =============================================
// AERO BROWSER — L’Aérologie Trio
// 1. Chrono (Chronomètre · Minuteur · Pomodoro)
// 2. Studio Image (Convertir · Compresser · Redimensionner · ICO hors-ligne)
// 3. Météo (Open-Meteo sans clé API · sans pub)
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

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function formatBytesCompact(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} o`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0).replace('.', ',')} Ko`;
    return `${(n / (1024 * 1024)).toFixed(2).replace('.', ',')} Mo`;
  }

  function buildIcoFromSinglePng(pngBytes, size = 256) {
    const src = pngBytes instanceof Uint8Array ? pngBytes : new Uint8Array(pngBytes || []);
    const headerSize = 6 + 16;
    const out = new Uint8Array(headerSize + src.length);
    const dv = new DataView(out.buffer);
    dv.setUint16(0, 0, true); // reserved
    dv.setUint16(2, 1, true); // icon type
    dv.setUint16(4, 1, true); // image count
    const dim = Math.max(16, Math.min(256, Math.round(Number(size) || 256)));
    out[6] = dim === 256 ? 0 : dim;
    out[7] = dim === 256 ? 0 : dim;
    out[8] = 0; // palette colors
    out[9] = 0; // reserved
    dv.setUint16(10, 1, true); // color planes
    dv.setUint16(12, 32, true); // bpp
    dv.setUint32(14, src.length, true); // payload size
    dv.setUint32(18, headerSize, true); // offset
    out.set(src, headerSize);
    return out;
  }

  // =============================================
  // 1. CHRONO (Chronomètre · Minuteur · Pomodoro)
  // =============================================
  const FOCUS_STORAGE_KEY = 'aero.chrono.focus.v1';

  function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function readTodayFocusMinutes() {
    try {
      const raw = JSON.parse(localStorage.getItem(FOCUS_STORAGE_KEY) || '{}');
      return raw && raw.date === getTodayKey() ? (Number(raw.minutes) || 0) : 0;
    } catch {
      return 0;
    }
  }

  function addTodayFocusMinutes(mins) {
    const next = readTodayFocusMinutes() + Math.max(0, Math.round(mins));
    try {
      localStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify({ date: getTodayKey(), minutes: next }));
    } catch {}
    return next;
  }

  function playGentleChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      for (const [offset, freq] of [[0, 523.25], [0.16, 659.25], [0.34, 783.99]]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.11, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.5);
      }
      setTimeout(() => { try { ctx.close(); } catch {} }, 1200);
    } catch {}
  }

  function formatStopwatch(ms) {
    const totalCs = Math.max(0, Math.floor(ms / 10));
    const cs = totalCs % 100;
    const totalSec = Math.floor(totalCs / 100);
    const sec = totalSec % 60;
    const min = Math.floor(totalSec / 60) % 60;
    const hr = Math.floor(totalSec / 3600);
    const pad = v => String(v).padStart(2, '0');
    return hr > 0
      ? `${pad(hr)}:${pad(min)}:${pad(sec)}.${pad(cs)}`
      : `${pad(min)}:${pad(sec)}.${pad(cs)}`;
  }

  function formatCountdown(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const hr = Math.floor(totalSec / 3600);
    const min = Math.floor((totalSec % 3600) / 60);
    const sec = totalSec % 60;
    const pad = v => String(v).padStart(2, '0');
    return hr > 0 ? `${pad(hr)}:${pad(min)}:${pad(sec)}` : `${pad(min)}:${pad(sec)}`;
  }

  function mountChronoSurface(root) {
    root.innerHTML = '';
    root.classList.add('aero-trio-root');
    const wrap = el('div', 'aero-chrono');
    wrap.tabIndex = 0;

    // Header
    const head = el('header', 'aero-chrono-head');
    const tabsWrap = el('div', 'aero-seg-pills');
    const tabBtns = [
      ['stopwatch', 'Chronomètre'],
      ['timer', 'Minuteur'],
      ['pomodoro', 'Pomodoro']
    ].map(([id, label]) => {
      const b = el('button', `aero-seg-pill${id === 'stopwatch' ? ' is-active' : ''}`, label);
      b.type = 'button';
      b.dataset.chronoMode = id;
      tabsWrap.appendChild(b);
      return b;
    });
    const focusBadge = el('div', 'aero-chrono-badge', `${readTodayFocusMinutes()} min aujourd’hui`);
    head.append(tabsWrap, focusBadge);
    wrap.appendChild(head);

    // Body container
    const stage = el('main', 'aero-chrono-stage');
    wrap.appendChild(stage);
    root.appendChild(wrap);

    // State
    let mode = 'stopwatch';
    let swRunning = false;
    let swElapsed = 0;
    let swStartAt = 0;
    let laps = [];

    let tmTotalMs = 5 * 60 * 1000;
    let tmRemainingMs = tmTotalMs;
    let tmRunning = false;
    let tmEndAt = 0;

    const pomoDurations = { focus: 25, short: 5, long: 15 };
    let pomoPhase = 'focus';
    let pomoRemainingMs = pomoDurations.focus * 60 * 1000;
    let pomoTotalMs = pomoRemainingMs;
    let pomoRunning = false;
    let pomoEndAt = 0;
    let pomoSessions = 0;

    let rafId = null;

    const RING_R = 112;
    const RING_CIRC = 2 * Math.PI * RING_R;

    const makeRing = () => {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', '0 0 260 260');
      svg.setAttribute('class', 'aero-chrono-ring');
      const bg = document.createElementNS(ns, 'circle');
      bg.setAttribute('cx', '130');
      bg.setAttribute('cy', '130');
      bg.setAttribute('r', String(RING_R));
      bg.setAttribute('class', 'aero-chrono-ring-bg');
      const fg = document.createElementNS(ns, 'circle');
      fg.setAttribute('cx', '130');
      fg.setAttribute('cy', '130');
      fg.setAttribute('r', String(RING_R));
      fg.setAttribute('class', 'aero-chrono-ring-fg');
      fg.setAttribute('stroke-dasharray', String(RING_CIRC));
      fg.setAttribute('stroke-dashoffset', '0');
      svg.append(bg, fg);
      return { svg, fg };
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    let displayEl = null;
    let ringFgEl = null;
    let lapsListEl = null;
    let startBtnEl = null;
    let lapBtnEl = null;
    let sessionLabelEl = null;

    const updateReadout = () => {
      const now = performance.now();
      if (mode === 'stopwatch') {
        const current = swRunning ? (swElapsed + (now - swStartAt)) : swElapsed;
        if (displayEl) displayEl.textContent = formatStopwatch(current);
      } else if (mode === 'timer') {
        if (tmRunning) {
          tmRemainingMs = Math.max(0, tmEndAt - now);
          if (tmRemainingMs <= 0) {
            tmRunning = false;
            playGentleChime();
            if (typeof showToast === 'function') showToast('Minuteur terminé');
            if (startBtnEl) startBtnEl.textContent = 'Démarrer';
          }
        }
        if (displayEl) displayEl.textContent = formatCountdown(tmRemainingMs);
        if (ringFgEl) {
          const ratio = tmTotalMs > 0 ? (tmRemainingMs / tmTotalMs) : 0;
          ringFgEl.setAttribute('stroke-dashoffset', String(RING_CIRC * (1 - ratio)));
        }
      } else if (mode === 'pomodoro') {
        if (pomoRunning) {
          pomoRemainingMs = Math.max(0, pomoEndAt - now);
          if (pomoRemainingMs <= 0) {
            pomoRunning = false;
            playGentleChime();
            if (pomoPhase === 'focus') {
              pomoSessions++;
              const mins = addTodayFocusMinutes(pomoDurations.focus);
              focusBadge.textContent = `${mins} min aujourd’hui`;
              if (typeof showToast === 'function') showToast('Session Focus terminée — place à la pause');
              pomoPhase = (pomoSessions % 4 === 0) ? 'long' : 'short';
            } else {
              if (typeof showToast === 'function') showToast('Pause terminée — prêt pour Focus');
              pomoPhase = 'focus';
            }
            pomoTotalMs = pomoDurations[pomoPhase] * 60 * 1000;
            pomoRemainingMs = pomoTotalMs;
            renderStage();
            return;
          }
        }
        if (displayEl) displayEl.textContent = formatCountdown(pomoRemainingMs);
        if (ringFgEl) {
          const ratio = pomoTotalMs > 0 ? (pomoRemainingMs / pomoTotalMs) : 0;
          ringFgEl.setAttribute('stroke-dashoffset', String(RING_CIRC * (1 - ratio)));
        }
      }
      if (swRunning || tmRunning || pomoRunning) {
        rafId = requestAnimationFrame(updateReadout);
      } else {
        rafId = null;
      }
    };

    const ensureLoop = () => {
      if (rafId === null) rafId = requestAnimationFrame(updateReadout);
    };

    const renderLaps = () => {
      if (!lapsListEl) return;
      lapsListEl.innerHTML = '';
      if (!laps.length) return;
      const deltas = laps.map(l => l.delta);
      const best = deltas.length >= 2 ? Math.min(...deltas) : -1;
      const worst = deltas.length >= 2 ? Math.max(...deltas) : -1;
      for (let i = laps.length - 1; i >= 0; i--) {
        const l = laps[i];
        const row = el('div', 'aero-lap-row');
        if (deltas.length >= 2 && l.delta === best) row.classList.add('is-best');
        else if (deltas.length >= 2 && l.delta === worst) row.classList.add('is-worst');
        row.append(
          el('span', 'aero-lap-num', `Tour ${i + 1}`),
          el('span', 'aero-lap-delta', `+${formatStopwatch(l.delta)}`),
          el('span', 'aero-lap-total', formatStopwatch(l.total))
        );
        lapsListEl.appendChild(row);
      }
    };

    const togglePrimary = () => {
      const now = performance.now();
      if (mode === 'stopwatch') {
        if (swRunning) {
          swElapsed += (now - swStartAt);
          swRunning = false;
        } else {
          swStartAt = now;
          swRunning = true;
          ensureLoop();
        }
        if (startBtnEl) startBtnEl.textContent = swRunning ? 'Pause' : 'Démarrer';
        if (lapBtnEl) lapBtnEl.disabled = !swRunning;
      } else if (mode === 'timer') {
        if (tmRunning) {
          tmRemainingMs = Math.max(0, tmEndAt - now);
          tmRunning = false;
        } else {
          if (tmRemainingMs <= 0) tmRemainingMs = tmTotalMs;
          tmEndAt = now + tmRemainingMs;
          tmRunning = true;
          ensureLoop();
        }
        if (startBtnEl) startBtnEl.textContent = tmRunning ? 'Pause' : 'Démarrer';
      } else {
        if (pomoRunning) {
          pomoRemainingMs = Math.max(0, pomoEndAt - now);
          pomoRunning = false;
        } else {
          if (pomoRemainingMs <= 0) {
            pomoTotalMs = pomoDurations[pomoPhase] * 60 * 1000;
            pomoRemainingMs = pomoTotalMs;
          }
          pomoEndAt = now + pomoRemainingMs;
          pomoRunning = true;
          ensureLoop();
        }
        if (startBtnEl) startBtnEl.textContent = pomoRunning ? 'Pause' : 'Démarrer';
      }
    };

    const resetCurrent = () => {
      if (mode === 'stopwatch') {
        swRunning = false;
        swElapsed = 0;
        laps = [];
        if (startBtnEl) startBtnEl.textContent = 'Démarrer';
        if (lapBtnEl) lapBtnEl.disabled = true;
        renderLaps();
      } else if (mode === 'timer') {
        tmRunning = false;
        tmRemainingMs = tmTotalMs;
        if (startBtnEl) startBtnEl.textContent = 'Démarrer';
      } else {
        pomoRunning = false;
        pomoTotalMs = pomoDurations[pomoPhase] * 60 * 1000;
        pomoRemainingMs = pomoTotalMs;
        if (startBtnEl) startBtnEl.textContent = 'Démarrer';
      }
      updateReadout();
    };

    const recordLap = () => {
      if (mode !== 'stopwatch' || !swRunning) return;
      const total = swElapsed + (performance.now() - swStartAt);
      const prevTotal = laps.length ? laps[laps.length - 1].total : 0;
      laps.push({ delta: total - prevTotal, total });
      renderLaps();
    };

    const renderStage = () => {
      stage.innerHTML = '';
      ringFgEl = null;
      lapsListEl = null;
      lapBtnEl = null;
      sessionLabelEl = null;

      tabBtns.forEach(b => b.classList.toggle('is-active', b.dataset.chronoMode === mode));

      if (mode === 'stopwatch') {
        displayEl = el('div', 'aero-chrono-time', formatStopwatch(swRunning ? swElapsed + (performance.now() - swStartAt) : swElapsed));
        const ctrls = el('div', 'aero-chrono-ctrls');
        startBtnEl = el('button', 'aero-btn aero-btn--primary', swRunning ? 'Pause' : 'Démarrer');
        startBtnEl.type = 'button';
        startBtnEl.addEventListener('click', togglePrimary);

        lapBtnEl = el('button', 'aero-btn aero-btn--ghost', 'Tour');
        lapBtnEl.type = 'button';
        lapBtnEl.disabled = !swRunning;
        lapBtnEl.addEventListener('click', recordLap);

        const resetBtn = el('button', 'aero-btn aero-btn--ghost', 'Réinitialiser');
        resetBtn.type = 'button';
        resetBtn.addEventListener('click', resetCurrent);
        ctrls.append(resetBtn, startBtnEl, lapBtnEl);

        lapsListEl = el('div', 'aero-laps-list');
        renderLaps();
        stage.append(displayEl, ctrls, lapsListEl);
      } else if (mode === 'timer') {
        const ringWrap = el('div', 'aero-chrono-ring-wrap');
        const { svg, fg } = makeRing();
        ringFgEl = fg;
        displayEl = el('div', 'aero-chrono-time is-ring', formatCountdown(tmRemainingMs));
        ringWrap.append(svg, displayEl);

        const presets = el('div', 'aero-chrono-presets');
        for (const mins of [1, 5, 10, 15, 30]) {
          const pb = el('button', `aero-chip-btn${tmTotalMs === mins * 60000 ? ' is-active' : ''}`, `${mins} min`);
          pb.type = 'button';
          pb.addEventListener('click', () => {
            tmRunning = false;
            tmTotalMs = mins * 60000;
            tmRemainingMs = tmTotalMs;
            renderStage();
          });
          presets.appendChild(pb);
        }

        const customRow = el('div', 'aero-timer-custom');
        const minInp = el('input', 'aero-mini-input');
        minInp.type = 'number';
        minInp.min = '0';
        minInp.max = '99';
        minInp.value = String(Math.floor(tmTotalMs / 60000));
        minInp.setAttribute('aria-label', 'Minutes');
        const secInp = el('input', 'aero-mini-input');
        secInp.type = 'number';
        secInp.min = '0';
        secInp.max = '59';
        secInp.value = String(Math.floor((tmTotalMs % 60000) / 1000));
        secInp.setAttribute('aria-label', 'Secondes');
        const applyCustom = () => {
          const m = Math.max(0, Math.min(99, parseInt(minInp.value, 10) || 0));
          const s = Math.max(0, Math.min(59, parseInt(secInp.value, 10) || 0));
          if (m === 0 && s === 0) return;
          tmRunning = false;
          tmTotalMs = (m * 60 + s) * 1000;
          tmRemainingMs = tmTotalMs;
          updateReadout();
          if (startBtnEl) startBtnEl.textContent = 'Démarrer';
        };
        minInp.addEventListener('change', applyCustom);
        secInp.addEventListener('change', applyCustom);
        customRow.append(minInp, el('span', 'aero-timer-sep', 'min'), secInp, el('span', 'aero-timer-sep', 's'));

        const ctrls = el('div', 'aero-chrono-ctrls');
        const resetBtn = el('button', 'aero-btn aero-btn--ghost', 'Réinitialiser');
        resetBtn.type = 'button';
        resetBtn.addEventListener('click', resetCurrent);
        startBtnEl = el('button', 'aero-btn aero-btn--primary', tmRunning ? 'Pause' : 'Démarrer');
        startBtnEl.type = 'button';
        startBtnEl.addEventListener('click', togglePrimary);
        ctrls.append(resetBtn, startBtnEl);

        stage.append(ringWrap, presets, customRow, ctrls);
      } else {
        const phaseRow = el('div', 'aero-chrono-presets');
        for (const [id, label] of [['focus', 'Focus'], ['short', 'Pause courte'], ['long', 'Pause longue']]) {
          const pb = el('button', `aero-chip-btn${pomoPhase === id ? ' is-active' : ''}`, label);
          pb.type = 'button';
          pb.addEventListener('click', () => {
            pomoRunning = false;
            pomoPhase = id;
            pomoTotalMs = pomoDurations[id] * 60000;
            pomoRemainingMs = pomoTotalMs;
            renderStage();
          });
          phaseRow.appendChild(pb);
        }

        const ringWrap = el('div', 'aero-chrono-ring-wrap');
        const { svg, fg } = makeRing();
        ringFgEl = fg;
        const inner = el('div', 'aero-chrono-ring-inner');
        displayEl = el('div', 'aero-chrono-time is-ring', formatCountdown(pomoRemainingMs));
        sessionLabelEl = el('div', 'aero-chrono-sub', `${pomoSessions} session${pomoSessions > 1 ? 's' : ''} terminée${pomoSessions > 1 ? 's' : ''}`);
        inner.append(displayEl, sessionLabelEl);
        ringWrap.append(svg, inner);

        const ctrls = el('div', 'aero-chrono-ctrls');
        const resetBtn = el('button', 'aero-btn aero-btn--ghost', 'Réinitialiser');
        resetBtn.type = 'button';
        resetBtn.addEventListener('click', resetCurrent);
        startBtnEl = el('button', 'aero-btn aero-btn--primary', pomoRunning ? 'Pause' : 'Démarrer');
        startBtnEl.type = 'button';
        startBtnEl.addEventListener('click', togglePrimary);
        ctrls.append(resetBtn, startBtnEl);

        stage.append(phaseRow, ringWrap, ctrls);
      }
      updateReadout();
    };

    tabBtns.forEach(b => {
      b.addEventListener('click', () => {
        mode = b.dataset.chronoMode;
        renderStage();
      });
    });

    const onKey = e => {
      if (e.target && e.target.tagName === 'INPUT') return;
      if (e.code === 'Space') { e.preventDefault(); togglePrimary(); }
      else if (e.key.toLowerCase() === 'l' && mode === 'stopwatch') recordLap();
      else if (e.key.toLowerCase() === 'r') resetCurrent();
    };
    wrap.addEventListener('keydown', onKey);

    renderStage();
    return () => {
      stopLoop();
      wrap.removeEventListener('keydown', onKey);
    };
  }

  // =============================================
  // 2. STUDIO IMAGE (100% offline Canvas/Blob)
  // =============================================
  function mountImagesSurface(root) {
    root.innerHTML = '';
    root.classList.add('aero-trio-root');
    const wrap = el('div', 'aero-imgstudio');

    // Hidden file input
    const fileInput = el('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.multiple = true;
    fileInput.className = 'aero-hidden-input';
    wrap.appendChild(fileInput);

    // State
    let items = []; // { id, name, file, url, img, origW, origH, origSize }
    let activeIdx = -1;
    let format = 'image/webp';
    let quality = 0.85;
    let targetW = 0;
    let targetH = 0;
    let lockAspect = true;
    let rotation = 0;
    let flipH = false;
    let flipV = false;
    let grayscale = false;
    let lastBlob = null;
    let lastUrl = '';

    // Layout
    const stageCol = el('div', 'aero-img-stage');
    const dropZone = el('div', 'aero-img-drop');
    dropZone.append(
      el('div', 'aero-img-drop-title', 'Glissez une ou plusieurs images ici'),
      el('div', 'aero-img-drop-sub', 'PNG, JPG, WebP · Tout reste 100 % local sur votre PC')
    );
    const pickBtn = el('button', 'aero-btn aero-btn--primary', 'Choisir des images');
    pickBtn.type = 'button';
    pickBtn.addEventListener('click', () => fileInput.click());
    dropZone.appendChild(pickBtn);

    const previewWrap = el('div', 'aero-img-preview-wrap hidden');
    const previewCanvas = el('canvas', 'aero-img-canvas');
    previewWrap.appendChild(previewCanvas);

    const metaBar = el('div', 'aero-img-meta hidden');
    const filmstrip = el('div', 'aero-img-filmstrip hidden');
    stageCol.append(dropZone, previewWrap, metaBar, filmstrip);

    // Controls rail
    const rail = el('aside', 'aero-img-rail');
    const railHead = el('div', 'aero-img-rail-head');
    railHead.append(el('h2', 'aero-img-title', 'Studio Image'));
    const addMoreBtn = el('button', 'aero-chip-btn', '+ Ajouter');
    addMoreBtn.type = 'button';
    addMoreBtn.addEventListener('click', () => fileInput.click());
    railHead.appendChild(addMoreBtn);
    rail.appendChild(railHead);

    // Format section
    const fmtSection = el('div', 'aero-img-section');
    fmtSection.appendChild(el('label', 'aero-img-label', 'Format de sortie'));
    const fmtPills = el('div', 'aero-seg-pills is-compact');
    const formats = [
      ['image/webp', 'WebP'],
      ['image/jpeg', 'JPEG'],
      ['image/png', 'PNG'],
      ['image/x-icon', 'ICO']
    ];
    const fmtBtns = formats.map(([mime, label]) => {
      const b = el('button', `aero-seg-pill${mime === format ? ' is-active' : ''}`, label);
      b.type = 'button';
      b.dataset.imgFormat = mime;
      b.addEventListener('click', () => {
        format = mime;
        fmtBtns.forEach(x => x.classList.toggle('is-active', x === b));
        qualityInp.disabled = (format === 'image/png' || format === 'image/x-icon');
        updateQualityLabel();
        renderActivePreview();
      });
      fmtPills.appendChild(b);
      return b;
    });
    fmtSection.appendChild(fmtPills);
    rail.appendChild(fmtSection);

    // Quality slider
    const qSection = el('div', 'aero-img-section');
    const qHead = el('div', 'aero-img-row-between');
    qHead.appendChild(el('label', 'aero-img-label', 'Qualité'));
    const qVal = el('span', 'aero-img-val', '85 %');
    qHead.appendChild(qVal);
    const qualityInp = el('input', 'aero-range');
    qualityInp.type = 'range';
    qualityInp.min = '10';
    qualityInp.max = '100';
    qualityInp.value = '85';
    const updateQualityLabel = () => {
      qVal.textContent = (format === 'image/png' || format === 'image/x-icon') ? 'Sans perte' : `${Math.round(quality * 100)} %`;
    };
    qualityInp.addEventListener('input', () => {
      quality = Number(qualityInp.value) / 100;
      updateQualityLabel();
    });
    qualityInp.addEventListener('change', () => renderActivePreview());
    qSection.append(qHead, qualityInp);
    rail.appendChild(qSection);

    // Dimensions section
    const dimSection = el('div', 'aero-img-section');
    const dimHead = el('div', 'aero-img-row-between');
    dimHead.appendChild(el('label', 'aero-img-label', 'Dimensions (px)'));
    const lockBtn = el('button', 'aero-chip-btn is-active', 'Ratio lié');
    lockBtn.type = 'button';
    lockBtn.addEventListener('click', () => {
      lockAspect = !lockAspect;
      lockBtn.classList.toggle('is-active', lockAspect);
    });
    dimHead.appendChild(lockBtn);
    const dimRow = el('div', 'aero-img-dim-row');
    const wInp = el('input', 'aero-mini-input');
    wInp.type = 'number';
    wInp.min = '1';
    wInp.max = '8000';
    wInp.placeholder = 'L';
    const hInp = el('input', 'aero-mini-input');
    hInp.type = 'number';
    hInp.min = '1';
    hInp.max = '8000';
    hInp.placeholder = 'H';
    wInp.addEventListener('change', () => {
      const item = items[activeIdx];
      if (!item) return;
      const w = Math.max(1, Math.min(8000, parseInt(wInp.value, 10) || item.origW));
      targetW = w;
      if (lockAspect) {
        const effSwap = Math.abs(rotation) % 180 === 90;
        const baseW = effSwap ? item.origH : item.origW;
        const baseH = effSwap ? item.origW : item.origH;
        targetH = Math.max(1, Math.round((w / baseW) * baseH));
        hInp.value = String(targetH);
      }
      renderActivePreview();
    });
    hInp.addEventListener('change', () => {
      const item = items[activeIdx];
      if (!item) return;
      const h = Math.max(1, Math.min(8000, parseInt(hInp.value, 10) || item.origH));
      targetH = h;
      if (lockAspect) {
        const effSwap = Math.abs(rotation) % 180 === 90;
        const baseW = effSwap ? item.origH : item.origW;
        const baseH = effSwap ? item.origW : item.origH;
        targetW = Math.max(1, Math.round((h / baseH) * baseW));
        wInp.value = String(targetW);
      }
      renderActivePreview();
    });
    dimRow.append(wInp, el('span', 'aero-timer-sep', '×'), hInp);

    const scaleRow = el('div', 'aero-img-btn-grid');
    for (const pct of [100, 75, 50, 25]) {
      const sb = el('button', 'aero-chip-btn', `${pct} %`);
      sb.type = 'button';
      sb.addEventListener('click', () => {
        const item = items[activeIdx];
        if (!item) return;
        const effSwap = Math.abs(rotation) % 180 === 90;
        const baseW = effSwap ? item.origH : item.origW;
        const baseH = effSwap ? item.origW : item.origH;
        targetW = Math.max(1, Math.round(baseW * (pct / 100)));
        targetH = Math.max(1, Math.round(baseH * (pct / 100)));
        wInp.value = String(targetW);
        hInp.value = String(targetH);
        renderActivePreview();
      });
      scaleRow.appendChild(sb);
    }
    dimSection.append(dimHead, dimRow, scaleRow);
    rail.appendChild(dimSection);

    // Transform section
    const trSection = el('div', 'aero-img-section');
    trSection.appendChild(el('label', 'aero-img-label', 'Transformations'));
    const trGrid = el('div', 'aero-img-btn-grid');
    const mkTr = (label, fn) => {
      const b = el('button', 'aero-chip-btn', label);
      b.type = 'button';
      b.addEventListener('click', () => { fn(b); renderActivePreview(); });
      trGrid.appendChild(b);
      return b;
    };
    mkTr('−90°', () => { rotation = (rotation - 90 + 360) % 360; const tmp = targetW; targetW = targetH; targetH = tmp; wInp.value = String(targetW || ''); hInp.value = String(targetH || ''); });
    mkTr('+90°', () => { rotation = (rotation + 90) % 360; const tmp = targetW; targetW = targetH; targetH = tmp; wInp.value = String(targetW || ''); hInp.value = String(targetH || ''); });
    const fhBtn = mkTr('Miroir H', b => { flipH = !flipH; b.classList.toggle('is-active', flipH); });
    const fvBtn = mkTr('Miroir V', b => { flipV = !flipV; b.classList.toggle('is-active', flipV); });
    const gsBtn = mkTr('N&B', b => { grayscale = !grayscale; b.classList.toggle('is-active', grayscale); });
    mkTr('Reset', () => {
      const item = items[activeIdx];
      rotation = 0; flipH = false; flipV = false; grayscale = false;
      fhBtn.classList.remove('is-active');
      fvBtn.classList.remove('is-active');
      gsBtn.classList.remove('is-active');
      if (item) { targetW = item.origW; targetH = item.origH; wInp.value = String(targetW); hInp.value = String(targetH); }
    });
    trSection.appendChild(trGrid);
    rail.appendChild(trSection);

    // Export actions
    const actSection = el('div', 'aero-img-actions');
    const dlBtn = el('button', 'aero-btn aero-btn--primary', 'Télécharger');
    dlBtn.type = 'button';
    dlBtn.disabled = true;
    const copyBtn = el('button', 'aero-btn aero-btn--ghost', 'Copier');
    copyBtn.type = 'button';
    copyBtn.disabled = true;
    actSection.append(dlBtn, copyBtn);
    rail.appendChild(actSection);

    const extForMime = mime => ({ 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/x-icon': 'ico' }[mime] || 'png');

    const encodeItemToBlob = item => new Promise(resolve => {
      const c = document.createElement('canvas');
      let w = targetW || item.origW;
      let h = targetH || item.origH;
      if (format === 'image/x-icon') {
        const s = Math.min(256, Math.max(16, Math.max(w, h)));
        w = s; h = s;
      }
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return resolve(null);
      if (format === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      if (grayscale) ctx.filter = 'grayscale(100%)';
      const swap = Math.abs(rotation) % 180 === 90;
      const drawW = swap ? h : w;
      const drawH = swap ? w : h;
      ctx.drawImage(item.img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      const encMime = format === 'image/x-icon' ? 'image/png' : format;
      c.toBlob(async blob => {
        if (!blob) return resolve(null);
        if (format === 'image/x-icon') {
          const buf = new Uint8Array(await blob.arrayBuffer());
          const icoBytes = buildIcoFromSinglePng(buf, w);
          resolve({ blob: new Blob([icoBytes], { type: 'image/x-icon' }), width: w, height: h });
          return;
        }
        resolve({ blob, width: w, height: h });
      }, encMime, (format === 'image/png' || format === 'image/x-icon') ? undefined : quality);
    });

    const renderActivePreview = async () => {
      const item = items[activeIdx];
      if (!item) return;
      dropZone.classList.add('hidden');
      previewWrap.classList.remove('hidden');
      metaBar.classList.remove('hidden');
      dlBtn.disabled = false;
      copyBtn.disabled = false;
      dlBtn.textContent = items.length > 1 ? `Tout exporter (${items.length})` : 'Télécharger';

      const res = await encodeItemToBlob(item);
      if (!res) return;
      lastBlob = res.blob;
      if (lastUrl) URL.revokeObjectURL(lastUrl);
      lastUrl = URL.createObjectURL(res.blob);

      previewCanvas.width = res.width;
      previewCanvas.height = res.height;
      const pctx = previewCanvas.getContext('2d');
      if (pctx) {
        const tmp = new Image();
        tmp.onload = () => {
          pctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
          pctx.drawImage(tmp, 0, 0);
        };
        tmp.src = format === 'image/x-icon' ? item.url : lastUrl;
      }

      const diffPct = item.origSize > 0 ? Math.round(((res.blob.size - item.origSize) / item.origSize) * 100) : 0;
      const diffTxt = diffPct === 0 ? '0 %' : `${diffPct > 0 ? '+' : ''}${diffPct} %`;
      metaBar.textContent = `${item.origW} × ${item.origH} → ${res.width} × ${res.height} · ${formatBytesCompact(item.origSize)} → ${formatBytesCompact(res.blob.size)} (${diffTxt})`;
    };

    const renderFilmstrip = () => {
      filmstrip.classList.toggle('hidden', items.length <= 1);
      filmstrip.innerHTML = '';
      items.forEach((item, idx) => {
        const thumb = el('button', `aero-img-thumb${idx === activeIdx ? ' is-active' : ''}`);
        thumb.type = 'button';
        const imgEl = document.createElement('img');
        imgEl.src = item.url;
        imgEl.alt = item.name;
        thumb.appendChild(imgEl);
        thumb.addEventListener('click', () => {
          activeIdx = idx;
          targetW = item.origW;
          targetH = item.origH;
          wInp.value = String(targetW);
          hInp.value = String(targetH);
          renderFilmstrip();
          renderActivePreview();
        });
        filmstrip.appendChild(thumb);
      });
    };

    const loadFiles = fileList => {
      const imgs = [...(fileList || [])].filter(f => f && /^image\//i.test(f.type || ''));
      if (!imgs.length) return;
      imgs.forEach(file => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          items.push({
            id: Math.random().toString(36).slice(2, 9),
            name: file.name || 'image',
            file,
            url,
            img,
            origW: img.naturalWidth || img.width,
            origH: img.naturalHeight || img.height,
            origSize: file.size || 0
          });
          if (activeIdx < 0) {
            activeIdx = 0;
            targetW = img.naturalWidth || img.width;
            targetH = img.naturalHeight || img.height;
            wInp.value = String(targetW);
            hInp.value = String(targetH);
          }
          renderFilmstrip();
          renderActivePreview();
        };
        img.src = url;
      });
    };

    fileInput.addEventListener('change', () => {
      loadFiles(fileInput.files);
      fileInput.value = '';
    });

    wrap.addEventListener('dragover', e => {
      if (e.dataTransfer?.types && [...e.dataTransfer.types].includes('Files')) {
        e.preventDefault();
        wrap.classList.add('is-drag');
      }
    });
    wrap.addEventListener('dragleave', () => wrap.classList.remove('is-drag'));
    wrap.addEventListener('drop', e => {
      wrap.classList.remove('is-drag');
      if (e.dataTransfer?.files?.length) {
        e.preventDefault();
        e.stopPropagation();
        loadFiles(e.dataTransfer.files);
      }
    });

    dlBtn.addEventListener('click', async () => {
      if (!items.length) return;
      const ext = extForMime(format);
      for (const item of items) {
        const res = items.length === 1 && lastBlob ? { blob: lastBlob } : await encodeItemToBlob(item);
        if (!res?.blob) continue;
        const base = item.name.replace(/\.[^.]+$/, '') || 'image';
        const a = document.createElement('a');
        const dlUrl = URL.createObjectURL(res.blob);
        a.href = dlUrl;
        a.download = `${base}.${ext}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
      }
      if (typeof showToast === 'function') showToast(items.length > 1 ? `${items.length} images exportées` : 'Image téléchargée');
    });

    copyBtn.addEventListener('click', async () => {
      const item = items[activeIdx];
      if (!item || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return;
      const prevFmt = format;
      format = 'image/png';
      const res = await encodeItemToBlob(item);
      format = prevFmt;
      if (!res?.blob) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': res.blob })]);
        if (typeof showToast === 'function') showToast('Image copiée');
      } catch {
        if (typeof showToast === 'function') showToast('Copie impossible');
      }
    });

    wrap.append(stageCol, rail);
    root.appendChild(wrap);

    return () => {
      if (lastUrl) URL.revokeObjectURL(lastUrl);
      items.forEach(it => { try { URL.revokeObjectURL(it.url); } catch {} });
    };
  }

  // =============================================
  // 3. MÉTÉO (Open-Meteo · sans clé API · sans pub)
  // =============================================
  const METEO_STORAGE_KEY = 'aero.meteo.cities.v1';
  const DEFAULT_CITY = { name: 'Paris', country: 'France', latitude: 48.8566, longitude: 2.3522 };

  const WEATHER_SVGS = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="4.22" y1="4.22" x2="6.34" y2="6.34"/><line x1="17.66" y1="17.66" x2="19.78" y2="19.78"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/><line x1="4.22" y1="19.78" x2="6.34" y2="17.66"/><line x1="17.66" y1="6.34" x2="19.78" y2="4.22"/></svg>',
    partly: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2"/><path d="M4.93 4.93l1.41 1.41"/><path d="M20 12h2"/><path d="M17.66 6.34l1.41-1.41"/><path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>',
    fog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 14h16"/><path d="M6 18h12"/><path d="M17.5 10H9a5 5 0 1 1 4.8-6.4A3.5 3.5 0 0 1 17.5 10Z"/></svg>',
    rain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/></svg>',
    snow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><circle cx="8" cy="18" r="1"/><circle cx="12" cy="20" r="1"/><circle cx="16" cy="18" r="1"/></svg>',
    storm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16.3A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 .5 8.9"/><polyline points="13 11 9 17 15 17 11 23"/></svg>'
  };

  function callWeatherSearch(query) {
    if (window.api?.invoke) return window.api.invoke('weather-search', { query });
    if (window.pwaApi?.weatherSearch) return window.pwaApi.weatherSearch(query);
    return Promise.resolve({ ok: false, error: 'Indisponible', results: [] });
  }

  function callWeatherForecast(lat, lon) {
    if (window.api?.invoke) return window.api.invoke('weather-forecast', { lat, lon });
    if (window.pwaApi?.weatherForecast) return window.pwaApi.weatherForecast(lat, lon);
    return Promise.resolve({ ok: false, error: 'Indisponible' });
  }

  function loadSavedCities() {
    try {
      const list = JSON.parse(localStorage.getItem(METEO_STORAGE_KEY) || '[]');
      if (Array.isArray(list) && list.length) return list.slice(0, 8);
    } catch {}
    return [DEFAULT_CITY];
  }

  function saveCities(list) {
    try { localStorage.setItem(METEO_STORAGE_KEY, JSON.stringify(list.slice(0, 8))); } catch {}
  }

  function formatDayName(isoDate, idx) {
    if (idx === 0) return 'Aujourd’hui';
    try {
      const d = new Date(`${isoDate}T12:00:00`);
      const name = d.toLocaleDateString('fr-FR', { weekday: 'short' });
      return name.charAt(0).toUpperCase() + name.slice(1).replace(/\.$/, '');
    } catch {
      return isoDate;
    }
  }

  function mountMeteoSurface(root) {
    root.innerHTML = '';
    root.classList.add('aero-trio-root');
    const wrap = el('div', 'aero-meteo');

    let cities = loadSavedCities();
    let activeCity = cities[0];
    let searchTimer = null;
    let alive = true;

    // Top bar: search + city pills + refresh
    const top = el('header', 'aero-meteo-top');
    const searchWrap = el('div', 'aero-meteo-search-wrap');
    const searchInp = el('input', 'aero-meteo-search');
    searchInp.type = 'search';
    searchInp.placeholder = 'Rechercher une ville…';
    searchInp.autocomplete = 'off';
    const suggestBox = el('div', 'aero-meteo-suggest hidden');
    searchWrap.append(searchInp, suggestBox);

    const refreshBtn = el('button', 'aero-chip-btn', 'Actualiser');
    refreshBtn.type = 'button';
    top.append(searchWrap, refreshBtn);

    const cityPills = el('div', 'aero-meteo-cities');
    const body = el('main', 'aero-meteo-body');
    wrap.append(top, cityPills, body);
    root.appendChild(wrap);

    const renderCityPills = () => {
      cityPills.innerHTML = '';
      cities.forEach(c => {
        const pill = el('div', `aero-city-pill${c.name === activeCity.name && c.latitude === activeCity.latitude ? ' is-active' : ''}`);
        const nameBtn = el('button', 'aero-city-pill-name', c.name);
        nameBtn.type = 'button';
        nameBtn.addEventListener('click', () => {
          activeCity = c;
          renderCityPills();
          loadWeather();
        });
        pill.appendChild(nameBtn);
        if (cities.length > 1) {
          const del = el('button', 'aero-city-pill-del', '×');
          del.type = 'button';
          del.setAttribute('aria-label', `Retirer ${c.name}`);
          del.addEventListener('click', e => {
            e.stopPropagation();
            cities = cities.filter(it => !(it.name === c.name && it.latitude === c.latitude));
            if (!cities.length) cities = [DEFAULT_CITY];
            if (activeCity.name === c.name && activeCity.latitude === c.latitude) activeCity = cities[0];
            saveCities(cities);
            renderCityPills();
            loadWeather();
          });
          pill.appendChild(del);
        }
        cityPills.appendChild(pill);
      });
    };

    const loadWeather = async () => {
      body.innerHTML = '';
      body.appendChild(el('div', 'aero-meteo-state', `Chargement de ${activeCity.name}…`));
      const res = await callWeatherForecast(activeCity.latitude, activeCity.longitude).catch(() => ({ ok: false, error: 'Hors-ligne' }));
      if (!alive) return;
      body.innerHTML = '';
      if (!res || !res.ok || !res.current) {
        const err = el('div', 'aero-meteo-state');
        err.appendChild(el('div', '', res?.error || 'Impossible de charger la météo'));
        const retry = el('button', 'aero-btn aero-btn--primary', 'Réessayer');
        retry.type = 'button';
        retry.addEventListener('click', loadWeather);
        err.appendChild(retry);
        body.appendChild(err);
        return;
      }

      const cur = res.current;
      const hero = el('section', 'aero-meteo-hero');
      const heroLeft = el('div', 'aero-meteo-hero-left');
      heroLeft.append(
        el('div', 'aero-meteo-city', activeCity.name),
        el('div', 'aero-meteo-country', activeCity.country || ''),
        el('div', 'aero-meteo-cond', cur.label)
      );
      const heroRight = el('div', 'aero-meteo-hero-right');
      const iconBox = el('div', 'aero-meteo-hero-icon');
      iconBox.innerHTML = WEATHER_SVGS[cur.icon] || WEATHER_SVGS.cloud;
      heroRight.append(iconBox, el('div', 'aero-meteo-temp', cur.temp === null ? '—' : `${cur.temp}°`));
      hero.append(heroLeft, heroRight);

      // Metrics row
      const metrics = el('section', 'aero-meteo-metrics');
      for (const [label, val] of [
        ['Ressenti', cur.feelsLike === null ? '—' : `${cur.feelsLike}°`],
        ['Vent', cur.windSpeed === null ? '—' : `${cur.windSpeed} km/h`],
        ['Humidité', cur.humidity === null ? '—' : `${cur.humidity} %`],
        ['Indice UV', String(cur.uvIndex ?? 0)]
      ]) {
        const card = el('div', 'aero-meteo-metric');
        card.append(el('span', 'aero-meteo-metric-label', label), el('strong', 'aero-meteo-metric-val', val));
        metrics.appendChild(card);
      }

      // Hourly strip
      const hourlyCard = el('section', 'aero-meteo-card');
      hourlyCard.appendChild(el('h3', 'aero-meteo-card-title', 'Prochaines 24 heures'));
      const hourlyRow = el('div', 'aero-meteo-hourly');
      (res.hourly || []).forEach((h, i) => {
        const col = el('div', 'aero-hour-col');
        const hourTxt = i === 0 ? 'Maint.' : (String(h.time || '').slice(11, 16) || '—');
        const ic = el('div', 'aero-hour-icon');
        ic.innerHTML = WEATHER_SVGS[h.icon] || WEATHER_SVGS.cloud;
        col.append(
          el('span', 'aero-hour-time', hourTxt),
          ic,
          el('strong', 'aero-hour-temp', h.temp === null ? '—' : `${h.temp}°`),
          el('span', 'aero-hour-precip', h.precipProb > 0 ? `${h.precipProb}%` : '')
        );
        hourlyRow.appendChild(col);
      });
      hourlyCard.appendChild(hourlyRow);

      // Daily 7-day forecast with relative bars
      const dailyCard = el('section', 'aero-meteo-card');
      dailyCard.appendChild(el('h3', 'aero-meteo-card-title', '7 jours'));
      const dailyList = el('div', 'aero-meteo-daily');
      const validMins = (res.daily || []).map(d => d.min).filter(Number.isFinite);
      const validMaxs = (res.daily || []).map(d => d.max).filter(Number.isFinite);
      const globalMin = validMins.length ? Math.min(...validMins) : 0;
      const globalMax = validMaxs.length ? Math.max(...validMaxs) : 20;
      const span = Math.max(1, globalMax - globalMin);

      (res.daily || []).forEach((d, idx) => {
        const row = el('div', 'aero-day-row');
        const ic = el('div', 'aero-day-icon');
        ic.innerHTML = WEATHER_SVGS[d.icon] || WEATHER_SVGS.cloud;
        const barTrack = el('div', 'aero-day-bar-track');
        const barFill = el('div', 'aero-day-bar-fill');
        const leftPct = Number.isFinite(d.min) ? ((d.min - globalMin) / span) * 100 : 0;
        const widthPct = (Number.isFinite(d.min) && Number.isFinite(d.max)) ? Math.max(8, ((d.max - d.min) / span) * 100) : 20;
        barFill.style.left = `${leftPct.toFixed(1)}%`;
        barFill.style.width = `${widthPct.toFixed(1)}%`;
        barTrack.appendChild(barFill);

        row.append(
          el('span', 'aero-day-name', formatDayName(d.date, idx)),
          ic,
          el('span', 'aero-day-min', d.min === null ? '—' : `${d.min}°`),
          barTrack,
          el('strong', 'aero-day-max', d.max === null ? '—' : `${d.max}°`)
        );
        dailyList.appendChild(row);
      });
      dailyCard.appendChild(dailyList);

      body.append(hero, metrics, hourlyCard, dailyCard);
    };

    searchInp.addEventListener('input', () => {
      if (searchTimer) clearTimeout(searchTimer);
      const q = searchInp.value.trim();
      if (q.length < 2) {
        suggestBox.classList.add('hidden');
        suggestBox.innerHTML = '';
        return;
      }
      searchTimer = setTimeout(async () => {
        const res = await callWeatherSearch(q).catch(() => ({ ok: false, results: [] }));
        if (!alive) return;
        const list = Array.isArray(res?.results) ? res.results : [];
        suggestBox.innerHTML = '';
        if (!list.length) {
          suggestBox.classList.add('hidden');
          return;
        }
        list.forEach(item => {
          const opt = el('button', 'aero-meteo-suggest-item');
          opt.type = 'button';
          const detail = [item.admin1, item.country].filter(Boolean).join(', ');
          opt.append(el('strong', '', item.name), el('span', '', detail));
          opt.addEventListener('click', () => {
            const next = { name: item.name, country: item.country || '', latitude: item.latitude, longitude: item.longitude };
            if (!cities.some(c => c.name === next.name && Math.abs(c.latitude - next.latitude) < 0.05)) {
              cities = [...cities, next].slice(-8);
              saveCities(cities);
            }
            activeCity = next;
            searchInp.value = '';
            suggestBox.classList.add('hidden');
            renderCityPills();
            loadWeather();
          });
          suggestBox.appendChild(opt);
        });
        suggestBox.classList.remove('hidden');
      }, 220);
    });

    refreshBtn.addEventListener('click', loadWeather);
    renderCityPills();
    loadWeather();

    return () => {
      alive = false;
      if (searchTimer) clearTimeout(searchTimer);
    };
  }

  return {
    mountChronoSurface,
    mountImagesSurface,
    mountMeteoSurface,
    buildIcoFromSinglePng
  };
}));
