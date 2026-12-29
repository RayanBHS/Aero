// =============================================
// AERO BROWSER — Photorealistic 3D Earth Globe (NASA Blue Marble)
// Multi-texture WebGL PBR ray-sphere shader:
//   - 2048px NASA Blue Marble day albedo
//   - 2048px NASA Black Marble night city lights
//   - 2048px tangent-space topographic normal map
//   - 2048px physical ocean specular mask
//   - 1024px real satellite cloud layer with drop shadows
//   - Rayleigh atmospheric scattering, sunset terminator & zero polar pinching
//   - Smooth climate biome tinting (snow / arid / sunny / rain)
//   - Minimalist precision-instrument city beacon overlay
// 100% offline local assets · zero external dependencies · strict CSP safe
// =============================================
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.AeroMeteoGlobe = api;
  }
}(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const DEG2RAD = Math.PI / 180;

  // Convert (lat, lon) in degrees to right-handed unit vector on Earth sphere:
  // +Y = North pole, +Z = (0°, 0°), +X = (0°, 90°E)
  function latLonToVec3(lat, lon) {
    const phi = Number(lat) * DEG2RAD;
    const lam = Number(lon) * DEG2RAD;
    const cosPhi = Math.cos(phi);
    return [
      cosPhi * Math.sin(lam),
      Math.sin(phi),
      cosPhi * Math.cos(lam)
    ];
  }

  // Approximate real-time UTC sub-solar point (lat, lon) in degrees
  function getUtcSunLatLon(date = new Date()) {
    const start = Date.UTC(date.getUTCFullYear(), 0, 0);
    const dayOfYear = Math.floor((date.getTime() - start) / 86400000);
    const decl = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));
    const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
    let lon = (12 - utcHours) * 15;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    return { lat: decl, lon };
  }

  function resolveEarthAssetBase() {
    if (typeof window === 'undefined' || !window.location) return 'assets/earth/';
    const p = String(window.location.pathname || '').replace(/\\/g, '/');
    return /\/src\/[^/]*$/.test(p) ? '../assets/earth/' : 'assets/earth/';
  }

  // Module-level decoded image cache so reopening Météo is instant
  const imageCache = new Map();
  function loadLocalImage(name, onReady) {
    const src = resolveEarthAssetBase() + name;
    const cached = imageCache.get(src);
    if (cached && cached.complete && cached.naturalWidth > 0) {
      onReady(cached);
      return;
    }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      imageCache.set(src, img);
      onReady(img);
    };
    img.onerror = () => {
      // Keep clean 1x1 placeholder texture silently if file is unavailable
    };
    img.src = src;
  }

  const VERT_SRC = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const FRAG_SRC = `
    precision highp float;
    varying vec2 vUv;

    uniform vec2 uRes;
    uniform vec2 uCenter;
    uniform float uRadius;
    uniform float uTime;
    uniform float uRotY;
    uniform float uRotX;
    uniform vec3 uSunDir;
    uniform vec3 uCityDir;
    uniform float uCloudDensity;
    uniform float uStormDark;
    uniform float uBiomeSnow;
    uniform float uBiomeArid;
    uniform float uBiomeSunny;
    uniform float uRainWet;

    uniform sampler2D uDayTex;
    uniform sampler2D uNightTex;
    uniform sampler2D uSpecTex;
    uniform sampler2D uNormalTex;
    uniform sampler2D uCloudTex;

    const float PI = 3.14159265359;

    vec3 rotY(vec3 p, float a) {
      float c = cos(a), s = sin(a);
      return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
    }

    vec3 rotX(vec3 p, float a) {
      float c = cos(a), s = sin(a);
      return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
    }

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec2 p = vUv - uCenter;
      float aspect = uRes.x / max(1.0, uRes.y);
      p.x *= aspect;

      float R = max(0.1, uRadius);
      float dist = length(p);
      float aa = 2.2 / max(1.0, uRes.y);

      // Physical Rayleigh limb color blended gently with climate biome
      vec3 atmoColor = vec3(0.32, 0.64, 1.0);
      atmoColor = mix(atmoColor, vec3(0.28, 0.72, 1.0), uBiomeSunny * 0.5);
      atmoColor = mix(atmoColor, vec3(0.28, 0.46, 0.72), uRainWet * 0.55);
      atmoColor = mix(atmoColor, vec3(0.86, 0.94, 1.0), uBiomeSnow * 0.75);
      atmoColor = mix(atmoColor, vec3(0.98, 0.68, 0.34), uBiomeArid * 0.62);

      float starMask = (1.0 - uBiomeSnow * 0.92) * (1.0 - uBiomeArid * 0.45);
      float edgeHalo = clamp((dist - R) / (R * 0.36), 0.0, 1.0);
      float outerGlow = pow(1.0 - edgeHalo, 3.2) * mix(0.58, 0.82, max(uBiomeSnow, uBiomeArid));
      float innerRim = exp(-max(0.0, dist - R) * (18.0 / R)) * 0.45;
      vec2 sg = floor(vUv * uRes * 0.34);
      float sh = hash(sg);
      float star = step(0.9974, sh) * (0.45 + 0.55 * sin(uTime * 1.1 + sh * 40.0));
      float starFade = smoothstep(R + 0.04, R + 0.28, dist) * starMask;
      vec4 haloFrag = vec4(
        atmoColor * (outerGlow + innerRim) + vec3(0.92, 0.96, 1.0) * star * starFade * 0.42,
        clamp(outerGlow * 1.05 + innerRim * 0.85 + star * starFade * 0.32, 0.0, 1.0)
      );

      if (dist > R + aa) {
        gl_FragColor = haloFrag;
        return;
      }

      // Sphere normal in view space (clamped safely for AA rim pixels)
      float rClamped = min(dist, R);
      float z = sqrt(max(0.0, R * R - rClamped * rClamped));
      vec3 nView = normalize(vec3(p.x * (rClamped / max(1e-5, dist)), p.y * (rClamped / max(1e-5, dist)), z));

      // Rotate into Earth world space
      vec3 nWorld = normalize(rotY(rotX(nView, -uRotX), -uRotY));
      float lat = asin(clamp(nWorld.y, -1.0, 1.0));
      float lon = atan(nWorld.x, nWorld.z);
      vec2 texUv = vec2((lon / (2.0 * PI)) + 0.5, 0.5 - (lat / PI));

      // Sample authentic 2048px NASA Blue Marble maps
      vec3 albedo = texture2D(uDayTex, texUv).rgb;
      float oceanMask = texture2D(uSpecTex, texUv).r;
      float landMask = 1.0 - oceanMask;
      float absLat = abs(nWorld.y);

      // Pole-safe tangent frame for 3D topographic relief (zero polar pinching)
      vec3 tangRaw = vec3(nWorld.z, 0.0, -nWorld.x);
      float tangLen = length(tangRaw);
      vec3 T = tangLen > 0.002 ? tangRaw / tangLen : vec3(1.0, 0.0, 0.0);
      vec3 B = normalize(cross(nWorld, T));
      vec3 nMap = texture2D(uNormalTex, texUv).rgb * 2.0 - 1.0;
      float reliefWeight = landMask * smoothstep(0.985, 0.85, absLat) * 0.95;
      vec3 bumpWorld = normalize(nWorld + (T * nMap.x + B * nMap.y) * reliefWeight * 0.55);

      // Subtle climate biome modulation preserving full satellite detail & topography
      float lum = dot(albedo, vec3(0.299, 0.587, 0.114));
      float vegMask = landMask * smoothstep(0.01, 0.14, albedo.g - albedo.r * 0.82);

      // Sunny: crisp vivid Blue Marble vitality
      vec3 sunnyCol = mix(vec3(lum), albedo, 1.18) * 1.05;
      albedo = mix(albedo, sunnyCol, uBiomeSunny * 0.45);

      // Rain / Storm: cooler deeper marine blues & dampened land
      vec3 wetCol = albedo * mix(vec3(0.84, 0.88, 0.94), vec3(0.76, 0.84, 0.95), oceanMask);
      albedo = mix(albedo, wetCol, uRainWet * 0.48);

      // Arid / Hot: transform vegetation into sun-baked ochre/sand while keeping mountains crisp
      vec3 aridTint = mix(vec3(0.78, 0.58, 0.36), vec3(0.62, 0.40, 0.24), clamp((0.5 - lum) * 1.8, 0.0, 1.0));
      vec3 aridLand = mix(albedo, aridTint * (0.58 + lum * 1.1), 0.72 * vegMask + 0.28 * landMask);
      vec3 aridOcean = mix(albedo, albedo * vec3(0.78, 0.98, 0.96), 0.45);
      albedo = mix(albedo, mix(aridLand, aridOcean, oceanMask), uBiomeArid * 0.82);

      // Snow: luminous winter frosting over real land relief (mountains & latitudes pop naturally)
      float frostAmount = smoothstep(0.06, 0.65, landMask * (0.58 + absLat * 0.62 + lum * 0.28));
      vec3 snowShade = mix(vec3(0.78, 0.86, 0.95), vec3(0.96, 0.98, 1.0), clamp(lum * 1.45 + 0.28, 0.0, 1.0));
      vec3 icyOcean = mix(albedo, vec3(0.20, 0.40, 0.62), 0.45);
      albedo = mix(albedo, mix(icyOcean, snowShade, frostAmount), uBiomeSnow * 0.80);

      // Real-time UTC solar illumination + gentle earthshine ambient
      vec3 sunWorld = normalize(uSunDir);
      float ndlGeom = dot(nWorld, sunWorld);
      float ndlBump = dot(bumpWorld, sunWorld);
      float cityFocus = smoothstep(0.25, 0.94, dot(nWorld, normalize(uCityDir)));

      // Soft photographic day/night transition
      float dayFactor = smoothstep(-0.18, 0.24, ndlGeom);
      // Gentle ambient fill so dark hemispheres keep crisp satellite silhouette
      float earthshine = mix(0.09, 0.22, uBiomeSnow) + 0.14 * cityFocus;
      float diffuse = max(0.0, ndlBump) * (1.0 - earthshine * 0.25) + 0.12 * max(0.0, ndlGeom);

      // Sunset scattering band along terminator
      float twilight = smoothstep(-0.20, 0.02, ndlGeom) * (1.0 - smoothstep(0.02, 0.22, ndlGeom));
      vec3 sunTint = mix(vec3(1.0, 0.99, 0.96), vec3(1.0, 0.88, 0.68), uBiomeArid * 0.55);
      sunTint = mix(sunTint, vec3(0.94, 0.97, 1.0), uBiomeSnow * 0.5);

      // Real satellite cloud layer + subtle parallax drop shadow (pole-faded seam)
      float cloudDrift = uTime * (0.0022 + uRainWet * 0.0024);
      vec2 cloudUv = vec2(texUv.x - cloudDrift, texUv.y);
      vec4 cloudRaw = texture2D(uCloudTex, cloudUv);
      float cloudLuma = dot(cloudRaw.rgb, vec3(0.299, 0.587, 0.114));
      float cloudBase = cloudRaw.a * cloudLuma;
      float poleSoft = smoothstep(0.99, 0.82, absLat);
      float cloudAmt = smoothstep(mix(0.46, 0.14, uCloudDensity), mix(0.95, 0.68, uCloudDensity), cloudBase);
      cloudAmt = clamp(cloudAmt * mix(0.42, 0.94, uCloudDensity) * poleSoft, 0.0, 0.92);

      // Cloud shadow offset slightly toward sun
      vec2 shadowUv = vec2(cloudUv.x - 0.0045 * sunWorld.x, clamp(cloudUv.y + 0.0045 * sunWorld.y, 0.01, 0.99));
      vec4 shRaw = texture2D(uCloudTex, shadowUv);
      float shBase = shRaw.a * dot(shRaw.rgb, vec3(0.299, 0.587, 0.114));
      float cloudShadow = smoothstep(0.22, 0.80, shBase) * poleSoft * dayFactor * mix(0.20, 0.36, uCloudDensity);

      vec3 dayColor = albedo * sunTint * (0.14 + 1.08 * diffuse) * (1.0 - cloudShadow);

      // Physical dual-lobe ocean specular sun glint
      vec3 sunView = normalize(rotX(rotY(sunWorld, uRotY), uRotX));
      vec3 halfView = normalize(sunView + vec3(0.0, 0.0, 1.0));
      float ndh = max(0.0, dot(nView, halfView));
      float specTight = pow(ndh, 76.0) * 0.65;
      float specBroad = pow(ndh, 14.0) * 0.16;
      dayColor += mix(vec3(0.84, 0.93, 1.0), vec3(1.0, 0.90, 0.72), uBiomeArid * 0.6)
        * (specTight + specBroad) * oceanMask * dayFactor * (1.0 - cloudAmt * 0.85);

      // Authentic NASA Black Marble night city lights
      vec3 nightMap = texture2D(uNightTex, texUv).rgb;
      float nightMask = 1.0 - smoothstep(-0.14, 0.14, ndlGeom);
      vec3 nightColor = albedo * earthshine * (0.55 + 0.45 * max(0.0, nView.z))
        + nightMap * vec3(1.0, 0.78, 0.42) * 1.45 * nightMask * (1.0 - cloudAmt * 0.62);

      vec3 surface = mix(nightColor, dayColor, dayFactor);
      surface += mix(vec3(0.95, 0.44, 0.22), vec3(1.0, 0.62, 0.26), uBiomeArid) * twilight * 0.16 * (1.0 - cloudAmt * 0.35);

      // Composite crisp sunlit clouds over terrain/ocean
      vec3 cloudLight = mix(vec3(0.96, 0.98, 1.0), vec3(0.54, 0.60, 0.70), uStormDark);
      cloudLight = mix(cloudLight, vec3(0.99, 0.99, 1.0), uBiomeSnow * 0.45);
      float cloudIllum = 0.08 + 0.96 * smoothstep(-0.22, 0.35, ndlGeom);
      vec3 cloudFinal = cloudLight * cloudIllum + vec3(0.95, 0.56, 0.34) * twilight * 0.22;
      surface = mix(surface, cloudFinal, cloudAmt);

      // Inner Rayleigh atmospheric limb scattering
      float fres = pow(1.0 - max(0.0, nView.z), 3.1);
      float limbDay = 0.32 + 0.68 * smoothstep(-0.35, 0.55, ndlGeom);
      surface += atmoColor * fres * limbDay * mix(0.82, 0.98, max(uBiomeSnow, uBiomeArid));

      // Gentle photographic roll-off & anti-aliased edge blend into halo
      surface = surface / (1.0 + surface * 0.14);
      surface = pow(max(vec3(0.0), surface), vec3(0.96));

      float sphereAlpha = 1.0 - smoothstep(R - aa, R + aa, dist);
      gl_FragColor = mix(haloFrag, vec4(surface, 1.0), sphereAlpha);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function createFallbackTexture(gl, rgba, unit) {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
    return tex;
  }

  function uploadImageTexture(gl, tex, unit, img, anisoExt, maxAniso) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (anisoExt && maxAniso > 1) {
      gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAniso));
    }
  }

  function conditionToParams(condition, temp) {
    const t = Number(temp);
    const isHotDry = Number.isFinite(t) && t >= 29 && condition !== 'rain' && condition !== 'storm' && condition !== 'snow';
    const base = (() => {
      switch (condition) {
        case 'sun': return { cloudDensity: 0.16, stormDark: 0.0, biomeSnow: 0, biomeArid: 0, biomeSunny: 1, rainWet: 0 };
        case 'partly': return { cloudDensity: 0.42, stormDark: 0.04, biomeSnow: 0, biomeArid: 0, biomeSunny: 0.72, rainWet: 0 };
        case 'cloud': return { cloudDensity: 0.68, stormDark: 0.24, biomeSnow: 0, biomeArid: 0, biomeSunny: 0, rainWet: 0.22 };
        case 'fog': return { cloudDensity: 0.78, stormDark: 0.30, biomeSnow: 0, biomeArid: 0, biomeSunny: 0, rainWet: 0.28 };
        case 'rain': return { cloudDensity: 0.85, stormDark: 0.45, biomeSnow: 0, biomeArid: 0, biomeSunny: 0, rainWet: 1 };
        case 'snow': return { cloudDensity: 0.70, stormDark: 0.06, biomeSnow: 1, biomeArid: 0, biomeSunny: 0, rainWet: 0 };
        case 'storm': return { cloudDensity: 0.92, stormDark: 0.62, biomeSnow: 0, biomeArid: 0, biomeSunny: 0, rainWet: 1 };
        default: return { cloudDensity: 0.42, stormDark: 0.08, biomeSnow: 0, biomeArid: 0, biomeSunny: 0.35, rainWet: 0 };
      }
    })();
    if (isHotDry) {
      base.biomeArid = 1;
      base.cloudDensity = Math.min(base.cloudDensity, 0.20);
      base.biomeSunny = 0.45;
      base.rainWet = 0;
    }
    return base;
  }

  function angleDelta(from, to) {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function mountEarthGlobe(container, initialCity = {}) {
    container.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'aero-meteo-globe-wrap';

    const glCanvas = document.createElement('canvas');
    glCanvas.className = 'aero-meteo-globe-canvas';
    const hudCanvas = document.createElement('canvas');
    hudCanvas.className = 'aero-meteo-globe-hud';
    wrap.append(glCanvas, hudCanvas);
    container.appendChild(wrap);

    const heroStage = initialCity.heroStage === true;
    const showLabel = initialCity.showLabel !== false && !heroStage;
    const baseOffsetX = Number.isFinite(Number(initialCity.offsetX)) ? Number(initialCity.offsetX) : (heroStage ? 0.16 : 0);
    const baseOffsetY = Number.isFinite(Number(initialCity.offsetY)) ? Number(initialCity.offsetY) : (heroStage ? 0.01 : 0);
    const baseScale = Number.isFinite(Number(initialCity.scale)) ? Number(initialCity.scale) : (heroStage ? 0.86 : 0.80);

    let city = {
      name: initialCity.name || 'Paris',
      lat: Number.isFinite(Number(initialCity.lat)) ? Number(initialCity.lat) : 48.8566,
      lon: Number.isFinite(Number(initialCity.lon)) ? Number(initialCity.lon) : 2.3522,
      temp: initialCity.temp ?? null,
      condition: initialCity.condition || 'partly',
      isDay: initialCity.isDay !== false
    };

    const biomeState = { ...conditionToParams(city.condition, city.temp) };

    let rotY = -city.lon * DEG2RAD;
    let rotX = Math.max(-1.15, Math.min(1.15, city.lat * DEG2RAD * 0.82));
    let targetRotY = rotY;
    let targetRotX = rotX;
    let velY = 0;
    let velX = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let userMoved = false;
    let alive = true;
    let rafId = null;

    // Fallback image reference for 2D canvas mode
    let fallbackDayImg = null;

    // Initialize WebGL multi-texture pipeline
    let gl = null;
    let program = null;
    let uniforms = null;
    let anisoExt = null;
    let maxAniso = 1;
    let quadBuf = null;
    let cachedDpr = 1;
    const glTextures = [];

    const onContextLost = e => {
      e.preventDefault();
      gl = null;
      program = null;
      uniforms = null;
      quadBuf = null;
      glTextures.length = 0;
    };
    glCanvas.addEventListener('webglcontextlost', onContextLost, false);

    try {
      gl = glCanvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false }) ||
           glCanvas.getContext('experimental-webgl', { alpha: true, antialias: true });
      if (gl) {
        const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
        const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
        if (vs && fs) {
          program = gl.createProgram();
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          try { gl.deleteShader(vs); gl.deleteShader(fs); } catch {}
          if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            try { gl.deleteProgram(program); } catch {}
            program = null;
            gl = null;
          } else {
            gl.useProgram(program);
            quadBuf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
            const aPos = gl.getAttribLocation(program, 'aPos');
            gl.enableVertexAttribArray(aPos);
            gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

            anisoExt = gl.getExtension('EXT_texture_filter_anisotropic') ||
                       gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') ||
                       gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
            if (anisoExt) maxAniso = gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1;

            // Create clean 1x1 fallback textures on units 0..4 before local images decode
            const texDay = createFallbackTexture(gl, [18, 52, 92, 255], 0);
            const texNight = createFallbackTexture(gl, [0, 0, 0, 255], 1);
            const texSpec = createFallbackTexture(gl, [180, 180, 180, 255], 2);
            const texNormal = createFallbackTexture(gl, [128, 128, 255, 255], 3);
            const texCloud = createFallbackTexture(gl, [255, 255, 255, 0], 4);
            glTextures.push(texDay, texNight, texSpec, texNormal, texCloud);

            uniforms = {
              uRes: gl.getUniformLocation(program, 'uRes'),
              uCenter: gl.getUniformLocation(program, 'uCenter'),
              uRadius: gl.getUniformLocation(program, 'uRadius'),
              uTime: gl.getUniformLocation(program, 'uTime'),
              uRotY: gl.getUniformLocation(program, 'uRotY'),
              uRotX: gl.getUniformLocation(program, 'uRotX'),
              uSunDir: gl.getUniformLocation(program, 'uSunDir'),
              uCityDir: gl.getUniformLocation(program, 'uCityDir'),
              uCloudDensity: gl.getUniformLocation(program, 'uCloudDensity'),
              uStormDark: gl.getUniformLocation(program, 'uStormDark'),
              uBiomeSnow: gl.getUniformLocation(program, 'uBiomeSnow'),
              uBiomeArid: gl.getUniformLocation(program, 'uBiomeArid'),
              uBiomeSunny: gl.getUniformLocation(program, 'uBiomeSunny'),
              uRainWet: gl.getUniformLocation(program, 'uRainWet'),
              uDayTex: gl.getUniformLocation(program, 'uDayTex'),
              uNightTex: gl.getUniformLocation(program, 'uNightTex'),
              uSpecTex: gl.getUniformLocation(program, 'uSpecTex'),
              uNormalTex: gl.getUniformLocation(program, 'uNormalTex'),
              uCloudTex: gl.getUniformLocation(program, 'uCloudTex')
            };

            gl.uniform1i(uniforms.uDayTex, 0);
            gl.uniform1i(uniforms.uNightTex, 1);
            gl.uniform1i(uniforms.uSpecTex, 2);
            gl.uniform1i(uniforms.uNormalTex, 3);
            gl.uniform1i(uniforms.uCloudTex, 4);

            const texSpecs = [
              ['day.jpg', texDay, 0],
              ['night.png', texNight, 1],
              ['specular.jpg', texSpec, 2],
              ['normal.jpg', texNormal, 3],
              ['clouds.png', texCloud, 4]
            ];
            for (const [file, tex, unit] of texSpecs) {
              loadLocalImage(file, img => {
                if (!alive || !gl) return;
                if (file === 'day.jpg') fallbackDayImg = img;
                try {
                  uploadImageTexture(gl, tex, unit, img, anisoExt, maxAniso);
                } catch {}
              });
            }
          }
        } else {
          gl = null;
        }
      }
    } catch {
      gl = null;
    }

    if (!gl) {
      loadLocalImage('day.jpg', img => {
        if (alive) fallbackDayImg = img;
      });
    }

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      cachedDpr = dpr;
      const w = Math.max(120, Math.round(rect.width || 280));
      const h = Math.max(120, Math.round(rect.height || 260));
      glCanvas.width = Math.round(w * dpr);
      glCanvas.height = Math.round(h * dpr);
      hudCanvas.width = Math.round(w * dpr);
      hudCanvas.height = Math.round(h * dpr);
      if (gl) gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    };

    const drawFallback2D = (ctx, cx, cy, w, h, radius) => {
      ctx.clearRect(0, 0, w, h);
      const haloColor = biomeState.biomeSnow > 0.5 ? '224, 242, 254'
        : biomeState.biomeArid > 0.5 ? '251, 146, 60'
        : '56, 189, 248';
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.88, cx, cy, radius * 1.28);
      halo.addColorStop(0, `rgba(${haloColor}, 0.45)`);
      halo.addColorStop(1, `rgba(${haloColor}, 0)`);
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(cx, cy, radius * 1.28, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.clip();
      if (fallbackDayImg && fallbackDayImg.naturalWidth > 0) {
        const normLon = (((-rotY / DEG2RAD) % 360) + 540) % 360 - 180;
        const uCenter = (normLon / 360) + 0.5;
        const iw = fallbackDayImg.naturalWidth;
        const ih = fallbackDayImg.naturalHeight;
        const sx = uCenter * iw - iw * 0.25;
        ctx.drawImage(fallbackDayImg, Math.max(0, Math.min(iw - iw * 0.5, sx)), 0, iw * 0.5, ih, cx - radius, cy - radius, radius * 2, radius * 2);
      } else {
        const ocean = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, radius * 0.1, cx, cy, radius);
        ocean.addColorStop(0, '#1e5f99');
        ocean.addColorStop(1, '#071a33');
        ctx.fillStyle = ocean;
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      }
      const shade = ctx.createRadialGradient(cx - radius * 0.35, cy - radius * 0.35, radius * 0.25, cx, cy, radius * 1.05);
      shade.addColorStop(0, 'rgba(255,255,255,0.08)');
      shade.addColorStop(0.7, 'rgba(0,0,0,0.08)');
      shade.addColorStop(1, 'rgba(0,6,18,0.68)');
      ctx.fillStyle = shade;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      ctx.restore();
    };

    // Minimalist luxury precision-instrument city beacon
    const drawCityHud = (ctx, cx, cy, w, h, radius, tSec) => {
      const dpr = Math.max(0.5, Math.min(2.5, cachedDpr || 1));
      if (gl) ctx.clearRect(0, 0, w, h);

      const [vx, vy, vz] = latLonToVec3(city.lat, city.lon);
      const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
      const rx = cosY * vx + sinY * vz;
      const rz = -sinY * vx + cosY * vz;
      const ry = cosX * vy - sinX * rz;
      const fz = sinX * vy + cosX * rz;

      const visibility = Math.max(0, Math.min(1, (fz - 0.05) / 0.24));
      if (visibility <= 0.01) return;

      const px = cx + rx * radius;
      const py = cy - ry * radius;
      ctx.save();
      ctx.globalAlpha = visibility;

      const pinRgb = city.condition === 'sun' ? '253, 224, 71'
        : city.condition === 'storm' ? '167, 139, 250'
        : city.condition === 'snow' ? '14, 165, 233'
        : (Number(city.temp) >= 29 && city.condition !== 'rain') ? '251, 146, 60'
        : '125, 211, 252';

      // Two delicate concentric expanding radar rings
      for (let i = 0; i < 2; i++) {
        const pulse = ((tSec * 0.62 + i * 0.5) % 1 + 1) % 1;
        const ringR = Math.max(1, (4.5 + pulse * 21) * dpr);
        ctx.strokeStyle = `rgba(${pinRgb}, ${((1 - pulse) * 0.72).toFixed(3)})`;
        ctx.lineWidth = (1.6 - pulse * 0.7) * dpr;
        ctx.beginPath();
        ctx.arc(px, py, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Crisp dark contrast halo ring
      ctx.fillStyle = 'rgba(8, 12, 24, 0.75)';
      ctx.beginPath();
      ctx.arc(px, py, 5.8 * dpr, 0, Math.PI * 2);
      ctx.fill();

      // Luminous center point
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = `rgba(${pinRgb}, 0.95)`;
      ctx.shadowBlur = 10 * dpr;
      ctx.beginPath();
      ctx.arc(px, py, 3.6 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      if (showLabel) {
        const lbl = city.temp !== null && city.temp !== undefined ? `${city.name} · ${city.temp}°` : city.name;
        ctx.font = `700 ${Math.round(11.5 * dpr)}px "Red Hat Display", system-ui, sans-serif`;
        const tw = ctx.measureText(lbl).width;
        const pw = tw + 16 * dpr;
        const ph = 22 * dpr;
        let bx = px - pw / 2;
        const by = py + 14 * dpr;
        bx = Math.max(4 * dpr, Math.min(w - pw - 4 * dpr, bx));

        ctx.fillStyle = 'rgba(9, 13, 24, 0.74)';
        ctx.beginPath();
        const rr = ph / 2;
        ctx.moveTo(bx + rr, by);
        ctx.arcTo(bx + pw, by, bx + pw, by + ph, rr);
        ctx.arcTo(bx + pw, by + ph, bx, by + ph, rr);
        ctx.arcTo(bx, by + ph, bx, by, rr);
        ctx.arcTo(bx, by, bx + pw, by, rr);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1 * dpr;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, bx + pw / 2, by + ph / 2 + 0.5 * dpr);
      }

      ctx.restore();
    };

    const startTime = performance.now();
    let lastDraw = 0;
    const isHidden = () => Boolean(document.hidden || window.__aeroAppHidden || !wrap.isConnected);
    const render = now => {
      if (!alive || isHidden()) {
        rafId = null;
        return;
      }
      const isActiveMotion = dragging || Math.abs(velY) > 0.0005 || Math.abs(velX) > 0.0005 ||
        (!userMoved && (Math.abs(angleDelta(rotY, targetRotY)) > 0.003 || Math.abs(targetRotX - rotX) > 0.003));
      if (!isActiveMotion && now - lastDraw < 33) {
        rafId = requestAnimationFrame(render);
        return;
      }
      lastDraw = now;
      const tSec = Math.max(0, (now - startTime) * 0.001);

      if (!dragging) {
        if (!userMoved) {
          rotY += angleDelta(rotY, targetRotY) * 0.09;
          rotX += (targetRotX - rotX) * 0.09;
        } else {
          rotY += velY;
          rotX = Math.max(-1.25, Math.min(1.25, rotX + velX));
          velY *= 0.93;
          velX *= 0.93;
        }
      }

      const targetWp = conditionToParams(city.condition, city.temp);
      for (const k of Object.keys(biomeState)) {
        biomeState[k] += (targetWp[k] - biomeState[k]) * 0.06;
      }

      const w = hudCanvas.width;
      const h = hudCanvas.height;
      const isNarrow = w < h * 1.15;
      const centerU = heroStage && isNarrow ? 0 : baseOffsetX;
      const centerV = heroStage && isNarrow ? -0.14 : baseOffsetY;
      const cx = (0.5 + centerU * 0.5) * w;
      const cy = (0.5 - centerV * 0.5) * h;
      const radius = baseScale * (h * 0.5);
      const hudCtx = hudCanvas.getContext('2d');

      if (gl && program && uniforms) {
        const sun = getUtcSunLatLon();
        const sVec = latLonToVec3(sun.lat, sun.lon);
        const cVec = latLonToVec3(city.lat, city.lon);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.uniform2f(uniforms.uRes, glCanvas.width, glCanvas.height);
        gl.uniform2f(uniforms.uCenter, centerU, centerV);
        gl.uniform1f(uniforms.uRadius, baseScale);
        gl.uniform1f(uniforms.uTime, tSec);
        gl.uniform1f(uniforms.uRotY, rotY);
        gl.uniform1f(uniforms.uRotX, rotX);
        gl.uniform3f(uniforms.uSunDir, sVec[0], sVec[1], sVec[2]);
        gl.uniform3f(uniforms.uCityDir, cVec[0], cVec[1], cVec[2]);
        gl.uniform1f(uniforms.uCloudDensity, biomeState.cloudDensity);
        gl.uniform1f(uniforms.uStormDark, biomeState.stormDark);
        gl.uniform1f(uniforms.uBiomeSnow, biomeState.biomeSnow);
        gl.uniform1f(uniforms.uBiomeArid, biomeState.biomeArid);
        gl.uniform1f(uniforms.uBiomeSunny, biomeState.biomeSunny);
        gl.uniform1f(uniforms.uRainWet, biomeState.rainWet);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (hudCtx) {
        drawFallback2D(hudCtx, cx, cy, w, h, radius);
      }

      if (hudCtx) drawCityHud(hudCtx, cx, cy, w, h, radius, tSec);
      rafId = requestAnimationFrame(render);
    };

    const onDown = e => {
      dragging = true;
      userMoved = true;
      lastX = e.clientX;
      lastY = e.clientY;
      velY = 0;
      velX = 0;
      wrap.setPointerCapture?.(e.pointerId);
    };
    const onMove = e => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      velY = dx * 0.008;
      velX = dy * 0.007;
      rotY += velY;
      rotX = Math.max(-1.25, Math.min(1.25, rotX + velX));
    };
    const onUp = () => { dragging = false; };

    wrap.addEventListener('pointerdown', onDown);
    wrap.addEventListener('pointermove', onMove);
    wrap.addEventListener('pointerup', onUp);
    wrap.addEventListener('pointercancel', onUp);

    const syncVisibility = () => {
      if (!alive) return;
      if (isHidden()) {
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      } else if (rafId === null) {
        rafId = requestAnimationFrame(render);
      }
    };

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(wrap);
    }
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', syncVisibility);
    window.addEventListener('aero-visibility-change', syncVisibility);

    resize();
    if (!isHidden()) rafId = requestAnimationFrame(render);

    return {
      setCity(next) {
        if (!next) return;
        city = {
          name: next.name || city.name,
          lat: Number.isFinite(Number(next.lat)) ? Number(next.lat) : city.lat,
          lon: Number.isFinite(Number(next.lon)) ? Number(next.lon) : city.lon,
          temp: next.temp ?? city.temp,
          condition: next.condition || city.condition,
          isDay: next.isDay !== undefined ? next.isDay : city.isDay
        };
        targetRotY = -city.lon * DEG2RAD;
        targetRotX = Math.max(-1.15, Math.min(1.15, city.lat * DEG2RAD * 0.82));
        userMoved = false;
      },
      resize,
      destroy() {
        alive = false;
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (ro) ro.disconnect();
        window.removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', syncVisibility);
        window.removeEventListener('aero-visibility-change', syncVisibility);
        wrap.removeEventListener('pointerdown', onDown);
        wrap.removeEventListener('pointermove', onMove);
        wrap.removeEventListener('pointerup', onUp);
        wrap.removeEventListener('pointercancel', onUp);
        glCanvas.removeEventListener('webglcontextlost', onContextLost, false);
        if (gl) {
          for (const t of glTextures) {
            try { gl.deleteTexture(t); } catch {}
          }
          if (quadBuf) {
            try { gl.deleteBuffer(quadBuf); } catch {}
            quadBuf = null;
          }
          if (program) {
            try { gl.deleteProgram(program); } catch {}
          }
          try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
        }
      }
    };
  }

  return {
    latLonToVec3,
    getUtcSunLatLon,
    mountEarthGlobe
  };
}));
