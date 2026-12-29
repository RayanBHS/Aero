// =============================================
// AERO BROWSER — 100% Offline QR Code Generator
// ISO/IEC 18004 · Byte Mode · EC Level L · Versions 1–10 (up to 271 UTF-8 bytes)
// =============================================
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.AeroQrCode = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  // [version, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignmentCenters]
  const VERSION_SPECS = [
    null,
    [1, 7, 1, 19, 0, 0, []],
    [2, 10, 1, 34, 0, 0, [6, 18]],
    [3, 15, 1, 55, 0, 0, [6, 22]],
    [4, 20, 1, 80, 0, 0, [6, 26]],
    [5, 26, 1, 108, 0, 0, [6, 30]],
    [6, 18, 2, 68, 0, 0, [6, 34]],
    [7, 20, 2, 78, 0, 0, [6, 22, 38]],
    [8, 24, 2, 97, 0, 0, [6, 24, 42]],
    [9, 30, 2, 116, 0, 0, [6, 26, 46]],
    [10, 18, 2, 68, 2, 69, [6, 28, 50]]
  ];

  // GF(256) with primitive polynomial 0x11d
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGf() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  }());

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = new Uint8Array([1]);
    for (let i = 0; i < degree; i++) {
      const next = new Uint8Array(poly.length + 1);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const rem = new Uint8Array(data.length + ecLen);
    rem.set(data);
    for (let i = 0; i < data.length; i++) {
      const coef = rem[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          rem[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return rem.subarray(data.length);
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str);
    }
    return Uint8Array.from(Buffer.from(str, 'utf8'));
  }

  function chooseVersion(byteLen) {
    for (let v = 1; v <= 10; v++) {
      const spec = VERSION_SPECS[v];
      const totalData = spec[2] * spec[3] + spec[4] * spec[5];
      const countBits = v <= 9 ? 8 : 16;
      const capBytes = Math.floor((totalData * 8 - 4 - countBits) / 8);
      if (byteLen <= capBytes) return v;
    }
    return 0;
  }

  function pushBits(bits, val, len) {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  }

  function encodeDataCodewords(bytes, spec) {
    const [version, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = spec;
    const totalData = g1Blocks * g1Data + g2Blocks * g2Data;
    const countBits = version <= 9 ? 8 : 16;
    const bits = [];

    pushBits(bits, 0b0100, 4); // Byte mode
    pushBits(bits, bytes.length, countBits);
    for (let i = 0; i < bytes.length; i++) {
      pushBits(bits, bytes[i], 8);
    }

    const totalBits = totalData * 8;
    const termLen = Math.min(4, totalBits - bits.length);
    pushBits(bits, 0, termLen);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = new Uint8Array(totalData);
    const len = bits.length / 8;
    for (let i = 0; i < len; i++) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
      data[i] = b;
    }
    const pads = [0xec, 0x11];
    for (let i = len, p = 0; i < totalData; i++, p = (p + 1) & 1) {
      data[i] = pads[p];
    }

    // Split into blocks and compute RS ECC
    const blocks = [];
    const ecs = [];
    let offset = 0;
    for (let i = 0; i < g1Blocks; i++) {
      const blk = data.subarray(offset, offset + g1Data);
      blocks.push(blk);
      ecs.push(rsRemainder(blk, ecPerBlock));
      offset += g1Data;
    }
    for (let i = 0; i < g2Blocks; i++) {
      const blk = data.subarray(offset, offset + g2Data);
      blocks.push(blk);
      ecs.push(rsRemainder(blk, ecPerBlock));
      offset += g2Data;
    }

    // Interleave data codewords then EC codewords
    const out = [];
    const maxDataLen = Math.max(g1Data, g2Data);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < blocks.length; b++) {
        if (i < blocks[b].length) out.push(blocks[b][i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (let b = 0; b < ecs.length; b++) {
        out.push(ecs[b][i]);
      }
    }
    return new Uint8Array(out);
  }

  function formatInfoBits(maskId) {
    // EC Level L = 01
    const data = (0b01 << 3) | maskId;
    let rem = data << 10;
    const poly = 0x537;
    for (let i = 14; i >= 10; i--) {
      if ((rem >>> i) & 1) rem ^= poly << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function versionInfoBits(version) {
    let rem = version << 12;
    const poly = 0x1f25;
    for (let i = 17; i >= 12; i--) {
      if ((rem >>> i) & 1) rem ^= poly << (i - 12);
    }
    return (version << 12) | rem;
  }

  function makeMaskFn(id) {
    switch (id) {
      case 0: return (r, c) => ((r + c) & 1) === 0;
      case 1: return (r) => (r & 1) === 0;
      case 2: return (_, c) => (c % 3) === 0;
      case 3: return (r, c) => ((r + c) % 3) === 0;
      case 4: return (r, c) => ((Math.floor(r / 2) + Math.floor(c / 3)) & 1) === 0;
      case 5: return (r, c) => (((r * c) & 1) + ((r * c) % 3)) === 0;
      case 6: return (r, c) => ((((r * c) & 1) + ((r * c) % 3)) & 1) === 0;
      default: return (r, c) => ((((r + c) & 1) + ((r * c) % 3)) & 1) === 0;
    }
  }

  function buildBaseMatrix(version, alignCenters) {
    const size = version * 4 + 17;
    const modules = new Uint8Array(size * size);
    const isFunc = new Uint8Array(size * size);
    const set = (r, c, dark) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      modules[r * size + c] = dark ? 1 : 0;
      isFunc[r * size + c] = 1;
    };

    const drawFinder = (top, left) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = top + dr;
          const c = left + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark = inOuter && (
            dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
          );
          set(r, c, dark);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      const dark = (i & 1) === 0;
      set(6, i, dark);
      set(i, 6, dark);
    }

    // Alignment patterns
    for (let i = 0; i < alignCenters.length; i++) {
      for (let j = 0; j < alignCenters.length; j++) {
        const cr = alignCenters[i];
        const cc = alignCenters[j];
        if (isFunc[cr * size + cc]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            set(cr + dr, cc + dc, dark);
          }
        }
      }
    }

    // Reserve format info strips & dark module
    for (let i = 0; i < 9; i++) {
      if (i !== 6) {
        set(8, i, false);
        set(i, 8, false);
      }
    }
    for (let i = 0; i < 8; i++) {
      set(8, size - 1 - i, false);
      set(size - 1 - i, 8, false);
    }
    set(size - 8, 8, true); // Dark module

    // Version info for v >= 7
    if (version >= 7) {
      const bits = versionInfoBits(version);
      for (let i = 0; i < 18; i++) {
        const dark = ((bits >>> i) & 1) === 1;
        const r = Math.floor(i / 3);
        const c = size - 11 + (i % 3);
        set(r, c, dark);
        set(c, r, dark);
      }
    }

    return { size, modules, isFunc };
  }

  function applyFormatInfo(modules, size, maskId) {
    const bits = formatInfoBits(maskId);
    const bit = i => ((bits >>> i) & 1) === 1;
    // Top-left around finder
    const tlCoords = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
    ];
    for (let i = 0; i < 15; i++) {
      const v = bit(14 - i) ? 1 : 0;
      modules[tlCoords[i][0] * size + tlCoords[i][1]] = v;
    }
    // Bottom-left and top-right
    for (let i = 0; i < 7; i++) {
      modules[(size - 1 - i) * size + 8] = bit(14 - i) ? 1 : 0;
    }
    for (let i = 7; i < 15; i++) {
      modules[8 * size + (size - 15 + i)] = bit(14 - i) ? 1 : 0;
    }
  }

  function computePenalty(modules, size) {
    let penalty = 0;
    // Rule 1: runs of 5+ same color in rows and columns
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (modules[r * size + c] === modules[r * size + c - 1]) {
          run++;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty += 1;
        } else {
          run = 1;
        }
      }
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (modules[r * size + c] === modules[(r - 1) * size + c]) {
          run++;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty += 1;
        } else {
          run = 1;
        }
      }
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = modules[r * size + c];
        if (v === modules[r * size + c + 1] && v === modules[(r + 1) * size + c] && v === modules[(r + 1) * size + c + 1]) {
          penalty += 3;
        }
      }
    }
    // Rule 4: dark ratio balance
    let dark = 0;
    for (let i = 0; i < modules.length; i++) dark += modules[i];
    const percent = (dark * 100) / modules.length;
    penalty += Math.floor(Math.abs(percent - 50) / 5) * 10;
    return penalty;
  }

  function encodeQrMatrix(text) {
    const str = typeof text === 'string' ? text : '';
    if (!str) return null;
    const bytes = utf8Bytes(str);
    const version = chooseVersion(bytes.length);
    if (!version) return null;

    const spec = VERSION_SPECS[version];
    const codewords = encodeDataCodewords(bytes, spec);
    const { size, modules: base, isFunc } = buildBaseMatrix(version, spec[6]);

    // Place data bits in zigzag column pairs
    let bitIdx = 0;
    const totalDataBits = codewords.length * 8;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? (size - 1 - step) : step;
        for (let k = 0; k < 2; k++) {
          const c = right - k;
          const idx = r * size + c;
          if (isFunc[idx]) continue;
          let bit = 0;
          if (bitIdx < totalDataBits) {
            bit = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          base[idx] = bit;
        }
      }
      upward = !upward;
    }

    // Choose lowest-penalty mask among 0..7
    let bestModules = null;
    let bestPenalty = Infinity;
    for (let maskId = 0; maskId < 8; maskId++) {
      const candidate = new Uint8Array(base);
      const maskFn = makeMaskFn(maskId);
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const idx = r * size + c;
          if (!isFunc[idx] && maskFn(r, c)) {
            candidate[idx] ^= 1;
          }
        }
      }
      applyFormatInfo(candidate, size, maskId);
      const pen = computePenalty(candidate, size);
      if (pen < bestPenalty) {
        bestPenalty = pen;
        bestModules = candidate;
      }
    }

    return { version, size, modules: bestModules };
  }

  function renderQrToCanvas(canvas, text, opts = {}) {
    if (!canvas || typeof canvas.getContext !== 'function') return false;
    const matrix = encodeQrMatrix(text);
    if (!matrix) return false;
    const scale = Math.max(2, Math.min(16, Number(opts.scale) || 6));
    const margin = Math.max(2, Math.min(8, Number(opts.margin) || 4));
    const dark = opts.dark || '#09090b';
    const light = opts.light || '#ffffff';
    const dim = (matrix.size + margin * 2) * scale;
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = dark;
    for (let r = 0; r < matrix.size; r++) {
      for (let c = 0; c < matrix.size; c++) {
        if (matrix.modules[r * matrix.size + c]) {
          ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
        }
      }
    }
    return true;
  }

  return { encodeQrMatrix, renderQrToCanvas };
}));
