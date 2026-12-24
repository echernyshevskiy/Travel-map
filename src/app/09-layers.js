// ---------- rendering ----------
// Цвета палитры формы идут на карту через переменные --pin-* (app.css): в тёмной
// теме те же цвета светлеют, иначе моховые точки тонут в тёмной оливе. Свой цвет
// не из палитры остаётся как есть. В данных по-прежнему хранится hex.
const PIN_VARS = {
  '#a6592e': '--pin-rust',
  '#3f5240': '--pin-moss',
  '#4f6a86': '--pin-blue',
  '#b8862b': '--pin-ochre',
  '#7a3e5a': '--pin-plum',
  '#2e6f73': '--pin-teal'
};
function pinPaint(color) {
  const v = PIN_VARS[String(color).toLowerCase()];
  return v ? `var(${v})` : color;
}
// То же для холста (линии и остановки маршрутов): он не понимает var(…), поэтому
// берём уже вычисленный цвет переменной для текущей темы.
function themeInk(name, fallback) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}
function pinCanvas(color) {
  const v = PIN_VARS[String(color).toLowerCase()];
  return v ? themeInk(v, color) : color;
}
function homeInk() {
  return themeInk('--map-home', HOME_COLOR);
}
// Страна на карте — SVG-контур: атрибуты stroke/fill тоже не понимают var(…).
// В тёмной теме заливка берёт высветленный цвет, как точки городов.
function countryStyle(entry, isWishlist) {
  const c = pinCanvas(entry.color);
  return isWishlist
    ? { color: c, weight: 1.5, fillOpacity: 0, dashArray: '4,4' }
    : // заливку получает один слой страны — её назначает settleCountryFill (v3.46)
      { color: c, weight: 1.5, fillColor: c, fillOpacity: 0, dashArray: null };
}
// При смене темы перекрашиваем только цвет: линии маршрутов, страны, дом и
// регионы России. Видимость по ленте лет (прозрачность) не трогаем.
function repaintRouteInks() {
  allEntries.forEach(entry => {
    const layer = layers[entry.id];
    if (!layer || !layer.setStyle) return;
    if (entry.type === 'route') layer.setStyle({ color: pinCanvas(entry.color) });
    else if (entry.type === 'country') {
      const c = pinCanvas(entry.color);
      layer.setStyle(entry.status === 'wishlist' ? { color: c } : { color: c, fillColor: c });
    }
  });
  if (homeRegionLayer) homeRegionLayer.setStyle({ color: homeInk(), fillColor: homeInk() });
  if (ruRegionsLayer) ruRegionsLayer.setStyle(ruRegionStyle);
  if (tripPathLayer) tripPathLayer.setStyle({ color: tripPathInk() });
  updateRouteStops();
}
function cityIcon(color, favorite, isWishlist, label) {
  const c = pinPaint(color || DEFAULT_COLOR.city);
  if (isWishlist) {
    return new LabeledDivIcon({
      label,
      className: '',
      html: `<div style="width:12px;height:12px;border-radius:50%;background:transparent;border:2px dashed ${c};"></div>`,
      iconSize: [12, 12],
      iconAnchor: [6, 6]
    });
  }
  if (favorite) {
    return new LabeledDivIcon({
      label,
      className: '',
      // векторное сердце с тёмной обводкой — как у обычных точек, без размытой тени
      html: `<svg width="18" height="16" viewBox="0 0 18 16" style="display:block;overflow:visible;"><path d="M9 15.2C4.6 11.9 1 9 1 5.3 1 2.9 2.9 1 5.2 1c1.5 0 2.9.8 3.8 2 .9-1.2 2.3-2 3.8-2C15.1 1 17 2.9 17 5.3c0 3.7-3.6 6.6-8 9.9z" style="fill:${c};stroke:var(--pin-ring);" stroke-width="2" stroke-linejoin="round"/></svg>`,
      iconSize: [18, 16],
      iconAnchor: [9, 9]
    });
  }
  return new LabeledDivIcon({
    label,
    className: '',
    html: `<div style="width:12px;height:12px;border-radius:50%;background:${c};border:2px solid var(--pin-ring);"></div>`,
    iconSize: [12, 12],
    iconAnchor: [6, 6]
  });
}

