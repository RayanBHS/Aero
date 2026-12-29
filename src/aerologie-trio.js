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

  let chronoAudioCtx = null;

  function getChronoAudioContext() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!chronoAudioCtx || chronoAudioCtx.state === 'closed') {
        chronoAudioCtx = new AudioCtx();
      }
      return chronoAudioCtx;
    } catch {
      return null;
    }
  }

  function unlockChronoAudio() {
    try {
      const ctx = getChronoAudioContext();
      if (ctx && ctx.state === 'suspended') {
        const res = ctx.resume();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function playAlarmPhrase(kind = 'timer', shouldPlay = null) {
    try {
      const ctx = getChronoAudioContext();
      if (!ctx) return false;

      const scheduleNotes = activeCtx => {
        if (shouldPlay && !shouldPlay()) return;
        const now = activeCtx.currentTime + 0.015;

        const compressor = activeCtx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, now);
        compressor.knee.setValueAtTime(18, now);
        compressor.ratio.setValueAtTime(4, now);
        compressor.attack.setValueAtTime(0.004, now);
        compressor.release.setValueAtTime(0.16, now);

        const masterGain = activeCtx.createGain();
        masterGain.gain.setValueAtTime(0.42, now);

        const delay = activeCtx.createDelay(0.5);
        delay.delayTime.setValueAtTime(0.15, now);

        const echoFilter = activeCtx.createBiquadFilter();
        echoFilter.type = 'lowpass';
        echoFilter.frequency.setValueAtTime(2100, now);

        const feedback = activeCtx.createGain();
        feedback.gain.setValueAtTime(0.24, now);

        const wetGain = activeCtx.createGain();
        wetGain.gain.setValueAtTime(0.22, now);

        delay.connect(echoFilter);
        echoFilter.connect(feedback);
        feedback.connect(delay);
        echoFilter.connect(wetGain);
        wetGain.connect(compressor);

        compressor.connect(masterGain);
        masterGain.connect(activeCtx.destination);

        const playBellNote = (freq, startOffset, duration, vel) => {
          const t0 = now + startOffset;
          const tEnd = t0 + duration;

          const bodyOsc = activeCtx.createOscillator();
          const bodyFilter = activeCtx.createBiquadFilter();
          const bodyGain = activeCtx.createGain();
          bodyOsc.type = 'triangle';
          bodyOsc.frequency.setValueAtTime(freq, t0);
          bodyFilter.type = 'lowpass';
          bodyFilter.frequency.setValueAtTime(2600, t0);
          bodyGain.gain.setValueAtTime(0.0001, t0);
          bodyGain.gain.linearRampToValueAtTime(vel, t0 + 0.01);
          bodyGain.gain.exponentialRampToValueAtTime(0.0001, tEnd);
          bodyOsc.connect(bodyFilter);
          bodyFilter.connect(bodyGain);
          bodyGain.connect(compressor);
          bodyGain.connect(delay);
          bodyOsc.start(t0);
          bodyOsc.stop(tEnd + 0.04);

          const h2Osc = activeCtx.createOscillator();
          const h2Gain = activeCtx.createGain();
          h2Osc.type = 'sine';
          h2Osc.frequency.setValueAtTime(freq * 2, t0);
          h2Gain.gain.setValueAtTime(0.0001, t0);
          h2Gain.gain.linearRampToValueAtTime(vel * 0.28, t0 + 0.008);
          h2Gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration * 0.65);
          h2Osc.connect(h2Gain);
          h2Gain.connect(compressor);
          h2Osc.start(t0);
          h2Osc.stop(t0 + duration * 0.68 + 0.03);

          const h3Dur = Math.min(0.32, duration * 0.4);
          const h3Osc = activeCtx.createOscillator();
          const h3Gain = activeCtx.createGain();
          h3Osc.type = 'sine';
          h3Osc.frequency.setValueAtTime(freq * 3, t0);
          h3Gain.gain.setValueAtTime(0.0001, t0);
          h3Gain.gain.linearRampToValueAtTime(vel * 0.08, t0 + 0.005);
          h3Gain.gain.exponentialRampToValueAtTime(0.0001, t0 + h3Dur);
          h3Osc.connect(h3Gain);
          h3Gain.connect(compressor);
          h3Osc.start(t0);
          h3Osc.stop(t0 + h3Dur + 0.03);

          const uniOsc = activeCtx.createOscillator();
          const uniGain = activeCtx.createGain();
          uniOsc.type = 'sine';
          uniOsc.frequency.setValueAtTime(freq * 1.0012, t0);
          uniGain.gain.setValueAtTime(0.0001, t0);
          uniGain.gain.linearRampToValueAtTime(vel * 0.14, t0 + 0.012);
          uniGain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration * 0.85);
          uniOsc.connect(uniGain);
          uniGain.connect(compressor);
          uniGain.connect(delay);
          uniOsc.start(t0);
          uniOsc.stop(t0 + duration * 0.88 + 0.03);
        };

        const notes = kind === 'pomodoro'
          ? [
              [0.00, 698.46, 0.80, 0.26],
              [0.16, 880.00, 0.85, 0.26],
              [0.32, 1046.50, 0.95, 0.28],
              [0.50, 1567.98, 1.30, 0.30]
            ]
          : [
              [0.00, 587.33, 0.72, 0.34],
              [0.13, 739.99, 0.72, 0.32],
              [0.26, 880.00, 0.85, 0.34],
              [0.40, 1318.51, 1.05, 0.36],
              [0.58, 1174.66, 1.15, 0.34],
              [0.76, 880.00, 1.25, 0.28]
            ];

        for (const [offset, freq, dur, vel] of notes) {
          playBellNote(freq, offset, dur, vel);
        }

        setTimeout(() => {
          try {
            delay.disconnect();
            echoFilter.disconnect();
            feedback.disconnect();
            wetGain.disconnect();
            compressor.disconnect();
            masterGain.disconnect();
          } catch {}
        }, 2600);
      };

      // Never schedule notes onto a suspended AudioContext (prevents delayed queued chimes)
      if (ctx.state === 'running') {
        scheduleNotes(ctx);
        return true;
      }
      if (ctx.state === 'suspended') {
        const res = ctx.resume();
        if (res && typeof res.then === 'function') {
          res.then(() => {
            if (ctx.state === 'running' && (!shouldPlay || shouldPlay())) {
              scheduleNotes(ctx);
            }
          }).catch(() => {});
        }
        return true;
      }
      return false;
    } catch {
      return false;
    }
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

  const CHRONO_MUTED_KEY = 'aero.chrono.muted.v1';

  const CHRONO_ICONS = {
    stopwatch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.5" r="7.5"/><line x1="12" y1="13.5" x2="12" y2="9.5"/><line x1="12" y1="13.5" x2="14.8" y2="14.8"/><line x1="9.5" y1="3" x2="14.5" y2="3"/><line x1="12" y1="3" x2="12" y2="6"/></svg>',
    timer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12M6 21h12M8 3c0 5 4 5 4 9s-4 4-4 9M16 3c0 5-4 5-4 9s4 4 4 9"/></svg>',
    pomodoro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 6c0-2 1.8-3 3.5-3"/><path d="M12 6c-.5-1.5-2-2.2-3.2-2.2"/><path d="M12 10v3.5l2.5 1.5"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M7.5 4.8a1 1 0 0 1 1.52-.85l11.2 7.2a1 1 0 0 1 0 1.7l-11.2 7.2a1 1 0 0 1-1.52-.85V4.8Z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="6" y="4.5" width="4.5" height="15" rx="1.6"/><rect x="13.5" y="4.5" width="4.5" height="15" rx="1.6"/></svg>',
    reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h11l-2.2 4.5L16 13H5"/></svg>',
    plusMin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="6" x2="12" y2="18"/><line x1="6" y1="12" x2="18" y2="12"/></svg>',
    skip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 5 15 12 5 19 5 5" fill="currentColor" stroke="none"/><line x1="19" y1="5" x2="19" y2="19"/></svg>',
    soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.2a9.5 9.5 0 0 1 0 13.6"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    stopBell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
  };

  function readChronoMuted() {
    try { return localStorage.getItem(CHRONO_MUTED_KEY) === '1'; } catch { return false; }
  }

  function saveChronoMuted(muted) {
    try { localStorage.setItem(CHRONO_MUTED_KEY, muted ? '1' : '0'); } catch {}
  }

  function formatFinishClock(remainingMs) {
    const d = new Date(Date.now() + Math.max(0, remainingMs));
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function mountChronoSurface(root) {
    root.innerHTML = '';
    root.classList.add('aero-trio-root');
    const wrap = el('div', 'aero-chrono');
    wrap.tabIndex = 0;
    wrap.dataset.mode = 'stopwatch';
    wrap.dataset.running = 'false';
    wrap.dataset.ringing = 'false';

    // Mode order for dock
    const MODES = [
      ['stopwatch', 'Chronomètre'],
      ['timer', 'Minuteur'],
      ['pomodoro', 'Pomodoro']
    ];

    // Header (floating transparent, Jamal hierarchy)
    const head = el('header', 'aero-chrono-head');
    const heading = el('div', 'aero-chrono-heading');
    const surtitreEl = el('span', 'aero-chrono-surtitre', 'Aérologie');
    const titleEl = el('h1', 'aero-chrono-title', 'Chronomètre');
    heading.append(surtitreEl, titleEl);

    const headRight = el('div', 'aero-chrono-head-right');
    const focusBadge = el('div', 'aero-chrono-badge aero-lg-verre verre-vivant');
    focusBadge.append(el('span', 'aero-chrono-badge-dot'));
    const focusTxt = el('span', '', `${readTodayFocusMinutes()} min`);
    focusBadge.append(focusTxt);

    let muted = readChronoMuted();
    let testSoundTimerId = null;
    const testSoundBtn = el('button', 'aero-chrono-test-sound aero-lg-verre verre-vivant');
    testSoundBtn.type = 'button';
    testSoundBtn.title = 'Tester la sonnerie';
    testSoundBtn.setAttribute('aria-label', 'Tester la sonnerie');
    testSoundBtn.innerHTML = CHRONO_ICONS.bell;
    testSoundBtn.addEventListener('click', () => {
      unlockChronoAudio();
      playAlarmPhrase('timer');
      testSoundBtn.classList.add('is-playing');
      if (testSoundTimerId) clearTimeout(testSoundTimerId);
      testSoundTimerId = setTimeout(() => {
        testSoundTimerId = null;
        testSoundBtn.classList.remove('is-playing');
      }, 1500);
    });

    const soundBtn = el('button', `aero-chrono-sound aero-lg-verre verre-vivant${muted ? ' is-muted' : ''}`);
    soundBtn.type = 'button';
    soundBtn.title = muted ? 'Activer le son' : 'Couper le son';
    soundBtn.setAttribute('aria-label', soundBtn.title);
    soundBtn.innerHTML = muted ? CHRONO_ICONS.soundOff : CHRONO_ICONS.soundOn;
    soundBtn.addEventListener('click', () => {
      unlockChronoAudio();
      muted = !muted;
      saveChronoMuted(muted);
      soundBtn.classList.toggle('is-muted', muted);
      soundBtn.title = muted ? 'Activer le son' : 'Couper le son';
      soundBtn.setAttribute('aria-label', soundBtn.title);
      soundBtn.innerHTML = muted ? CHRONO_ICONS.soundOff : CHRONO_ICONS.soundOn;
      if (muted && typeof stopAlarm === 'function' && tmRinging) stopAlarm();
    });

    headRight.append(focusBadge, testSoundBtn, soundBtn);
    head.append(heading, headRight);

    // Body stage
    const stage = el('main', 'aero-chrono-stage');

    // Ringing banner (visible while timer alarm is ringing)
    const ringingBar = el('div', 'aero-chrono-ringing-bar aero-lg-verre');
    ringingBar.hidden = true;
    const ringingPulse = el('span', 'aero-chrono-ringing-dot');
    const ringingLabel = el('span', 'aero-chrono-ringing-label', 'Minuteur terminé');
    const stopAlarmBtn = el('button', 'aero-chrono-stop-alarm');
    stopAlarmBtn.type = 'button';
    stopAlarmBtn.innerHTML = `${CHRONO_ICONS.stopBell}<span>Arrêter</span>`;
    stopAlarmBtn.addEventListener('click', () => { stopAlarm(); });
    ringingBar.append(ringingPulse, ringingLabel, stopAlarmBtn);

    // Authentic Jamal Floating Bottom Glass Dock
    const dock = el('nav', 'aero-chrono-dock');
    dock.setAttribute('aria-label', 'Modes Chrono');
    const dockRow = el('div', 'aero-chrono-dock__onglets aero-lg-dock verre-vivant');
    const dockLens = el('div', 'lentille');
    dockLens.setAttribute('aria-hidden', 'true');
    dockRow.appendChild(dockLens);
    MODES.forEach(([id, label], i) => {
      const tab = el('button', `aero-chrono-dock__tab${i === 0 ? ' is-active' : ''}`);
      tab.type = 'button';
      tab.dataset.chronoMode = id;
      tab.innerHTML = `${CHRONO_ICONS[id]}<span>${label}</span>`;
      dockRow.appendChild(tab);
    });
    dock.appendChild(dockRow);

    wrap.append(head, stage, ringingBar, dock);
    root.appendChild(wrap);

    const liquidGlass = window.AeroLiquidGlass?.mountLiquidGlass
      ? window.AeroLiquidGlass.mountLiquidGlass(wrap)
      : { refresh() {}, destroy() {} };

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
    const POMO_PHASES = [
      ['focus', 'Focus'],
      ['short', 'Pause'],
      ['long', 'Longue']
    ];
    let pomoPhase = 'focus';
    let pomoRemainingMs = pomoDurations.focus * 60 * 1000;
    let pomoTotalMs = pomoRemainingMs;
    let pomoRunning = false;
    let pomoEndAt = 0;
    let pomoSessions = 0;

    let rafId = null;
    let bgTimeoutId = null;
    let bgIntervalId = null;
    let alarmIntervalId = null;
    let pomoChimeTimerId = null;
    let tmRinging = false;
    let alarmCycleCount = 0;
    let alarmGen = 0;
    let lastHostTitle = '';
    let pomoLensCtrl = null;
    let pomoDotsEl = null;

    const notifyHostToast = msg => {
      try { window.pwaApi?.notifyHost?.('aerologie-toast', msg); } catch {}
      if (typeof showToast === 'function') showToast(msg);
    };

    const notifyHostTitle = title => {
      if (title === lastHostTitle) return;
      lastHostTitle = title;
      try { window.pwaApi?.notifyHost?.('aerologie-title', title); } catch {}
    };

    const notifyDesktopIfHidden = (title, body) => {
      try {
        if ((document.hidden || window.__aeroAppHidden) && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification(title, { body, silent: true });
        }
      } catch {}
    };

    const syncHostTitle = () => {
      if (tmRinging) {
        notifyHostTitle('🔔 Minuteur terminé');
      } else if (tmRunning) {
        notifyHostTitle(`Minuteur · ${formatCountdown(Math.max(0, tmEndAt - Date.now()))}`);
      } else if (pomoRunning) {
        notifyHostTitle(`${pomoPhase === 'focus' ? 'Focus' : 'Pause'} · ${formatCountdown(Math.max(0, pomoEndAt - Date.now()))}`);
      } else {
        notifyHostTitle('Chrono');
      }
    };

    const clearBgWatch = () => {
      if (bgTimeoutId !== null) {
        clearTimeout(bgTimeoutId);
        bgTimeoutId = null;
      }
      if (bgIntervalId !== null) {
        clearInterval(bgIntervalId);
        bgIntervalId = null;
      }
    };

    function stopAlarm() {
      alarmGen++;
      if (alarmIntervalId !== null) {
        clearInterval(alarmIntervalId);
        alarmIntervalId = null;
      }
      tmRinging = false;
      alarmCycleCount = 0;
      wrap.dataset.ringing = 'false';
      ringingBar.hidden = true;
      syncHostTitle();
    }

    const startTimerAlarm = () => {
      stopAlarm();
      const myGen = ++alarmGen;
      tmRinging = true;
      alarmCycleCount = 1;
      wrap.dataset.ringing = 'true';
      ringingBar.hidden = false;
      if (!muted) {
        const shouldRing = () => !muted && tmRinging && alarmGen === myGen;
        playAlarmPhrase('timer', shouldRing);
        alarmIntervalId = setInterval(() => {
          if (!shouldRing() || alarmCycleCount >= 6) {
            stopAlarm();
            return;
          }
          alarmCycleCount++;
          playAlarmPhrase('timer', shouldRing);
        }, 2600);
      }
      syncHostTitle();
    };

    const playPomodoroDoneChime = () => {
      if (pomoChimeTimerId !== null) {
        clearTimeout(pomoChimeTimerId);
        pomoChimeTimerId = null;
      }
      if (muted) return;
      const canPlay = () => !muted;
      playAlarmPhrase('pomodoro', canPlay);
      pomoChimeTimerId = setTimeout(() => {
        pomoChimeTimerId = null;
        if (canPlay()) playAlarmPhrase('pomodoro', canPlay);
      }, 1700);
    };

    const CX = 150;
    const CY = 150;
    const RING_R = 122;
    const RING_CIRC = 2 * Math.PI * RING_R;

    const makeHorologyDial = () => {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', '0 0 300 300');
      svg.setAttribute('class', 'aero-chrono-dial-svg');

      // 60 precision tick marks
      for (let i = 0; i < 60; i++) {
        const isMajor = i % 5 === 0;
        const ang = (i / 60) * Math.PI * 2 - Math.PI / 2;
        const rIn = isMajor ? 131 : 135;
        const rOut = 141;
        const tick = document.createElementNS(ns, 'line');
        tick.setAttribute('x1', (CX + rIn * Math.cos(ang)).toFixed(2));
        tick.setAttribute('y1', (CY + rIn * Math.sin(ang)).toFixed(2));
        tick.setAttribute('x2', (CX + rOut * Math.cos(ang)).toFixed(2));
        tick.setAttribute('y2', (CY + rOut * Math.sin(ang)).toFixed(2));
        tick.setAttribute('class', isMajor ? 'aero-chrono-tick is-major' : 'aero-chrono-tick');
        svg.appendChild(tick);
      }

      const bg = document.createElementNS(ns, 'circle');
      bg.setAttribute('cx', String(CX));
      bg.setAttribute('cy', String(CY));
      bg.setAttribute('r', String(RING_R));
      bg.setAttribute('class', 'aero-chrono-ring-bg');

      const fg = document.createElementNS(ns, 'circle');
      fg.setAttribute('cx', String(CX));
      fg.setAttribute('cy', String(CY));
      fg.setAttribute('r', String(RING_R));
      fg.setAttribute('transform', `rotate(-90 ${CX} ${CY})`);
      fg.setAttribute('class', 'aero-chrono-ring-fg');
      fg.setAttribute('stroke-dasharray', String(RING_CIRC));
      fg.setAttribute('stroke-dashoffset', String(RING_CIRC));

      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', String(CX));
      dot.setAttribute('cy', String(CY - RING_R));
      dot.setAttribute('r', '4.2');
      dot.setAttribute('class', 'aero-chrono-ring-dot');

      svg.append(bg, fg, dot);
      return { svg, fg, dot };
    };

    const setArcProgress = (fg, dot, ratio) => {
      const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
      if (fg) fg.setAttribute('stroke-dashoffset', String(RING_CIRC * (1 - clamped)));
      if (dot) {
        const ang = clamped * Math.PI * 2 - Math.PI / 2;
        dot.setAttribute('cx', (CX + RING_R * Math.cos(ang)).toFixed(2));
        dot.setAttribute('cy', (CY + RING_R * Math.sin(ang)).toFixed(2));
        dot.style.opacity = clamped > 0.002 ? '1' : '0';
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    let displayMainEl = null;
    let displayCsEl = null;
    let displayEl = null;
    let metaEl = null;
    let ringFgEl = null;
    let ringDotEl = null;
    let lapsGroupEl = null;
    let lapsListEl = null;
    let startBtnEl = null;
    let secondaryBtnEl = null;
    let stepperEl = null;

    const syncDataset = () => {
      wrap.dataset.mode = mode;
      const isRun = mode === 'stopwatch' ? swRunning : (mode === 'timer' ? tmRunning : pomoRunning);
      wrap.dataset.running = isRun ? 'true' : 'false';
      wrap.dataset.phase = mode === 'pomodoro' ? pomoPhase : '';
      wrap.dataset.urgent = mode === 'timer' && tmRunning && tmRemainingMs > 0 && tmRemainingMs <= 10000 ? 'true' : 'false';
      titleEl.textContent = mode === 'stopwatch' ? 'Chronomètre' : (mode === 'timer' ? 'Minuteur' : 'Pomodoro');
      if (startBtnEl) {
        startBtnEl.innerHTML = isRun ? CHRONO_ICONS.pause : CHRONO_ICONS.play;
        startBtnEl.title = isRun ? 'Pause' : 'Démarrer';
        startBtnEl.setAttribute('aria-label', startBtnEl.title);
      }
      if (stepperEl) {
        stepperEl.classList.toggle('is-hidden', tmRunning);
      }
    };

    const syncPomodoroView = () => {
      syncDataset();
      if (pomoDotsEl) {
        const doneInCycle = pomoSessions % 4;
        [...pomoDotsEl.children].forEach((dot, i) => {
          dot.className = i < doneInCycle ? 'is-done' : (i === doneInCycle && pomoPhase === 'focus' ? 'is-active' : '');
        });
      }
      updateReadout();
    };

    const completeTimer = () => {
      tmRunning = false;
      tmRemainingMs = 0;
      startTimerAlarm();
      notifyHostToast('Minuteur terminé');
      notifyDesktopIfHidden('Minuteur terminé', 'Aero Chrono');
      syncDataset();
      syncHostTitle();
      syncBackgroundWatch();
      if (!document.hidden && !window.__aeroAppHidden && mode === 'timer') {
        if (displayEl) displayEl.textContent = formatCountdown(0);
        setArcProgress(ringFgEl, ringDotEl, 0);
        if (metaEl) metaEl.textContent = 'Terminé';
      }
    };

    const completePomodoroPhase = () => {
      pomoRunning = false;
      playPomodoroDoneChime();
      let toastMsg;
      if (pomoPhase === 'focus') {
        pomoSessions++;
        const mins = addTodayFocusMinutes(pomoDurations.focus);
        focusTxt.textContent = `${mins} min`;
        toastMsg = 'Session Focus terminée — place à la pause';
        pomoPhase = (pomoSessions % 4 === 0) ? 'long' : 'short';
      } else {
        toastMsg = 'Pause terminée — prêt pour Focus';
        pomoPhase = 'focus';
      }
      pomoTotalMs = pomoDurations[pomoPhase] * 60 * 1000;
      pomoRemainingMs = pomoTotalMs;
      const nextIdx = Math.max(0, POMO_PHASES.findIndex(([id]) => id === pomoPhase));
      if (pomoLensCtrl) pomoLensCtrl.setIndex(nextIdx, true);
      notifyHostToast(toastMsg);
      notifyDesktopIfHidden(toastMsg, 'Aero Chrono');
      syncHostTitle();
      syncBackgroundWatch();
      syncPomodoroView();
    };

    const checkDeadlines = () => {
      const now = Date.now();
      let expired = false;
      if (tmRunning) {
        tmRemainingMs = Math.max(0, tmEndAt - now);
        if (tmRemainingMs <= 0) {
          expired = true;
          completeTimer();
        }
      }
      if (pomoRunning) {
        pomoRemainingMs = Math.max(0, pomoEndAt - now);
        if (pomoRemainingMs <= 0) {
          expired = true;
          completePomodoroPhase();
        }
      }
      if (!expired) syncHostTitle();
      return expired;
    };

    const syncBackgroundWatch = () => {
      clearBgWatch();
      if (!tmRunning && !pomoRunning) return;
      const now = Date.now();
      let nextDeadline = Infinity;
      if (tmRunning) nextDeadline = Math.min(nextDeadline, tmEndAt);
      if (pomoRunning) nextDeadline = Math.min(nextDeadline, pomoEndAt);
      const delay = Math.max(15, nextDeadline - now + 10);
      bgTimeoutId = setTimeout(() => {
        bgTimeoutId = null;
        checkDeadlines();
        syncBackgroundWatch();
        if (!document.hidden && !window.__aeroAppHidden) updateReadout();
      }, delay);
      bgIntervalId = setInterval(() => {
        checkDeadlines();
      }, 1000);
    };

    const updateReadout = () => {
      rafId = null;
      const now = Date.now();
      if (checkDeadlines()) {
        if ((swRunning || tmRunning || pomoRunning) && !document.hidden && !window.__aeroAppHidden) {
          rafId = requestAnimationFrame(updateReadout);
        }
        return;
      }
      if (mode === 'stopwatch') {
        const current = swRunning ? (swElapsed + (now - swStartAt)) : swElapsed;
        const txt = formatStopwatch(current);
        const dotIdx = txt.lastIndexOf('.');
        if (displayMainEl && displayCsEl && dotIdx >= 0) {
          displayMainEl.textContent = txt.slice(0, dotIdx);
          displayCsEl.textContent = txt.slice(dotIdx);
        } else if (displayEl) {
          displayEl.textContent = txt;
        }
        const secRatio = (current % 60000) / 60000;
        setArcProgress(ringFgEl, ringDotEl, secRatio);
        if (metaEl) {
          metaEl.textContent = swRunning
            ? (laps.length ? `${laps.length} tour${laps.length > 1 ? 's' : ''}` : 'En cours')
            : (swElapsed > 0 ? 'En pause' : 'Espace pour démarrer');
        }
      } else if (mode === 'timer') {
        if (displayEl) displayEl.textContent = formatCountdown(tmRemainingMs);
        const ratio = tmTotalMs > 0 ? (tmRemainingMs / tmTotalMs) : 0;
        setArcProgress(ringFgEl, ringDotEl, ratio);
        if (metaEl) {
          metaEl.textContent = tmRunning
            ? `Fin à ${formatFinishClock(tmRemainingMs)}`
            : (tmRemainingMs <= 0 ? 'Terminé' : `${Math.round(tmTotalMs / 60000)} min`);
        }
        wrap.dataset.urgent = tmRunning && tmRemainingMs > 0 && tmRemainingMs <= 10000 ? 'true' : 'false';
      } else {
        if (displayEl) displayEl.textContent = formatCountdown(pomoRemainingMs);
        const ratio = pomoTotalMs > 0 ? (pomoRemainingMs / pomoTotalMs) : 0;
        setArcProgress(ringFgEl, ringDotEl, ratio);
        if (metaEl) {
          metaEl.textContent = pomoRunning
            ? `Fin à ${formatFinishClock(pomoRemainingMs)}`
            : (pomoPhase === 'focus' ? 'Concentration' : (pomoPhase === 'short' ? 'Pause courte' : 'Pause longue'));
        }
      }

      if ((swRunning || tmRunning || pomoRunning) && !document.hidden && !window.__aeroAppHidden) {
        rafId = requestAnimationFrame(updateReadout);
      } else {
        rafId = null;
      }
    };

    const ensureLoop = () => {
      if (rafId === null && !document.hidden && !window.__aeroAppHidden) {
        rafId = requestAnimationFrame(updateReadout);
      }
    };

    const onChronoVisibility = () => {
      if (document.hidden || window.__aeroAppHidden) {
        stopLoop();
      } else {
        checkDeadlines();
        syncDataset();
        updateReadout();
        if (swRunning || tmRunning || pomoRunning) ensureLoop();
      }
    };
    document.addEventListener('visibilitychange', onChronoVisibility);
    window.addEventListener('aero-visibility-change', onChronoVisibility);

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
        const badge = el('span', 'aero-lap-badge', String(i + 1));
        const text = el('div', 'aero-lap-text');
        text.append(
          el('span', 'aero-lap-num', `Tour ${i + 1}`),
          el('span', 'aero-lap-delta', `+${formatStopwatch(l.delta)}`)
        );
        row.append(badge, text, el('span', 'aero-lap-total', formatStopwatch(l.total)));
        lapsListEl.appendChild(row);
      }
    };

    const togglePrimary = () => {
      unlockChronoAudio();
      const now = Date.now();
      if (mode === 'stopwatch') {
        if (swRunning) {
          swElapsed += (now - swStartAt);
          swRunning = false;
        } else {
          swStartAt = now;
          swRunning = true;
          ensureLoop();
        }
        if (secondaryBtnEl) secondaryBtnEl.disabled = !swRunning;
      } else if (mode === 'timer') {
        stopAlarm();
        if (tmRunning) {
          tmRemainingMs = Math.max(0, tmEndAt - now);
          tmRunning = false;
        } else {
          if (tmRemainingMs <= 0) tmRemainingMs = tmTotalMs;
          tmEndAt = now + tmRemainingMs;
          tmRunning = true;
          ensureLoop();
        }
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
      }
      syncBackgroundWatch();
      syncDataset();
      syncHostTitle();
      updateReadout();
    };

    const resetCurrent = () => {
      if (mode === 'stopwatch') {
        swRunning = false;
        swElapsed = 0;
        laps = [];
        if (secondaryBtnEl) secondaryBtnEl.disabled = true;
        renderLaps();
      } else if (mode === 'timer') {
        stopAlarm();
        tmRunning = false;
        tmRemainingMs = tmTotalMs;
      } else {
        pomoRunning = false;
        pomoTotalMs = pomoDurations[pomoPhase] * 60 * 1000;
        pomoRemainingMs = pomoTotalMs;
      }
      syncBackgroundWatch();
      syncDataset();
      syncHostTitle();
      updateReadout();
    };

    const recordLap = () => {
      if (mode !== 'stopwatch' || !swRunning) return;
      const total = swElapsed + (Date.now() - swStartAt);
      const prevTotal = laps.length ? laps[laps.length - 1].total : 0;
      laps.push({ delta: total - prevTotal, total });
      renderLaps();
    };

    const addTimerMinute = () => {
      if (mode !== 'timer') return;
      stopAlarm();
      const bonus = 60 * 1000;
      tmTotalMs += bonus;
      tmRemainingMs += bonus;
      if (tmRunning) tmEndAt += bonus;
      syncBackgroundWatch();
      syncHostTitle();
      updateReadout();
    };

    const skipPomoPhase = () => {
      if (mode !== 'pomodoro') return;
      pomoRunning = false;
      pomoPhase = pomoPhase === 'focus' ? ((pomoSessions % 4 === 3) ? 'long' : 'short') : 'focus';
      pomoTotalMs = pomoDurations[pomoPhase] * 60 * 1000;
      pomoRemainingMs = pomoTotalMs;
      const nextIdx = Math.max(0, POMO_PHASES.findIndex(([id]) => id === pomoPhase));
      if (pomoLensCtrl) pomoLensCtrl.setIndex(nextIdx, true);
      syncBackgroundWatch();
      syncHostTitle();
      syncPomodoroView();
    };

    const renderStage = () => {
      if (pomoLensCtrl) { pomoLensCtrl.destroy(); pomoLensCtrl = null; }
      pomoDotsEl = null;
      stage.innerHTML = '';
      ringFgEl = null;
      ringDotEl = null;
      displayMainEl = null;
      displayCsEl = null;
      displayEl = null;
      metaEl = null;
      lapsGroupEl = null;
      lapsListEl = null;
      startBtnEl = null;
      secondaryBtnEl = null;
      stepperEl = null;

      syncDataset();

      const content = el('div', 'aero-chrono-content aero-chrono-entree');

      const buildControls = ({ secondaryIcon, secondaryLabel, secondaryDisabled, onSecondary }) => {
        const ctrls = el('div', 'aero-chrono-ctrls');
        const resetBtn = el('button', 'aero-chrono-rond aero-lg-verre verre-vivant aero-btn--ghost');
        resetBtn.type = 'button';
        resetBtn.title = 'Réinitialiser';
        resetBtn.setAttribute('aria-label', 'Réinitialiser');
        resetBtn.innerHTML = CHRONO_ICONS.reset;
        resetBtn.addEventListener('click', resetCurrent);

        const isRun = mode === 'stopwatch' ? swRunning : (mode === 'timer' ? tmRunning : pomoRunning);
        startBtnEl = el('button', 'aero-chrono-play verre-vivant aero-btn--primary');
        startBtnEl.type = 'button';
        startBtnEl.title = isRun ? 'Pause' : 'Démarrer';
        startBtnEl.setAttribute('aria-label', startBtnEl.title);
        startBtnEl.innerHTML = isRun ? CHRONO_ICONS.pause : CHRONO_ICONS.play;
        startBtnEl.addEventListener('click', togglePrimary);

        secondaryBtnEl = el('button', 'aero-chrono-rond aero-lg-verre verre-vivant aero-btn--ghost');
        secondaryBtnEl.type = 'button';
        secondaryBtnEl.title = secondaryLabel;
        secondaryBtnEl.setAttribute('aria-label', secondaryLabel);
        secondaryBtnEl.innerHTML = secondaryIcon;
        secondaryBtnEl.disabled = Boolean(secondaryDisabled);
        secondaryBtnEl.addEventListener('click', onSecondary);

        ctrls.append(resetBtn, startBtnEl, secondaryBtnEl);
        return ctrls;
      };

      const dialWrap = el('div', 'aero-chrono-dial');
      const { svg, fg, dot } = makeHorologyDial();
      ringFgEl = fg;
      ringDotEl = dot;
      const inner = el('div', 'aero-chrono-ring-inner');

      if (mode === 'stopwatch') {
        displayEl = el('div', 'aero-chrono-time');
        displayMainEl = el('span', 'aero-chrono-main', '00:00');
        displayCsEl = el('span', 'aero-chrono-cs', '.00');
        displayEl.append(displayMainEl, displayCsEl);
        metaEl = el('div', 'aero-chrono-meta', '');
        inner.append(displayEl, metaEl);
        dialWrap.append(svg, inner);

        const ctrls = buildControls({
          secondaryIcon: CHRONO_ICONS.flag,
          secondaryLabel: 'Tour',
          secondaryDisabled: !swRunning,
          onSecondary: recordLap
        });

        lapsGroupEl = el('div', 'aero-laps-group');
        lapsListEl = el('div', 'aero-laps-list');
        lapsGroupEl.appendChild(lapsListEl);
        renderLaps();

        content.append(dialWrap, ctrls, lapsGroupEl);
        stage.appendChild(content);
      } else if (mode === 'timer') {
        displayEl = el('div', 'aero-chrono-time is-ring', formatCountdown(tmRemainingMs));
        metaEl = el('div', 'aero-chrono-meta', '');
        inner.append(displayEl, metaEl);
        dialWrap.append(svg, inner);

        const ctrls = buildControls({
          secondaryIcon: CHRONO_ICONS.plusMin,
          secondaryLabel: '+1 min',
          secondaryDisabled: false,
          onSecondary: addTimerMinute
        });

        const presets = el('div', 'aero-chrono-rail');
        for (const mins of [1, 3, 5, 10, 15, 30, 45]) {
          const isAct = !tmRunning && tmTotalMs === mins * 60000;
          const pb = el('button', `aero-chrono-preset aero-lg-verre verre-vivant${isAct ? ' is-active' : ''}`, `${mins} min`);
          pb.type = 'button';
          pb.addEventListener('click', () => {
            stopAlarm();
            tmRunning = false;
            tmTotalMs = mins * 60000;
            tmRemainingMs = tmTotalMs;
            syncBackgroundWatch();
            syncHostTitle();
            renderStage();
          });
          presets.appendChild(pb);
        }

        stepperEl = el('div', `aero-chrono-stepper${tmRunning ? ' is-hidden' : ''}`);
        const minInp = el('input', 'aero-chrono-step-inp');
        minInp.type = 'number'; minInp.min = '0'; minInp.max = '99';
        minInp.value = String(Math.floor(tmTotalMs / 60000)).padStart(2, '0');
        minInp.setAttribute('aria-label', 'Minutes');
        const secInp = el('input', 'aero-chrono-step-inp');
        secInp.type = 'number'; secInp.min = '0'; secInp.max = '59';
        secInp.value = String(Math.floor((tmTotalMs % 60000) / 1000)).padStart(2, '0');
        secInp.setAttribute('aria-label', 'Secondes');

        const commitDuration = () => {
          const m = Math.max(0, Math.min(99, parseInt(minInp.value, 10) || 0));
          const s = Math.max(0, Math.min(59, parseInt(secInp.value, 10) || 0));
          minInp.value = String(m).padStart(2, '0');
          secInp.value = String(s).padStart(2, '0');
          if (m === 0 && s === 0) return;
          stopAlarm();
          tmRunning = false;
          tmTotalMs = (m * 60 + s) * 1000;
          tmRemainingMs = tmTotalMs;
          syncBackgroundWatch();
          syncDataset();
          syncHostTitle();
          updateReadout();
        };

        const makeStepGroup = (inp, unit, deltaMax, step) => {
          const g = el('div', 'aero-chrono-step-group');
          const minus = el('button', 'aero-chrono-step-btn', '−');
          minus.type = 'button';
          minus.addEventListener('click', () => {
            inp.value = String(Math.max(0, (parseInt(inp.value, 10) || 0) - step));
            commitDuration();
          });
          const plus = el('button', 'aero-chrono-step-btn', '+');
          plus.type = 'button';
          plus.addEventListener('click', () => {
            inp.value = String(Math.min(deltaMax, (parseInt(inp.value, 10) || 0) + step));
            commitDuration();
          });
          inp.addEventListener('change', commitDuration);
          g.append(minus, inp, el('span', 'aero-chrono-step-unit', unit), plus);
          return g;
        };

        stepperEl.append(
          makeStepGroup(minInp, 'min', 99, 1),
          el('span', 'aero-chrono-step-sep'),
          makeStepGroup(secInp, 's', 59, 5)
        );

        content.append(dialWrap, ctrls, presets, stepperEl);
        stage.appendChild(content);
      } else {
        const selWrap = el('div', 'aero-chrono-selecteur aero-lg-verre');
        const selLens = el('div', 'aero-chrono-selecteur__lentille');
        selLens.setAttribute('aria-hidden', 'true');
        selWrap.appendChild(selLens);
        const phaseIdx = Math.max(0, POMO_PHASES.findIndex(([id]) => id === pomoPhase));
        POMO_PHASES.forEach(([id, label], i) => {
          const btn = el('button', `aero-chrono-selecteur__choix${i === phaseIdx ? ' is-active' : ''}`, label);
          btn.type = 'button';
          selWrap.appendChild(btn);
        });

        displayEl = el('div', 'aero-chrono-time is-ring', formatCountdown(pomoRemainingMs));
        metaEl = el('div', 'aero-chrono-meta', '');
        pomoDotsEl = el('div', 'aero-chrono-dots');
        const doneInCycle = pomoSessions % 4;
        for (let i = 0; i < 4; i++) {
          const d = el('i', i < doneInCycle ? 'is-done' : (i === doneInCycle && pomoPhase === 'focus' ? 'is-active' : ''));
          pomoDotsEl.appendChild(d);
        }
        inner.append(displayEl, metaEl, pomoDotsEl);
        dialWrap.append(svg, inner);

        const ctrls = buildControls({
          secondaryIcon: CHRONO_ICONS.skip,
          secondaryLabel: 'Phase suivante',
          secondaryDisabled: false,
          onSecondary: skipPomoPhase
        });

        content.append(selWrap, dialWrap, ctrls);
        stage.appendChild(content);

        if (window.AeroLiquidGlass?.mountSlidingLens) {
          pomoLensCtrl = window.AeroLiquidGlass.mountSlidingLens(selWrap, {
            itemSel: '.aero-chrono-selecteur__choix',
            lensSel: '.aero-chrono-selecteur__lentille',
            initialIndex: phaseIdx,
            onChoose: idx => {
              const nextId = POMO_PHASES[idx]?.[0];
              if (!nextId || nextId === pomoPhase) return;
              pomoRunning = false;
              pomoPhase = nextId;
              pomoTotalMs = pomoDurations[pomoPhase] * 60 * 1000;
              pomoRemainingMs = pomoTotalMs;
              syncBackgroundWatch();
              syncHostTitle();
              syncPomodoroView();
            }
          });
        }
      }

      liquidGlass.refresh();
      updateReadout();
    };

    const dockLensCtrl = window.AeroLiquidGlass?.mountSlidingLens
      ? window.AeroLiquidGlass.mountSlidingLens(dockRow, {
          itemSel: '.aero-chrono-dock__tab',
          lensSel: '.lentille',
          initialIndex: 0,
          onChoose: idx => {
            const next = MODES[idx]?.[0];
            if (!next || next === mode) return;
            mode = next;
            renderStage();
          }
        })
      : { setIndex() {}, destroy() {} };

    const onKey = e => {
      if (document.hidden || window.__aeroAppHidden || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'Escape' && tmRinging) {
        e.preventDefault();
        stopAlarm();
      } else if (e.code === 'Space') {
        if (tmRinging) {
          e.preventDefault();
          stopAlarm();
        } else if (!e.target || !e.target.closest('button')) {
          e.preventDefault();
          togglePrimary();
        }
      } else if (e.key.toLowerCase() === 'l' && mode === 'stopwatch') recordLap();
      else if (e.key.toLowerCase() === 'r') resetCurrent();
      else if (e.key === '1' || e.key === '2' || e.key === '3') {
        const idx = Number(e.key) - 1;
        dockLensCtrl.setIndex(idx, false);
      }
    };
    wrap.addEventListener('keydown', onKey);

    wrap._aeroChronoDebug = {
      startTimerMs: ms => {
        const dur = Math.max(20, Number(ms) || 150);
        stopAlarm();
        tmTotalMs = dur;
        tmRemainingMs = dur;
        tmEndAt = Date.now() + dur;
        tmRunning = true;
        syncBackgroundWatch();
        syncDataset();
        syncHostTitle();
        ensureLoop();
      },
      isRinging: () => tmRinging,
      isTimerRunning: () => tmRunning,
      stopAlarm: () => stopAlarm()
    };

    renderStage();
    return () => {
      stopLoop();
      clearBgWatch();
      stopAlarm();
      if (pomoChimeTimerId !== null) { clearTimeout(pomoChimeTimerId); pomoChimeTimerId = null; }
      if (testSoundTimerId !== null) { clearTimeout(testSoundTimerId); testSoundTimerId = null; }
      notifyHostTitle('Chrono');
      document.removeEventListener('visibilitychange', onChronoVisibility);
      window.removeEventListener('aero-visibility-change', onChronoVisibility);
      wrap.removeEventListener('keydown', onKey);
      if (pomoLensCtrl) { pomoLensCtrl.destroy(); pomoLensCtrl = null; }
      dockLensCtrl.destroy();
      liquidGlass.destroy();
    };
  }

  // =============================================
  // 2. STUDIO IMAGE (Authentic Jamal « verre noir » · 100% local)
  // =============================================
  const IMG_ICONS = {
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m21 15-4.6-4.6a1.5 1.5 0 0 0-2.1 0L6 18.7"/></svg>',
    export: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 19h14"/></svg>',
    crop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>',
    size: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
    transform: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>',
    adjust: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="11" cy="18" r="2" fill="currentColor"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    fit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V5a1 1 0 0 1 1-1h4"/><path d="M20 9V5a1 1 0 0 0-1-1h-4"/><path d="M4 15v4a1 1 0 0 0 1 1h4"/><path d="M20 15v4a1 1 0 0 1-1 1h-4"/></svg>',
    compare: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="12" y1="2" x2="12" y2="22"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/></svg>',
    reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    rotL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
    rotR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
    flipH: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="3" x2="12" y2="21"/><polyline points="8 7 3 12 8 17"/><polyline points="16 7 21 12 16 17"/></svg>',
    flipV: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="12" x2="21" y2="12"/><polyline points="7 8 12 3 17 8"/><polyline points="7 16 12 21 17 16"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
    paste: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>'
  };

  const IMG_RECENTS_KEY = 'aero.images.recents.v1';
  const IMG_MAX_RECENTS = 10;

  function isValidImageThumb(s) {
    return typeof s === 'string' && /^data:image\/(?:webp|png|jpeg);base64,/i.test(s) && s.length < 320000;
  }

  function loadImageRecents() {
    try {
      const raw = localStorage.getItem(IMG_RECENTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(r => r && typeof r === 'object' && typeof r.id === 'string' && r.id)
        .slice(0, IMG_MAX_RECENTS);
    } catch {
      return [];
    }
  }

  function saveImageRecents(list) {
    const trimmed = list.slice(0, IMG_MAX_RECENTS);
    for (let len = trimmed.length; len >= 0; len--) {
      try {
        localStorage.setItem(IMG_RECENTS_KEY, JSON.stringify(trimmed.slice(0, len)));
        return;
      } catch {}
    }
  }

  function recordImageRecent(entry) {
    if (!entry || !entry.id) return;
    const prev = loadImageRecents();
    const existing = prev.find(r => r.id === entry.id);
    const thumb = isValidImageThumb(entry.thumb)
      ? entry.thumb
      : (existing && isValidImageThumb(existing.thumb) ? existing.thumb : '');
    const merged = {
      id: entry.id,
      path: entry.path || existing?.path || '',
      name: entry.name || existing?.name || 'image.png',
      width: entry.width || existing?.width || 0,
      height: entry.height || existing?.height || 0,
      size: entry.size || existing?.size || 0,
      format: entry.format || existing?.format || 'image/webp',
      modified: Boolean(entry.modified || existing?.modified),
      edits: entry.edits || existing?.edits || null,
      thumb,
      updatedAt: Date.now()
    };
    const next = [merged, ...prev.filter(r => r.id !== entry.id)].slice(0, IMG_MAX_RECENTS);
    saveImageRecents(next);
  }

  function removeImageRecent(id) {
    const next = loadImageRecents().filter(r => r.id !== id);
    saveImageRecents(next);
  }

  function getImageFolderLabel(fullPath) {
    if (!fullPath) return 'Presse-papiers';
    const parts = String(fullPath).split(/[\\/]/).filter(Boolean);
    if (parts.length >= 2) return parts[parts.length - 2];
    return 'Fichier local';
  }

  function formatRelativeTimeFr(ts) {
    const diff = Math.max(0, Date.now() - (Number(ts) || 0));
    const min = Math.floor(diff / 60000);
    if (min < 1) return 'À l’instant';
    if (min < 60) return `Il y a ${min} min`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `Il y a ${hr} h`;
    const day = Math.floor(hr / 24);
    if (day < 7) return `Il y a ${day} j`;
    try { return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(new Date(ts)); }
    catch { return ''; }
  }

  function makeThumbnailDataUrl(sourceCanvas, maxEdge = 360) {
    try {
      const sw = sourceCanvas?.width || 0;
      const sh = sourceCanvas?.height || 0;
      if (!sw || !sh) return '';
      const scale = Math.min(1, maxEdge / Math.max(sw, sh));
      const tw = Math.max(1, Math.round(sw * scale));
      const th = Math.max(1, Math.round(sh * scale));
      const tc = document.createElement('canvas');
      tc.width = tw;
      tc.height = th;
      const tctx = tc.getContext('2d');
      if (!tctx) return '';
      tctx.imageSmoothingEnabled = true;
      tctx.imageSmoothingQuality = 'high';
      tctx.drawImage(sourceCanvas, 0, 0, tw, th);
      let url = tc.toDataURL('image/webp', 0.82);
      if (!isValidImageThumb(url)) url = tc.toDataURL('image/png');
      return isValidImageThumb(url) ? url : '';
    } catch {
      return '';
    }
  }

  const IMG_PRESETS = {
    original: { label: 'Original', brightness: 100, contrast: 100, saturate: 100, warmth: 0,   blur: 0, grayscale: 0,   sepia: 0 },
    vivid:    { label: 'Éclat',    brightness: 106, contrast: 114, saturate: 132, warmth: 6,   blur: 0, grayscale: 0,   sepia: 0 },
    bw:       { label: 'N&B',      brightness: 104, contrast: 118, saturate: 0,   warmth: 0,   blur: 0, grayscale: 100, sepia: 0 },
    cinema:   { label: 'Cinéma',   brightness: 98,  contrast: 122, saturate: 88,  warmth: 10,  blur: 0, grayscale: 0,   sepia: 18 },
    soft:     { label: 'Doux',     brightness: 108, contrast: 92,  saturate: 90,  warmth: 4,   blur: 0, grayscale: 0,   sepia: 8 },
    warm:     { label: 'Chaud',    brightness: 103, contrast: 106, saturate: 112, warmth: 32,  blur: 0, grayscale: 0,   sepia: 6 }
  };

  const CROP_RATIOS = [
    ['free', 'Libre', null],
    ['1:1', '1:1', 1],
    ['4:3', '4:3', 4 / 3],
    ['16:9', '16:9', 16 / 9],
    ['9:16', '9:16', 9 / 16]
  ];

  const IMG_FORMATS = [
    ['image/webp', 'WebP'],
    ['image/jpeg', 'JPEG'],
    ['image/png', 'PNG'],
    ['image/x-icon', 'ICO']
  ];

  function createDefaultImageEdits(w, h) {
    return {
      format: 'image/webp',
      quality: 0.85,
      targetW: Math.max(1, w | 0),
      targetH: Math.max(1, h | 0),
      lockAspect: true,
      crop: { x: 0, y: 0, w: 1, h: 1 },
      cropAspect: 'free',
      rotation: 0,
      straighten: 0,
      flipH: false,
      flipV: false,
      brightness: 100,
      contrast: 100,
      saturate: 100,
      warmth: 0,
      blur: 0,
      grayscale: 0,
      sepia: 0,
      preset: 'original'
    };
  }

  function cloneImageEdits(ed) {
    return { ...ed, crop: { ...ed.crop } };
  }

  function clampVal(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function mountImagesSurface(root) {
    root.innerHTML = '';
    root.classList.add('aero-trio-root');
    const wrap = el('div', 'aero-imgstudio');

    const fileInput = el('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.multiple = true;
    fileInput.className = 'aero-hidden-input';
    wrap.appendChild(fileInput);

    // State
    let items = []; // { id, name, file, url, img, origW, origH, origSize, edits, history, historyIdx }
    let activeIdx = -1;
    let activeTool = 'export';
    let trayCollapsed = false;
    let comparing = false;
    let draftCrop = { x: 0, y: 0, w: 1, h: 1 };
    let draftCropAspect = 'free';

    // Camera state
    let zoom = 1;
    let zoomMode = 'fit'; // 'fit' | 'manual'
    let panX = 0;
    let panY = 0;
    let panDrag = null;
    let cropDrag = null;

    // Async/rAF scheduling state
    let statsTimer = null;
    let sizeInputTimer = null;
    let recentTimer = null;
    let previewRaf = 0;
    let pendingRecomputeStats = false;
    let encodeSeq = 0;
    let alive = true;
    let syncingControls = false;

    const extForMime = mime => ({ 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/x-icon': 'ico' }[mime] || 'png');
    const getActiveItem = () => (activeIdx >= 0 && activeIdx < items.length ? items[activeIdx] : null);
    const getRotatedDims = (item, ed) => {
      const swap = Math.abs(ed.rotation) % 180 === 90;
      return { rotW: swap ? item.origH : item.origW, rotH: swap ? item.origW : item.origH };
    };
    const getCroppedBaseDims = (item, ed) => {
      const { rotW, rotH } = getRotatedDims(item, ed);
      return {
        baseW: Math.max(1, Math.round(rotW * ed.crop.w)),
        baseH: Math.max(1, Math.round(rotH * ed.crop.h))
      };
    };
    const getCanvasDims = (item, ed, { rawOriginal = false, ignoreCrop = false } = {}) => {
      if (rawOriginal) return { outW: item.origW, outH: item.origH };
      if (ignoreCrop) {
        const { rotW, rotH } = getRotatedDims(item, ed);
        return { outW: rotW, outH: rotH };
      }
      const { baseW, baseH } = getCroppedBaseDims(item, ed);
      let outW = Math.max(1, ed.targetW || baseW);
      let outH = Math.max(1, ed.targetH || baseH);
      if (ed.format === 'image/x-icon') {
        const s = Math.min(256, Math.max(16, Math.max(outW, outH)));
        outW = s;
        outH = s;
      }
      return { outW, outH };
    };

    const pushHistory = item => {
      if (!item) return;
      const snap = cloneImageEdits(item.edits);
      const prev = item.history[item.historyIdx];
      if (prev && JSON.stringify(prev) === JSON.stringify(snap)) return;
      item.history = item.history.slice(0, item.historyIdx + 1);
      item.history.push(snap);
      if (item.history.length > 30) {
        item.history.shift();
      }
      item.historyIdx = item.history.length - 1;
      item.modified = true;
      syncUndoBtn();
      scheduleRecentSnapshot(item);
    };

    // Drag-drop veil
    const dropVeil = el('div', 'aero-img-drop-veil', 'Déposer les images ici');

    // Home screen matching Lecteur PDF layout (header + recents grid + tactile dropzone)
    const emptyState = el('div', 'aero-img-empty');
    const homeInner = el('div', 'aero-img-home-inner');

    const homeHeader = el('header', 'aero-img-home-header');
    const homeHeading = el('div', 'aero-img-home-heading');
    const homeMark = el('div', 'aero-img-home-mark');
    homeMark.setAttribute('aria-hidden', 'true');
    homeMark.innerHTML = '<svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="3" width="30" height="30" rx="8" fill="#f5f5f7"/><circle cx="13" cy="13" r="3" fill="#0b0b0e"/><path d="M5.5 26.5 13 18.5l5.5 6 4-4.5 8 7.5a3 3 0 0 1-2.5 2.5H8a2.5 2.5 0 0 1-2.5-3.5Z" fill="#0b0b0e"/></svg>';
    const homeTitles = el('div', 'aero-img-home-titles');
    homeTitles.append(
      el('h1', 'aero-img-home-title', 'Studio Image'),
      el('p', 'aero-img-home-sub', 'Recadrage, retouche, conversion et compression 100 % locaux')
    );
    homeHeading.append(homeMark, homeTitles);

    const makeHomeBtn = (cls, iconHtml, labelTxt) => {
      const btn = el('button', cls);
      btn.type = 'button';
      const ic = el('span', 'aero-img-btn-icon');
      ic.setAttribute('aria-hidden', 'true');
      ic.innerHTML = iconHtml;
      btn.append(ic, el('span', '', labelTxt));
      return btn;
    };
    const homeToolbar = el('div', 'aero-img-home-toolbar');
    const homeImportBtn = makeHomeBtn('aero-img-primary-btn', IMG_ICONS.upload, 'Importer des images');
    homeImportBtn.addEventListener('click', () => fileInput.click());
    const homePasteBtn = makeHomeBtn('aero-img-secondary-btn', IMG_ICONS.paste, 'Coller');
    homeToolbar.append(homeImportBtn, homePasteBtn);
    homeHeader.append(homeHeading, homeToolbar);

    const recentsSection = el('section', 'aero-img-recents hidden');
    recentsSection.setAttribute('aria-label', 'Images récentes');
    const recentsHead = el('div', 'aero-img-recents-head');
    const recentsTitleWrap = el('div', 'aero-img-recents-title-wrap');
    const recentsLabel = el('span', 'aero-img-recents-label', 'Images récentes');
    const recentsCount = el('span', 'aero-img-recents-count', '0');
    recentsTitleWrap.append(recentsLabel, recentsCount);
    const recentsClearBtn = el('button', 'aero-img-recents-clear hidden', 'Tout effacer');
    recentsClearBtn.type = 'button';
    recentsClearBtn.addEventListener('click', () => {
      saveImageRecents([]);
      renderHomeRecents();
    });
    recentsHead.append(recentsTitleWrap, recentsClearBtn);
    const recentsGrid = el('div', 'aero-img-recents-grid');
    recentsSection.append(recentsHead, recentsGrid);

    const dropzone = el('div', 'aero-img-dropzone');
    dropzone.setAttribute('role', 'button');
    dropzone.tabIndex = 0;
    const dropzoneIcon = el('span', 'aero-img-dropzone-icon');
    dropzoneIcon.setAttribute('aria-hidden', 'true');
    dropzoneIcon.innerHTML = IMG_ICONS.image;
    const dropzoneText = el('div', 'aero-img-dropzone-text');
    const dropzoneTitle = el('span', 'aero-img-dropzone-title', 'Déposez vos images ici');
    const dropzoneHint = el('span', 'aero-img-dropzone-hint', 'PNG, JPG, WebP, ICO · ou cliquez pour parcourir');
    dropzoneText.append(dropzoneTitle, dropzoneHint);
    const dropzoneKbd = el('kbd', 'aero-img-kbd', 'Ctrl+V');
    dropzone.append(dropzoneIcon, dropzoneText, dropzoneKbd);
    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });

    homeInner.append(homeHeader, recentsSection, dropzone);
    emptyState.appendChild(homeInner);

    // Interactive full-bleed viewport + positioned stage
    const viewport = el('div', 'aero-img-viewport hidden');
    const stage = el('div', 'aero-img-stage');
    const frame = el('div', 'aero-img-frame');
    const previewCanvas = el('canvas', 'aero-img-canvas');
    const compareBadge = el('span', 'aero-img-compare-badge hidden', 'Original');

    // Interactive Crop Overlay inside frame
    const cropOverlay = el('div', 'aero-img-crop-overlay hidden');
    const cropBox = el('div', 'aero-img-crop-box');
    const cropGrid = el('div', 'aero-img-crop-grid');
    cropGrid.append(
      el('span', 'aero-img-crop-line aero-img-crop-line--v1'),
      el('span', 'aero-img-crop-line aero-img-crop-line--v2'),
      el('span', 'aero-img-crop-line aero-img-crop-line--h1'),
      el('span', 'aero-img-crop-line aero-img-crop-line--h2')
    );
    cropBox.appendChild(cropGrid);
    ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].forEach(dir => {
      const h = el('div', `aero-img-crop-handle is-${dir}`);
      h.dataset.handle = dir;
      cropBox.appendChild(h);
    });
    cropOverlay.appendChild(cropBox);

    frame.append(previewCanvas, cropOverlay, compareBadge);
    stage.appendChild(frame);
    viewport.appendChild(stage);

    // Floating transparent top bar
    const topbar = el('header', 'aero-img-topbar hidden');
    const topLeft = el('div', 'aero-img-topbar-left');
    const homeBackBtn = el('button', 'aero-img-home-back aero-img-rond aero-lg-verre verre-vivant');
    homeBackBtn.type = 'button';
    homeBackBtn.title = 'Accueil Studio Image';
    homeBackBtn.setAttribute('aria-label', 'Retour à l’accueil');
    homeBackBtn.innerHTML = IMG_ICONS.back;
    const metaPill = el('div', 'aero-img-meta aero-lg-verre');
    const metaName = el('span', 'aero-img-meta-name', '');
    const metaInfo = el('span', '', '');
    const metaDelta = el('span', 'aero-img-meta-delta', '');
    metaPill.append(metaName, metaInfo, metaDelta);
    const filmstrip = el('div', 'aero-img-filmstrip aero-lg-verre hidden');
    const addBtn = el('button', 'aero-img-rond aero-lg-verre verre-vivant');
    addBtn.type = 'button';
    addBtn.title = 'Ajouter des images';
    addBtn.setAttribute('aria-label', 'Ajouter des images');
    addBtn.innerHTML = IMG_ICONS.plus;
    addBtn.addEventListener('click', () => fileInput.click());
    topLeft.append(homeBackBtn, metaPill, filmstrip, addBtn);

    const topRight = el('div', 'aero-img-topbar-right');
    const undoBtn = el('button', 'aero-img-rond aero-lg-verre verre-vivant');
    undoBtn.type = 'button';
    undoBtn.title = 'Annuler (Ctrl+Z)';
    undoBtn.setAttribute('aria-label', 'Annuler');
    undoBtn.innerHTML = IMG_ICONS.undo;
    undoBtn.disabled = true;

    const compareBtn = el('button', 'aero-img-rond aero-lg-verre verre-vivant');
    compareBtn.type = 'button';
    compareBtn.title = 'Comparer (maintenir ou C)';
    compareBtn.setAttribute('aria-label', 'Comparer avec l’original');
    compareBtn.innerHTML = IMG_ICONS.compare;

    const resetBtn = el('button', 'aero-img-rond aero-lg-verre verre-vivant');
    resetBtn.type = 'button';
    resetBtn.title = 'Tout réinitialiser';
    resetBtn.setAttribute('aria-label', 'Tout réinitialiser');
    resetBtn.innerHTML = IMG_ICONS.reset;

    const copyBtn = el('button', 'aero-img-rond aero-lg-verre verre-vivant');
    copyBtn.type = 'button';
    copyBtn.title = 'Copier l’image';
    copyBtn.setAttribute('aria-label', 'Copier l’image');
    copyBtn.innerHTML = IMG_ICONS.copy;
    copyBtn.disabled = true;

    const exportBtn = el('button', 'aero-img-export-btn verre-vivant', 'Exporter');
    exportBtn.type = 'button';
    exportBtn.disabled = true;
    topRight.append(undoBtn, compareBtn, resetBtn, copyBtn, exportBtn);
    topbar.append(topLeft, topRight);

    // Floating Jamal Glass Zoom Bar
    const zoomBar = el('div', 'aero-img-zoombar aero-lg-verre hidden');
    const zoomOutBtn = el('button', 'aero-img-zoom-btn', '');
    zoomOutBtn.type = 'button';
    zoomOutBtn.title = 'Dézoomer';
    zoomOutBtn.setAttribute('aria-label', 'Dézoomer');
    zoomOutBtn.innerHTML = IMG_ICONS.minus;

    const zoomValBtn = el('button', 'aero-img-zoom-val', '100 %');
    zoomValBtn.type = 'button';
    zoomValBtn.title = 'Basculer Ajuster / 100 %';
    zoomValBtn.setAttribute('aria-label', 'Niveau de zoom');

    const zoomInBtn = el('button', 'aero-img-zoom-btn', '');
    zoomInBtn.type = 'button';
    zoomInBtn.title = 'Zoomer';
    zoomInBtn.setAttribute('aria-label', 'Zoomer');
    zoomInBtn.innerHTML = IMG_ICONS.plus;

    const zoomFitBtn = el('button', 'aero-img-zoom-btn', '');
    zoomFitBtn.type = 'button';
    zoomFitBtn.title = 'Ajuster à la fenêtre (0)';
    zoomFitBtn.setAttribute('aria-label', 'Ajuster à la fenêtre');
    zoomFitBtn.innerHTML = IMG_ICONS.fit;

    zoomBar.append(zoomOutBtn, zoomValBtn, zoomInBtn, zoomFitBtn);

    // Floating contextual tool tray above dock
    const tray = el('div', 'aero-img-tray');
    const trayCard = el('div', 'aero-img-tray-card');
    tray.appendChild(trayCard);

    const makeSlider = (label, min, max, step, value, formatVal, onInput, onCommit) => {
      const row = el('div', 'aero-img-slider-row');
      const lbl = el('span', 'aero-img-slider-label', label);
      const inp = el('input', 'aero-img-slider');
      inp.type = 'range';
      inp.min = String(min);
      inp.max = String(max);
      inp.step = String(step);
      inp.value = String(value);
      const val = el('span', 'aero-img-slider-val', formatVal(value));
      inp.addEventListener('input', () => {
        if (syncingControls) return;
        const v = Number(inp.value);
        val.textContent = formatVal(v);
        onInput(v);
      });
      if (onCommit) {
        inp.addEventListener('change', () => {
          if (syncingControls) return;
          onCommit(Number(inp.value));
        });
      }
      row.append(lbl, inp, val);
      return {
        row,
        inp,
        val,
        set(nextV) {
          inp.value = String(nextV);
          val.textContent = formatVal(nextV);
        }
      };
    };

    // Pane 1: EXPORT
    const paneExport = el('div', 'aero-img-pane');
    paneExport.dataset.imgPane = 'export';
    const fmtWrap = el('div', 'aero-img-selecteur aero-lg-verre');
    const fmtLens = el('div', 'aero-img-selecteur__lentille');
    fmtLens.setAttribute('aria-hidden', 'true');
    fmtWrap.appendChild(fmtLens);
    IMG_FORMATS.forEach(([mime, label], i) => {
      const b = el('button', `aero-img-selecteur__choix${i === 0 ? ' is-active' : ''}`, label);
      b.type = 'button';
      b.dataset.imgFormat = mime;
      fmtWrap.appendChild(b);
    });
    const qualitySlider = makeSlider(
      'Qualité', 10, 100, 1, 85,
      v => {
        const curFmt = getActiveItem()?.edits.format || 'image/webp';
        return (curFmt === 'image/png' || curFmt === 'image/x-icon') ? 'Sans perte' : `${Math.round(v)} %`;
      },
      v => {
        const item = getActiveItem();
        if (!item) return;
        item.edits.quality = v / 100;
        scheduleBlobStats();
      },
      () => {
        const item = getActiveItem();
        if (item) pushHistory(item);
      }
    );
    paneExport.append(fmtWrap, qualitySlider.row);

    // Pane 2: CROP
    const paneCrop = el('div', 'aero-img-pane hidden');
    paneCrop.dataset.imgPane = 'crop';
    const cropRow = el('div', 'aero-img-row');
    const cropRatiosWrap = el('div', 'aero-img-pills-row');
    const cropRatioBtns = {};
    CROP_RATIOS.forEach(([id, label, ratio]) => {
      const b = el('button', `aero-img-chip aero-lg-verre verre-vivant${id === 'free' ? ' is-active' : ''}`, label);
      b.type = 'button';
      b.dataset.cropRatio = id;
      b.addEventListener('click', () => {
        const item = getActiveItem();
        if (!item) return;
        draftCropAspect = id;
        syncCropRatioBtns();
        if (ratio) {
          const { rotW, rotH } = getRotatedDims(item, item.edits);
          const imgRatio = rotW / rotH;
          let w = 1;
          let h = 1;
          if (imgRatio > ratio) {
            w = ratio / imgRatio;
            h = 1;
          } else {
            w = 1;
            h = imgRatio / ratio;
          }
          draftCrop = {
            x: (1 - w) / 2,
            y: (1 - h) / 2,
            w,
            h
          };
          renderCropOverlay();
        }
      });
      cropRatioBtns[id] = b;
      cropRatiosWrap.appendChild(b);
    });
    const cropActions = el('div', 'aero-img-crop-actions');
    const cropResetBtn = el('button', 'aero-img-chip aero-lg-verre verre-vivant', 'Réinitialiser');
    cropResetBtn.type = 'button';
    cropResetBtn.addEventListener('click', () => {
      draftCrop = { x: 0, y: 0, w: 1, h: 1 };
      draftCropAspect = 'free';
      syncCropRatioBtns();
      renderCropOverlay();
    });
    const cropApplyBtn = el('button', 'aero-img-chip-primary verre-vivant', 'Appliquer');
    cropApplyBtn.type = 'button';
    cropActions.append(cropResetBtn, cropApplyBtn);
    cropRow.append(cropRatiosWrap, cropActions);
    paneCrop.appendChild(cropRow);

    // Pane 3: SIZE
    const paneSize = el('div', 'aero-img-pane hidden');
    paneSize.dataset.imgPane = 'size';
    const sizeTopRow = el('div', 'aero-img-row');
    const dimCapsule = el('div', 'aero-img-dim-capsule');
    const wInp = el('input', 'aero-img-dim-inp');
    wInp.type = 'number'; wInp.min = '1'; wInp.max = '8000'; wInp.placeholder = 'L';
    wInp.setAttribute('aria-label', 'Largeur');
    const hInp = el('input', 'aero-img-dim-inp');
    hInp.type = 'number'; hInp.min = '1'; hInp.max = '8000'; hInp.placeholder = 'H';
    hInp.setAttribute('aria-label', 'Hauteur');
    dimCapsule.append(wInp, el('span', 'aero-img-dim-sep', '×'), hInp);

    const switchLabel = el('div', 'aero-img-switch-wrap');
    const lockSwitch = el('button', 'aero-img-switch');
    lockSwitch.type = 'button';
    lockSwitch.setAttribute('role', 'switch');
    lockSwitch.setAttribute('aria-checked', 'true');
    lockSwitch.setAttribute('aria-label', 'Ratio lié');
    const toggleLock = () => {
      const item = getActiveItem();
      if (!item) return;
      item.edits.lockAspect = !item.edits.lockAspect;
      lockSwitch.setAttribute('aria-checked', String(item.edits.lockAspect));
    };
    lockSwitch.addEventListener('click', toggleLock);
    switchLabel.append(el('span', '', 'Ratio lié'), lockSwitch);
    switchLabel.addEventListener('click', e => { if (e.target !== lockSwitch) toggleLock(); });
    sizeTopRow.append(dimCapsule, switchLabel);

    const scaleRow = el('div', 'aero-img-pills-row');
    for (const pct of [100, 75, 50, 25]) {
      const sb = el('button', 'aero-img-chip aero-lg-verre verre-vivant', `${pct} %`);
      sb.type = 'button';
      sb.dataset.imgScale = String(pct);
      sb.addEventListener('click', () => {
        const item = getActiveItem();
        if (!item) return;
        const { baseW, baseH } = getCroppedBaseDims(item, item.edits);
        item.edits.targetW = Math.max(1, Math.round(baseW * (pct / 100)));
        item.edits.targetH = Math.max(1, Math.round(baseH * (pct / 100)));
        wInp.value = String(item.edits.targetW);
        hInp.value = String(item.edits.targetH);
        pushHistory(item);
        if (zoomMode === 'fit') fitToViewport(item);
        renderPreview(true);
      });
      scaleRow.appendChild(sb);
    }
    const sqBtn = el('button', 'aero-img-chip aero-lg-verre verre-vivant', '1:1 Carré');
    sqBtn.type = 'button';
    sqBtn.addEventListener('click', () => {
      const item = getActiveItem();
      if (!item) return;
      const { rotW, rotH } = getRotatedDims(item, item.edits);
      const sidePx = Math.min(rotW, rotH);
      const cw = sidePx / rotW;
      const ch = sidePx / rotH;
      item.edits.crop = { x: (1 - cw) / 2, y: (1 - ch) / 2, w: cw, h: ch };
      item.edits.cropAspect = '1:1';
      item.edits.targetW = sidePx;
      item.edits.targetH = sidePx;
      draftCrop = { ...item.edits.crop };
      draftCropAspect = '1:1';
      wInp.value = String(sidePx);
      hInp.value = String(sidePx);
      pushHistory(item);
      if (zoomMode === 'fit') fitToViewport(item);
      renderPreview(true);
    });
    scaleRow.appendChild(sqBtn);

    const applyDimInput = (axis, commit = false) => {
      const item = getActiveItem();
      if (!item) return;
      const raw = parseInt(axis === 'w' ? wInp.value : hInp.value, 10);
      if (!Number.isFinite(raw) || raw < 1) return;
      const clamped = Math.min(8000, raw);
      const { baseW, baseH } = getCroppedBaseDims(item, item.edits);
      if (axis === 'w') {
        item.edits.targetW = clamped;
        if (item.edits.lockAspect) {
          item.edits.targetH = Math.max(1, Math.min(8000, Math.round((clamped / baseW) * baseH)));
          hInp.value = String(item.edits.targetH);
        }
        if (commit) wInp.value = String(clamped);
      } else {
        item.edits.targetH = clamped;
        if (item.edits.lockAspect) {
          item.edits.targetW = Math.max(1, Math.min(8000, Math.round((clamped / baseH) * baseW)));
          wInp.value = String(item.edits.targetW);
        }
        if (commit) hInp.value = String(clamped);
      }
      if (commit) pushHistory(item);
      if (zoomMode === 'fit') fitToViewport(item);
      renderPreview(true);
    };
    const scheduleDimInput = axis => {
      if (sizeInputTimer) clearTimeout(sizeInputTimer);
      sizeInputTimer = setTimeout(() => applyDimInput(axis, false), 120);
    };
    wInp.addEventListener('input', () => scheduleDimInput('w'));
    hInp.addEventListener('input', () => scheduleDimInput('h'));
    wInp.addEventListener('change', () => { if (sizeInputTimer) clearTimeout(sizeInputTimer); applyDimInput('w', true); });
    hInp.addEventListener('change', () => { if (sizeInputTimer) clearTimeout(sizeInputTimer); applyDimInput('h', true); });
    paneSize.append(sizeTopRow, scaleRow);

    // Pane 4: TRANSFORM
    const paneTransform = el('div', 'aero-img-pane hidden');
    paneTransform.dataset.imgPane = 'transform';
    const trRow = el('div', 'aero-img-pills-row');
    const mkTrBtn = (icon, label, attr, fn) => {
      const b = el('button', 'aero-img-chip aero-lg-verre verre-vivant');
      b.type = 'button';
      if (attr) b.dataset.imgTransform = attr;
      b.innerHTML = `${icon}<span>${label}</span>`;
      b.addEventListener('click', () => {
        const item = getActiveItem();
        if (!item) return;
        fn(item, b);
        pushHistory(item);
        if (zoomMode === 'fit') fitToViewport(item);
        renderPreview(true);
      });
      trRow.appendChild(b);
      return b;
    };
    let fhBtn = null;
    let fvBtn = null;
    mkTrBtn(IMG_ICONS.rotL, '−90°', 'rot-l', item => {
      const ed = item.edits;
      ed.rotation = (ed.rotation - 90 + 360) % 360;
      const prevFh = ed.flipH;
      ed.flipH = ed.flipV;
      ed.flipV = prevFh;
      fhBtn?.classList.toggle('is-active', ed.flipH);
      fvBtn?.classList.toggle('is-active', ed.flipV);
      const c = ed.crop;
      ed.crop = { x: c.y, y: clampVal(1 - (c.x + c.w), 0, 1), w: c.h, h: c.w };
      draftCrop = { ...ed.crop };
      const tmp = ed.targetW;
      ed.targetW = ed.targetH;
      ed.targetH = tmp;
      wInp.value = String(ed.targetW);
      hInp.value = String(ed.targetH);
    });
    mkTrBtn(IMG_ICONS.rotR, '+90°', 'rot-r', item => {
      const ed = item.edits;
      ed.rotation = (ed.rotation + 90) % 360;
      const prevFh = ed.flipH;
      ed.flipH = ed.flipV;
      ed.flipV = prevFh;
      fhBtn?.classList.toggle('is-active', ed.flipH);
      fvBtn?.classList.toggle('is-active', ed.flipV);
      const c = ed.crop;
      ed.crop = { x: clampVal(1 - (c.y + c.h), 0, 1), y: c.x, w: c.h, h: c.w };
      draftCrop = { ...ed.crop };
      const tmp = ed.targetW;
      ed.targetW = ed.targetH;
      ed.targetH = tmp;
      wInp.value = String(ed.targetW);
      hInp.value = String(ed.targetH);
    });
    fhBtn = mkTrBtn(IMG_ICONS.flipH, 'Miroir H', 'flip-h', (item, b) => {
      item.edits.flipH = !item.edits.flipH;
      const c = item.edits.crop;
      item.edits.crop = { x: clampVal(1 - (c.x + c.w), 0, 1), y: c.y, w: c.w, h: c.h };
      draftCrop = { ...item.edits.crop };
      b.classList.toggle('is-active', item.edits.flipH);
    });
    fvBtn = mkTrBtn(IMG_ICONS.flipV, 'Miroir V', 'flip-v', (item, b) => {
      item.edits.flipV = !item.edits.flipV;
      const c = item.edits.crop;
      item.edits.crop = { x: c.x, y: clampVal(1 - (c.y + c.h), 0, 1), w: c.w, h: c.h };
      draftCrop = { ...item.edits.crop };
      b.classList.toggle('is-active', item.edits.flipV);
    });

    const strSlider = makeSlider(
      'Redresser', -45, 45, 0.5, 0,
      v => `${v > 0 ? '+' : ''}${v.toFixed(1).replace(/\.0$/, '')}°`,
      v => {
        const item = getActiveItem();
        if (!item) return;
        item.edits.straighten = v;
        schedulePreviewRender(false);
      },
      () => {
        const item = getActiveItem();
        if (!item) return;
        pushHistory(item);
        scheduleBlobStats();
      }
    );
    paneTransform.append(trRow, strSlider.row);

    // Pane 5: ADJUST
    const paneAdjust = el('div', 'aero-img-pane hidden');
    paneAdjust.dataset.imgPane = 'adjust';
    const presetRow = el('div', 'aero-img-pills-row');
    const presetBtns = {};

    const syncPresetBtns = () => {
      const p = getActiveItem()?.edits.preset || 'original';
      Object.entries(presetBtns).forEach(([k, b]) => b.classList.toggle('is-active', k === p));
    };
    const commitAdjSlider = () => {
      const item = getActiveItem();
      if (!item) return;
      pushHistory(item);
      scheduleBlobStats();
    };
    const briSlider = makeSlider('Lumière', 30, 180, 1, 100, v => `${v} %`, v => {
      const item = getActiveItem(); if (!item) return;
      item.edits.brightness = v; item.edits.preset = ''; syncPresetBtns(); schedulePreviewRender(false);
    }, commitAdjSlider);
    const conSlider = makeSlider('Contraste', 30, 180, 1, 100, v => `${v} %`, v => {
      const item = getActiveItem(); if (!item) return;
      item.edits.contrast = v; item.edits.preset = ''; syncPresetBtns(); schedulePreviewRender(false);
    }, commitAdjSlider);
    const satSlider = makeSlider('Saturation', 0, 200, 1, 100, v => `${v} %`, v => {
      const item = getActiveItem(); if (!item) return;
      item.edits.saturate = v; item.edits.preset = ''; syncPresetBtns(); schedulePreviewRender(false);
    }, commitAdjSlider);
    const wrmSlider = makeSlider('Chaleur', -50, 50, 1, 0, v => `${v > 0 ? '+' : ''}${v}`, v => {
      const item = getActiveItem(); if (!item) return;
      item.edits.warmth = v; item.edits.preset = ''; syncPresetBtns(); schedulePreviewRender(false);
    }, commitAdjSlider);
    const bluSlider = makeSlider('Flou', 0, 16, 0.5, 0, v => `${String(v).replace('.', ',')} px`, v => {
      const item = getActiveItem(); if (!item) return;
      item.edits.blur = v; item.edits.preset = ''; syncPresetBtns(); schedulePreviewRender(false);
    }, commitAdjSlider);

    Object.entries(IMG_PRESETS).forEach(([key, p]) => {
      const b = el('button', `aero-img-chip aero-lg-verre verre-vivant${key === 'original' ? ' is-active' : ''}`, p.label);
      b.type = 'button';
      b.dataset.imgPreset = key;
      b.addEventListener('click', () => {
        const item = getActiveItem();
        if (!item) return;
        const ed = item.edits;
        ed.preset = key;
        ed.brightness = p.brightness;
        ed.contrast = p.contrast;
        ed.saturate = p.saturate;
        ed.warmth = p.warmth;
        ed.blur = p.blur;
        ed.grayscale = p.grayscale;
        ed.sepia = p.sepia;
        syncingControls = true;
        briSlider.set(ed.brightness);
        conSlider.set(ed.contrast);
        satSlider.set(ed.saturate);
        wrmSlider.set(ed.warmth);
        bluSlider.set(ed.blur);
        syncingControls = false;
        syncPresetBtns();
        pushHistory(item);
        renderPreview(true);
      });
      presetBtns[key] = b;
      presetRow.appendChild(b);
    });

    const slidersGrid = el('div', 'aero-img-sliders-grid');
    slidersGrid.append(briSlider.row, conSlider.row, satSlider.row, wrmSlider.row, bluSlider.row);
    paneAdjust.append(presetRow, slidersGrid);

    const panes = { export: paneExport, crop: paneCrop, size: paneSize, transform: paneTransform, adjust: paneAdjust };
    trayCard.append(paneExport, paneCrop, paneSize, paneTransform, paneAdjust);

    // 5-Tool Authentic Jamal Floating Bottom Glass Dock
    const TOOLS = [
      ['export', 'Exporter'],
      ['crop', 'Recadrer'],
      ['size', 'Taille'],
      ['transform', 'Pivoter'],
      ['adjust', 'Réglages']
    ];
    const dock = el('nav', 'aero-img-dock');
    dock.setAttribute('aria-label', 'Outils Studio Image');
    const dockRow = el('div', 'aero-img-dock__onglets aero-lg-dock verre-vivant');
    const dockLens = el('div', 'lentille');
    dockLens.setAttribute('aria-hidden', 'true');
    dockRow.appendChild(dockLens);
    TOOLS.forEach(([id, label], i) => {
      const tab = el('button', `aero-img-dock__tab${i === 0 ? ' is-active' : ''}`);
      tab.type = 'button';
      tab.dataset.imgTool = id;
      tab.innerHTML = `${IMG_ICONS[id]}<span>${label}</span>`;
      dockRow.appendChild(tab);
    });
    dock.appendChild(dockRow);

    wrap.append(dropVeil, emptyState, viewport, topbar, zoomBar, tray, dock);
    root.appendChild(wrap);

    const liquidGlass = window.AeroLiquidGlass?.mountLiquidGlass
      ? window.AeroLiquidGlass.mountLiquidGlass(wrap)
      : { refresh() {}, destroy() {} };

    const syncUndoBtn = () => {
      const item = getActiveItem();
      undoBtn.disabled = !item || item.historyIdx <= 0;
    };
    const syncCropRatioBtns = () => {
      Object.entries(cropRatioBtns).forEach(([id, b]) => b.classList.toggle('is-active', id === draftCropAspect));
    };

    const getSafeRect = () => {
      const vw = viewport.clientWidth || wrap.clientWidth || 800;
      const vh = viewport.clientHeight || wrap.clientHeight || 600;
      const topInset = 72;
      const trayH = trayCollapsed ? 0 : (tray.offsetHeight || 124);
      const bottomInset = trayCollapsed ? 104 : (trayH + 112);
      const sideInset = 32;
      const safeW = Math.max(120, vw - sideInset * 2);
      const safeH = Math.max(120, vh - topInset - bottomInset);
      return { vw, vh, topInset, safeW, safeH };
    };

    const applyCamera = () => {
      const item = getActiveItem();
      if (!item) return;
      const ignoreCrop = activeTool === 'crop' && !comparing;
      const { outW, outH } = getCanvasDims(item, item.edits, { rawOriginal: comparing, ignoreCrop });
      const { vw, vh, topInset, safeH } = getSafeRect();
      const frameW = Math.max(1, Math.round(outW * zoom));
      const frameH = Math.max(1, Math.round(outH * zoom));
      frame.style.width = `${frameW}px`;
      frame.style.height = `${frameH}px`;
      const baseCx = vw / 2;
      const baseCy = topInset + safeH / 2;
      const bottomLimit = Math.max(topInset + 80, vh - 88);
      const keepX = Math.min(96, Math.max(20, frameW * 0.3), Math.max(20, vw / 2 - 12));
      const keepY = Math.min(96, Math.max(20, frameH * 0.3), Math.max(20, (bottomLimit - topInset) / 2 - 12));
      panX = clampVal(panX, keepX - baseCx - frameW / 2, vw - keepX - baseCx + frameW / 2);
      panY = clampVal(panY, topInset + keepY - baseCy - frameH / 2, bottomLimit - keepY - baseCy + frameH / 2);
      const cx = baseCx + panX;
      const cy = baseCy + panY;
      stage.style.transform = `translate3d(${Math.round(cx - frameW / 2)}px, ${Math.round(cy - frameH / 2)}px, 0)`;
      zoomValBtn.textContent = `${Math.round(zoom * 100)} %`;
    };

    const fitToViewport = (item = getActiveItem()) => {
      if (!item) return;
      const ignoreCrop = activeTool === 'crop' && !comparing;
      const { outW, outH } = getCanvasDims(item, item.edits, { rawOriginal: comparing, ignoreCrop });
      const { safeW, safeH } = getSafeRect();
      const rawFit = Math.min(safeW / Math.max(1, outW), safeH / Math.max(1, outH));
      const maxAuto = (outW < 256 && outH < 256) ? 4 : 1;
      zoom = clampVal(Math.min(rawFit, maxAuto), 0.05, 12);
      zoomMode = 'fit';
      panX = 0;
      panY = 0;
      applyCamera();
    };

    const zoomAtPoint = (nextZoom, clientX, clientY) => {
      const item = getActiveItem();
      if (!item) return;
      const clamped = clampVal(nextZoom, 0.05, 12);
      const oldZoom = zoom;
      if (Math.abs(clamped - oldZoom) < 0.0001) return;
      const rect = viewport.getBoundingClientRect();
      const { vw, topInset, safeH } = getSafeRect();
      const baseCx = vw / 2;
      const baseCy = topInset + safeH / 2;
      const px = typeof clientX === 'number' ? (clientX - rect.left) : baseCx;
      const py = typeof clientY === 'number' ? (clientY - rect.top) : baseCy;
      const ratio = clamped / oldZoom;
      panX = px - baseCx - (px - baseCx - panX) * ratio;
      panY = py - baseCy - (py - baseCy - panY) * ratio;
      zoom = clamped;
      zoomMode = 'manual';
      applyCamera();
    };

    const renderCropOverlay = () => {
      const show = Boolean(getActiveItem() && activeTool === 'crop' && !comparing);
      cropOverlay.classList.toggle('hidden', !show);
      if (!show) return;
      cropBox.style.left = `${(draftCrop.x * 100).toFixed(3)}%`;
      cropBox.style.top = `${(draftCrop.y * 100).toFixed(3)}%`;
      cropBox.style.width = `${(draftCrop.w * 100).toFixed(3)}%`;
      cropBox.style.height = `${(draftCrop.h * 100).toFixed(3)}%`;
    };

    const buildFilterCss = ed => {
      const parts = [];
      if (ed.brightness !== 100) parts.push(`brightness(${ed.brightness}%)`);
      if (ed.contrast !== 100) parts.push(`contrast(${ed.contrast}%)`);
      if (ed.saturate !== 100) parts.push(`saturate(${ed.saturate}%)`);
      if (ed.grayscale > 0) parts.push(`grayscale(${ed.grayscale}%)`);
      let sepiaVal = ed.sepia || 0;
      if (ed.warmth > 0) {
        sepiaVal = Math.min(100, sepiaVal + Math.round(ed.warmth * 0.9));
        parts.push(`saturate(${Math.round(100 + ed.warmth * 0.45)}%)`);
      } else if (ed.warmth < 0) {
        parts.push(`hue-rotate(${Math.round(ed.warmth * 0.55)}deg)`);
        parts.push(`saturate(${Math.max(0, Math.round(100 - ed.warmth * 0.25))}%)`);
      }
      if (sepiaVal > 0) parts.push(`sepia(${sepiaVal}%)`);
      if (ed.blur > 0) parts.push(`blur(${ed.blur}px)`);
      return parts.length ? parts.join(' ') : 'none';
    };

    const drawToCanvas = (canvas, item, { rawOriginal = false, ignoreCrop = false, w, h } = {}) => {
      const ed = item.edits;
      const { rotW, rotH } = getRotatedDims(item, ed);
      const dims = getCanvasDims(item, ed, { rawOriginal, ignoreCrop });
      const outW = w || dims.outW;
      const outH = h || dims.outH;
      if (canvas.width !== outW) canvas.width = outW;
      if (canvas.height !== outH) canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return { width: outW, height: outH };
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, outW, outH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (rawOriginal) {
        ctx.filter = 'none';
        ctx.drawImage(item.img, 0, 0, outW, outH);
        return { width: outW, height: outH };
      }

      if (ed.format === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outW, outH);
      }

      const cx = ignoreCrop ? 0 : ed.crop.x * rotW;
      const cy = ignoreCrop ? 0 : ed.crop.y * rotH;
      const cw = ignoreCrop ? rotW : Math.max(1, ed.crop.w * rotW);
      const ch = ignoreCrop ? rotH : Math.max(1, ed.crop.h * rotH);

      ctx.save();
      ctx.filter = buildFilterCss(ed);
      if (ed.format === 'image/x-icon' && !ignoreCrop && Math.abs(cw - ch) > 0.5) {
        const fit = Math.min(outW / cw, outH / ch);
        ctx.translate((outW - cw * fit) / 2, (outH - ch * fit) / 2);
        ctx.scale(fit, fit);
      } else {
        ctx.scale(outW / cw, outH / ch);
      }
      ctx.translate(rotW / 2 - cx, rotH / 2 - cy);
      ctx.scale(ed.flipH ? -1 : 1, ed.flipV ? -1 : 1);
      const totalDeg = ed.rotation + ed.straighten;
      ctx.rotate((totalDeg * Math.PI) / 180);
      const coverScale = ed.straighten !== 0
        ? 1 + Math.abs(Math.sin((ed.straighten * Math.PI) / 180)) * 0.45
        : 1;
      ctx.drawImage(
        item.img,
        (-item.origW * coverScale) / 2,
        (-item.origH * coverScale) / 2,
        item.origW * coverScale,
        item.origH * coverScale
      );
      ctx.restore();
      return { width: outW, height: outH };
    };

    const encodeItemToBlob = (item, overrideMime = null) => new Promise(resolve => {
      const c = document.createElement('canvas');
      const mime = overrideMime || item.edits.format;
      const ed = overrideMime ? { ...item.edits, format: overrideMime } : item.edits;
      const tmpItem = overrideMime ? { ...item, edits: ed } : item;
      const { outW, outH } = getCanvasDims(tmpItem, ed, { rawOriginal: false, ignoreCrop: false });
      drawToCanvas(c, tmpItem, { rawOriginal: false, ignoreCrop: false, w: outW, h: outH });
      const encMime = mime === 'image/x-icon' ? 'image/png' : mime;
      c.toBlob(async blob => {
        if (!blob) return resolve(null);
        if (mime === 'image/x-icon') {
          const buf = new Uint8Array(await blob.arrayBuffer());
          const icoBytes = buildIcoFromSinglePng(buf, outW);
          resolve({ blob: new Blob([icoBytes], { type: 'image/x-icon' }), width: outW, height: outH });
          return;
        }
        resolve({ blob, width: outW, height: outH });
      }, encMime, (mime === 'image/png' || mime === 'image/x-icon') ? undefined : ed.quality);
    });

    const scheduleBlobStats = () => {
      if (statsTimer) clearTimeout(statsTimer);
      statsTimer = setTimeout(async () => {
        const item = getActiveItem();
        if (!item || !alive) return;
        const seq = ++encodeSeq;
        const res = await encodeItemToBlob(item);
        if (!alive || seq !== encodeSeq || !res) return;
        const diffPct = item.origSize > 0 ? Math.round(((res.blob.size - item.origSize) / item.origSize) * 100) : 0;
        const diffTxt = diffPct === 0 ? '0 %' : `${diffPct > 0 ? '+' : ''}${diffPct} %`;
        metaName.textContent = item.name;
        metaInfo.textContent = `${res.width} × ${res.height} · ${formatBytesCompact(res.blob.size)}`;
        metaDelta.textContent = `(${diffTxt})`;
        metaDelta.classList.toggle('is-smaller', diffPct < 0);
      }, 140);
    };

    const renderPreview = (recomputeStats = true) => {
      const item = getActiveItem();
      if (!item) {
        emptyState.classList.remove('hidden');
        viewport.classList.add('hidden');
        topbar.classList.add('hidden');
        zoomBar.classList.add('hidden');
        exportBtn.disabled = true;
        copyBtn.disabled = true;
        undoBtn.disabled = true;
        return;
      }
      emptyState.classList.add('hidden');
      viewport.classList.remove('hidden');
      topbar.classList.remove('hidden');
      zoomBar.classList.remove('hidden');
      exportBtn.disabled = false;
      copyBtn.disabled = false;
      exportBtn.textContent = items.length > 1 ? `Exporter (${items.length})` : 'Exporter';
      compareBadge.classList.toggle('hidden', !comparing);
      compareBtn.classList.toggle('is-active', comparing);
      syncUndoBtn();

      const ignoreCrop = activeTool === 'crop' && !comparing;
      const { width, height } = drawToCanvas(previewCanvas, item, { rawOriginal: comparing, ignoreCrop });
      if (!metaName.textContent) metaName.textContent = item.name;
      if (!metaInfo.textContent) metaInfo.textContent = `${width} × ${height}`;
      applyCamera();
      renderCropOverlay();
      if (!comparing && recomputeStats) scheduleBlobStats();
    };

    const schedulePreviewRender = (recomputeStats = false) => {
      if (recomputeStats) pendingRecomputeStats = true;
      if (previewRaf) return;
      previewRaf = requestAnimationFrame(() => {
        previewRaf = 0;
        const doStats = pendingRecomputeStats;
        pendingRecomputeStats = false;
        renderPreview(doStats);
      });
    };

    const syncControlsFromEdits = () => {
      const item = getActiveItem();
      if (!item) return;
      const ed = item.edits;
      syncingControls = true;
      const fmtIdx = Math.max(0, IMG_FORMATS.findIndex(([m]) => m === ed.format));
      fmtLensCtrl.setIndex(fmtIdx, true);
      const lossless = ed.format === 'image/png' || ed.format === 'image/x-icon';
      qualitySlider.inp.disabled = lossless;
      qualitySlider.set(Math.round(ed.quality * 100));
      qualitySlider.val.textContent = lossless ? 'Sans perte' : `${Math.round(ed.quality * 100)} %`;
      wInp.value = String(ed.targetW);
      hInp.value = String(ed.targetH);
      lockSwitch.setAttribute('aria-checked', String(ed.lockAspect));
      fhBtn.classList.toggle('is-active', ed.flipH);
      fvBtn.classList.toggle('is-active', ed.flipV);
      strSlider.set(ed.straighten);
      briSlider.set(ed.brightness);
      conSlider.set(ed.contrast);
      satSlider.set(ed.saturate);
      wrmSlider.set(ed.warmth);
      bluSlider.set(ed.blur);
      draftCrop = { ...ed.crop };
      draftCropAspect = ed.cropAspect || 'free';
      syncPresetBtns();
      syncCropRatioBtns();
      syncUndoBtn();
      syncingControls = false;
    };

    // Apply Crop button handler
    cropApplyBtn.addEventListener('click', () => {
      const item = getActiveItem();
      if (!item) return;
      const { rotW, rotH } = getRotatedDims(item, item.edits);
      item.edits.crop = { ...draftCrop };
      item.edits.cropAspect = draftCropAspect;
      item.edits.targetW = Math.max(1, Math.round(rotW * draftCrop.w));
      item.edits.targetH = Math.max(1, Math.round(rotH * draftCrop.h));
      wInp.value = String(item.edits.targetW);
      hInp.value = String(item.edits.targetH);
      pushHistory(item);
      dockLensCtrl.setIndex(0, false);
      fitToViewport(item);
      renderPreview(true);
    });

    const renderFilmstrip = () => {
      filmstrip.classList.toggle('hidden', items.length <= 1);
      filmstrip.innerHTML = '';
      items.forEach((item, idx) => {
        const thumb = el('button', `aero-img-thumb${idx === activeIdx ? ' is-active' : ''}`);
        thumb.type = 'button';
        thumb.title = item.name;
        const imgEl = document.createElement('img');
        imgEl.src = item.url;
        imgEl.alt = item.name;
        const rm = el('span', 'aero-img-thumb-rm', '×');
        rm.addEventListener('click', e => {
          e.stopPropagation();
          items.splice(idx, 1);
          if (!items.length) activeIdx = -1;
          else activeIdx = Math.min(activeIdx, items.length - 1);
          syncControlsFromEdits();
          renderFilmstrip();
          if (getActiveItem()) fitToViewport();
          renderPreview(true);
        });
        thumb.append(imgEl, rm);
        thumb.addEventListener('click', () => {
          activeIdx = idx;
          syncControlsFromEdits();
          renderFilmstrip();
          fitToViewport(item);
          renderPreview(true);
        });
        filmstrip.appendChild(thumb);
      });
    };

    const undoEdit = () => {
      const item = getActiveItem();
      if (!item || item.historyIdx <= 0) return;
      item.historyIdx--;
      item.edits = cloneImageEdits(item.history[item.historyIdx]);
      syncControlsFromEdits();
      if (zoomMode === 'fit') fitToViewport(item);
      renderPreview(true);
    };

    const redoEdit = () => {
      const item = getActiveItem();
      if (!item || item.historyIdx >= item.history.length - 1) return;
      item.historyIdx++;
      item.edits = cloneImageEdits(item.history[item.historyIdx]);
      syncControlsFromEdits();
      if (zoomMode === 'fit') fitToViewport(item);
      renderPreview(true);
    };

    const resetEdits = () => {
      const item = getActiveItem();
      if (!item) return;
      item.edits = createDefaultImageEdits(item.origW, item.origH);
      syncControlsFromEdits();
      pushHistory(item);
      fitToViewport(item);
      renderPreview(true);
    };

    const switchTool = toolId => {
      if (toolId === activeTool) {
        trayCollapsed = !trayCollapsed;
        tray.classList.toggle('is-collapsed', trayCollapsed);
        wrap.classList.toggle('is-tray-collapsed', trayCollapsed);
        if (zoomMode === 'fit') fitToViewport();
        return;
      }
      const prevTool = activeTool;
      activeTool = toolId;
      trayCollapsed = false;
      tray.classList.remove('is-collapsed');
      wrap.classList.remove('is-tray-collapsed');
      Object.entries(panes).forEach(([id, node]) => {
        const show = id === toolId;
        node.classList.toggle('hidden', !show);
        if (show) {
          node.classList.remove('aero-img-entree');
          void node.offsetWidth;
          node.classList.add('aero-img-entree');
        }
      });
      const item = getActiveItem();
      if (item && toolId === 'crop') {
        draftCrop = { ...item.edits.crop };
        draftCropAspect = item.edits.cropAspect || 'free';
        syncCropRatioBtns();
      }
      if (item && (toolId === 'crop' || prevTool === 'crop')) {
        fitToViewport(item);
        renderPreview(false);
      } else if (item && zoomMode === 'fit') {
        fitToViewport(item);
      }
      liquidGlass.refresh();
    };

    // Sliding lenses: Format selector + 5-tab bottom dock
    const fmtLensCtrl = window.AeroLiquidGlass?.mountSlidingLens
      ? window.AeroLiquidGlass.mountSlidingLens(fmtWrap, {
          itemSel: '.aero-img-selecteur__choix',
          lensSel: '.aero-img-selecteur__lentille',
          initialIndex: 0,
          onChoose: idx => {
            if (syncingControls) return;
            const mime = IMG_FORMATS[idx]?.[0];
            const item = getActiveItem();
            if (!mime || !item) return;
            item.edits.format = mime;
            const lossless = mime === 'image/png' || mime === 'image/x-icon';
            qualitySlider.inp.disabled = lossless;
            qualitySlider.val.textContent = lossless ? 'Sans perte' : `${Math.round(item.edits.quality * 100)} %`;
            pushHistory(item);
            if (zoomMode === 'fit') fitToViewport(item);
            renderPreview(true);
          }
        })
      : { setIndex() {}, destroy() {} };

    const dockLensCtrl = window.AeroLiquidGlass?.mountSlidingLens
      ? window.AeroLiquidGlass.mountSlidingLens(dockRow, {
          itemSel: '.aero-img-dock__tab',
          lensSel: '.lentille',
          initialIndex: 0,
          onChoose: idx => {
            const toolId = TOOLS[idx]?.[0];
            if (toolId) switchTool(toolId);
          }
        })
      : { setIndex() {}, destroy() {} };

    // Clicking active dock tab toggles tray collapse cleanly
    let activeToolOnDown = null;
    dockRow.addEventListener('pointerdown', ev => {
      const btn = ev.target?.closest?.('.aero-img-dock__tab');
      activeToolOnDown = btn && dockRow.contains(btn) && btn.dataset.imgTool === activeTool ? activeTool : null;
    });
    dockRow.addEventListener('click', ev => {
      const btn = ev.target?.closest?.('.aero-img-dock__tab');
      if (!btn || !dockRow.contains(btn)) return;
      const toolId = btn.dataset.imgTool;
      if (toolId && toolId === activeTool && activeToolOnDown === toolId) {
        switchTool(toolId);
      }
      activeToolOnDown = null;
    });

    // Zoom bar controls
    zoomOutBtn.addEventListener('click', () => zoomAtPoint(zoom / 1.25));
    zoomInBtn.addEventListener('click', () => zoomAtPoint(zoom * 1.25));
    zoomFitBtn.addEventListener('click', () => fitToViewport());
    zoomValBtn.addEventListener('click', () => {
      if (Math.abs(zoom - 1) < 0.03) fitToViewport();
      else zoomAtPoint(1);
    });

    // Viewport Wheel Zoom, Drag-Pan & Double-Click Fit ↔ 100 %
    viewport.addEventListener('wheel', e => {
      if (!getActiveItem()) return;
      e.preventDefault();
      const speed = e.ctrlKey ? 0.008 : 0.0022;
      const factor = Math.exp(-e.deltaY * speed);
      zoomAtPoint(zoom * factor, e.clientX, e.clientY);
    }, { passive: false });

    viewport.addEventListener('dblclick', e => {
      if (!getActiveItem()) return;
      if (e.target?.closest?.('.aero-img-crop-overlay')) return;
      if (zoomMode === 'fit' || Math.abs(zoom - 1) > 0.05) {
        zoomAtPoint(1, e.clientX, e.clientY);
      } else {
        fitToViewport();
      }
    });

    viewport.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !getActiveItem()) return;
      if (e.target?.closest?.('.aero-img-crop-overlay')) return;
      panDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, startPanX: panX, startPanY: panY };
      viewport.classList.add('is-panning');
      try { viewport.setPointerCapture(e.pointerId); } catch {}
    });
    viewport.addEventListener('pointermove', e => {
      if (!panDrag || panDrag.id !== e.pointerId) return;
      panX = panDrag.startPanX + (e.clientX - panDrag.x);
      panY = panDrag.startPanY + (e.clientY - panDrag.y);
      zoomMode = 'manual';
      applyCamera();
    });
    const endPan = e => {
      if (!panDrag || (e && panDrag.id !== e.pointerId)) return;
      panDrag = null;
      viewport.classList.remove('is-panning');
    };
    viewport.addEventListener('pointerup', endPan);
    viewport.addEventListener('pointercancel', endPan);

    // Interactive Crop box drag & 8-handle resize
    const MIN_CROP = 0.05;
    cropOverlay.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const item = getActiveItem();
      if (!item) return;
      const handleEl = e.target?.closest?.('[data-handle]');
      const boxHit = e.target?.closest?.('.aero-img-crop-box');
      if (!handleEl && !boxHit) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = frame.getBoundingClientRect();
      cropDrag = {
        id: e.pointerId,
        mode: handleEl ? handleEl.dataset.handle : 'move',
        startX: e.clientX,
        startY: e.clientY,
        frameW: rect.width || 1,
        frameH: rect.height || 1,
        orig: { ...draftCrop },
        aspect: CROP_RATIOS.find(([id]) => id === draftCropAspect)?.[2] || null,
        imgRatio: (() => {
          const { rotW, rotH } = getRotatedDims(item, item.edits);
          return rotW / Math.max(1, rotH);
        })()
      };
      try { cropOverlay.setPointerCapture(e.pointerId); } catch {}
    });

    cropOverlay.addEventListener('pointermove', e => {
      if (!cropDrag || cropDrag.id !== e.pointerId) return;
      const dx = (e.clientX - cropDrag.startX) / cropDrag.frameW;
      const dy = (e.clientY - cropDrag.startY) / cropDrag.frameH;
      const o = cropDrag.orig;
      if (cropDrag.mode === 'move') {
        draftCrop = {
          x: clampVal(o.x + dx, 0, 1 - o.w),
          y: clampVal(o.y + dy, 0, 1 - o.h),
          w: o.w,
          h: o.h
        };
      } else {
        let left = o.x;
        let top = o.y;
        let right = o.x + o.w;
        let bottom = o.y + o.h;
        if (cropDrag.mode.includes('w')) left = clampVal(o.x + dx, 0, right - MIN_CROP);
        if (cropDrag.mode.includes('e')) right = clampVal(o.x + o.w + dx, left + MIN_CROP, 1);
        if (cropDrag.mode.includes('n')) top = clampVal(o.y + dy, 0, bottom - MIN_CROP);
        if (cropDrag.mode.includes('s')) bottom = clampVal(o.y + o.h + dy, top + MIN_CROP, 1);
        let w = right - left;
        let h = bottom - top;
        if (cropDrag.aspect) {
          // Enforce target pixel aspect ratio (w * rotW) / (h * rotH) = aspect
          const normRatio = cropDrag.aspect / cropDrag.imgRatio;
          const minW = Math.max(MIN_CROP, MIN_CROP * normRatio);
          const minH = minW / normRatio;
          if (cropDrag.mode === 'n' || cropDrag.mode === 's') {
            const roomH = cropDrag.mode === 'n' ? bottom : (1 - top);
            h = clampVal(h, minH, Math.min(roomH, 1 / normRatio));
            w = h * normRatio;
            left = clampVal(o.x + (o.w - w) / 2, 0, 1 - w);
            if (cropDrag.mode === 'n') top = bottom - h;
          } else {
            const maxW = cropDrag.mode.includes('w') ? right : (1 - left);
            const maxH = cropDrag.mode.includes('n') ? bottom : (1 - top);
            w = clampVal(w, minW, Math.min(maxW, maxH * normRatio));
            h = w / normRatio;
            if (cropDrag.mode.includes('w')) left = right - w;
            if (cropDrag.mode.includes('n')) top = bottom - h;
          }
          left = clampVal(left, 0, 1 - w);
          top = clampVal(top, 0, 1 - h);
          draftCrop = { x: left, y: top, w, h };
        } else {
          draftCrop = { x: left, y: top, w: Math.max(MIN_CROP, w), h: Math.max(MIN_CROP, h) };
        }
      }
      renderCropOverlay();
    });

    const endCropDrag = e => {
      if (!cropDrag || (e && cropDrag.id !== e.pointerId)) return;
      cropDrag = null;
    };
    cropOverlay.addEventListener('pointerup', endCropDrag);
    cropOverlay.addEventListener('pointercancel', endCropDrag);

    // ResizeObserver keeps image fitted when window or tray resizes
    const vpRo = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          if (alive && getActiveItem() && zoomMode === 'fit') fitToViewport();
        })
      : null;
    if (vpRo) {
      vpRo.observe(viewport);
      vpRo.observe(tray);
    }

    // Compare / Undo / Reset
    const setCompare = on => {
      if (comparing === on) return;
      comparing = on;
      renderPreview(false);
    };
    compareBtn.addEventListener('pointerdown', () => setCompare(true));
    const onWinPointerUp = () => { if (comparing) setCompare(false); };
    window.addEventListener('pointerup', onWinPointerUp);
    undoBtn.addEventListener('click', undoEdit);
    resetBtn.addEventListener('click', resetEdits);

    const isImageFile = f => Boolean(
      f && (
        /^image\//i.test(f.type || '') ||
        /\.(png|jpe?g|webp|gif|bmp|svg|ico|avif|jfif)$/i.test(f.name || '')
      )
    );

    const recordItemSnapshot = (item, override = {}) => {
      if (!item) return;
      const thumbCanvas = document.createElement('canvas');
      const { width, height } = drawToCanvas(thumbCanvas, item, { rawOriginal: false, ignoreCrop: false });
      const thumb = makeThumbnailDataUrl(thumbCanvas, 360);
      const pathVal = override.path !== undefined ? override.path : (item.path || '');
      const id = pathVal ? pathVal.toLowerCase() : (item.recentId || item.id);
      item.recentId = id;
      recordImageRecent({
        id,
        path: pathVal,
        name: override.name || item.name || 'image.png',
        width,
        height,
        size: override.size || item.origSize || 0,
        format: item.edits.format,
        modified: Boolean(override.modified !== undefined ? override.modified : item.modified),
        edits: cloneImageEdits(item.edits),
        thumb
      });
    };

    const scheduleRecentSnapshot = item => {
      if (recentTimer) clearTimeout(recentTimer);
      recentTimer = setTimeout(() => {
        if (!alive || !item) return;
        recordItemSnapshot(item);
      }, 600);
    };

    const openDataUrlAsItem = ({ dataUrl, name, size, filePath = '', file = null, restoreEdits = null, recentId = '' }) => {
      const img = new Image();
      img.onerror = () => {
        if (typeof showToast === 'function') showToast('Impossible de charger cette image');
      };
      img.onload = () => {
        if (!alive) return;
        const origW = Math.max(1, img.naturalWidth || img.width);
        const origH = Math.max(1, img.naturalHeight || img.height);
        let edits = createDefaultImageEdits(origW, origH);
        let modified = false;
        if (restoreEdits && typeof restoreEdits === 'object') {
          edits = {
            ...edits,
            ...restoreEdits,
            targetW: Math.max(1, Math.min(8000, Number(restoreEdits.targetW) || origW)),
            targetH: Math.max(1, Math.min(8000, Number(restoreEdits.targetH) || origH)),
            crop: restoreEdits.crop && typeof restoreEdits.crop === 'object'
              ? {
                  x: clampVal(Number(restoreEdits.crop.x) || 0, 0, 0.95),
                  y: clampVal(Number(restoreEdits.crop.y) || 0, 0, 0.95),
                  w: clampVal(Number(restoreEdits.crop.w) || 1, 0.05, 1),
                  h: clampVal(Number(restoreEdits.crop.h) || 1, 0.05, 1)
                }
              : edits.crop
          };
          modified = true;
        }
        const item = {
          id: Math.random().toString(36).slice(2, 9),
          recentId: recentId || (filePath ? filePath.toLowerCase() : ''),
          path: filePath || '',
          name: name || 'image.png',
          file,
          url: dataUrl,
          img,
          origW,
          origH,
          origSize: size || 0,
          modified,
          edits,
          history: [cloneImageEdits(edits)],
          historyIdx: 0
        };
        items.push(item);
        activeIdx = items.length - 1;
        syncControlsFromEdits();
        renderFilmstrip();
        emptyState.classList.add('hidden');
        viewport.classList.remove('hidden');
        topbar.classList.remove('hidden');
        zoomBar.classList.remove('hidden');
        fitToViewport(item);
        renderPreview(true);
        recordItemSnapshot(item, { modified });
        liquidGlass.refresh();
      };
      img.src = dataUrl;
    };

    const bytesToDataUrl = (bytes, mime = 'image/png') => new Promise(resolve => {
      try {
        const blob = new Blob([bytes], { type: mime });
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
      } catch {
        resolve('');
      }
    });

    const openRecentEntry = async entry => {
      if (!entry) return;
      if (entry.path) {
        try {
          let readRes = null;
          if (window.api?.invoke) readRes = await window.api.invoke('image-read-file', { filePath: entry.path });
          else if (window.pwaApi?.readImageFile) readRes = await window.pwaApi.readImageFile(entry.path);
          if (readRes?.ok && readRes.bytes) {
            const dataUrl = await bytesToDataUrl(readRes.bytes, readRes.mime || 'image/png');
            if (dataUrl) {
              openDataUrlAsItem({
                dataUrl,
                name: readRes.name || entry.name,
                size: readRes.size || entry.size,
                filePath: readRes.path || entry.path,
                restoreEdits: entry.edits,
                recentId: entry.id
              });
              return;
            }
          }
          if (readRes?.error === 'not-found') {
            removeImageRecent(entry.id);
            renderHomeRecents();
            if (typeof showToast === 'function') showToast('Image introuvable (retirée des récents)');
            return;
          }
        } catch {}
      }
      if (entry.thumb && isValidImageThumb(entry.thumb)) {
        openDataUrlAsItem({
          dataUrl: entry.thumb,
          name: entry.name,
          size: entry.size,
          filePath: '',
          restoreEdits: null,
          recentId: entry.id
        });
        return;
      }
      if (typeof showToast === 'function') showToast('Impossible de rouvrir cette image');
    };

    const renderHomeRecents = () => {
      const list = loadImageRecents();
      recentsGrid.replaceChildren();
      const hasRecents = list.length > 0;
      dropzone.classList.toggle('is-compact', hasRecents);
      if (hasRecents) {
        dropzoneTitle.textContent = 'Déposez une image n’importe où dans la fenêtre';
        dropzoneHint.textContent = '';
      } else {
        dropzoneTitle.textContent = 'Déposez vos images ici';
        dropzoneHint.textContent = 'PNG, JPG, WebP, ICO · ou cliquez pour parcourir';
      }
      if (!hasRecents) {
        recentsSection.classList.add('hidden');
        return;
      }
      recentsSection.classList.remove('hidden');
      recentsCount.textContent = String(list.length);
      recentsClearBtn.classList.toggle('hidden', list.length < 2);
      for (const entry of list) {
        const card = el('article', 'aero-img-recent-card');
        const mainBtn = el('button', 'aero-img-recent-open');
        mainBtn.type = 'button';
        mainBtn.title = entry.path || entry.name;

        const preview = el('div', 'aero-img-recent-preview');
        if (entry.thumb && isValidImageThumb(entry.thumb)) {
          const tImg = document.createElement('img');
          tImg.className = 'aero-img-recent-thumb';
          tImg.src = entry.thumb;
          tImg.alt = entry.name || 'image';
          preview.appendChild(tImg);
        }
        const badgeText = entry.modified ? 'Modifié' : extForMime(entry.format).toUpperCase();
        preview.appendChild(el('span', 'aero-img-recent-badge', badgeText));

        const info = el('div', 'aero-img-recent-info');
        info.appendChild(el('span', 'aero-img-recent-name', entry.name || 'image'));
        const metaParts = [];
        if (entry.width && entry.height) metaParts.push(`${entry.width} × ${entry.height}`);
        if (entry.size) metaParts.push(formatBytesCompact(entry.size));
        const rel = formatRelativeTimeFr(entry.updatedAt);
        if (rel) metaParts.push(rel);
        info.appendChild(el('span', 'aero-img-recent-meta', metaParts.join(' · ')));
        info.appendChild(el('span', 'aero-img-recent-folder', getImageFolderLabel(entry.path)));

        mainBtn.append(preview, info);
        mainBtn.addEventListener('click', () => openRecentEntry(entry));

        const rmBtn = el('button', 'aero-img-recent-rm', '×');
        rmBtn.type = 'button';
        rmBtn.title = 'Retirer des récents';
        rmBtn.setAttribute('aria-label', `Retirer ${entry.name} des récents`);
        rmBtn.addEventListener('click', e => {
          e.stopPropagation();
          removeImageRecent(entry.id);
          renderHomeRecents();
        });
        card.append(mainBtn, rmBtn);
        recentsGrid.appendChild(card);
      }
    };

    const goHome = () => {
      const cur = getActiveItem();
      if (recentTimer) { clearTimeout(recentTimer); recentTimer = null; }
      if (cur) recordItemSnapshot(cur);
      items = [];
      activeIdx = -1;
      comparing = false;
      metaName.textContent = '';
      metaInfo.textContent = '';
      metaDelta.textContent = '';
      renderFilmstrip();
      viewport.classList.add('hidden');
      topbar.classList.add('hidden');
      zoomBar.classList.add('hidden');
      cropOverlay.classList.add('hidden');
      exportBtn.disabled = true;
      copyBtn.disabled = true;
      undoBtn.disabled = true;
      renderHomeRecents();
      emptyState.classList.remove('hidden');
    };
    homeBackBtn.addEventListener('click', goHome);

    homePasteBtn.addEventListener('click', async () => {
      try {
        let clipRes = null;
        if (window.api?.invoke) clipRes = await window.api.invoke('image-read-clipboard');
        else if (window.pwaApi?.readImageClipboard) clipRes = await window.pwaApi.readImageClipboard();
        if (clipRes?.ok && clipRes.bytes) {
          const dataUrl = await bytesToDataUrl(clipRes.bytes, clipRes.mime || 'image/png');
          if (dataUrl) {
            openDataUrlAsItem({
              dataUrl,
              name: clipRes.name || 'Presse-papiers.png',
              size: clipRes.size || clipRes.bytes.byteLength
            });
            if (typeof showToast === 'function') showToast('Image collée depuis le presse-papiers');
            return;
          }
        }
        if (typeof showToast === 'function') showToast('Aucune image dans le presse-papiers');
      } catch {
        if (typeof showToast === 'function') showToast('Aucune image dans le presse-papiers');
      }
    });

    renderHomeRecents();

    const loadFiles = fileList => {
      const imgs = [...(fileList || [])].filter(isImageFile);
      if (!imgs.length) {
        if (fileList && fileList.length && typeof showToast === 'function') {
          showToast('Format d’image non pris en charge');
        }
        return;
      }
      imgs.forEach(file => {
        let filePath = '';
        try {
          filePath = window.api?.getPathForFile?.(file) || window.pwaApi?.getPathForFile?.(file) || file.path || '';
        } catch {}
        const reader = new FileReader();
        reader.onerror = () => {
          if (typeof showToast === 'function') showToast('Impossible de charger cette image');
        };
        reader.onload = () => {
          if (!alive) return;
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (!dataUrl) {
            if (typeof showToast === 'function') showToast('Impossible de charger cette image');
            return;
          }
          openDataUrlAsItem({
            dataUrl,
            name: file.name || 'image',
            size: file.size || 0,
            filePath,
            file
          });
        };
        reader.readAsDataURL(file);
      });
    };

    fileInput.addEventListener('change', () => {
      loadFiles(fileInput.files);
      fileInput.value = '';
    });

    wrap.addEventListener('dragenter', e => {
      if (e.dataTransfer?.types && [...e.dataTransfer.types].includes('Files')) {
        e.preventDefault();
        e.stopPropagation();
        wrap.classList.add('is-drag');
      }
    });
    wrap.addEventListener('dragover', e => {
      if (e.dataTransfer?.types && [...e.dataTransfer.types].includes('Files')) {
        e.preventDefault();
        e.stopPropagation();
        wrap.classList.add('is-drag');
      }
    });
    wrap.addEventListener('dragleave', e => {
      if (e.target === wrap || !wrap.contains(e.relatedTarget)) {
        wrap.classList.remove('is-drag');
      }
    });
    wrap.addEventListener('drop', e => {
      wrap.classList.remove('is-drag');
      if (e.dataTransfer?.files?.length) {
        e.preventDefault();
        e.stopPropagation();
        loadFiles(e.dataTransfer.files);
      }
    });

    const onPaste = e => {
      if (!alive || wrap.offsetParent === null) return;
      const clipItems = e.clipboardData?.items;
      if (!clipItems) return;
      const files = [];
      for (const it of clipItems) {
        if (it.kind === 'file' && /^image\//i.test(it.type)) {
          const f = it.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length) {
        e.preventDefault();
        loadFiles(files);
        if (typeof showToast === 'function') showToast('Image collée depuis le presse-papiers');
      }
    };
    window.addEventListener('paste', onPaste);

    // Native IPC Export (bypasses will-download prevention on shell/PWA sessions)
    exportBtn.addEventListener('click', async () => {
      if (!items.length) return;
      const isBatch = items.length > 1;
      let savedCount = 0;
      let failed = false;
      for (const item of items) {
        const ext = extForMime(item.edits.format);
        const base = item.name.replace(/\.[^.]+$/, '') || 'image';
        const defaultName = `${base}.${ext}`;
        const res = await encodeItemToBlob(item);
        if (!res?.blob) { failed = true; continue; }
        const bytes = new Uint8Array(await res.blob.arrayBuffer());
        try {
          let saveRes = null;
          if (window.api?.invoke) {
            saveRes = await window.api.invoke('image-save-file', { bytes, defaultName, ext, saveAs: !isBatch });
          } else if (window.pwaApi?.saveImageFile) {
            saveRes = await window.pwaApi.saveImageFile({ bytes, defaultName, ext, saveAs: !isBatch });
          } else {
            const a = document.createElement('a');
            const dlUrl = URL.createObjectURL(res.blob);
            a.href = dlUrl;
            a.download = defaultName;
            a.click();
            setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
            saveRes = { ok: true };
          }
          if (saveRes?.canceled) return;
          if (saveRes?.ok) {
            savedCount++;
            recordItemSnapshot(item, {
              path: saveRes.path || item.path || '',
              name: saveRes.name || defaultName,
              size: bytes.byteLength,
              modified: true
            });
          } else failed = true;
        } catch {
          failed = true;
        }
      }
      if (typeof showToast === 'function') {
        if (savedCount > 0) {
          showToast(savedCount > 1 ? `${savedCount} images exportées` : 'Image exportée');
        } else if (failed) {
          showToast('Export impossible');
        }
      }
    });

    // Native IPC Clipboard Copy (bypasses shell clipboard permission denial)
    copyBtn.addEventListener('click', async () => {
      const item = getActiveItem();
      if (!item) return;
      const res = await encodeItemToBlob(item, 'image/png');
      if (!res?.blob) return;
      try {
        const bytes = new Uint8Array(await res.blob.arrayBuffer());
        let copyRes = null;
        if (window.api?.invoke) {
          copyRes = await window.api.invoke('image-copy-clipboard', { bytes });
        } else if (window.pwaApi?.copyImageClipboard) {
          copyRes = await window.pwaApi.copyImageClipboard({ bytes });
        } else if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': res.blob })]);
          copyRes = { ok: true };
        }
        if (typeof showToast === 'function') {
          showToast(copyRes?.ok ? 'Image copiée' : 'Copie impossible');
        }
      } catch {
        if (typeof showToast === 'function') showToast('Copie impossible');
      }
    });

    // Keyboard shortcuts
    const onKeyDown = e => {
      if (e.target && e.target.tagName === 'INPUT') return;
      const low = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && low === 'z') {
        e.preventDefault();
        if (e.shiftKey) redoEdit();
        else undoEdit();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && low === 'y') {
        e.preventDefault();
        redoEdit();
        return;
      }
      if (low === 'c' && items.length && !e.ctrlKey && !e.metaKey) setCompare(true);
      else if ((e.key === '+' || e.key === '=') && items.length) { e.preventDefault(); zoomAtPoint(zoom * 1.25); }
      else if (e.key === '-' && items.length) { e.preventDefault(); zoomAtPoint(zoom / 1.25); }
      else if (e.key === '0' && items.length) { e.preventDefault(); fitToViewport(); }
      else if (e.key === 'Enter' && activeTool === 'crop' && items.length) { e.preventDefault(); cropApplyBtn.click(); }
    };
    const onKeyUp = e => {
      if (e.key.toLowerCase() === 'c') setCompare(false);
    };
    wrap.tabIndex = 0;
    wrap.addEventListener('keydown', onKeyDown);
    wrap.addEventListener('keyup', onKeyUp);

    return () => {
      alive = false;
      if (statsTimer) clearTimeout(statsTimer);
      if (sizeInputTimer) clearTimeout(sizeInputTimer);
      if (recentTimer) clearTimeout(recentTimer);
      if (previewRaf) cancelAnimationFrame(previewRaf);
      if (vpRo) vpRo.disconnect();
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('pointerup', onWinPointerUp);
      wrap.removeEventListener('keydown', onKeyDown);
      wrap.removeEventListener('keyup', onKeyUp);
      fmtLensCtrl.destroy();
      dockLensCtrl.destroy();
      liquidGlass.destroy();
    };
  }

  // =============================================
  // 3. MÉTÉO (Open-Meteo · sans clé API · sans pub)
  // =============================================
  const METEO_STORAGE_KEY = 'aero.meteo.cities.v1';
  const DEFAULT_CITY = { name: 'Paris', country: 'France', latitude: 48.8566, longitude: 2.3522 };

  const WEATHER_COLOR_SVGS = {
    sun: '<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="12" fill="rgba(251,191,36,0.2)"/><circle cx="18" cy="18" r="7" fill="#fbbf24"/><g stroke="#fcd34d" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="3.5" x2="18" y2="6.8"/><line x1="18" y1="29.2" x2="18" y2="32.5"/><line x1="3.5" y1="18" x2="6.8" y2="18"/><line x1="29.2" y1="18" x2="32.5" y2="18"/><line x1="7.7" y1="7.7" x2="10.1" y2="10.1"/><line x1="25.9" y1="25.9" x2="28.3" y2="28.3"/><line x1="7.7" y1="28.3" x2="10.1" y2="25.9"/><line x1="25.9" y1="10.1" x2="28.3" y2="7.7"/></g></svg>',
    moon: '<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="11" fill="rgba(165,180,252,0.16)"/><path d="M23.5 22.8A8.5 8.5 0 0 1 13.2 10a8.5 8.5 0 1 0 10.3 12.8Z" fill="#e0e7ff"/><circle cx="25.5" cy="11" r="1.4" fill="#c7d2fe"/><circle cx="28" cy="15.5" r="0.9" fill="#c7d2fe"/></svg>',
    partly: '<svg viewBox="0 0 36 36" fill="none"><circle cx="22.5" cy="13" r="6.2" fill="#fbbf24"/><g stroke="#fde68a" stroke-width="1.8" stroke-linecap="round"><line x1="22.5" y1="3.2" x2="22.5" y2="5"/><line x1="30.2" y1="13" x2="32" y2="13"/><line x1="28" y1="7.4" x2="29.3" y2="6.1"/></g><path d="M11 26.5h13.5a5 5 0 0 0 .8-9.9 7.2 7.2 0 0 0-13.9-1.4A5.7 5.7 0 0 0 11 26.5Z" fill="#f1f5f9"/><path d="M11 26.5h13.5a5 5 0 0 0 4.6-3.1c-1.5 1-3.3 1.4-5.2 1.4H12.4a5.6 5.6 0 0 1-5-3.1A5.7 5.7 0 0 0 11 26.5Z" fill="#cbd5e1" opacity="0.6"/></svg>',
    'partly-night': '<svg viewBox="0 0 36 36" fill="none"><path d="M26.5 15.8a6 6 0 0 1-7.4-7.4 6 6 0 1 0 7.4 7.4Z" fill="#c7d2fe"/><path d="M11 27h13.5a5 5 0 0 0 .8-9.9 7.2 7.2 0 0 0-13.9-1.4A5.7 5.7 0 0 0 11 27Z" fill="#cbd5e1"/><path d="M11 27h13.5a5 5 0 0 0 4.6-3.1c-1.5 1-3.3 1.4-5.2 1.4H12.4a5.6 5.6 0 0 1-5-3.1A5.7 5.7 0 0 0 11 27Z" fill="#94a3b8" opacity="0.55"/></svg>',
    cloud: '<svg viewBox="0 0 36 36" fill="none"><path d="M14 23.5h12.5a4.5 4.5 0 0 0 .6-9 6.2 6.2 0 0 0-12.1-1.2 4.8 4.8 0 0 0-1 10.2Z" fill="#94a3b8" opacity="0.7"/><path d="M10.5 26.5h14.5a5 5 0 0 0 .8-9.9 7.2 7.2 0 0 0-13.9-1.5 5.7 5.7 0 0 0-1.4 11.4Z" fill="#e2e8f0"/><path d="M10.5 26.5h14.5a5 5 0 0 0 4.6-3.1c-1.5 1-3.3 1.4-5.2 1.4H11.8a5.6 5.6 0 0 1-4.8-3 5.7 5.7 0 0 0 3.5 4.7Z" fill="#cbd5e1" opacity="0.65"/></svg>',
    fog: '<svg viewBox="0 0 36 36" fill="none"><path d="M10 19.5h15.5a4.5 4.5 0 0 0 .6-9 6.6 6.6 0 0 0-12.8-1.3 5 5 0 0 0-3.3 10.3Z" fill="#cbd5e1"/><g stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round" opacity="0.82"><line x1="7" y1="23.5" x2="29" y2="23.5"/><line x1="10" y1="27.5" x2="26" y2="27.5"/></g></svg>',
    rain: '<svg viewBox="0 0 36 36" fill="none"><path d="M10 21.5h15a4.8 4.8 0 0 0 .7-9.5 6.9 6.9 0 0 0-13.4-1.4 5.4 5.4 0 0 0-2.3 10.9Z" fill="#cbd5e1"/><g stroke="#38bdf8" stroke-width="2.3" stroke-linecap="round"><line x1="13" y1="24.5" x2="11" y2="29.5"/><line x1="19" y1="24.5" x2="17" y2="30.5"/><line x1="25" y1="24.5" x2="23" y2="29.5"/></g></svg>',
    snow: '<svg viewBox="0 0 36 36" fill="none"><path d="M10 21.5h15a4.8 4.8 0 0 0 .7-9.5 6.9 6.9 0 0 0-13.4-1.4 5.4 5.4 0 0 0-2.3 10.9Z" fill="#e2e8f0"/><g fill="#bae6fd"><circle cx="12.5" cy="26.5" r="2"/><circle cx="18.5" cy="29" r="2.2"/><circle cx="24.5" cy="26" r="1.9"/></g></svg>',
    storm: '<svg viewBox="0 0 36 36" fill="none"><path d="M10 21h15a4.8 4.8 0 0 0 .7-9.5 6.9 6.9 0 0 0-13.4-1.4A5.4 5.4 0 0 0 10 21Z" fill="#94a3b8"/><path d="M19.8 19.5 14 27h4.5l-1.5 6 7-8.2h-4.6l2-5.3Z" fill="#facc15"/><g stroke="#38bdf8" stroke-width="1.9" stroke-linecap="round"><line x1="11.5" y1="23.5" x2="10" y2="27.2"/><line x1="25.5" y1="23.5" x2="24" y2="27.2"/></g></svg>'
  };

  function getWeatherSvg(icon, isDay = true) {
    if (icon === 'sun' && isDay === false) return WEATHER_COLOR_SVGS.moon;
    if (icon === 'partly' && isDay === false) return WEATHER_COLOR_SVGS['partly-night'];
    return WEATHER_COLOR_SVGS[icon] || WEATHER_COLOR_SVGS.cloud;
  }

  function moodForWeather(icon, isDay = true, temp = null) {
    const t = Number(temp);
    if (Number.isFinite(t) && t >= 29 && icon !== 'rain' && icon !== 'storm' && icon !== 'snow') {
      return 'arid';
    }
    if (icon === 'sun') return isDay ? 'sun-day' : 'sun-night';
    if (icon === 'partly') return isDay ? 'partly-day' : 'partly-night';
    if (icon === 'fog') return 'fog';
    if (icon === 'rain') return 'rain';
    if (icon === 'snow') return 'snow';
    if (icon === 'storm') return 'storm';
    return 'cloud';
  }

  function formatCoords(lat, lon) {
    const la = Number(lat);
    const lo = Number(lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) return '';
    return `${Math.abs(la).toFixed(2)}° ${la >= 0 ? 'N' : 'S'} · ${Math.abs(lo).toFixed(2)}° ${lo >= 0 ? 'E' : 'O'}`;
  }

  function formatLocalTime(timezone) {
    try {
      const opts = { hour: '2-digit', minute: '2-digit' };
      if (timezone) opts.timeZone = timezone;
      return new Intl.DateTimeFormat('fr-FR', opts).format(new Date());
    } catch {
      return '';
    }
  }

  function cardinalDir(deg) {
    if (!Number.isFinite(Number(deg))) return '';
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
    return dirs[Math.round((((Number(deg) % 360) + 360) % 360) / 45) % 8];
  }

  function tempToColor(t) {
    if (t <= -5) return '#60a5fa';
    if (t <= 4) return '#38bdf8';
    if (t <= 12) return '#2dd4bf';
    if (t <= 20) return '#4ade80';
    if (t <= 27) return '#facc15';
    return '#fb923c';
  }

  function thermalBarGradient(minT, maxT) {
    const c1 = tempToColor(Number.isFinite(minT) ? minT : 8);
    const c2 = tempToColor(Number.isFinite(maxT) ? maxT : 16);
    if (c1 === c2) return c1;
    const mid = tempToColor(((Number.isFinite(minT) ? minT : 8) + (Number.isFinite(maxT) ? maxT : 16)) / 2);
    return `linear-gradient(90deg, ${c1} 0%, ${mid} 50%, ${c2} 100%)`;
  }

  function uvInfo(uv) {
    const v = Math.max(0, Number(uv) || 0);
    const pct = Math.max(4, Math.min(96, (v / 11) * 100));
    let label = 'Faible';
    if (v >= 11) label = 'Extrême';
    else if (v >= 8) label = 'Très élevé';
    else if (v >= 6) label = 'Élevé';
    else if (v >= 3) label = 'Modéré';
    return { label, pct };
  }

  function makeWindCompassSvg(deg) {
    const hasDir = Number.isFinite(Number(deg));
    const angle = hasDir ? Math.round(Number(deg)) : 0;
    return `<svg class="aero-wind-compass" viewBox="0 0 44 44" fill="none">` +
      `<circle cx="22" cy="22" r="19" stroke="rgba(255,255,255,0.22)" stroke-width="1.4" stroke-dasharray="2 3"/>` +
      `<text x="22" y="8" text-anchor="middle" fill="rgba(255,255,255,0.55)" font-size="6.5" font-weight="700">N</text>` +
      `<text x="22" y="39.5" text-anchor="middle" fill="rgba(255,255,255,0.4)" font-size="6" font-weight="600">S</text>` +
      `<text x="38" y="24" text-anchor="middle" fill="rgba(255,255,255,0.4)" font-size="6" font-weight="600">E</text>` +
      `<text x="6" y="24" text-anchor="middle" fill="rgba(255,255,255,0.4)" font-size="6" font-weight="600">O</text>` +
      `<g transform="rotate(${angle} 22 22)">` +
        `<polygon points="22,10 25.2,23 22,20.5 18.8,23" fill="${hasDir ? '#38bdf8' : 'rgba(255,255,255,0.45)'}"/>` +
        `<circle cx="22" cy="22" r="2.2" fill="#ffffff"/>` +
      `</g></svg>`;
  }

  function parseIsoMinutes(iso) {
    const m = String(iso || '').match(/T(\d{2}):(\d{2})/);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function formatIsoClock(iso) {
    const m = String(iso || '').match(/T(\d{2}:\d{2})/);
    return m ? m[1] : '—';
  }

  function makeSolarArcSvg(sunriseIso, sunsetIso, timezone) {
    const sr = parseIsoMinutes(sunriseIso);
    const ss = parseIsoMinutes(sunsetIso);
    let progress = 0.5;
    let isUp = true;
    if (sr !== null && ss !== null && ss > sr) {
      const nowStr = formatLocalTime(timezone);
      const nm = nowStr.match(/(\d{2})[:h](\d{2})/);
      const nowMin = nm ? Number(nm[1]) * 60 + Number(nm[2]) : (sr + ss) / 2;
      if (nowMin < sr) { progress = 0; isUp = false; }
      else if (nowMin > ss) { progress = 1; isUp = false; }
      else progress = (nowMin - sr) / (ss - sr);
    }
    const t = Math.max(0, Math.min(1, progress));
    // Quadratic bezier from (10, 36) through (70, -6) to (130, 36)
    const bx = (1 - t) * (1 - t) * 10 + 2 * (1 - t) * t * 70 + t * t * 130;
    const by = (1 - t) * (1 - t) * 36 + 2 * (1 - t) * t * -4 + t * t * 36;
    const dotFill = isUp ? '#fde047' : '#94a3b8';
    const glow = isUp ? `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="8" fill="rgba(253,224,71,0.28)"/>` : '';
    return `<svg class="aero-solar-arc" viewBox="0 0 140 42" fill="none">` +
      `<line x1="6" y1="36" x2="134" y2="36" stroke="rgba(255,255,255,0.2)" stroke-width="1"/>` +
      `<path d="M10 36 Q70 -4 130 36" stroke="rgba(255,255,255,0.32)" stroke-width="1.6" stroke-dasharray="3 3" fill="none"/>` +
      glow +
      `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="4" fill="${dotFill}"/>` +
      `</svg>`;
  }

  function startAmbientCanvas(canvas, getMood) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { stop() {} };
    let alive = true;
    let rafId = null;
    let w = 0;
    let h = 0;

    const drops = Array.from({ length: 84 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41) % 100) / 100,
      speed: 0.42 + ((i * 19) % 10) * 0.065,
      len: 14 + (i % 4) * 6,
      size: 1.2 + (i % 4) * 0.9,
      phase: (i * 0.7) % (Math.PI * 2),
      depth: 0.45 + (i % 3) * 0.28
    }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      w = Math.max(1, Math.round((rect.width || window.innerWidth) * dpr));
      h = Math.max(1, Math.round((rect.height || window.innerHeight) * dpr));
      canvas.width = w;
      canvas.height = h;
    };
    resize();
    window.addEventListener('resize', resize);

    let last = performance.now();
    let lastDraw = 0;
    const isHidden = () => Boolean(document.hidden || window.__aeroAppHidden || !canvas.isConnected);
    const tick = now => {
      if (!alive || isHidden()) {
        rafId = null;
        return;
      }
      if (now - lastDraw < 33) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      lastDraw = now;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const t = Math.max(0, now / 1000);
      const mood = getMood();
      ctx.clearRect(0, 0, w, h);

      if (mood === 'rain' || mood === 'storm') {
        ctx.lineCap = 'round';
        for (const p of drops) {
          p.y = (p.y + dt * p.speed * 1.28 * p.depth) % 1;
          p.x = (p.x - dt * p.speed * 0.16 * p.depth + 1) % 1;
          const x = p.x * w;
          const y = p.y * h;
          ctx.strokeStyle = mood === 'storm'
            ? `rgba(186,230,253,${(0.14 + 0.18 * p.depth).toFixed(2)})`
            : `rgba(186,230,253,${(0.11 + 0.15 * p.depth).toFixed(2)})`;
          ctx.lineWidth = 0.9 + p.depth * 0.7;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - 3.5 * p.depth, y + p.len * p.depth);
          ctx.stroke();
        }
        if (mood === 'storm' && Math.sin(t * 2.1) > 0.992) {
          ctx.fillStyle = 'rgba(226,232,240,0.1)';
          ctx.fillRect(0, 0, w, h);
        }
      } else if (mood === 'snow') {
        for (const p of drops) {
          p.y = (p.y + dt * p.speed * 0.11 * p.depth) % 1;
          const drift = Math.sin(t * 0.85 + p.phase) * 0.00024 * p.depth;
          p.x = (p.x + drift + 1) % 1;
          ctx.fillStyle = `rgba(255,255,255,${(0.45 + 0.42 * p.depth).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, Math.max(0.8, p.size * 1.15 * p.depth), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (mood === 'arid') {
        const cx = w * 0.22 + Math.sin(t * 0.2) * 20;
        const cy = h * 0.18 + Math.cos(t * 0.18) * 12;
        const r = Math.min(w, h) * 0.56;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, 'rgba(251,191,36,0.28)');
        g.addColorStop(0.55, 'rgba(234,88,12,0.12)');
        g.addColorStop(1, 'rgba(234,88,12,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 42; i++) {
          const p = drops[i];
          p.y = (p.y - dt * p.speed * 0.035 + 1) % 1;
          p.x = (p.x + dt * p.speed * 0.02 + Math.sin(t * 0.6 + p.phase) * 0.00012 + 1) % 1;
          ctx.fillStyle = `rgba(254,215,170,${(0.14 + 0.22 * p.depth).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, Math.max(0.8, p.size * 0.9 * p.depth), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (mood === 'sun-night' || mood === 'partly-night') {
        for (let i = 0; i < 56; i++) {
          const p = drops[i];
          const tw = 0.2 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.4 + p.phase * 2));
          ctx.fillStyle = `rgba(224,231,255,${tw.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h * 0.78, Math.max(0.6, p.size * 0.78), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (mood === 'sun-day') {
        const cx = w * 0.18 + Math.sin(t * 0.25) * 18;
        const cy = h * 0.12 + Math.cos(t * 0.2) * 10;
        const r = Math.min(w, h) * 0.52;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, 'rgba(254,240,138,0.22)');
        g.addColorStop(1, 'rgba(254,240,138,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 24; i++) {
          const p = drops[i];
          p.y = (p.y - dt * 0.012 + 1) % 1;
          ctx.fillStyle = `rgba(254,249,195,${(0.1 + 0.12 * Math.sin(t + p.phase)).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, Math.max(0.7, p.size * 0.9), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (mood === 'cloud' || mood === 'fog') {
        for (let i = 0; i < 4; i++) {
          const cx = ((t * 0.008 * (i + 1) + i * 0.29) % 1.4 - 0.2) * w;
          const cy = h * (0.14 + i * 0.18);
          const r = Math.min(w, h) * (0.28 + (i % 2) * 0.1);
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          g.addColorStop(0, mood === 'fog' ? 'rgba(226,232,240,0.12)' : 'rgba(226,232,240,0.06)');
          g.addColorStop(1, 'rgba(226,232,240,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }
      }

      rafId = requestAnimationFrame(tick);
    };
    const onAmbVisibility = () => {
      if (!alive) return;
      if (isHidden()) {
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      } else if (rafId === null) {
        last = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onAmbVisibility);
    window.addEventListener('aero-visibility-change', onAmbVisibility);
    if (!isHidden()) rafId = requestAnimationFrame(tick);

    return {
      stop() {
        alive = false;
        if (rafId !== null) cancelAnimationFrame(rafId);
        document.removeEventListener('visibilitychange', onAmbVisibility);
        window.removeEventListener('aero-visibility-change', onAmbVisibility);
        window.removeEventListener('resize', resize);
      }
    };
  }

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

  function callWeatherLocate() {
    if (window.api?.invoke) return window.api.invoke('weather-locate');
    if (window.pwaApi?.weatherLocate) return window.pwaApi.weatherLocate();
    return Promise.resolve({ ok: false, error: 'Localisation indisponible' });
  }

  const ICON_SEARCH = '<svg class="aero-meteo-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>';
  const ICON_LOCATE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>';
  const ICON_PIN_SM = '<svg class="aero-city-pill-pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>';
  const ICON_REFRESH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>';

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
    wrap.dataset.mood = 'partly-day';

    let cities = loadSavedCities();
    let activeCity = cities[0];
    let searchTimer = null;
    let statusTimer = null;
    let alive = true;
    let reqSeq = 0;
    let globe = null;
    let currentMood = 'partly-day';

    const ambienceCanvas = document.createElement('canvas');
    ambienceCanvas.className = 'aero-meteo-ambience';
    const scroll = el('div', 'aero-meteo-scroll');

    // === Full-Bleed Top 3D Earth Hero Stage (ZERO box/popup) ===
    const stage = el('section', 'aero-meteo-stage');
    const globeStage = el('div', 'aero-meteo-globe-stage');

    const hudBar = el('header', 'aero-meteo-hud-bar');
    const cityPills = el('div', 'aero-meteo-cities');

    const hudRight = el('div', 'aero-meteo-hud-right');
    const searchWrap = el('div', 'aero-meteo-search-wrap');
    const searchPill = el('div', 'aero-meteo-search-pill aero-lg-pill verre-vivant');
    const searchIconWrap = document.createElement('span');
    searchIconWrap.innerHTML = ICON_SEARCH;
    const searchInp = el('input', 'aero-meteo-search');
    searchInp.type = 'search';
    searchInp.placeholder = 'Ville…';
    searchInp.autocomplete = 'off';
    searchInp.setAttribute('aria-label', 'Rechercher une ville');
    searchPill.append(searchIconWrap.firstChild, searchInp);

    const suggestBox = el('div', 'aero-meteo-suggest hidden');
    searchWrap.append(searchPill, suggestBox);

    const locateBtn = el('button', 'aero-meteo-icon-btn aero-meteo-locate-btn aero-lg-circle verre-vivant');
    locateBtn.type = 'button';
    locateBtn.title = 'Ma position';
    locateBtn.setAttribute('aria-label', 'Ma position');
    locateBtn.innerHTML = ICON_LOCATE;

    const refreshBtn = el('button', 'aero-meteo-icon-btn aero-meteo-refresh-btn aero-lg-circle verre-vivant');
    refreshBtn.type = 'button';
    refreshBtn.title = 'Actualiser';
    refreshBtn.setAttribute('aria-label', 'Actualiser');
    refreshBtn.innerHTML = ICON_REFRESH;

    hudRight.append(searchWrap, locateBtn, refreshBtn);
    hudBar.append(cityPills, hudRight);

    const heroOverlay = el('div', 'aero-meteo-hero-overlay');
    const eyebrowEl = el('div', 'aero-meteo-eyebrow', activeCity.country || '');
    const cityEl = el('div', 'aero-meteo-city', activeCity.name);
    const tempRow = el('div', 'aero-meteo-temp-row');
    const heroIconEl = el('div', 'aero-meteo-hero-icon');
    const tempEl = el('div', 'aero-meteo-temp', '—');
    tempRow.append(heroIconEl, tempEl);
    const condRow = el('div', 'aero-meteo-cond-row');
    const condEl = el('div', 'aero-meteo-cond', 'Chargement…');
    const hiLoEl = el('div', 'aero-meteo-hilo', '');
    condRow.append(condEl, hiLoEl);
    const coordsEl = el('div', 'aero-meteo-coords', formatCoords(activeCity.latitude, activeCity.longitude));
    const statusEl = el('div', 'aero-meteo-status', '');
    heroOverlay.append(eyebrowEl, cityEl, tempRow, condRow, coordsEl, statusEl);

    const dragHint = el('div', 'aero-meteo-globe-hint', 'Glisser le globe');
    stage.append(globeStage, hudBar, heroOverlay, dragHint);

    // === Lower Liquid Glass Bubbles ===
    const details = el('main', 'aero-meteo-details');

    scroll.append(stage, details);
    wrap.append(ambienceCanvas, scroll);
    root.appendChild(wrap);

    const ambience = startAmbientCanvas(ambienceCanvas, () => currentMood);
    const liquidGlass = window.AeroLiquidGlass?.mountLiquidGlass
      ? window.AeroLiquidGlass.mountLiquidGlass(wrap)
      : { refresh() {}, destroy() {} };

    // Mount persistent full-bleed 3D Earth Globe immediately
    if (window.AeroMeteoGlobe && typeof window.AeroMeteoGlobe.mountEarthGlobe === 'function') {
      globe = window.AeroMeteoGlobe.mountEarthGlobe(globeStage, {
        name: activeCity.name,
        lat: activeCity.latitude,
        lon: activeCity.longitude,
        temp: null,
        condition: 'partly',
        isDay: true,
        heroStage: true,
        showLabel: false
      });
    }

    const showStatus = msg => {
      if (statusTimer) clearTimeout(statusTimer);
      statusEl.textContent = msg || '';
      if (msg) {
        statusTimer = setTimeout(() => {
          if (alive) statusEl.textContent = '';
        }, 3600);
      }
    };

    const renderCityPills = () => {
      cityPills.innerHTML = '';
      cities.forEach(c => {
        const isActive = c.name === activeCity.name && Math.abs(c.latitude - activeCity.latitude) < 0.05;
        const pill = el('div', `aero-city-pill aero-lg-pill verre-vivant${isActive ? ' is-active' : ''}`);
        const nameBtn = el('button', 'aero-city-pill-name');
        nameBtn.type = 'button';
        if (c.isCurrentLocation) {
          const pinSpan = document.createElement('span');
          pinSpan.innerHTML = ICON_PIN_SM;
          nameBtn.appendChild(pinSpan.firstChild);
        }
        nameBtn.appendChild(document.createTextNode(c.name));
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
      const seq = ++reqSeq;
      refreshBtn.classList.add('is-spinning');
      cityEl.textContent = activeCity.name;
      coordsEl.textContent = formatCoords(activeCity.latitude, activeCity.longitude);
      if (globe) {
        globe.setCity({
          name: activeCity.name,
          lat: activeCity.latitude,
          lon: activeCity.longitude
        });
      }

      const res = await callWeatherForecast(activeCity.latitude, activeCity.longitude).catch(() => ({ ok: false, error: 'Hors-ligne' }));
      if (!alive || seq !== reqSeq) return;
      refreshBtn.classList.remove('is-spinning');

      if (!res || !res.ok || !res.current) {
        condEl.textContent = res?.error || 'Impossible de charger la météo';
        details.innerHTML = '';
        const err = el('div', 'aero-meteo-state aero-lg-bubble');
        err.appendChild(el('div', '', res?.error || 'Impossible de charger la météo'));
        const retry = el('button', 'aero-btn aero-btn--primary', 'Réessayer');
        retry.type = 'button';
        retry.addEventListener('click', loadWeather);
        err.appendChild(retry);
        details.appendChild(err);
        return;
      }

      const cur = res.current;
      const isDay = cur.isDay !== false;
      currentMood = moodForWeather(cur.icon, isDay, cur.temp);
      wrap.dataset.mood = currentMood;

      const today = (res.daily && res.daily[0]) || null;
      const hiLoText = today && Number.isFinite(today.max) && Number.isFinite(today.min)
        ? `Max ${today.max}° · Min ${today.min}°`
        : '';
      const localTimeStr = formatLocalTime(res.timezone);

      eyebrowEl.textContent = [activeCity.country, localTimeStr].filter(Boolean).join(' · ');
      cityEl.textContent = activeCity.name;
      heroIconEl.innerHTML = getWeatherSvg(cur.icon, isDay);
      tempEl.textContent = cur.temp === null ? '—' : `${cur.temp}°`;
      condEl.textContent = cur.label;
      hiLoEl.textContent = hiLoText;
      coordsEl.textContent = formatCoords(activeCity.latitude, activeCity.longitude);

      if (globe) {
        globe.setCity({
          name: activeCity.name,
          lat: activeCity.latitude,
          lon: activeCity.longitude,
          temp: cur.temp,
          condition: cur.icon,
          isDay
        });
      }

      // Hourly 24h Liquid Glass Bubble (zero edge clipping with fade mask)
      const hourlyCard = el('section', 'aero-meteo-card aero-lg-bubble');
      hourlyCard.appendChild(el('h3', 'aero-meteo-card-title', 'Prochaines 24 heures'));
      const hourlyRow = el('div', 'aero-meteo-hourly');
      (res.hourly || []).forEach((h, i) => {
        const col = el('div', `aero-hour-col${i === 0 ? ' is-now' : ''}`);
        const hourTxt = i === 0 ? 'Maint.' : (String(h.time || '').slice(11, 16) || '—');
        const ic = el('div', 'aero-hour-icon');
        ic.innerHTML = getWeatherSvg(h.icon, i === 0 ? isDay : true);
        col.append(
          el('span', 'aero-hour-time', hourTxt),
          ic,
          el('strong', 'aero-hour-temp', h.temp === null ? '—' : `${h.temp}°`),
          el('span', 'aero-hour-precip', h.precipProb > 0 ? `${h.precipProb}%` : '')
        );
        hourlyRow.appendChild(col);
      });
      hourlyCard.appendChild(hourlyRow);

      // Lower Bento Grid: 7-day forecast bubble + 2x3 metric bubbles
      const bento = el('section', 'aero-meteo-bento');

      const dailyCard = el('div', 'aero-meteo-card aero-lg-bubble');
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
        ic.innerHTML = getWeatherSvg(d.icon, true);
        const precipEl = el('span', 'aero-day-precip', d.precipProb > 0 ? `${d.precipProb}%` : '');
        const barTrack = el('div', 'aero-day-bar-track');
        const barFill = el('div', 'aero-day-bar-fill');
        const leftPct = Number.isFinite(d.min) ? ((d.min - globalMin) / span) * 100 : 0;
        const widthPct = (Number.isFinite(d.min) && Number.isFinite(d.max)) ? Math.max(10, ((d.max - d.min) / span) * 100) : 24;
        barFill.style.left = `${leftPct.toFixed(1)}%`;
        barFill.style.width = `${widthPct.toFixed(1)}%`;
        barFill.style.background = thermalBarGradient(d.min, d.max);
        barTrack.appendChild(barFill);

        row.append(
          el('span', 'aero-day-name', formatDayName(d.date, idx)),
          ic,
          precipEl,
          el('span', 'aero-day-min', d.min === null ? '—' : `${d.min}°`),
          barTrack,
          el('strong', 'aero-day-max', d.max === null ? '—' : `${d.max}°`)
        );
        dailyList.appendChild(row);
      });
      dailyCard.appendChild(dailyList);

      // 2x3 Atmospheric Metrics Liquid Glass Bubbles
      const metricsGrid = el('div', 'aero-meteo-metrics-grid');

      // 1. Ressenti
      const feelsCard = el('div', 'aero-meteo-metric aero-lg-bubble verre-vivant');
      const feelsDiff = Number.isFinite(cur.feelsLike) && Number.isFinite(cur.temp) ? cur.feelsLike - cur.temp : 0;
      const feelsSub = feelsDiff <= -2 ? 'Plus frais que la réelle' : (feelsDiff >= 2 ? 'Plus chaud que la réelle' : 'Proche de la réelle');
      feelsCard.append(
        el('span', 'aero-meteo-metric-label', 'Ressenti'),
        el('strong', 'aero-meteo-metric-val', cur.feelsLike === null ? '—' : `${cur.feelsLike}°`),
        el('span', 'aero-meteo-metric-sub', feelsSub)
      );

      // 2. Vent + Compass
      const windCard = el('div', 'aero-meteo-metric aero-lg-bubble verre-vivant');
      const windRow = el('div', 'aero-meteo-metric-row');
      const windText = el('div', '');
      windText.appendChild(el('strong', 'aero-meteo-metric-val', cur.windSpeed === null ? '—' : `${cur.windSpeed} km/h`));
      const compassWrap = el('div', '');
      compassWrap.innerHTML = makeWindCompassSvg(cur.windDir);
      windRow.append(windText, compassWrap);
      const dirLabel = cardinalDir(cur.windDir);
      windCard.append(
        el('span', 'aero-meteo-metric-label', 'Vent'),
        windRow,
        el('span', 'aero-meteo-metric-sub', dirLabel ? `Direction ${dirLabel} (${cur.windDir}°)` : 'Direction non relevée')
      );

      // 3. Soleil (Arc)
      const solarCard = el('div', 'aero-meteo-metric aero-lg-bubble verre-vivant');
      const arcWrap = el('div', '');
      arcWrap.innerHTML = makeSolarArcSvg(today?.sunrise, today?.sunset, res.timezone);
      const solarTimes = el('div', 'aero-solar-times');
      solarTimes.append(
        el('span', '', `↑ ${formatIsoClock(today?.sunrise)}`),
        el('span', '', `↓ ${formatIsoClock(today?.sunset)}`)
      );
      solarCard.append(
        el('span', 'aero-meteo-metric-label', 'Soleil'),
        arcWrap,
        solarTimes
      );

      // 4. Humidité
      const humCard = el('div', 'aero-meteo-metric aero-lg-bubble verre-vivant');
      const humVal = Number.isFinite(cur.humidity) ? Math.max(0, Math.min(100, cur.humidity)) : null;
      const humTrack = el('div', 'aero-meter-track');
      const humFill = el('div', 'aero-meter-fill');
      humFill.style.width = `${humVal ?? 0}%`;
      humTrack.appendChild(humFill);
      const humSub = humVal === null ? '' : (humVal >= 75 ? 'Air humide' : humVal <= 35 ? 'Air sec' : 'Confortable');
      humCard.append(
        el('span', 'aero-meteo-metric-label', 'Humidité'),
        el('strong', 'aero-meteo-metric-val', humVal === null ? '—' : `${humVal} %`),
        humTrack,
        el('span', 'aero-meteo-metric-sub', humSub)
      );

      // 5. Indice UV
      const uvCard = el('div', 'aero-meteo-metric aero-lg-bubble verre-vivant');
      const uvMeta = uvInfo(cur.uvIndex);
      const uvTrack = el('div', 'aero-meter-track aero-uv-track');
      const uvDot = el('div', 'aero-uv-dot');
      uvDot.style.left = `${uvMeta.pct.toFixed(1)}%`;
      uvTrack.appendChild(uvDot);
      uvCard.append(
        el('span', 'aero-meteo-metric-label', 'Indice UV'),
        el('strong', 'aero-meteo-metric-val', String(cur.uvIndex ?? 0)),
        uvTrack,
        el('span', 'aero-meteo-metric-sub', uvMeta.label)
      );

      // 6. Pression & Visibilité
      const presCard = el('div', 'aero-meteo-metric aero-lg-bubble verre-vivant');
      presCard.append(
        el('span', 'aero-meteo-metric-label', 'Pression'),
        el('strong', 'aero-meteo-metric-val', Number.isFinite(cur.pressure) ? `${cur.pressure} hPa` : '—'),
        el('span', 'aero-meteo-metric-sub', Number.isFinite(cur.visibilityKm) ? `Visibilité ${cur.visibilityKm} km` : 'Visibilité —')
      );

      metricsGrid.append(feelsCard, windCard, solarCard, humCard, uvCard, presCard);
      bento.append(dailyCard, metricsGrid);

      details.innerHTML = '';
      details.append(hourlyCard, bento);
      liquidGlass.refresh();
    };

    const handleLocate = async () => {
      locateBtn.classList.add('is-spinning');
      const res = await callWeatherLocate().catch(() => ({ ok: false, error: 'Localisation indisponible' }));
      if (!alive) return;
      locateBtn.classList.remove('is-spinning');
      if (!res || !res.ok || !res.city) {
        showStatus(res?.error || 'Localisation indisponible');
        return;
      }
      const next = {
        name: res.city.name,
        country: res.city.country || '',
        latitude: res.city.latitude,
        longitude: res.city.longitude,
        isCurrentLocation: true
      };
      const filtered = cities.filter(c => !c.isCurrentLocation && !(c.name === next.name && Math.abs(c.latitude - next.latitude) < 0.08));
      cities = [next, ...filtered].slice(0, 8);
      saveCities(cities);
      activeCity = next;
      renderCityPills();
      showStatus(`Position : ${next.name}`);
      loadWeather();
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

    const onDocClick = ev => {
      if (!searchWrap.contains(ev.target)) {
        suggestBox.classList.add('hidden');
      }
    };
    const onKeyDown = ev => {
      if (ev.key === 'Escape') {
        suggestBox.classList.add('hidden');
        searchInp.blur();
      }
    };
    document.addEventListener('pointerdown', onDocClick);
    searchInp.addEventListener('keydown', onKeyDown);

    locateBtn.addEventListener('click', handleLocate);
    refreshBtn.addEventListener('click', loadWeather);
    renderCityPills();
    loadWeather();

    return () => {
      alive = false;
      if (searchTimer) clearTimeout(searchTimer);
      if (statusTimer) clearTimeout(statusTimer);
      document.removeEventListener('pointerdown', onDocClick);
      searchInp.removeEventListener('keydown', onKeyDown);
      if (globe) { globe.destroy(); globe = null; }
      liquidGlass.destroy();
      ambience.stop();
    };
  }

  return {
    mountChronoSurface,
    mountImagesSurface,
    mountMeteoSurface,
    buildIcoFromSinglePng,
    playAlarmPhrase
  };
}));
