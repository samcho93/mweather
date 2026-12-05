// 대한민국 주요 명산 프리셋 데이터 (정확한 정상 좌표 및 표고)
const PRESET_MOUNTAINS = [
  { id: 'hallasan', name: '한라산 백록담', region: '제주특별자치도', elevation: 1947, lat: 33.3617, lon: 126.5292 },
  { id: 'jirisan', name: '지리산 천왕봉', region: '경상남도 산청/함양', elevation: 1915, lat: 35.3369, lon: 127.7306 },
  { id: 'seoraksan', name: '설악산 대청봉', region: '강원도 속초/인제/양양', elevation: 1708, lat: 38.1194, lon: 128.4656 },
  { id: 'deogyusan', name: '덕유산 향적봉', region: '전북 무주', elevation: 1614, lat: 35.8597, lon: 127.7464 },
  { id: 'odaesan', name: '오대산 비로봉', region: '강원도 평창/홍천', elevation: 1563, lat: 37.7944, lon: 128.5433 },
  { id: 'taebaeksan', name: '태백산 장군봉', region: '강원도 태백', elevation: 1567, lat: 37.0964, lon: 128.9169 },
  { id: 'sobaeksan', name: '소백산 비로봉', region: '충북 단양/경북 영주', elevation: 1439, lat: 36.9575, lon: 128.4847 },
  { id: 'bukhansan', name: '북한산 백운대', region: '서울/경기 고양', elevation: 836, lat: 37.6588, lon: 126.9779 },
  { id: 'gwanaksan', name: '관악산 연주대', region: '서울/경기 과천', elevation: 632, lat: 37.4453, lon: 126.9641 },
  { id: 'mudeungsan', name: '무등산 천왕봉', region: '광주/전남 화순', elevation: 1187, lat: 35.1342, lon: 126.9886 }
];

// WMO 기상 코드 매핑
const WMO_CODES = {
  0: { icon: '☀️', desc: '맑음' },
  1: { icon: '🌤️', desc: '대체로 맑음' },
  2: { icon: '⛅', desc: '구름 조금' },
  3: { icon: '☁️', desc: '흐림' },
  45: { icon: '🌫️', desc: '짙은 안개(운무)' },
  48: { icon: '🌫️', desc: '서리 안개(상고대 주의)' },
  51: { icon: '🌦️', desc: '가벼운 이슬비' },
  53: { icon: '🌦️', desc: '이슬비' },
  55: { icon: '🌧️', desc: '강한 이슬비' },
  61: { icon: '🌧️', desc: '약한 비' },
  63: { icon: '🌧️', desc: '비' },
  65: { icon: '⛈️', desc: '강한 비' },
  71: { icon: '🌨️', desc: '약한 눈' },
  73: { icon: '🌨️', desc: '눈' },
  75: { icon: '❄️', desc: '강한 눈(폭설 주의)' },
  77: { icon: '❄️', desc: '싸락눈' },
  80: { icon: '🌦️', desc: '약한 소나기' },
  81: { icon: '🌧️', desc: '소나기' },
  82: { icon: '⛈️', desc: '강한 소나기' },
  85: { icon: '🌨️', desc: '눈보라' },
  86: { icon: '❄️', desc: '강한 눈보라' },
  95: { icon: '⚡', desc: '뇌우(낙뢰 위험)' },
  96: { icon: '⛈️', desc: '우박 동반 뇌우' },
  99: { icon: '⛈️', desc: '강한 우박 뇌우' }
};

let currentMountain = PRESET_MOUNTAINS[2]; // 기본: 설악산 대청봉
let favorites = JSON.parse(localStorage.getItem('mountain_favorites') || '[]');
let deferredInstallPrompt = null;

// DOM 요소
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const dropdown = document.getElementById('searchResultsDropdown');
const presetChips = document.getElementById('presetChips');
const statusMessage = document.getElementById('statusMessage');
const dashboard = document.getElementById('dashboard');
const favBtn = document.getElementById('favBtn');
const favoritesList = document.getElementById('favoritesList');
const installBtn = document.getElementById('installBtn');
const offlineBadge = document.getElementById('offlineBadge');

// 초기화
document.addEventListener('DOMContentLoaded', () => {
  renderPresetChips();
  renderFavorites();
  loadMountainWeather(currentMountain);
  registerServiceWorker();
  setupPWAInstall();
  setupNetworkListeners();
});