let migrationChanged = false;
// Поля, которые попадают в разметку без экранирования (цвет — в style, id —
// в onclick и data-атрибуты, год и месяц — в текст), должны быть того вида,
// какой даёт сама форма. Файл резервной копии может прийти откуда угодно:
// подложенный «бэкап» с кодом вместо цвета раньше исполнялся при импорте.
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const SAFE_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
function sanitizeEntryFields(entry) {
  let changed = false;
  if (typeof entry.id !== 'string' || !SAFE_ID_RE.test(entry.id)) {
    entry.id = genId();
    changed = true;
  }
  if (typeof entry.color !== 'string' || !SAFE_COLOR_RE.test(entry.color)) {
    if (entry.color) changed = true;
    entry.color = DEFAULT_COLOR[entry.type] || '#3F5240';
  }
  const y = parseInt(entry.year, 10);
  const year = Number.isFinite(y) && y > 0 && y < 3000 ? y : new Date().getFullYear();
  if (entry.year !== year) {
    entry.year = year;
    changed = true;
  }
  if (entry.month != null && entry.month !== '') {
    const m = parseInt(entry.month, 10);
    const month = m >= 1 && m <= 12 ? m : undefined;
    if (entry.month !== month) {
      entry.month = month;
      changed = true;
    }
  }
  if (entry.status !== 'visited' && entry.status !== 'wishlist') {
    if (entry.status) changed = true;
    entry.status = 'visited';
  }
  if (entry.segBreaks != null && !(Array.isArray(entry.segBreaks) && entry.segBreaks.every(i => Number.isInteger(i) && i > 0))) {
    delete entry.segBreaks;
    changed = true;
  }
  if (entry.trackDays != null) {
    const d = parseInt(entry.trackDays, 10);
    const days = d >= 1 && d <= 365 ? d : 1;
    if (entry.trackDays !== days) {
      entry.trackDays = days;
      changed = true;
    }
  }
  // точные даты — только в виде ГГГГ-ММ-ДД; конец не раньше начала
  if (entry.dateFrom != null && !parseIsoDate(entry.dateFrom)) {
    delete entry.dateFrom;
    changed = true;
  }
  if (entry.dateTo != null && (!entry.dateFrom || !parseIsoDate(entry.dateTo) || entry.dateTo <= entry.dateFrom)) {
    delete entry.dateTo;
    changed = true;
  }
  // Строки там, где ждут строки, числа там, где ждут числа: повреждённый файл
  // или старая версия могли записать что угодно, а один такой элемент ронял
  // список, карточки или глобус целиком.
  const fixed = normalizeEntryShape(entry);
  if (fixed) changed = true;
  if (changed) migrationChanged = true;
}
function sanitizeRace(r) {
  if (!r || typeof r !== 'object') return null;
  const str = v => (v == null ? '' : String(v));
  const posNum = v => {
    const n = parseFloat(v);
    return isFinite(n) && n > 0 ? n : null;
  };
  const posInt = v => {
    const n = parseInt(v, 10);
    return isFinite(n) && n > 0 ? n : null;
  };
  const out = Object.assign({}, r, {
    id: typeof r.id === 'string' && SAFE_ID_RE.test(r.id) ? r.id : genId(),
    name: str(r.name),
    city: str(r.city),
    country: str(r.country),
    time: str(r.time),
    date: /^\d{4}-\d{2}-\d{2}$/.test(str(r.date)) ? r.date : '',
    status: r.status === 'upcoming' ? 'upcoming' : 'done',
    distanceKm: posNum(r.distanceKm),
    place: posInt(r.place),
    participants: posInt(r.participants)
  });
  // у старых записей статуса нет вовсе — так и оставляем (они считаются состоявшимися)
  if (r.status == null) delete out.status;
  return out;
}

