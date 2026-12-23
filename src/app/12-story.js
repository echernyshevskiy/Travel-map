// ---------- full-screen trip story mode ----------
let storyMap = null;
let storyPathLayer = null;
let storyMarkersLayer = null;
let storyRouteLayers = {}; // entry.id -> L.Polyline of its real track, so route stops show their actual shape
let storyFlightTimer = null;

// линия поездки «по порядку остановок» — ржавый карандаш текущей темы (v3.20):
// в тёмной теме тот же светлый тон, что у точек, а не тёмная ржавчина на тёмной карте
function tripPathInk() {
  return pinCanvas('#A6592E');
}

// Подложка мини-карты (v3.25): плитки OpenStreetMap, а если большая карта сейчас
// на «Контурах» (выбор человека или сбой подложки) или плитки здесь не грузятся —
// те же контуры стран. Раньше при отказе плиток оставались только вода, линия и точки.
let storyTiles = null;
let storyOutline = null;
let storyTileErrors = 0;
function storyUseOutline() {
  if (!storyMap || (storyOutline && storyMap.hasLayer(storyOutline))) return;
  if (storyTiles && storyMap.hasLayer(storyTiles)) storyMap.removeLayer(storyTiles);
  if (!storyOutline)
    storyOutline = L.geoJSON(COUNTRIES_GEOJSON, {
      style: { color: '#B8A98A', weight: 0.7, fillColor: '#EFE7D2', fillOpacity: 1, interactive: false, className: 'plain-land' },
      interactive: false
    });
  storyOutline.addTo(storyMap);
  storyMap.getContainer().classList.remove('street-base');
  if (storyOutline.bringToBack) storyOutline.bringToBack();
}
function storyUseTiles() {
  if (storyOutline && storyMap.hasLayer(storyOutline)) storyMap.removeLayer(storyOutline);
  storyTileErrors = 0;
  storyMap.getContainer().classList.add('street-base'); // фон в стыках плиток — вода (v3.27)
  if (!storyMap.hasLayer(storyTiles)) storyTiles.addTo(storyMap);
}

function ensureStoryMap() {
  if (storyMap) return storyMap;
  storyMap = L.map('storyMap', { zoomControl: false, attributionControl: false, worldCopyJump: true });
  storyMap.setView([20, 0], 2); // establish a valid view immediately — vector layers/invalidateSize
  // throw "Set map center and zoom first" otherwise; fitBounds() below
  // overrides this placeholder as soon as real points are known
  storyTiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, referrerPolicy: TILE_REFERRER });
  // как у большой карты: считаем только отказы подряд, любая загрузка — подложка жива
  storyTiles.on('tileload', () => (storyTileErrors = 0));
  storyTiles.on('tileerror', () => {
    if (++storyTileErrors >= 4) storyUseOutline();
  });
  // после перелёта к остановке — пересчитать размер (дешёво, если он не менялся),
  // чтобы плитки легли по видимой области, а не по старой
  storyMap.on('moveend', () => {
    storyJump = null;
    storyMap.invalidateSize({ pan: false });
  });
  // v3.27: рамка карты меняет размер и после открытия (окно, шрифты, полоса прокрутки
  // ленты) — карта пересчитывает размер сразу, а не на следующем перелёте. Иначе
  // плитки и контуры ложились по старому размеру: прямоугольник посреди пустой воды
  if (window.ResizeObserver) {
    let w = 0,
      h = 0;
    new ResizeObserver(([e]) => {
      const r = e.contentRect;
      if (!r.width || !r.height || (r.width === w && r.height === h)) return;
      w = r.width;
      h = r.height;
      storyMap.invalidateSize({ pan: false });
    }).observe(document.getElementById('storyMap'));
  }
  return storyMap;
}

// Вкладка ушла в фон посреди перелёта: браузер перестаёт давать кадры, и перелёт
// замирает на полпути — карта остаётся «разъехавшейся», плитки вне окна. Поэтому
// при уходе в фон перелёт сразу завершается в точке назначения, в фоне новые
// перелёты не анимируются, а при возврате размер карты пересчитывается.
let storyJump = null; // как мгновенно оказаться в цели текущего перелёта
document.addEventListener('visibilitychange', () => {
  if (!storyMap || document.getElementById('storyModal').style.display === 'none') return;
  if (document.hidden) {
    const jump = storyJump;
    storyJump = null;
    if (jump) jump();
  } else storyMap.invalidateSize({ pan: false });
});
function storyGo(fly, jump) {
  if (document.hidden) return jump();
  storyJump = jump;
  fly();
}

