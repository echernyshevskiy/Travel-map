// сбрасывает все фильтры разом — иначе при 4-5 накликанных фильтрах их
// приходится снимать по одному, в разных группах чипов
function anyFilterActive() {
  return (
    activeYears.size ||
    activeMonths.size ||
    activePurposes.size ||
    activeCompanies.size ||
    activeCommunities.size ||
    activeSeasons.size ||
    activeActivities.size ||
    activeStatuses.size ||
    activeTrips.size ||
    activeLayerTypes.size !== 3 ||
    (searchQuery && searchQuery.trim())
  );
}

function resetAllFilters() {
  [activeYears, activeMonths, activePurposes, activeCompanies, activeCommunities, activeSeasons, activeActivities, activeStatuses, activeTrips].forEach(s =>
    s.clear()
  );
  activeLayerTypes = new Set(['country', 'city', 'route']);
  searchQuery = '';
  const gs = document.getElementById('globalSearch');
  if (gs) gs.value = '';
  const ts = document.getElementById('tableSearchInput');
  if (ts) ts.value = '';
  const cs = document.getElementById('clearSearchBtn');
  if (cs) cs.style.display = 'none';
  clearTripCard();
  updateTripUrlHash();
  rebuildAll();
}

// Список рисуется порциями (B8): сначала LIST_FIRST строк, остальные —
// по LIST_PAGE, когда до конца списка остаётся меньше экрана (и по кнопке
// «Показать ещё» — с клавиатуры). Новая порция дописывается в конец, а не
// перерисовывает весь список. Строки вне экрана браузер не раскладывает
// (content-visibility в стилях).
const LIST_FIRST = 40;
const LIST_PAGE = 100;
let listLimit = LIST_FIRST;
// текущий отсортированный набор и сколько из него уже нарисовано
let listVisible = [];
let listShown = 0;
let listLastYear = null;
let listYearCounts = new Map();
let listMoreObserver = null;
let listGhostIds = new Set();
let listNowYear = new Date().getFullYear();

function entryGhostRowHtml(entry) {
  // высота — как у удалённой строки, до пикселя: ниже ничего не сдвигается
  const h = lastAction && lastAction.rowHeight;
  const size = h ? ` style="height:${Math.round(h)}px;"` : '';
  return `<div class="entry-row entry-ghost" data-ghost-id="${escapeAttr(entry.id)}"${size}>
    <div class="dot ${entry.type}" style="background:${pinPaint(entry.color)};"></div>
    <div class="entry-main">
      <div class="entry-name">${escapeHtml(entry.name)}</div>
      <div class="entry-meta">удалено</div>
    </div>
    <button type="button" class="ghost-restore" data-act="restore" aria-label="Вернуть «${escapeAttr(entry.name)}»">Вернуть</button>
  </div>`;
}

// Значки ссылок в строке (v3.25): линейные, тем же пером, что пункты «Ещё», ржавыми
// чернилами — вместо цветных эмодзи 🖼 📷 🗺️ 📄 🔒, которые светились третьим
// ярким акцентом. Рисуются в коде, никаких внешних картинок.
const LIST_ICONS = {
  photo: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="9" r="1.3"/>',
  insta: '<rect x="3.5" y="7" width="17" height="13" rx="1.5"/><path d="M8.5 7l1.5-2.5h4L15.5 7"/><circle cx="12" cy="13.5" r="3.3"/>',
  map: '<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>',
  doc: '<path d="M6 3h8.5L18 6.5V21H6z"/><path d="M14.5 3v3.5H18M9 11.5h6M9 15h6"/>',
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="1.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>'
};
function listIcon(name) {
  return `<svg class="row-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${LIST_ICONS[name] /* html-ok: свои значки из кода */}</svg>`;
}

// Строка под названием (v3.25): каждый кусок («дек 2012», «Туризм», название
// поездки) неразрывен вместе со своей «·» спереди — перенос только между кусками,
// точка не повисает в конце строки, значение не рвётся посередине.
function metaFragmentsHtml(parts) {
  return metaParts(parts)
    .map(
      (p, i) =>
        `<span class="mf">${i ? '<span class="mf-sep" aria-hidden="true">·</span> ' : ''}${p /* html-ok: части экранированы в entryRowHtml или наши подписи */}</span>`
    )
    .join(' ');
}

