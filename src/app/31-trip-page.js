// ---------- страница поездки ----------
// Заметки и фотографии привязаны к отдельным записям, а не к поездке целиком —
// поэтому переплетение текста, фото и маршрута получается само: каждая
// остановка работает как глава. Страница осмысленна и без заметок: у любой
// поездки есть порядок городов, страны и цифры.
let tripPageName = null;

// Адрес страницы поездки (v3.36): #trip=<название> — тот же вид ссылки, что у фильтра
// по поездке (11-chips-trips.js). Шаг истории окна несёт этот адрес и пометку
// { tripPage }, поэтому «Назад» возвращает прежний адрес, а «Вперёд» — страницу.
const tripPageHash = name => '#trip=' + encodeURIComponent(name);
function openTripPage(tripName) {
  tripPageName = tripName;
  renderTripPage();
  const modal = document.getElementById('tripPageModal');
  if (dialogShown(modal)) {
    // страница уже открыта (другая поездка по ссылке) — тот же шаг, новый адрес
    try {
      history.replaceState(Object.assign({}, history.state, { tripPage: tripName }), '', tripPageHash(tripName));
    } catch (e) {
      /* адрес не обновился — не страшно */
    }
  } else histStepExtra = { url: tripPageHash(tripName), state: { tripPage: tripName } };
  modal.style.display = 'flex';
}
// «Переслать» (v3.47) — только в версии для друзей: у получателя откроется та же
// карта. Ссылка на основную открыла бы его собственную пустую.
async function shareTripPage(tripName) {
  const url = window.location.origin + window.location.pathname + tripPageHash(tripName);
  if (navigator.share) {
    try {
      await navigator.share({ title: tripName, url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return; // человек сам закрыл системное окно
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('Ссылка скопирована');
  } catch (e) {
    showShareLink(url);
  }
}
// Ни окна «Поделиться», ни копирования — ссылку показываем, чтобы скопировать руками
function showShareLink(url) {
  const actions = document.querySelector('#tripPageBody .tp-actions');
  if (!actions) return;
  let input = actions.querySelector('.tp-share-link input');
  if (!input) {
    const label = document.createElement('label');
    label.className = 'tp-share-link';
    label.textContent = 'Скопируйте ссылку';
    input = document.createElement('input');
    input.type = 'text';
    input.readOnly = true;
    label.appendChild(input);
    actions.appendChild(label);
  }
  input.value = url;
  input.focus();
  input.select();
}
// Ссылка на поездку при запуске (после applyTripFromUrl, которая ставит фильтр): открыть
// её страницу. Обновление страницы (F5) страницу не открывает — иначе активный фильтр
// по поездке «выскакивал» бы окном при каждой перезагрузке. Неизвестное название —
// убираем лишнее из адреса и говорим, что такой поездки нет (v3.51).
function openTripPageFromUrl() {
  const hash = window.location.hash;
  if (!hash.startsWith('#trip=')) return;
  let name = '';
  try {
    name = decodeURIComponent(hash.slice(6));
  } catch (e) {
    /* битый адрес — как неизвестное название */
  }
  if (!name || !allEntries.some(e => e.trip === name)) {
    history.replaceState(history.state, '', window.location.pathname + window.location.search);
    showTripMissing();
    return;
  }
  const nav = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
  if (nav && nav.type === 'reload') return;
  openTripPage(name);
}
// Ссылка устарела (поездку переименовали или убрали): сообщение с кнопкой «Все поездки».
// Держится, пока не закроют, — 2,6 с обычного сообщения мало, чтобы нажать.
function showTripMissing() {
  const box = document.getElementById('tripMissing');
  box.hidden = false;
}
(function setupTripMissing() {
  const box = document.getElementById('tripMissing');
  if (!box) return;
  document.getElementById('tripMissingAll').addEventListener('click', () => {
    box.hidden = true;
    if (mnavOn()) mnavShow('trips');
    else sideTabShow('trips', { remember: false });
  });
  document.getElementById('tripMissingClose').addEventListener('click', () => {
    box.hidden = true;
  });
})();
// «Вперёд» в браузере вернулся на запись со страницей поездки, а окно закрыто —
// открываем его снова. Слушатель стоит раньше учёта шагов (32a-dialogs.js) и гасит
// событие для него: шаг у записи уже есть. «Назад» закрывает окно учёт шагов сам.
window.addEventListener('popstate', e => {
  const name = e.state && e.state.tripPage;
  if (!name || histSteps.inFlight) return;
  const modal = document.getElementById('tripPageModal');
  if (!modal || dialogShown(modal) || !allEntries.some(x => x.trip === name)) return;
  e.stopImmediatePropagation();
  histSteps.adopt = true;
  openTripPage(name);
});

// ---------- мини-карты маршрутов на странице поездки ----------
// Раньше маршрут рисовался схемой поверх грубого контура страны — «кракозябра».
// Теперь это настоящая маленькая карта: с сетью — рельеф и подписи OpenTopoMap,
// без сети — подробные границы из borders/ и подписи остановок. Схема остаётся,
// пока карта не загрузилась, и как запасной вариант.
let tripMiniMaps = [];
let tripMiniObserver = null;
function destroyTripMiniMaps() {
  tripMiniMaps.forEach(m => {
    try {
      m.remove();
    } catch (e) {
      /* карта уже удалена вместе со страницей */
    }
  });
  tripMiniMaps = [];
  if (tripMiniObserver) {
    tripMiniObserver.disconnect();
    tripMiniObserver = null;
  }
}
function borderDetailAsync(tier, dk, timeoutMs) {
  return new Promise(resolve => {
    const t0 = Date.now();
    const tick = () => {
      const got = borderLatLngs(tier, dk);
      if (got && got[1] === tier) return resolve(got[0]);
      if (Date.now() - t0 > (timeoutMs || 6000)) return resolve(got ? got[0] : null);
      setTimeout(tick, 150);
    };
    tick();
  });
}
function tripMiniOnline() {
  return SERVED_OVER_HTTP && navigator.onLine !== false && !tileFallbackDone;
}
function buildTripMiniMap(holder, entry, tripCities) {
  const coords = entryDrawCoords(entry);
  const flat = getEntryCoords(entry);
  if (!flat || flat.length < 2) return;
  const el = document.createElement('div');
  el.className = 'tp-mini-map';
  holder.appendChild(el);
  const m = L.map(el, {
    zoomControl: false,
    attributionControl: true,
    dragging: false,
    touchZoom: false,
    scrollWheelZoom: false,
    doubleClickZoom: false,
    boxZoom: false,
    keyboard: false,
    tap: false,
    zoomSnap: 0.25,
    fadeAnimation: false
  });
  m.attributionControl.setPrefix(false);
  tripMiniMaps.push(m);
  const bounds = L.latLngBounds(flat.map(c => [c[0], c[1]]));
  const color = entry.color || DEFAULT_COLOR.route;
  // подложка. Контуры суши (v3.36) лежат в своём слое под плитками: пока плитки грузятся,
  // трек стоит на суше, а не на голой бирюзе (как мини-карта «Истории», v3.25); готовые
  // плитки закрывают контуры сами. Рисуем только страны рядом с кадром — карт на странице много.
  const landView = bounds.pad(0.5);
  let landDrawn = false;
  const addLand = () => {
    if (landDrawn) return;
    landDrawn = true;
    m.createPane('tpLand').style.zIndex = 150;
    const base = L.geoJSON(COUNTRIES_GEOJSON, {
      pane: 'tpLand',
      filter: f => {
        const k = f.properties && f.properties.name;
        const b = k && borderBBox('c:' + k);
        return !b || b.intersects(landView);
      },
      style: { color: '#B8A98A', weight: 0.8, fillColor: '#EFE7D2', fillOpacity: 1 },
      interactive: false
    }).addTo(m);
    // подробные границы стран в кадре
    const tier = 'f';
    base.eachLayer(l => {
      const k = l.feature && l.feature.properties && l.feature.properties.name;
      if (!k) return;
      borderDetailAsync(tier, 'c:' + k).then(ll => {
        if (ll && m._loaded) l.setLatLngs(ll);
      });
    });
  };
  const usePlain = () => {
    holder.classList.add('plain');
    addLand();
  };
  if (tripMiniOnline()) {
    addLand();
    let ok = 0,
      bad = 0,
      switched = false;
    const tiles = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
      maxZoom: 17,
      referrerPolicy: TILE_REFERRER,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OSM</a>, <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a>'
    }).addTo(m);
    tiles.on('tileload', () => {
      ok++;
    });
    tiles.on('tileerror', () => {
      bad++;
      if (!ok && bad >= 3 && !switched) {
        switched = true;
        m.removeLayer(tiles);
        usePlain();
      }
    });
  } else usePlain();
  // линия маршрута с подложкой-обводкой, чтобы читалась на рельефе
  L.polyline(coords, { color: '#F6F0DE', weight: 6, opacity: 0.85, interactive: false }).addTo(m);
  L.polyline(coords, { color, weight: 3, opacity: 0.95, interactive: false, dashArray: entry.isEstimated ? '7,5' : null }).addTo(m);
  const first = flat[0],
    last = flat[flat.length - 1];
  L.circleMarker(first, { radius: 4.5, color: '#F6F0DE', weight: 2, fillColor: color, fillOpacity: 1, interactive: false }).addTo(m);
  L.circleMarker(last, { radius: 4.5, color, weight: 2.5, fillColor: '#F6F0DE', fillOpacity: 1, interactive: false }).addTo(m);
  // подписи: остановки маршрута и города этой поездки, попавшие в кадр
  const labels = [];
  const seen = new Set();
  const addLabel = (lat, lng, name) => {
    if (!name || !isFinite(lat) || !isFinite(lng)) return;
    const key = name.trim().toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    labels.push([lat, lng, name.trim()]);
  };
  if (Array.isArray(entry.waypointCoords)) entry.waypointCoords.forEach((c, i) => c && addLabel(c[0], c[1], (entry.waypointNames || [])[i]));
  const view = bounds.pad(0.15);
  (tripCities || []).forEach(c => {
    if (view.contains([c.lat, c.lng])) addLabel(c.lat, c.lng, c.name);
  });
  m.fitBounds(bounds, { padding: [18, 18], maxZoom: 13 });
  // без тайлов подписей нет — подскажем ближайшие населённые пункты из справочника
  if (holder.classList.contains('plain')) {
    const vb = m.getBounds();
    getWorldCities()
      .filter(c => vb.contains([c.lat, c.lng]))
      .sort((a, b) => b.pop - a.pop)
      .slice(0, 4)
      .forEach(c => addLabel(c.lat, c.lng, c.name));
  }
  const names = entry.waypointNames || [];
  const ends = new Set([names[0], names[names.length - 1]].filter(Boolean).map(n => n.trim().toLowerCase()));
  placeTripMiniLabels(m, labels, ends);
  // шкала Leaflet подписывает «km» и «m» по-английски — ставим «км» и «м» (v3.35)
  const scaleCtl = L.control.scale({ metric: true, imperial: false, position: 'bottomleft', maxWidth: 80 });
  const scaleUpdate = scaleCtl._updateScale;
  scaleCtl._updateScale = function (scale, text, ratio) {
    scaleUpdate.call(this, scale, String(text).replace(/ km$/, ' км').replace(/ m$/, ' м'), ratio);
  };
  scaleCtl.addTo(m);
  holder.classList.add('has-map');
  // нажатие — показать маршрут на большой карте
  holder.addEventListener('click', () => {
    document.getElementById('tripPageModal').style.display = 'none';
    destroyTripMiniMaps();
    focusEntry(entry);
  });
}
// Подписи точек (v3.43): сначала начало и конец маршрута, потом остальные; та, что
// легла бы на уже поставленную или вылезла за карту, пробует другую сторону точки и
// без места не ставится (сама точка остаётся). Начало и конец подписаны всегда.
function placeTripMiniLabels(m, labels, ends) {
  const W = m.getSize().x;
  const frame = m.getContainer().getBoundingClientRect();
  const placed = [];
  const hits = r => placed.some(p => r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top);
  const inside = r => r.left >= frame.left && r.right <= frame.right && r.top >= frame.top && r.bottom <= frame.bottom;
  const isEnd = l => ends.has(l[2].toLowerCase());
  [...labels.filter(isEnd), ...labels.filter(l => !isEnd(l))].forEach(label => {
    const [lat, lng, name] = label;
    const mk = L.circleMarker([lat, lng], { radius: 3.2, color: '#2B3B2E', weight: 1.2, fillColor: '#F6F0DE', fillOpacity: 1, interactive: false }).addTo(m);
    // у правого края подпись — слева от точки, чтобы не обрезалась
    const right = m.latLngToContainerPoint([lat, lng]).x > W * 0.62;
    const sides = right ? ['left', 'right', 'top', 'bottom'] : ['right', 'left', 'top', 'bottom'];
    const bind = side => {
      const offset = { left: [-5, 0], right: [5, 0], top: [0, -5], bottom: [0, 5] }[side];
      mk.unbindTooltip().bindTooltip(escapeHtml(name), { permanent: true, direction: side, offset, className: 'tp-map-label' });
      return mk.getTooltip().getElement().getBoundingClientRect();
    };
    for (const side of sides) {
      const r = bind(side);
      if (!hits(r) && inside(r)) {
        placed.push(r);
        return;
      }
    }
    if (isEnd(label)) placed.push(bind(sides[0]));
    else mk.unbindTooltip();
  });
}

function setupTripMiniMaps(body, tripEntries) {
  const tripCities = tripEntries.filter(e => e.type === 'city' && isFinite(e.lat) && isFinite(e.lng));
  const holders = [...body.querySelectorAll('[data-route-map]')];
  if (!holders.length) return;
  const start = holder => {
    if (holder.__built) return;
    holder.__built = true;
    const entry = allEntries.find(e => e.id === holder.dataset.routeMap);
    if (entry)
      try {
        buildTripMiniMap(holder, entry, tripCities);
      } catch (err) {
        logError('мини-карта поездки', err);
      }
  };
  // карты создаём, только когда блок доходит до экрана: в длинной поездке их десятки
  if ('IntersectionObserver' in window) {
    tripMiniObserver = new IntersectionObserver(
      items =>
        items.forEach(it => {
          if (it.isIntersecting) {
            tripMiniObserver.unobserve(it.target);
            start(it.target);
          }
        }),
      { rootMargin: '200px 0px' }
    );
    holders.forEach(h => tripMiniObserver.observe(h));
  } else holders.forEach(start);
}

// Сводка поездки (v3.27): одно ведущее число — как в блоках «Статистики», Playfair
// курсивом 40 px с подписью рядом, — остальное машинописной строкой под ним.
// Раньше было 5–6 одинаковых плиток «число + подпись», типовой вид приложения.
// stats — пары [число, подпись] по важности: первая (дни, иначе города…) — ведущая.
function tripStatsHtml(stats) {
  if (!stats.length) return '';
  const [lead, ...rest] = stats;
  const facts = rest.map(([v, l]) => `<b>${v /* html-ok: число */}</b> ${l /* html-ok: наша подпись */}`);
  return `<div class="tp-stats">
      <div class="tp-lead"><b>${lead[0] /* html-ok: числа и подписи сводки поездки */}</b><span>${lead[1] /* html-ok: числа и подписи сводки поездки */}</span></div>
      ${facts.length ? `<div class="tp-facts">${metaFragmentsHtml(facts) /* html-ok: числа и наши подписи */}</div>` : ''}
    </div>`;
}

function renderTripPage() {
  destroyTripMiniMaps();
  const tripName = tripPageName;
  const body = document.getElementById('tripPageBody');
  document.getElementById('tripPageTitle').textContent = tripName || 'Поездка';
  if (!tripName) {
    body.innerHTML = '';
    return;
  }

  const s = computeTripSummary(tripName);
  if (s.entries.length === 0) {
    body.innerHTML = `<div class="hint u-pad20">Записи этой поездки не найдены.</div>`;
    return;
  }
  const meta = tripMeta[tripName] || {};
  const yearsLabel = s.years.length > 1 ? `${s.years[0]}–${s.years[s.years.length - 1]}` : `${s.years[0] || ''}`;

  // период по месяцам, если они указаны
  const withMonth = s.entries.filter(e => e.month).sort((a, b) => a.year - b.year || a.month - b.month);
  let period = yearsLabel;
  if (withMonth.length) {
    const f = withMonth[0],
      l = withMonth[withMonth.length - 1];
    period =
      f.year === l.year && f.month === l.month ? `${monthLabel(f.month)} ${f.year}` : `${monthLabel(f.month)} ${f.year} — ${monthLabel(l.month)} ${l.year}`;
  }

  // страны поездки с флагами — те же, что в числе «N стран» ниже (v3.24): страны
  // всех её мест, без стран пересадок (Доха по пути) — computeTripSummary
  const allKeys = [...s.countryKeys];
  const flags = allKeys.map(k => `${countryFlag(k) || ''}\u00a0${escapeHtml(COUNTRY_RU[k] || k)}`).join(' · ');

  const photos = [];
  s.entries.forEach(e =>
    (e.photos || []).forEach(p => {
      if (p && !photos.includes(p)) photos.push(p);
    })
  );
  const coverCandidate = meta.coverPhoto && photos.includes(meta.coverPhoto) ? meta.coverPhoto : photos.find(p => !photoLinkProblem(p));

  // точные даты, если они есть хотя бы у части записей, — точнее месяцев
  const span = dateSpan(s.entries);
  if (span) period = formatDateRange(span.from, span.to);
  const stats = [];
  if (span && span.days > 1) stats.push([span.days, daysWord(span.days)]);
  if (s.cities > 0) stats.push([s.cities, countWord(s.cities, 'city')]);
  if (s.countries > 0) stats.push([s.countries, countWord(s.countries, 'country')]);
  if (s.routesCount > 0) stats.push([s.routesCount, countWord(s.routesCount, 'route')]);
  if (s.totalKm > 0) stats.push([s.totalKm.toFixed(0), 'км']);
  // перелёты — отдельно, с пройденными не складываются
  if (s.flightsCount > 0) stats.push([Math.round(s.flightKm).toLocaleString('ru-RU'), `км в воздухе · ${s.flightsCount} ${flightsWord(s.flightsCount)}`]);
  if (s.totalElevation > 0) stats.push([Math.round(s.totalElevation).toLocaleString('ru-RU'), 'м набора']);
  if (photos.length) stats.push([photos.length, 'фото']);

  // остановки по датам — страны исключаем, они не точки маршрута
  const stops = orderStopsByDate(s.entries.filter(e => e.type !== 'country'));

  const stopsHtml = stops
    .map((e, i) => {
      const flag = e.countryKey ? countryFlag(e.countryKey) : '';
      // Обложка поездки берётся из первой пригодной фотографии, и она же
      // показывалась у своей остановки — один снимок дважды на экране.
      // У остановки берём следующий по списку, если первый ушёл в обложку.
      const usable = (e.photos || []).filter(p => p && !photoLinkProblem(p));
      const photo = usable.find(p => p !== coverCandidate) || (usable[0] === coverCandidate ? null : usable[0]);
      const note = (e.notes || '').trim();
      const metaBits = [
        e.type === 'route' ? activityLabel(e.activity) || 'маршрут' : null,
        e.type === 'route' && e.distanceKm ? formatKm(e.distanceKm) : null,
        whenLabel(e) || null,
        e.countryKey ? COUNTRY_RU[e.countryKey] || e.countryKey : null
      ]
        .filter(Boolean)
        .join(' · ');
      return `<div class="tp-stop">
      <div class="tp-stop-num">${i + 1}</div>
      <div class="tp-stop-body">
        <button type="button" class="tp-stop-name" data-tp-focus="${escapeAttr(e.id)}">${flag ? flag + '\u00a0' : ''}${escapeHtml(e.name)}</button>
        ${metaBits ? `<div class="tp-stop-meta">${escapeHtml(metaBits)}</div>` : ''}
        ${
          e.type === 'route' && Array.isArray(e.waypointNames) && e.waypointNames.length
            ? `<div class="tp-stop-via">${e.waypointNames.map(n => escapeHtml(cleanPlaceName(n))).join(' → ')}</div>`
            : ''
        }
        ${e.type === 'route' ? `<div class="tp-stop-spark"><div class="tp-route-map" data-route-map="${escapeAttr(e.id)}" title="Показать на большой карте">${buildRouteSparkSvg(e, 300, 110)}</div>${buildElevationSvg(e, 300, 46)}</div>` : ''}
        ${photo ? `<img class="tp-stop-photo" src="${escapeAttr(safeUrl(photo))}" alt="" loading="lazy" data-photo>` : ''}
        ${
          note
            ? READ_ONLY
              ? `<div class="tp-stop-note">${escapeHtml(note)}</div>`
              : `<button type="button" class="tp-stop-note u-cur-text" data-tp-edit="${escapeAttr(e.id)}" title="Нажмите, чтобы изменить">${escapeHtml(note)}</button>`
            : READ_ONLY
              ? ''
              : `<button type="button" class="tp-add-note" data-tp-note="${escapeAttr(e.id)}" aria-label="Добавить заметку к «${escapeAttr(e.name || '')}»">+ заметка</button>`
        }
      </div>
    </div>`;
    })
    .join('');

  body.innerHTML = `
    ${coverCandidate ? `<div class="tp-hero"><img class="tp-cover" src="${escapeAttr(safeUrl(coverCandidate))}" alt="" data-photo></div>` : ''}
    <div class="tp-head">
      <div class="tp-period">${escapeHtml(period)}</div>
      ${flags ? `<div class="tp-flags">${flags}</div>` : ''}
      <div class="tp-actions">
        <button type="button" class="tp-act-btn" data-tp-show>Показать на карте</button>
        <button type="button" class="tp-act-btn" data-tp-story>${uiIcon('book')} История</button>
        ${READ_ONLY ? `<button type="button" class="tp-act-btn" data-tp-share>${uiIcon('share')} Переслать</button>` : ''}
      </div>
      ${stops.length ? `<button type="button" class="cancel-edit tp-tour-btn" data-tour-trip="${escapeAttr(tripName)}">${uiIcon('globe')} Облёт на глобусе</button>` : ''}
    </div>
    ${meta.narrative ? `<div class="tp-intro">${escapeHtml(meta.narrative)}</div>` : ''}
    ${tripStatsHtml(stats)}
    ${s.cities > distinctCityKeys(getAllCityVisits(s.entries.filter(e => e.type === 'city' && e.status !== 'wishlist'))).size ? '<p class="tp-count-note">Города — вместе с точками на маршрутах.</p>' : ''}
    ${stops.length ? `<div class="tp-section">Маршрут · ${stops.length} ${stops.length === 1 ? 'остановка' : stops.length < 5 ? 'остановки' : 'остановок'}${s.entries.length > stops.length ? ' · отметки стран не в счёт' : ''}</div>${stopsHtml}` : ''}
  `;

  // «Показать на карте» — выбрать поездку фильтром; «История» — слайды (v3.19: вход из «Поездок»)
  body.querySelector('[data-tp-show]').addEventListener('click', () => showTripOnMap(tripName));
  // «История» ложится поверх страницы (v3.47): закрыли — та же страница с той же прокруткой
  body.querySelector('[data-tp-story]').addEventListener('click', () => openTripStory(tripName));
  const share = body.querySelector('[data-tp-share]');
  if (share) share.addEventListener('click', () => shareTripPage(tripName));
  // клик по названию — показать точку на карте
  body.querySelectorAll('[data-tp-focus]').forEach(el => {
    el.addEventListener('click', () => {
      const entry = allEntries.find(e => e.id === el.dataset.tpFocus);
      if (!entry) return;
      document.getElementById('tripPageModal').style.display = 'none';
      focusEntry(entry);
    });
  });
  // Заметки — топливо этой страницы, поэтому пишем их прямо здесь, не уходя
  // в форму: иначе на каждую остановку приходится открывать запись, править и
  // возвращаться, и до конца поездки обычно не доходишь.
  body.querySelectorAll('[data-tp-note]').forEach(btn => {
    btn.addEventListener('click', () => openInlineNote(btn.dataset.tpNote, btn));
  });
  body.querySelectorAll('[data-tp-edit]').forEach(el => {
    el.addEventListener('click', () => openInlineNote(el.dataset.tpEdit, el));
  });
  setupTripMiniMaps(
    body,
    allEntries.filter(e => e.trip === tripName)
  );
}

function openInlineNote(entryId, anchorEl, onDone) {
  const entry = allEntries.find(e => e.id === entryId);
  if (!entry || READ_ONLY) return;
  // редактор зовут и со страницы поездки, и из дневника — перерисовывать нужно
  // тот раздел, из которого пришли
  // клавиатура: после перерисовки страницы фокус возвращается на ту же заметку (v3.49)
  const refresh =
    onDone ||
    (() => {
      renderTripPage();
      const id = CSS.escape(entryId);
      const back = document.querySelector(`#tripPageModal [data-tp-edit="${id}"], #tripPageModal [data-tp-note="${id}"]`);
      if (back) back.focus({ preventScroll: true });
    });
  const box = document.createElement('div');
  box.className = 'tp-note-edit';
  box.innerHTML = `
    <textarea placeholder="Что запомнилось в этом месте…">${escapeHtml(entry.notes || '')}</textarea>
    <div class="tp-note-actions">
      <button data-act="save">Сохранить</button>
      <button data-act="cancel">Отмена</button>
    </div>`;
  anchorEl.replaceWith(box);
  const ta = box.querySelector('textarea');
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);

  const close = () => refresh();
  box.querySelector('[data-act="cancel"]').addEventListener('click', close);
  box.querySelector('[data-act="save"]').addEventListener('click', async () => {
    const val = ta.value.trim();
    if (val === (entry.notes || '').trim()) {
      close();
      return;
    }
    recordBulkAction('заметку', [entry], ['notes'], []);
    entry.notes = val;
    const saved = await saveData();
    rebuildAll();
    refresh();
    if (saved) showUndoToast(val ? 'Заметка сохранена' : 'Заметка удалена');
  });
  // Ctrl+Enter — быстрое сохранение, чтобы не тянуться к кнопке
  ta.addEventListener('keydown', ev => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') box.querySelector('[data-act="save"]').click();
    if (ev.key === 'Escape') {
      // только отменить правку: общий Esc (32-compare.js) закрыл бы всю страницу
      ev.stopPropagation();
      close();
    }
  });
}