// Остановка без фото (v3.21): оттиск штампа цветом записи — номер остановки и
// флаг страны (у города без флага и у маршрута — знак типа, как в списке), а не
// пустой цветной брусок
function storyStampHtml(e, i, flag) {
  const mark = flag || (e.type === 'route' ? '◆' : e.type === 'city' ? '●' : '■');
  return `<div class="story-card-stamp" style="--stamp-ink:${pinPaint(e.color)};" aria-hidden="true">
      <span class="story-stamp"><span class="story-stamp-flag">${mark}</span><b class="story-stamp-num">${i + 1 /* html-ok: число */}</b></span>
    </div>`;
}

function openTripStory(tripName) {
  const entries = orderTripEntries(allEntries.filter(e => e.trip === tripName));
  if (entries.length === 0) return;

  document.getElementById('storyTitle').textContent = tripName;
  const meta = tripMeta[tripName] || {};
  const feed = document.getElementById('storyFeed');

  let html = '';
  if (meta.narrative) {
    html += `<div class="story-intro">${escapeHtml(meta.narrative)}</div>`;
  }
  entries.forEach((e, i) => {
    const point = getEntryRepresentativePoint(e);
    const photo = (e.photos && e.photos[0]) || null;
    const typeLabel = e.type === 'country' ? 'Страна' : e.type === 'city' ? 'Город' : 'Маршрут';
    const flag = e.type === 'country' || e.type === 'city' ? countryFlag(e.countryKey) : '';
    html += `
      <div class="story-card" role="article" tabindex="0" data-entry-id="${e.id}" ${point ? `data-lat="${point[0] /* html-ok: координаты — числа */}" data-lng="${point[1] /* html-ok: координаты — числа */}"` : ''}>
        ${photo ? `<img src="${escapeAttr(safeUrl(photo))}" class="story-card-img" loading="lazy" data-photo>` : storyStampHtml(e, i, flag)}
        <div class="story-card-body">
          <div class="story-card-step">Остановка ${i + 1} из ${entries.length} · ${typeLabel}</div>
          <h3>${flag ? flag + ' ' : ''}${escapeHtml(e.name)}</h3>
          <div class="story-card-meta">${metaLine([escapeHtml(whenLabel(e)), purposeLabel(e.purpose), e.season ? seasonLabel(e.season) : null]) /* html-ok: части экранированы или наши подписи */}</div>
          ${e.type === 'route' ? `<div class="story-card-meta" style="margin-top:4px;">${formatKm(e.distanceKm)}${e.isEstimated ? ' (по прямой)' : ''}</div>` : ''}
          ${e.notes ? `<p class="story-card-notes">${escapeHtml(e.notes)}</p>` : ''}
          ${e.instagramUrl ? `<a class="ig-badge" href="${escapeAttr(safeUrl(e.instagramUrl))}" target="_blank" rel="noopener">${listIcon('insta') /* html-ok: свой значок */}Открыть в Instagram →</a>` : ''}
          ${e.mapLinkUrl ? `<a class="ig-badge" href="${escapeAttr(safeUrl(e.mapLinkUrl))}" target="_blank" rel="noopener">${listIcon('map') /* html-ok: свой значок */}Место на карте →</a>` : ''}
          ${e.docLinkUrl ? `<a class="ig-badge" href="${escapeAttr(safeUrl(e.docLinkUrl))}" target="_blank" rel="noopener">${listIcon('doc') /* html-ok: свой значок */}Документ →</a>` : ''}
        </div>
      </div>
    `;
  });
  feed.innerHTML = html;
  feed.scrollTop = 0;

  document.getElementById('storyModal').style.display = 'flex';
  ensureStoryMap();
  if (basemapMode === 'plain') storyUseOutline();
  else storyUseTiles();

  setTimeout(() => {
    // закрыли раньше, чем карта успела построиться: у скрытой карты нет размера
    if (document.getElementById('storyModal').style.display === 'none') return;
    try {
      storyMap.invalidateSize();
      const points = entries.map(getEntryRepresentativePoint).filter(Boolean);
      if (storyPathLayer) {
        storyMap.removeLayer(storyPathLayer);
        storyPathLayer = null;
      }
      if (storyMarkersLayer) {
        storyMap.removeLayer(storyMarkersLayer);
        storyMarkersLayer = null;
      }
      Object.values(storyRouteLayers).forEach(layer => storyMap.removeLayer(layer));
      storyRouteLayers = {};
      entries
        .filter(e => e.type === 'route')
        .forEach(e => {
          const coords = getEntryCoords(e);
          if (coords.length < 2) return;
          // цвета и рисунок — как на большой карте, с учётом темы (v3.20)
          storyRouteLayers[e.id] = L.polyline(entryDrawCoords(e), {
            color: pinCanvas(e.color),
            weight: isFlight(e) ? 2.6 : 3,
            opacity: 0.9,
            lineCap: 'round',
            dashArray: isFlight(e) ? FLIGHT_DASH : e.isEstimated ? STRAIGHT_DASH : null
          }).addTo(storyMap);
        });
      if (points.length) {
        const ink = tripPathInk();
        storyPathLayer = L.polyline(points, { color: ink, weight: 2, dashArray: '6,7', opacity: 0.8 }).addTo(storyMap);
        storyMarkersLayer = L.layerGroup(
          points.map(p => L.circleMarker(p, { radius: 5, color: themeInk('--pin-ring', '#2B3B2E'), weight: 1.5, fillColor: ink, fillOpacity: 1 }))
        ).addTo(storyMap);
        storyMap.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
      }
    } catch (err) {
      logError('карта истории', err);
    }
  }, 60);

  storyActive = null;
  storyPinnedAt = 0;
  storyPickActive();
}