// линия маршрута: перелёт — круглые точки по дуге (путь по воздуху, а не по земле),
// маршрут «по прямой» (сервис дорог не ответил) — длинные штрихи, обычный трек —
// сплошная. Перелёт раньше был коротким штрихом '2,7' и путался с «хочу посетить»
// (штрих без заливки): теперь у них разный рисунок — точки и штрихи (v3.20).
// Тот же рисунок — в легенде (.lg-flight) и на мини-карте «Истории».
//
// Перо маршрута (v3.31): тоньше и прозрачнее точки — 2,2 px и 0,8 вместо 3 px и 0,85.
// Точки, маршруты и кружки с числами были одним мхом одной толщины, и в Европе всё
// сливалось в клубок; теперь точка — плотная, с обводкой, маршрут — тонкий штрих
// того же цвета, кружок с числом — бумажный (--cluster-*). Прозрачность меньше 0,8
// не берём: на мелком масштабе панель маршрутов приглушается ещё (routes-quiet),
// а мох на бумаге должен остаться не ниже 3 : 1 (проверяет tests/v331.spec.js).
const FLIGHT_DASH = '0.1,6';
const STRAIGHT_DASH = '8,5';
const ROUTE_OPACITY = 0.8;
function routeLineStyle(entry) {
  if (isFlight(entry)) return { color: pinCanvas(entry.color), weight: 2.6, opacity: ROUTE_OPACITY, dashArray: FLIGHT_DASH, lineCap: 'round' };
  return { color: pinCanvas(entry.color), weight: 2.2, opacity: ROUTE_OPACITY, dashArray: entry.isEstimated ? STRAIGHT_DASH : null, lineCap: 'round' };
}

function migrateEntry(entry) {
  sanitizeEntryFields(entry);
  // цель и компания без значения остаются пустыми — «Не указано» (v3.39); старым записям ничего не подставляем и не стираем
  // Повреждённый или частичный бэкап может принести маршрут без дистанции:
  // проверка при импорте смотрит только id/тип/название, а дальше форматирование
  // числа роняло отрисовку списка целиком. Чиним здесь, а не в восьми местах вывода.
  if (entry.type === 'route') {
    if (typeof entry.distanceKm !== 'number' || !isFinite(entry.distanceKm)) entry.distanceKm = 0;
    if (entry.elevationGain != null && (typeof entry.elevationGain !== 'number' || !isFinite(entry.elevationGain))) entry.elevationGain = null;
    if (entry.durationMin != null && (typeof entry.durationMin !== 'number' || !isFinite(entry.durationMin))) entry.durationMin = null;
    if (entry.maxElevation != null && (typeof entry.maxElevation !== 'number' || !isFinite(entry.maxElevation))) entry.maxElevation = null;
  }
  // покрытие для уже сохранённых забегов выводим из набора высоты —
  // иначе разделение шоссе/трейл заработало бы только для новых записей
  if (entry.type === 'route' && entry.activity === 'running' && !entry.terrain) {
    entry.terrain = guessTerrain(entry.distanceKm, entry.elevationGain);
  }
  if (!entry.photos) {
    entry.photos = entry.photo ? [entry.photo] : [];
  }
  // уже сохранённые ссылки Google Drive приводим к отображаемому виду
  if (entry.photos.length) {
    const before = entry.photos.join('\n');
    entry.photos = entry.photos.map(p => normalizePhotoUrl(p)).filter(Boolean);
    if (entry.photos.join('\n') !== before) migrationChanged = true;
  }
  return entry;
}

