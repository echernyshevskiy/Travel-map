// ---------- «Поездки»: отдельный просмотр (v3.19) ----------
// Раньше поездки, их страница и история прятались в «Фильтрах»: свёрнутый
// раздел, десятки чипов от старых к новым, кнопки под ними. Теперь у поездок
// свой вход (вкладка телефона и панели компьютера), внутри — карточки от новых
// к старым; нажатие открывает страницу поездки, историю — кнопка на ней.
// Список строится только при открытии и берётся из кэша, пока данные
// (dataVersion) и обложки не менялись. Если он уже на экране, а данные
// загрузились или изменились, — перерисовывается из rebuildAll() (v3.44).
const tripsView = { key: '', rendered: '', html: '', list: [], metaStamp: 0 };

function tripsViewKey() {
  return dataVersion + ':' + tripsView.metaStamp;
}
// обложку поездки выбирают без перестройки слоёв — список узнаёт об этом отсюда
function tripsViewMetaChanged() {
  tripsView.metaStamp++;
}
function tripsList() {
  const key = tripsViewKey();
  if (tripsView.key !== key) {
    tripsView.list = buildTripList(allEntries, tripMeta, visited => placeCountryKeys(visited).size); // страны мест поездки — как на её странице (v3.24)
    tripsView.key = key;
  }
  return tripsView.list;
}
function tripInfo(name) {
  return tripsList().find(t => t.name === name) || null;
}

// Обложка грузится лениво и с чужого сайта — 3–5 с на телефоне. Пока её нет,
// на её месте тот же год оттиском, что у поездки без фото (v3.27), а не пустой
// квадрат картона; фото проступает поверх, когда загрузилось (.is-loaded).
function tripTileHtml(t) {
  const stamp = `<span class="trip-tile-stamp" aria-hidden="true">${escapeHtml(t.stampYear)}</span>`;
  const lead = t.cover
    ? `<span class="trip-tile-lead">${stamp}<img class="trip-tile-cover" src="${escapeAttr(safeUrl(t.cover))}" alt="" loading="lazy" width="56" height="56"></span>`
    : stamp;
  // год на оттиске не повторяется в строке (v3.35); диктору оттиск скрыт — год читается скрыто
  const meta = tripMetaLine(t);
  const yearSr = t.years && !meta.includes(t.years) ? `<span class="sr-only">${escapeHtml(t.years)}, </span>` : '';
  return `<li><button type="button" class="trip-tile" data-trip="${escapeAttr(t.name)}">${lead /* html-ok: собрано выше с экранированием */}<span class="trip-tile-text"><span class="trip-tile-name">${escapeHtml(t.name)}</span><span class="trip-tile-meta">${yearSr /* html-ok: год экранирован выше */}${escapeHtml(meta)}</span></span><span class="trip-tile-go" aria-hidden="true">›</span></button></li>`;
}

