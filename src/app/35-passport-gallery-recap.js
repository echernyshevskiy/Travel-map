function where0(v) {
  return (v || '').trim();
}

function buildBioSpreadHtml(allStamps) {
  const visited = allEntries.filter(e => e.status !== 'wishlist' && e.year);
  const visits = getAllCityVisits(visited);
  const cities = distinctCityKeys(visits).size; // уникальные города, а не число визитов
  const stopsNote = routeStopsNote(cities - distinctCityKeys(visits.filter(v => !v.fromRoute)).size);
  const years = visited.map(e => e.year);
  const firstYear = years.length ? minOf(years) : null;
  const lastYear = years.length ? maxOf(years) : null;
  // стран — общее определение (вместе с домом), печатей у дома нет (v3.16)
  const nCountries = visitedCountries().size;
  const pct = Math.round((nCountries / COUNTRY_LIST.length) * 100);
  // у друзей — только страна дома, без города (v3.33, FF3)
  const homeCity = READ_ONLY ? COUNTRY_RU[HOME_COUNTRY_KEY] || '—' : HOME_LOCATION.name.split(',')[0].trim() || '—';

  // «46» рядом с «печатей: 45» на обложке — пояснение, откуда разница (v3.24)
  const homeNote = passportHomeNoStamp(allStamps) ? `${stampsText(allStamps.length)}: дома печать не ставят` : '';
  const fields = [
    ['Стран посещено', String(nCountries), homeNote],
    ['Городов посещено', String(cities), stopsNote],
    ['Доля стран мира', `${pct}%`],
    ['Первая запись', firstYear ? String(firstYear) : '—'],
    ['Последняя поездка', lastYear ? String(lastYear) : '—'],
    ['Дом', homeCity]
  ];

  // машиночитаемая строка — типографский приём, не кодирует ничего реального
  const mrzLine1 = 'TRAVELLER<<MAP' + '<'.repeat(30);
  const mrzLine2 = `${nCountries}COUNTRIES<${cities}CITIES` + '<'.repeat(Math.max(2, 44 - 14 - String(nCountries).length - String(cities).length));

  // Левая страница была почти пустой — под неё отведён раздел, который в
  // настоящих паспортах так и называется: особые отметки.
  const badges = computeBadges();
  const left = `<div class="pp-page left pp-bio-page">
    <div class="pp-page-head"><span>особые отметки</span><span>1</span></div>
    ${
      badges.length
        ? `<div class="pp-badges">${badges
            .map(
              b => `
      <div class="pp-badge">
        <span class="pp-badge-mark">${b.mark /* html-ok: значки — наши постоянные символы */}</span>
        <span class="pp-badge-body"><b>${escapeHtml(b.title)}</b><em>${escapeHtml(b.note)}</em></span>
      </div>`
            )
            .join('')}</div>`
        : `<div style="display:flex;align-items:center;justify-content:center;padding:48px 0;">
          <div class="pp-bio-oval" style="position:static;transform:rotate(-6deg);width:60px;height:38px;font-size:var(--fs-2);">КП</div>
        </div>`
    }
    <div class="pp-page-num">— 1 —</div>
  </div>`;

  const right = `<div class="pp-page right pp-bio-page">
    <div class="pp-page-head"><span>сводка / summary</span><span>2</span></div>
    <div class="pp-bio-top">
      <div class="pp-bio-side">
        <div class="pp-bio-photo"><b>${nCountries}</b><span>стран посещено</span></div>
        <div class="pp-bio-oval">${pct}%</div>
      </div>
      <div class="pp-bio-fields">
        ${fields
          .slice(0, 3)
          .map(
            ([l, v, note]) =>
              `<div class="pp-bio-field"><label>${escapeHtml(l)}</label><div>${escapeHtml(v)}${note ? ` <small class="pp-bio-home">${escapeHtml(note)}</small>` : ''}</div></div>`
          )
          .join('')}
      </div>
    </div>
    <div class="pp-bio-fields">
      ${fields
        .slice(3)
        .map(([l, v]) => `<div class="pp-bio-field"><label>${escapeHtml(l)}</label><div>${escapeHtml(v)}</div></div>`)
        .join('')}
    </div>
    <div class="pp-mrz">${mrzLine1}<br>${mrzLine2}</div>
    <div class="pp-page-num">— 2 —</div>
  </div>`;

  return `<div class="pp-spread">${left}${right}</div>`;
}

