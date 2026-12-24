// ---------- лента лет «Как росла карта» (v3.17) ----------
// Положения ползунка: 0…N−1 — годы, N — «Все годы» (ничего не скрыто). Без
// касания лента стоит на «Все годы»: раньше ползунок стоял на последнем годе
// вместе с будущими планами, и «2027» читалось как «показан 2027», хотя видно
// было всё. В ленту входят только годы с посещёнными записями (ribbonYears).
// Что видно, решает timelineIncludes: год и режим («К этому году» / «Только
// этот год»), а во время ▶ ещё и доля текущего года timelineCut — записи года
// появляются по календарю (yearStepAt: без месяца — первыми, дальше по месяцам
// и дням). Вне проигрывания timelineCut = Infinity — год целиком.
let timelineInitialized = false;
let timelineCut = Infinity;
// растёт на каждом новом годе проигрывания — облёт шара узнаёт по нему, что год сменился
let timelineYearTick = 0;

function timelineCurrentYear() {
  return timelineYears[timelineIndex];
}
function timelineIncludes(e) {
  const y = timelineYears[timelineIndex];
  if (y === undefined) return true; // «Все годы»
  if (timelineMode === 'single' ? e.year !== y : e.year > y) return false;
  if (e.year < y || timelineCut === Infinity) return true;
  return yearStepAt(e) <= timelineCut;
}

function updateTimelineRange() {
  // данные поменялись (импорт, синхронизация, правка) — проигрывание по старым данным не продолжаем
  if (timelinePlaying) stopTimelinePlay({ apply: false });
  const prevYear = timelineYears[timelineIndex];
  const wasAll = !timelineInitialized || prevYear === undefined;
  if (!timelineInitialized) timelineInitFold();
  timelineYears = ribbonYears(allEntries);
  const bar = document.getElementById('timelineBar');
  const slider = document.getElementById('timelineSlider');
  timelineInitialized = true;
  if (timelineYears.length === 0) {
    timelineIndex = 0;
    bar.style.display = 'none';
    timelinePlaceOverlays();
    return;
  }
  bar.style.display = 'flex';
  slider.max = timelineYears.length;
  if (wasAll) timelineIndex = timelineYears.length;
  else {
    // выбранный год остаётся выбранным; пропал — ближайший более ранний
    const i = timelineYears.filter(y => y <= prevYear).length - 1;
    timelineIndex = Math.max(0, i);
  }
  slider.value = timelineIndex;
  updateTimelineScale();
  updateTimelineLabel();
  timelinePlaceOverlays();
}
// Шкала под ползунком: засечка на каждый год, подписаны первый и последний. Крайняя правая
// позиция ползунка — «Все годы», поэтому последний год стоит на шаг левее края.
function updateTimelineScale() {
  const box = document.getElementById('timelineSliderBox');
  const n = timelineYears.length;
  if (!box || !n) return;
  box.style.setProperty('--tl-n', String(n));
  document.getElementById('tlEdgeFirst').textContent = String(timelineYears[0]);
  const last = document.getElementById('tlEdgeLast');
  last.textContent = n > 1 ? String(timelineYears[n - 1]) : '';
  last.style.setProperty('--tl-p', String((n - 1) / n));
}

// ---------- что на карте сейчас: страны и города видимых записей (v3.24) ----------
// Один счёт на подпись ленты и сводку на карте — они не могут разойтись. Копится
// «по разнице» (src/lib/map-view.js): полный пересчёт — заодно с перебором записей
// в applyTimelineOpacity (перемотка, режим, фильтры), при ▶ — только новые записи
// подшага. Раньше подпись ленты на каждом подшаге заново перебирала весь архив.
const mapViewTally = createMapViewTally(HOME_COUNTRY_KEY);
// Дом — как в «Статистике»: при «К этому году» (и «Все годы») без фильтров — всегда,
// иначе только при видимом месте в домашней стране (как в итогах года).
function mapViewHome() {
  return (timelineCurrentYear() === undefined || timelineMode === 'cumulative') && !anyFilterActive() ? 'any' : 'inHome';
}
// { all, countries, cities, stopsOnly }: all — видно всё (лента на «Все годы», фильтров нет)
function mapViewNow() {
  return {
    all: timelineCurrentYear() === undefined && !anyFilterActive(),
    countries: mapViewTally.countries(mapViewHome()),
    cities: mapViewTally.cities(),
    stopsOnly: mapViewTally.stopsOnly()
  };
}
// Сводка перерисовывается не чаще раза за кадр, сколько бы подшагов и фильтров ни пришлось на него
let mapViewFrame = 0;
function scheduleMapView() {
  if (mapViewFrame) return;
  mapViewFrame = window.requestAnimationFrame ? requestAnimationFrame(mapViewFlush) : setTimeout(mapViewFlush, 16);
}
function mapViewFlush() {
  if (mapViewFrame) (window.cancelAnimationFrame || clearTimeout)(mapViewFrame);
  mapViewFrame = 0;
  renderGlance();
}