function entryRowHtml(entry) {
  if (listGhostIds.has(entry.id)) return entryGhostRowHtml(entry);
  const extras = [
    seasonLabel(entry.season),
    companyLabel(entry.company),
    communityHtml(entry.community),
    entry.type === 'route' ? activityLabel(entry.activity) : null
  ].filter(Boolean);
  // только заполненные поля, без «—» на месте пустых (v3.21)
  const meta = metaFragmentsHtml([
    escapeHtml(whenLabel(entry)),
    purposeLabel(entry.purpose),
    entry.type === 'route' ? `${formatKm(entry.distanceKm)}${entry.isEstimated ? ' (по прямой)' : ''}` : null,
    entry.type === 'route' && entry.elevationGain !== null && entry.elevationGain !== undefined ? `+${Math.round(entry.elevationGain)}м` : null,
    ...extras,
    entry.trip ? escapeHtml(entry.trip) : null,
    entry.status === 'wishlist' ? 'план' : null,
    entry.hidden && !READ_ONLY ? `<span class="mf-lock" role="img" aria-label="скрыта от друзей" title="Скрыта от друзей">${listIcon('lock')}</span>` : null
  ]);
  const heart = entry.type === 'city' ? entry.favorite : null;
  // название записи в подписях кнопок: диктор говорит «Удалить «Тбилиси»», а не просто «Удалить» (v3.18)
  const nm = '«' + escapeAttr(entry.name || '') + '»';
  const photoN = entry.photos && entry.photos.length;
  const acts = [
    !READ_ONLY && heart !== null
      ? `<button title="${heart ? 'Убрать из любимых' : 'В любимые'}" aria-label="${heart ? 'Убрать из любимых' : 'В любимые'} ${nm}" data-act="fav" style="color:${heart ? 'var(--heart)' : 'var(--text-dim)'};">${heart ? '❤' : '♡'}</button>`
      : '',
    !READ_ONLY && entry.status === 'wishlist'
      ? `<button style="color:var(--amber);" title="Отметить как посещённое" aria-label="Отметить ${nm} как посещённое" data-act="visit">✓</button>`
      : '',
    photoN
      ? `<a class="row-link" href="${escapeAttr(safeUrl(entry.photos[0]))}" target="_blank" rel="noopener" title="Фото${photoN > 1 ? ' (' + photoN + ')' : ''}" aria-label="Открыть фото ${nm}">${listIcon('photo')}</a>`
      : '',
    entry.instagramUrl
      ? `<a class="row-link" href="${escapeAttr(safeUrl(entry.instagramUrl))}" target="_blank" rel="noopener" title="Instagram" aria-label="Instagram ${nm}">${listIcon('insta')}</a>`
      : '',
    entry.mapLinkUrl
      ? `<a class="row-link" href="${escapeAttr(safeUrl(entry.mapLinkUrl))}" target="_blank" rel="noopener" title="Место на карте" aria-label="Место на карте ${nm}">${listIcon('map')}</a>`
      : '',
    entry.docLinkUrl
      ? `<a class="row-link" href="${escapeAttr(safeUrl(entry.docLinkUrl))}" target="_blank" rel="noopener" title="Документ" aria-label="Документ ${nm}">${listIcon('doc')}</a>`
      : '',
    READ_ONLY ? '' : `<button title="Редактировать" aria-label="Редактировать ${nm}" data-act="edit">✎</button>`,
    READ_ONLY ? '' : `<button title="Удалить" aria-label="Удалить ${nm}" data-act="del">✕</button>`
  ].filter(Boolean);
  // --acts — число кнопок: на компьютере они стоят в строке названия, и название
  // оставляет под них место, а подпись ниже идёт на всю ширину строки (v3.25)
  return `<div class="entry-row" data-entry-id="${escapeAttr(entry.id)}" style="--acts:${acts.length};">
    <div class="dot ${entry.type}" style="background:${pinPaint(entry.color)};"></div>
    <div class="entry-main" role="button" tabindex="0">
      <div class="entry-name" style="${entry.status === 'wishlist' ? 'font-style:italic;' : ''}">${(entry.type === 'country' || entry.type === 'city') && countryFlag(entry.countryKey) ? countryFlag(entry.countryKey) + ' ' : ''}${escapeHtml(entry.name)}</div>
      <div class="entry-meta mono">${meta /* html-ok: части экранированы выше, остальное — наши подписи */}</div>
    </div>
    <div class="entry-actions">${acts.join('') /* html-ok: части экранированы выше */}</div>
  </div>`;
}

