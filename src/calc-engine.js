// =============================================
// AERO BROWSER — Safe Scientific Math Engine (No eval/Function)
// Casio fx-92 / TI-83 style precedence + exact symbolic S⇔D
// =============================================
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AeroCalcEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FUNCTIONS = new Set([
    'sin', 'cos', 'tan',
    'arcsin', 'asin', 'arccos', 'acos', 'arctan', 'atan',
    'sqrt', 'cbrt', 'log', 'ln', 'abs', 'exp',
    'ncr', 'npr', 'mod'
  ]);

  const CONSTANTS = {
    pi: Math.PI,
    e: Math.E
  };

  function gcd(a, b) {
    let x = Math.abs(Math.round(a));
    let y = Math.abs(Math.round(b));
    while (y) {
      const t = y;
      y = x % y;
      x = t;
    }
    return x || 1;
  }

  function factorial(n) {
    if (!Number.isFinite(n) || n < 0 || Math.abs(n - Math.round(n)) > 1e-12) {
      throw new Error('MATH');
    }
    const k = Math.round(n);
    if (k > 170) throw new Error('MATH');
    let res = 1;
    for (let i = 2; i <= k; i++) res *= i;
    return res;
  }

  function nCr(n, k) {
    if (!Number.isFinite(n) || !Number.isFinite(k)) throw new Error('MATH');
    const ni = Math.round(n);
    const ki = Math.round(k);
    if (Math.abs(n - ni) > 1e-12 || Math.abs(k - ki) > 1e-12 || ni < 0 || ki < 0 || ki > ni) {
      throw new Error('MATH');
    }
    return Math.round(factorial(ni) / (factorial(ki) * factorial(ni - ki)));
  }

  function nPr(n, k) {
    if (!Number.isFinite(n) || !Number.isFinite(k)) throw new Error('MATH');
    const ni = Math.round(n);
    const ki = Math.round(k);
    if (Math.abs(n - ni) > 1e-12 || Math.abs(k - ki) > 1e-12 || ni < 0 || ki < 0 || ki > ni) {
      throw new Error('MATH');
    }
    return Math.round(factorial(ni) / factorial(ni - ki));
  }

  function toRad(angle, mode) {
    if (mode === 'DEG') return angle * (Math.PI / 180);
    if (mode === 'GRAD') return angle * (Math.PI / 200);
    return angle;
  }

  function fromRad(rad, mode) {
    if (mode === 'DEG') return rad * (180 / Math.PI);
    if (mode === 'GRAD') return rad * (200 / Math.PI);
    return rad;
  }

  const SUP_TO_ASCII = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
    '⁻': '-', '⁺': '+', 'ˣ': 'x', 'ⁿ': 'n', '⁽': '(', '⁾': ')'
  };

  function normalizeSource(raw) {
    return String(raw || '')
      .replace(/\s+/g, '')
      .replace(/[×·]/g, '*')
      .replace(/[÷]/g, '/')
      .replace(/[−–]/g, '-')
      .replace(/π/g, 'pi')
      .replace(/√/g, 'sqrt')
      .replace(/∛/g, 'cbrt')
      .replace(/Rép/gi, 'ans')
      .replace(/Ans/gi, 'ans')
      .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ˣⁿ⁽⁾]+/g, run => {
        let plain = '';
        for (const ch of run) plain += SUP_TO_ASCII[ch] || '';
        if (!plain) return '';
        return plain.length === 1 && /[0-9a-zA-Z]/.test(plain) ? `^${plain}` : `^(${plain})`;
      })
      .replace(/,/g, ',');
  }

  function tokenize(raw) {
    const s = normalizeSource(raw);
    if (!s) throw new Error('SYNTAX');
    const tokens = [];
    let i = 0;

    while (i < s.length) {
      const ch = s[i];

      if (/[0-9.]/.test(ch)) {
        let num = '';
        let dots = 0;
        while (i < s.length && (/[0-9]/.test(s[i]) || (s[i] === '.' && dots === 0))) {
          if (s[i] === '.') dots++;
          num += s[i++];
        }
        // Scientific notation e.g. 1.5E-3 or 2e4 (only when E/e followed by digit or +/-digit)
        if (i < s.length && (s[i] === 'E' || (s[i] === 'e' && /^[+-]?[0-9]/.test(s.slice(i + 1))))) {
          num += 'e';
          i++;
          if (i < s.length && (s[i] === '+' || s[i] === '-')) num += s[i++];
          let expDigits = 0;
          while (i < s.length && /[0-9]/.test(s[i])) {
            num += s[i++];
            expDigits++;
          }
          if (expDigits === 0) throw new Error('SYNTAX');
        }
        const val = Number(num);
        if (!Number.isFinite(val)) throw new Error('MATH');
        tokens.push({ type: 'num', value: val });
        continue;
      }

      if (/[a-zA-Z]/.test(ch)) {
        let ident = '';
        while (i < s.length && /[a-zA-Z]/.test(s[i])) ident += s[i++];
        const low = ident.toLowerCase();
        let peek = i;
        while (peek < s.length && /\s/.test(s[peek])) peek++;
        if (low === 'mod' && s[peek] !== '(') {
          tokens.push({ type: 'op', value: 'mod' });
        } else if (FUNCTIONS.has(low)) {
          tokens.push({ type: 'fn', value: low });
        } else if (low === 'pi' || low === 'e' || low === 'ans' || low === 'm' || low === 'x') {
          tokens.push({ type: 'ident', value: low });
        } else if (low === 'ncr' || low === 'npr') {
          tokens.push({ type: 'fn', value: low });
        } else if (low === 'mod') {
          tokens.push({ type: 'op', value: 'mod' });
        } else {
          // Support compact adjacent variables/constants like 2pix or ex
          let pos = 0;
          while (pos < low.length) {
            if (low.startsWith('pi', pos)) {
              tokens.push({ type: 'ident', value: 'pi' });
              pos += 2;
            } else if (low[pos] === 'e' || low[pos] === 'x' || low[pos] === 'm') {
              tokens.push({ type: 'ident', value: low[pos] });
              pos += 1;
            } else {
              throw new Error('SYNTAX');
            }
          }
        }
        continue;
      }

      if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
        tokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }
      if (ch === '!' || ch === '(' || ch === ')' || ch === ',' || ch === ';') {
        tokens.push({ type: ch === ';' ? ',' : ch, value: ch });
        i++;
        continue;
      }
      if (ch === '%') {
        tokens.push({ type: '%', value: '%' });
        i++;
        continue;
      }
      throw new Error('SYNTAX');
    }

    // Insert implicit multiplication tokens (e.g., 2pi -> 2*pi, 3(4+5) -> 3*(4+5), 2sin(30) -> 2*sin(30))
    const out = [];
    for (let k = 0; k < tokens.length; k++) {
      const cur = tokens[k];
      if (out.length) {
        const prev = out[out.length - 1];
        const prevEndsValue = prev.type === 'num' || prev.type === 'ident' || prev.type === ')' || prev.type === '!' || prev.type === '%';
        const curStartsValue = cur.type === 'num' || cur.type === 'ident' || cur.type === 'fn' || cur.type === '(';
        if (prevEndsValue && curStartsValue) {
          out.push({ type: 'op', value: '*' });
        }
      }
      out.push(cur);
    }
    return out;
  }

  function evaluateTokens(tokens, ctx) {
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseExpr() {
      let left = parseTerm();
      while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parseUnary();
      while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/' || peek().value === 'mod')) {
        const op = consume().value;
        const right = parseUnary();
        if (op === '*') left *= right;
        else if (op === '/') {
          if (Math.abs(right) === 0) throw new Error('MATH');
          left /= right;
        } else {
          if (Math.abs(right) === 0) throw new Error('MATH');
          left = left % right;
        }
      }
      return left;
    }

    // Casio/TI precedence: -3^2 === -(3^2) === -9, while (-3)^2 === 9
    function parseUnary() {
      if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const val = parseUnary();
        return op === '-' ? -val : val;
      }
      return parsePower();
    }

    function parsePower() {
      const base = parsePostfix();
      if (peek() && peek().type === 'op' && peek().value === '^') {
        consume();
        const exp = parseUnary();
        const res = Math.pow(base, exp);
        if (!Number.isFinite(res)) throw new Error('MATH');
        return res;
      }
      return base;
    }

    function parsePostfix() {
      let val = parsePrimary();
      while (peek() && (peek().type === '!' || peek().type === '%')) {
        const t = consume();
        if (t.type === '!') val = factorial(val);
        else val = val / 100;
      }
      return val;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error('SYNTAX');

      if (tok.type === 'num') {
        consume();
        return tok.value;
      }
      if (tok.type === 'ident') {
        consume();
        if (tok.value === 'pi') return CONSTANTS.pi;
        if (tok.value === 'e') return CONSTANTS.e;
        if (tok.value === 'ans') return Number(ctx.ans) || 0;
        if (tok.value === 'm') return Number(ctx.mem) || 0;
        if (tok.value === 'x') return Number(ctx.x) || 0;
        throw new Error('SYNTAX');
      }
      if (tok.type === 'fn') {
        const fn = consume().value;
        let args = [];
        if (peek() && peek().type === '(') {
          consume();
          if (peek() && peek().type !== ')') {
            args.push(parseExpr());
            while (peek() && peek().type === ',') {
              consume();
              args.push(parseExpr());
            }
          }
          if (!peek() || peek().type !== ')') throw new Error('SYNTAX');
          consume();
        } else {
          // Allow sin30, √9 etc.
          args.push(parseUnary());
        }
        return callFunction(fn, args, ctx.angleMode);
      }
      if (tok.type === '(') {
        consume();
        const val = parseExpr();
        if (!peek() || peek().type !== ')') throw new Error('SYNTAX');
        consume();
        return val;
      }
      throw new Error('SYNTAX');
    }

    const result = parseExpr();
    if (pos !== tokens.length) throw new Error('SYNTAX');
    if (!Number.isFinite(result)) throw new Error('MATH');
    return result;
  }

  function callFunction(fn, args, mode) {
    if (fn === 'ncr' || fn === 'npr' || fn === 'mod') {
      if (args.length !== 2) throw new Error('SYNTAX');
      if (fn === 'ncr') return nCr(args[0], args[1]);
      if (fn === 'npr') return nPr(args[0], args[1]);
      if (Math.abs(args[1]) === 0) throw new Error('MATH');
      return args[0] % args[1];
    }
    if (args.length !== 1) throw new Error('SYNTAX');
    const a = args[0];
    switch (fn) {
      case 'sin': {
        const r = Math.sin(toRad(a, mode));
        return Math.abs(r) < 1e-13 ? 0 : r;
      }
      case 'cos': {
        const r = Math.cos(toRad(a, mode));
        return Math.abs(r) < 1e-13 ? 0 : r;
      }
      case 'tan': {
        const c = Math.cos(toRad(a, mode));
        if (Math.abs(c) < 1e-13) throw new Error('MATH');
        const r = Math.tan(toRad(a, mode));
        return Math.abs(r) < 1e-13 ? 0 : r;
      }
      case 'arcsin':
      case 'asin': {
        if (a < -1 - 1e-12 || a > 1 + 1e-12) throw new Error('MATH');
        return fromRad(Math.asin(Math.max(-1, Math.min(1, a))), mode);
      }
      case 'arccos':
      case 'acos': {
        if (a < -1 - 1e-12 || a > 1 + 1e-12) throw new Error('MATH');
        return fromRad(Math.acos(Math.max(-1, Math.min(1, a))), mode);
      }
      case 'arctan':
      case 'atan':
        return fromRad(Math.atan(a), mode);
      case 'sqrt':
        if (a < 0) throw new Error('MATH');
        return Math.sqrt(a);
      case 'cbrt':
        return Math.cbrt(a);
      case 'log':
        if (a <= 0) throw new Error('MATH');
        return Math.log10(a);
      case 'ln':
        if (a <= 0) throw new Error('MATH');
        return Math.log(a);
      case 'abs':
        return Math.abs(a);
      case 'exp':
        return Math.exp(a);
      default:
        throw new Error('SYNTAX');
    }
  }

  function toFraction(x, maxDen = 10000, tol = 1e-9) {
    if (!Number.isFinite(x)) return null;
    const sign = x < 0 ? -1 : 1;
    const val = Math.abs(x);
    if (val < 1e-12) return { num: 0, den: 1 };
    let h1 = 1, h2 = 0, k1 = 0, k2 = 1;
    let b = val;
    for (let i = 0; i < 24; i++) {
      const a = Math.floor(b);
      const h = a * h1 + h2;
      const k = a * k1 + k2;
      if (k > maxDen) break;
      h2 = h1; h1 = h;
      k2 = k1; k1 = k;
      if (Math.abs(val - h1 / k1) <= tol * Math.max(1, val)) {
        const g = gcd(h1, k1);
        return { num: sign * (h1 / g), den: k1 / g };
      }
      const rem = b - a;
      if (rem < 1e-12) break;
      b = 1 / rem;
    }
    return null;
  }

  function formatExactSymbolic(value) {
    if (!Number.isFinite(value)) return null;
    const v = Math.abs(value) < 1e-12 ? 0 : value;
    if (v === 0) return '0';
    if (Math.abs(v - Math.round(v)) < 1e-11 && Math.abs(v) < 1e12) {
      return String(Math.round(v));
    }

    // 1. Clean rational fraction a/b
    const frac = toFraction(v, 10000, 1e-10);
    if (frac && frac.den > 1 && Math.abs(frac.num) < 1e6) {
      return `${frac.num}/${frac.den}`;
    }

    // 2. Clean rational multiple of π: kπ/d
    const piRatio = toFraction(v / Math.PI, 120, 1e-9);
    if (piRatio && piRatio.num !== 0 && Math.abs(piRatio.num) <= 24) {
      const sign = piRatio.num < 0 ? '-' : '';
      const absN = Math.abs(piRatio.num);
      const coeff = absN === 1 ? '' : String(absN);
      return piRatio.den === 1 ? `${sign}${coeff}π` : `${sign}${coeff}π/${piRatio.den}`;
    }

    // 3. Clean radical form a√r/d for common school radicals
    const radicals = [2, 3, 5, 6, 7, 10];
    for (const r of radicals) {
      const q = toFraction(v / Math.sqrt(r), 48, 1e-9);
      if (q && q.num !== 0 && Math.abs(q.num) <= 24) {
        const sign = q.num < 0 ? '-' : '';
        const absN = Math.abs(q.num);
        const coeff = absN === 1 ? '' : String(absN);
        return q.den === 1 ? `${sign}${coeff}√${r}` : `${sign}${coeff}√${r}/${q.den}`;
      }
    }
    return null;
  }

  function formatDecimal(value) {
    if (!Number.isFinite(value)) return 'Erreur Math';
    const v = Math.abs(value) < 1e-12 ? 0 : value;
    if (v === 0) return '0';
    const absV = Math.abs(v);
    if (absV >= 1e10 || absV < 1e-6) {
      const expStr = v.toExponential(8);
      const [mantRaw, expRaw] = expStr.split('e');
      const mant = mantRaw.replace(/\.?0+$/, '');
      const exp = parseInt(expRaw, 10);
      return `${mant}×10^${exp}`;
    }
    return Number(v.toPrecision(12)).toString();
  }

  function snapCleanNumber(v) {
    if (!Number.isFinite(v)) return v;
    if (Math.abs(v) < 1e-11) return 0;
    const rounded = Math.round(v);
    if (Math.abs(v - rounded) < 1e-9 && Math.abs(rounded) < 1e12) return rounded;
    return v;
  }

  function formatScalar(v) {
    const clean = snapCleanNumber(v);
    const decimal = formatDecimal(clean);
    const exact = formatExactSymbolic(clean) || decimal;
    return { value: clean, exact, decimal };
  }

  function formatComplexParts(reRaw, imRaw) {
    const re = Math.abs(reRaw) < 1e-10 ? 0 : snapCleanNumber(reRaw);
    const im = Math.abs(imRaw) < 1e-10 ? 0 : snapCleanNumber(imRaw);
    if (im === 0) {
      const s = formatScalar(re);
      return { re, im: 0, exact: s.exact, decimal: s.decimal, isComplex: false };
    }
    const fmt = (useExact) => {
      const absIm = Math.abs(im);
      const reStr = useExact ? (formatExactSymbolic(re) || formatDecimal(re)) : formatDecimal(re);
      const imStr = useExact ? (formatExactSymbolic(absIm) || formatDecimal(absIm)) : formatDecimal(absIm);
      const imPart = imStr === '1' ? 'i' : `${imStr}i`;
      if (re === 0) return im < 0 ? `-${imPart}` : imPart;
      return `${reStr} ${im < 0 ? '−' : '+'} ${imPart}`;
    };
    return { re, im, exact: fmt(true), decimal: fmt(false), isComplex: true };
  }

  function formatPolyText(coeffs) {
    const deg = coeffs.length - 1;
    const parts = [];
    for (let i = 0; i <= deg; i++) {
      const c = snapCleanNumber(coeffs[i]);
      if (Math.abs(c) < 1e-12) continue;
      const p = deg - i;
      const sign = c < 0 ? '−' : '+';
      const absC = Math.abs(c);
      const numStr = formatExactSymbolic(absC) || formatDecimal(absC);
      const coeffStr = (p > 0 && numStr === '1') ? '' : numStr;
      const varStr = p === 0 ? '' : p === 1 ? 'x' : p === 2 ? 'x²' : p === 3 ? 'x³' : `x^${p}`;
      if (parts.length === 0) {
        parts.push(c < 0 ? `−${coeffStr}${varStr}` : `${coeffStr}${varStr}`);
      } else {
        parts.push(`${sign} ${coeffStr}${varStr}`);
      }
    }
    return parts.length ? `${parts.join(' ')} = 0` : '0 = 0';
  }

  function polishCubicRoot(a, b, c, d, r0) {
    let x = r0;
    for (let i = 0; i < 6; i++) {
      const fx = ((a * x + b) * x + c) * x + d;
      const dfx = (3 * a * x + 2 * b) * x + c;
      if (Math.abs(dfx) < 1e-14) break;
      const next = x - fx / dfx;
      if (!Number.isFinite(next)) break;
      if (Math.abs(next - x) < 1e-14) { x = next; break; }
      x = next;
    }
    return snapCleanNumber(x);
  }

  function solvePolynomial(coeffsRaw) {
    if (!Array.isArray(coeffsRaw) || coeffsRaw.length === 0) {
      return { ok: false, code: 'SYNTAX', error: 'Coefficients invalides' };
    }
    const nums = coeffsRaw.map(Number);
    if (nums.some(c => !Number.isFinite(c))) {
      return { ok: false, code: 'MATH', error: 'Coefficients invalides' };
    }

    const scale = Math.max(1, ...nums.map(Math.abs));
    let start = 0;
    while (start < nums.length - 1 && Math.abs(nums[start]) < 1e-12 * scale) start++;
    const coeffs = nums.slice(start);
    const deg = coeffs.length - 1;
    const eqText = formatPolyText(coeffs);

    if (deg === 0) {
      const isZero = Math.abs(coeffs[0]) < 1e-12 * scale;
      return {
        ok: true,
        kind: isZero ? 'identity' : 'none',
        degree: 0,
        method: 'exact',
        equation: eqText,
        solutions: [],
        meta: {},
        steps: [
          isZero
            ? 'Égalité toujours vraie, quelle que soit la valeur de x.'
            : 'Égalité impossible : aucun réel ni complexe ne convient.'
        ],
        summary: isZero ? 'Infinité de solutions (∀x ∈ ℝ)' : 'Aucune solution'
      };
    }

    if (deg === 1) {
      const [a, b] = coeffs;
      const s = formatScalar(-b / a);
      return {
        ok: true,
        kind: 'roots',
        degree: 1,
        method: 'exact',
        equation: eqText,
        solutions: [{ label: 'x', value: s.value, im: 0, exact: s.exact, decimal: s.decimal, isComplex: false }],
        meta: {},
        steps: [
          `Équation linéaire du 1er degré : ${eqText}`,
          `x = −(${formatScalar(b).exact}) / (${formatScalar(a).exact}) = ${s.exact}`
        ],
        summary: '1 solution réelle exacte'
      };
    }

    if (deg === 2) {
      const [a, b, c] = coeffs;
      const rawDelta = b * b - 4 * a * c;
      const deltaTol = 1e-11 * Math.max(1, b * b, Math.abs(4 * a * c));
      const delta = Math.abs(rawDelta) <= deltaTol ? 0 : rawDelta;
      const deltaFmt = formatScalar(delta);
      const alpha = snapCleanNumber(-b / (2 * a));
      const beta = snapCleanNumber(a * alpha * alpha + b * alpha + c);
      const alphaFmt = formatScalar(alpha);
      const betaFmt = formatScalar(beta);
      const meta = {
        discriminant: deltaFmt,
        vertex: {
          xExact: alphaFmt.exact, xDecimal: alphaFmt.decimal,
          yExact: betaFmt.exact, yDecimal: betaFmt.decimal
        }
      };

      if (delta > 0) {
        const sqrtD = Math.sqrt(delta);
        const roots = [(-b - sqrtD) / (2 * a), (-b + sqrtD) / (2 * a)]
          .map(snapCleanNumber)
          .sort((u, v) => u - v);
        const s1 = formatScalar(roots[0]);
        const s2 = formatScalar(roots[1]);
        return {
          ok: true,
          kind: 'roots',
          degree: 2,
          method: 'exact',
          equation: eqText,
          solutions: [
            { label: 'x₁', value: s1.value, im: 0, exact: s1.exact, decimal: s1.decimal, isComplex: false },
            { label: 'x₂', value: s2.value, im: 0, exact: s2.exact, decimal: s2.decimal, isComplex: false }
          ],
          meta,
          steps: [
            `Δ = b² − 4ac = ${deltaFmt.exact} > 0`,
            `Sommet de la parabole : (${alphaFmt.exact} ; ${betaFmt.exact})`,
            `x₁, x₂ = (−b ± √Δ) / (2a)`
          ],
          summary: '2 solutions réelles distinctes'
        };
      }

      if (delta === 0) {
        const s0 = formatScalar(alpha);
        return {
          ok: true,
          kind: 'roots',
          degree: 2,
          method: 'exact',
          equation: eqText,
          solutions: [
            { label: 'x₀', value: s0.value, im: 0, exact: s0.exact, decimal: s0.decimal, isComplex: false, multiplicity: 2 }
          ],
          meta,
          steps: [
            'Δ = b² − 4ac = 0',
            `Racine double : x₀ = −b / (2a) = ${s0.exact}`
          ],
          summary: '1 solution réelle double'
        };
      }

      const imAbs = Math.sqrt(-delta) / Math.abs(2 * a);
      const z1 = formatComplexParts(alpha, imAbs);
      const z2 = formatComplexParts(alpha, -imAbs);
      return {
        ok: true,
        kind: 'complex',
        degree: 2,
        method: 'exact',
        equation: eqText,
        solutions: [
          { label: 'z₁', value: z1.re, im: z1.im, exact: z1.exact, decimal: z1.decimal, isComplex: true },
          { label: 'z₂', value: z2.re, im: z2.im, exact: z2.exact, decimal: z2.decimal, isComplex: true }
        ],
        meta,
        steps: [
          `Δ = b² − 4ac = ${deltaFmt.exact} < 0`,
          'Aucune solution réelle : 2 racines complexes conjuguées dans ℂ',
          `Sommet : (${alphaFmt.exact} ; ${betaFmt.exact})`
        ],
        summary: '2 solutions complexes conjuguées'
      };
    }

    if (deg === 3) {
      const [a, b, c, d] = coeffs;
      const B = b / a;
      const C = c / a;
      const D = d / a;
      const shift = B / 3;
      const p = C - (B * B) / 3;
      const q = (2 * B * B * B) / 27 - (B * C) / 3 + D;
      const disc = (q / 2) * (q / 2) + (p / 3) * (p / 3) * (p / 3);
      const discTol = 1e-12 * Math.max(1, (q / 2) * (q / 2), Math.abs((p / 3) * (p / 3) * (p / 3)));

      const steps = [`Équation cubique normalisée : ${eqText}`];
      const meta = {
        discriminant: formatScalar(-108 * disc)
      };

      if (disc > discTol) {
        const sqrtDisc = Math.sqrt(disc);
        const u = Math.cbrt(-q / 2 + sqrtDisc);
        const v = Math.cbrt(-q / 2 - sqrtDisc);
        const r1 = polishCubicRoot(a, b, c, d, u + v - shift);
        const s1 = formatScalar(r1);
        const reC = -(u + v) / 2 - shift;
        const imC = (Math.sqrt(3) / 2) * Math.abs(u - v);
        const z1 = formatComplexParts(reC, imC);
        const z2 = formatComplexParts(reC, -imC);
        steps.push('Méthode de Cardan : 1 racine réelle et 2 racines complexes conjuguées');
        return {
          ok: true,
          kind: 'roots',
          degree: 3,
          method: 'exact',
          equation: eqText,
          solutions: [
            { label: 'x₁', value: s1.value, im: 0, exact: s1.exact, decimal: s1.decimal, isComplex: false },
            { label: 'z₂', value: z1.re, im: z1.im, exact: z1.exact, decimal: z1.decimal, isComplex: true },
            { label: 'z₃', value: z2.re, im: z2.im, exact: z2.exact, decimal: z2.decimal, isComplex: true }
          ],
          meta,
          steps,
          summary: '1 racine réelle et 2 complexes'
        };
      }

      if (Math.abs(disc) <= discTol) {
        let rawRoots;
        if (Math.abs(p) < 1e-10 && Math.abs(q) < 1e-10) {
          rawRoots = [-shift];
          steps.push('Racine réelle triple');
        } else {
          const u = Math.cbrt(-q / 2);
          rawRoots = [2 * u - shift, -u - shift];
          steps.push('Racines réelles multiples (discriminant nul)');
        }
        const unique = [];
        for (const r of rawRoots.map(v => polishCubicRoot(a, b, c, d, v)).sort((u, v) => u - v)) {
          if (!unique.some(e => Math.abs(e - r) < 1e-5)) unique.push(r);
        }
        return {
          ok: true,
          kind: 'roots',
          degree: 3,
          method: 'exact',
          equation: eqText,
          solutions: unique.map((r, i) => {
            const s = formatScalar(r);
            return {
              label: unique.length === 1 ? 'x₀' : `x${['₁', '₂', '₃'][i]}`,
              value: s.value, im: 0, exact: s.exact, decimal: s.decimal, isComplex: false
            };
          }),
          meta,
          steps,
          summary: unique.length === 1 ? '1 racine réelle triple' : '2 racines réelles (dont 1 double)'
        };
      }

      // 3 distinct real roots (cas irréductible : méthode trigonométrique de Viète)
      const rho = 2 * Math.sqrt(Math.max(0, -p / 3));
      const arg = Math.max(-1, Math.min(1, (3 * q) / (2 * p) * Math.sqrt(-3 / p)));
      const phi = Math.acos(arg);
      const rawRoots = [0, 1, 2]
        .map(k => polishCubicRoot(a, b, c, d, rho * Math.cos((phi - 2 * Math.PI * k) / 3) - shift))
        .sort((u, v) => u - v);
      const unique = [];
      for (const r of rawRoots) {
        if (!unique.some(e => Math.abs(e - r) < 1e-5)) unique.push(r);
      }
      steps.push('Forme trigonométrique : 3 racines réelles distinctes');
      return {
        ok: true,
        kind: 'roots',
        degree: 3,
        method: 'exact',
        equation: eqText,
        solutions: unique.map((r, i) => {
          const s = formatScalar(r);
          return {
            label: `x${['₁', '₂', '₃'][i]}`,
            value: s.value, im: 0, exact: s.exact, decimal: s.decimal, isComplex: false
          };
        }),
        meta,
        steps,
        summary: `${unique.length} solutions réelles`
      };
    }

    return { ok: false, code: 'MATH', error: 'Degré non supporté (0 à 3)' };
  }

  function detectPolynomialCoeffs(evalF) {
    let fNeg1, f0, f1, f2;
    try {
      fNeg1 = evalF(-1);
      f0 = evalF(0);
      f1 = evalF(1);
      f2 = evalF(2);
    } catch {
      return null;
    }
    if (![fNeg1, f0, f1, f2].every(Number.isFinite)) return null;

    const d = f0;
    const b = (f1 + fNeg1 - 2 * d) / 2;
    const a = (f2 - 2 * f1 + d - 2 * b) / 6;
    const c = f1 - a - b - d;
    if (![a, b, c, d].every(Number.isFinite)) return null;

    const testPts = [3, 0.37, -1.73, 2.41, -4.19, 7.13, 11.29];
    for (const x of testPts) {
      let fx;
      try {
        fx = evalF(x);
      } catch {
        return null;
      }
      if (!Number.isFinite(fx)) return null;
      const px = ((a * x + b) * x + c) * x + d;
      if (Math.abs(px - fx) > 1e-8 * Math.max(1, Math.abs(px))) {
        return null;
      }
    }

    const scale = Math.max(1, Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d));
    return [a, b, c, d].map(coef => (Math.abs(coef) < 1e-10 * scale ? 0 : coef));
  }

  function bisectRoot(evalF, a0, b0, fa0) {
    let a = a0;
    let b = b0;
    let fa = fa0;
    for (let i = 0; i < 60; i++) {
      const mid = (a + b) / 2;
      let fm;
      try {
        fm = evalF(mid);
      } catch {
        return null;
      }
      if (!Number.isFinite(fm)) return null;
      if (Math.abs(fm) < 1e-12 || (b - a) < 1e-12) return mid;
      if ((fa < 0 && fm < 0) || (fa > 0 && fm > 0)) {
        a = mid;
        fa = fm;
      } else {
        b = mid;
      }
    }
    return (a + b) / 2;
  }

  function goldenMinAbsRoot(evalF, a0, b0) {
    const phi = (Math.sqrt(5) - 1) / 2;
    let a = a0;
    let b = b0;
    let c = b - phi * (b - a);
    let d = a + phi * (b - a);
    const absF = (x) => {
      try {
        const v = evalF(x);
        return Number.isFinite(v) ? Math.abs(v) : Infinity;
      } catch {
        return Infinity;
      }
    };
    let fc = absF(c);
    let fd = absF(d);
    for (let i = 0; i < 52; i++) {
      if (fc < fd) {
        b = d; d = c; fd = fc;
        c = b - phi * (b - a);
        fc = absF(c);
      } else {
        a = c; c = d; fc = fd;
        d = a + phi * (b - a);
        fd = absF(d);
      }
      if (b - a < 1e-12) break;
    }
    const r = (a + b) / 2;
    return absF(r) < 1e-6 ? r : null;
  }

  function isContinuousAt(evalF, r) {
    let fr;
    try { fr = evalF(r); } catch { return false; }
    if (!Number.isFinite(fr) || Math.abs(fr) >= 1e-6) return false;
    const eps = 1e-5;
    let fL = NaN;
    let fR = NaN;
    try { fL = evalF(r - eps); } catch {}
    try { fR = evalF(r + eps); } catch {}
    if (Number.isFinite(fL) && Math.abs(fL - fr) > 1e3) return false;
    if (Number.isFinite(fR) && Math.abs(fR - fr) > 1e3) return false;
    if (!Number.isFinite(fL) && !Number.isFinite(fR)) return false;
    return true;
  }

  function solveEquation(rawEq, { angleMode = 'DEG', ans = 0, mem = 0, min = -100, max = 100 } = {}) {
    const trimmed = String(rawEq || '').trim();
    if (!trimmed) {
      return { ok: false, code: 'SYNTAX', error: 'Saisissez une équation' };
    }
    const parts = trimmed.split('=');
    if (parts.length > 2) {
      return { ok: false, code: 'SYNTAX', error: 'Un seul signe = autorisé' };
    }
    const lhsRaw = parts[0].trim();
    const rhsRaw = parts.length === 2 ? parts[1].trim() : '0';
    if (!lhsRaw || !rhsRaw) {
      return { ok: false, code: 'SYNTAX', error: 'Erreur Syntaxe' };
    }

    let lhsTokens, rhsTokens;
    try {
      lhsTokens = tokenize(lhsRaw);
      rhsTokens = tokenize(rhsRaw);
    } catch {
      return { ok: false, code: 'SYNTAX', error: 'Erreur Syntaxe' };
    }

    const evalF = (x) => {
      const l = evaluateTokens(lhsTokens, { angleMode, ans, mem, x });
      const r = evaluateTokens(rhsTokens, { angleMode, ans, mem, x });
      return l - r;
    };

    const graphExpr = rhsRaw === '0' ? lhsRaw : `${lhsRaw} - (${rhsRaw})`;

    // 1. Exact algebraic path for degree 0–3 polynomials
    const poly = detectPolynomialCoeffs(evalF);
    if (poly) {
      const res = solvePolynomial(poly);
      if (res.ok) {
        return { ...res, lhs: lhsRaw, rhs: rhsRaw, graphExpr };
      }
    }

    // 2. General numerical solver over [lo, hi]
    let lo = Number(min);
    let hi = Number(max);
    if (!Number.isFinite(lo)) lo = -100;
    if (!Number.isFinite(hi)) hi = 100;
    if (lo > hi) { const t = lo; lo = hi; hi = t; }
    if (hi - lo < 1e-9) {
      return { ok: false, code: 'MATH', error: 'Intervalle invalide' };
    }

    const rawRoots = [];
    const scanRange = (a, b, steps) => {
      if (b <= a) return;
      const dx = (b - a) / steps;
      let prevX = a;
      let prevY = null;
      let prevPrevX = null;
      let prevPrevY = null;

      for (let i = 0; i <= steps; i++) {
        const x = i === steps ? b : a + i * dx;
        let y = null;
        try {
          const val = evalF(x);
          if (Number.isFinite(val)) y = val;
        } catch {
          y = null;
        }

        if (y !== null && Math.abs(y) < 1e-11) {
          rawRoots.push(x);
        } else if (prevY !== null && y !== null && i > 0) {
          if (prevY * y < 0) {
            if (Math.abs(prevY - y) < 1e7) {
              const r = bisectRoot(evalF, prevX, x, prevY);
              if (r !== null && isContinuousAt(evalF, r)) {
                rawRoots.push(r);
              }
            }
          }
          // Detect tangent root (local minimum of |f(x)| touching zero)
          if (prevPrevY !== null) {
            const a0 = Math.abs(prevPrevY);
            const a1 = Math.abs(prevY);
            const a2 = Math.abs(y);
            if (a1 < 0.05 && a1 <= a0 && a1 <= a2) {
              const r = goldenMinAbsRoot(evalF, prevPrevX, x);
              if (r !== null && isContinuousAt(evalF, r)) {
                rawRoots.push(r);
              }
            }
          }
        }

        prevPrevX = prevX;
        prevPrevY = prevY;
        prevX = x;
        prevY = y;
      }
    };

    const innerLo = Math.max(lo, -15);
    const innerHi = Math.min(hi, 15);
    if (innerHi > innerLo) scanRange(innerLo, innerHi, 1200);
    scanRange(lo, hi, 1600);

    // Snap & dedupe
    const cleaned = [];
    for (const r0 of rawRoots) {
      let r = r0;
      if (Math.abs(r) < 1e-11) {
        try { if (Math.abs(evalF(0)) < 1e-7) r = 0; } catch {}
      } else {
        const rounded = Math.round(r);
        if (Math.abs(r - rounded) < 1e-9) {
          try { if (Math.abs(evalF(rounded)) < 1e-7) r = rounded; } catch {}
        }
      }
      if (!isContinuousAt(evalF, r)) continue;
      if (!cleaned.some(existing => Math.abs(existing - r) < 1e-5)) {
        cleaned.push(r);
      }
    }
    cleaned.sort((u, v) => u - v);

    const truncated = cleaned.length > 16;
    const shown = cleaned.slice(0, 16);
    const subIdx = ['₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉', '₁₀', '₁₁', '₁₂', '₁₃', '₁₄', '₁₅', '₁₆'];
    const solutions = shown.map((r, i) => {
      const s = formatScalar(r);
      return {
        label: shown.length === 1 ? 'x' : `x${subIdx[i] || (i + 1)}`,
        value: s.value,
        im: 0,
        exact: s.exact,
        decimal: s.decimal,
        isComplex: false
      };
    });

    const steps = [
      `Recherche numérique sur [${formatDecimal(lo)} ; ${formatDecimal(hi)}]`,
      `Équation ramenée à f(x) = ${graphExpr} = 0`
    ];
    if (truncated) steps.push('Plus de 16 racines trouvées : affichage des 16 premières.');

    return {
      ok: true,
      kind: solutions.length ? 'roots' : 'none',
      method: 'numeric',
      lhs: lhsRaw,
      rhs: rhsRaw,
      equation: `${lhsRaw} = ${rhsRaw}`,
      graphExpr,
      range: [lo, hi],
      truncated,
      solutions,
      meta: {},
      steps,
      summary: solutions.length === 0
        ? `Aucune solution trouvée sur [${formatDecimal(lo)} ; ${formatDecimal(hi)}]`
        : truncated
          ? `Plus de 16 solutions sur [${formatDecimal(lo)} ; ${formatDecimal(hi)}]`
          : solutions.length === 1
            ? '1 solution approchée'
            : `${solutions.length} solutions approchées`
    };
  }

  function solveLinearSystem(matrixRaw) {
    if (!Array.isArray(matrixRaw) || (matrixRaw.length !== 2 && matrixRaw.length !== 3)) {
      return { ok: false, code: 'SYNTAX', error: 'Système 2×2 ou 3×3 requis' };
    }
    const n = matrixRaw.length;
    const aug = [];
    for (let i = 0; i < n; i++) {
      const row = matrixRaw[i];
      if (!Array.isArray(row) || row.length !== n + 1) {
        return { ok: false, code: 'SYNTAX', error: 'Dimensions de matrice invalides' };
      }
      const nums = row.map(Number);
      if (nums.some(v => !Number.isFinite(v))) {
        return { ok: false, code: 'MATH', error: 'Coefficients invalides' };
      }
      aug.push(nums);
    }

    // Exact determinant of A
    let det = 0;
    if (n === 2) {
      det = aug[0][0] * aug[1][1] - aug[0][1] * aug[1][0];
    } else {
      det =
        aug[0][0] * (aug[1][1] * aug[2][2] - aug[1][2] * aug[2][1]) -
        aug[0][1] * (aug[1][0] * aug[2][2] - aug[1][2] * aug[2][0]) +
        aug[0][2] * (aug[1][0] * aug[2][1] - aug[1][1] * aug[2][0]);
    }
    const detFmt = formatScalar(det);

    // Gaussian elimination with partial pivoting (RREF)
    const m = aug.map(r => r.slice());
    const maxAbs = Math.max(1, ...m.flat().map(Math.abs));
    const eps = 1e-11 * maxAbs;

    let leadRow = 0;
    for (let col = 0; col < n && leadRow < n; col++) {
      let pivotRow = leadRow;
      let pivotVal = Math.abs(m[leadRow][col]);
      for (let r = leadRow + 1; r < n; r++) {
        if (Math.abs(m[r][col]) > pivotVal) {
          pivotVal = Math.abs(m[r][col]);
          pivotRow = r;
        }
      }
      if (pivotVal <= eps) continue;
      if (pivotRow !== leadRow) {
        const tmp = m[leadRow];
        m[leadRow] = m[pivotRow];
        m[pivotRow] = tmp;
      }
      const piv = m[leadRow][col];
      for (let c = col; c <= n; c++) m[leadRow][c] /= piv;
      for (let r = 0; r < n; r++) {
        if (r === leadRow) continue;
        const factor = m[r][col];
        if (Math.abs(factor) <= 1e-15) continue;
        for (let c = col; c <= n; c++) m[r][c] -= factor * m[leadRow][c];
      }
      leadRow++;
    }

    let rankA = 0;
    let rankAb = 0;
    for (let r = 0; r < n; r++) {
      const hasA = m[r].slice(0, n).some(v => Math.abs(v) > eps);
      const hasB = Math.abs(m[r][n]) > eps;
      if (hasA) rankA++;
      if (hasA || hasB) rankAb++;
    }

    const vars = n === 2 ? ['x', 'y'] : ['x', 'y', 'z'];
    if (rankA < rankAb) {
      return {
        ok: true,
        kind: 'none',
        size: n,
        det: detFmt.value,
        detExact: detFmt.exact,
        detDecimal: detFmt.decimal,
        solutions: [],
        steps: [
          `det(A) = ${detFmt.exact} = 0`,
          'Élimination de Gauss : ligne incompatible (0 = constante non nulle)'
        ],
        summary: 'Système incompatible : aucune solution'
      };
    }

    if (rankA < n) {
      return {
        ok: true,
        kind: 'infinite',
        size: n,
        det: detFmt.value,
        detExact: detFmt.exact,
        detDecimal: detFmt.decimal,
        solutions: [],
        steps: [
          `det(A) = ${detFmt.exact} = 0`,
          `Rang ${rankA} < ${n} : les équations sont dépendantes`
        ],
        summary: 'Infinité de solutions'
      };
    }

    const solutions = vars.map((variable, i) => {
      const s = formatScalar(m[i][n]);
      return {
        variable,
        label: variable,
        value: s.value,
        exact: s.exact,
        decimal: s.decimal
      };
    });

    return {
      ok: true,
      kind: 'unique',
      size: n,
      det: detFmt.value,
      detExact: detFmt.exact,
      detDecimal: detFmt.decimal,
      solutions,
      steps: [
        `det(A) = ${detFmt.exact} ≠ 0`,
        'Élimination de Gauss-Jordan avec pivot partiel'
      ],
      summary: 'Solution unique'
    };
  }

  function evaluateExpression(expr, { angleMode = 'DEG', ans = 0, mem = 0, x = 0 } = {}) {
    try {
      const tokens = tokenize(expr);
      const value = evaluateTokens(tokens, { angleMode, ans, mem, x });
      const decimal = formatDecimal(value);
      const exact = formatExactSymbolic(value) || decimal;
      return { ok: true, value, exact, decimal };
    } catch (err) {
      const code = err?.message === 'MATH' ? 'MATH' : 'SYNTAX';
      return {
        ok: false,
        code,
        error: code === 'MATH' ? 'Erreur Math' : 'Erreur Syntaxe'
      };
    }
  }

  return {
    tokenize,
    evaluateExpression,
    formatExactSymbolic,
    formatDecimal,
    solveEquation,
    solvePolynomial,
    solveLinearSystem
  };
});