const stampsText = n => `${n} ${pluralRu(n, ['печать', 'печати', 'печатей'])}`;

// дом засчитан в странах, но печати у него нет (нет своей записи «Страна»)
function passportHomeNoStamp(allStamps) {
  return visitedCountries().has(HOME_COUNTRY_KEY) && !allStamps.some(s => s.countryKey === HOME_COUNTRY_KEY);
}

function renderPassport() {
  const { all: allStamps, shown: stamps, pages } = passportPages();

  // печатей — по записям-странам; стран — общее число, вместе с домом. У дома печати
  // нет, поэтому стран на одну больше, чем печатей, — так и пишем (v3.24)
  const countries = visitedCountries();
  document.getElementById('passportCount').textContent =
    `${countries.size} ${countWord(countries.size, 'country')} из ${COUNTRY_LIST.length} (${Math.round((countries.size / COUNTRY_LIST.length) * 100)}% мира) · ${stampsText(allStamps.length)}${passportHomeNoStamp(allStamps) ? ': дома печать не ставят' : ''}` +
    (passportSearchQuery ? ` · показано: ${stamps.length}` : '');

  const book = document.getElementById('passportBook');
  const pos = document.getElementById('ppPos');
  const prev = document.getElementById('ppPrev');
  const next = document.getElementById('ppNext');

  // обложка + страница сводки + развороты со штампами
  const spreadsCount = pages.length / 2;
  const totalSpreads = spreadsCount + 2;

  if (passportSpread > totalSpreads - 1) passportSpread = totalSpreads - 1;
  if (passportSpread < 0) passportSpread = 0;

  if (passportSpread === 0) {
    book.innerHTML = `<div class="pp-cover">
      <div class="pp-cover-top">
        <div class="pp-emblem">${PASSPORT_EMBLEM_SVG}</div>
        <div class="pp-cover-country">${READ_ONLY && !FRIENDS_AUTHOR ? escapeHtml(FRIENDS_NO_NAME_TITLE) : 'Карта путешествий'}</div>
      </div>
      <div class="pp-cover-mid">
        <div class="pp-cover-line"></div>
        <div class="pp-cover-title">Паспорт</div>
        <div class="pp-cover-sub">путешественника</div>
        ${FRIENDS_AUTHOR ? `<div class="pp-cover-holder">${escapeHtml(FRIENDS_AUTHOR)}</div>` : ''}
        <div class="pp-cover-line"></div>
      </div>
      <div class="pp-cover-bottom">
        <div class="pp-cover-chip"></div>
        <div class="pp-cover-count">${allStamps.length === 0 ? 'печатей пока нет' : 'печатей: ' + allStamps.length}</div>
      </div>
    </div>`;
    pos.textContent = 'обложка';
  } else if (passportSpread === 1) {
    book.innerHTML = buildBioSpreadHtml(allStamps);
    pos.textContent = 'сводка';
  } else {
    const idx = (passportSpread - 2) * 2;
    book.innerHTML = `<div class="pp-spread">
      ${buildPageHtml(pages[idx], idx + 3, 'left')}
      ${buildPageHtml(pages[idx + 1], idx + 4, 'right')}
    </div>`;
    pos.textContent = `страницы ${idx + 3}–${idx + 4} из ${pages.length + 2}`;
  }

  prev.disabled = passportSpread === 0;
  next.disabled = passportSpread >= totalSpreads - 1;

  if (passportSearchQuery && stamps.length === 0) {
    book.innerHTML = `<div class="hint u-pad20">Ничего не найдено по запросу «${escapeHtml(passportSearchQuery)}».</div>`;
    pos.textContent = '';
    prev.disabled = next.disabled = true;
  }
}

