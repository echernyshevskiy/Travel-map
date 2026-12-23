// Группа фильтра, где выбор ничего не меняет, не показывается: у всех записей
// одно и то же значение (или его нет ни у кого). Один вариант при записях без
// значения — уже выбор («только с Power of Running»), группа видна.
function setFilterGroupShown(container, shown) {
  const sec = container.closest('.section');
  if (sec) sec.classList.toggle('filter-empty', !shown);
}

// Свёрнутая группа фильтра (v3.11) показывает выбранное прямо в заголовке:
// «Фильтр по месяцу · Май, Июнь +1». Ничего не выбрано — приписки нет.
function markFilterPicked(container) {
  const sec = container.closest('.section');
  const title = sec && sec.querySelector(':scope > .section-title');
  if (!title) return;
  const allChip = container.firstElementChild; // первый чип — «Все»
  const picked = [...container.querySelectorAll('.chip.active')].filter(c => c !== allChip).map(c => c.textContent);
  const allActive = allChip && allChip.classList.contains('active');
  let span = title.querySelector('.filter-picked');
  if (allActive || picked.length === 0) {
    if (span) span.remove();
    return;
  }
  if (!span) {
    span = document.createElement('span');
    span.className = 'filter-picked';
    title.appendChild(span);
  }
  span.textContent = ' · ' + picked.slice(0, 2).join(', ') + (picked.length > 2 ? ' +' + (picked.length - 2) : '');
}

// Чип фильтра — настоящая кнопка (v3.18): доступен с клавиатуры, диктор
// называет его «нажата / не нажата».
function makeChip(label, active) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip' + (active ? ' active' : '');
  b.setAttribute('aria-pressed', active ? 'true' : 'false');
  b.textContent = label;
  return b;
}
function setChipActive(chip, on) {
  chip.classList.toggle('active', on);
  chip.setAttribute('aria-pressed', on ? 'true' : 'false');
}
// Группа чипов перерисовывается при каждом нажатии. Чтобы фокус клавиатуры не
// пропадал, до перерисовки запоминаем подпись чипа в фокусе, после — ставим
// фокус на чип с той же подписью.
function chipFocusLabel(container) {
  const a = document.activeElement;
  return a && a.parentElement === container ? a.textContent : null;
}
function chipRestoreFocus(container, label) {
  if (label == null) return;
  const c = [...container.children].find(x => x.textContent === label);
  if (c) c.focus({ preventScroll: true });
}

function buildYearChips() {
  const years = [...new Set(allEntries.map(e => e.year))].sort((a, b) => b - a);
  const container = document.getElementById('yearChips');
  const focused = chipFocusLabel(container);
  container.innerHTML = '';
  setFilterGroupShown(container, years.length > 1 || activeYears.size > 0);
  const allChip = makeChip('Все', activeYears.size === 0);
  allChip.addEventListener('click', () => {
    activeYears.clear();
    buildYearChips();
    applyFilters();
  });
  container.appendChild(allChip);
  years.forEach(y => {
    const chip = makeChip(y, activeYears.has(y));
    chip.addEventListener('click', () => {
      if (activeYears.has(y)) activeYears.delete(y);
      else activeYears.add(y);
      buildYearChips();
      applyFilters();
    });
    container.appendChild(chip);
  });
  markFilterPicked(container);
  chipRestoreFocus(container, focused);
}