// Заливка страны по числу визитов, а не «был / не был»: одна поездка и десять
// выглядели одинаково, хотя это разные истории. Шкала пологая, чтобы страна
// с одним визитом оставалась хорошо заметной.
// Счётчик визитов по странам: пересобирается при изменении данных, а не
// перебирается заново на каждую страну при отрисовке слоёв
// ---------- сколько стран (v3.16) ----------
// Одно определение для сводки, «Статистики», паспорта, квиза, вех и типа
// путешественника — src/lib/countries.js: записи-страны плюс дом. Набор по всем
// данным считается один раз на версию данных (её поднимает rebuildAll), а не на
// каждую перерисовку; правка, не дошедшая до rebuildAll, тоже не останется в
// кэше, если поменяла число записей или сам массив (синхронизация, импорт).
// Набор общий для всех — только читать, не менять.
let dataVersion = 0;
let visitedCountriesCache = null;
function visitedCountries() {
  const c = visitedCountriesCache;
  if (c && c.v === dataVersion && c.list === allEntries && c.n === allEntries.length) return c.keys;
  const keys = visitedCountryKeys(allEntries, { homeKey: HOME_COUNTRY_KEY });
  visitedCountriesCache = { v: dataVersion, list: allEntries, n: allEntries.length, keys };
  return keys;
}
// для части записей: итоги года, поездка, статистика с фильтрами — дом только при
// месте в домашней стране (год, где были только за границей, дом не засчитывает)
function visitedCountriesIn(entries) {
  return visitedCountryKeys(entries, { homeKey: HOME_COUNTRY_KEY, home: 'inHome' });
}

let countryVisitCounts = new Map();
let countryVisitEntries = new Map(); // ключ страны → её посещения: кто из них несёт заливку
function rebuildCountryVisitCounts() {
  countryVisitCounts = new Map();
  countryVisitEntries = new Map();
  allEntries.forEach(e => {
    if (e.type !== 'country' || e.status === 'wishlist' || !e.countryKey) return;
    countryVisitCounts.set(e.countryKey, (countryVisitCounts.get(e.countryKey) || 0) + 1);
    const list = countryVisitEntries.get(e.countryKey);
    if (list) list.push(e);
    else countryVisitEntries.set(e.countryKey, [e]);
  });
}

// шкала по визитам — src/lib/map-fill.js; эта — для общего вида (глобус, подпись слоя)
function countryFillOpacity(countryKey) {
  return countryFill(countryVisitCounts.get(countryKey) || 0);
}
// На карте ближе 5-го уровня заливка тише (v3.20): самые посещённые страны на
// крупном приближении были сплошной яркой плитой. Ступень масштаба меняется
// редко — перекрашиваем только страны и только при переходе через ступень,
// а не на каждом кадре приближения.
let countryFillBand = 0;
// в тёмной теме заливка тише (v3.36); тему ставит applyTheme (42-pwa-theme.js)
let countryFillDark = false;
function countryFillOnMap(countryKey) {
  return countryFill(countryVisitCounts.get(countryKey) || 0, countryFillBand, countryFillDark);
}
// Страна залита ровно один раз (v3.46): раньше каждый визит клал свою полупрозрачную
// заливку, шесть визитов складывались в глухую плиту, и шкала не различалась.
// Заливку несёт последний видимый слой страны (на карте и не скрыт лентой лет),
// остальные — без заливки. Фильтр, лента, удаление спрятали несущего — берёт другой.
const layerShown = layer => map.hasLayer(layer) && layer.getLayers().every(p => p.options.opacity !== 0);
function settleCountryFill(key) {
  const list = countryVisitEntries.get(key);
  if (!list) return;
  let carrier = null;
  for (let i = list.length - 1; i >= 0 && !carrier; i--) {
    const layer = layers[list[i].id];
    if (layer && layer.getLayers && layerShown(layer)) carrier = layer;
  }
  list.forEach(e => {
    const layer = layers[e.id];
    if (!layer || !layer.getLayers) return;
    const fillOpacity = layer === carrier ? countryFillOnMap(key) : 0;
    // только по разнице: лента лет зовёт это на каждом шаге
    if (layer.getLayers().some(p => p.options.fillOpacity !== fillOpacity)) layer.setStyle({ fillOpacity });
  });
}
// шаг ▶ меняет несколько записей — пересчитываем только их страны
function settleCountryFills(entries) {
  new Set(entries.filter(e => e.type === 'country').map(e => e.countryKey)).forEach(settleCountryFill);
}
function repaintCountryFills() {
  for (const key of countryVisitEntries.keys()) settleCountryFill(key);
}
function setCountryFillDark(dark) {
  if (dark === countryFillDark) return;
  countryFillDark = dark;
  repaintCountryFills();
}
function updateCountryFillBand() {
  const band = fillBand(map.getZoom());
  if (band === countryFillBand) return;
  countryFillBand = band;
  repaintCountryFills();
}
map.on('zoomend', updateCountryFillBand);
map.whenReady(updateCountryFillBand);
// На мелком масштабе (мир, Европа целиком) маршруты приглушены ещё (v3.31): там
// они сплетаются гуще всего. Это одно правило стилей на всю панель маршрутов
// (класс routes-quiet у самой панели маршрутов), а не перекраска сотен линий.
// Класс ставится только при переходе через ступень масштаба и только на панель:
// стили остальной карты при этом не пересчитываются.
const ROUTE_QUIET_MAX_ZOOM = 4;
let routeQuietOn = null;
function updateRouteQuiet() {
  const on = map.getZoom() <= ROUTE_QUIET_MAX_ZOOM;
  if (on === routeQuietOn) return;
  routeQuietOn = on;
  map.getPane('routePane').classList.toggle('routes-quiet', on);
}
map.on('zoomend', updateRouteQuiet);
map.whenReady(updateRouteQuiet);