// Подпись над ползунком: год и режим. Число стран — в сводке на карте (то же
// число, тем же счётом), поэтому на ленте оно спрятано (.tl-count) и видно, только
// пока сводку закрывает плашка версии для друзей. Диктору число читается всегда.
// stale — счёт ещё не пересчитан (ползунок двигают, перерисовка отложена): без числа.
function updateTimelineLabel(stale) {
  const y = timelineCurrentYear();
  const head = ribbonCaption(y === undefined ? { year: null } : { year: y, mode: timelineMode });
  const n = y === undefined || stale ? null : mapViewTally.countries(mapViewHome());
  const label = document.getElementById('timelineYearLabel');
  const html = n === null ? escapeHtml(head) : `${escapeHtml(head)}<span class="tl-count"> · ${+n} ${escapeHtml(countWord(n, 'country'))}</span>`;
  if (label.__html !== html) {
    label.innerHTML = html;
    label.__html = html;
  }
  document.getElementById('timelineSlider').setAttribute('aria-valuetext', n === null ? head : ribbonCaption({ year: y, mode: timelineMode, countries: n }));
  // Лента не на «Все годы» — рядом с подписью кнопка «Все годы», а свёрнутая
  // кнопка «Годы» называет год: раньше после паузы часть точек пропадала, и
  // объясняла это только мелкая подпись ленты (v3.26)
  const all = document.getElementById('timelineAllBtn');
  if (all && all.hidden !== (y === undefined)) all.hidden = y === undefined;
  const open = document.getElementById('timelineOpenBtn');
  // на кнопке — один год (не шире «Годы»: кнопки карты на телефоне не переносятся);
  // год из «Фильтров» (v3.30) — тоже: один — числом, несколько — «Годы», подробно в подписи
  const fy = timelineFilterLocked() ? [...activeYears] : null;
  const fyText = fy ? timelineFilterYearsText() : '';
  const openText = fy ? (fy.length === 1 ? String(fy[0]) : 'Годы') : y === undefined ? 'Годы' : String(y);
  const openKey = openText + '|' + fyText;
  if (open && open.__key !== openKey) {
    open.__key = openKey;
    open.textContent = openText;
    if (fy) {
      open.title = `Фильтр года: ${fyText}. Показать ленту лет`;
      open.setAttribute('aria-label', `Фильтр года: ${fyText}. Показать ленту лет`);
    } else {
      open.title = y === undefined ? 'Показать ленту лет' : `На карте — ${head}. Показать ленту лет`;
      if (y === undefined) open.removeAttribute('aria-label');
      else open.setAttribute('aria-label', `${y}: лента лет, на карте — ${head}. Показать ленту`);
    }
  }
}

// ---------- год выбран в «Фильтрах»: лента не спорит с ним (v3.30) ----------
// Раньше чип «2019» показывал на карте 2019, а лента рядом писала «Все годы»; можно
// было ещё и перемотать её — и фильтр с лентой резали карту вдвоём. Теперь, пока
// год выбран в «Фильтрах», лента стоит на «Все годы» и неактивна (ползунок, ▶ и
// режим выключены), а вместо подписи — ярлык «Фильтр: 2019 ✕»: ✕ снимает год.
// Источник правды один — фильтр; лента лишь честно его называет.
function timelineFilterLocked() {
  return activeYears.size > 0;
}
// Подпись ярлыка: один-два года — перечнем, больше — «2015, 2016 +2»
function timelineFilterYearsText() {
  const ys = [...activeYears].sort((a, b) => a - b);
  return ys.slice(0, 2).join(', ') + (ys.length > 2 ? ' +' + (ys.length - 2) : '');
}
// Год в фильтре включили — ленту на «Все годы» (и ▶ останавливаем), иначе бы
// фильтр и лента резали карту вдвоём. Вызывается перед каждым полным пересчётом.
function timelineYieldToFilter() {
  if (!timelineFilterLocked() || !timelineYears.length) return;
  if (timelinePlaying) stopTimelinePlay({ apply: false });
  timelineCut = Infinity;
  if (timelineIndex !== timelineYears.length) {
    timelineIndex = timelineYears.length;
    document.getElementById('timelineSlider').value = timelineIndex;
  }
}
// Вид ленты: неактивна при годе в фильтре. Трогаем DOM, только если что-то поменялось.
let timelineLockKey = '';
function updateTimelineLock() {
  const locked = timelineFilterLocked();
  const text = locked ? timelineFilterYearsText() : '';
  const key = locked ? 'y' + text : '';
  if (key === timelineLockKey) return;
  timelineLockKey = key;
  const bar = document.getElementById('timelineBar');
  bar.classList.toggle('tl-locked', locked);
  const why = locked ? `Год выбран в «Фильтрах» — снимите его ✕, чтобы листать ленту` : '';
  ['timelineSlider', 'timelinePlayBtn'].forEach(id => {
    const el = document.getElementById(id);
    el.disabled = locked;
  });
  bar.querySelectorAll('.tl-mode-btn').forEach(b => (b.disabled = locked));
  const controls = bar.querySelector('.tl-controls');
  if (locked) controls.title = why;
  else controls.removeAttribute('title');
  const btn = document.getElementById('timelineFilterBtn');
  const label = document.getElementById('timelineYearLabel');
  label.hidden = locked;
  btn.hidden = !locked;
  if (locked) {
    btn.innerHTML = `<span class="tl-filter-k">Фильтр:</span> ${escapeHtml(text)}<span class="tl-filter-x" aria-hidden="true">✕</span>`;
    btn.setAttribute('aria-label', `Фильтр года: ${text}. Снять фильтр`);
    btn.title = 'Снять фильтр года';
  }
}
document.getElementById('timelineFilterBtn').addEventListener('click', e => {
  const hadFocus = document.activeElement === e.currentTarget;
  activeYears.clear();
  buildYearChips();
  applyFilters();
  // ярлык спрятался — фокус на ползунок, он снова доступен
  if (hadFocus) focusTimelineControl();
});