// дописать строки до listLimit
function appendListRows(container) {
  const upto = Math.min(listLimit, listVisible.length);
  const parts = [];
  for (; listShown < upto; listShown++) {
    const entry = listVisible[listShown];
    if (entry.year !== listLastYear) {
      // планы на будущие годы — после прошлого, под своей пометкой (v3.21)
      if (isFutureYear(+entry.year, listNowYear) && !(listLastYear !== null && isFutureYear(+listLastYear, listNowYear)))
        parts.push(`<div class="entry-future-head">Впереди — планы на будущие годы</div>`);
      listLastYear = entry.year;
      // год, где осталась только строка «удалено», — без «0»
      parts.push(`<div class="entry-year-head">${entry.year}<span>${listYearCounts.get(entry.year) || ''}</span></div>`);
    }
    parts.push(entryRowHtml(entry));
  }
  const old = document.getElementById('showMoreEntriesBtn');
  if (old) old.remove();
  container.insertAdjacentHTML('beforeend', parts.join(''));
  const rest = listVisible.length - listShown;
  if (rest > 0) {
    container.insertAdjacentHTML(
      'beforeend',
      `<button class="cancel-edit" id="showMoreEntriesBtn" style="margin-top:10px;">Показать ещё ${Math.min(rest, LIST_PAGE)} из ${rest}</button>`
    );
    const more = document.getElementById('showMoreEntriesBtn');
    more.addEventListener('click', () => showMoreEntries(container));
    // кнопка подъезжает к экрану — дорисовываем сами, не дожидаясь нажатия
    if (typeof IntersectionObserver === 'function') {
      if (!listMoreObserver)
        listMoreObserver = new IntersectionObserver(
          es => {
            if (es.some(e => e.isIntersecting)) showMoreEntries(document.getElementById('entryList'));
          },
          { rootMargin: '600px 0px' }
        );
      listMoreObserver.disconnect();
      listMoreObserver.observe(more);
    }
  } else if (listMoreObserver) listMoreObserver.disconnect();
}
function showMoreEntries(container) {
  if (!container || listShown >= listVisible.length) return;
  listLimit = listShown + LIST_PAGE;
  appendListRows(container);
}

// Только что удалённая из списка запись остаётся на своём месте строкой
// «Удалено · Вернуть», пока доступна отмена: список не прыгает, и второе касание
// той же точки не удаляет следующую запись (v2.99).
function listGhostEntries() {
  if (READ_ONLY || !lastAction || lastAction.type !== 'delete' || !lastAction.ghost) return [];
  return lastAction.items.map(it => it.entry);
}

// Без аргумента — то, что на карте сейчас (фильтры и лента лет, 13-timeline.js)
function renderList(precomputedVisible) {
  const container = document.getElementById('entryList');
  const real = precomputedVisible || mapShown.list;
  listMapStale = false;
  const tlLine = listTimelineLineHtml(real.length);
  const ghosts = listGhostEntries();
  // сначала текущий год и прошлое, планы будущих лет — после (src/lib/list-order.js)
  listNowYear = new Date().getFullYear();
  const visible = sortForList(real.concat(ghosts), listNowYear);
  const lc = document.getElementById('listSwitchCount');
  if (lc) lc.textContent = real.length ? String(real.length) : '';
  listVisible = [];
  listShown = 0;
  listLastYear = null;
  if (listMoreObserver) listMoreObserver.disconnect();
  if (visible.length === 0) {
    // «данных нет вообще» и «фильтры всё отсеяли» — разные ситуации,
    // и подсказка нужна разная: во втором случае с кнопкой сброса
    if (allEntries.length > 0 && tlLine && !anyFilterActive()) {
      container.innerHTML = `${tlLine}<div class="empty-state">За эти годы на карте пока ничего нет.</div>`;
    } else if (allEntries.length > 0 && anyFilterActive()) {
      container.innerHTML = `${tlLine}<div class="empty-state">Под текущие фильтры ничего не попало.<br><button class="cancel-edit" id="emptyResetFiltersBtn" style="margin-top:9px;">Сбросить все фильтры</button></div>`;
      const btn = document.getElementById('emptyResetFiltersBtn');
      if (btn) btn.addEventListener('click', resetAllFilters);
    } else if (allEntries.length === 0) {
      // «через форму выше» было неправдой: форма — в соседней вкладке (и на телефоне, и на компьютере)
      container.innerHTML = READ_ONLY
        ? `<div class="empty-state">В этой карте пока нет отметок.</div>`
        : `<div class="empty-state">Пока нет ни одной отметки.<br>Отметьте страну, город или маршрут — они появятся здесь по годам.<br><button type="button" class="save-btn empty-add-btn" id="emptyAddBtn">Добавить отметку</button></div>`;
      const add = document.getElementById('emptyAddBtn');
      if (add) add.addEventListener('click', openAddFromEmpty);
    } else {
      container.innerHTML = `<div class="empty-state">Пока нет отметок под текущий фильтр.</div>`;
    }
    return;
  }
  // Строки собираются одной строкой и вставляются за раз; клики обрабатываются
  // делегированием на самом контейнере (ниже), а не обработчиками на каждой строке.
  listVisible = visible;
  // счётчик по годам одним проходом
  listYearCounts = new Map();
  real.forEach(e => listYearCounts.set(e.year, (listYearCounts.get(e.year) || 0) + 1));
  listGhostIds = new Set(ghosts.map(e => e.id));
  container.innerHTML = tlLine;
  appendListRows(container);
}

