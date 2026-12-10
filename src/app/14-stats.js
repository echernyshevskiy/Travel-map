function updateFilteredStats(precomputedVisible) {
  const visible = precomputedVisible || allEntries.filter(passesFilter);
  const visited = visible.filter(e => e.status !== 'wishlist');

  const years = new Set(visited.map(e => e.year));

  // «месяцев» и «месяцев подряд» считаются только по записям, где указан
  // и год, и месяц — без месяца календарную позицию точно не определить
  const monthKeys = new Set(visited.filter(e => e.year && e.month).map(e => e.year * 12 + e.month));
  const monthsTraveled = monthKeys.size;
  const sortedMonths = [...monthKeys].sort((a, b) => a - b);
  let monthsStreak = sortedMonths.length > 0 ? 1 : 0;
  let curStreak = monthsStreak;
  for (let i = 1; i < sortedMonths.length; i++) {
    curStreak = sortedMonths[i] === sortedMonths[i - 1] + 1 ? curStreak + 1 : 1;
    if (curStreak > monthsStreak) monthsStreak = curStreak;
  }

  // Самый долгий перерыв — обратная величина к серии месяцев подряд.
  // Считаем по тем же ключам, чтобы две цифры не могли разойтись.
  // Разрыв между январём и мартом = один пропущенный месяц, поэтому «−1».
  let longestGap = 0,
    gapFrom = null,
    gapTo = null;
  for (let i = 1; i < sortedMonths.length; i++) {
    const gap = sortedMonths[i] - sortedMonths[i - 1] - 1;
    if (gap > longestGap) {
      longestGap = gap;
      gapFrom = sortedMonths[i - 1];
      gapTo = sortedMonths[i];
    }
  }
  const keyToLabel = k => {
    const y = Math.floor((k - 1) / 12),
      m = k - y * 12;
    return `${monthLabel(m) || m} ${y}`;
  };

  // Страны — общее определение (src/lib/countries.js). Без фильтров — то же число,
  // что в сводке на карте; с фильтрами дом засчитывается, только если среди отобранного есть
  // место в домашней стране (иначе фильтр «Грузия» дал бы две страны).
  const countryKeys = anyFilterActive() ? visitedCountriesIn(visited) : visitedCountries();
  const cityVisits = getAllCityVisits(visited);
  const cityKeys = distinctCityKeys(cityVisits);
  // перелёты считаются отдельно (renderFlightStats): их километры — не пройденные
  const routes = visited.filter(e => e.type === 'route' && !isFlight(e));
  const running = routes.filter(e => e.activity === 'running').length;
  const hiking = routes.filter(e => e.activity === 'hiking').length;
  const cycling = routes.filter(e => e.activity === 'cycling').length;
  const roadtrip = routes.filter(e => e.activity === 'roadtrip').length;
  const totalElevation = routes.reduce((s, r) => s + (r.elevationGain || 0), 0);
  const longest = routes.slice().sort((a, b) => b.distanceKm - a.distanceKm)[0];

  let farthest = null,
    farthestDist = -1;
  cityVisits.forEach(c => {
    if (!HAS_HOME || c.lat == null || c.lng == null) return; // без дома нет точки отсчёта
    const d = haversine([HOME_LOCATION.lat, HOME_LOCATION.lng], [c.lat, c.lng]);
    if (d > farthestDist) {
      farthestDist = d;
      farthest = c;
    }
  });

  document.getElementById('statYearsF').textContent = years.size;
  document.getElementById('statMonthsTraveledF').textContent = monthsTraveled;
  document.getElementById('statMonthsStreakF').textContent = monthsStreak;
  document.getElementById('statGapF').textContent =
    longestGap > 0
      ? `${longestGap} ${countWord(longestGap, 'month')} · ${keyToLabel(gapFrom)} → ${keyToLabel(gapTo)}`
      : sortedMonths.length > 1
        ? 'без перерывов'
        : '—';
  document.getElementById('statCountriesF').textContent = countryKeys.size;
  document.getElementById('statWorldPct').textContent = `${Math.round((countryKeys.size / COUNTRY_LIST.length) * 100)}%`;
  document.getElementById('statCitiesF').textContent = cityKeys.size;
  const citiesNote = document.getElementById('statCitiesNote');
  citiesNote.textContent = routeStopsNote(cityKeys.size - distinctCityKeys(cityVisits.filter(c => !c.fromRoute)).size);
  citiesNote.hidden = !citiesNote.textContent;
  document.getElementById('statRunningF').textContent = running;
  document.getElementById('statHikingF').textContent = hiking;
  document.getElementById('statCyclingF').textContent = cycling;
  document.getElementById('statRoadtripF').textContent = roadtrip;
  document.getElementById('statElevationF').textContent = `${Math.round(totalElevation).toLocaleString('ru-RU')} м`;
  // ведущее число блока «Маршруты» (v3.21): километры по земле, с учётом фильтров;
  // перелёты — отдельно. С v3.28 это единственное место с общими километрами
  const routeKm = document.getElementById('statRouteKmF');
  if (routeKm) routeKm.textContent = Math.round(routes.reduce((s, r) => s + (r.distanceKm || 0), 0)).toLocaleString('ru-RU');
  document.getElementById('statLongestF').innerHTML = longest
    ? `<span class="fig-name">${escapeHtml(longest.name)}</span> · ${formatKm(longest.distanceKm)}`
    : '—';
  renderFlightStats(visited);
  document.getElementById('statHomeF').textContent = homeShownName();
  document.getElementById('statFarthestF').innerHTML = farthest
    ? `<span class="fig-name">${farthest.countryKey ? countryFlag(farthest.countryKey) + ' ' : ''}${escapeHtml(farthest.name)}</span> · ${Math.round(farthestDist).toLocaleString('ru-RU')} км`
    : '—';

  // «Страны по годам» и «Сезонность» (v3.34) — один проход по записям и один по визитам
  const byYear = statsByYear(visited, cityVisits, placeYearOpts());
  renderYearChart(byYear);
  renderSeasonChart(byYear);
  // беговые графики переехали в отдельное окно «Бег» и рисуются при его открытии
  renderContinentStats(countryKeys);

  const countryCounts = {};
  visited
    .filter(e => e.type === 'country')
    .forEach(e => {
      countryCounts[e.name] = (countryCounts[e.name] || 0) + 1;
    });
  const topCountries = Object.entries(countryCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const cityCounts = {};
  uniqueCityVisits(cityVisits).forEach(c => {
    if (c.name.trim().toLowerCase() === HOME_CITY_NAME.toLowerCase()) return; // дом — не «визит», ему тут не место
    const key = c.name.trim();
    cityCounts[key] = (cityCounts[key] || 0) + 1;
  });
  const topCities = Object.entries(cityCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  renderTopList('topCountriesList', topCountries);
  renderTopList('topCitiesList', topCities);
  updateRuRegions(visited);
  renderSeaStats(visited);
  updateHeat(visited);
}

// ---------- «Страны по годам» / «Города по годам» (v3.34) ----------
// Раньше «По годам» считал записи: страна, каждый город, каждый маршрут и перелёт —
// по единице, и подробно записанная поездка весила в разы больше короткой. Теперь
// столбик — число РАЗНЫХ стран (городов) за год по тем же правилам, что сводка
// (src/lib/year-places.js). Тёмная часть — впервые за всю историю (это заменило
// отдельный график «Новых стран в год»), светлая — повторные. Столбики следуют за
// фильтрами, «новая» — нет: «впервые» имеет смысл только относительно всей истории.
const PLACES_MODE_KEY = 'travel-map-places-year';
let placesYearMode = prefGet(PLACES_MODE_KEY) === 'cities' ? 'cities' : 'countries';
let lastByYear = null;

// Ключи городов и первый год каждой страны и города — по всем данным, один раз на
// версию данных (её поднимает rebuildAll), как visitedCountries(). Только читать.
let placeFirstCache = null;
function placeFirstYears() {
  const c = placeFirstCache;
  if (c && c.v === dataVersion && c.list === allEntries && c.n === allEntries.length) return c;
  const all = allEntries.filter(e => e.status !== 'wishlist');
  const visits = getAllCityVisits(all);
  const keyOf = cityKeyer(visits);
  const first = firstYears(all, visits, { homeKey: HOME_COUNTRY_KEY, homeCity: HOME_CITY_NAME, keyOf });
  placeFirstCache = { v: dataVersion, list: allEntries, n: allEntries.length, keyOf, first };
  return placeFirstCache;
}
function placeYearOpts() {
  return { homeKey: HOME_COUNTRY_KEY, homeCity: HOME_CITY_NAME, keyOf: placeFirstYears().keyOf };
}

// «2019 · 6 стран, из них 2 новые», «2019 · 3 города, новых нет», «2004 · 0 стран»
function yearBarText(b, word) {
  const head = `${b.year} · ${b.total} ${countWord(b.total, word)}`;
  if (!b.total) return head;
  if (!b.fresh) return `${head}, новых нет`;
  return `${head}, из них ${b.fresh} ${countWord(b.fresh, word === 'city' ? 'newCity' : 'newCountry')}`;
}

function syncPlacesYearHead() {
  const cities = placesYearMode === 'cities';
  const title = document.getElementById('placesYearTitle');
  if (title) title.textContent = cities ? 'Города по годам' : 'Страны по годам';
  document.querySelectorAll('#placesYearMode [data-places]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.places === placesYearMode)));
}

// Графики пересчитываются при каждом фильтре и правке, а меняются редко: разметку
// трогаем, только если она другая (разбор HTML дороже, чем собрать строку)
function setChartHtml(el, html) {
  if (el.__html === html) return;
  el.innerHTML = html;
  el.__html = html;
}

function renderYearChart(byYear) {
  if (byYear) lastByYear = byYear;
  const container = document.getElementById('yearChart');
  if (!container || !lastByYear) return;
  syncPlacesYearHead();
  const cities = placesYearMode === 'cities';
  const kind = cities ? 'cities' : 'countries';
  const word = cities ? 'city' : 'country';
  const first = placeFirstYears().first[kind];
  const bars = yearBars(lastByYear.years, first, kind);
  const filtered = !!anyFilterActive();
  const note = document.getElementById('placesYearNote');
  if (note) {
    note.hidden = !filtered;
    note.textContent = filtered ? 'С учётом фильтров. «Новые» — впервые за всю историю, фильтры на это не влияют.' : '';
  }
  const hint = document.getElementById('yearChartHint');
  if (bars.length === 0) {
    container.classList.remove('is-dense');
    setChartHtml(container, `<div class="hint" role="listitem">${cities ? 'Пока нет городов с указанным годом' : 'Пока нет стран с указанным годом'}</div>`);
    if (hint) hint.textContent = '';
    return;
  }
  const max = maxOf(bars.map(b => b.total));
  // много лет — подписаны не все (yearChartTicks), график не шире шторки (v3.32);
  // числа над столбиками при многих годах наползают друг на друга — тогда только в подсказке
  const ticks = yearChartTicks(bars.map(b => b.year));
  const dense = bars.length > YEAR_TICKS_ALL;
  container.classList.toggle('is-dense', dense);
  const html = bars
    .map((b, i) => {
      const text = escapeHtml(yearBarText(b, word));
      const h = b.total === 0 ? 0 : Math.max(4, Math.round((b.total / max) * 48));
      // повторные сверху, новые снизу — новые разных лет сравниваются от одной линии
      const parts = b.total
        ? `${b.total > b.fresh ? `<i class="year-bar-repeat" style="flex-grow:${b.total - b.fresh /* html-ok: число */}"></i>` : ''}${b.fresh ? `<i class="year-bar-new" style="flex-grow:${b.fresh /* html-ok: число */}"></i>` : ''}`
        : '';
      return `<div class="year-bar-wrap" role="listitem" title="${text}">
      <span class="sr-only">${text}</span>
      <div class="pace-value-label" aria-hidden="true">${dense ? '' : b.total /* html-ok: число */ || ''}</div>
      <div class="year-bar${b.total ? '' : ' is-zero'}" style="height:${h /* html-ok: число */}px;" aria-hidden="true">${parts}</div>
      <div class="year-bar-label" aria-hidden="true">${ticks[i] ? String(b.year).slice(2) : ''}</div>
    </div>`;
    })
    .join('');
  setChartHtml(container, html);
  if (hint) {
    const best = bars.reduce((a, b) => (b.fresh > a.fresh ? b : a), bars[0]);
    const bits = [];
    // всего стран — то же число, что «Посещено стран» в сводке (без фильтров)
    if (!cities && !filtered) bits.push(`Всего стран: ${visitedCountries().size}`);
    // «больше всего новых» — только когда есть рекорд, а не по одной в каждом году
    if (best.fresh > 1) bits.push(`больше всего новых ${cities ? 'городов' : 'стран'} — в ${best.year} (+${best.fresh})`);
    const t = bits.join(' · ');
    hint.textContent = t ? t[0].toUpperCase() + t.slice(1) : '';
  }
}

// Переключатель «Страны · Города»: выбор запоминается на устройстве
(function placesYearToggle() {
  const box = document.getElementById('placesYearMode');
  if (!box) return;
  box.addEventListener('click', e => {
    const btn = e.target.closest('[data-places]');
    if (!btn || btn.dataset.places === placesYearMode) return;
    placesYearMode = btn.dataset.places === 'cities' ? 'cities' : 'countries';
    prefSet(PLACES_MODE_KEY, placesYearMode);
    renderYearChart();
  });
  syncPlacesYearHead();
})();

// Стандартные дистанции с допуском: GPS почти всегда даёт чуть больше
// официальной длины, плюс тренировочные забеги редко ровно 10,00 км
const RACE_DISTANCES = [
  { key: '5k', ru: '5 км', min: 4.6, max: 5.6 },
  { key: '10k', ru: '10 км', min: 9.4, max: 11.0 },
  { key: 'half', ru: 'Полумарафон', min: 20.0, max: 22.5 },
  { key: 'full', ru: 'Марафон', min: 41.0, max: 44.5 }
];

function renderBestPaces(visited) {
  const container = document.getElementById('bestPaceList');
  const runs = visited.filter(e => e.type === 'route' && e.activity === 'running' && e.durationMin && e.distanceKm);
  const terrainOf = r => r.terrain || guessTerrain(r.distanceKm, r.elevationGain);
  let html = '';
  [
    { key: 'road', ru: 'Шоссе' },
    { key: 'trail', ru: 'Трейл' }
  ].forEach(t => {
    const pool = runs.filter(r => terrainOf(r) === t.key);
    if (pool.length === 0) return;
    const rows = [];
    RACE_DISTANCES.forEach(d => {
      const inBucket = pool.filter(r => r.distanceKm >= d.min && r.distanceKm <= d.max);
      if (inBucket.length === 0) return;
      const best = inBucket.reduce((a, b) => (a.durationMin / a.distanceKm <= b.durationMin / b.distanceKm ? a : b));
      rows.push({ label: d.ru, pace: best.durationMin / best.distanceKm, entry: best, count: inBucket.length });
    });
    if (rows.length === 0) return;
    html +=
      `<div class="hint" style="margin:6px 0 3px;">${t.ru}</div>` +
      rows
        .map(r => {
          const gpk = r.entry.elevationGain != null && r.entry.distanceKm ? ` · ${Math.round(r.entry.elevationGain / r.entry.distanceKm)} м/км` : '';
          return `<div class="stat-row">
        <span>${r.label}${r.count > 1 ? ` <span style="opacity:0.6;">из ${r.count}</span>` : ''}</span>
        <b>${formatPace(r.pace)}</b>
      </div>
      <div class="hint" style="margin:-4px 0 2px;">${escapeHtml(r.entry.name)} · ${formatKm(r.entry.distanceKm)}${gpk} · ${monthLabel(r.entry.month) ? monthLabel(r.entry.month) + ' ' : ''}${r.entry.year}</div>`;
        })
        .join('');
  });
  container.innerHTML = html || `<div class="hint">Нет забегов, попадающих в стандартные дистанции (5 км, 10 км, полумарафон, марафон).</div>`;
}

// Сезонность (v3.34): в скольких годах был выезд в этом месяце — хоть одна запись
// «Посещено» с этим месяцем. Раньше столбик складывал все отметки месяца за все
// годы, и одна подробно записанная поездка перевешивала десять коротких. Теперь
// видно привычку: «Июль · 9 из 12 лет», где 12 — годы, где у записей указан месяц.
function renderSeasonChart(byYear) {
  const container = document.getElementById('seasonChart');
  if (!container) return;
  const counts = byYear.months.map(s => s.size);
  const total = byYear.monthYears;
  const max = maxOf(counts.slice(1));
  if (max === 0) {
    setChartHtml(
      container,
      `<div class="hint" role="listitem" style="grid-column:1/-1;">Ни у одной записи не указан месяц — сезонность посчитать не из чего</div>`
    );
    return;
  }
  const ofYears = `из ${total} ${countWord(total, 'ofYears')}`;
  const html = MONTHS.map(m => {
    const n = counts[m.key];
    const h = n === 0 ? 0 : Math.max(4, Math.round((n / max) * 44));
    const cls = n === 0 ? 'zero' : n === max ? 'peak' : '';
    const text = escapeHtml(`${m.ru} · ${n} ${ofYears}`);
    return `<div class="season-col" role="listitem" title="${text}">
      <span class="sr-only">${text}</span>
      <div class="season-cnt" aria-hidden="true">${n /* html-ok: число */ || ''}</div>
      <div class="season-bar ${cls}" style="height:${h /* html-ok: число */}px;" aria-hidden="true"></div>
      <div class="season-lbl" aria-hidden="true">${m.short}</div>
    </div>`;
  }).join('');
  setChartHtml(container, html);
}

// континенты — по тем же странам, что «Посещено стран» (вместе с домом)
function renderContinentStats(visitedKeys) {
  const container = document.getElementById('continentStats');
  const byContinent = {};
  visitedKeys.forEach(key => {
    const cont = COUNTRY_CONTINENT[key];
    if (!cont) return;
    byContinent[cont] = (byContinent[cont] || 0) + 1;
  });
  container.innerHTML = CONTINENT_ORDER.map(cont => {
    const total = CONTINENT_TOTALS[cont] || 0;
    const count = byContinent[cont] || 0;
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    return `<div class="continent-row">
      <div class="continent-name">${cont}</div>
      <div class="continent-bar-track"><div class="continent-bar-fill" style="width:${pct}%;"></div></div>
      <div class="continent-pct">${count}/${total /* html-ok: число */} · ${pct}%</div>
    </div>`;
  }).join('');
}

function renderTopList(containerId, items) {
  const container = document.getElementById(containerId);
  if (items.length === 0) {
    container.innerHTML = `<div class="hint">Пока нет данных</div>`;
    return;
  }
  container.innerHTML = items
    .map(
      ([name, count], i) => `
    <div class="top-item">
      <span class="top-rank">${i + 1}</span>
      <span class="top-name">${escapeHtml(name)}</span>
      <span class="top-count">${count /* html-ok: число */} ${pluralVisits(count)}</span>
    </div>
  `
    )
    .join('');
}