// 프리셋 칩 렌더링
function renderPresetChips() {
  presetChips.innerHTML = PRESET_MOUNTAINS.map(m => `
    <button class="chip ${m.id === currentMountain.id ? 'active' : ''}" data-id="${m.id}">
      ${m.name.split(' ')[0]} (${m.elevation}m)
    </button>
  `).join('');

  presetChips.querySelectorAll('.chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const selected = PRESET_MOUNTAINS.find(m => m.id === btn.dataset.id);
      if (selected) {
        loadMountainWeather(selected);
      }
    });
  });
}

// 검색 기능 (프리셋 + Open-Meteo 지오코딩 API 결합)
async function handleSearch() {
  const query = searchInput.value.trim();
  if (!query) {
    dropdown.classList.add('hidden');
    return;
  }

  // 1) 로컬 명산 프리셋 매칭
  const localMatches = PRESET_MOUNTAINS.filter(m =>
    m.name.includes(query) || m.region.includes(query)
  );

  // 2) Open-Meteo Geocoding API 검색
  let apiMatches = [];
  try {
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=8&language=ko&format=json`);
    const data = await res.json();
    if (data.results) {
      apiMatches = data.results.map(item => ({
        id: `geo_${item.id}`,
        name: item.name,
        region: [item.country, item.admin1, item.admin2].filter(Boolean).join(' '),
        elevation: Math.round(item.elevation || 500),
        lat: item.latitude,
        lon: item.longitude,
        featureCode: item.feature_code
      }));
    }
  } catch (e) {
    console.warn('지오코딩 검색 실패 (오프라인 또는 네트워크 오류):', e);
  }

  const combined = [...localMatches];
  apiMatches.forEach(am => {
    if (!combined.some(c => Math.abs(c.lat - am.lat) < 0.02 && Math.abs(c.lon - am.lon) < 0.02)) {
      combined.push(am);
    }
  });

  renderDropdown(combined);
}

function renderDropdown(items) {
  if (items.length === 0) {
    dropdown.innerHTML = `<div class="dropdown-item"><span>검색 결과가 없습니다.</span></div>`;
  } else {
    dropdown.innerHTML = items.map((item, idx) => `
      <div class="dropdown-item" data-idx="${idx}">
        <div>
          <strong>${item.name}</strong>
          <div class="dropdown-sub">${item.region}</div>
        </div>
        <span class="elevation-tag">해발 ${item.elevation.toLocaleString()}m</span>
      </div>
    `).join('');

    dropdown.querySelectorAll('.dropdown-item').forEach((el, idx) => {
      el.addEventListener('click', () => {
        dropdown.classList.add('hidden');
        searchInput.value = items[idx].name;
        loadMountainWeather(items[idx]);
      });
    });
  }
  dropdown.classList.remove('hidden');
}

searchBtn.addEventListener('click', handleSearch);
searchInput.addEventListener('input', () => {
  clearTimeout(window._searchTimer);
  window._searchTimer = setTimeout(handleSearch, 300);
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-section')) {
    dropdown.classList.add('hidden');
  }
});

// 날씨 API 호출 (Open-Meteo 고도 파라미터 전달)
async function loadMountainWeather(mountain) {
  currentMountain = mountain;
  renderPresetChips();
  updateFavButton();

  statusMessage.classList.remove('hidden');
  dashboard.classList.add('hidden');

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${mountain.lat}&longitude=${mountain.lon}&elevation=${mountain.elevation}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_gusts_10m&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,wind_speed_10m_max&wind_speed_unit=ms&timezone=auto`;

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error('기상 데이터 응답 오류');
    const data = await response.json();

    // 오프라인 대비 마지막 조회 데이터 캐싱
    localStorage.setItem(`weather_cache_${mountain.id}`, JSON.stringify({
      mountain,
      data,
      cachedAt: new Date().toISOString()
    }));

    renderDashboard(mountain, data);
  } catch (err) {
    console.warn('네트워크 오류, 캐시 확인:', err);
    const cached = localStorage.getItem(`weather_cache_${mountain.id}`);
    if (cached) {
      const parsed = JSON.parse(cached);
      renderDashboard(parsed.mountain, parsed.data, parsed.cachedAt);
    } else {
      statusMessage.innerHTML = `<p>⚠️ 기상 데이터를 불러올 수 없습니다. 인터넷 연결을 확인해주세요.</p>`;
    }
  }
}