function renderTripsView() {
  const root = document.getElementById('tripsView');
  // вкладка, открытая при запуске, зовёт сюда раньше, чем прочитаны данные: пока
  // оставляем место пустым, а не пишем «Поездок пока нет» (v3.44)
  if (!root || !dataVersion) return;
  const key = tripsViewKey();
  if (tripsView.rendered !== key) {
    const list = tripsList();
    let html;
    let search = '';
    if (!list.length) {
      html = READ_ONLY
        ? `<p class="trips-empty">Поездок пока нет.</p>`
        : `<p class="trips-empty">Поездок пока нет. Впишите одно и то же название в поле «Поездка» у нескольких записей — и они соберутся здесь в поездку со своей страницей и историей.</p><button type="button" class="save-btn" data-trips-add>Добавить отметку с поездкой</button>`;
    } else {
      search =
        list.length >= TRIP_SEARCH_FROM
          ? `<div class="trips-search"><input type="text" enterkeyhint="search" id="tripsSearch" placeholder="Найти поездку…" aria-label="Найти поездку по названию" autocomplete="off"></div>`
          : '';
      html = `${search /* html-ok: постоянная разметка */}
        <p class="trips-count">${list.length} ${countWord(list.length, 'trip')} · от новых к старым</p>
        <ul class="trips-list">${list.map(tripTileHtml).join('') /* html-ok: tripTileHtml экранирует */}</ul>
        <p class="trips-none" hidden>Таких поездок нет</p>`;
    }
    // правка, не изменившая список, его не переписывает: фокус на карточке
    // (туда он вернётся после закрытия страницы поездки) и обложки остаются
    if (!tripsView.rendered || tripsView.html !== html) {
      root.innerHTML = html; // html-ok: собрано выше с экранированием
      tripsView.html = html;
      if (search) {
        document.getElementById('tripsSearch').value = tripsView.query || '';
        filterTripsView();
      }
    }
    tripsView.rendered = key;
  }
  markCurrentTrip();
}
// «Поездки» сейчас на экране (вкладка панели или шторка телефона) — догнать данные
function refreshTripsViewIfShown() {
  const shown = document.body.classList;
  if (shown.contains('stab-trips') || shown.contains('mtab-trips')) renderTripsView();
}
// поиск прячет лишние карточки, а не перерисовывает список
function filterTripsView() {
  const input = document.getElementById('tripsSearch');
  const root = document.getElementById('tripsView');
  if (!input || !root) return;
  tripsView.query = input.value;
  const shown = new Set(filterTrips(tripsList(), input.value).map(t => t.name));
  root.querySelectorAll('.trip-tile').forEach(b => {
    b.parentElement.hidden = !shown.has(b.dataset.trip);
  });
  const none = root.querySelector('.trips-none');
  if (none) none.hidden = shown.size > 0;
}
// выбранная на карте поездка отмечена в списке
function markCurrentTrip(scrollTo) {
  const root = document.getElementById('tripsView');
  if (!root) return;
  const cur = activeTrips.size === 1 ? [...activeTrips][0] : scrollTo || null;
  root.querySelectorAll('.trip-tile').forEach(b => {
    const on = b.dataset.trip === cur;
    b.classList.toggle('current', on);
    if (on) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
    if (on && scrollTo) b.scrollIntoView({ block: 'nearest' });
  });
}

// Поездка из карточки на карте (город, страна): страница поездки открывается
// поверх просмотра «Поездки» — закрыли страницу, и под ней весь список.
function openTripFromMap(name) {
  map.closePopup();
  if (mnavOn()) mnavShow('trips');
  else sideTabShow('trips', { remember: false });
  markCurrentTrip(name);
  openTripPage(name);
}

// «Показать на карте» со страницы поездки: выбрать её фильтром и подлететь
function showTripOnMap(name) {
  activeTrips.clear();
  activeTrips.add(name);
  buildTripChips();
  applyFilters();
  updateTripUrlHash();
  const modal = document.getElementById('tripPageModal');
  if (modal) modal.style.display = 'none';
  destroyTripMiniMaps();
  mnavShow('map');
  focusTrip(name);
}

