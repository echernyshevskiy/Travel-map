// подсказка у ссылки Leaflet в подписи всех карт — по-русски (v3.51); до создания первой карты
L.Control.Attribution.prototype.options.prefix = L.Control.Attribution.prototype.options.prefix.replace(
  /title="[^"]*"/,
  'title="Библиотека интерактивных карт"'
);
// предел масштаба — у самой карты, а не по подложке: подложка при запуске
// может быть ещё не добавлена (группировке меток он нужен сразу)
// подписи кнопок масштаба — по-русски (их читают и экранные чтецы)
L.Control.Zoom.mergeOptions({ zoomInTitle: 'Приблизить', zoomOutTitle: 'Отдалить' });
let map = L.map('map', { worldCopyJump: true, maxZoom: 18 });
// Порядок Tab (v3.18): кнопки приближения — раньше точек на карте. Слои
// стоят выше по z-index, поэтому на вид ничего не меняется.
{
  const mc = map.getContainer();
  const cc = mc.querySelector('.leaflet-control-container');
  if (cc) mc.insertBefore(cc, map.getPane('mapPane'));
}
const WORLD_VIEW_BOUNDS = [
  [-58, -170],
  [78, 170]
];
// Карта открывается там, где её оставили: центр и масштаб запоминаются после
// каждого сдвига (с задержкой). Нет сохранённого — весь мир; на узком
// вертикальном экране (телефон) — так, чтобы карта заполняла его целиком
// (см. phoneStartView ниже). Отдалить до всего мира можно как обычно.
const MAP_VIEW_KEY = 'travel-map-mapview';
function readSavedMapView() {
  try {
    const v = JSON.parse(localStorage.getItem(MAP_VIEW_KEY) || 'null');
    if (!v || !isFinite(v.lat) || !isFinite(v.lng) || !isFinite(v.z)) return null;
    if (Math.abs(v.lat) > 85 || Math.abs(v.lng) > 540 || v.z < 0 || v.z > 19) return null;
    return { lat: +v.lat, lng: +v.lng, z: Math.round(+v.z) };
  } catch (e) {
    return null;
  }
}
let savedMapView = readSavedMapView();
// Весь мир на вертикальном экране занимает треть высоты, сверху и снизу —
// пустые поля. Поэтому на телефоне по умолчанию: наименьший масштаб, при
// котором карта по высоте заполняет экран; верхний край — у 82° с. ш.
// (Шпицберген, Земля Франца-Иосифа), низ — сколько поместится: южнее
// посещают реже; по долготе — середина отметок (медиана), а пока их нет — дом.
const START_TOP_LAT = 82;
function phoneStartView() {
  const size = map.getSize();
  if (!size.x || size.y < size.x * 1.15) return null; // не вертикальный экран — весь мир
  const z = Math.max(1, Math.ceil(Math.log2(size.y / 256)));
  let lng = null;
  try {
    const lngs = allEntries
      // города — по координатам; страны — по середине контура
      .map(e => {
        if (e.type === 'city') return e.lng;
        if (e.type !== 'country') return null;
        const b = countryBounds(e.countryKey);
        return b ? b.getCenter().lng : null;
      })
      .filter(v => isFinite(v))
      .sort((a, b) => a - b);
    if (lngs.length) lng = lngs[Math.floor(lngs.length / 2)];
  } catch (e) {
    /* данные ещё не загружены — ниже возьмём дом */
  }
  if (lng === null) {
    try {
      lng = isFinite(HOME_LOCATION.lng) ? HOME_LOCATION.lng : 40;
    } catch (e) {
      lng = 40; // самый первый кадр, дом ещё не прочитан
    }
  }
  const top = map.project([START_TOP_LAT, lng], z);
  const center = map.unproject(top.add([0, size.y / 2]), z);
  return { center: [center.lat, lng], zoom: z };
}
function applyStartView() {
  // размер контейнера мог измениться с прошлого раза (вёрстка телефона
  // достраивается после запуска) — пересчитываем, иначе масштаб будет по старому
  map.invalidateSize({ pan: false });
  if (savedMapView) map.setView([savedMapView.lat, savedMapView.lng], savedMapView.z, { animate: false });
  else {
    const phone = phoneStartView();
    if (phone) map.setView(phone.center, phone.zoom, { animate: false });
    // без анимации: вид ниже читается сразу, а с анимацией (небольшая смена
    // масштаба) он был бы ещё прежним — и «общий вид» запомнил бы старое место
    else map.fitBounds(WORLD_VIEW_BOUNDS, { animate: false });
  }
  const c = map.getCenter();
  startView = { lat: c.lat, lng: c.lng, z: map.getZoom() };
}
// карта всё ещё на стартовом виде (её не двигали ни человек, ни ссылка на
// поездку); мелкий сдвиг от пересчёта размера экрана не считается
function atStartView() {
  if (!startView || map.getZoom() !== startView.z) return false;
  const z = startView.z;
  return map.project(map.getCenter(), z).distanceTo(map.project([startView.lat, startView.lng], z)) < 40;
}
let startView = null;
applyStartView();
// Роза ветров — кнопка «общий вид»: забыть сохранённое место и вернуть карту
// к стартовому виду (на телефоне — во весь экран, на компьютере — весь мир)
document.getElementById('resetViewBtn').addEventListener('click', () => {
  savedMapView = null;
  prefRemove(MAP_VIEW_KEY);
  applyStartView();
});
let mapViewSaveTimer = null;
function saveMapViewSoon() {
  clearTimeout(mapViewSaveTimer);
  mapViewSaveTimer = setTimeout(() => {
    // в квизе «Где это?» и на глобусе вид карты служебный — не запоминаем
    if (document.body.classList.contains('quiz-map') || document.body.classList.contains('globe-mode')) return;
    // стартовый вид не запоминаем: карту двигало само приложение, а не человек
    if (atStartView()) return;
    const c = map.getCenter();
    prefSet(MAP_VIEW_KEY, JSON.stringify({ lat: +c.lat.toFixed(5), lng: +c.lng.toFixed(5), z: map.getZoom() }));
  }, 600);
}