document.getElementById('closeTripPageModal').addEventListener('click', () => {
  document.getElementById('tripPageModal').style.display = 'none';
  destroyTripMiniMaps();
});
document.getElementById('tripPageModal').addEventListener('click', e => {
  if (e.target.id === 'tripPageModal') document.getElementById('tripPageModal').style.display = 'none';
});

function renderChangelog() {
  const list = readChangelog();
  document.getElementById('changelogSummary').textContent = list.length
    ? `Событий: ${list.length}${list.length >= CHANGELOG_MAX ? ` (хранятся последние ${CHANGELOG_MAX})` : ''}`
    : 'Журнал пуст';
  const body = document.getElementById('changelogBody');
  if (list.length === 0) {
    body.innerHTML = `<div class="hint">Здесь появятся добавления, правки и удаления записей. Журнал ведётся с момента обновления приложения.</div>`;
    return;
  }
  const actRu = { add: 'добавлено', edit: 'изменено', del: 'удалено' };
  const typeRu = { country: 'страна', city: 'город', route: 'маршрут' };
  let html = '',
    lastDay = null;
  list.forEach(ev => {
    const dt = new Date(ev.at);
    const day = dt.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
    if (day !== lastDay) {
      lastDay = day;
      html += `<div class="cl-day">${escapeHtml(day)}</div>`;
    }
    const fields = (ev.fields || []).map(f => LOG_FIELD_RU[f] || f).join(', ');
    html += `<div class="cl-row">
      <span class="cl-act ${escapeAttr(ev.act)}">${escapeHtml(actRu[ev.act] || ev.act)}</span>
      <span class="cl-name">${escapeHtml(ev.name || '—')}
        <em>${escapeHtml(typeRu[ev.type] || ev.type || '')}${fields ? ' · ' + escapeHtml(fields) : ''}</em>
      </span>
      <span class="cl-time">${dt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</span>
    </div>`;
  });
  body.innerHTML = html;
}

document.getElementById('openChangelogBtn').addEventListener('click', () => {
  renderChangelog();
  document.getElementById('changelogModal').style.display = 'flex';
});
document.getElementById('closeChangelogModal').addEventListener('click', () => {
  document.getElementById('changelogModal').style.display = 'none';
});
document.getElementById('changelogModal').addEventListener('click', e => {
  if (e.target.id === 'changelogModal') document.getElementById('changelogModal').style.display = 'none';
});