function updateTimelineModeButtons() {
  document.querySelectorAll('#timelineBar .tl-mode-btn').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.mode === timelineMode));
  });
}

function timelineTargetStyle(entry, included) {
  if (entry.type === 'route') {
    return { opacity: included ? ROUTE_OPACITY : 0 };
  }
  if (entry.type === 'country') {
    // заливку назначает settleCountryFill — одну на страну (v3.46)
    return { opacity: included ? 1 : 0 };
  }
  return null;
}
// Линия маршрута (холст), которая уже в нужном виде, не перекрашивается: на
// большом архиве это сотни лишних перерисовок холста на каждом шаге ленты
function setTimelineStyle(entry, layer, included) {
  const style = timelineTargetStyle(entry, included);
  if (!style) return;
  if (layer instanceof L.Polyline && layer.options.opacity === style.opacity) return;
  layer.setStyle(style);
}

// Кто ещё рисует отметки помимо слоёв Leaflet (глобус) — подписывается сюда:
// вызывается после любого изменения фильтров, ползунка лет или данных
const mapRedrawHooks = [];
function runMapRedrawHooks() {
  mapRedrawHooks.forEach(fn => {
    try {
      fn();
    } catch (err) {
      logError('перерисовка карты', err);
    }
  });
}

// Полный пересчёт: фильтры, перемотка, смена режима. Города — пакетом
// (addLayers/removeLayers), а не по одному: кластер пересчитывается один раз.
// Пересчитывается заново из фильтров и ленты — не зависит от того, что было
// видно раньше, поэтому верно и при перемотке назад.
function applyTimelineOpacity(opts = {}) {
  timelineYieldToFilter();
  updateTimelineLock();
  const add = [],
    remove = [];
  mapViewTally.clear();
  const shownList = [];
  let filteredN = 0;
  allEntries.forEach(entry => {
    const included = timelineIncludes(entry);
    const passes = passesFilter(entry);
    if (passes) filteredN++;
    const shown = included && passes;
    if (shown) {
      mapViewTally.add(entry);
      shownList.push(entry);
    }
    const layer = layers[entry.id];
    if (!layer) return;
    if (entry.type === 'city') {
      // маркеры городов сгруппированы в кластеры — .setOpacity() кластер
      // игнорирует, поэтому невидимость — через добавление/удаление из кластера
      const shouldShow = shown;
      const onMap = cityCluster.hasLayer(layer);
      if (shouldShow && !onMap) add.push(layer);
      else if (!shouldShow && onMap) remove.push(layer);
    } else {
      if (!map.hasLayer(layer)) return;
      setTimelineStyle(entry, layer, included);
    }
  });
  if (remove.length) cityCluster.removeLayers(remove);
  if (add.length) cityCluster.addLayers(add);
  repaintCountryFills();
  try {
    updateRouteStops();
  } catch (err) {
    logError('остановки маршрутов', err);
  }
  runMapRedrawHooks();
  updateTimelineLabel();
  scheduleMapView();
  mapShown.list = shownList;
  mapShown.filteredN = filteredN;
  listMapStale = true;
  updateFilterCount();
  // applyFilters рисует список сам, сразу после этого перебора
  if (opts.list !== false) listFollowMap();
}