// Сравниваем дёшево: длина и концы. Полное сравнение тысяч точек на каждом
// обновлении стоило бы дороже, чем сама перерисовка, а подмена трека при
// совпадении длины и обоих концов практически невозможна.
function sameCoords(a, b) {
  if (!Array.isArray(b)) return true;
  const flat = Array.isArray(a[0]) ? a[0] : a;
  if (!Array.isArray(flat) || flat.length !== b.length) return false;
  if (b.length === 0) return true;
  const eq = (p, q) => p && q && Math.abs((p.lat !== undefined ? p.lat : p[0]) - q[0]) < 1e-9 && Math.abs((p.lng !== undefined ? p.lng : p[1]) - q[1]) < 1e-9;
  return eq(flat[0], b[0]) && eq(flat[flat.length - 1], b[b.length - 1]);
}

// Всё, от чего зависит вид слоя записи на карте. Если подпись не изменилась с
// прошлого перестроения, слой не трогаем (B9): правка заметки, оценки, даты или
// поездки одной записи раньше переустанавливала стили, значки и обработчики
// всех сотен слоёв — 0,1–0,2 с на каждое сохранение при замедленном процессоре.
function layerSignature(entry) {
  const base = [entry.type, entry.color, entry.status, entry.favorite ? 1 : 0, entry.name || ''];
  if (entry.type === 'city')
    base.push(entry.lat, entry.lng, entry.year); // год — в имени точки для диктора
  else if (entry.type === 'route') base.push(entry.isEstimated ? 1 : 0, entry.coordsEncoded ? entryGeomKey(entry) : JSON.stringify(getEntryCoords(entry)));
  else base.push(entry.countryKey, countryFillOpacity(entry.countryKey));
  return base.join('\u0001');
}

// убрать слой записи отовсюду, где он может лежать (кластер, группа перелётов, карта)
function dropEntryLayer(layer) {
  if (layer instanceof L.Marker) cityCluster.removeLayer(layer);
  else if (layer.__flight) flightsLayer.removeLayer(layer);
  else map.removeLayer(layer);
}