// 대시보드 렌더링
function renderDashboard(mountain, data, cachedAt = null) {
  const cur = data.current;
  const wmo = WMO_CODES[cur.weather_code] || { icon: '🌡️', desc: '기상 정보' };

  document.getElementById('peakRegion').textContent = mountain.region;
  document.getElementById('peakElevation').textContent = `해발 ${mountain.elevation.toLocaleString()}m`;
  document.getElementById('peakName').textContent = mountain.name;
  document.getElementById('updateTime').textContent = cachedAt
    ? `오프라인 캐시 데이터 (${new Date(cachedAt).toLocaleString('ko-KR')})`
    : `기준 시각: ${cur.time.replace('T', ' ')}`;

  document.getElementById('weatherIcon').textContent = wmo.icon;
  document.getElementById('currentTemp').textContent = Math.round(cur.temperature_2m * 10) / 10;
  document.getElementById('weatherDesc').textContent = wmo.desc;

  document.getElementById('apparentTemp').textContent = `${Math.round(cur.apparent_temperature * 10) / 10}°C`;
  document.getElementById('windInfo').textContent = `${cur.wind_speed_10m} / ${cur.wind_gusts_10m} m/s`;

  const todayPrecipProb = data.daily.precipitation_probability_max[0] ?? 0;
  document.getElementById('precipHumidity').textContent = `${todayPrecipProb}% / ${cur.relative_humidity_2m}%`;

  const sunrise = data.daily.sunrise[0]?.split('T')[1] || '--:--';
  const sunset = data.daily.sunset[0]?.split('T')[1] || '--:--';
  document.getElementById('sunTimes').textContent = `${sunrise} / ${sunset}`;

  // 산행 안전 지수 계산
  evaluateSafety(cur);

  // 고도별 기온 비교 (정상 vs 중턱 vs 들머리)
  renderAltitudeBreakdown(mountain.elevation, cur.temperature_2m, cur.wind_speed_10m);

  // 시간별 예보 (현재 이후 24시간)
  renderHourly(data.hourly);

  // 주간 예보
  renderDaily(data.daily);

  statusMessage.classList.add('hidden');
  dashboard.classList.remove('hidden');
}

function evaluateSafety(cur) {
  const safetyBox = document.getElementById('safetyBox');
  const safetyLevel = document.getElementById('safetyLevel');
  const safetyAdvice = document.getElementById('safetyAdvice');

  safetyBox.classList.remove('caution', 'danger');

  const wind = cur.wind_gusts_10m || cur.wind_speed_10m;
  const temp = cur.apparent_temperature;
  const code = cur.weather_code;

  if ([95, 96, 99, 75, 86, 65].includes(code) || wind >= 15 || temp <= -15) {
    safetyBox.classList.add('danger');
    safetyLevel.textContent = '위험 (산행 자제)';
    safetyAdvice.textContent = '강풍·악천후 또는 극심한 저체온증 위험이 있습니다. 입산을 자제하세요.';
  } else if ([45, 48, 61, 63, 71, 73, 80, 81, 85].includes(code) || wind >= 9 || temp <= -5) {
    safetyBox.classList.add('caution');
    safetyLevel.textContent = '주의 (장비 필수)';
    safetyAdvice.textContent = '바람이 강하거나 시야·노면 상태가 불량할 수 있습니다. 방풍의·아이젠 등을 챙기세요.';
  } else {
    safetyLevel.textContent = '양호 (산행 적합)';
    safetyAdvice.textContent = '기상 여건이 안정적입니다. 충분한 식수와 행동식을 지참하세요.';
  }
}

function renderAltitudeBreakdown(summitElev, summitTemp, windSpeed) {
  const container = document.getElementById('altitudeList');
  const baseElev = Math.max(100, Math.round(summitElev * 0.25));
  const midElev = Math.round((summitElev + baseElev) / 2);

  // 표준 기온 감률: 100m당 0.65°C 상승 (고도가 낮아질수록 기온 상승)
  const calcTemp = (elev) => (summitTemp + ((summitElev - elev) / 100) * 0.65).toFixed(1);

  const levels = [
    { label: `정상 (${summitElev.toLocaleString()}m)`, temp: summitTemp.toFixed(1), note: `풍속 ${windSpeed}m/s 체감 영향 큼`, isSummit: true },
    { label: `중턱 능선 (${midElev.toLocaleString()}m)`, temp: calcTemp(midElev), note: '능선 바람 주의', isSummit: false },
    { label: `탐방지원센터/들머리 (${baseElev.toLocaleString()}m)`, temp: calcTemp(baseElev), note: '출발 지점 예상 기온', isSummit: false }
  ];

  container.innerHTML = levels.map(l => `
    <div class="alt-row ${l.isSummit ? 'summit' : ''}">
      <div>
        <strong>${l.label}</strong>
        <div class="dropdown-sub">${l.note}</div>
      </div>
      <strong>${l.temp}°C</strong>
    </div>
  `).join('');
}