// ---------- список следует за картой (v3.26) ----------
// Список показывает то же, что карта: фильтры и ленту лет. Раньше он следовал
// только за фильтрами, и на «К 2023 году» в нём стояли записи 2024–2025.
// Набор берётся из того же перебора, что и карта (applyTimelineOpacity), а при ▶ —
// «по разнице» (timelineShowEntries), без отдельного прохода по архиву.
// Во время ▶ список не перестраивается на каждом подшаге: скрытый (шторка
// закрыта, другая вкладка) обновится, когда его откроют; видимый — раз в год
// проигрывания и на паузе.
const mapShown = { list: [], filteredN: 0 };
let listMapStale = true;
function listIsShown() {
  if (mnavOn()) return mnavTab === 'list' && !document.body.classList.contains('list-stats');
  if (sideTabsOn()) return sideTabCurrent() === 'list';
  return true;
}
// force — нарисовать сейчас, даже если список не виден
function listFollowMap(force) {
  if (!listMapStale) return;
  if (!force && !listIsShown()) return;
  const P = timelinePlay;
  // во время ▶ видимый список — не чаще раза за год проигрывания
  if (P && !force) {
    if (P.listAt === timelineYearTick) return;
    P.listAt = timelineYearTick;
  }
  listLimit = LIST_FIRST;
  renderList();
}
// Строка над списком, пока лента не на «Все годы»: что показано и как вернуть всё
function listTimelineLineHtml(n) {
  const y = timelineCurrentYear();
  if (y === undefined) return '';
  const head = ribbonCaption({ year: y, mode: timelineMode });
  return `<div class="list-tl" id="listTimeline"><span class="list-tl-text">${escapeHtml(head)} · ${+n} из ${+mapShown.filteredN}</span> <button type="button" class="list-tl-all" data-tl-all>Все годы</button></div>`;
}
// Счётчик в «Фильтрах» (v3.30): говорит, что видно сейчас. Раньше он считал только
// фильтры — лента стояла на «К 2016», а там было «Всего 337». Теперь, пока лента
// не на «Все годы», он называет её и даёт вернуть все годы. Число — из того же
// набора, что карта и список (mapShown), без своего перебора архива.
let filterCountKey = '';
function updateFilterCount() {
  const el = document.getElementById('filterCount');
  if (!el) return;
  const n = mapShown.list.length,
    m = allEntries.length;
  const y = timelineCurrentYear();
  // обе единицы в одной строке (v3.35): «21 отметка» — записи, «29 городов» — места на карте
  // (город может стоять в нескольких записях и в остановках маршрутов); рядом они читались
  // как противоречие. С v3.40 сказано и откуда городов больше: «из них 8 — только остановки»
  const v = mapViewNow();
  const stops = routeStopsNote(v.stopsOnly);
  const units = m ? ` (${v.countries} ${countWord(v.countries, 'country')}, ${v.cities} ${countWord(v.cities, 'city')}${stops ? ', ' + stops : ''})` : '';
  let html;
  if (y !== undefined) {
    const head = ribbonCaption({ year: y, mode: timelineMode });
    html = `Показано ${+n} из ${+m}${escapeHtml(units)} — лента лет: <span class="u-nowrap">${escapeHtml(head)}</span> <button type="button" class="link-btn filter-count-all" data-tl-all>Все годы</button>`;
  } else if (anyFilterActive()) html = `Показано ${+n} ${escapeHtml(recordsWord(n))} из ${+m}${escapeHtml(units)}`;
  else html = m ? `Всего ${+m} ${escapeHtml(recordsWord(m))}${escapeHtml(units)}` : '';
  if (html === filterCountKey) return;
  filterCountKey = html;
  el.innerHTML = html;
  el.classList.toggle('has-tl', y !== undefined);
}
document.getElementById('filterCount').addEventListener('click', e => {
  if (e.target.closest('[data-tl-all]')) timelineShowAll();
});

// «Все годы»: лента на всё, ничего не скрыто — с ленты на карте и из строки над списком
function timelineShowAll() {
  if (timelinePlaying) stopTimelinePlay({ apply: false });
  timelineIndex = timelineYears.length;
  timelineCut = Infinity;
  syncTimelineSlider();
  applyTimelineOpacity();
}

// Остановки рисуем на самой линии маршрута: координаты остановки — это центр
// города или района, а дорога могла пройти в стороне (у районов — за десятки км).
// Если трек проходит не дальше ROUTE_STOP_SNAP_KM, точка ставится в ближайшее
// место на нём; дальше — остаётся где была: скорее всего, остановка указана с
// ошибкой, и прятать это не нужно. Для маршрутов «по прямой» линия и так идёт
// через остановки. Результат кэшируется: ползунок лет перерисовывает точки часто.
const ROUTE_STOP_SNAP_KM = 30;
const routeStopSnapCache = new Map(); // entry.id → { key, coords }
function routeStopCoords(e) {
  if (e.isEstimated || (!e.coordsEncoded && !(e.coords && e.coords.length))) return e.waypointCoords;
  const key = (e.coordsEncoded || getEntryCoords(e).length) + '|' + entryBreaks(e).join(',') + '|' + JSON.stringify(e.waypointCoords);
  const hit = routeStopSnapCache.get(e.id);
  if (hit && hit.key === key) return hit.coords;
  const segs = entrySegments(e);
  const coords = e.waypointCoords.map(c => {
    if (!c || !isFinite(c[0]) || !isFinite(c[1])) return c;
    const s = snapToTrack(c, segs, ROUTE_STOP_SNAP_KM);
    return s ? s.latlng : c;
  });
  routeStopSnapCache.set(e.id, { key, coords });
  return coords;
}