// один обработчик на весь список вместо четырёх на каждую строку
document.getElementById('entryList').addEventListener('click', async ev => {
  // «Все годы» в строке над списком (v3.26): лента — на все годы, список — целиком
  if (ev.target.closest('[data-tl-all]')) {
    timelineShowAll();
    // с клавиатуры кнопка пропала вместе со строкой — фокус на первую запись
    const first = ev.detail === 0 && document.querySelector('#entryList .entry-main');
    if (first) first.focus();
    return;
  }
  const row = ev.target.closest('.entry-row');
  if (!row) return;
  if (row.dataset.ghostId) {
    if (ev.target.closest('[data-act="restore"]')) {
      ev.stopPropagation();
      // «Вернуть» стоит там же, где был «✕»: второе касание двойного тапа
      // не должно сразу отменять удаление — пропускаем касания в первые 0,5 с
      if (ev.detail > 0 && lastAction && Date.now() - (lastAction.at || 0) < 500) return;
      await undoLastAction();
      // с клавиатуры — фокус на вернувшуюся строку, а не в никуда
      if (ev.detail === 0) focusListRowAction(row.dataset.ghostId, 'del');
    }
    return;
  }
  const entry = allEntries.find(e => e.id === row.dataset.entryId);
  if (!entry) return;
  const actEl = ev.target.closest('[data-act]');
  if (!actEl) {
    if (ev.target.closest('.entry-main')) focusEntry(entry);
    return;
  }
  ev.stopPropagation();
  const act = actEl.dataset.act;
  if (act === 'visit') await upgradeToVisited(entry.id);
  else if (act === 'fav') {
    entry.favorite = !entry.favorite;
    await saveData();
    rebuildAll();
  } else if (act === 'edit') startEdit(entry);
  else if (act === 'del') {
    await deleteEntry(entry.id, { fromList: true, rowHeight: row.getBoundingClientRect().height });
    // с клавиатуры (Enter / пробел) фокус пропал бы вместе с кнопкой — ставим на «Вернуть»
    if (ev.detail === 0) focusListRowAction(entry.id, 'restore');
  }
});

// строка списка с клавиатуры (v3.18): Enter или пробел на ней — как нажатие
document.getElementById('entryList').addEventListener('keydown', ev => {
  if (ev.key !== 'Enter' && ev.key !== ' ') return;
  const main = ev.target.closest && ev.target.closest('.entry-main');
  if (!main || ev.target !== main) return;
  const row = main.closest('.entry-row');
  const entry = row && allEntries.find(e => e.id === row.dataset.entryId);
  if (!entry) return;
  ev.preventDefault();
  focusEntry(entry);
});

function focusListRowAction(id, act) {
  const list = document.getElementById('entryList');
  const row = [...list.querySelectorAll('.entry-row')].find(r => (r.dataset.entryId || r.dataset.ghostId) === id);
  const btn = row && row.querySelector(`[data-act="${act}"]`);
  if (btn) btn.focus();
}

let routeAnimLayer = null;
let routeAnimTimer = null;

// Прорисовка маршрута от точки к точке при открытии. Анимируем не сам слой,
// а временную линию поверх него: так исходный маршрут остаётся нетронутым,
// и прерванная анимация не может оставить его в половинчатом виде.
function animateRouteDraw(entry) {
  stopRouteAnim();
  const coords = getEntryCoords(entry);
  if (!coords || coords.length < 3) return;
  // на длинных треках рисуем по нескольку точек за кадр, чтобы время было
  // примерно одинаковым независимо от числа точек
  const FRAMES = 46;
  const step = Math.max(1, Math.ceil(coords.length / FRAMES));
  let i = step;
  try {
    routeAnimLayer = L.polyline(coords.slice(0, i), {
      color: pinCanvas(entry.color),
      weight: 5,
      opacity: 0.95,
      lineCap: 'round'
    }).addTo(map);
  } catch (e) {
    routeAnimLayer = null;
    return;
  }
  routeAnimTimer = setInterval(() => {
    i += step;
    if (!routeAnimLayer) {
      stopRouteAnim();
      return;
    }
    if (i >= coords.length) {
      try {
        routeAnimLayer.setLatLngs(coords);
      } catch (e) {
        /* анимацию уже сняли с карты — дорисовывать нечего */
      }
      // короткая пауза на полной линии, затем убираем — под ней настоящий маршрут
      clearInterval(routeAnimTimer);
      routeAnimTimer = null;
      setTimeout(stopRouteAnim, 260);
      return;
    }
    try {
      routeAnimLayer.setLatLngs(coords.slice(0, i));
    } catch (e) {
      stopRouteAnim();
    }
  }, 16);
}