// ---------- какая остановка активна (v3.26) ----------
// Активна карточка у линии чтения (src/lib/story-focus.js), а не «видная сильнее
// всех»: при равенстве та выбирала верхнюю, и когда все карточки видны целиком
// (компьютер, остановок мало), мини-карта навсегда оставалась у первой.
// Нажатие на карточку или фокус в ней (Tab) делает активной её.
let storyActive = null;
let storyPinnedAt = 0; // когда карточку выбрали нажатием: прокрутка от фокуса её не перебивает
let storyScrollFrame = 0;
function storyPickActive() {
  storyScrollFrame = 0;
  const feed = document.getElementById('storyFeed');
  if (!feed || document.getElementById('storyModal').style.display === 'none') return;
  const cards = [...feed.querySelectorAll('.story-card')];
  if (!cards.length) return;
  const box = feed.getBoundingClientRect();
  const y = storyReadingLine(feed.scrollTop, feed.scrollHeight - feed.clientHeight, feed.clientHeight);
  const i = nearestCard(
    cards.map(c => {
      const r = c.getBoundingClientRect();
      return { top: r.top - box.top, bottom: r.bottom - box.top };
    }),
    y
  );
  if (i >= 0) storyActivate(cards[i]);
}
function storyActivate(card) {
  if (!card || card === storyActive) return;
  if (storyActive) storyActive.classList.remove('active');
  storyActive = card;
  card.classList.add('active');
  // debounce: быстрая прокрутка через несколько карточек — перелёт только к той,
  // на которой остановились, а не несколько недолётов поверх друг друга
  clearTimeout(storyFlightTimer);
  storyFlightTimer = setTimeout(() => {
    if (!storyMap || storyActive !== card) return;
    const routeLayer = storyRouteLayers[card.dataset.entryId];
    if (routeLayer) {
      const bounds = routeLayer.getBounds();
      const dist = storyMap.getCenter().distanceTo(bounds.getCenter());
      const duration = Math.min(2.8, Math.max(1.1, dist / 350000)); // further away = more time for tiles to load
      storyGo(
        () => storyMap.flyToBounds(bounds, { padding: [50, 50], duration }),
        () => storyMap.fitBounds(bounds, { padding: [50, 50], animate: false })
      );
      return;
    }
    const lat = parseFloat(card.dataset.lat);
    const lng = parseFloat(card.dataset.lng);
    if (!isNaN(lat) && !isNaN(lng)) {
      const dist = storyMap.getCenter().distanceTo([lat, lng]);
      const duration = Math.min(2.8, Math.max(1.1, dist / 350000));
      // на контурах крупнее страны смотреть не на что — они грубые
      const z = storyOutline && storyMap.hasLayer(storyOutline) ? 6 : 10;
      storyGo(
        () => storyMap.flyTo([lat, lng], z, { duration }),
        () => storyMap.setView([lat, lng], z, { animate: false })
      );
    }
  }, 180);
}
(function setupStoryFeed() {
  const feed = document.getElementById('storyFeed');
  feed.addEventListener(
    'scroll',
    () => {
      // сразу после нажатия на карточку прокрутка (браузер подводит её к фокусу) выбор не меняет
      if (performance.now() - storyPinnedAt < 400) return;
      if (!storyScrollFrame) storyScrollFrame = requestAnimationFrame(storyPickActive);
    },
    { passive: true }
  );
  const pin = e => {
    const card = e.target.closest && e.target.closest('.story-card');
    if (!card || !feed.contains(card)) return;
    storyPinnedAt = performance.now();
    storyActivate(card);
  };
  feed.addEventListener('click', pin);
  feed.addEventListener('focusin', pin);
})();

