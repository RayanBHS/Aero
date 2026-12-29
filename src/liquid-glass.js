// =============================================
// AERO BROWSER — Authentic Jamal Liquid Glass Engine
// Faithful port of Jamal's refraction.js + reflets.js + verreVivant.js
// Snell-Descartes convex bevel displacement maps, 3D Fresnel specular
// rim textures, and tactile liquid swell/bounce (.verre-vivant).
// Zero dependencies · strict CSP compliant (no inline style attributes).
// =============================================
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.AeroLiquidGlass = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  let filterSeq = 0;
  const reflectionCache = new Map();

  // Exact Snell-Descartes convex glass bevel normal map (index n = 1.5)
  // R/G encode XY displacement; B encodes Fresnel secondary reflection weight.
  function carteOptique(w, h, rayon = Math.min(w, h) / 2) {
    const width = Math.max(1, Math.round(w));
    const height = Math.max(1, Math.round(h));
    const pixels = new Uint8ClampedArray(width * height * 4);
    const r = Math.max(1, Math.min(rayon, width / 2, height / 2));
    const bord = r * 0.68;
    const axeY = height / 2 - r;
    const axe = width / 2 - r;
    const indice = 1.5;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const px = x + 0.5 - width / 2;
        const py = y + 0.5 - height / 2;
        const dx = px - Math.max(-axe, Math.min(axe, px));
        const dy = py - Math.max(-axeY, Math.min(axeY, py));
        const longueur = Math.sqrt(dx * dx + dy * dy);
        const i = 4 * (y * width + x);
        pixels[i + 3] = 255;

        if (longueur <= r - bord) {
          pixels[i] = 128;
          pixels[i + 1] = 128;
          continue;
        }

        const t = Math.max(0, Math.min(1, 1 - (r - longueur) / bord));
        const sin = 0.985 * t * Math.sqrt(t);
        const cos = Math.sqrt(Math.max(0, 1 - sin * sin));
        const transmis = sin / indice;
        const cosTransmis = Math.sqrt(Math.max(0, 1 - transmis * transmis));
        const deviation = (sin * cosTransmis - cos * transmis) / (cos * cosTransmis + sin * transmis || 1);

        const nx = dx / (longueur || 1);
        const ny = dy / (longueur || 1);
        const u = axe ? Math.max(-1, Math.min(1, px / axe)) : 0;
        const inclinaison = (0.73 * u - 0.13 * (1 - u * u)) * ny * ny;
        const vx = nx + (axe ? inclinaison : 0);
        const vy = ny + (axeY ? 0.56 * Math.max(-1, Math.min(1, py / axeY)) * nx * nx : 0);
        const facteur = deviation / (Math.sqrt(vx * vx + vy * vy) || 1);

        const q = 1 - cos;
        const fresnel = 0.04 + 0.96 * q * q * q * q * q;
        pixels[i] = Math.max(0, Math.min(255, Math.round(128 - 124 * vx * facteur)));
        pixels[i + 1] = Math.max(0, Math.min(255, Math.round(128 - 124 * vy * facteur)));
        pixels[i + 2] = Math.max(0, Math.min(255, Math.round(255 * Math.min(1, t * t * (1.14 + fresnel)))));
      }
    }
    return pixels;
  }

  // Exact 3D Fresnel rounded-capsule bevel highlight texture (LRU cache max 12)
  function refletCapsule(largeur, hauteur, ratio = 1) {
    if (typeof document === 'undefined') return '';
    const dpr = Math.max(1, Math.min(2, Number(ratio) || 1));
    const w = Math.max(4, Math.round(largeur * dpr));
    const h = Math.max(4, Math.round(hauteur * dpr));
    const key = `${w}x${h}`;
    const hit = reflectionCache.get(key);
    if (hit) {
      reflectionCache.delete(key);
      reflectionCache.set(key, hit);
      return hit;
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const pixels = ctx.createImageData(w, h);
    const r = h / 2;
    const axe = Math.max(0, w / 2 - r);
    const bord = Math.max(1, r * 0.39);
    const bande = v => 1 / (1 + v * v);

    for (let y = 0; y < h; y++) {
      const py = y + 0.5 - r;
      for (let x = 0; x < w; x++) {
        const px = x + 0.5 - w / 2;
        const dx = px - Math.max(-axe, Math.min(axe, px));
        const distance = Math.sqrt(dx * dx + py * py);
        const d = r - distance;
        if (d < 0 || !distance) continue;

        const pente = Math.pow(Math.max(0, 1 - d / bord), 2);
        const nz = Math.sqrt(Math.max(0, 1 - pente * pente));
        const k = (2 * nz * pente) / distance;
        const rx = dx * k;
        const ry = py * k;
        const rz = 2 * nz * nz - 1;
        const u = px / w;

        const fresnel = 0.04 + 0.96 * Math.pow(1 - nz, 5);
        const haut = bande((rx + u + 0.32) * 2.8) * bande((rz + 0.41) * 3.2) * Math.max(0, -ry);
        const bas = bande((rx + u - 0.33) * 3.6) * bande((rz + 0.28) * 3.7) * Math.max(0, ry);
        const lustre = bande((rz - 0.54) * 4) * Math.max(0, -ry - rx * 0.6);
        const rebord = (0.13 + 0.17 * Math.max(0, -py / distance)) * bande((d / dpr) * 1.5);
        const reflet = fresnel * 0.86 + rebord + haut * 0.54 + bas * 0.37 + lustre * 0.1;
        const ombre = 0.115 * bande((rz - 0.61) * 3.4) * Math.max(0, ry + rx * 0.5);
        const i = (y * w + x) * 4;
        const blanc = reflet / (reflet + ombre || 1);

        pixels.data[i] = Math.min(255, Math.round(241 * blanc + 14 * bas));
        pixels.data[i + 1] = Math.min(255, Math.round(248 * blanc));
        pixels.data[i + 2] = Math.min(255, Math.round(255 * blanc));
        pixels.data[i + 3] = Math.min(255, Math.round(255 * Math.min(0.94, reflet + ombre) * Math.min(1, d + 0.5)));
      }
    }

    ctx.putImageData(pixels, 0, 0);
    const dataUrl = `url(${canvas.toDataURL('image/png')})`;
    if (reflectionCache.size >= 12) {
      reflectionCache.delete(reflectionCache.keys().next().value);
    }
    reflectionCache.set(key, dataUrl);
    return dataUrl;
  }

  function supportsSvgBackdropFilter() {
    if (typeof navigator === 'undefined' || typeof CSS === 'undefined' || typeof CSS.supports !== 'function') {
      return false;
    }
    return /Chrome\/\d+/.test(navigator.userAgent) && CSS.supports('backdrop-filter', 'blur(2px) url(#test)');
  }

  function mountLiquidGlass(container) {
    if (!container || typeof document === 'undefined') {
      return { refresh() {}, destroy() {} };
    }

    const ns = 'http://www.w3.org/2000/svg';
    const useSvgFilter = supportsSvgBackdropFilter();
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'aero-lg-defs');
    const defs = document.createElementNS(ns, 'defs');
    svg.appendChild(defs);
    container.appendChild(svg);

    const TARGET_SEL = '.aero-lg-bubble, .aero-lg-pill, .aero-lg-circle, .aero-lg-dock, .aero-lg-verre';
    const filters = new Map();
    const freeKeys = new Set();
    const tracked = new Set();
    const activeKeyByEl = new Map();

    const buildFilter = (w, h, rayon, doublePass) => {
      const echelle = Math.min(doublePass ? 2 : 1, 420 / Math.max(w, h), Math.sqrt(40000 / Math.max(1, w * h)));
      const l = Math.max(8, Math.round(w * echelle));
      const ht = Math.max(8, Math.round(h * echelle));
      const canvas = document.createElement('canvas');
      canvas.width = l;
      canvas.height = ht;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.putImageData(new ImageData(carteOptique(l, ht, rayon * echelle), l, ht), 0, 0);
      const diametre = Math.min(68, rayon * 2);

      const filter = document.createElementNS(ns, 'filter');
      filter.id = `aero-lg-${++filterSeq}`;
      filter.setAttribute('color-interpolation-filters', 'sRGB');
      filter.setAttribute('x', '0');
      filter.setAttribute('y', '0');
      filter.setAttribute('width', '100%');
      filter.setAttribute('height', '100%');

      const feImage = document.createElementNS(ns, 'feImage');
      feImage.setAttribute('preserveAspectRatio', 'none');
      feImage.setAttribute('result', 'carte');
      feImage.setAttribute('href', canvas.toDataURL('image/png'));

      const feDisp = document.createElementNS(ns, 'feDisplacementMap');
      feDisp.setAttribute('in', 'SourceGraphic');
      feDisp.setAttribute('in2', 'carte');
      feDisp.setAttribute('xChannelSelector', 'R');
      feDisp.setAttribute('yChannelSelector', 'G');
      feDisp.setAttribute('scale', String((diametre * 1.08).toFixed(2)));
      feDisp.setAttribute('result', 'transmis');

      filter.append(feImage, feDisp);

      if (doublePass) {
        const feRefl = document.createElementNS(ns, 'feDisplacementMap');
        feRefl.setAttribute('in', 'SourceGraphic');
        feRefl.setAttribute('in2', 'carte');
        feRefl.setAttribute('xChannelSelector', 'R');
        feRefl.setAttribute('yChannelSelector', 'G');
        feRefl.setAttribute('scale', String((diametre * 1.9).toFixed(2)));
        feRefl.setAttribute('result', 'reflechi');

        const feMat = document.createElementNS(ns, 'feColorMatrix');
        feMat.setAttribute('in', 'carte');
        feMat.setAttribute('values', '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0.31 0 0');
        feMat.setAttribute('result', 'intensite');

        const feComp = document.createElementNS(ns, 'feComposite');
        feComp.setAttribute('in', 'reflechi');
        feComp.setAttribute('in2', 'intensite');
        feComp.setAttribute('operator', 'in');
        feComp.setAttribute('result', 'reflet');

        const feBlend = document.createElementNS(ns, 'feBlend');
        feBlend.setAttribute('in', 'reflet');
        feBlend.setAttribute('in2', 'transmis');
        feBlend.setAttribute('mode', 'screen');

        filter.append(feRefl, feMat, feComp, feBlend);
      }

      defs.appendChild(filter);
      return filter;
    };

    const releaseEl = el => {
      const key = activeKeyByEl.get(el);
      if (!key) return;
      el.style.removeProperty('--verre-local');
      el.style.removeProperty('--reflet-3d');
      activeKeyByEl.delete(el);
      if (filters.has(key) && ![...activeKeyByEl.values()].includes(key)) {
        freeKeys.add(key);
      }
      if (freeKeys.size > 24) {
        const oldest = freeKeys.keys().next().value;
        filters.get(oldest)?.remove();
        filters.delete(oldest);
        freeKeys.delete(oldest);
      }
    };

    const updateElement = el => {
      if (!el || !el.isConnected) return;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w < 16 || h < 16) {
        releaseEl(el);
        return;
      }

      // Reserve heavy SVG feDisplacementMap refraction strictly for Jamal's floating dock
      // so dozens of cards/pills/bubbles over WebGL or canvas stay on fast native GPU backdrop-filter.
      const isDock = el.classList.contains('aero-lg-dock');
      if (!isDock) {
        releaseEl(el);
        el.style.removeProperty('--reflet-3d');
        el.style.removeProperty('--verre-local');
        return;
      }

      if (!useSvgFilter) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const refl = refletCapsule(w, h, dpr);
        if (refl) el.style.setProperty('--reflet-3d', refl);
        el.style.setProperty('--verre-local', 'blur(12px) saturate(1.65) brightness(var(--aero-lg-bright, 0.96))');
        return;
      }

      const cs = getComputedStyle(el);
      const rawRadius = cs.borderTopLeftRadius || '20px';
      const parsedR = rawRadius.endsWith('%')
        ? (Math.min(w, h) * parseFloat(rawRadius)) / 100
        : (parseFloat(rawRadius) || 20);
      const rayon = Math.max(2, Math.min(w / 2, h / 2, parsedR));
      const key = `${w}x${h}r${Math.round(rayon * 2)}d`;

      if (activeKeyByEl.get(el) === key) return;
      releaseEl(el);

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const refl = refletCapsule(w, h, dpr);
      if (refl) el.style.setProperty('--reflet-3d', refl);

      const filter = filters.get(key) || buildFilter(w, h, rayon, true);
      if (!filter) return;
      filters.set(key, filter);
      freeKeys.delete(key);
      activeKeyByEl.set(el, key);

      el.style.setProperty(
        '--verre-local',
        `blur(3.1px) url(#${filter.id}) saturate(1.28) brightness(var(--aero-lg-bright, 0.92))`
      );
    };

    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(entries => {
          for (const entry of entries) updateElement(entry.target);
        })
      : null;

    const observeEl = el => {
      if (!(el instanceof HTMLElement) || tracked.has(el)) return;
      tracked.add(el);
      if (ro) ro.observe(el, { box: 'border-box' });
      updateElement(el);
    };

    const scan = node => {
      if (!node || !(node instanceof HTMLElement)) return;
      if (node.matches(TARGET_SEL)) observeEl(node);
      node.querySelectorAll(TARGET_SEL).forEach(observeEl);
    };

    const mo = typeof MutationObserver !== 'undefined'
      ? new MutationObserver(mutations => {
          let needsPrune = false;
          for (const m of mutations) {
            if (m.target instanceof SVGElement) continue;
            if (m.type === 'attributes') {
              const el = m.target;
              if (el instanceof HTMLElement && !tracked.has(el) && el.matches(TARGET_SEL)) {
                observeEl(el);
              }
              continue;
            }
            for (const n of m.addedNodes) {
              if (n instanceof HTMLElement) scan(n);
            }
            if (m.removedNodes.length) needsPrune = true;
          }
          if (needsPrune) {
            for (const el of tracked) {
              if (el.isConnected) continue;
              tracked.delete(el);
              if (ro) ro.unobserve(el);
              releaseEl(el);
            }
          }
        })
      : null;

    scan(container);
    if (mo) mo.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

    // Interactive .verre-vivant tactile swell + specular light following pointer
    const HOLD_MS = 140;
    const DRAG_PX = 6;
    const BOUNCE_MS = 520;
    let activeTouch = null;
    const bounceTimers = new WeakMap();

    const trackPointer = (el, x, y) => {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) return;
      el.style.setProperty('--doigt-x', `${Math.min(100, Math.max(0, (100 * (x - b.left)) / b.width)).toFixed(1)}%`);
      el.style.setProperty('--doigt-y', `${Math.min(100, Math.max(0, (100 * (y - b.top)) / b.height)).toFixed(1)}%`);
    };

    const swell = t => {
      if (t.swollen) return;
      t.swollen = true;
      clearTimeout(bounceTimers.get(t.el));
      t.el.removeAttribute('data-rebond');
      t.el.setAttribute('data-touche', '');
    };

    const onDown = ev => {
      if (activeTouch || ev.button !== 0 || ev.isPrimary === false) return;
      const el = ev.target?.closest?.('.verre-vivant');
      if (!el || !container.contains(el)) return;
      trackPointer(el, ev.clientX, ev.clientY);
      const t = { el, pointerId: ev.pointerId, x: ev.clientX, y: ev.clientY, start: performance.now(), swollen: false, timer: 0 };
      t.timer = setTimeout(() => swell(t), HOLD_MS);
      activeTouch = t;
    };

    const onMove = ev => {
      if (document.hidden || window.__aeroAppHidden) return;
      if (!activeTouch || ev.pointerId !== activeTouch.pointerId) return;
      trackPointer(activeTouch.el, ev.clientX, ev.clientY);
      const dist = Math.hypot(ev.clientX - activeTouch.x, ev.clientY - activeTouch.y);
      if (!activeTouch.swollen && (performance.now() - activeTouch.start >= HOLD_MS || dist > DRAG_PX)) {
        swell(activeTouch);
      }
    };

    const onUp = ev => {
      if (!activeTouch || ev.pointerId !== activeTouch.pointerId) return;
      const t = activeTouch;
      activeTouch = null;
      clearTimeout(t.timer);
      if (!t.swollen) return;
      t.el.removeAttribute('data-touche');
      t.el.setAttribute('data-rebond', '');
      bounceTimers.set(t.el, setTimeout(() => t.el.removeAttribute('data-rebond'), BOUNCE_MS));
    };

    container.addEventListener('pointerdown', onDown, true);
    container.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);

    return {
      refresh() {
        scan(container);
        for (const el of tracked) updateElement(el);
      },
      destroy() {
        if (activeTouch) {
          clearTimeout(activeTouch.timer);
          activeTouch = null;
        }
        container.removeEventListener('pointerdown', onDown, true);
        container.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
        if (mo) mo.disconnect();
        if (ro) ro.disconnect();
        for (const el of [...tracked]) releaseEl(el);
        tracked.clear();
        filters.clear();
        freeKeys.clear();
        svg.remove();
      }
    };
  }

  // Faithful port of Jamal's lentille.js (elastic sliding droplet for docks & segmented selectors)
  function mountSlidingLens(rowEl, { itemSel, lensSel, initialIndex = 0, onChoose } = {}) {
    if (!rowEl || typeof document === 'undefined') {
      return { setIndex() {}, destroy() {} };
    }
    const GRAB_PX = 6;
    const lens = rowEl.querySelector(lensSel);
    if (!lens) return { setIndex() {}, destroy() {} };

    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const opts = ac ? { signal: ac.signal } : undefined;
    const items = () => [...rowEl.querySelectorAll(itemSel)];
    let target = Math.max(0, initialIndex | 0);
    let gesture = null;
    let grabX = null;
    let skipClick = false;
    let skipTimer = null;

    const rects = () => items().map(e => ({ left: e.offsetLeft, width: e.offsetWidth }));

    const nearest = x => {
      const rs = rects();
      let best = 0;
      let bestDist = Infinity;
      rs.forEach((r, idx) => {
        const d = Math.abs(r.left + r.width / 2 - x);
        if (d < bestDist) { bestDist = d; best = idx; }
      });
      return best;
    };

    const paint = () => {
      const rs = rects();
      if (!rs.length) return;
      let left;
      let width;
      let lit;
      if (grabX !== null) {
        lit = nearest(grabX);
        width = rs[lit].width;
        const min = rs[0].left + width / 2;
        const max = rs[rs.length - 1].left + rs[rs.length - 1].width - width / 2;
        left = Math.min(max, Math.max(min, grabX)) - width / 2;
      } else {
        target = Math.max(0, Math.min(rs.length - 1, target));
        lit = target;
        ({ left, width } = rs[lit]);
      }
      lens.style.translate = `${left}px 0`;
      lens.style.width = `${width}px`;
      lens.classList.toggle('is-saisie', grabX !== null);
      lens.classList.toggle('sans-transition', grabX !== null);
      items().forEach((el, idx) => {
        el.classList.toggle('is-active', idx === lit);
        if (idx === target) el.setAttribute('aria-current', 'true');
        else el.removeAttribute('aria-current');
      });
    };

    const stretch = () => {
      lens.dataset.etire = lens.dataset.etire === 'a' ? 'b' : 'a';
    };

    const setIndex = (idx, silent = false, byPointer = false) => {
      const list = items();
      if (!list.length) return;
      const clamped = Math.max(0, Math.min(list.length - 1, idx | 0));
      if (clamped !== target && !byPointer) stretch();
      target = clamped;
      paint();
      if (!silent && typeof onChoose === 'function') onChoose(target);
    };

    const onRowClick = ev => {
      if (skipClick) return;
      const btn = ev.target?.closest?.(itemSel);
      if (!btn || !rowEl.contains(btn)) return;
      const idx = items().indexOf(btn);
      if (idx >= 0 && idx !== target) setIndex(idx, false, false);
    };

    const onDown = ev => {
      if (ev.button !== 0 || ev.isPrimary === false || gesture) return;
      gesture = { x: ev.clientX, id: ev.pointerId, moved: false };
    };

    const onMove = ev => {
      if (!gesture || gesture.id !== ev.pointerId) return;
      if (!gesture.moved && Math.abs(ev.clientX - gesture.x) < GRAB_PX) return;
      if (!gesture.moved) {
        gesture.moved = true;
        try { rowEl.setPointerCapture(ev.pointerId); } catch {}
      }
      const box = rowEl.getBoundingClientRect();
      grabX = ((ev.clientX - box.left) * rowEl.offsetWidth) / (box.width || 1);
      paint();
    };

    const finish = (ev, cancelled) => {
      const g = gesture;
      if (!g || g.id !== ev.pointerId) return;
      gesture = null;
      if (!g.moved || grabX === null) return;
      const idx = nearest(grabX);
      grabX = null;
      if (cancelled) { paint(); return; }
      skipClick = true;
      if (skipTimer) clearTimeout(skipTimer);
      skipTimer = setTimeout(() => { skipClick = false; }, 0);
      if (idx !== target) setIndex(idx, false, true);
      else paint();
    };

    const onUp = ev => finish(ev, false);
    const onCancel = ev => finish(ev, true);
    const onLost = ev => { if (ev.target === rowEl) finish(ev, true); };
    const onBlur = () => { if (gesture) finish({ pointerId: gesture.id }, true); };

    rowEl.addEventListener('click', onRowClick, opts);
    rowEl.addEventListener('pointerdown', onDown, opts);
    rowEl.addEventListener('pointermove', onMove, opts);
    rowEl.addEventListener('pointerup', onUp, opts);
    rowEl.addEventListener('pointercancel', onCancel, opts);
    rowEl.addEventListener('lostpointercapture', onLost, opts);
    window.addEventListener('blur', onBlur, opts);
    window.addEventListener('pointerup', onUp, opts);
    window.addEventListener('pointercancel', onCancel, opts);

    const snapNoAnim = () => {
      lens.style.transition = 'none';
      paint();
      lens.getBoundingClientRect();
      lens.style.transition = '';
    };

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(snapNoAnim);
      ro.observe(rowEl);
    }
    snapNoAnim();

    return {
      setIndex,
      destroy() {
        if (skipTimer) clearTimeout(skipTimer);
        if (ro) ro.disconnect();
        if (ac) ac.abort();
      }
    };
  }

  return {
    carteOptique,
    refletCapsule,
    mountLiquidGlass,
    mountSlidingLens
  };
}));