// OpenStreetMap обновил правила использования плиток и стал отдавать вместо
// карты картинку «Access blocked». Причин у нас было три:
//  1) адрес вида {s}.tile.openstreetmap.org — обращение мимо их CDN;
//     правильный адрес без поддоменов: tile.openstreetmap.org;
//  2) отсутствовал заголовок Referer — он теперь обязателен. Leaflet 1.9.4
//     сам его не выставляет (это появилось в версиях после мая 2026),
//     поэтому задаём referrerPolicy явно;
//  3) при открытии файла с диска Referer не существует в принципе — там
//     плитки OSM работать не будут никогда, см. переключение ниже.
// Страница открыта с настоящего сайта (http/https), а не файлом с диска, не
// встроенным предпросмотром (about:srcdoc), не blob: и т. п. Только тогда есть
// Referer для подложки, работают относительные адреса (файлы границ) и кэш.
const SERVED_OVER_HTTP = /^https?:$/.test(location.protocol);
const TILE_REFERRER = 'strict-origin-when-cross-origin';
const streetLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 18,
  referrerPolicy: TILE_REFERRER,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
});
const topoLayer = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
  maxZoom: 18,
  maxNativeZoom: 17, // у OpenTopoMap плитки до 17-го; 18-й — увеличенный 17-й
  referrerPolicy: TILE_REFERRER,
  attribution: 'Map data: &copy; OpenStreetMap contributors, SRTM | Map style: &copy; OpenTopoMap (CC-BY-SA)'
});
// при запуске сразу ставим ту подложку, что выбрана (раньше всегда сначала
// грузилась обычная — лишние запросы к OSM, если включены «Подробная» или рельеф)
const SAVED_BASEMAP = prefGet('travel-map-basemap');
if (!SAVED_BASEMAP || SAVED_BASEMAP === 'street') {
  streetLayer.addTo(map);
  document.getElementById('map').classList.add('street-base');
}

// Подложка грузится с внешних серверов, а они в некоторых странах блокируются —
// пользователь видит вместо карты плитки с ошибкой. Но вся геометрия стран уже
// зашита в файл, поэтому карту можно рисовать без подложки вовсе: контуры на
// бумажном фоне. Это не запасной вариант «на крайний случай», а полноценный
// режим, работающий вообще без интернета.
let plainBaseLayer = null;
let basemapMode = 'street'; // street | vector | topo | plain

function buildPlainBaseLayer() {
  if (plainBaseLayer) return plainBaseLayer;
  plainBaseLayer = L.geoJSON(COUNTRIES_GEOJSON, {
    style: { color: '#B8A98A', weight: 0.7, fillColor: '#EFE7D2', fillOpacity: 1, interactive: false, className: 'plain-land' },
    interactive: false
  });
  return plainBaseLayer;
}