// values — значения этого поля у записей: чипы рисуются только для них
function buildFixedChips(containerId, allOptions, activeSet, values) {
  const container = document.getElementById(containerId);
  const focused = chipFocusLabel(container);
  container.innerHTML = '';
  const options = values ? presentOptions(allOptions, values, activeSet) : allOptions;
  setFilterGroupShown(container, activeSet.size > 0 || (options.length > 0 && (!values || new Set(values).size > 1)));
  const allChip = makeChip('Все', activeSet.size === 0);
  allChip.addEventListener('click', () => {
    activeSet.clear();
    buildFixedChips(containerId, allOptions, activeSet, values);
    applyFilters();
  });
  container.appendChild(allChip);
  options.forEach(o => {
    const chip = makeChip(o.ru, activeSet.has(o.key));
    chip.addEventListener('click', () => {
      if (activeSet.has(o.key)) activeSet.delete(o.key);
      else activeSet.add(o.key);
      buildFixedChips(containerId, allOptions, activeSet, values);
      applyFilters();
    });
    container.appendChild(chip);
  });
  markFilterPicked(container);
  chipRestoreFocus(container, focused);
}

// синхронизирует адрес страницы с текущей выбранной поездкой — ровно одна
// активная поездка отражается в #trip=..., иначе (несколько/ни одной) хэш убирается.
// replaceState — чтобы клики по чипам не засоряли историю браузера.
// Пометку шага истории (history.state) сохраняем (v3.19): со стёртой пометкой
// запись шторки и запись под ней отличались только #trip=, браузер при «назад»
// не присылал popstate — учёт шагов (32a-dialogs.js) сбивался, а ссылка на
// поездку пропадала из адреса после закрытия шторки.
function updateTripUrlHash() {
  if (activeTrips.size === 1) {
    const tripName = [...activeTrips][0];
    history.replaceState(history.state, '', '#trip=' + encodeURIComponent(tripName));
  } else if (window.location.hash.startsWith('#trip=')) {
    history.replaceState(history.state, '', window.location.pathname + window.location.search);
  }
}

// Шаг истории у шторки и окон снимается переходом «назад» — на запись без
// #trip=. Пока поездка выбрана, ссылка на неё должна оставаться в адресе (v3.19).
// Обработчик ставится раньше учёта шагов (32a-dialogs.js): тот гасит своё
// событие для остальных.
window.addEventListener('popstate', () =>
  setTimeout(() => {
    if (activeTrips.size === 1 && !window.location.hash.startsWith('#trip=')) updateTripUrlHash();
  }, 0)
);