// Что уже нарисовано: при ▶ остановки добавляются только у новых маршрутов,
// а появившийся город убирает остановку со своим именем — без перестройки всех.
// Концы перелётов — в группе перелётов (v3.28): уходят с карты вместе с дугами.
// Пока перелёты скрыты, их линий нет на карте — и точек концов не ставим.
const routeStopsState = { own: new Set(), seen: new Set(), byName: new Map() };
const cityStopKey = e => (e.name || '').trim().toLowerCase();
function routeStopsReset(own) {
  routeStopsLayer.clearLayers();
  flightStopsLayer.clearLayers();
  routeStopsState.own = own;
  routeStopsState.seen = new Set();
  routeStopsState.byName = new Map();
}
function routeStopsAdd(routes) {
  const { own, seen, byName } = routeStopsState;
  routes.forEach(e => {
    if (e.type !== 'route' || !Array.isArray(e.waypointCoords) || !Array.isArray(e.waypointNames)) return;
    const layer = layers[e.id];
    if (!layer || !map.hasLayer(layer)) return;
    const shownAt = routeStopCoords(e);
    const target = layer.__flight ? flightStopsLayer : routeStopsLayer;
    const kind = layer.__flight ? 'f|' : '';
    e.waypointCoords.forEach((orig, i) => {
      const name = (e.waypointNames[i] || '').trim();
      const c = shownAt[i];
      if (!orig || !c || !name || !isFinite(c[0]) || !isFinite(c[1])) return;
      // если у города есть своя отметка — точку остановки не дублируем
      const key = name.toLowerCase();
      if (own.has(key)) return;
      // у перелётов — свой счёт дублей: точка, общая с маршрутом, не пропадёт вместе с дугами
      const pk = kind + key + '|' + orig[0].toFixed(2) + ',' + orig[1].toFixed(2);
      if (seen.has(pk)) return;
      seen.add(pk);
      const marker = L.circleMarker(c, {
        pane: 'routePane',
        renderer: routeRenderer,
        radius: 4.5,
        color: themeInk('--pin-ring', '#2B3B2E'),
        weight: 1.5,
        fillColor: pinCanvas(e.color || DEFAULT_COLOR.route),
        fillOpacity: 1
      })
        .bindTooltip(`${escapeHtml(cleanPlaceName(name))} <span style="opacity:.7;">· ${escapeHtml(e.name)}</span>`, { direction: 'top', offset: [0, -4] })
        .on('click', ev => {
          L.DomEvent.stopPropagation(ev);
          if (placingCity || placingCountry || quizMapActive()) {
            handleMapClick(ev);
            return;
          }
          // на телефоне касание открывает и подсказку с названием остановки —
          // она торчала из-под карточки маршрута. Карточка важнее, подсказку прячем
          ev.target.closeTooltip();
          layer.openPopup(c);
        })
        .addTo(target);
      if (!byName.has(key)) byName.set(key, []);
      byName.get(key).push(marker);
    });
  });
}
function routeStopsCitiesShown(cities) {
  const { own, byName } = routeStopsState;
  cities.forEach(e => {
    const key = cityStopKey(e);
    if (own.has(key)) return;
    own.add(key);
    const markers = byName.get(key);
    if (!markers) return;
    markers.forEach(m => {
      routeStopsLayer.removeLayer(m);
      flightStopsLayer.removeLayer(m);
    });
    byName.delete(key);
  });
}
// На обзоре мира и Европы точки остановок в кружки не собираются и забивают карту
// (v3.53, F52): видны с масштаба ROUTE_STOPS_ZOOM. Выбрана поездка — видны всегда:
// в отборе только её маршруты. Линии и отметки городов не зависят от масштаба.
const ROUTE_STOPS_ZOOM = 5;
function syncRouteStopsZoom() {
  const on = map.getZoom() >= ROUTE_STOPS_ZOOM || activeTrips.size > 0;
  [
    [routeStopsLayer, map],
    [flightStopsLayer, flightsLayer]
  ].forEach(([layer, parent]) => {
    if (on !== parent.hasLayer(layer)) parent[on ? 'addLayer' : 'removeLayer'](layer);
  });
}
map.on('zoomend', syncRouteStopsZoom);
function updateRouteStops() {
  syncRouteStopsZoom();
  const shown = allEntries.filter(e => timelineIncludes(e) && passesFilter(e));
  routeStopsReset(new Set(shown.filter(e => e.type === 'city').map(cityStopKey)));
  routeStopsAdd(shown.filter(e => e.type === 'route'));
}

const debouncedTimelineOpacity = debounce(applyTimelineOpacity, 40);
document.getElementById('timelineSlider').addEventListener('input', e => {
  // ползунок, который двигают пальцем, — по годам, без подшагов
  if (timelinePlaying) stopTimelinePlay({ apply: false });
  timelineIndex = parseInt(e.target.value);
  timelineCut = Infinity;
  updateTimelineLabel(true);
  debouncedTimelineOpacity();
});

