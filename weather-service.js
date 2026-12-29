// =============================================
// AERO BROWSER — Keyless Open-Meteo Weather Service
// =============================================
'use strict';

const https = require('node:https');

const REQUEST_TIMEOUT_MS = 7000;
const MAX_SEARCH_BYTES = 128 * 1024;
const MAX_FORECAST_BYTES = 256 * 1024;

const WMO_WEATHER_MAP = Object.freeze({
  0: { label: 'Ciel dégagé', icon: 'sun' },
  1: { label: 'Peu nuageux', icon: 'partly' },
  2: { label: 'Partiellement nuageux', icon: 'partly' },
  3: { label: 'Couvert', icon: 'cloud' },
  45: { label: 'Brouillard', icon: 'fog' },
  48: { label: 'Brouillard givrant', icon: 'fog' },
  51: { label: 'Bruine légère', icon: 'rain' },
  53: { label: 'Bruine modérée', icon: 'rain' },
  55: { label: 'Bruine dense', icon: 'rain' },
  56: { label: 'Bruine verglaçante', icon: 'rain' },
  57: { label: 'Bruine verglaçante dense', icon: 'rain' },
  61: { label: 'Pluie faible', icon: 'rain' },
  63: { label: 'Pluie modérée', icon: 'rain' },
  65: { label: 'Pluie forte', icon: 'rain' },
  66: { label: 'Pluie verglaçante', icon: 'rain' },
  67: { label: 'Pluie verglaçante forte', icon: 'rain' },
  71: { label: 'Neige faible', icon: 'snow' },
  73: { label: 'Neige modérée', icon: 'snow' },
  75: { label: 'Neige forte', icon: 'snow' },
  77: { label: 'Grains de neige', icon: 'snow' },
  80: { label: 'Averses légères', icon: 'rain' },
  81: { label: 'Averses modérées', icon: 'rain' },
  82: { label: 'Averses violentes', icon: 'rain' },
  85: { label: 'Averses de neige', icon: 'snow' },
  86: { label: 'Fortes averses de neige', icon: 'snow' },
  95: { label: 'Orage', icon: 'storm' },
  96: { label: 'Orage avec grêle', icon: 'storm' },
  99: { label: 'Orage violent avec grêle', icon: 'storm' }
});

function describeWmoCode(code) {
  const n = Number(code);
  if (Number.isInteger(n) && Object.prototype.hasOwnProperty.call(WMO_WEATHER_MAP, n)) {
    return WMO_WEATHER_MAP[n];
  }
  return { label: 'Variable', icon: 'cloud' };
}