// открытие по прямой ссылке вида #trip=Армения — воспроизводит ровно то же,
// что происходит по клику на чип этой поездки
function applyTripFromUrl() {
  const hash = window.location.hash;
  if (!hash.startsWith('#trip=')) return;
  const tripName = decodeURIComponent(hash.slice(6));
  const exists = allEntries.some(e => e.trip === tripName);
  if (!exists) return;
  activeTrips.clear();
  activeTrips.add(tripName);
  buildTripChips();
  applyFilters();
  focusTrip(tripName);
  renderTripCard(tripName);
  sideTabShow('filters', { remember: false }); // на компьютере карточка поездки — на вкладке «Фильтры»
  const tripCardEl = document.getElementById('tripCard');
  if (tripCardEl) tripCardEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function buildTripChips() {
  const container = document.getElementById('tripChips');
  const trips = [...new Set(allEntries.map(e => e.trip).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));
  const focused = chipFocusLabel(container);
  container.innerHTML = '';
  // без поездок группа не нужна: что такое тег «Поездка», объясняет форма
  setFilterGroupShown(container, trips.length > 0);
  if (trips.length === 0) {
    markFilterPicked(container);
    clearTripCard();
    return;
  }
  const allChip = makeChip('Все', activeTrips.size === 0);
  allChip.addEventListener('click', () => {
    activeTrips.clear();
    buildTripChips();
    applyFilters();
    clearTripCard();
    updateTripUrlHash();
  });
  container.appendChild(allChip);
  trips.forEach(tr => {
    const chip = makeChip(tr, activeTrips.has(tr));
    chip.addEventListener('click', () => {
      if (activeTrips.has(tr)) activeTrips.delete(tr);
      else activeTrips.add(tr);
      buildTripChips();
      applyFilters();
      if (activeTrips.size === 1) focusTrip([...activeTrips][0]);
      updateTripUrlHash();
    });
    container.appendChild(chip);
  });
  markFilterPicked(container);
  chipRestoreFocus(container, focused);
  if (activeTrips.size === 1) renderTripCard([...activeTrips][0]);
  else clearTripCard();
}

function computeTripSummary(tripName) {
  const entries = allEntries.filter(e => e.trip === tripName);
  const visited = entries.filter(e => e.status !== 'wishlist');
  const years = [...new Set(visited.map(e => e.year))].sort((a, b) => a - b);
  // страны поездки — страны всех её мест: записи-страны, города, точки маршрутов
  // (v3.24; раньше — только записи-страны: под восемью флагами стояло «2 страны»).
  // Дом — если поездка была по нему. Флаги на странице поездки — тот же набор.
  const countryKeys = placeCountryKeys(visited.length ? visited : entries, { withPlans: !visited.length });
  const countries = visited.length ? countryKeys.size : 0;
  const cities = distinctCityKeys(getAllCityVisits(visited)).size;
  const routes = visited.filter(e => e.type === 'route' && !isFlight(e));
  const totalKm = routes.reduce((s, r) => s + r.distanceKm, 0);
  // перелёты — отдельной строкой: их километры не складываются с пройденными
  const flights = visited.filter(isFlight);
  const flightKm = flights.reduce((s, r) => s + (r.distanceKm || 0), 0);
  const totalElevation = routes.reduce((s, r) => s + (r.elevationGain || 0), 0);
  const totalDurationMin = routes.reduce((s, r) => s + (r.durationMin || 0), 0);
  const photosCount = visited.reduce((s, e) => s + (e.photos || []).length, 0);

  const byActivity = {};
  ['hiking', 'running', 'cycling', 'roadtrip'].forEach(act => {
    const actRoutes = routes.filter(r => r.activity === act);
    if (actRoutes.length === 0) return;
    const km = actRoutes.reduce((s, r) => s + r.distanceKm, 0);
    const durationMin = actRoutes.reduce((s, r) => s + (r.durationMin || 0), 0);
    if (act === 'hiking') {
      const elevation = actRoutes.reduce((s, r) => s + (r.elevationGain || 0), 0);
      const activeDays = actRoutes.reduce((s, r) => s + (r.trackDays || 1), 0); // объединённые многодневные треки считаются по факту дат внутри файла, не по числу файлов
      byActivity.hiking = { totalKm: km, totalDurationMin: durationMin, totalElevation: elevation, activeDays, avgKmPerDay: activeDays ? km / activeDays : 0 };
    } else if (act === 'running') {
      byActivity.running = { totalKm: km, totalDurationMin: durationMin, avgPaceMinPerKm: km > 0 ? durationMin / km : null };
    } else if (act === 'cycling') {
      // у вело важны и километры, и набор высоты — как в хайкинге
      const elevation = actRoutes.reduce((s, r) => s + (r.elevationGain || 0), 0);
      byActivity.cycling = {
        totalKm: km,
        totalDurationMin: durationMin,
        totalElevation: elevation,
        avgSpeedKmh: durationMin > 0 ? km / (durationMin / 60) : null
      };
    } else if (act === 'roadtrip') {
      byActivity.roadtrip = { totalKm: km, citiesCount: cities };
    }
  });

  return {
    entries,
    years,
    countries,
    countryKeys,
    cities,
    routesCount: routes.length,
    totalKm,
    totalElevation,
    totalDurationMin,
    photosCount,
    byActivity,
    flightsCount: flights.length,
    flightKm
  };
}

function renderTripCard(tripName) {
  const container = document.getElementById('tripCard');
  const s = computeTripSummary(tripName);
  if (s.entries.length === 0) {
    container.innerHTML = '';
    return;
  }
  // группа «Поездки» по умолчанию свёрнута (v3.11): выбранная поездка — по чипу,
  // ссылке #trip= или из карточки на карте — должна показать свою карточку
  const tripTitle = container.closest('.section')?.querySelector(':scope > .section-title.collapsed');
  if (tripTitle) tripTitle.click();
  const yearsLabel = s.years.length > 1 ? `${s.years[0]}–${s.years[s.years.length - 1]}` : `${s.years[0] || ''}`;
  const stats = [];
  if (s.countries > 0) stats.push([`стран`, s.countries]);
  if (s.cities > 0) stats.push([`городов`, s.cities]);
  if (s.routesCount > 0) stats.push([`маршрутов`, s.routesCount]);
  if (s.totalKm > 0) stats.push([`км пройдено`, s.totalKm.toFixed(1).replace('.', ',')]);
  if (s.flightsCount > 0) stats.push([`км в воздухе`, `${Math.round(s.flightKm).toLocaleString('ru-RU')} (${s.flightsCount} ${flightsWord(s.flightsCount)})`]);
  if (s.totalElevation > 0) stats.push([`набор высоты`, `${Math.round(s.totalElevation)} м`]);
  if (s.totalDurationMin > 0) stats.push([`в движении`, formatDuration(s.totalDurationMin)]);
  if (s.photosCount > 0) stats.push([`фото/видео`, s.photosCount]);

  const meta = tripMeta[tripName] || {};
  const availablePhotos = [];
  s.entries.forEach(e =>
    (e.photos || []).forEach(p => {
      if (!availablePhotos.includes(p)) availablePhotos.push(p);
    })
  );
  const cover = meta.coverPhoto && availablePhotos.includes(meta.coverPhoto) ? meta.coverPhoto : availablePhotos[0];

  const orderedEntries = orderStopsByDate(s.entries.filter(e => e.type !== 'country'));
  // стрелка, которая ничего не изменит (порядок задан датой), выключена
  const byDate = (i, j) => j >= 0 && j < orderedEntries.length && !canSwapStops(orderedEntries[i], orderedEntries[j]);
  const arrow = (act, label, sign, i, j) =>
    `<button data-act="${act}" ${j < 0 || j >= orderedEntries.length || byDate(i, j) ? 'disabled' : ''} title="${byDate(i, j) ? 'Порядок задан датой' : label}" aria-label="${label}">${sign}</button>`;
  const someByDate = orderedEntries.some((e, i) => byDate(i, i + 1));

  container.innerHTML = `
    <div class="trip-card">
      <button class="trip-close" title="Закрыть карточку" aria-label="Закрыть карточку">✕</button>
      ${cover ? `<img src="${escapeAttr(safeUrl(cover))}" class="trip-cover" alt="" data-photo>` : ''}
      <h3>${escapeHtml(tripName)}</h3>
      <div class="trip-years">${yearsLabel}</div>
      <button id="openTripPageBtn" class="cancel-edit" style="margin-top:8px;border-color:var(--amber-dim);color:var(--amber);">Страница поездки</button>
      <button id="openStoryBtn" class="cancel-edit u-mt6">${uiIcon('book')} История (слайды)</button>
      ${
        !READ_ONLY && availablePhotos.length > 1
          ? `
        <label class="trip-sublabel">Обложка</label>
        <select id="tripCoverSelect">
          ${availablePhotos.map(p => `<option value="${escapeAttr(p)}" ${p === cover ? 'selected' : ''}>${escapeHtml(shortLinkLabel(p))}</option>`).join('')}
        </select>
      `
          : ''
      }
      <div class="trip-stats">
        ${stats.map(([label, val]) => `<div class="trip-stat"><span>${label /* html-ok: постоянные подписи */}</span><b>${val /* html-ok: числа и слова сводки поездки */}</b></div>`).join('')}
      </div>
      ${buildActivityBreakdownHtml(s.byActivity)}
      ${
        READ_ONLY
          ? meta.narrative
            ? `<label class="trip-sublabel">О поездке</label><p style="font-style:italic;font-size:var(--fs-3);color:var(--text);line-height:1.6;">${escapeHtml(meta.narrative)}</p>`
            : ''
          : `
        <label class="trip-sublabel">О поездке</label>
        <textarea id="tripNarrativeInput" placeholder="Пара слов о том, какой была эта поездка…">${escapeHtml(meta.narrative || '')}</textarea>
        <button id="tripNarrativeSave" class="cancel-edit u-mt6">Сохранить описание</button>
      `
      }
      ${
        orderedEntries.length > 1
          ? `
        <label class="trip-sublabel">Порядок остановок</label>
        <div id="tripOrderList">
          ${orderedEntries
            .map(
              (e, i) => `
            <div class="waypoint-row" data-id="${e.id}">
              <span class="waypoint-index">${i + 1}</span>
              <span class="waypoint-name">${escapeHtml(e.name)}</span>
              ${
                READ_ONLY
                  ? ''
                  : `<div class="waypoint-actions">
                ${arrow('up', 'Выше', '↑', i, i - 1)}
                ${arrow('down', 'Ниже', '↓', i, i + 1)}
              </div>`
              }
            </div>
          `
            )
            .join('')}
        </div>
        ${READ_ONLY ? '' : `<div class="hint">${someByDate ? 'Остановки с разными датами идут по датам — их стрелки выключены. ' : ''}Тот же порядок — в «Истории» и на пунктирной линии пути.</div>`}
      `
          : ''
      }
    </div>
  `;

  container.querySelector('#openStoryBtn').addEventListener('click', () => openTripStory(tripName));
  container.querySelector('#openTripPageBtn').addEventListener('click', () => openTripPage(tripName));

  container.querySelector('.trip-close').addEventListener('click', () => {
    activeTrips.clear();
    buildTripChips();
    applyFilters();
    clearTripCard();
    updateTripUrlHash();
  });

  const coverSelect = container.querySelector('#tripCoverSelect');
  if (coverSelect) {
    coverSelect.addEventListener('change', async () => {
      if (!tripMeta[tripName]) tripMeta[tripName] = {};
      tripMeta[tripName].coverPhoto = coverSelect.value;
      tripsViewMetaChanged();
      await saveData();
      renderTripCard(tripName);
    });
  }

  const narrativeSaveBtn = container.querySelector('#tripNarrativeSave');
  if (narrativeSaveBtn) {
    narrativeSaveBtn.addEventListener('click', async () => {
      const text = container.querySelector('#tripNarrativeInput').value.trim();
      if (!tripMeta[tripName]) tripMeta[tripName] = {};
      tripMeta[tripName].narrative = text;
      const saved = await saveData();
      if (saved) toast('Описание поездки сохранено');
    });
  }

  const orderList = container.querySelector('#tripOrderList');
  if (orderList) {
    orderList.querySelectorAll('.waypoint-row').forEach(row => {
      const entryId = row.dataset.id;
      const upBtn = row.querySelector('[data-act="up"]');
      const downBtn = row.querySelector('[data-act="down"]');
      if (upBtn)
        upBtn.addEventListener('click', async () => {
          await moveTripEntry(tripName, entryId, -1);
        });
      if (downBtn)
        downBtn.addEventListener('click', async () => {
          await moveTripEntry(tripName, entryId, 1);
        });
    });
  }
}

async function moveTripEntry(tripName, entryId, direction) {
  const entries = orderStopsByDate(allEntries.filter(e => e.trip === tripName && e.type !== 'country'));
  const idx = entries.findIndex(e => e.id === entryId);
  const changes = idx < 0 ? [] : swappedTripOrder(entries, idx, direction);
  if (!changes.length) return;
  changes.forEach(([entry, order]) => (entry.tripOrder = order));
  await saveData();
  rebuildAll();
  renderTripCard(tripName);
  if (activeTrips.size === 1) focusTrip(tripName);
}