document.querySelectorAll('#timelineBar .tl-mode-btn').forEach(btn =>
  btn.addEventListener('click', () => {
    const mode = btn.dataset.mode;
    if (mode === timelineMode) return;
    if (timelinePlaying) stopTimelinePlay({ apply: false });
    timelineMode = mode;
    timelineCut = Infinity;
    // «Только этот год» на «Все годы» ничего бы не изменил — берём последний год
    if (mode === 'single' && timelineCurrentYear() === undefined && timelineYears.length) {
      timelineIndex = timelineYears.length - 1;
      document.getElementById('timelineSlider').value = timelineIndex;
    }
    updateTimelineModeButtons();
    applyTimelineOpacity();
  })
);

document.getElementById('timelineAllBtn').addEventListener('click', e => {
  const hadFocus = document.activeElement === e.currentTarget;
  timelineShowAll();
  // кнопка спряталась — фокус на ползунок, а не в никуда
  if (hadFocus) focusTimelineControl();
});

document.getElementById('timelinePlayBtn').addEventListener('click', () => {
  if (timelinePlaying) stopTimelinePlay();
  else startTimelinePlay();
});

// ---------- ▶: год за годом, внутри года — по календарю ----------
// Год ~1,5 с. Шаг проигрывания меняет карту «по разнице»: добавляет только
// записи, которые наступили (города — одним пакетом в кластер), остановки — только
// у новых маршрутов; шар и подсказки перерисовываются не чаще TL_HOOKS_MS.
// При «уменьшить движение» в системе — по годам целиком, без подшагов и оттиска.
const TL_YEAR_MS = 1500;
const TL_MIN_STEP_MS = 70; // шаги ближе друг к другу идут одним пакетом
const TL_HOOKS_MS = 400;
let timelinePlay = null; // { byYear, reduced, steps, i, t0, timer, hooksAt }

function timelineReducedMotion() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
function setTimelinePlayButton(playing) {
  const b = document.getElementById('timelinePlayBtn');
  b.innerHTML = uiIcon(playing ? 'pause' : 'play'); // линейные знаки вместо ⏸ ▶ (v3.31)
  b.setAttribute('aria-label', playing ? 'Остановить' : 'Показать, как росла карта');
  b.title = playing ? 'Остановить' : 'Показать, как росла карта, — год за годом';
}
function syncTimelineSlider() {
  document.getElementById('timelineSlider').value = timelineIndex;
  updateTimelineLabel();
}

function startTimelinePlay() {
  if (!timelineYears.length || timelineFilterLocked()) return;
  // с «Все годы» и с последнего года — с самого начала; с выбранного года — с него
  if (timelineIndex >= timelineYears.length - 1) timelineIndex = 0;
  const byYear = new Map();
  allEntries.forEach(e => {
    if (!byYear.has(e.year)) byYear.set(e.year, []);
    byYear.get(e.year).push(e);
  });
  const reduced = timelineReducedMotion();
  timelinePlaying = true;
  timelinePlay = { byYear, reduced, steps: [], i: 0, t0: 0, timer: null, hooksAt: 0 };
  setTimelinePlayButton(true);
  // карта — «до начала года»: при «К этому году» — прошлые годы, текущий пуст
  timelineCut = reduced ? Infinity : -1;
  timelineYearTick++;
  applyTimelineOpacity();
  timelinePlayYear();
}

function timelinePlayYear() {
  const P = timelinePlay;
  if (!P) return;
  syncTimelineSlider();
  listFollowMap();
  updateFilterCount(); // во время ▶ — раз в год, не на каждом подшаге
  if (P.reduced) {
    // год уже на карте целиком (startTimelinePlay / timelineNextYear)
    P.timer = setTimeout(timelineNextYear, TL_YEAR_MS);
    return;
  }
  P.steps = yearSteps(P.byYear.get(timelineCurrentYear()) || []);
  P.i = 0;
  P.t0 = performance.now();
  P.hooksAt = 0; // начало года — шар перерисуется сразу (облёт поворачивает его к году)
  timelinePlayTick();
}

// Один подшаг: всё, что «наступило» к этому моменту года, — одним пакетом
function timelinePlayTick() {
  const P = timelinePlay;
  if (!P) return;
  const elapsed = performance.now() - P.t0;
  const reach = elapsed / TL_YEAR_MS;
  const batch = [];
  while (P.i < P.steps.length && P.steps[P.i].at <= reach) {
    timelineCut = P.steps[P.i].at;
    batch.push(...P.steps[P.i].entries);
    P.i++;
  }
  timelineShowEntries(batch, true);
  const next = P.i < P.steps.length ? P.steps[P.i].at * TL_YEAR_MS : TL_YEAR_MS;
  P.timer = setTimeout(P.i < P.steps.length ? timelinePlayTick : timelineNextYear, Math.max(TL_MIN_STEP_MS, next - elapsed));
}