// Галерея показывает и настоящие миниатюры, и ссылки на альбомы: часть фото
// хранится прямыми ссылками на изображения, часть — ссылками на альбом целиком.
// Вторые физически нельзя показать картинкой, поэтому они выводятся отдельной
// плиткой со ссылкой наружу, а не «битой» картинкой.
function galleryHostLabel(url) {
  try {
    return new URL(safeUrl(url)).hostname.replace(/^www\./, '');
  } catch (e) {
    return 'ссылка';
  }
}

function renderGallery() {
  const body = document.getElementById('galleryBody');
  const visible = allEntries.filter(passesFilter);
  // Одна плитка на запись, а не на каждую ссылку: поездка с четырьмя ссылками
  // занимала четыре одинаковые плитки и вытесняла всё остальное.
  // Обложка — первая ссылка, ведущая прямо на изображение; ссылки на альбомы
  // показываем отдельной строкой под подписью, а не отдельными плитками.
  const items = [];
  visible.forEach(e => {
    const photos = (e.photos || []).filter(Boolean);
    if (photos.length === 0) return;
    const cover = photos.find(p => !photoLinkProblem(p)) || null;
    const albums = photos.filter(p => photoLinkProblem(p));
    items.push({ entry: e, cover, albums, total: photos.length, year: e.year || 0 });
  });

  const withCover = items.filter(i => i.cover).length;
  const onlyAlbums = items.length - withCover;
  document.getElementById('galleryCount').textContent =
    items.length === 0
      ? 'Пока нет фотографий'
      : `Записей с фото: ${items.length}` + (withCover ? ` · с обложкой: ${withCover}` : '') + (onlyAlbums ? ` · только ссылки на альбом: ${onlyAlbums}` : '');

  if (items.length === 0) {
    body.innerHTML = `<div class="hint u-pad20">${
      allEntries.some(e => (e.photos || []).length)
        ? 'Под текущие фильтры не попало ни одной записи с фото.'
        : READ_ONLY
          ? 'Записей с фото пока нет.'
          : 'Добавьте ссылку на фото в любую отметку — она появится здесь.'
    }</div>`;
    return;
  }

  items.sort((a, b) => b.year - a.year || a.entry.name.localeCompare(b.entry.name, 'ru'));
  const galYearCounts = new Map();
  items.forEach(x => galYearCounts.set(x.year, (galYearCounts.get(x.year) || 0) + 1));

  let html = '',
    lastYear = null;
  items.forEach(it => {
    if (it.year !== lastYear) {
      if (lastYear !== null) html += '</div>';
      lastYear = it.year;
      html += `<div class="gal-year">${it.year || 'без года'}<span>${galYearCounts.get(it.year) || 0}</span></div><div class="gal-grid">`;
    }
    const e = it.entry;
    const flag = e.type === 'country' || e.type === 'city' ? countryFlag(e.countryKey) : '';
    const cap = `${flag ? flag + '\u00a0' : ''}${escapeHtml(e.name)}`;
    const sub = `${escapeHtml(whenLabel(e))}`;
    const albumLinks = it.albums.length
      ? `<a class="gal-album-link" href="${escapeAttr(safeUrl(it.albums[0]))}" target="_blank" rel="noopener">${listIcon('album')} альбом${it.albums.length > 1 ? ` (${it.albums.length})` : ''} · ${escapeHtml(galleryHostLabel(it.albums[0]))}</a>`
      : '';
    const visual = it.cover
      ? `<img class="gal-thumb" src="${escapeAttr(safeUrl(it.cover))}" alt="" loading="lazy" data-photo>`
      : `<div class="gal-album"><div class="gal-album-icon">${uiIcon('album')}</div><div class="gal-album-label">только альбом<br>${escapeHtml(galleryHostLabel(it.albums[0]))}</div></div>`;
    html += `<div class="gal-item">
      <div ${it.cover ? `data-gal-id="${escapeAttr(e.id)}" style="cursor:pointer;"` : ''}>${visual}</div>
      <div class="gal-cap"${it.cover ? ` data-gal-id="${escapeAttr(e.id)}" style="cursor:pointer;"` : ''}>${cap}<em>${sub}</em></div>
      ${albumLinks}
    </div>`;
  });
  if (lastYear !== null) html += '</div>';
  body.innerHTML = html;
}