function syncLayers() {
  const currentIds = new Set(allEntries.map(e => e.id));
  let changed = false;

  // drop layers for entries that no longer exist
  Object.keys(layers).forEach(id => {
    if (!currentIds.has(id)) {
      dropEntryLayer(layers[id]);
      delete layers[id];
      changed = true;
    }
  });

  // create new layers, update existing ones in place (avoids re-parsing geometry/tracks on every edit)
  allEntries.forEach(entry => {
    const isWishlist = entry.status === 'wishlist';
    let layer = layers[entry.id];
    // город без координат (повреждённый файл, старая версия) на карту не ставим —
    // маркер в NaN ронял кластеры; запись остаётся в списке и «Проверке данных»
    if (entry.type === 'city' && (entry.lat == null || entry.lng == null)) {
      if (layer) {
        dropEntryLayer(layer);
        delete layers[entry.id];
      }
      return;
    }

    // Слой переиспользуется по идентификатору. При импорте запись с тем же id
    // может прийти с другой геометрией или вообще другого типа — тогда на карте
    // остался бы прежний трек, а вызов метода не того типа (setStyle у маркера)
    // и вовсе бросил бы ошибку. Поэтому проверяем пригодность слоя и, если он
    // не подходит, выбрасываем его и создаём заново.
    if (layer) {
      // маршрут, ставший перелётом (или наоборот), меняет группу — слой создаём заново
      const fits =
        entry.type === 'route'
          ? typeof layer.setLatLngs === 'function' && !!layer.__flight === isFlight(entry)
          : entry.type === 'city'
            ? typeof layer.setLatLng === 'function'
            : typeof layer.eachLayer === 'function';
      if (!fits) {
        dropEntryLayer(layer);
        delete layers[entry.id];
        layer = null;
      }
    }
    // перелёту — его запись: переключатель в легенде приводит линию к ленте лет без перебора архива
    if (layer && layer.__flight) layer.__entry = entry;

    const sig = layerSignature(entry);
    if (layer && layer.__sig === sig) return; // на карте ничего не меняется
    changed = true;

    if (!layer) {
      if (entry.type === 'route') {
        layer = L.polyline(entryDrawCoords(entry), { ...routeLineStyle(entry), pane: 'routePane', renderer: routeRenderer });
        layer.__geomKey = entryGeomKey(entry);
        if (isFlight(entry)) {
          layer.__flight = true;
          layer.__entry = entry;
        }
      } else if (entry.type === 'city') {
        // title — подсказка при наведении; имя для диктора («Казань, 2022») — в значке (v3.18)
        layer = L.marker([entry.lat, entry.lng], {
          icon: cityIcon(entry.color, entry.favorite, isWishlist, pinLabel(entry.name, entry.year, isWishlist)),
          title: entry.name || '',
          alt: entry.name || ''
        });
      } else {
        // country
        const geom = getCountryGeometry(entry.countryKey);
        if (!geom) return;
        layer = L.geoJSON(geom, {
          style: countryStyle(entry, isWishlist)
        });
      }
      if (entry.type === 'country') layer.__countryKey = entry.countryKey;
      layers[entry.id] = layer;
      layer.on('click', L.DomEvent.stopPropagation);
    } else {
      if (entry.type === 'route') {
        // геометрия могла измениться — при импорте или после правки точек
        // у сжатых треков сравниваем саму строку: это точно и дёшево. Сравнение
        // по длине и концам пропускало замену средней точки маршрута
        const coords = getEntryCoords(entry);
        const same = entry.coordsEncoded ? layer.__geomKey === entryGeomKey(entry) : sameCoords(layer.getLatLngs ? layer.getLatLngs() : [], coords);
        if (!same) {
          layer.setLatLngs(entryDrawCoords(entry));
          layer.__geomKey = entryGeomKey(entry);
        }
        layer.setStyle(routeLineStyle(entry));
      } else if (entry.type === 'city') {
        layer.setLatLng([entry.lat, entry.lng]);
        layer.options.title = layer.options.alt = entry.name || '';
        layer.setIcon(cityIcon(entry.color, entry.favorite, isWishlist, pinLabel(entry.name, entry.year, isWishlist)));
      } else {
        // у записи могла смениться страна — тогда и контур нужен другой
        if (layer.__countryKey !== entry.countryKey) {
          const geom = getCountryGeometry(entry.countryKey);
          if (geom) {
            layer.clearLayers();
            layer.addData(geom);
            layer.__countryKey = entry.countryKey;
          }
        }
        layer.setStyle(countryStyle(entry, isWishlist));
      }
    }
    layer.__sig = sig;
    // У страны собственный слой перехватывал клик, и попап с поездками и
    // действиями до неё не доходил: показывалась только карточка записи.
    // Теперь клик по стране всегда открывает общий попап страны.
    if (entry.type === 'country' && entry.countryKey) {
      layer.off('click');
      layer.unbindPopup();
      layer.on('click', ev => {
        L.DomEvent.stopPropagation(ev);
        // в режиме «указать на карте» клик по отмеченной стране — это выбор
        // точки, а не открытие попапа (раньше точку внутри посещённых стран
        // и России поставить было нельзя)
        if (placingCity || placingCountry || quizMapActive()) {
          handleMapClick(ev);
          return;
        }
        openCountryPopup(entry.countryKey, ev.latlng);
      });
    } else {
      // Содержимое попапа собирается только при открытии. Раньше оно строилось
      // для каждой записи на каждом перестроении — работа, которая почти всегда
      // выбрасывалась, ведь попап открывают у одной записи из сотен.
      // Запись ищем по идентификатору в момент открытия, а не держим ссылку:
      // после импорта объект мог быть заменён, и попап показывал бы старое.
      const entryId = entry.id;
      layer.bindPopup(() => {
        const fresh = allEntries.find(e => e.id === entryId);
        return fresh ? buildPopup(fresh) : '';
      });
    }
  });
  // Линии маршрутов тонкие, а заливки стран занимают всю площадь — без подъёма
  // наверх попасть в маршрут внутри страны почти невозможно. Если слои не
  // менялись, порядок уже правильный.
  if (!changed) return;
  allEntries.forEach(e => {
    if (e.type !== 'route') return;
    const l = layers[e.id];
    if (l && typeof l.bringToFront === 'function') {
      try {
        l.bringToFront();
      } catch (err) {
        /* слой ещё не на карте (скрыт фильтром) — поднимать нечего */
      }
    }
  });
}