// названия подложек: пункты меню «Вид» и подпись его кнопки (v3.31 — без эмодзи;
// раньше кнопка подложки перебирала их по кругу и звалась включённой)
const BASEMAP_LABELS = {
  street: 'Обычная',
  vector: 'Подробная',
  topo: 'Рельеф',
  plain: 'Контуры'
};
// opts.auto — переключило само приложение (подложка не отвечает): выбор
// человека в настройках не трогаем, при следующем запуске он вернётся
function setBasemap(mode, opts) {
  const auto = !!(opts && opts.auto);
  if (!BASEMAP_LABELS[mode]) mode = 'street';
  [streetLayer, topoLayer].forEach(l => {
    if (map.hasLayer(l)) map.removeLayer(l);
  });
  if (plainBaseLayer && map.hasLayer(plainBaseLayer)) map.removeLayer(plainBaseLayer);
  hideVectorBasemap();
  basemapMode = mode;
  // у «Подробной» свой тёмный стиль — фильтр тёмной темы для растров ей не нужен (v3.20)
  document.getElementById('map').classList.toggle('vector-base', mode === 'vector');
  document.getElementById('map').classList.toggle('street-base', mode === 'street'); // фон в стыках плиток — вода
  if (mode === 'vector') {
    document.getElementById('map').classList.remove('plain-base');
    showVectorBasemap().catch(err => {
      logError('подробная карта', err);
      if (basemapMode !== 'vector') return;
      const noWebGL = /WebGL/.test(String(err && err.message));
      const offline = navigator.onLine === false;
      // Без WebGL — это навсегда для этого браузера: запоминаем обычную.
      // Сервис не ответил — временно: включаем обычную (без сети — контуры),
      // а выбор «Подробная» оставляем; приложение попробует снова позже
      if (!noWebGL && !offline) markVectorDown();
      setBasemap(offline ? 'plain' : 'street', { auto: !noWebGL });
      toast(
        noWebGL
          ? 'Подробная карта не поддерживается этим браузером (нет WebGL) — включена обычная'
          : 'Подробная карта сейчас недоступна — включена ' +
              (basemapMode === 'plain' ? 'карта контуров' : 'обычная') +
              (offline ? '' : '. Приложение попробует снова через несколько часов')
      );
    });
  } else if (mode === 'plain') {
    buildPlainBaseLayer().addTo(map);
    if (plainBaseLayer.bringToBack) plainBaseLayer.bringToBack();
    document.getElementById('map').classList.add('plain-base');
  } else {
    document.getElementById('map').classList.remove('plain-base');
    (mode === 'topo' ? topoLayer : streetLayer).addTo(map);
  }
  updateViewMenu(); // меню «Вид» (46a-view-menu.js): отметка у выбранной подложки
  renderOfflineMapSection();
  if (!auto) prefSet('travel-map-basemap', mode);
  try {
    if (mode !== 'plain') mapLabelLayer.clearLayers();
    scheduleMapLabels();
  } catch (e) {
    /* при запуске слой подписей ещё не объявлен — пропускаем */
  }
}

// Плитки не загрузились — скорее всего подложка недоступна: сеть, блокировка
// или сбой сервера. Переключаемся на контуры, а не оставляем битую картинку.
let tileErrorCount = 0;
let tileFallbackDone = false;
[streetLayer, topoLayer].forEach(layer => {
  // считаем только сбои подряд: любой загрузившийся тайл значит, что подложка
  // жива. Раньше шесть случайных осечек за всю сессию на неровной мобильной
  // сети молча переключали карту на контуры
  layer.on('tileload', () => {
    tileErrorCount = 0;
  });
  layer.on('tileerror', () => {
    if (tileFallbackDone || basemapMode === 'plain') return;
    tileErrorCount++;
    // одна-две осечки бывают и при нормальной работе; реагируем на устойчивый отказ
    if (tileErrorCount >= 6) {
      tileFallbackDone = true;
      // временно, без сохранения: сбой сети не должен навсегда менять выбор подложки
      // (в том числе «Подробную», которая сюда попадает через запасную обычную)
      setBasemap('plain', { auto: true });
      toast('Подложка карты недоступна — включены контуры стран. Переключить обратно можно в меню «Вид» на карте');
    }
  });
});

// make sure Leaflet recalculates size once the container has real dimensions,
// then re-fit to the world view so the default scale is correct on any screen
setTimeout(() => {
  // если карту за это время уже повели (ссылка на поездку, «показать на карте»),
  // не возвращаем её на стартовый вид
  if (atStartView()) applyStartView();
  else map.invalidateSize();
  map.on('moveend', saveMapViewSoon);
}, 150);
window.addEventListener('resize', () => map.invalidateSize());