// клик по миниатюре — закрыть галерею и перелететь к точке на карте
document.getElementById('galleryBody').addEventListener('click', ev => {
  const item = ev.target.closest('[data-gal-id]');
  if (!item) return;
  const entry = allEntries.find(e => e.id === item.dataset.galId);
  if (!entry) return;
  document.getElementById('galleryModal').style.display = 'none';
  focusEntry(entry);
});
document.getElementById('openGalleryBtn').addEventListener('click', () => {
  renderGallery();
  document.getElementById('galleryModal').style.display = 'flex';
});
document.getElementById('closeGalleryModal').addEventListener('click', () => {
  document.getElementById('galleryModal').style.display = 'none';
});
document.getElementById('galleryModal').addEventListener('click', e => {
  if (e.target.id === 'galleryModal') document.getElementById('galleryModal').style.display = 'none';
});

// Печать выводит весь паспорт целиком, а не текущий разворот: на время печати
// подставляем все развороты подряд, затем возвращаем обычный вид.
document.getElementById('ppPrint').addEventListener('click', () => {
  const book = document.getElementById('passportBook');
  const restore = book.innerHTML;
  const restoreSpread = passportSpread;
  const parts = [];
  const total = passportTotalSpreads();
  for (let s = 0; s < total; s++) {
    passportSpread = s;
    renderPassport();
    // Разрыв страницы вешаем на простой блочный контейнер, а не на сам
    // .pp-spread/.pp-cover: они одновременно ещё и flex-контейнеры для своих
    // колонок, а разрыв страницы на flex-элементе печатные движки поддерживают
    // ненадёжно.
    parts.push(`<div class="pp-print-page">${book.innerHTML}</div>`);
  }
  book.innerHTML = parts.join('');

  // Восстанавливаем ТОЛЬКО по сигналу о завершении печати. Раньше здесь стоял
  // таймер на 1500 мс: на телефоне окно печати открывается асинхронно, PDF
  // формируется в момент нажатия «Сохранить» — заведомо позже. Таймер успевал
  // вернуть один разворот, и в файл попадала только текущая страница.
  let done = false;
  const printMq = window.matchMedia ? window.matchMedia('print') : null;
  const onMqChange = e => {
    if (!e.matches) cleanup();
  };
  const cleanup = () => {
    if (done) return;
    done = true;
    book.innerHTML = restore;
    passportSpread = restoreSpread;
    renderPassport();
    window.removeEventListener('afterprint', cleanup);
    window.removeEventListener('focus', onFocus);
    if (printMq && printMq.removeEventListener) printMq.removeEventListener('change', onMqChange);
  };
  // возврат фокуса означает, что диалог печати закрыт — запасной путь для браузеров,
  // которые не шлют afterprint
  const onFocus = () => {
    setTimeout(cleanup, 400);
  };

  window.addEventListener('afterprint', cleanup);
  window.addEventListener('focus', onFocus);
  if (printMq && printMq.addEventListener) printMq.addEventListener('change', onMqChange);

  window.print();
});