function renderHourly(hourly) {
  const container = document.getElementById('hourlyScroll');
  const now = new Date();
  let startIdx = hourly.time.findIndex(t => new Date(t) >= now);
  if (startIdx < 0) startIdx = 0;

  const sliceEnd = Math.min(startIdx + 24, hourly.time.length);
  let html = '';

  for (let i = startIdx; i < sliceEnd; i += 2) {
    const timeStr = hourly.time[i].split('T')[1].slice(0, 5);
    const wmo = WMO_CODES[hourly.weather_code[i]] || { icon: '🌡️' };
    const temp = Math.round(hourly.temperature_2m[i]);
    const wind = hourly.wind_speed_10m[i];

    html += `
      <div class="hour-card">
        <div class="hour-time">${timeStr}</div>
        <div class="hour-icon">${wmo.icon}</div>
        <div class="hour-temp">${temp}°C</div>
        <div class="hour-wind">💨 ${wind}m/s</div>
      </div>
    `;
  }
  container.innerHTML = html;
}

function renderDaily(daily) {
  const container = document.getElementById('dailyList');
  const days = ['일', '월', '화', '수', '목', '금', '토'];

  container.innerHTML = daily.time.map((dateStr, idx) => {
    const d = new Date(dateStr);
    const dayLabel = idx === 0 ? '오늘' : `${d.getMonth() + 1}/${d.getDate()} (${days[d.getDay()]})`;
    const wmo = WMO_CODES[daily.weather_code[idx]] || { icon: '🌡️', desc: '' };
    const prob = daily.precipitation_probability_max[idx] ?? 0;
    const minT = Math.round(daily.temperature_2m_min[idx]);
    const maxT = Math.round(daily.temperature_2m_max[idx]);

    return `
      <div class="daily-row">
        <span><strong>${dayLabel}</strong></span>
        <span>${wmo.icon}</span>
        <span class="daily-precip">💧 ${prob}%</span>
        <span class="daily-temps"><span class="temp-min">${minT}°</span> / ${maxT}°</span>
      </div>
    `;
  }).join('');
}

// 즐겨찾기 관리
function updateFavButton() {
  const exists = favorites.some(f => f.id === currentMountain.id);
  favBtn.textContent = exists ? '★' : '☆';
}

favBtn.addEventListener('click', () => {
  const idx = favorites.findIndex(f => f.id === currentMountain.id);
  if (idx >= 0) {
    favorites.splice(idx, 1);
  } else {
    favorites.push(currentMountain);
  }
  localStorage.setItem('mountain_favorites', JSON.stringify(favorites));
  updateFavButton();
  renderFavorites();
});

function renderFavorites() {
  if (favorites.length === 0) {
    favoritesList.innerHTML = `<p class="empty-text">즐겨찾기한 산이 없습니다. 상단 ☆ 버튼을 눌러 추가하세요.</p>`;
    return;
  }

  favoritesList.innerHTML = favorites.map(f => `
    <div class="fav-chip" data-id="${f.id}">
      <span>⛰️ <strong>${f.name}</strong> (${f.elevation}m)</span>
    </div>
  `).join('');

  favoritesList.querySelectorAll('.fav-chip').forEach(el => {
    el.addEventListener('click', () => {
      const target = favorites.find(f => f.id === el.dataset.id);
      if (target) loadMountainWeather(target);
    });
  });
}

// PWA Service Worker 등록 (GitHub Pages 상대 경로 호환)
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
      .then(reg => console.log('Service Worker 등록 성공:', reg.scope))
      .catch(err => console.warn('Service Worker 등록 실패:', err));
  }
}

// PWA 설치 프롬프트
function setupPWAInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installBtn.classList.remove('hidden');
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      installBtn.classList.add('hidden');
    }
    deferredInstallPrompt = null;
  });
}

// 온라인/오프라인 상태 감지
function setupNetworkListeners() {
  const updateOnlineStatus = () => {
    if (navigator.onLine) {
      offlineBadge.classList.add('hidden');
    } else {
      offlineBadge.classList.remove('hidden');
    }
  };
  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);
  updateOnlineStatus();
}