// Записи, которые только что стали видны: добавить на карту, ничего не пересчитывая заново
function timelineShowEntries(list, animate) {
  const cityLayers = [],
    cities = [],
    routes = [];
  list.forEach(e => {
    if (!passesFilter(e)) return;
    mapViewTally.add(e);
    mapShown.list.push(e);
    listMapStale = true;
    const layer = layers[e.id];
    if (!layer) return;
    if (e.type === 'city') {
      if (cityCluster.hasLayer(layer)) return;
      cityLayers.push(layer);
      cities.push(e);
    } else if (map.hasLayer(layer)) {
      setTimelineStyle(e, layer, true);
      if (e.type === 'route') routes.push(e);
    }
  });
  settleCountryFills(list);
  if (cityLayers.length) {
    cityCluster.addLayers(cityLayers);
    if (animate) timelineStampIn(cityLayers);
  }
  try {
    if (cities.length) routeStopsCitiesShown(cities);
    if (routes.length) routeStopsAdd(routes);
  } catch (err) {
    logError('остановки маршрутов', err);
  }
  const P = timelinePlay;
  if (list.length || (P && !P.hooksAt)) timelineRunHooks(false);
  if (list.length) {
    updateTimelineLabel();
    scheduleMapView();
  }
}

// Шар перерисовывается целиком — во время ▶ не чаще TL_HOOKS_MS (и сразу в начале года)
function timelineRunHooks(force) {
  const P = timelinePlay;
  const now = performance.now();
  if (P && !force && P.hooksAt && now - P.hooksAt < TL_HOOKS_MS) return;
  if (P) P.hooksAt = now;
  runMapRedrawHooks();
}

// Точка города «оттискивается»: только transform/opacity внутренней части значка
// (сам значок Leaflet двигает через transform). У городов внутри кружка-кластера
// значка нет — там растёт число.
function timelineStampIn(markers) {
  markers.forEach(m => {
    const el = m.getElement && m.getElement();
    if (!el) return;
    el.classList.add('tl-stamp');
    el.addEventListener('animationend', () => el.classList.remove('tl-stamp'), { once: true });
  });
}

function timelineNextYear() {
  const P = timelinePlay;
  if (!P) return;
  if (timelineIndex >= timelineYears.length - 1) {
    // последний год показан — ставим «Все годы» (вместе с планами), как без касания
    timelineIndex = timelineYears.length;
    stopTimelinePlay({ apply: false });
    syncTimelineSlider();
    applyTimelineOpacity();
    return;
  }
  const prev = timelineCurrentYear();
  timelineIndex++;
  timelineYearTick++;
  if (timelineMode === 'single') timelineHideYear(prev);
  if (P.reduced) {
    timelineCut = Infinity;
    timelineShowEntries(P.byYear.get(timelineCurrentYear()) || [], false);
  } else timelineCut = -1;
  timelinePlayYear();
}

// «Только этот год»: прошлый год уходит с карты целиком — пакетом
function timelineHideYear(y) {
  const P = timelinePlay;
  const cityLayers = [];
  ((P && P.byYear.get(y)) || []).forEach(e => {
    const layer = layers[e.id];
    if (!layer) return;
    if (e.type === 'city') {
      if (cityCluster.hasLayer(layer)) cityLayers.push(layer);
    } else if (map.hasLayer(layer)) setTimelineStyle(e, layer, false);
  });
  if (cityLayers.length) cityCluster.removeLayers(cityLayers);
  settleCountryFills((P && P.byYear.get(y)) || []);
  routeStopsReset(new Set());
  // на карте пусто до первого подшага нового года — и в сводке тоже
  mapViewTally.clear();
  mapShown.list = [];
  listMapStale = true;
  updateTimelineLabel();
  scheduleMapView();
}

function stopTimelinePlay(opts = {}) {
  const P = timelinePlay;
  timelinePlaying = false;
  timelinePlay = null;
  if (P) clearTimeout(P.timer);
  clearInterval(timelineTimer);
  setTimelinePlayButton(false);
  // остановили посреди года — показать год целиком, как стоит ползунок
  if (timelineCut !== Infinity) {
    timelineCut = Infinity;
    if (opts.apply !== false) applyTimelineOpacity();
  }
  // пауза — видимый список догоняет карту (подшаги его не трогали)
  if (opts.apply !== false) listFollowMap();
}