// Итоги года. Считаем по тем же функциям, что и общая статистика, — иначе
// цифры в итогах и в панели разошлись бы, а это худшее, что может случиться
// с таким экраном.
function computeRecap(year) {
  const inYear = allEntries.filter(e => e.year === year && e.status !== 'wishlist');
  const before = allEntries.filter(e => e.year < year && e.status !== 'wishlist');
  // страны года — общее определение (v3.16): записи-страны плюс дом, если в этом
  // году были места в домашней стране; поездка только по дому — одна страна, а не
  // ноль. Дом никогда не «впервые».
  const seenBefore = new Set(before.filter(e => e.type === 'country').map(e => e.countryKey));
  const countries = [...visitedCountriesIn(inYear)];
  const newCountries = countries.filter(k => !seenBefore.has(k) && k !== HOME_COUNTRY_KEY);
  const cityVisits = getAllCityVisits(inYear);
  const cities = distinctCityKeys(cityVisits);
  const routes = inYear.filter(e => e.type === 'route' && !isFlight(e));
  const km = routes.reduce((s, r) => s + (r.distanceKm || 0), 0);
  const flights = inYear.filter(isFlight);
  const flightKm = flights.reduce((s, r) => s + (r.distanceKm || 0), 0);
  const gain = routes.reduce((s, r) => s + (r.elevationGain || 0), 0);
  const months = new Set(inYear.filter(e => e.month).map(e => e.month));
  const longest = routes.slice().sort((a, b) => (b.distanceKm || 0) - (a.distanceKm || 0))[0];
  const trips = new Set(inYear.map(e => e.trip).filter(Boolean));

  // самый частый город года
  const freq = {};
  cityVisits.forEach(c => {
    const k = c.name.trim();
    if (k.toLowerCase() === HOME_CITY_NAME.toLowerCase()) return;
    freq[k] = (freq[k] || 0) + 1;
  });
  const topCity = Object.entries(freq).sort((a, b) => b[1] - a[1])[0];

  // лучший темп бега за год
  const runs = routes.filter(r => r.activity === 'running' && r.durationMin && r.distanceKm && !isOddRunPace(r));
  const bestRun = runs.slice().sort((a, b) => a.durationMin / a.distanceKm - b.durationMin / b.distanceKm)[0];

  // моря года и впервые увиденные
  const seasYear = [...computeSeaStats(inYear).units.keys()];
  const seasBefore = computeSeaStats(before).units;
  const newSeas = seasYear.filter(n => !seasBefore.has(n));

  return {
    year,
    countries,
    newCountries,
    cities,
    km,
    gain,
    months,
    longest,
    trips,
    topCity,
    bestRun,
    seasYear,
    newSeas,
    entries: inYear.length,
    flights: flights.length,
    flightKm
  };
}