function closeTripStory() {
  document.getElementById('storyModal').style.display = 'none';
  storyActive = null;
  clearTimeout(storyFlightTimer);
}

document.getElementById('closeStoryModal').addEventListener('click', closeTripStory);
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || document.getElementById('storyModal').style.display === 'none') return;
  e.stopImmediatePropagation(); // под «Историей» может быть страница поездки — она остаётся
  closeTripStory();
});

function clearTripCard() {
  const container = document.getElementById('tripCard');
  if (container) container.innerHTML = '';
  clearTripPath();
}

let tripPathLayer = null;

function getEntryRepresentativePoint(entry) {
  if (entry.type === 'city') return [entry.lat, entry.lng];
  if (entry.type === 'route') {
    const rc = getEntryCoords(entry);
    return rc[0] ? [rc[0][0], rc[0][1]] : null;
  }
  if (entry.type === 'country') {
    const geom = getCountryGeometry(entry.countryKey);
    if (!geom) return null;
    const ring = geom.type === 'Polygon' ? geom.coordinates[0] : geom.coordinates[0][0];
    let sumLat = 0,
      sumLng = 0;
    ring.forEach(c => {
      sumLat += c[1];
      sumLng += c[0];
    });
    return [sumLat / ring.length, sumLng / ring.length];
  }
  return null;
}

function clearTripPath() {
  if (tripPathLayer) {
    map.removeLayer(tripPathLayer);
    tripPathLayer = null;
  }
}

function focusTrip(tripName) {
  const tripEntries = orderTripEntries(allEntries.filter(e => e.trip === tripName));
  const tripLayers = tripEntries.filter(e => layers[e.id]).map(e => layers[e.id]);
  if (tripLayers.length === 0) return;
  const group = L.featureGroup(tripLayers);
  map.fitBounds(group.getBounds(), { padding: [50, 50] });

  clearTripPath();
  const points = tripEntries
    .filter(e => e.type !== 'country')
    .map(getEntryRepresentativePoint)
    .filter(Boolean);
  if (points.length >= 2) {
    tripPathLayer = L.polyline(points, { color: tripPathInk(), weight: 2, opacity: 0.75, dashArray: '6,7' }).addTo(map);
  }
}

function updateTripDatalist() {
  const dl = document.getElementById('tripDatalist');
  const trips = [...new Set(allEntries.map(e => e.trip).filter(Boolean))];
  dl.innerHTML = trips.map(t => `<option value="${escapeAttr(t)}"></option>`).join('');
}