function stopRouteAnim() {
  if (routeAnimTimer) {
    clearInterval(routeAnimTimer);
    routeAnimTimer = null;
  }
  if (routeAnimLayer) {
    try {
      map.removeLayer(routeAnimLayer);
    } catch (e) {
      /* линия уже снята */
    }
    routeAnimLayer = null;
  }
}

// Точка для попапа страны: центр рамки, а если он вне страны (Чили, Хорватия) —
// середина самого большого контура или его первая точка
function countryAnchor(key, bounds) {
  const geom = getCountryGeometry(key);
  let at = bounds ? bounds.getCenter() : null;
  if (!geom) return at;
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  const ring = polys.reduce((a, p) => (p[0].length > a.length ? p[0] : a), polys[0][0]);
  if (!at) {
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity;
    ring.forEach(c => {
      x0 = Math.min(x0, c[0]);
      x1 = Math.max(x1, c[0]);
      y0 = Math.min(y0, c[1]);
      y1 = Math.max(y1, c[1]);
    });
    at = L.latLng((y0 + y1) / 2, (x0 + x1) / 2);
  }
  if (pointInGeometry([at.lat, at.lng], geom)) return at;
  const avg = ring.reduce((m, c) => [m[0] + c[1] / ring.length, m[1] + c[0] / ring.length], [0, 0]);
  return pointInGeometry(avg, geom) ? L.latLng(avg[0], avg[1]) : L.latLng(ring[0][1], ring[0][0]);
}
function countryBounds(key) {
  const geom = getCountryGeometry(key);
  if (!geom) return null;
  // у стран через линию перемены дат (Россия, Фиджи) берём самый большой контур
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  const spans = polys.map(p => {
    const xs = p[0].map(c => c[0]);
    return maxOf(xs) - minOf(xs);
  });
  const all = polys.flatMap(p => p[0]);
  const xs = all.map(c => c[0]);
  const use = maxOf(xs) - minOf(xs) > 300 ? polys[spans.indexOf(maxOf(spans))][0] : all;
  return L.latLngBounds(use.map(c => [c[1], c[0]]));
}

function focusEntry(entry) {
  const layer = layers[entry.id];
  const empty = !layer || (entry.type === 'route' && !(layer.getBounds && layer.getBounds().isValid()));
  if (empty) {
    toast('У этой записи нет места на карте — откройте правку и укажите его');
    return;
  }
  mnavShow('map'); // на телефоне из списка — сразу к карте
  if (entry.type === 'country' && entry.countryKey) {
    // у стран свой попап (поездки, действия), а не привязанный к слою —
    // layer.openPopup() для них ничего не показывал
    map.fitBounds(layer.getBounds(), { padding: [40, 40] });
    openCountryPopup(entry.countryKey, countryAnchor(entry.countryKey, layer.getBounds()));
  } else if (entry.type === 'route' || entry.type === 'country') {
    // трек из одной точки: у рамки нулевой размер, и fitBounds уходил в NaN
    const bb = layer.getBounds();
    if (bb.getNorthEast().equals(bb.getSouthWest())) map.setView(bb.getCenter(), 10);
    else map.fitBounds(bb, { padding: [40, 40] });
    layer.openPopup();
    if (entry.type === 'route') animateRouteDraw(entry);
  } else if (typeof cityCluster.zoomToShowLayer === 'function') {
    // быстрые нажатия подряд: кластер ещё в анимации предыдущего приближения
    // и бросает ошибку — тогда просто подлетаем к точке
    try {
      cityCluster.zoomToShowLayer(layer, () => {
        if (layer._map) layer.openPopup();
      });
    } catch (e) {
      map.setView(layer.getLatLng(), 10);
      setTimeout(() => {
        try {
          cityCluster.zoomToShowLayer(layer, () => {
            if (layer._map) layer.openPopup();
          });
        } catch (x) {
          /* отрисуется со следующим нажатием */
        }
      }, 400);
    }
  } else {
    map.setView(layer.getLatLng(), 8);
    layer.openPopup();
  }
}

