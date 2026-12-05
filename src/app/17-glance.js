// ---------- сводка на карте ----------
// Показывает то, что на карте сейчас (v3.24): лента лет (год и режим) и фильтры.
// Рядом тихо — общее число: «22 страны из 46». Без фильтров и на «Все годы» —
// общие числа, как в шапке и паспорте. Раньше сводка всегда считала всё и
// стояла рядом с лентой «К 2015 году · 22 страны» с числом 46.
// Вторая строка привязана ко времени: именно отношение ко «сейчас» делает
// такую сводку живой, а не ещё одним набором чисел.

function glanceTimeLine() {
  // 1) ближайший старт, если записан — это самое живое, что есть
  const upcoming = races
    .filter(r => raceStatus(r) === 'upcoming' && r.date)
    .map(r => ({ r, left: daysUntil(r.date) }))
    .filter(x => x.left !== null && x.left >= 0)
    .sort((a, b) => a.left - b.left)[0];
  if (upcoming) {
    const l = upcoming.left;
    const when = l === 0 ? 'сегодня' : `через ${l} ${daysWord(l)}`;
    return `${escapeHtml(upcoming.r.name)} — <b>${when}</b>`;
  }

  // 2) иначе — сколько прошло с последней поездки
  const visited = allEntries.filter(e => e.status !== 'wishlist' && e.year);
  if (visited.length === 0) return '';
  const withMonth = visited.filter(e => e.month);
  let last = null;
  if (withMonth.length) {
    last = withMonth.reduce((a, b) => (b.year * 12 + b.month > a.year * 12 + a.month ? b : a));
  } else {
    last = visited.reduce((a, b) => (b.year > a.year ? b : a));
  }
  const now = new Date();
  const lastAt = last.year * 12 + (last.month || 6);
  const nowAt = now.getFullYear() * 12 + (now.getMonth() + 1);
  const diff = nowAt - lastAt;
  const where = escapeHtml(last.name);
  if (diff <= 0) return `последняя отметка — <b>${where}</b>`;
  if (diff === 1) return `с последней поездки — <b>месяц</b> · ${where}`;
  if (diff < 12) return `с последней поездки — <b>${diff} ${monthsWord(diff)}</b> · ${where}`;
  const years = Math.floor(diff / 12);
  return `с последней поездки — <b>${years} ${years === 1 ? 'год' : years < 5 ? 'года' : 'лет'}</b> · ${where}`;
}

// Общие числа и строка о времени меняются только с данными — считаем раз на версию
// данных, а не на каждом шаге ленты лет. Страны — общее определение (записи-страны
// плюс дом, src/lib/countries.js); города — вместе с остановками маршрутов, как в
// статистике: иначе под одним словом «городов» стояли бы два разных числа.
let glanceTotalsCache = null;
function glanceTotals() {
  const c = glanceTotalsCache;
  if (c && c.v === dataVersion && c.list === allEntries && c.n === allEntries.length) return c;
  const visited = allEntries.filter(e => e.status !== 'wishlist');
  glanceTotalsCache = {
    v: dataVersion,
    list: allEntries,
    n: allEntries.length,
    visited: visited.length,
    countries: visited.length ? visitedCountries().size : 0,
    cities: distinctCityKeys(getAllCityVisits(visited)).size,
    noteHtml: visited.length ? glanceTimeLine() : ''
  };
  return glanceTotalsCache;
}

const glanceSep = sep => `<span class="glance-sep" aria-hidden="true">${sep}</span>`;
let glanceDrawn = { fullHtml: null, compactHtml: null };
function renderGlance() {
  const bar = document.getElementById('glanceBar');
  if (!bar) return;
  const card = document.getElementById('mapGlance');
  const T = glanceTotals();
  if (T.visited === 0) {
    bar.innerHTML = '';
    glanceDrawn = { fullHtml: null, compactHtml: null };
    if (card) card.style.display = 'none';
    return;
  }
  const view = mapViewNow();
  const parts = mapViewParts(view, T, COUNTRY_LIST.length);
  const fullHtml =
    `<div class="glance-nums">${parts
      .map(
        p =>
          `<span class="glance-num"${p.title ? ` title="${escapeAttr(p.title)}"` : ''}>${escapeHtml(p.n)}<small>${escapeHtml(p.word)}</small>${p.of ? `<small class="glance-of">${escapeHtml(p.of)}</small>` : ''}</span>`
      )
      .join(glanceSep('·'))}</div>` + (T.noteHtml ? `<div class="glance-note">${T.noteHtml}</div>` : '');
  // каждое число со словом — неразрывно; стрелка — внутри последней части, чтобы
  // не уезжать одной на вторую строку
  const chevHtml = ' <span class="mg-chev" aria-hidden="true">▸</span>';
  const compactHtml = parts
    .map(
      (p, i) =>
        `<span class="mg-part"><b>${escapeHtml(p.n)}</b>${escapeHtml(p.word)}${p.of ? ` <span class="mg-of">${escapeHtml(p.of)}</span>` : ''}${i === parts.length - 1 ? chevHtml : ''}</span>`
    )
    .join(glanceSep(' · '));
  // перерисовка — только если числа изменились: при ▶ большинство подшагов их не меняет
  if (fullHtml === glanceDrawn.fullHtml && compactHtml === glanceDrawn.compactHtml) return;
  glanceDrawn = { fullHtml, compactHtml };
  bar.innerHTML = fullHtml;
  // то же — карточкой на карте (в боковой панели полоса больше не показывается)
  if (card) {
    card.style.display = '';
    document.getElementById('mapGlanceFull').innerHTML = '<span class="mg-chev" aria-hidden="true">▾</span>' + fullHtml;
    document.getElementById('mapGlanceCompact').innerHTML = compactHtml;
  }
}

function updateStats() {
  // Счётчики шапки — всегда весь архив, без ленты и фильтров (подпись «Всего»,
  // v3.24): сводка на карте рядом показывает то, что видно сейчас. Считаем как
  // сводка без фильтров: уникальные страны и города (с остановками маршрутов),
  // без планов. Раньше здесь было число записей — «Стран 63» рядом с «37 стран».
  const visited = allEntries.filter(e => e.status !== 'wishlist');
  const countries = visitedCountries().size;
  const cities = distinctCityKeys(getAllCityVisits(visited)).size;
  const routes = visited.filter(e => e.type === 'route' && !isFlight(e));
  const km = routes.reduce((s, r) => s + (r.distanceKm || 0), 0);
  document.getElementById('statCountries').textContent = countries;
  document.getElementById('statCities').textContent = cities;
  document.getElementById('statRoutes').textContent = routes.length;
  document.getElementById('statKm').textContent = km.toFixed(0);
}
