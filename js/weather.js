/**
 * Hourly Weather Forecast Widget — Phường Tân Thành, tỉnh Cà Mau (Phường 5, TP. Cà Mau cũ)
 * Powered by Open-Meteo (free, no API key required, CORS-enabled).
 */

const CAMAU_LAT = 9.1768;
const CAMAU_LON = 105.1524;
const CACHE_KEY = 'bmc_pos_weather_camau_v1';
const CACHE_TTL_MS = 15 * 60 * 1000;

function weatherInfoFromCode(code) {
  const c = Number(code);
  if (c === 0) return { label: 'Trời quang đãng', icon: 'sun' };
  if (c === 1 || c === 2) return { label: 'Ít mây, nắng nhẹ', icon: 'partly' };
  if (c === 3) return { label: 'Trời nhiều mây', icon: 'cloud' };
  if (c === 45 || c === 48) return { label: 'Có sương mù nhẹ', icon: 'cloud' };
  if ([51, 53, 55, 56, 57].includes(c)) return { label: 'Có mưa phùn nhẹ', icon: 'rain' };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(c)) return { label: 'Có mưa rào', icon: 'rain' };
  if ([95, 96, 99].includes(c)) return { label: 'Có mưa dông', icon: 'storm' };
  return { label: 'Có mây rải rác', icon: 'partly' };
}