// Откуда открыли правку (v3.18): после «Сохранить изменения» или «Отмена» фокус
// возвращается туда — на кнопку ✎ в строке списка, в карточке, в таблице.
let editOpener = null;
function editOpenerOf(id) {
  const a = document.activeElement;
  if (!a || a === document.body) return null;
  const where = a.closest('#entryList') ? 'list' : a.closest('.leaflet-popup') ? 'popup' : a.closest('#tableModal') ? 'table' : null;
  return { id, el: a, where };
}
function editReturnFocus(byKeyboard) {
  const o = editOpener;
  editOpener = null;
  if (!o) return;
  const visible = el => !!(el && el.isConnected && el.getClientRects().length);
  // строка списка перерисована после сохранения — ищем её кнопку заново
  const rowBtn = () => {
    const row = [...document.querySelectorAll('#entryList .entry-row')].find(r => r.dataset.entryId === o.id);
    return row && (row.querySelector('[data-act="edit"]') || row.querySelector('.entry-main'));
  };
  let t = visible(o.el) ? o.el : o.where === 'list' && visible(rowBtn()) ? rowBtn() : null;
  // с клавиатуры возвращаемся и туда, где правку начали: к списку, к точке на карте
  if (!t && byKeyboard) {
    if (o.where === 'list') {
      mnavShow('list');
      t = rowBtn();
    } else if (o.where === 'popup') {
      mnavShow('map');
      const l = layers[o.id];
      t = l && l._icon;
    } else if (o.where === 'table') t = document.getElementById('openTableBtn');
  }
  if (visible(t)) t.focus();
}

function startEdit(entry) {
  if (READ_ONLY) {
    toast(VIEW_ONLY_MSG);
    return;
  }
  editOpener = editOpenerOf(entry.id);
  editingId = entry.id;
  applyTypeUI(entry.type);
  document.getElementById('typeToggle').classList.add('type-locked');
  // при правке трек не меняется — выбор источника (GPX / по городам) здесь лишний
  document.getElementById('routeSourceBlock').style.display = 'none';
  clearCitySelection(); // иначе может подмешаться то, что искали для другой, более ранней записи в этой же сессии
  clearCountrySelection();
  document.getElementById('fieldName').value = entry.name;
  document.getElementById('fieldYear').value = entry.year;
  document.getElementById('fieldMonth').value = entry.month || '';
  setFormDates(entry.dateFrom, entry.dateTo);
  document.getElementById('fieldPhoto').value = (entry.photos || []).join('\n');
  document.getElementById('fieldInstagram').value = entry.instagramUrl || '';
  document.getElementById('fieldMapLink').value = entry.mapLinkUrl || '';
  document.getElementById('fieldDocLink').value = entry.docLinkUrl || '';
  document.getElementById('fieldNotes').value = entry.notes || '';
  document.getElementById('fieldHidden').checked = !!entry.hidden;
  document.getElementById('fieldTrip').value = entry.trip || '';
  document.getElementById('fieldPurpose').value = entry.purpose || 'tourism';
  document.getElementById('fieldCompany').value = entry.company || 'alone';
  updateCommunityVisibility();
  if (entry.company === 'group') fillCommunitySelect(entry.community || '');
  // запись без сезона так и остаётся без него (v3.22): раньше форма молча ставила «Лето»
  document.getElementById('fieldSeason').value = entry.season || '';
  setFieldColor(entry.color || DEFAULT_COLOR[entry.type]);
  if (entry.type === 'route') {
    document.getElementById('fieldActivity').value = entry.activity || 'hiking';
    // перелёт нельзя превратить в поход: у него нет трека, только дуга между аэропортами
    document.getElementById('fieldActivity').disabled = isFlight(entry);
    // и обратно: поход в перелёт при правке не превращается (нет аэропортов)
    document.querySelector('#fieldActivity option[value="flight"]').disabled = !isFlight(entry);
    document.getElementById('fieldFlightNo').value = entry.flightNo || '';
    document.getElementById('fieldTrackDays').value = entry.trackDays || 1;
    document.getElementById('fieldTerrain').value = entry.terrain || guessTerrain(entry.distanceKm, entry.elevationGain);
    updateHikingDaysVisibility();
    document.getElementById('refreshWaypointsField').style.display = entry.waypointNames && entry.waypointNames.length && !isFlight(entry) ? 'block' : 'none';
    editWaypointIndex = -1;
    document.getElementById('editWaypointSearch').value = '';
    document.getElementById('editWaypointSuggest').style.display = 'none';
    renderEditWaypoints();
  }
  if (entry.type === 'city') {
    document.getElementById('fieldFavorite').checked = !!entry.favorite;
    document.getElementById('fieldCityCountry').value = entry.countryKey || '';
  }
  editShowCurrentPlace(entry);
  if (entry.type !== 'route') {
    currentStatus = entry.status || 'visited';
    document.querySelectorAll('.type-btn[data-status]').forEach(b => setChipActive(b, b.dataset.status === currentStatus));
  }
  setFormMoreOpen(entryHasMoreFields(entry));
  document.getElementById('cancelEditBtn').style.display = 'block';
  document.getElementById('saveBtn').textContent = 'Сохранить изменения';
  editDirty = false; // правка другой записи начинается с нетронутой формы
  renderCityCountryAsk(); // в правке «и отметить страну» не предлагается
  mnavShow('add');
  editTabsSync(); // на компьютере mnavShow выбирает вкладку, но подпись меняет здесь
  // про линию говорим только у маршрутов: у города и страны её нет
  if (entry.type === 'route') {
    toast(
      hasRecordedTrack(entry) ? 'Линия трека при правке не меняется — остальное можно изменить' : 'При замене или удалении точки линия маршрута перестроится'
    );
  }
}