function passesFilter(entry) {
  if (!activeLayerTypes.has(entry.type)) return false;
  if (activeYears.size > 0 && !activeYears.has(entry.year)) return false;
  if (activePurposes.size > 0 && !activePurposes.has(entry.purpose)) return false;
  // Раньше здесь стояла проверка вида `entry.company && ...`: запись без
  // значения проваливалась мимо фильтра и показывалась всегда. Получалось,
  // что «Июль» означало «июль и всё, у чего месяц неизвестен» — и это
  // расходилось с фильтрами года и цели, которые такие записи отбрасывают.
  if (activeCompanies.size > 0 && !activeCompanies.has(entry.company)) return false;
  if (activeCommunities.size > 0 && !activeCommunities.has(entry.community)) return false;
  if (activeSeasons.size > 0 && !activeSeasons.has(entry.season)) return false;
  if (activeMonths.size > 0 && !activeMonths.has(entry.month)) return false;
  // А вот у активности послабление осмысленно и остаётся: проверка ограничена
  // маршрутами, и фильтр «Бег» не должен прятать города — они другого типа.
  if (activeActivities.size > 0 && entry.type === 'route' && entry.activity && !activeActivities.has(entry.activity)) return false;
  if (activeStatuses.size > 0 && !activeStatuses.has(entry.status || 'visited')) return false;
  if (activeTrips.size > 0 && (!entry.trip || !activeTrips.has(entry.trip))) return false;
  if (searchQuery) {
    // Ищем ещё и по стране, и по названиям точек маршрута: без этого запрос
    // «Грузия» не находил грузинские города, а «Тбилиси» — маршрут, который
    // через него проходит, хотя в статистике городов такая точка учитывается.
    const parts = [entry.name, entry.trip, entry.notes];
    if (entry.countryKey) {
      parts.push(COUNTRY_RU[entry.countryKey] || entry.countryKey, entry.countryKey);
    }
    if (Array.isArray(entry.waypointNames)) parts.push(entry.waypointNames.join(' '));
    // перелёт находится по коду аэропорта и номеру рейса (SVO, SU 30)
    if (Array.isArray(entry.airports)) parts.push(entry.airports.join(' '));
    if (entry.flightNo) parts.push(entry.flightNo);
    if (Array.isArray(entry.waypointCountryKeys)) {
      entry.waypointCountryKeys.forEach(k => {
        if (k) parts.push(COUNTRY_RU[k] || k);
      });
    }
    const haystack = parts.filter(Boolean).join(' ').toLowerCase();
    if (!haystack.includes(searchQuery)) return false;
  }
  return true;
}

// Где живёт слой записи: города — в кластере, перелёты — в группе перелётов
// (её прячет переключатель в легенде, v3.28), остальное — прямо на карте.
// «Прошёл фильтры» для перелёта — лежит в группе, даже если сама группа скрыта.
function isEntryOnMap(entry, layer) {
  return entry.type === 'city' ? cityCluster.hasLayer(layer) : layer.__flight ? flightsLayer.hasLayer(layer) : map.hasLayer(layer);
}
function addEntryLayer(entry, layer) {
  if (entry.type === 'city') cityCluster.addLayer(layer);
  else if (layer.__flight) flightsLayer.addLayer(layer);
  else layer.addTo(map);
}
function removeEntryLayer(entry, layer) {
  if (entry.type === 'city') cityCluster.removeLayer(layer);
  else if (layer.__flight) flightsLayer.removeLayer(layer);
  else map.removeLayer(layer);
}

function applyFilters() {
  const T = perfStep('filters');
  // набор отметок меняется — пересчитать подписи
  try {
    scheduleMapLabels();
  } catch (e) {
    /* при первом запуске подписи ещё не объявлены — их нарисует свой запуск */
  }
  const visible = [];
  allEntries.forEach(entry => {
    const should = passesFilter(entry);
    if (should) visible.push(entry);
    const layer = layers[entry.id];
    if (!layer) return;
    const has = isEntryOnMap(entry, layer);
    if (should && !has) addEntryLayer(entry, layer);
    if (!should && has) removeEntryLayer(entry, layer);
  });
  T('слои');
  applyTimelineOpacity({ list: false });
  T('лента лет');
  listLimit = LIST_FIRST; // новый набор результатов показываем с первой порции
  tableLimit = LIST_PAGE;
  // список — то, что на карте: фильтры и лента лет (набор собран в applyTimelineOpacity)
  renderList();
  T('список');
  // при запуске статистика не видна сразу — досчитаем, когда браузер свободен
  // (без готового списка: к тому времени фильтры могли поменяться)
  if (booting) idleTask('статистика', () => updateFilteredStats());
  else updateFilteredStats(visible);
  T('статистика');
  // именно здесь, а не в rebuildAll: клики по чипам фильтров вызывают applyFilters(),
  // полная перерисовка при этом не запускается
  const resetBtn = document.getElementById('resetFiltersBtn');
  const filtering = !!anyFilterActive();
  // место под кнопку занято всегда (v3.19): её появление больше не сдвигает сетку годов
  if (resetBtn) resetBtn.style.visibility = filtering ? '' : 'hidden';
  // счётчик «Показано … из …» — по тому, что на карте: фильтры и лента лет (v3.30);
  // его обновляет перебор applyTimelineOpacity выше (updateFilterCount)
  updateMnavBadge();
  renderFilterBars(visible.length);
  T('прочее');
  T.end();
}