// Фильтры «Год» и «Поездка» строятся из самих данных, а не из фиксированного списка.
// Если удалить последнюю запись выбранного года/поездки, чип исчезает — но выбор
// остаётся в памяти и продолжает отфильтровывать вообще всё, а снять его уже нечем.
// Поэтому перед перерисовкой чистим выбор от того, чего в данных больше нет.
function pruneStaleFilters() {
  // раздел «Сообщество» прячется, когда сообществ нет ни у одной записи, —
  // оставшийся от прежних данных выбор тогда отсеял бы всё, а снять его негде.
  // Варианты сообществ берутся из данных (v3.22): выбор сообщества, которого
  // больше нет ни в одной записи, тоже снимаем — его чипа уже нет
  if (activeCommunities.size) {
    const have = new Set(allEntries.map(e => e.community).filter(Boolean));
    [...activeCommunities].forEach(k => {
      if (!have.has(k)) activeCommunities.delete(k);
    });
  }
  const years = new Set(allEntries.map(e => e.year));
  [...activeYears].forEach(y => {
    if (!years.has(y)) activeYears.delete(y);
  });
  const trips = new Set(allEntries.map(e => e.trip).filter(Boolean));
  let prunedTrip = false;
  [...activeTrips].forEach(t => {
    if (!trips.has(t)) {
      activeTrips.delete(t);
      prunedTrip = true;
    }
  });
  // хэш трогаем ТОЛЬКО если реально что-то вычистили: иначе первый же rebuildAll
  // при загрузке страницы стёр бы #trip=... раньше, чем applyTripFromUrl его прочитает
  if (prunedTrip) updateTripUrlHash();
}