// В правке поле «Город» (и «Страна») было пустым, а «Название» заполнено — было
// непонятно, что из них важно и не потеряется ли место (v3.26). Теперь в поле —
// место записи, отметкой, как после выбора из подсказок. Место меняется, только
// если сбросить отметку и выбрать другое; сброс без выбора оставляет прежнее
// (координаты и страна в правке не трогаются, 08-save.js). Форма «Добавить»
// остаётся чистой: выход из правки снимает отметку (exitEditMode).
function editShowCurrentPlace(entry) {
  const country = entry.countryKey ? COUNTRY_RU[entry.countryKey] || entry.countryKey : '';
  if (entry.type === 'city') {
    const place = [entry.name, country].filter(Boolean).join(', ');
    setSelectedTag('citySelectedTag', `Сейчас: ${place}`, () => (document.getElementById('citySelectedTag').innerHTML = ''));
    const btn = document.querySelector('#citySelectedTag .selected-tag button');
    if (btn) {
      btn.title = 'Выбрать другое место';
      btn.setAttribute('aria-label', `Выбрать другое место вместо «${place}»`);
    }
  } else if (entry.type === 'country' && country) {
    setSelectedTag('countrySelectedTag', `Сейчас: ${country}`, () => (document.getElementById('countrySelectedTag').innerHTML = ''));
    const btn = document.querySelector('#countrySelectedTag .selected-tag button');
    if (btn) {
      btn.title = 'Выбрать другую страну';
      btn.setAttribute('aria-label', `Выбрать другую страну вместо «${country}»`);
    }
  }
}

let lastAction = null; // { type:'delete', items:[{entry,index}], tripsToCleanup:Set, ghost? } | { type:'edit', id, snapshot }

async function deleteEntry(id, opts = {}) {
  if (READ_ONLY) {
    toast(VIEW_ONLY_MSG);
    return;
  }
  const entry = allEntries.find(e => e.id === id);
  if (!entry) return;
  // без подтверждения: удаление одной записи сразу отменяемо кнопкой «Отменить»
  // в сообщении (10 секунд, на паузе, пока его трогают), системный диалог тут только мешает
  map.closePopup();
  const index = allEntries.findIndex(e => e.id === id);
  const removed = allEntries[index];
  allEntries = allEntries.filter(e => e.id !== id);
  decodedCoordsCache.delete(id);
  setLastAction({
    type: 'delete',
    items: [{ entry: removed, index }],
    tripsToCleanup: removed.trip ? new Set([removed.trip]) : new Set(),
    ghost: !!opts.fromList,
    rowHeight: opts.rowHeight || 0,
    at: Date.now()
  });
  const saved = await saveData();
  if (!saved) {
    // не записалось (другая вкладка, полное хранилище) — saveData уже объяснил
    // почему; запись возвращаем, иначе она пропала бы с экрана, оставшись в данных
    allEntries.splice(Math.min(index, allEntries.length), 0, removed);
    lastAction = null;
    rebuildAll();
    return;
  }
  rebuildAll();
  showUndoToast(`Удалено: ${removed.name}`);
}