function renderWeatherIcon(type) {
  if (type === 'sun') {
    return `<svg viewBox="0 0 28 28" fill="none"><circle cx="14" cy="14" r="5.5" fill="#FDE047"/><path d="M14 3.5v3M14 21.5v3M3.5 14h3M21.5 14h3M6.6 6.6l2.1 2.1M19.3 19.3l2.1 2.1M21.4 6.6l-2.1 2.1M8.7 19.3l-2.1 2.1" stroke="#FDE047" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  if (type === 'partly') {
    return `<svg viewBox="0 0 28 28" fill="none"><circle cx="18.5" cy="9.5" r="4" fill="#FDE047"/><path d="M18.5 3v1.8M25 9.5h-1.8M23.1 4.9l-1.3 1.3M13.9 4.9l1.3 1.3" stroke="#FDE047" stroke-width="1.6" stroke-linecap="round"/><path d="M8.5 21.5h11a4.2 4.2 0 0 0 .6-8.35A5.5 5.5 0 0 0 9.4 11.4 4.8 4.8 0 0 0 8.5 21.5Z" fill="#FFFFFF"/></svg>`;
  }
  if (type === 'rain') {
    return `<svg viewBox="0 0 28 28" fill="none"><path d="M7.5 17.5h12.5a3.8 3.8 0 0 0 .5-7.55A5.2 5.2 0 0 0 10.3 8.4a4.5 4.5 0 0 0-2.8 9.1Z" fill="#FFFFFF"/><path d="M10 20.5l-1 3.2M14.5 20.5l-1 3.2M19 20.5l-1 3.2" stroke="#7DD3FC" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  if (type === 'storm') {
    return `<svg viewBox="0 0 28 28" fill="none"><path d="M7.5 17h12.5a3.8 3.8 0 0 0 .5-7.55A5.2 5.2 0 0 0 10.3 7.9a4.5 4.5 0 0 0-2.8 9.1Z" fill="#E2E8F0"/><path d="M15 17.5l-2.5 4h2.6l-1.3 3.8 4.4-5.4h-2.6l1.4-2.4z" fill="#FDE047"/></svg>`;
  }
  return `<svg viewBox="0 0 28 28" fill="none"><path d="M7.5 20.5h13a4.2 4.2 0 0 0 .6-8.35A5.6 5.6 0 0 0 10.2 10.3a4.8 4.8 0 0 0-2.7 10.2Z" fill="#FFFFFF"/></svg>`;
}

function getVietnamHourKey() {
  const now = new Date();
  const vn = new Date(now.getTime() + (now.getTimezoneOffset() + 420) * 60000);
  const y = vn.getFullYear();
  const m = String(vn.getMonth() + 1).padStart(2, '0');
  const d = String(vn.getDate()).padStart(2, '0');
  const h = String(vn.getHours()).padStart(2, '0');
  return `${y}-${m}-${d}T${h}:00`;
}

function buildSlots(data) {
  const times = data?.hourly?.time || [];
  const temps = data?.hourly?.temperature_2m || [];
  const codes = data?.hourly?.weather_code || [];
  const rains = data?.hourly?.precipitation_probability || [];
  const gusts = data?.hourly?.wind_gusts_10m || [];

  const curKey = getVietnamHourKey();
  let startIdx = times.indexOf(curKey);
  if (startIdx < 0) startIdx = 0;

  const slots = [];
  let maxGust = Math.round(Number(data?.current?.wind_gusts_10m || 0));
  let maxRain = 0;
  let rainHour = '';

  for (let i = 0; i < 7; i++) {
    const idx = startIdx + i;
    if (idx >= times.length) break;
    const tStr = times[idx] || '';
    const hr = tStr.slice(11, 13);
    const temp = Math.round(Number(i === 0 && data?.current?.temperature_2m != null ? data.current.temperature_2m : temps[idx]));
    const code = i === 0 && data?.current?.weather_code != null ? data.current.weather_code : codes[idx];
    const rain = Math.round(Number(rains[idx] || 0));
    const gust = Math.round(Number(gusts[idx] || 0));
    if (gust > maxGust) maxGust = gust;
    if (rain > maxRain) {
      maxRain = rain;
      rainHour = `${hr}:00`;
    }
    slots.push({
      isNow: i === 0,
      label: i === 0 ? 'Bây giờ' : hr,
      temp,
      rain,
      info: weatherInfoFromCode(code)
    });
  }

  const nowInfo = slots[0]?.info || weatherInfoFromCode(data?.current?.weather_code);
  const rainNote = maxRain >= 30 ? `Khả năng mưa ${maxRain}% lúc ${rainHour}. ` : '';
  const summary = `${nowInfo.label}. ${rainNote}Gió giật tối đa khoảng ${maxGust || 12} km/h.`;

  return { slots, summary };
}

function renderCard(container, payload) {
  const { slots, summary } = buildSlots(payload);
  if (!slots.length) return;

  container.innerHTML = `
    <div class="weather-head">
      <div class="weather-summary">${summary}</div>
      <span class="weather-loc" title="Phường Tân Thành, tỉnh Cà Mau (Phường 5 cũ)">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
        P. Tân Thành, Cà Mau
      </span>
    </div>
    <div class="weather-hours">
      ${slots
        .map(
          (s) => `
        <div class="weather-slot ${s.isNow ? 'is-now' : ''}">
          <span class="weather-hr">${s.label}</span>
          <span class="weather-ico" aria-label="${s.info.label}">${renderWeatherIcon(s.info.icon)}</span>
          <span class="weather-rain">${s.rain >= 20 ? `${s.rain}%` : ''}</span>
          <span class="weather-temp">${s.temp}°</span>
        </div>
      `
        )
        .join('')}
    </div>
  `;
  container.hidden = false;
}

export async function loadCaMauWeather(container) {
  if (!container) return;

  try {
    const cachedRaw = localStorage.getItem(CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (cached && cached.data && Date.now() - cached.savedAt < CACHE_TTL_MS) {
        renderCard(container, cached.data);
        return;
      }
    }
  } catch {}

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${CAMAU_LAT}&longitude=${CAMAU_LON}` +
    `&current=temperature_2m,weather_code,wind_gusts_10m` +
    `&hourly=temperature_2m,weather_code,precipitation_probability,wind_gusts_10m` +
    `&timezone=Asia%2FHo_Chi_Minh&forecast_days=2`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
    } catch {}
    renderCard(container, data);
  } catch {
    container.innerHTML = `
      <div class="weather-head" style="border-bottom:0;padding-bottom:0;">
        <div class="weather-summary">Không thể tải dự báo thời tiết lúc này (kiểm tra kết nối mạng).</div>
        <span class="weather-loc">P. Tân Thành, Cà Mau</span>
      </div>
    `;
    container.hidden = false;
  }
}