// выбор подложки человеком — пункт меню «Вид» (46a-view-menu.js); «Подробная» —
// только на сайте: из файла с диска её библиотеку не загрузить
function chooseBasemap(mode) {
  tileErrorCount = 0;
  tileFallbackDone = false;
  setBasemap(mode);
}

// разворачивание карты на весь экран
function setMapFullscreen(on) {
  document.body.classList.toggle('map-full', on);
  const btn = document.getElementById('mapFullBtn');
  if (btn) {
    btn.innerHTML = uiIcon(on ? 'shrink' : 'expand');
    const label = on ? 'Свернуть карту обратно' : 'Развернуть карту на весь экран';
    btn.title = label;
    btn.setAttribute('aria-label', label);
  }
  updateViewMenu(); // в установленном приложении «Весь экран» — пункт меню «Вид»
  // Leaflet кэширует размеры контейнера: без пересчёта карта останется
  // прежнего размера и с серыми пустотами по краям
  setTimeout(() => {
    try {
      map.invalidateSize();
    } catch (e) {
      logError('размер карты', e);
    }
  }, 60);
}
document.getElementById('mapFullBtn').innerHTML = uiIcon('expand');
document.getElementById('mapFullBtn').addEventListener('click', () => {
  setMapFullscreen(!document.body.classList.contains('map-full'));
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.body.classList.contains('map-full')) setMapFullscreen(false);
});

// Значок с именем для экранного диктора (v3.18): Leaflet делает точку кнопкой,
// но не называет её. Подпись ставится один раз — при создании значка, без
// лишней работы на перерисовках карты.
const LabeledDivIcon = L.DivIcon.extend({
  createIcon(oldIcon) {
    const div = L.DivIcon.prototype.createIcon.call(this, oldIcon);
    if (this.options.label) div.setAttribute('aria-label', this.options.label);
    return div;
  }
});

let cityCluster;
try {
  cityCluster = L.markerClusterGroup({
    maxClusterRadius: 45,
    spiderfyOnMaxZoom: true,
    showCoverageOnHover: false,
    zoomToBoundsOnClick: true,
    iconCreateFunction: function (cluster) {
      const count = cluster.getChildCount();
      // Значки уменьшены: на общей карте прежние 30-46 px закрывали целые страны.
      // Светлый ореол тоже ужат с 3 до 2 px — он добавлялся к видимому размеру.
      const size = count < 10 ? 22 : count < 50 ? 27 : 32;
      const cls = count < 10 ? 's' : count < 50 ? 'm' : 'l'; // размер и шрифт — в стилях (.cluster-icon)
      return new LabeledDivIcon({
        html: `<div class="cluster-icon cluster-${cls}" aria-hidden="true">${count}</div>`,
        className: '',
        iconSize: [size, size],
        label: clusterLabel(count)
      });
    }
  });
} catch (err) {
  // markercluster plugin failed to load — fall back to a plain layer group.
  // City markers still work, just without visual clustering, and the rest
  // of the app keeps functioning instead of crashing entirely.
  cityCluster = L.layerGroup();
  setTimeout(function () {
    if (typeof reportServiceIssue === 'function') reportServiceIssue('кластеризация точек на карте');
  }, 0);
}
cityCluster.addTo(map);
cityCluster.on('clusterclick', e => L.DomEvent.stopPropagation(e));

let allEntries = [];
let layers = {}; // id -> leaflet layer
// Маршруты — в своей панели поверх заливок стран и дома: раньше нажатие на линию
// внутри России открывало карточку страны, потому что контур России лежал сверху.
// Рисуем на canvas с запасом в 8 пикселей вокруг линии — в тонкий трек на
// телефоне иначе не попасть пальцем.
map.createPane('routePane');
map.getPane('routePane').style.zIndex = 420;
const routeRenderer = L.canvas({ pane: 'routePane', tolerance: 8, padding: 0.3 });
// Остановки маршрутов — точками на карте (если у города нет своей отметки)
const routeStopsLayer = L.layerGroup().addTo(map);
// Перелёты — своей группой (v3.28): переключатель «Перелёт» в легенде убирает её
// с карты и возвращает целиком, ничего не перестраивая. Точки концов перелётов
// (аэропорты) — в ней же. Выбор запоминается; по умолчанию перелёты видны.
const FLIGHTS_SHOWN_KEY = 'travel-map-flights-shown';
let flightsShown = prefGet(FLIGHTS_SHOWN_KEY) !== '0';
const flightsLayer = L.layerGroup();
const flightStopsLayer = L.layerGroup().addTo(flightsLayer);
if (flightsShown) flightsLayer.addTo(map);
let currentType = 'city'; // новая запись по умолчанию — город (чаще всего добавляют его)