function renderRecap() {
  const sel = document.getElementById('recapYear');
  const year = parseInt(sel.value, 10);
  const body = document.getElementById('recapBody');
  // без года делиться нечем: выбор года и картинки спрятаны (v3.51)
  document.querySelector('#recapModal .recap-share').hidden = !year;
  document.getElementById('recapYear').hidden = !year;
  if (!year) {
    body.innerHTML = `<div class="hint recap-empty">Пока нет отметок с годом — итоги года появятся здесь.</div>${
      READ_ONLY ? '' : '<button type="button" class="save-btn u-mt8" id="recapAdd">Добавить отметку</button>'
    }`;
    const add = document.getElementById('recapAdd');
    if (add)
      add.addEventListener('click', () => {
        document.getElementById('recapModal').style.display = 'none';
        openAddFromEmpty();
      });
    return;
  }
  const r = computeRecap(year);
  if (r.entries === 0) {
    body.innerHTML = `<div class="hint recap-empty">За ${year} год отметок нет.</div>`;
    return;
  }
  // Одно главное число — страны года — оттиском на лоскуте паспортной бумаги;
  // остальное — строкой путевого журнала рядом (v3.21). Раньше — шесть
  // одинаковых плиток «число + подпись», и ни одна не была главной.
  const figs = [
    [r.cities.size, countWord(r.cities.size, 'city')],
    [r.trips.size, countWord(r.trips.size, 'trip')],
    [r.months.size, countWord(r.months.size, 'monthOnRoad')]
  ];
  if (r.km >= 1) figs.push([Math.round(r.km).toLocaleString('ru-RU'), 'км в пути']);
  const hi = [];
  if (r.longest) hi.push(['Самый длинный маршрут', `${escapeHtml(r.longest.name)} · ${formatKm(r.longest.distanceKm)}`]);
  if (r.gain > 0) hi.push(['Набор высоты', `${Math.round(r.gain).toLocaleString('ru-RU')} м`]);
  if (r.flights) hi.push(['Перелёты', `${r.flights} · ${Math.round(r.flightKm).toLocaleString('ru-RU')} км в воздухе`]);
  // «Чаще всего … · 1 визит» ничего не говорит — показываем, только если город повторялся
  if (r.topCity && r.topCity[1] > 1) hi.push(['Чаще всего', `${escapeHtml(r.topCity[0])} · ${r.topCity[1]} ${pluralVisits(r.topCity[1])}`]);
  if (r.bestRun) hi.push(['Лучший темп бега', `${formatPace(r.bestRun.durationMin / r.bestRun.distanceKm)}`]);
  if (r.seasYear.length) hi.push(['Моря и океаны', r.seasYear.map(n => escapeHtml(n) + (r.newSeas.includes(n) ? ' <i>(впервые)</i>' : '')).join(', ')]);
  if (r.newCountries.length)
    hi.push(['Новые страны', r.newCountries.map(k => (countryFlag(k) ? countryFlag(k) + '\u00a0' : '') + escapeHtml(COUNTRY_RU[k] || k)).join(', ')]);

  body.innerHTML = `
    <div class="recap-head">
      <div class="recap-card recap-stamp">
        <span class="recap-stamp-year">${year /* html-ok: число */}</span>
        <span class="recap-num">${r.countries.length /* html-ok: число */}</span>
        <span class="recap-label">${countWord(r.countries.length, 'country')}</span>
        <span class="recap-stamp-new">${r.newCountries.length ? `из них впервые — ${r.newCountries.length /* html-ok: число */}` : 'новых нет'}</span>
      </div>
      <ul class="recap-figs">
        ${figs.map(([n, l]) => `<li><b>${n /* html-ok: число */}</b> ${l /* html-ok: слово из countWord */}</li>`).join('')}
      </ul>
    </div>
    ${hi.length ? `<div class="recap-hi stat-grid">${hi.map(([l, v]) => `<div class="stat-row"><span>${l /* html-ok: подписи наши, значения собраны выше с экранированием */}</span><b>${v /* html-ok: подписи наши, значения собраны выше с экранированием */}</b></div>`).join('')}</div>` : ''}
  `;
}

function fillRecapYears() {
  const sel = document.getElementById('recapYear');
  const years = [...new Set(allEntries.filter(e => e.status !== 'wishlist' && e.year).map(e => e.year))].sort((a, b) => b - a);
  sel.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('') || `<option value="">—</option>`;
}

document.getElementById('openRecapBtn').addEventListener('click', () => {
  fillRecapYears();
  renderRecap();
  renderRecapTemplates();
  document.getElementById('recapShare').hidden = !canShareImage();
  document.getElementById('recapModal').style.display = 'flex';
  updateRecapPreview();
});
document.getElementById('recapYear').addEventListener('change', () => {
  renderRecap();
  updateRecapPreview();
});
document.getElementById('closeRecapModal').addEventListener('click', () => {
  document.getElementById('recapModal').style.display = 'none';
});
document.getElementById('recapModal').addEventListener('click', e => {
  if (e.target.id === 'recapModal') document.getElementById('recapModal').style.display = 'none';
});

// Картинки итогов (шаблоны, предпросмотр, «Поделиться», «Скачать») — src/app/35a-recap-cards.js

// перелистнули — новый разворот открывается с начала (v3.21): кнопки стоят под
// разворотом, и раньше прокрутка оставалась внизу, у конца прошлой страницы
function passportToSpreadStart() {
  const book = document.getElementById('passportBook');
  for (let el = book.parentElement; el && el !== document.body; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
      const top = book.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 8;
      if (el.scrollTop > top) el.scrollTop = Math.max(0, top);
    }
  }
}
document.getElementById('ppPrev').addEventListener('click', () => {
  passportSpread--;
  renderPassport();
  passportToSpreadStart();
});
document.getElementById('ppNext').addEventListener('click', () => {
  passportSpread++;
  renderPassport();
  passportToSpreadStart();
});

let homeRegionLayer = null;