// ---------- на телефоне лента сворачивается в кнопку «Годы» у кнопок карты ----------
// Сводка и легенда стоят над лентой — их отступ берётся из её настоящей высоты
// (на телефоне лента в две строки, на компьютере — в одну, свёрнутая — нисколько).
const TL_FOLD_KEY = uiKey('travel-map-timeline-folded');
function timelinePlaceOverlays() {
  const bar = document.getElementById('timelineBar');
  const wrap = document.getElementById('mapWrap');
  if (!bar || !wrap) return;
  if (bar.style.display === 'none') {
    wrap.classList.remove('tl-measured');
    return;
  }
  const bottom = parseFloat(getComputedStyle(bar).bottom) || 0;
  const h = bar.offsetHeight;
  wrap.style.setProperty('--tl-top', Math.round(h ? bottom + h + 8 : bottom) + 'px');
  wrap.classList.add('tl-measured');
}
function setTimelineFolded(folded) {
  const was = document.body.classList.contains('tl-folded');
  document.body.classList.toggle('tl-folded', folded);
  document.getElementById('timelineOpenBtn').setAttribute('aria-expanded', String(!folded));
  timelinePlaceOverlays();
  // ярлык года из «Фильтров» живёт на ленте, а у свёрнутой — в строке над ней (v3.30)
  if (was !== folded && timelineFilterLocked() && !booting) renderFilterBars(filterBarsVisibleN);
}
// Свернуть можно, когда карте тесно (телефон, маленькая карта рядом с панелью);
// на просторной карте лента видна всегда
function timelineFoldable() {
  return mapIsCramped();
}
// Решается при первой отрисовке данных (updateTimelineRange), а не при разборе
// кода: телефонная раскладка (body.mnav) к тому времени уже включена и размер
// карты настоящий. Маленькая карта (телефон с панелью сверху, 412 × 520) — по
// умолчанию свёрнута; дальше — как оставил человек.
function timelineInitFold() {
  const saved = prefGet(TL_FOLD_KEY);
  document.body.classList.toggle('tl-foldable', timelineFoldable());
  applyTimelineExpanded();
  setTimelineFolded(saved === null ? timelineMapLow() : saved === '1');
}
// карта низкая — открыта клавиатура или панель съела половину экрана
function timelineMapLow() {
  const wrap = document.getElementById('mapWrap');
  return !!(wrap && wrap.clientHeight && wrap.clientHeight < 480);
}

// ползунок, а если он спрятан (лента одной строкой) — ▶
function focusTimelineControl() {
  const slider = document.getElementById('timelineSlider');
  (slider.getClientRects().length ? slider : document.getElementById('timelinePlayBtn')).focus();
}

// ---------- телефон: лента одной строкой (v3.40) ----------
// Сводка, легенда и лента в две-три строки закрывали четверть карты. По умолчанию
// от ленты — строка «▶ · год · Годы»; ползунок и режим раскрывает «Годы», и
// раскрытая лента запоминается. На низкой карте (клавиатура) — снова строка, но
// выбор не забывается. Что прятать — решают стили (body.mnav без .tl-expanded).
const TL_EXPANDED_KEY = uiKey('travel-map-timeline-open');
function setTimelineExpanded(open) {
  document.body.classList.toggle('tl-expanded', open);
  const btn = document.getElementById('timelineRowBtn');
  btn.setAttribute('aria-expanded', String(open));
  btn.title = open ? 'Свернуть ленту лет в строку' : 'Выбрать год: ползунок и режим';
  timelinePlaceOverlays();
}
function applyTimelineExpanded() {
  setTimelineExpanded(prefGet(TL_EXPANDED_KEY) === '1' && !timelineMapLow());
}
(function setupTimelineFold() {
  document.getElementById('timelineFoldBtn').addEventListener('click', () => {
    setTimelineFolded(true);
    prefSet(TL_FOLD_KEY, '1');
    document.getElementById('timelineOpenBtn').focus();
  });
  document.getElementById('timelineOpenBtn').addEventListener('click', () => {
    setTimelineFolded(false);
    prefSet(TL_FOLD_KEY, '0');
    document.getElementById('timelinePlayBtn').focus();
  });
  document.getElementById('timelineRowBtn').addEventListener('click', () => {
    const open = !document.body.classList.contains('tl-expanded');
    setTimelineExpanded(open);
    prefSet(TL_EXPANDED_KEY, open ? '1' : '0');
  });
  const bar = document.getElementById('timelineBar');
  if (window.ResizeObserver) new ResizeObserver(() => timelinePlaceOverlays()).observe(bar);
  window.addEventListener(
    'resize',
    debounce(() => {
      const wasFoldable = document.body.classList.contains('tl-foldable');
      document.body.classList.toggle('tl-foldable', timelineFoldable());
      // раскладка сменилась (поворот экрана): лента стала или перестала сворачиваться, а строка
      // ярлыков над ней решает, показывать ли год, по этому же признаку — перерисовать (v3.35)
      if (wasFoldable !== document.body.classList.contains('tl-foldable') && !booting) renderFilterBars(filterBarsVisibleN);
      // Карта стала низкой на ходу — на телефоне открылась клавиатура (412 × 860 →
      // 520): развёрнутая лента вместе со сводкой и легендой закрывала больше трети
      // карты. Пока человек сам ленту не сворачивал и не разворачивал, она следует
      // высоте карты: низкая — «Годы», клавиатура убрана — снова лента (v3.20).
      const wrap = document.getElementById('mapWrap');
      if (prefGet(TL_FOLD_KEY) === null && timelineFoldable() && wrap && wrap.clientHeight) {
        const fold = timelineMapLow();
        if (fold !== document.body.classList.contains('tl-folded')) setTimelineFolded(fold);
      }
      applyTimelineExpanded();
    }, 100)
  );
})();