// Палец (v3.49, F58): точка города — 12 px, кружок группы — 21–31 px, и нажатие
// мимо уходило в страну под ними. На сенсорном экране срабатывает ближайший к
// пальцу значок в радиусе 20 px (зона 40 px): рисунок не меняется, соседние точки
// друг друга не перехватывают, а считается это только в момент нажатия.
const TAP_RADIUS = 20;
function nearestMarkerIcon(x, y) {
  let best = null,
    bestD = Infinity;
  map
    .getPane('markerPane')
    .querySelectorAll('.leaflet-marker-icon.leaflet-interactive')
    .forEach(icon => {
      const r = icon.getBoundingClientRect();
      const d = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
      if (d < bestD && d <= Math.max(TAP_RADIUS, r.width / 2)) {
        best = icon;
        bestD = d;
      }
    });
  return best;
}
map.getContainer().addEventListener(
  'click',
  e => {
    // свой повторный щелчок и щелчки с клавиатуры (без координат) — как есть
    if (!e.isTrusted || (!e.clientX && !e.clientY) || !window.matchMedia('(pointer: coarse)').matches) return;
    // ставят точку или отвечают в викторине — нужно само место нажатия
    if (placingCity || placingCountry || quizMapActive()) return;
    // сама карта или то, что на ней нарисовано; кнопки карты и карточка — как обычно
    if (e.target !== map.getContainer() && !e.target.closest('.leaflet-map-pane')) return;
    if (e.target.closest('.leaflet-popup')) return;
    const icon = nearestMarkerIcon(e.clientX, e.clientY);
    if (!icon || icon.contains(e.target)) return;
    e.stopPropagation();
    icon.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY }));
  },
  true
);

let placingCity = false;
let pendingLatLng = null;
let pendingCityName = null;
let pendingCityCountryKey = null;

let placingCountry = false;
let pendingCountryKey = null;

const COUNTRY_LIST = Object.keys(COUNTRY_RU)
  .map(key => ({ key, ru: COUNTRY_RU[key] }))
  .sort((a, b) => a.ru.localeCompare(b.ru, 'ru'));