function getJson(url, maxBytes, { requestImpl = https.get, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  return new Promise(resolve => {
    let settled = false;
    const finish = val => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    try {
      const req = requestImpl(url, {
        timeout: timeoutMs,
        headers: {
          'User-Agent': 'Aero-Browser',
          'Accept': 'application/json'
        }
      }, res => {
        if (res.statusCode !== 200) {
          res.resume();
          return finish({ ok: false, error: `HTTP ${res.statusCode || 0}` });
        }
        let body = '';
        let total = 0;
        res.setEncoding('utf8');
        res.on('data', chunk => {
          total += Buffer.byteLength(chunk, 'utf8');
          if (total > maxBytes) {
            req.destroy();
            return finish({ ok: false, error: 'Réponse trop volumineuse' });
          }
          body += chunk;
        });
        res.on('end', () => {
          try {
            finish({ ok: true, data: JSON.parse(body) });
          } catch {
            finish({ ok: false, error: 'Réponse météo invalide' });
          }
        });
        res.on('error', () => finish({ ok: false, error: 'Erreur réseau' }));
      });
      req.on('timeout', () => {
        req.destroy();
        finish({ ok: false, error: 'Délai dépassé' });
      });
      req.on('error', () => finish({ ok: false, error: 'Hors-ligne ou service inaccessible' }));
    } catch {
      finish({ ok: false, error: 'Erreur de requête' });
    }
  });
}

async function searchCities(query, opts = {}) {
  const q = String(query || '').trim().slice(0, 120);
  if (q.length < 2) return { ok: true, results: [] };
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=fr&format=json`;
  const res = await getJson(url, MAX_SEARCH_BYTES, opts);
  if (!res.ok) return { ok: false, error: res.error || 'Recherche impossible', results: [] };
  const rawList = Array.isArray(res.data?.results) ? res.data.results : [];
  const results = rawList
    .filter(item => item && Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude)) && typeof item.name === 'string')
    .slice(0, 6)
    .map(item => ({
      name: item.name.trim().slice(0, 80),
      admin1: typeof item.admin1 === 'string' ? item.admin1.trim().slice(0, 80) : '',
      country: typeof item.country === 'string' ? item.country.trim().slice(0, 80) : '',
      latitude: Number(item.latitude),
      longitude: Number(item.longitude)
    }));
  return { ok: true, results };
}

async function fetchForecast(lat, lon, opts = {}) {
  const latitude = Number(lat);
  const longitude = Number(lon);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return { ok: false, error: 'Coordonnées invalides' };
  }
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latitude.toFixed(4))}` +
    `&longitude=${encodeURIComponent(longitude.toFixed(4))}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure,visibility,is_day` +
    `&hourly=temperature_2m,weather_code,uv_index,precipitation_probability` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset` +
    `&forecast_days=7&timezone=auto`;
  const res = await getJson(url, MAX_FORECAST_BYTES, opts);
  if (!res.ok) return { ok: false, error: res.error || 'Météo indisponible' };
  const d = res.data || {};
  const cur = d.current || {};
  const curDesc = describeWmoCode(cur.weather_code);

  const hourlyTimes = Array.isArray(d.hourly?.time) ? d.hourly.time : [];
  const hourlyTemps = Array.isArray(d.hourly?.temperature_2m) ? d.hourly.temperature_2m : [];
  const hourlyCodes = Array.isArray(d.hourly?.weather_code) ? d.hourly.weather_code : [];
  const hourlyPrecip = Array.isArray(d.hourly?.precipitation_probability) ? d.hourly.precipitation_probability : [];
  const hourlyUv = Array.isArray(d.hourly?.uv_index) ? d.hourly.uv_index : [];

  // Find index matching current time hour (or start at 0)
  const curTimePrefix = typeof cur.time === 'string' ? cur.time.slice(0, 13) : '';
  let startIdx = curTimePrefix ? hourlyTimes.findIndex(t => typeof t === 'string' && t.startsWith(curTimePrefix)) : 0;
  if (startIdx < 0) startIdx = 0;

  const hourly = [];
  for (let i = startIdx; i < Math.min(hourlyTimes.length, startIdx + 24); i++) {
    const desc = describeWmoCode(hourlyCodes[i]);
    hourly.push({
      time: String(hourlyTimes[i] || ''),
      temp: Number.isFinite(Number(hourlyTemps[i])) ? Math.round(Number(hourlyTemps[i])) : null,
      code: Number(hourlyCodes[i]) || 0,
      label: desc.label,
      icon: desc.icon,
      precipProb: Number.isFinite(Number(hourlyPrecip[i])) ? Math.round(Number(hourlyPrecip[i])) : 0
    });
  }

  const dailyTimes = Array.isArray(d.daily?.time) ? d.daily.time : [];
  const dailyMin = Array.isArray(d.daily?.temperature_2m_min) ? d.daily.temperature_2m_min : [];
  const dailyMax = Array.isArray(d.daily?.temperature_2m_max) ? d.daily.temperature_2m_max : [];
  const dailyCodes = Array.isArray(d.daily?.weather_code) ? d.daily.weather_code : [];
  const dailyPrecip = Array.isArray(d.daily?.precipitation_probability_max) ? d.daily.precipitation_probability_max : [];
  const dailyUv = Array.isArray(d.daily?.uv_index_max) ? d.daily.uv_index_max : [];
  const dailySunrise = Array.isArray(d.daily?.sunrise) ? d.daily.sunrise : [];
  const dailySunset = Array.isArray(d.daily?.sunset) ? d.daily.sunset : [];

  const daily = [];
  for (let i = 0; i < Math.min(7, dailyTimes.length); i++) {
    const desc = describeWmoCode(dailyCodes[i]);
    daily.push({
      date: String(dailyTimes[i] || ''),
      min: Number.isFinite(Number(dailyMin[i])) ? Math.round(Number(dailyMin[i])) : null,
      max: Number.isFinite(Number(dailyMax[i])) ? Math.round(Number(dailyMax[i])) : null,
      code: Number(dailyCodes[i]) || 0,
      label: desc.label,
      icon: desc.icon,
      precipProb: Number.isFinite(Number(dailyPrecip[i])) ? Math.round(Number(dailyPrecip[i])) : 0,
      sunrise: String(dailySunrise[i] || ''),
      sunset: String(dailySunset[i] || '')
    });
  }

  const currentUv = Number.isFinite(Number(hourlyUv[startIdx]))
    ? Math.round(Number(hourlyUv[startIdx]) * 10) / 10
    : (Number.isFinite(Number(dailyUv[0])) ? Math.round(Number(dailyUv[0]) * 10) / 10 : 0);

  return {
    ok: true,
    timezone: typeof d.timezone === 'string' ? d.timezone : '',
    current: {
      temp: Number.isFinite(Number(cur.temperature_2m)) ? Math.round(Number(cur.temperature_2m)) : null,
      feelsLike: Number.isFinite(Number(cur.apparent_temperature)) ? Math.round(Number(cur.apparent_temperature)) : null,
      humidity: Number.isFinite(Number(cur.relative_humidity_2m)) ? Math.round(Number(cur.relative_humidity_2m)) : null,
      windSpeed: Number.isFinite(Number(cur.wind_speed_10m)) ? Math.round(Number(cur.wind_speed_10m)) : null,
      windDir: cur.wind_direction_10m !== undefined && cur.wind_direction_10m !== null && Number.isFinite(Number(cur.wind_direction_10m))
        ? ((Math.round(Number(cur.wind_direction_10m)) % 360) + 360) % 360
        : null,
      pressure: cur.surface_pressure !== undefined && cur.surface_pressure !== null && Number.isFinite(Number(cur.surface_pressure))
        ? Math.round(Number(cur.surface_pressure))
        : null,
      visibilityKm: cur.visibility !== undefined && cur.visibility !== null && Number.isFinite(Number(cur.visibility))
        ? Math.round(Number(cur.visibility) / 100) / 10
        : null,
      uvIndex: currentUv,
      isDay: cur.is_day !== 0,
      code: Number(cur.weather_code) || 0,
      label: curDesc.label,
      icon: curDesc.icon
    },
    hourly,
    daily
  };
}

function parseGeoCity(data) {
  if (!data || typeof data !== 'object') return null;
  if (data.success === false) return null;
  const lat = Number(data.latitude);
  const lon = Number(data.longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 ||
      !Number.isFinite(lon) || lon < -180 || lon > 180) {
    return null;
  }
  const rawName = typeof data.city === 'string' ? data.city.trim() : '';
  const rawRegion = typeof data.region === 'string' ? data.region.trim() : '';
  const rawCountry = typeof data.country === 'string' ? data.country.trim() : '';
  return {
    name: (rawName || rawRegion || 'Ma position').slice(0, 80),
    country: rawCountry.slice(0, 80),
    latitude: lat,
    longitude: lon,
    isCurrentLocation: true
  };
}

async function locateCurrentCity(opts = {}) {
  const primary = await getJson('https://get.geojs.io/v1/ip/geo.json', 32 * 1024, opts);
  if (primary.ok) {
    const city = parseGeoCity(primary.data);
    if (city) return { ok: true, city };
  }
  const fallback = await getJson('https://ipwho.is/', 32 * 1024, opts);
  if (fallback.ok) {
    const city = parseGeoCity(fallback.data);
    if (city) return { ok: true, city };
  }
  return { ok: false, error: 'Localisation indisponible' };
}

module.exports = {
  WMO_WEATHER_MAP,
  describeWmoCode,
  searchCities,
  fetchForecast,
  locateCurrentCity
};