// ---------- выбранное в фильтрах: ярлыки с ✕ на карте и в «Фильтрах» ----------
// Год и поездка из другого года давали «Показано 0»: счётчик уже за экраном,
// карта пустая без объяснения. Теперь выбранное видно ярлыками над лентой лет
// (и прилипшей строкой в «Фильтрах»), у каждого — ✕, а при 0 найденных на карте
// плашка «Ничего не показано … Сбросить». Всё это — подписи по уже готовому
// набору: слои не пересчитываются, снятие фильтра идёт обычным applyFilters.
const LAYER_OFF_LABEL = { country: 'без стран', city: 'без городов', route: 'без маршрутов' };
function activeFilterItems() {
  const items = [];
  const optLabel = (opts, k) => (opts.find(o => o.key === k) || {}).ru || String(k);
  [...activeYears].sort((a, b) => a - b).forEach(y => items.push({ label: String(y), year: true, drop: () => activeYears.delete(y) }));
  [
    [activeMonths, MONTHS],
    [activePurposes, PURPOSES],
    [activeCompanies, COMPANIES],
    [activeCommunities, communityOpts()],
    [activeSeasons, SEASONS],
    [activeActivities, ACTIVITIES],
    [activeStatuses, STATUSES]
  ].forEach(([set, opts]) => [...set].forEach(k => items.push({ label: optLabel(opts, k), drop: () => set.delete(k) })));
  if (activeTrips.size > 1) [...activeTrips].forEach(t => items.push({ label: `«${t}»`, trip: true, drop: () => activeTrips.delete(t) }));
  ['country', 'city', 'route'].forEach(t => {
    if (!activeLayerTypes.has(t)) items.push({ label: LAYER_OFF_LABEL[t], drop: () => activeLayerTypes.add(t) });
  });
  if (searchQuery) items.push({ label: `поиск «${searchQuery}»`, search: true, drop: () => clearSearchQuery() });
  return items;
}
function clearSearchQuery() {
  searchQuery = '';
  ['globalSearch', 'tableSearchInput'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const cs = document.getElementById('clearSearchBtn');
  if (cs) cs.style.display = 'none';
}
let filterBarItems = [];
// после снятия фильтра: чипы групп, карта, адрес
function filtersChanged() {
  buildFilterChips();
  document.querySelectorAll('.chip[data-layer]').forEach(c => setChipActive(c, activeLayerTypes.has(c.dataset.layer)));
  if (activeTrips.size !== 1) clearTripCard();
  applyFilters();
  updateTripUrlHash();
}
function dropFilterItem(i) {
  const it = filterBarItems[i];
  if (!it) return;
  it.drop();
  filtersChanged();
}
function dropActiveTrip() {
  activeTrips.clear();
  clearTripCard();
  filtersChanged();
}
// сброс всего без полной перестройки (resetAllFilters пересчитывает и слои)
function resetFiltersQuick() {
  [activeYears, activeMonths, activePurposes, activeCompanies, activeCommunities, activeSeasons, activeActivities, activeStatuses, activeTrips].forEach(s =>
    s.clear()
  );
  activeLayerTypes = new Set(['country', 'city', 'route']);
  clearSearchQuery();
  clearTripCard();
  filtersChanged();
}

function filterChipHtml(label, i, extraClass) {
  return `<button type="button" class="mf-chip${extraClass || ''}" data-mf="${i}" aria-label="Снять фильтр: ${escapeAttr(label)}"><span>${escapeHtml(label)}</span><span class="mf-chip-x" aria-hidden="true">✕</span></button>`;
}
// visibleCount — сколько записей прошло фильтры (уже посчитано в applyFilters)
let filterBarsVisibleN = 0;
function renderFilterBars(visibleCount) {
  syncFriendWelcome(); // выбранная поездка и приветствие друга не делят место (v3.46)
  filterBarItems = activeFilterItems();
  const trip = activeTrips.size === 1 ? [...activeTrips][0] : null;
  const info = trip ? tripInfo(trip) : null;
  const places = info ? info.places : 0;
  const placesTxt = escapeHtml(places + ' ' + countWord(places, 'entry'));
  const tripHtml = trip
    ? `<span class="mf-trip"><button type="button" class="mf-trip-open" data-mf-open aria-label="Поездка «${escapeAttr(trip)}», ${placesTxt} — открыть страницу поездки">${tripHasOwnPrefix(trip) ? '' : '<span class="mf-trip-k">Поездка:</span> '}<b>${escapeHtml(trip)}</b> <span class="mf-trip-n">· ${placesTxt}</span></button><button type="button" class="mf-x" data-mf-trip-x aria-label="Снять поездку «${escapeAttr(trip)}»" title="Снять поездку">✕</button></span>`
    : '';
  const chips = filterBarItems.map((it, i) => filterChipHtml(it.label, i)).join('');
  // строка в «Фильтрах»: место под неё зарезервировано и без выбора
  const row = document.getElementById('filterActiveRow');
  if (row) {
    const tripChip = trip ? filterChipHtml(`поездка «${trip}»`, 'trip', ' mf-chip-trip') : '';
    const hint = allEntries.length ? 'Выбранное появится здесь — снять можно крестиком' : 'Фильтровать пока нечего';
    row.innerHTML = tripChip || chips ? tripChip + chips : `<span class="filter-active-empty">${hint}</span>`;
  }
  // без записей нет ни счётчика с его местом, ни «Показать на карте» (v3.51)
  const summary = document.querySelector('#filterSummarySection .filter-summary');
  if (summary) summary.hidden = !allEntries.length;
  const apply = document.getElementById('filterApply');
  if (apply) apply.hidden = !allEntries.length;
  const bar = document.getElementById('mapFilterBar');
  const wrap = document.getElementById('mapWrap');
  if (!bar || !wrap) return;
  // Год на карте называет сама лента лет — «Фильтр: 2019 ✕» (v3.30); второй такой
  // же ярлык над ней не нужен. Ленты не видно (нет посещённых лет, свёрнута в «Годы»)
  // — год остаётся здесь. Свернули или развернули ленту — строка перерисовывается.
  filterBarsVisibleN = visibleCount;
  const tlBar = document.getElementById('timelineBar');
  const tlFolded = document.body.classList.contains('tl-foldable') && document.body.classList.contains('tl-folded');
  const yearOnRibbon = !!tlBar && tlBar.style.display !== 'none' && !tlFolded;
  const mapChips = filterBarItems.map((it, i) => (yearOnRibbon && it.year ? '' : filterChipHtml(it.label, i))).join('');
  const zero = (filterBarItems.length > 0 || !!trip) && visibleCount === 0 && allEntries.length > 0;
  const nothing = !zero && !mapChips && !trip;
  if (nothing) {
    if (!bar.hidden) {
      bar.hidden = true;
      bar.innerHTML = '';
      wrap.classList.remove('mf-on');
    }
    return;
  }
  const why = [trip ? `поездка «${trip}»` : '', ...filterBarItems.map(it => it.label)].filter(Boolean).join(' + ');
  bar.innerHTML = `${
    zero
      ? `<div class="mf-empty" role="status"><p><b>Ничего не показано:</b> ${escapeHtml(why)} — таких записей нет.</p><button type="button" class="mf-reset" data-mf-reset>Сбросить</button></div>`
      : ''
  }${tripHtml || mapChips ? `<div class="mf-row">${tripHtml /* html-ok: собрано выше с экранированием */}${mapChips /* html-ok: filterChipHtml экранирует */}</div>` : ''}`;
  bar.hidden = false;
  wrap.classList.add('mf-on');
  wrap.style.setProperty('--mf-h', bar.offsetHeight + 6 + 'px');
}

// из пустых «Поездок»: форма добавления, «Подробнее» раскрыто, курсор в поле «Поездка» (v3.51)
function openAddWithTrip() {
  leaveEditMode();
  mnavShow('add');
  setFormMoreOpen(true);
  setTimeout(
    () => {
      const input = document.getElementById('fieldTrip');
      input.focus({ preventScroll: true });
      input.scrollIntoView({ block: 'center' });
    },
    mnavOn() ? 280 : 0
  );
}

(function setupTripsView() {
  const root = document.getElementById('tripsView');
  if (root) {
    root.addEventListener('click', e => {
      if (e.target.closest('[data-trips-add]')) return openAddWithTrip();
      const b = e.target.closest('.trip-tile');
      if (!b) return;
      markCurrentTrip(b.dataset.trip);
      openTripPage(b.dataset.trip);
    });
    root.addEventListener('input', e => {
      if (e.target.id === 'tripsSearch') filterTripsView();
    });
    // обложка загрузилась — проступает поверх года; не загрузилась — убираем
    // её, и остаётся год, как у поездок без фото
    root.addEventListener(
      'load',
      e => {
        const img = e.target;
        if (img && img.tagName === 'IMG' && img.classList.contains('trip-tile-cover')) img.classList.add('is-loaded');
      },
      true
    );
    root.addEventListener(
      'error',
      e => {
        const img = e.target;
        if (img && img.tagName === 'IMG' && img.classList.contains('trip-tile-cover')) img.remove();
      },
      true
    );
  }
  const onBar = e => {
    const chip = e.target.closest('[data-mf]');
    if (chip) {
      if (chip.dataset.mf === 'trip') dropActiveTrip();
      else dropFilterItem(+chip.dataset.mf);
      return;
    }
    if (e.target.closest('[data-mf-trip-x]')) return dropActiveTrip();
    if (e.target.closest('[data-mf-reset]')) return resetFiltersQuick();
    if (e.target.closest('[data-mf-open]') && activeTrips.size === 1) openTripPage([...activeTrips][0]);
  };
  const bar = document.getElementById('mapFilterBar');
  if (bar) {
    bar.addEventListener('click', onBar);
    // касания ярлыков не должны двигать карту под ними
    L.DomEvent.disableClickPropagation(bar);
    L.DomEvent.disableScrollPropagation(bar);
  }
  const row = document.getElementById('filterActiveRow');
  if (row) row.addEventListener('click', onBar);
  // прилипшая строка выбранного в «Фильтрах» стоит под шапкой панели — её высота разная
  const heads = ['sideHead', 'mnavSheetHead'].map(id => document.getElementById(id)).filter(Boolean);
  const placeSticky = () => {
    const h = heads.reduce((m, el) => Math.max(m, el.getClientRects().length ? el.offsetHeight : 0), 0);
    document.body.style.setProperty('--panel-head-h', h + 'px');
  };
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(placeSticky);
    heads.forEach(el => ro.observe(el));
  }
  placeSticky();
})();