// Дом (B6): город, его страна и часовой пояс — настройка на этом устройстве
// (как тема; в файл данных не пишется и не синхронизируется). По умолчанию —
// Москва. Задаётся в разделе «Дом» (src/app/36-home.js); после смены
// приложение перезапускается, чтобы всё пересчиталось с новой точкой отсчёта.
const HOME_SETTING_KEY = 'travel-map-home';
const HOME_ASKED_KEY = 'travel-map-home-asked'; // вопрос про дом уже задавали (или дом убрали сами)
const HOME_NONE = { name: '', lat: null, lng: null, countryKey: null };
const HOME_DEFAULT = { name: 'Москва, Россия', lat: 55.7558, lng: 37.6173, countryKey: 'Russia' };
function readHomeSetting() {
  try {
    const v = JSON.parse(prefGet(HOME_SETTING_KEY) || 'null');
    if (
      v &&
      typeof v.name === 'string' &&
      v.name.trim() &&
      isFinite(v.lat) &&
      isFinite(v.lng) &&
      Math.abs(v.lat) <= 90 &&
      Math.abs(v.lng) <= 180 &&
      COUNTRY_RU[v.countryKey]
    )
      return { name: v.name.trim().slice(0, 80), lat: +v.lat, lng: +v.lng, countryKey: v.countryKey };
  } catch (e) {
    /* испорченная настройка — дом по умолчанию */
  }
  // v3.39: у нового человека дома нет — его спрашивают после первой записи (36-home.js).
  // Версия для друзей и карты, где записи уже есть (дом тогда считался Москвой), остаются как были.
  const baked = document.getElementById('baked-data');
  const friendsView = !!baked && baked.textContent.slice(0, 40).indexOf('"readOnly":true') >= 0;
  if (friendsView) return HOME_DEFAULT;
  if (prefGet(HOME_ASKED_KEY)) return HOME_NONE;
  const raw = prefGet('travel-map-data') || ''; // ключ данных; сами данные здесь не читаем — только есть ли записи
  return /^\{"entries":\[\{/.test(raw) ? HOME_DEFAULT : HOME_NONE;
}
const HOME_SETTING = readHomeSetting();
const HAS_HOME = !!HOME_SETTING.countryKey;
const HOME_COUNTRY_KEY = HAS_HOME ? HOME_SETTING.countryKey : null;
// Регионы России — справочник именно по России: от дома не зависят
const RU_COUNTRY_KEY = 'Russia';
// дом и регионы России — синие чернила (--map-home); это значение светлой темы,
// оно же для картинок, которые рисуются всегда на светлой бумаге
const HOME_COLOR = '#2A6A9E';
const COUNTRY_LIST_SELECTABLE = COUNTRY_LIST.filter(c => c.key !== HOME_COUNTRY_KEY);
// ISO-код надёжнее сопоставления по переведённому названию: Nominatim иногда
// возвращает официальную полную форму («Южно-Африканская Республика»), а у нас
// в переводах — принятое короткое название («ЮАР») — по названию совпадения не
// будет, а по коду ZA/ZA — всегда однозначно
const ISO_TO_COUNTRY_KEY = {};
(function buildIsoIndex() {
  // некоторым непризнанным территориям в исходных данных присвоен код
  // родительской страны. Площадь тут не помогает: у Северного Кипра охват шире
  // из-за длинного полуострова Карпасия, поэтому нужен явный список
  const CANONICAL = { 'SO': 'Somalia', 'CY': 'Cyprus' };
  Object.entries(COUNTRY_ISO).forEach(([key, code]) => {
    if (!code) return;
    const c = code.toUpperCase();
    if (CANONICAL[c]) {
      ISO_TO_COUNTRY_KEY[c] = CANONICAL[c];
      return;
    }
    if (!ISO_TO_COUNTRY_KEY[c]) ISO_TO_COUNTRY_KEY[c] = key;
  });
})();

const PURPOSES = [
  { key: 'tourism', ru: 'Туризм' },
  { key: 'transit', ru: 'Транзит' },
  { key: 'sport', ru: 'Спорт' },
  { key: 'business', ru: 'Бизнес' }
];
const COMPANIES = [
  { key: 'alone', ru: 'В одиночку' },
  { key: 'couple', ru: 'С парой' },
  { key: 'group', ru: 'Сообщество' },
  { key: 'friends', ru: 'Друзья' },
  { key: 'parents', ru: 'Родители' }
];
const SEASONS = [
  { key: 'winter', ru: 'Зима' },
  { key: 'spring', ru: 'Весна' },
  { key: 'summer', ru: 'Лето' },
  { key: 'autumn', ru: 'Осень' }
];
const MONTHS = [
  { key: 1, ru: 'Январь', short: 'янв' },
  { key: 2, ru: 'Февраль', short: 'фев' },
  { key: 3, ru: 'Март', short: 'мар' },
  { key: 4, ru: 'Апрель', short: 'апр' },
  { key: 5, ru: 'Май', short: 'май' },
  { key: 6, ru: 'Июнь', short: 'июн' },
  { key: 7, ru: 'Июль', short: 'июл' },
  { key: 8, ru: 'Август', short: 'авг' },
  { key: 9, ru: 'Сентябрь', short: 'сен' },
  { key: 10, ru: 'Октябрь', short: 'окт' },
  { key: 11, ru: 'Ноябрь', short: 'ноя' },
  { key: 12, ru: 'Декабрь', short: 'дек' }
];
const ACTIVITIES = [
  { key: 'running', ru: 'Бег' },
  { key: 'hiking', ru: 'Поход' },
  { key: 'cycling', ru: 'Вело' },
  { key: 'roadtrip', ru: 'Автотрип' },
  { key: 'flight', ru: 'Перелёт' }
];
const STATUSES = [
  { key: 'visited', ru: 'Посещено' },
  { key: 'wishlist', ru: 'Хочу посетить' }
];
const DEFAULT_COLOR = { country: '#A6592E', city: '#3F5240', route: '#3F5240' };
// готовые цвета в палитре формы — в тон карте
const COLOR_PRESETS = ['#A6592E', '#3F5240', '#4F6A86', '#B8862B', '#7A3E5A', '#2E6F73'];
document.getElementById('colorSwatches').addEventListener('click', e => {
  const b = e.target.closest('[data-color]');
  if (b) setFieldColor(b.dataset.color);
});
document.getElementById('fieldColor').addEventListener('input', () => renderColorSwatches());
setTimeout(() => renderColorSwatches(), 0);
function setFieldColor(v) {
  const el = document.getElementById('fieldColor');
  if (el) {
    el.value = v;
    renderColorSwatches();
  }
}
function renderColorSwatches() {
  const box = document.getElementById('colorSwatches');
  const input = document.getElementById('fieldColor');
  if (!box || !input) return;
  const type = (typeof currentType !== 'undefined' && currentType) || 'country';
  const def = DEFAULT_COLOR[type] || '#3F5240';
  const cur = (input.value || '').toLowerCase();
  const presets = COLOR_PRESETS.filter(c => c.toLowerCase() !== def.toLowerCase());
  box.innerHTML =
    `<button type="button" class="color-sw is-default" role="radio" data-color="${def}" style="--sw:${def};" aria-checked="${cur === def.toLowerCase()}" title="Цвет по умолчанию для этого типа">по умолчанию</button>` +
    presets
      .map(
        c =>
          `<button type="button" class="color-sw" role="radio" data-color="${c}" style="background:${c};" aria-checked="${cur === c.toLowerCase()}" aria-label="Цвет ${c}"></button>`
      )
      .join('');
  const dl = document.getElementById('colorPresets');
  if (dl) dl.innerHTML = [def, ...presets].map(c => `<option value="${c}"></option>`).join('');
}
const HOME_LOCATION = { name: HOME_SETTING.name, lat: HOME_SETTING.lat, lng: HOME_SETTING.lng };
const HOME_CITY_NAME = HOME_LOCATION.name.split(',')[0].trim();
const CONTINENT_ORDER = ['Европа', 'Азия', 'Африка', 'Северная Америка', 'Южная Америка', 'Австралия и Океания', 'Антарктида'];
const CONTINENT_TOTALS = (() => {
  const totals = {};
  Object.values(COUNTRY_CONTINENT).forEach(c => {
    totals[c] = (totals[c] || 0) + 1;
  });
  return totals;
})();
const COUNTRY_GEOMETRY_INDEX = (() => {
  const idx = {};
  COUNTRIES_GEOJSON.features.forEach(f => {
    idx[f.properties.name] = f.geometry;
  });
  return idx;
})();

function isoToFlagEmoji(iso) {
  if (!iso || iso.length !== 2) return '';
  return String.fromCodePoint(...[...iso.toUpperCase()].map(c => 127397 + c.charCodeAt(0)));
}
const COUNTRY_FLAG_INDEX = (() => {
  const idx = {};
  Object.keys(COUNTRY_ISO).forEach(key => {
    idx[key] = isoToFlagEmoji(COUNTRY_ISO[key]);
  });
  return idx;
})();
function countryFlag(key) {
  return COUNTRY_FLAG_INDEX[key] || '';
}

// выпадающий список стран для города — заполняется один раз при загрузке
(function fillCityCountrySelect() {
  const sel = document.getElementById('fieldCityCountry');
  if (!sel) return;
  const opts = COUNTRY_LIST.slice().sort((a, b) => a.ru.localeCompare(b.ru, 'ru'));
  sel.innerHTML =
    `<option value="">— не указана —</option>` +
    opts.map(c => `<option value="${escapeAttr(c.key)}">${escapeHtml((countryFlag(c.key) ? countryFlag(c.key) + ' ' : '') + c.ru)}</option>`).join('');
})();

function formatCapitalTime(tz) {
  try {
    const now = new Date();
    const timeStr = new Intl.DateTimeFormat('ru-RU', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(now);
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(now);
    const offset = parts.find(p => p.type === 'timeZoneName');
    return offset ? `${timeStr}, ${offset.value}` : timeStr;
  } catch (e) {
    return '';
  }
}

// Страны, где несколько часовых поясов: время и разница — для столицы
const MULTI_TZ = new Set([
  'Russia',
  'United States of America',
  'Canada',
  'Brazil',
  'Australia',
  'Mexico',
  'Indonesia',
  'Mongolia',
  'Democratic Republic of the Congo',
  'Chile',
  'Kiribati',
  'Micronesia',
  'Papua New Guinea',
  'Ecuador',
  'Spain',
  'Portugal',
  'New Zealand',
  'Greenland'
]);
// пояс дома — по столице его страны (координаты в пояс без сети не перевести);
// в странах с несколькими поясами разница считается от столицы
const HOME_TZ = (COUNTRY_INFO[HOME_COUNTRY_KEY] || {}).tz || 'Europe/Moscow';
const fmtDayMonth = d => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });

// «на 2 ч позже, чем дома» (+ как меняется в течение года) — продолжение строки «Сейчас там»
function countryTimeDiffHtml(key, tz) {
  if (!tz || !HAS_HOME || key === HOME_COUNTRY_KEY) return '';
  try {
    const t = timeDiffInfo(tz, HOME_TZ);
    const word = m => (m > 0 ? `на ${formatDiff(m).slice(1)} позже, чем дома` : m < 0 ? `на ${formatDiff(m).slice(1)} раньше, чем дома` : 'как дома');
    let html = word(t.now);
    if (t.winter !== t.summer) {
      // разница меняется: летнее время там или дома
      html +=
        `<div class="ci-note">разница меняется: в январе ${formatDiff(t.winter)}, в июле ${formatDiff(t.summer)}` +
        (t.next ? `; с ${escapeHtml(fmtDayMonth(t.next.date))} — ${formatDiff(t.next.diff)}` : '') +
        '</div>';
    }
    return html;
  } catch (e) {
    return '';
  }
}

function buildCountryInfoHtml(key) {
  const info = COUNTRY_INFO[key];
  if (!info) return '';
  const timeStr = formatCapitalTime(info.tz),
    diff = countryTimeDiffHtml(key, info.tz);
  return `<div class="ci">
    <div class="ci-row"><span class="ci-k">Столица</span><b>${escapeHtml(info.capital)}</b></div>
    ${timeStr ? `<div class="ci-row"><span class="ci-k">Сейчас там</span><span>${timeStr}${MULTI_TZ.has(key) ? ' (в столице)' : ''}${diff ? ' — ' + diff : ''}</span></div>` : ''}
    <div class="ci-row"><span class="ci-k">Язык</span><span>${escapeHtml(info.lang)}</span></div>
    <div class="ci-row"><span class="ci-k">Валюта</span><span>${escapeHtml(info.currency)}</span></div>
  </div>`;
}

// «В поездку»: розетки и напряжение, сторона движения, код страны, экстренные номера.
// Работает без сети: данные встроены (src/data/country_travel.json).
function buildCountryTravelHtml(key) {
  const t = COUNTRY_TRAVEL[key];
  if (!t) return '';
  const home = COUNTRY_TRAVEL[HOME_COUNTRY_KEY] || {},
    isHome = key === HOME_COUNTRY_KEY;
  const rows = [];
  if (t.plugs) {
    const types = [...t.plugs].join(', ');
    const c = isHome ? null : plugCompat(home.plugs, t.plugs);
    const verdict = !c
      ? ''
      : c.level === 'same'
        ? ' — как дома, переходник не нужен'
        : c.level === 'some'
          ? ` — подойдёт вилка ${c.fits.join(', ')}, для ${c.nofit.join(', ')} нужен переходник`
          : ' — <b>нужен переходник</b>';
    rows.push(['Розетки', `тип ${types}${verdict}`]);
  }
  if (t.v) {
    const low = t.v < 200,
      homeLow = (home.v || 230) < 200;
    let v = low ? `${t.v} В${t.vMixed ? ' (местами 220 В)' : ''}` : '220–240 В';
    if (!isHome && low !== homeLow) v += low ? ' — <b>не как дома</b>: подойдут зарядки и техника с пометкой «100–240 V»' : ' — не как дома';
    else if (!isHome) v += ' — как дома';
    rows.push(['Напряжение', v]);
  }
  if (t.drive) {
    const left = t.drive === 'L',
      diff = !isHome && home.drive && home.drive !== t.drive;
    rows.push(['Движение', (left ? 'левостороннее' : 'правостороннее') + (diff ? ' — <b>не как дома</b>' : '')]);
  }
  if (t.tel) rows.push(['Код страны', '+' + escapeHtml(t.tel)]);
  const em = emergencyLines(t.em);
  if (em) {
    const num = list => list.map(n => `<b>${escapeHtml(n)}</b>`).join(' или ');
    const parts = [];
    if (em.single) parts.push(em.single.length && em.services.length ? `единый ${num(em.single)}` : num(em.single));
    em.services.forEach(([who, n]) => parts.push(`${who} ${num(n)}`));
    if (em.mobile112) parts.push('с мобильного — <b>112</b>');
    if (parts.length) rows.push(['Экстренные', parts.join(' · ')]);
  }
  if (!rows.length) return '';
  return `<div class="ci">${rows.map(([k, v]) => `<div class="ci-row"><span class="ci-k">${k /* html-ok: строки собраны выше из встроенного справочника, номера экранированы */}</span><span>${v /* html-ok: строки собраны выше из встроенного справочника, номера экранированы */}</span></div>`).join('')}</div>`;
}

function debounce(fn, delay) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}