// Записи, которые нельзя показать вовсе (не объект, неизвестный тип), не
// выбрасываются молча: они откладываются в отдельный ключ хранилища, чтобы их
// можно было достать из резервной копии браузера. Повторяющиеся id получают
// новые: иначе удаление одной записи удаляло бы обе.
const QUARANTINE_KEY = 'travel-map-quarantine';
function dropUnusableEntries() {
  const bad = [],
    seen = new Set();
  allEntries = (Array.isArray(allEntries) ? allEntries : []).filter(e => {
    if (!isUsableEntry(e)) {
      bad.push(e);
      return false;
    }
    if (typeof e.id === 'string' && seen.has(e.id)) {
      e.id = genId();
      migrationChanged = true;
    }
    seen.add(e.id);
    return true;
  });
  if (!bad.length) return;
  migrationChanged = true;
  try {
    const prev = JSON.parse(localStorage.getItem(QUARANTINE_KEY) || '[]');
    localStorage.setItem(QUARANTINE_KEY, JSON.stringify(prev.concat(bad.map(x => ({ at: Date.now(), item: x }))).slice(-200)));
  } catch (e) {
    /* хранилище недоступно — запись всё равно непригодна */
  }
  console.warn('Отложены повреждённые записи:', bad.length);
}
function rebuildAll() {
  const T = perfStep('rebuild');
  dataVersion++;
  dropUnusableEntries();
  invalidateSeaVisited();
  allEntries.forEach(migrateEntry);
  races = (Array.isArray(races) ? races : []).map(sanitizeRace).filter(Boolean);
  T('проверка записей');
  pruneStaleFilters();
  rebuildCountryVisitCounts();
  syncLayers();
  T('слои');
  buildFilterChips();
  updateTripDatalist();
  updateTimelineRange();
  T('фильтры и лента лет');
  applyFilters();
  T('применение фильтров');
  renderGlance();
  renderWelcome();
  updateRunningButton();
  updateDiagnosticsBadge();
  updateLegendPresence();
  T('сводка и значки');
  refreshTripsViewIfShown();
  T('поездки');
  T.end();
}
// Легенда (v3.35): строки о том, чего в данных нет, бледнеют, а переключатель перелётов без
// перелётов говорит об этом словами и не нажимается. Один проход по записям; тексты и
// состояние переключателя меняются, только если изменились.
let legendFlightsAbsent = null;
function updateLegendPresence() {
  const has = { heart: false, straight: false, plan: false, flight: false };
  for (const e of allEntries) {
    if (e.type === 'route') {
      if (isFlight(e)) has.flight = true;
      else if (e.isEstimated) has.straight = true;
    } else if (e.favorite) has.heart = true;
    if (e.status === 'wishlist') has.plan = true;
  }
  document.querySelectorAll('#legend [data-lg]').forEach(li => {
    if (li.dataset.lg === 'flight') return;
    li.classList.toggle('lg-absent', !has[li.dataset.lg]);
  });
  const absent = !has.flight;
  if (absent === legendFlightsAbsent) return;
  legendFlightsAbsent = absent;
  const b = document.getElementById('legendFlightsToggle');
  const t = document.getElementById('legendFlightsText');
  if (!b || !t) return;
  b.disabled = absent;
  b.closest('li').classList.toggle('lg-absent', absent);
  b.closest('li').hidden = absent; // о том, чего нет, легенда не говорит (v3.51)
  if (typeof syncFlightsToggle === 'function') syncFlightsToggle();
}
// чипы всех групп фильтров — при перестройке и после снятия фильтра ярлыком (v3.19)
function buildFilterChips() {
  buildYearChips();
  // в фильтрах — только то, что есть в данных (те же поля, что проверяет passesFilter)
  [
    ['monthChips', MONTHS, activeMonths, e => e.month],
    ['purposeChips', PURPOSES, activePurposes, e => e.purpose],
    ['companyChips', COMPANIES, activeCompanies, e => e.company],
    ['communityChips', communityOpts(), activeCommunities, e => e.community],
    ['seasonChips', SEASONS, activeSeasons, e => e.season],
    ['statusChips', STATUSES, activeStatuses, e => e.status || 'visited']
  ].forEach(([id, options, active, field]) => buildFixedChips(id, options, active, allEntries.map(field)));
  // активность фильтрует только маршруты — и варианты считаем по маршрутам
  buildFixedChips(
    'activityChips',
    ACTIVITIES,
    activeActivities,
    allEntries.filter(e => e.type === 'route').map(e => e.activity)
  );
  buildTripChips();
}