// «Хочу посетить» → «Я был»: раньше менялся только статус, и у записи оставался
// год из планов (или никакого) — поездка попадала не в тот год статистики.
// Теперь спрашиваем, когда это было и в какой поездке (askVisitedWhen).
async function upgradeToVisited(id) {
  const entry = allEntries.find(e => e.id === id);
  if (!entry || entry.status !== 'wishlist') return;
  map.closePopup();
  await markWishlistVisited([entry]);
}
// общее для одной записи и для нескольких (таблица): окно «когда» → отметка → «Отменить»
async function markWishlistVisited(list) {
  const when = await askVisitedWhen(list);
  if (!when) return false;
  const fields = ['status', 'year', 'month', 'dateFrom', 'dateTo', 'season', 'trip', 'tripOrder'];
  const stampsBefore = stampSnapshot();
  recordBulkAction('отметку посещённым', list, fields, []);
  const oldTrips = new Set(list.map(e => e.trip).filter(Boolean));
  list.forEach(e => {
    e.status = 'visited';
    e.year = when.year;
    if (when.month) e.month = when.month;
    else delete e.month;
    applyDates(e, { dateFrom: when.date });
    const season = when.month && seasonForMonth(when.month);
    if (season) e.season = season;
    if (when.trip !== undefined && e.trip !== when.trip) {
      if (when.trip) {
        e.trip = when.trip;
        e.tripOrder = nextTripOrder(when.trip);
      } else {
        delete e.trip;
        delete e.tripOrder;
      }
    }
  });
  oldTrips.forEach(cleanupTripMetaIfOrphaned);
  const saved = await saveData();
  rebuildAll();
  if (saved) showUndoToast(list.length === 1 ? `«${list[0].name}» — посещено` : `Отмечено посещёнными: ${list.length}`);
  if (saved) celebrateNewStamps(stampsBefore);
  return true;
}
// Окно «Когда вы там были?»: год (по умолчанию — текущий), месяц, день, поездка.
// Возвращает { year, month, date, trip } или null (отмена).
function askVisitedWhen(list) {
  const modal = document.getElementById('visitedModal');
  const now = new Date();
  const monthSel = document.getElementById('visitedMonth');
  if (monthSel.options.length === 1)
    MONTHS.forEach(m => {
      const o = document.createElement('option');
      o.value = m.key;
      o.textContent = m.ru;
      monthSel.appendChild(o);
    });
  document.getElementById('visitedTitle').textContent = list.length === 1 ? 'Я был здесь' : `Отметить посещёнными: ${list.length}`;
  document.getElementById('visitedSummary').textContent =
    list.length === 1
      ? `«${list[0].name}» — когда вы там были?`
      : `${list
          .map(e => e.name)
          .slice(0, 4)
          .join(', ')}${list.length > 4 ? '…' : ''} — когда?`;
  document.getElementById('visitedYear').value = now.getFullYear();
  monthSel.value = String(now.getMonth() + 1);
  // другой год — текущий месяц к нему не относится («был в 2019» ≠ «в ноябре 2019»)
  document.getElementById('visitedYear').oninput = e => {
    if (+e.target.value !== now.getFullYear()) monthSel.value = '';
  };
  document.getElementById('visitedDate').value = '';
  // поездка: если у всех записей одна — подставляем её
  const trips = [...new Set(list.map(e => e.trip || ''))];
  document.getElementById('visitedTrip').value = trips.length === 1 ? trips[0] : '';
  updateTripDatalist();
  return new Promise(resolve => {
    const ids = ['visitedApply', 'visitedCancel', 'closeVisitedModal'];
    const finish = v => {
      ids.forEach(id => (document.getElementById(id).onclick = null));
      modal.onclick = null;
      modal.style.display = 'none';
      resolve(v);
    };
    document.getElementById('visitedApply').onclick = () => {
      const date = document.getElementById('visitedDate').value;
      const exact = parseIsoDate(date) ? date : null;
      const year = exact ? +exact.slice(0, 4) : parseInt(document.getElementById('visitedYear').value, 10);
      if (!(year >= 1950 && year <= 2100)) {
        toast('Укажите год');
        return;
      }
      const month = exact ? +exact.slice(5, 7) : parseInt(monthSel.value, 10) || null;
      const trip = document.getElementById('visitedTrip').value.trim();
      // поездку не трогаем, если поле оставили как было и записи в разных поездках
      finish({ year, month, date: exact || undefined, trip: trips.length === 1 || trip ? trip : undefined });
    };
    document.getElementById('visitedCancel').onclick = () => finish(null);
    document.getElementById('closeVisitedModal').onclick = () => finish(null);
    modal.onclick = e => {
      if (e.target === modal) finish(null);
    };
    modal.style.display = 'flex';
    setTimeout(() => document.getElementById('visitedYear').focus(), 0);
  });
}
// кнопки в карточке отметки на карте (разметка попапа — строкой, см. 10-popups.js)
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-popup-act]');
  if (!b) return;
  const act = b.dataset.popupAct;
  if (act === 'upgrade') upgradeToVisited(b.dataset.id);
  else if (act === 'delete') deleteEntry(b.dataset.id);
  else if (act === 'edit') {
    const entry = allEntries.find(x => x.id === b.dataset.id);
    if (!entry) return;
    map.closePopup();
    startEdit(entry);
  } else if (act === 'trip') {
    openTripFromMap(b.dataset.trip);
  }
});
