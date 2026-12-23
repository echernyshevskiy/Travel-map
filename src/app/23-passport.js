// ---------- passport modal ----------
document.getElementById('openPassportBtn').addEventListener('click', () => {
  passportSearchQuery = '';
  passportSpread = 0; // открываем с обложки, как настоящую книжку
  document.getElementById('passportSearchInput').value = '';
  renderPassport();
  document.getElementById('passportModal').style.display = 'flex';
});

function renderCalendar() {
  const visited = allEntries.filter(e => e.status !== 'wishlist' && e.year);
  const table = document.getElementById('calendarTable');
  if (visited.length === 0) {
    document.getElementById('calendarCount').textContent = '';
    table.innerHTML = `<tr><td style="border:none;color:var(--text-dim);padding:20px 4px;">Пока нет посещённых отметок с указанным годом.</td></tr>`;
    return;
  }
  const minYear = minOf(visited.map(e => e.year));
  const maxYear = maxOf(visited.map(e => e.year));
  const traveled = new Set(visited.filter(e => e.month).map(e => `${e.year}-${e.month}`));

  document.getElementById('calendarCount').textContent =
    `${minYear}–${maxYear} · самолётом отмечен месяц, в котором есть хотя бы одна посещённая точка с указанным месяцем`;

  let html = `<thead><tr><th>Год</th>${MONTHS.map(m => `<th>${m.short}</th>`).join('')}</tr></thead><tbody>`;
  for (let year = minYear; year <= maxYear; year++) {
    html += `<tr><td>${year}</td>`;
    MONTHS.forEach(m => {
      const hit = traveled.has(`${year}-${m.key}`);
      html += `<td class="${hit ? 'traveled' : ''}">${hit ? uiIcon('plane') : ''}</td>`;
    });
    html += `</tr>`;
  }
  html += '</tbody>';
  table.innerHTML = html;
}

document.getElementById('openCalendarBtn').addEventListener('click', () => {
  renderCalendar();
  document.getElementById('calendarModal').style.display = 'flex';
});

// Разделы без находок не занимают место: их названия собираются в одну
// строку «Без замечаний» внизу окна (diagCleanSummary).
let diagCleanTitles = [];
// html-ok-params: title, hint и emptyText — наши постоянные строки; rowHtml собирает строку сам (её подстановки проверяются там, где её пишут)
// Сколько строк раздела выводить разом. Похожие названия считаются парами:
// на 1500 городов с однотипными названиями их было 236 тысяч, и окно
// проверки собирало полмиллиона элементов — открывалось секундами, а телефон
// мог зависнуть. Индексы строк при этом не сдвигаются: кнопки по-прежнему
// указывают в полный список, «Исправить все» работает по всем находкам.
const DIAG_ROW_LIMIT = 50;
// Длинный раздел свёрнут после DIAG_FOLD строк (v3.30): дальше — «Показать ещё N».
// Раздел, который развернули, остаётся развёрнутым, пока окно перерисовывается
// после исправлений (до перезагрузки страницы).
const DIAG_FOLD = 5;
const diagUnfolded = new Set();
// lead — кнопка для всего раздела разом (v3.30): над строками, а не под свёрнутым списком
function buildDiagSection(title, hint, items, emptyText, rowHtml, lead) {
  if (!items.length) {
    diagCleanTitles.push({ title, emptyText });
    return '';
  }
  const n = items.length;
  const shown = n > DIAG_ROW_LIMIT ? items.slice(0, DIAG_ROW_LIMIT) : items;
  const folded = shown.length > DIAG_FOLD + 1 && !diagUnfolded.has(title);
  // строки за пятой — в разметке, но скрыты: номера кнопок указывают в полный список
  const rows = shown.map(rowHtml).map((h, i) => (folded && i >= DIAG_FOLD ? h.replace(/^\s*<div\b/, '<div hidden') : h));
  const more =
    n > shown.length
      ? `<p class="diag-more"${folded ? ' hidden' : ''}>Показаны первые ${shown.length} из ${n.toLocaleString('ru-RU')}. Разберите их — список обновится.</p>`
      : '';
  const rest = shown.length - DIAG_FOLD;
  const unfold = folded
    ? `<button type="button" class="diag-show-more" data-diag-unfold="${escapeAttr(title)}">Показать ещё ${rest.toLocaleString('ru-RU')}</button>`
    : '';
  return `<div class="diag-section">
    <p class="diag-section-title">${title} <span class="diag-count-badge">${n.toLocaleString('ru-RU')}</span></p>
    ${hint ? `<div class="diag-section-hint">${hint}</div>` : ''}
    ${lead || ''}<div class="diag-list">${rows.join('')}</div>${unfold}${more}
  </div>`;
}
// «Страны по годам» (v3.40): городам за год не хватает отметки страны за тот же год.
// Это не ошибка данных — такие отметки приложение выводит само из городов и
// остановок маршрутов, поэтому они не строки замечаний и не входят в число на
// значке (DIAG_BADGE_CATS), а одна свёрнутая группа сверху с кнопкой «Отметить все».
// Список внутри остаётся открытым, пока окно перерисовывается после отметки.
let diagCountryYearsOpen = false;
function buildCountryYearsGroup(items) {
  const title = 'Страны по годам';
  if (!items.length) {
    diagCleanTitles.push({ title, emptyText: 'Для каждого года, где есть города, отмечена и страна.' });
    return '';
  }
  const n = items.length;
  const num = n.toLocaleString('ru-RU');
  const shown = items.slice(0, DIAG_ROW_LIMIT);
  const rows = shown
    .map(
      (m, i) => `<div class="diag-row u-cur-default">
      ${countryFlag(m.countryKey) ? countryFlag(m.countryKey) + ' ' : ''}${escapeHtml(COUNTRY_RU[m.countryKey] || m.countryKey)} · ${+m.year}
      <div class="diag-row-meta">${escapeHtml(m.places.join(', '))}${m.places.length >= 6 ? ' …' : ''}</div>
      ${READ_ONLY ? '' : `<div class="diag-merge"><button data-addcountry-idx="${i}">Отметить страну за ${+m.year}</button></div>`}
    </div>`
    )
    .join('');
  const more = n > shown.length ? `<p class="diag-more">Показаны первые ${shown.length} из ${num}.</p>` : '';
  return `<div class="diag-section diag-years" id="diagCountryYears">
    <p class="diag-section-title">${title}: ${num} ${pluralRu(n, ['отметку', 'отметки', 'отметок'])} можно добавить по вашим городам</p>
    <div class="diag-section-hint">Города за эти годы есть, а страна за этот год не отмечена — из-за этого занижаются топ стран, «новые страны в год» и фильтр по году.</div>
    ${READ_ONLY ? '' : `<div class="diag-bulk"><button type="button" class="cancel-edit u-mt0" id="addAllCountriesBtn">Отметить все (${num})</button></div>`}
    <details${diagCountryYearsOpen ? ' open' : ''}>
      <summary>Показать по одной</summary>
      <div class="diag-list">${rows}</div>${more}
    </details>
  </div>`;
}
// кнопка раздела «У точек маршрута не определена страна»
function wpCountriesLead(routes) {
  const totalPts = routes.reduce((s, e) => s + e.waypointNames.length, 0);
  return `<div class="diag-bulk">
    <button type="button" class="cancel-edit u-mt0" id="fixWpCountriesBtn">Определить страны для ${routes.length} ${routes.length === 1 ? 'маршрута' : 'маршрутов'}</button>
    <div class="hint">Точек всего ${totalPts}. Поиск идёт по одной точке в секунду — займёт около ${Math.ceil((totalPts * 1.1) / 60)} мин. Окно можно не закрывать.</div>
  </div>`;
}
function diagCleanSummary(anyFindings) {
  const n = diagCleanTitles.length;
  if (!n) return '';
  const word = n % 10 === 1 && n % 100 !== 11 ? 'проверка' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'проверки' : 'проверок';
  const lead = anyFindings ? '' : '<p class="diag-all-clean">Замечаний нет — данные в порядке.</p>';
  return `<div class="diag-section diag-clean" id="diagCleanSummary">
    ${lead}<details>
      <summary><span class="diag-count-badge ok" aria-hidden="true">✓</span> Без замечаний: ${n} ${word}</summary>
      <ul class="diag-clean-list">${diagCleanTitles.map(t => `<li><b>${t.title}</b><span>${t.emptyText}</span></li>`).join('')}</ul>
    </details>
  </div>`;
}

// Раздел «Ошибки приложения» — журнал сбоев (src/app/00a-errlog.js). Пуст —
// раздела нет. Только в основной версии: у друзей свой браузер и свой журнал.
function buildErrorLogSection() {
  const list = READ_ONLY ? [] : errorLog.list();
  if (!list.length) return '';
  const rows = list
    .slice()
    .reverse()
    .map(
      x => `<div class="diag-row errlog-row u-cur-default">
      <span class="errlog-where">${escapeHtml(x.where)}</span>${x.n > 1 ? ` <span class="errlog-n">×${+x.n}</span>` : ''}
      <div class="diag-row-meta">${escapeHtml(new Date(x.t).toLocaleString('ru-RU'))} · ${escapeHtml(x.msg)}</div>
    </div>`
    )
    .join('');
  return `<div class="diag-section" id="errorLogSection">
    <p class="diag-section-title">Ошибки приложения <span class="diag-count-badge">${list.length}</span></p>
    <div class="diag-section-hint">Сбои, которые не помешали работе, но могли что-то не показать или не сохранить. Если что-то работает не так — скопируйте список и отправьте Claude. Содержимое записей сюда не попадает.</div>
    <div class="diag-list">${rows}</div>
    <div class="diag-merge errlog-actions"><button type="button" id="errorLogCopyBtn">Скопировать</button><button type="button" id="errorLogClearBtn">Очистить</button></div>
  </div>`;
}
function wireErrorLogSection(container) {
  const copyBtn = container.querySelector('#errorLogCopyBtn');
  const clearBtn = container.querySelector('#errorLogClearBtn');
  if (copyBtn)
    copyBtn.addEventListener('click', async () => {
      const text =
        'Карта путешествий ' +
        appVersionLabel() +
        '\n' +
        navigator.userAgent +
        '\n\n' +
        formatErrorLog(errorLog.list(), t => new Date(t).toLocaleString('ru-RU'));
      let ok = false;
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch (e) {
        // буфер обмена недоступен (файл с диска, старый браузер) — через выделение
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
        document.body.appendChild(ta);
        ta.select();
        try {
          ok = document.execCommand('copy');
        } catch (e2) {
          ok = false;
        }
        ta.remove();
      }
      toast(ok ? 'Список ошибок скопирован' : 'Не удалось скопировать — выделите текст вручную');
    });
  if (clearBtn)
    clearBtn.addEventListener('click', () => {
      errorLog.clear();
      renderDiagnostics();
      toast('Журнал ошибок очищен');
    });
}
function appVersionLabel() {
  const el = document.getElementById('legendVersion');
  return el ? el.textContent.trim() : '';
}

// Отклонённые пары похожих названий: список хранится отдельно от данных,
// чтобы не попадать в экспорт и не путать при переносе на другое устройство.
const DISMISSED_PAIRS_KEY = 'travel-map-dismissed-pairs';
function pairKey(a, b) {
  return [String(a).trim().toLowerCase(), String(b).trim().toLowerCase()].sort().join('||');
}
function readDismissedPairs() {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISSED_PAIRS_KEY) || '[]'));
  } catch (e) {
    return new Set();
  }
}
function dismissPair(a, b) {
  const s = readDismissedPairs();
  s.add(pairKey(a, b));
  prefSet(DISMISSED_PAIRS_KEY, JSON.stringify([...s]));
}
function restoreDismissedPairs() {
  prefRemove(DISMISSED_PAIRS_KEY);
}

// справочник городов по «название|страна» — строится один раз
let diagCityRefCache = null;
function diagCityRef() {
  if (!diagCityRefCache) {
    diagCityRefCache = new Map();
    getWorldCities().forEach(c => {
      const k = normSearch(c.name) + '|' + c.countryKey;
      if (!diagCityRefCache.has(k)) diagCityRefCache.set(k, []);
      diagCityRefCache.get(k).push(c);
    });
  }
  return diagCityRefCache;
}
// Самый быстрый темп бега, который считается правдоподобным, — 2:00 на километр (мировой рекорд
// на марафоне — около 2:50, на километре — около 2:12)
const REAL_PACE_MIN = 2;
function isOddRunPace(e) {
  return e.type === 'route' && e.activity === 'running' && e.durationMin > 0 && e.distanceKm > 0 && e.durationMin / e.distanceKm < REAL_PACE_MIN;
}
function computeDiagnostics() {
  const noMonth = allEntries.filter(e => e.status !== 'wishlist' && e.year && !e.month);

  function findSimilarPairs(names) {
    const pairs = [];
    // Сравнение попарное, то есть квадратичное, а сам расчёт расстояния ещё и
    // не бесплатный. Отсекаем заведомо непохожие по длине: если длины
    // различаются больше чем на 2, расстояние точно больше 2 — считать нечего.
    // Числа — отдельно (v3.30): «Поездка 2015» и «Поездка 2016» — разные поездки,
    // а не опечатка; разные наборы чисел — пару не предлагаем (src/lib/text-distance.js)
    const prepared = names.map(n => ({ n, low: n.toLowerCase(), len: n.length, nums: numbersIn(n).join(' ') }));
    for (let i = 0; i < prepared.length; i++) {
      for (let j = i + 1; j < prepared.length; j++) {
        const a = prepared[i],
          b = prepared[j];
        if (Math.abs(a.len - b.len) > 2) continue;
        if (a.low === b.low || a.nums !== b.nums) continue;
        const maxLen = Math.max(a.len, b.len);
        // допустимое расстояние для этой пары: не больше 2 и не больше 30% длины.
        // если получается 0, совпадение невозможно и считать нечего
        const allowed = Math.min(2, Math.floor(maxLen * 0.3));
        if (allowed < 1) continue;
        const dist = levenshteinWithin(a.low, b.low, allowed); // с порогом — полную таблицу не считаем
        if (dist > 0 && dist <= allowed) pairs.push([a.n, b.n]);
      }
    }
    return pairs;
  }

  const cityNames = [
    ...new Set(
      getAllCityVisits(allEntries)
        .map(c => c.name.trim())
        .filter(Boolean)
    )
  ];
  // Пары вроде «Коломна ↔ Коломбо» — не ошибка: города разные, просто названия
  // созвучны. Без возможности отметить это проверка вечно показывала бы находку,
  // которую нельзя закрыть, и значок на кнопке терял бы смысл.
  const dismissed = readDismissedPairs();
  const similarPairs = findSimilarPairs(cityNames).filter(([a, b]) => !dismissed.has(pairKey(a, b)));

  const tripNames = [
    ...new Set(
      allEntries
        .map(e => e.trip)
        .filter(Boolean)
        .map(t => t.trim())
    )
  ];
  const similarTripPairs = findSimilarPairs(tripNames).filter(([a, b]) => !dismissed.has(pairKey(a, b)));

  const missingCoords = allEntries.filter(
    e =>
      e.type === 'route' &&
      e.waypointNames &&
      e.waypointNames.length > 0 &&
      (!e.waypointCoords || e.waypointCoords.length !== e.waypointNames.length || e.waypointCoords.some(c => !c || c[0] == null))
  );

  const noCountry = allEntries.filter(e => e.type === 'city' && !e.countryKey);
  // записи «Страна» без ключа справочника (v3.26): ни флага, ни печати, ни места в
  // числе стран; key — страна справочника с точно таким названием, если она одна
  const countryNoKey = allEntries.filter(e => e.type === 'country' && !e.countryKey).map(e => ({ entry: e, key: countryKeyByName(e.name, COUNTRY_RU) }));

  function looksLikeUrl(raw) {
    if (!raw) return true; // пусто — не ошибка, просто не заполнено
    try {
      new URL(safeUrl(raw));
      return true;
    } catch (err) {
      return false;
    }
  }
  const brokenLinks = [];
  allEntries.forEach(e => {
    const fields = [
      ['Instagram', e.instagramUrl],
      ['карта', e.mapLinkUrl],
      ['документ', e.docLinkUrl]
    ];
    fields.forEach(([label, value]) => {
      if (value && !looksLikeUrl(value)) brokenLinks.push({ entry: e, label: `${e.name} — ${label}`, value });
    });
    (e.photos || []).forEach((p, i) => {
      if (p && !looksLikeUrl(p)) brokenLinks.push({ entry: e, label: `${e.name} — фото ${i + 1}`, value: p });
    });
  });

  const nonImagePhotos = [];
  allEntries.forEach(e => {
    (e.photos || []).forEach((p, i) => {
      const problem = photoLinkProblem(p);
      if (problem) nonImagePhotos.push({ entry: e, label: `${e.name} — фото ${i + 1}`, reason: problem });
    });
  });

  // Перелёт без поездки, а по датам рядом есть поездка: перелёты часто вносят
  // отдельно (из календаря, списком) и забывают привязать. Уверенно — если
  // перелёт в датах поездки ± 2 дня или в том же месяце, что поездка без точных
  // дат; до недели — тоже предлагается, но без «привязать все»
  const ranges = tripRanges(allEntries);
  const flightTrips = allEntries
    .filter(e => isFlight(e) && !e.trip && e.status !== 'wishlist' && !dismissed.has(pairKey('рейс:' + e.id, 'поездка')))
    .map(e => {
      const t = nearestTrip(ranges, { dateFrom: e.dateFrom || null, year: e.year, month: e.month || null }, 7);
      return t ? { entry: e, ...t, sure: Math.abs(t.off) <= 2 } : null;
    })
    .filter(Boolean)
    .sort((a, b) => (b.entry.dateFrom || `${b.entry.year}`).localeCompare(a.entry.dateFrom || `${a.entry.year}`));
  const flightHasTrip = new Set(flightTrips.map(f => f.entry.id));

  // Похоже на одну поездку. Точных дат в записях нет — только год и месяц,
  // поэтому «рядом по времени» = тот же месяц. Одного этого мало: в один месяц
  // могли быть две разные поездки, поэтому внутри месяца ещё делим по географии.
  const TRIP_CLUSTER_KM = 1200;
  const tripSuggestions = [];
  const byMonth = {};
  allEntries.forEach(e => {
    // перелёт, для которого нашлась поездка, — в разделе выше, не в новой поездке
    if (e.trip || e.status === 'wishlist' || !e.year || !e.month || flightHasTrip.has(e.id)) return;
    const k = `${e.year}-${e.month}`;
    (byMonth[k] = byMonth[k] || []).push(e);
  });
  Object.values(byMonth).forEach(group => {
    if (group.length < 2) return;
    // простая кластеризация: запись присоединяется к кластеру, если она рядом
    // хотя бы с одной его записью
    const pts = group.map(e => ({ e, p: getEntryRepresentativePoint(e) }));
    const clusters = [];
    pts.forEach(item => {
      if (!item.p) {
        // без координат географию не проверить — кладём в общий кластер месяца
        const any = clusters.find(c => c.noGeo);
        if (any) any.items.push(item);
        else clusters.push({ noGeo: true, items: [item] });
        return;
      }
      const near = clusters.find(c => !c.noGeo && c.items.some(x => x.p && haversine(x.p, item.p) <= TRIP_CLUSTER_KM));
      if (near) near.items.push(item);
      else clusters.push({ noGeo: false, items: [item] });
    });
    clusters.forEach(c => {
      if (c.items.length < 2) return;
      const entries = c.items.map(x => x.e);
      // имя предлагаем по стране, если она одна на всю группу
      const keys = [...new Set(entries.map(e => e.countryKey).filter(Boolean))];
      const base = keys.length === 1 ? COUNTRY_RU[keys[0]] || keys[0] : 'Поездка';
      const first = entries[0];
      const suggested = `${base} · ${monthLabel(first.month) || first.month} ${first.year}`;
      tripSuggestions.push({ entries, suggested, month: first.month, year: first.year });
    });
  });

  // Город за год есть, а отметки страны за тот же год нет. Визиты стран
  // считаются по годам, поэтому такой пропуск молча занижает и топ стран,
  // и «новых стран в год», и фильтр по году.
  const countryYearPresent = new Set();
  allEntries.forEach(e => {
    if (e.type === 'country' && e.status !== 'wishlist' && e.countryKey && e.year) {
      countryYearPresent.add(`${e.countryKey}|${e.year}`);
    }
  });
  const missingMap = {};
  const noteMissing = (countryKey, year, label) => {
    if (!countryKey || !year || countryKey === HOME_COUNTRY_KEY) return;
    const k = `${countryKey}|${year}`;
    if (countryYearPresent.has(k)) return;
    if (!missingMap[k]) missingMap[k] = { countryKey, year, places: [], source: null };
    if (missingMap[k].places.length < 6 && !missingMap[k].places.includes(label)) missingMap[k].places.push(label);
  };
  allEntries.forEach(e => {
    if (e.status === 'wishlist' || !e.year) return;
    if (e.type === 'city') {
      noteMissing(e.countryKey, e.year, e.name);
      if (e.countryKey && !missingMap[`${e.countryKey}|${e.year}`]) return;
      if (missingMap[`${e.countryKey}|${e.year}`] && !missingMap[`${e.countryKey}|${e.year}`].source) missingMap[`${e.countryKey}|${e.year}`].source = e;
    } else if (e.type === 'route' && !isFlight(e) && e.waypointCountryKeys && e.waypointNames) {
      e.waypointCountryKeys.forEach((k, i) => {
        noteMissing(k, e.year, e.waypointNames[i]);
        const key = `${k}|${e.year}`;
        if (missingMap[key] && !missingMap[key].source) missingMap[key].source = e;
      });
    }
  });
  const missingCountryYears = Object.values(missingMap).sort((a, b) => b.year - a.year);

  // Маршруты, у точек которых не определена страна. Это влияет не только на
  // поиск: такие точки не дают флага, не попадают в паспорт, в список поездок
  // страны и в статистику по континентам.
  const routesNoWpCountry = allEntries.filter(
    e =>
      e.type === 'route' &&
      !isFlight(e) &&
      e.status !== 'wishlist' &&
      Array.isArray(e.waypointNames) &&
      e.waypointNames.length > 0 &&
      !(e.waypointCountryKeys || []).some(Boolean)
  );

  const dupeGroups = {};
  allEntries.forEach(e => {
    // перелёт туда-обратно по одному маршруту в один месяц — обычное дело:
    // у перелётов с точной датой дубль — только тот же день
    const day = isFlight(e) && e.dateFrom ? '|' + e.dateFrom : '';
    const key = `${e.type}|${e.name.trim().toLowerCase()}|${e.year}|${e.month || 'none'}${day}`;
    (dupeGroups[key] = dupeGroups[key] || []).push(e);
  });
  const duplicateGroups = Object.values(dupeGroups).filter(group => group.length > 1);

  // Бег быстрее 2:00 /км — не рекорд, а сбой в данных (трек с паузой, неверная дистанция или
  // время): в «Год в путешествиях» такой темп не попадает, а здесь его видно (v3.35)
  const oddPace = allEntries.filter(isOddRunPace);

  // Одно место дважды: две отметки городов ближе 15 км в один месяц, но с разными
  // названиями — «Сочи» вручную и «Адлер» из истории, «Петербург» и «Санкт-Петербург».
  // Одинаковые названия — это «Возможные дубли» выше; разные месяцы — разные визиты
  const SAME_SPOT_KM = 15;
  const spotByMonth = {};
  allEntries.forEach(e => {
    if (e.type !== 'city' || e.status === 'wishlist' || !e.year || !e.month || !isFinite(e.lat) || !isFinite(e.lng)) return;
    (spotByMonth[`${e.year}-${e.month}`] = spotByMonth[`${e.year}-${e.month}`] || []).push(e);
  });
  const sameSpot = [];
  const seenSpot = new Set();
  Object.values(spotByMonth).forEach(list => {
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i],
          b = list[j];
        const na = normSearch(a.name),
          nb = normSearch(b.name);
        if (na === nb) continue;
        // скрытая пара — по названиям в алфавитном порядке, чтобы не зависеть от порядка записей
        const [x, y] = [na, nb].sort();
        const key = x + '|' + y + '|' + a.year + '-' + a.month;
        if (seenSpot.has(key) || dismissed.has(pairKey('место:' + x, y))) continue;
        const km = haversine([a.lat, a.lng], [b.lat, b.lng]);
        if (km > SAME_SPOT_KM) continue;
        seenSpot.add(key);
        sameSpot.push({ a, b, km, names: [x, y] });
      }
  });

  // точки маршрута, стоящие подозрительно далеко от остальных точек ТОГО ЖЕ маршрута —
  // типичный симптом неоднозначного геокодирования (например, «Дублин, Ирландия» превратился
  // в «Дублин, Огайо»): сравниваю расстояние каждой точки до центра масс маршрута с медианным
  // расстоянием остальных точек до того же центра, а не с фиксированным порогом — так работает
  // и для компактной поездки по одному городу, и для растянутого автотрипа через полстраны
  const outlierWaypoints = [];
  allEntries.forEach(e => {
    if (e.type !== 'route' || isFlight(e) || !e.waypointCoords || e.waypointNames.length < 3) return;
    const pts = e.waypointCoords.map((c, i) => (c ? { i, lat: c[0], lng: c[1] } : null)).filter(Boolean);
    if (pts.length < 3) return;
    const centroid = [pts.reduce((s, p) => s + p.lat, 0) / pts.length, pts.reduce((s, p) => s + p.lng, 0) / pts.length];
    const distances = pts.map(p => ({ i: p.i, dist: haversine(centroid, [p.lat, p.lng]) }));
    const sorted = distances
      .map(d => d.dist)
      .slice()
      .sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    distances.forEach(d => {
      if (d.dist > 300 && d.dist > median * 4) {
        outlierWaypoints.push({ entry: e, name: e.waypointNames[d.i], dist: d.dist });
      }
    });
  });

  // страна, реально указанная у записи, сверяется с тем, в границы какой страны
  // фактически попадают её координаты (та же геометрия, что для клика по карте).
  // Ловит случаи вроде «страна определилась, но не та» — то, что проверка «без
  // страны» пропускает, ведь там страна как раз есть, просто неверная
  const countryMismatches = [];
  allEntries.forEach(e => {
    if (e.type === 'city' && e.countryKey && e.lat != null && e.lng != null) {
      const feature = findCountryFeature({ lat: e.lat, lng: e.lng });
      const actualKey = feature ? feature.properties.name : null;
      if (actualKey && actualKey !== e.countryKey) {
        countryMismatches.push({
          entry: e,
          label: e.name,
          saved: COUNTRY_RU[e.countryKey] || e.countryKey,
          actual: COUNTRY_RU[actualKey] || actualKey,
          actualKey,
          wpIndex: null
        });
      }
    } else if (e.type === 'route' && !isFlight(e) && e.waypointCoords && e.waypointCountryKeys) {
      e.waypointCoords.forEach((c, i) => {
        const savedKey = e.waypointCountryKeys[i];
        if (!c || c[0] == null || !savedKey) return;
        const feature = findCountryFeature({ lat: c[0], lng: c[1] });
        const actualKey = feature ? feature.properties.name : null;
        if (actualKey && actualKey !== savedKey) {
          countryMismatches.push({
            entry: e,
            label: `${e.waypointNames[i]} (${e.name})`,
            saved: COUNTRY_RU[savedKey] || savedKey,
            actual: COUNTRY_RU[actualKey] || actualKey,
            actualKey,
            wpIndex: i
          });
        }
      });
    }
  });

  const typeLabel = e => (e.type === 'country' ? 'страна' : e.type === 'city' ? 'город' : 'маршрут');

  // Остановки, до которых трек маршрута не доходит ближе 30 км: на карте они
  // остаются в стороне от линии — скорее всего, геокодер нашёл не то место
  const farStops = [];
  allEntries.forEach(e => {
    if (e.type !== 'route' || isFlight(e) || e.isEstimated || !Array.isArray(e.waypointCoords) || !Array.isArray(e.waypointNames)) return;
    const segs = entrySegments(e).filter(s => s.length >= 2);
    if (!segs.length || segs.reduce((n, s) => n + s.length, 0) <= e.waypointCoords.length) return;
    e.waypointCoords.forEach((c, i) => {
      if (!c || !e.waypointNames[i]) return;
      const s = snapToTrack(c, segs, Infinity);
      if (s && s.km > ROUTE_STOP_SNAP_KM) farStops.push({ entry: e, i, name: e.waypointNames[i], km: s.km });
    });
  });
  farStops.sort((a, b) => b.km - a.km);
  // Вместо города — район, муниципалитет или сельсовет
  const adminNames = [];
  allEntries.forEach(e => {
    if (e.type === 'city' && looksLikeAdminArea(e.name)) adminNames.push({ entry: e, i: null, name: e.name, clean: cleanPlaceName(e.name) });
    if (e.type === 'route' && !isFlight(e) && Array.isArray(e.waypointNames))
      e.waypointNames.forEach((n, i) => {
        if (n && looksLikeAdminArea(n)) adminNames.push({ entry: e, i, name: n, clean: cleanPlaceName(n) });
      });
  });
  // Город стоит не там, где одноимённый город справочника той же страны: так
  // бывает, когда геокодер вернул центр области или штата вместо города
  // («Мехико» — центр штата Мехико в 58 км от столицы). На карте точка не на
  // месте, а коллекции и моря город не засчитывают. Порог растёт с размером
  // города: окраина мегаполиса — ещё не ошибка.
  const offCenter = [];
  const cityRef = diagCityRef();
  const checkCenter = (e, i, name, lat, lng, key) => {
    if (!name || lat == null || lng == null || !key || dismissed.has(pairKey('центр:' + e.id, String(i)))) return;
    const refs = cityRef.get(normSearch(cleanPlaceName(name)) + '|' + key);
    if (!refs) return;
    const best = refs.map(c => ({ c, km: haversine([lat, lng], [c.lat, c.lng]) })).sort((a, b) => a.km - b.km)[0];
    if (best.km > Math.min(40, 15 + best.c.pop / 200)) offCenter.push({ entry: e, i, name, ref: best.c, km: best.km });
  };
  allEntries.forEach(e => {
    if (e.type === 'city') checkCenter(e, null, e.name, e.lat, e.lng, e.countryKey);
    else if (e.type === 'route' && !isFlight(e) && Array.isArray(e.waypointNames))
      e.waypointNames.forEach((n, i) => {
        const c = (e.waypointCoords || [])[i];
        if (c) checkCenter(e, i, n, c[0], c[1], (e.waypointCountryKeys || [])[i]);
      });
  });
  offCenter.sort((a, b) => b.km - a.km);
  return {
    offCenter,
    farStops,
    adminNames,
    countryMismatches,
    outlierWaypoints,
    noMonth,
    similarPairs,
    similarTripPairs,
    missingCoords,
    brokenLinks,
    nonImagePhotos,
    duplicateGroups,
    noCountry,
    countryNoKey,
    missingCountryYears,
    routesNoWpCountry,
    tripSuggestions,
    flightTrips,
    sameSpot,
    oddPace,
    typeLabel
  };
}

// какие находки проверки считаются замечаниями для значка на кнопке — чтобы не
// приходилось открывать панель только ради того, чтобы узнать, есть ли что чинить
const DIAG_BADGE_CATS = [
  'offCenter',
  'farStops',
  'adminNames',
  'countryMismatches',
  'outlierWaypoints',
  'noMonth',
  'similarPairs',
  'similarTripPairs',
  'missingCoords',
  'brokenLinks',
  'nonImagePhotos',
  'duplicateGroups',
  'noCountry',
  'countryNoKey',
  'routesNoWpCountry',
  'flightTrips',
  'sameSpot',
  'oddPace'
];

// Значок тревожит только новыми замечаниями (v3.21, src/lib/diag-seen.js): что
// было в окне проверки, когда его открывали, считается просмотренным. Новые —
// ржавый счётчик с их числом; одни просмотренные — тихое число без заливки.
// Если проверку здесь ещё ни разу не открывали (v3.27), «последнего просмотра» нет:
// тогда точкой отсчёта становится первый подсчёт. Раньше без неё все замечания
// считались новыми, и «99+» горело ржавым, пока окно не откроют — у новичка, на
// новом устройстве, да и у владельца, если он туда не заходит.
const DIAG_SEEN_KEY = 'travel-map-diag-seen';
// null — отсчёта ещё нет (проверку здесь не открывали и значок не считали)
function diagSeenKeys() {
  try {
    const raw = localStorage.getItem(DIAG_SEEN_KEY);
    if (raw === null) return null;
    const v = JSON.parse(raw);
    return new Set(Array.isArray(v) ? v : []);
  } catch (e) {
    return new Set();
  }
}
function diagKeysOf(d) {
  return diagIssueKeys(d, DIAG_BADGE_CATS).map(shortKey);
}
// Всё, что сейчас в окне проверки, — просмотрено. После отрисовки окна, чтобы не
// задерживать его открытие; значок рисуем сразу из тех же замечаний, без второго
// полного расчёта проверки.
function markDiagnosticsSeen(d) {
  if (READ_ONLY) return;
  setTimeout(() => {
    try {
      const keys = diagKeysOf(d);
      prefSet(DIAG_SEEN_KEY, JSON.stringify([...new Set(keys)]));
      drawDiagnosticsBadge(keys.length, 0);
    } catch (err) {
      logError('отметка просмотренных замечаний', err);
    }
  }, 0);
}

let diagBadgeTimer = null;
function updateDiagnosticsBadge() {
  // Полная проверка данных стоит десятки миллисекунд и висит на каждом
  // изменении данных — вплоть до переключения сердечка. Откладываем расчёт,
  // чтобы он не задерживал видимое обновление интерфейса.
  if (diagBadgeTimer) clearTimeout(diagBadgeTimer);
  if (booting) {
    idleTask('значок проверки', computeDiagnosticsBadgeNow);
    return;
  }
  diagBadgeTimer = setTimeout(() => {
    diagBadgeTimer = null;
    computeDiagnosticsBadgeNow();
  }, 120);
}

function computeDiagnosticsBadgeNow() {
  const btn = document.getElementById('openDiagnosticsBtn');
  if (!btn || READ_ONLY) return;
  let n = 0,
    fresh = 0;
  try {
    const keys = diagKeysOf(computeDiagnostics());
    n = keys.length;
    const seen = diagSeenKeys();
    if (seen === null) prefSet(DIAG_SEEN_KEY, JSON.stringify([...new Set(keys)]));
    else fresh = countUnseen(keys, seen);
  } catch (err) {
    logError('подсчёт замечаний проверки', err);
  }
  drawDiagnosticsBadge(n, fresh);
}
// n — всего замечаний, fresh — из них новых (ещё не видел в окне проверки)
function drawDiagnosticsBadge(n, fresh) {
  const btn = document.getElementById('openDiagnosticsBtn');
  if (!btn) return;
  const existing = btn.querySelector('.diag-badge');
  if (existing) existing.remove();
  // больше 99 — «99+», полное число в подсказке: шестизначное распирало кнопку в шапке
  if (fresh > 0)
    btn.insertAdjacentHTML(
      'beforeend',
      `<span class="diag-badge" title="${fresh === n ? 'Замечаний: ' + n.toLocaleString('ru-RU') : 'Новых замечаний: ' + fresh.toLocaleString('ru-RU') + ' из ' + n.toLocaleString('ru-RU') /* html-ok: числа */}">${badgeCount(fresh) /* html-ok: badgeCount — цифры и «+» */}</span>`
    );
  else if (n > 0)
    btn.insertAdjacentHTML(
      'beforeend',
      `<span class="diag-badge is-quiet" title="Замечаний: ${n.toLocaleString('ru-RU')}, новых нет">${badgeCount(n) /* html-ok: badgeCount — цифры и «+» */}<span class="sr-only"> — новых нет</span></span>`
    );
  // «Проверка данных» на компьютере — в меню «Данные ▾» (v3.32): то же число на кнопке
  // меню, чтобы его было видно, не открывая меню (на телефоне меню нет — пункт на виду)
  const menuBtn = document.getElementById('openDataMenu');
  if (menuBtn) {
    const old = menuBtn.querySelector('.diag-badge');
    if (old) old.remove();
    const b = btn.querySelector('.diag-badge');
    if (b) menuBtn.appendChild(b.cloneNode(true));
  }
  updateMoreDataDot();
}

function renderDiagnostics() {
  const diag = computeDiagnostics();
  const container = document.getElementById('diagnosticsBody');
  const {
    offCenter,
    farStops,
    adminNames,
    countryMismatches,
    outlierWaypoints,
    noMonth,
    similarPairs,
    similarTripPairs,
    missingCoords,
    brokenLinks,
    nonImagePhotos,
    duplicateGroups,
    noCountry,
    countryNoKey,
    missingCountryYears,
    routesNoWpCountry,
    tripSuggestions,
    flightTrips,
    sameSpot,
    oddPace,
    typeLabel
  } = diag;
  // всё, что сейчас в окне, — просмотрено: значок на кнопке успокаивается (v3.21)
  markDiagnosticsSeen(diag);

  diagCleanTitles = [];
  // не ошибки, а то, что приложение может вывести само, — одной группой над замечаниями
  let html = buildCountryYearsGroup(missingCountryYears);
  html += buildDiagSection(
    'Несовпадение сохранённой и фактической страны',
    'Координаты записи на самом деле попадают в границы другой страны, чем сохранено — обычно значит, что при поиске подтянулся не тот город (например, одноимённый в другой стране).',
    countryMismatches,
    'У всех записей сохранённая страна совпадает с той, где реально находятся координаты.',
    (m, i) => `<div class="diag-row u-cur-default">
      <span class="u-cur-pointer" data-diag-id="${m.entry.id}">${escapeHtml(m.label)}</span>
      <div class="diag-row-meta">записано: ${escapeHtml(m.saved)} · по факту: ${escapeHtml(m.actual)}</div>
      ${READ_ONLY ? '' : `<div class="diag-merge"><button data-fixcountry-idx="${i}">Исправить на «${escapeHtml(m.actual)}»</button></div>`}
    </div>`,
    // все находки этой секции обычно относятся к одной причине (сместившаяся
    // граница, неверно выбранный город), поэтому чинить их по одной утомительно
    countryMismatches.length > 1 && !READ_ONLY
      ? `<div class="diag-bulk"><button type="button" class="cancel-edit u-mt0" id="fixAllCountriesBtn">Исправить все ${countryMismatches.length} на фактическую страну</button></div>`
      : ''
  );
  html += buildDiagSection(
    'Город не на своём месте',
    'Одноимённый город из справочника той же страны — далеко от точки записи. Обычно геокодер вернул центр области или штата вместо самого города: на карте точка не на месте, а коллекции (например, столицы) и моря такой город не засчитывают.',
    offCenter,
    'Все города стоят там же, где одноимённые города справочника.',
    (o, i) => `<div class="diag-row u-cur-default"><span class="u-cur-pointer" data-diag-id="${o.entry.id}">${escapeHtml(cleanPlaceName(o.name))}</span>
      <div class="diag-row-meta">${o.i == null ? 'город' : 'остановка маршрута «' + escapeHtml(o.entry.name) + '»'} · ${Math.round(o.km)} км от центра города ${escapeHtml(o.ref.name)}${o.ref.region ? ' (' + escapeHtml(o.ref.region) + ')' : ''}</div>
      ${!READ_ONLY ? `<div class="diag-merge"><button data-fixcenter="${i}">Перенести в центр города</button><button data-findplace="center:${i}">Выбрать место заново…</button><button data-keepcenter="${i}" title="Точка стоит там, где нужно — больше не показывать">Так и задумано</button></div><div class="diag-find" hidden></div>` : ''}</div>`
  );
  html += buildDiagSection(
    'Точки маршрута далеко от остальных',
    'Похоже на ошибку геокодирования — одноимённый город на другом континенте (например, «Дублин, Огайо» вместо «Дублин, Ирландия»). Откройте маршрут и пересоздайте именно эту точку через поиск, явно выбрав нужную страну из списка вариантов.',
    outlierWaypoints,
    'Все точки маршрутов стоят рядом друг с другом — аномалий не найдено.',
    o =>
      `<div class="diag-row" data-diag-id="${o.entry.id}">${escapeHtml(o.name)}<div class="diag-row-meta">${escapeHtml(o.entry.name)} · ~${Math.round(o.dist).toLocaleString('ru-RU')} км от остальных точек</div></div>`
  );
  html += buildDiagSection(
    'Остановки далеко от трека',
    'Трек маршрута не проходит ближе 30 км от этой остановки, поэтому на карте точка висит в стороне. Чаще всего геокодер нашёл одноимённое место в другой области или стране — откройте маршрут и выберите остановку заново.',
    farStops,
    'Все остановки маршрутов с треками лежат на своих треках.',
    (
      o,
      i
    ) => `<div class="diag-row u-cur-default"><span class="u-cur-pointer" data-diag-id="${o.entry.id}">${escapeHtml(cleanPlaceName(o.name))}</span><div class="diag-row-meta">${escapeHtml(o.entry.name)} · ${Math.round(o.km).toLocaleString('ru-RU')} км от трека</div>
      ${!READ_ONLY ? `<div class="diag-merge"><button data-findplace="far:${i}">Выбрать место заново…</button></div><div class="diag-find" hidden></div>` : ''}</div>`
  );
  html += buildDiagSection(
    'Район вместо города',
    'Геокодер записал административную единицу — район, муниципалитет, сельсовет. Где из названия понятно место, его можно сократить одной кнопкой; остальные лучше выбрать заново через поиск.',
    adminNames,
    'Все названия — населённые пункты.',
    (o, i) => `<div class="diag-row u-cur-default"><span class="u-cur-pointer" data-diag-id="${o.entry.id}">${escapeHtml(o.name)}</span>
      <div class="diag-row-meta">${o.i == null ? 'город' : 'остановка маршрута «' + escapeHtml(o.entry.name) + '»'}</div>
      ${!READ_ONLY ? `<div class="diag-merge">${o.clean && o.clean !== o.name ? `<button data-fixadmin-idx="${i}">Сократить до «${escapeHtml(o.clean)}»</button>` : ''}<button data-findplace="admin:${i}">Найти населённый пункт…</button></div><div class="diag-find" hidden></div>` : ''}</div>`
  );
  html += buildDiagSection(
    'Записи без месяца',
    'Не учитываются в статистике «Месяцев в пути», «Месяцев в пути подряд» и в Календаре.',
    noMonth,
    'У всех посещённых записей с годом указан и месяц.',
    e =>
      `<div class="diag-row" data-diag-id="${e.id}">${escapeHtml(e.name)}<div class="diag-row-meta">${e.year} · ${typeLabel(e) /* html-ok: typeLabel — постоянные подписи типа */}</div></div>`
  );
  html += buildDiagSection(
    'Похожие названия городов',
    'Возможные опечатки — один и тот же город под разными написаниями считается как два разных места.',
    similarPairs,
    'Явных похожих написаний не найдено.',
    ([a, b]) => `<div class="diag-row u-cur-default">${escapeHtml(a)} ↔ ${escapeHtml(b)}
      ${READ_ONLY ? '' : `<div class="diag-merge"><button data-dismiss-a="${escapeAttr(a)}" data-dismiss-b="${escapeAttr(b)}" title="Это разные места — больше не показывать">Это разные места</button></div>`}
    </div>`
  );
  html += buildDiagSection(
    'Похожие названия поездок',
    'Возможные опечатки — одна и та же поездка, записанная чуть по-разному, считается в списке поездок за две. Названия с разными числами («Поход 2015» и «Поход 2016») сюда не попадают.',
    similarTripPairs,
    'Явных похожих названий поездок не найдено.',
    ([a, b]) => `<div class="diag-row u-cur-default">${escapeHtml(a)} ↔ ${escapeHtml(b)}
      ${READ_ONLY ? '' : `<div class="diag-merge"><button data-dismiss-a="${escapeAttr(a)}" data-dismiss-b="${escapeAttr(b)}" title="Это разные поездки — больше не показывать">Это разные поездки</button></div>`}
    </div>`
  );
  html += buildDiagSection(
    'Маршруты без координат точек',
    'Есть названные города, но не сохранены координаты — не попадут в «Самую дальнюю точку» и на PNG-снимок. Откройте запись и нажмите «Обновить координаты точек маршрута».',
    missingCoords,
    'У всех маршрутов с названными городами координаты сохранены.',
    e => `<div class="diag-row" data-diag-id="${e.id}">${escapeHtml(e.name)}<div class="diag-row-meta">${e.year} · ${e.waypointNames.length} точек</div></div>`
  );
  html += buildDiagSection(
    'Возможно нерабочие ссылки',
    'Значение не похоже на ссылку — вероятно, вставлен не тот текст или адрес обрезался при копировании.',
    brokenLinks,
    'Все указанные ссылки похожи на настоящие адреса.',
    b => `<div class="diag-row" data-diag-id="${b.entry.id}">${escapeHtml(b.label)}<div class="diag-row-meta">${escapeHtml(b.value)}</div></div>`
  );
  html += buildDiagSection(
    'Фото не отобразятся',
    'Ссылка ведёт на страницу или альбом, а не на сам файл изображения — в карточках останется пустое место. Нужна прямая ссылка на картинку.',
    nonImagePhotos,
    'Все ссылки на фото ведут прямо на изображения.',
    n => `<div class="diag-row" data-diag-id="${n.entry.id}">${escapeHtml(n.label)}<div class="diag-row-meta">${escapeHtml(n.reason)}</div></div>`
  );
  html += buildDiagSection(
    'Возможные дубли записей',
    'Одинаковый тип, название, год и месяц (если указан) — вероятно, добавлено случайно дважды. Один и тот же город в разные месяцы не считается дублем.',
    duplicateGroups,
    'Явных дублей не найдено.',
    group =>
      `<div class="diag-row" data-diag-id="${group[0].id}">${escapeHtml(group[0].name)}<div class="diag-row-meta">${monthLabel(group[0].month) ? monthLabel(group[0].month) + ' ' : ''}${group[0].year} · ${typeLabel(group[0]) /* html-ok: typeLabel — постоянные подписи типа */} · ${group.length} записи</div></div>`
  );
  html += buildDiagSection(
    'Одно место дважды',
    'Два города ближе 15 км друг от друга в один месяц, но под разными названиями — например, одно внесено вручную, другое из истории Google Maps. Если это одно место, откройте лишнюю запись и удалите её.',
    sameSpot,
    'Нет городов, внесённых дважды под разными названиями.',
    (o, i) => `<div class="diag-row u-cur-default">
      <span class="u-cur-pointer" data-diag-id="${o.a.id}">${escapeHtml(o.a.name)}</span> · <span class="u-cur-pointer" data-diag-id="${o.b.id}">${escapeHtml(o.b.name)}</span>
      <div class="diag-row-meta">${escapeHtml(`${monthLabel(o.a.month) || o.a.month} ${o.a.year}`)} · ${o.km < 1 ? 'меньше 1' : Math.round(o.km)} км друг от друга${
        o.a.trip || o.b.trip
          ? ` · ${escapeHtml(
              [o.a.trip, o.b.trip]
                .filter(Boolean)
                .map(t => '«' + t + '»')
                .join(', ')
            )}`
          : ''
      }</div>
      ${READ_ONLY ? '' : `<div class="diag-merge"><button data-samespot="${i}" title="Это разные места — больше не показывать">Это разные места</button></div>`}
    </div>`
  );
  html += buildDiagSection(
    'Слишком быстрый темп бега',
    `Темп быстрее ${formatPace(REAL_PACE_MIN)} — у людей так не бегают: скорее всего, в треке ошибка во времени или в дистанции. В «Год в путешествиях» и «лучший темп» такие пробежки не попадают.`,
    oddPace,
    'Нереально быстрых пробежек нет.',
    e =>
      `<div class="diag-row" data-diag-id="${e.id}">${escapeHtml(e.name)}<div class="diag-row-meta">${e.year} · ${formatKm(e.distanceKm)} · ${formatPace(e.durationMin / e.distanceKm)}</div></div>`
  );
  html += buildDiagSection(
    'Города без определённой страны',
    'Не удалось сопоставить страну — не будет флага и информации о стране в попапе.',
    noCountry,
    'У всех городов определена страна.',
    e => `<div class="diag-row" data-diag-id="${e.id}">${escapeHtml(e.name)}<div class="diag-row-meta">${e.year}</div></div>`
  );
  html += buildDiagSection(
    'Страна не связана со справочником',
    'Бывает после старого импорта: у записи «Страна» нет страны из справочника. У неё нет флага, печати в паспорте, и она не входит в число стран. Если название точно совпадает со страной справочника — свяжите одной кнопкой, иначе откройте правку и выберите страну.',
    countryNoKey,
    'Все записи «Страна» связаны со справочником.',
    (
      m,
      i
    ) => `<div class="diag-row u-cur-default"><span class="u-cur-pointer" data-diag-id="${escapeAttr(m.entry.id)}">${escapeHtml(m.entry.name || 'Без названия')}</span>
      <div class="diag-row-meta">${escapeHtml(String(m.entry.year || ''))}${m.entry.status === 'wishlist' ? ' · план' : ''}${m.key ? '' : ' · по названию страна не нашлась'}</div>
      ${m.key && !READ_ONLY ? `<div class="diag-merge"><button data-linkcountry="${i}">Связать: ${escapeHtml(COUNTRY_RU[m.key] || m.key)}</button></div>` : ''}
    </div>`
  );
  html += buildDiagSection(
    'У точек маршрута не определена страна',
    'Такие точки не дают флага, не попадают в паспорт, в список поездок страны и не находятся поиском по стране. Обновление заново находит города по их названиям.',
    routesNoWpCountry,
    'У всех маршрутов с точками страны определены.',
    (e, i) => `<div class="diag-row u-cur-default">
      ${escapeHtml(e.name)}
      <div class="diag-row-meta">${e.year || ''} · точек: ${e.waypointNames.length} — ${escapeHtml(e.waypointNames.slice(0, 4).join(', '))}${e.waypointNames.length > 4 ? ' …' : ''}</div>
    </div>`,
    routesNoWpCountry.length && !READ_ONLY ? wpCountriesLead(routesNoWpCountry) : ''
  );
  const dismissedCount = readDismissedPairs().size;
  if (dismissedCount && !READ_ONLY) {
    html += `<div class="u-pad-modal-sm">
      <button class="cancel-edit u-mt0" id="restorePairsBtn">Показать скрытое (${dismissedCount})</button>
    </div>`;
  }
  const flightOff = f =>
    f.by === 'month'
      ? 'тот же месяц, у поездки нет точных дат'
      : f.off === 0
        ? 'в датах поездки'
        : `${Math.abs(f.off)} дн. ${f.off < 0 ? 'до начала' : 'после конца'} поездки`;
  const sureFlights = flightTrips.filter(f => f.sure).length;
  html += buildDiagSection(
    'Перелёт без поездки',
    'Перелёт не привязан к поездке, а по датам рядом есть поездка. Привязанный перелёт виден на странице поездки и встаёт в неё по дате.',
    flightTrips,
    'Все перелёты, у которых рядом по датам есть поездка, к ней привязаны.',
    (
      f,
      i
    ) => `<div class="diag-row u-cur-default"><span class="u-cur-pointer" data-diag-id="${f.entry.id}">${escapeHtml(f.entry.name)}${f.entry.airports ? ` <small class="u-dim">${escapeHtml(f.entry.airports.join(' → '))}</small>` : ''}</span>
      <div class="diag-row-meta">${escapeHtml(f.entry.dateFrom ? formatDateRange(f.entry.dateFrom) : `${monthLabel(f.entry.month) || ''} ${f.entry.year}`.trim())} · «${escapeHtml(f.trip)}» · ${escapeHtml(flightOff(f))}</div>
      ${READ_ONLY ? '' : `<div class="diag-merge"><button data-flighttrip="${i}">Привязать к «${escapeHtml(f.trip)}»</button><button data-flightnotrip="${i}" title="Перелёт не из этой поездки — больше не показывать">Не из поездки</button></div>`}</div>`,
    sureFlights > 1 && !READ_ONLY
      ? `<div class="diag-bulk"><button type="button" class="cancel-edit u-mt0" id="flightTripAllBtn">Привязать все ${sureFlights} — в датах поездки ± 2 дня</button></div>`
      : ''
  );
  html += buildDiagSection(
    'Похоже на одну поездку',
    'Записи одного месяца, расположенные рядом друг с другом и пока не собранные в поездку. Название можно изменить перед объединением.',
    tripSuggestions,
    'Все записи либо уже собраны в поездки, либо не похожи на одну.',
    (s, i) => `<div class="diag-row u-cur-default">
      ${s.entries.map(e => escapeHtml(e.name)).join(' · ')}
      <div class="diag-row-meta">${monthLabel(s.month) || s.month} ${s.year} · записей: ${s.entries.length}</div>
      ${
        READ_ONLY
          ? ''
          : `<div class="diag-merge">
        <input type="text" value="${escapeAttr(s.suggested)}" data-merge-name="${i}" aria-label="Название поездки">
        <button data-merge-idx="${i}">Объединить</button>
      </div>`
      }
    </div>`
  );
  // и группа «Страны по годам»: рядом с ней «Замечаний нет — данные в порядке» звучало бы спором
  const anyFindings = /class="diag-section[" ]/.test(html);
  html += buildErrorLogSection();
  html += diagCleanSummary(anyFindings);

  container.innerHTML = html;
  wireErrorLogSection(container);
  container.querySelectorAll('[data-diag-unfold]').forEach(btn => {
    btn.addEventListener('click', () => {
      const sec = btn.closest('.diag-section');
      diagUnfolded.add(btn.dataset.diagUnfold);
      const first = sec.querySelector(':scope > .diag-list > [hidden]');
      sec.querySelectorAll(':scope > .diag-list > [hidden], :scope > .diag-more[hidden]').forEach(el => (el.hidden = false));
      btn.remove();
      // фокус — на первую открывшуюся строку (её кнопку), а не в никуда
      const target = first && (first.querySelector('button, input, [data-diag-id]') || first);
      if (target) {
        if (!target.matches('button, input')) target.tabIndex = -1;
        target.focus({ preventScroll: true });
      }
    });
  });
  container.querySelectorAll('[data-diag-id]').forEach(row => {
    row.addEventListener('click', () => {
      const entry = allEntries.find(e => e.id === row.dataset.diagId);
      if (!entry) return;
      // сначала правка: ей нужна прокрутка ещё открытого окна
      startEdit(entry, 'diag');
      document.getElementById('diagnosticsModal').style.display = 'none';
    });
  });

  // применяет фактическую страну: у города это поле записи, у маршрута —
  // страна конкретной точки в массиве
  function applyCountryFix(m) {
    if (!m || !m.actualKey) return false;
    if (m.wpIndex === null || m.wpIndex === undefined) {
      m.entry.countryKey = m.actualKey;
    } else {
      if (!Array.isArray(m.entry.waypointCountryKeys)) return false;
      m.entry.waypointCountryKeys[m.wpIndex] = m.actualKey;
    }
    return true;
  }

  // запись «Страна» без ключа — связать со страной справочника по точному названию (v3.26)
  container.querySelectorAll('[data-linkcountry]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const m = countryNoKey[parseInt(btn.dataset.linkcountry, 10)];
      if (!m || !m.key || m.entry.countryKey) return;
      recordBulkAction('связь со справочником', [m.entry], ['countryKey'], []);
      const stampsBefore = stampSnapshot();
      m.entry.countryKey = m.key;
      btn.disabled = true;
      const saved = await saveData();
      rebuildAll();
      renderDiagnostics();
      if (saved) showUndoToast(`«${m.entry.name}» — ${COUNTRY_RU[m.key] || m.key}`);
      if (saved) celebrateNewStamps(stampsBefore);
    });
  });

  container.querySelectorAll('[data-fixcountry-idx]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const m = countryMismatches[parseInt(btn.dataset.fixcountryIdx, 10)];
      if (!m || !m.actualKey) return;
      recordBulkAction('исправление страны', [m.entry], ['countryKey', 'waypointCountryKeys'], []);
      if (!applyCountryFix(m)) return;
      btn.disabled = true;
      const saved = await saveData();
      rebuildAll();
      renderDiagnostics();
      if (saved) showUndoToast(`Страна исправлена: ${m.label} → ${m.actual}`);
    });
  });

  // замена района или далёкой остановки на найденный населённый пункт:
  // поиск начинается с догадки по названию и смещён к прежней точке
  container.querySelectorAll('[data-findplace]').forEach(btn => {
    btn.addEventListener('click', () => {
      const [kind, idx] = btn.dataset.findplace.split(':');
      const o = (kind === 'far' ? farStops : kind === 'center' ? offCenter : adminNames)[parseInt(idx, 10)];
      const box = btn.closest('.diag-row').querySelector('.diag-find');
      if (!o || !box) return;
      if (!box.hidden) {
        box.hidden = true;
        return;
      }
      box.hidden = false;
      const here = o.i == null ? (o.entry.lat != null ? [o.entry.lat, o.entry.lng] : null) : (o.entry.waypointCoords || [])[o.i] || null;
      box.innerHTML = `<div class="search-wrap"><input type="text" autocomplete="off" placeholder="Название посёлка или города" value="${escapeAttr(placeStemGuess(o.name))}">
        <div class="suggest-box" style="display:none;"></div></div>`;
      const inp = box.querySelector('input'),
        sug = box.querySelector('.suggest-box');
      let timer = 0,
        seq = 0,
        found = [];
      // при наборе — встроенный справочник; в сеть — по строке «Искать в сети» (см. offerOnlineSearch)
      const run = online => {
        const q = inp.value.trim();
        if (q.length < 2) {
          sug.style.display = 'none';
          return;
        }
        const my = ++seq;
        suggestOnline.diag = online ? null : () => run(true);
        if (online) sug.innerHTML = '<div class="suggest-empty">Ищу…</div>';
        sug.style.display = 'block';
        (online ? queryNominatimSettlements(q, here) : Promise.resolve(localCitySearch(q, 8, here).map(cityAsMatch)))
          .then(list => {
            if (my !== seq) return;
            found = list.slice(0, 8);
            // без сети поиск идёт по встроенному справочнику — там только города
            const local = online ? (found.length ? found.every(m => m.offline) : navigator.onLine === false || nominatimDown()) : navigator.onLine === false;
            const note = local
              ? '<div class="suggest-empty">Без сети ищу только по встроенному справочнику городов. Сёла и посёлки найдутся, когда появится интернет.</div>'
              : '';
            sug.innerHTML = found.length
              ? found
                  .map(
                    (m, j) =>
                      `<div class="suggest-item" data-place-pick="${j}">${escapeHtml(m.full)}${here ? ` <small class="u-dim">· ${Math.round(haversine(here, [m.lat, m.lng]))} км</small>` : ''}</div>`
                  )
                  .join('') + note
              : note || '<div class="suggest-empty">Ничего не найдено — попробуйте другое написание</div>';
            offerOnlineSearch(sug, 'diag');
          })
          .catch(() => {
            if (my === seq) sug.innerHTML = '<div class="suggest-empty">Поиск недоступен — нужна сеть</div>';
          });
      };
      inp.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => run(false), 150);
      });
      // Enter — в сеть, как в остальных полях поиска места
      inp.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        clearTimeout(timer);
        run(true);
      });
      sug.addEventListener('click', e => {
        const el = e.target.closest('[data-place-pick]');
        if (el) diagReplacePlace(o, found[+el.dataset.placePick]);
      });
      inp.focus();
      // «Найти место» — явная просьба: первый поиск идёт в сеть, дальнейший набор — по справочнику
      run(true);
    });
  });

  // город — в точку одноимённого города справочника; название не меняется
  container.querySelectorAll('[data-fixcenter]').forEach(btn => {
    btn.addEventListener('click', () => {
      const o = offCenter[+btn.dataset.fixcenter];
      if (!o) return;
      btn.disabled = true;
      diagReplacePlace(o, { name: o.i == null ? o.entry.name : o.entry.waypointNames[o.i], lat: o.ref.lat, lng: o.ref.lng, countryKey: o.ref.countryKey });
    });
  });
  container.querySelectorAll('[data-keepcenter]').forEach(btn => {
    btn.addEventListener('click', () => {
      const o = offCenter[+btn.dataset.keepcenter];
      if (!o) return;
      dismissPair('центр:' + o.entry.id, String(o.i));
      renderDiagnostics();
      updateDiagnosticsBadge();
      toast('Больше не показываю — вернуть можно внизу раздела');
    });
  });

  container.querySelectorAll('[data-fixadmin-idx]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const o = adminNames[parseInt(btn.dataset.fixadminIdx, 10)];
      if (!o || !o.clean) return;
      recordBulkAction('сокращение названия', [o.entry], ['name', 'waypointNames'], []);
      if (o.i == null) o.entry.name = o.clean;
      else o.entry.waypointNames[o.i] = o.clean;
      btn.disabled = true;
      const saved = await saveData();
      rebuildAll();
      renderDiagnostics();
      if (saved) showUndoToast(`Название: ${o.name} → ${o.clean}`);
    });
  });

  document.querySelectorAll('[data-dismiss-a]').forEach(btn => {
    btn.addEventListener('click', () => {
      dismissPair(btn.dataset.dismissA, btn.dataset.dismissB);
      renderDiagnostics();
      updateDiagnosticsBadge();
      toast('Пара скрыта — вернуть можно внизу раздела');
    });
  });
  const restoreBtn = document.getElementById('restorePairsBtn');
  if (restoreBtn) {
    restoreBtn.addEventListener('click', () => {
      restoreDismissedPairs();
      renderDiagnostics();
      updateDiagnosticsBadge();
      toast('Скрытые пары возвращены');
    });
  }

  const fixWpBtn = document.getElementById('fixWpCountriesBtn');
  if (fixWpBtn) {
    fixWpBtn.addEventListener('click', async () => {
      fixWpBtn.disabled = true;
      recordBulkAction('определение стран у точек', routesNoWpCountry, ['waypointCoords', 'waypointCountryKeys'], []);
      let doneRoutes = 0,
        failed = 0;
      for (const entry of routesNoWpCountry) {
        const res = await refetchRouteWaypoints(entry, (i, total) => {
          fixWpBtn.textContent = `Маршрут ${doneRoutes + 1} из ${routesNoWpCountry.length}: точка ${i} из ${total}…`;
        });
        failed += res.failCount;
        doneRoutes++;
      }
      const saved = await saveData();
      rebuildAll();
      renderDiagnostics();
      if (saved) showUndoToast(failed ? `Обработано маршрутов: ${doneRoutes}, не найдено точек: ${failed}` : `Страны определены для ${doneRoutes} маршрутов`);
    });
  }

  const fixAllBtn = document.getElementById('fixAllCountriesBtn');
  if (fixAllBtn) {
    fixAllBtn.addEventListener('click', async () => {
      const touched = [...new Set(countryMismatches.map(m => m.entry))];
      recordBulkAction('исправление стран', touched, ['countryKey', 'waypointCountryKeys'], []);
      let n = 0;
      countryMismatches.forEach(m => {
        if (applyCountryFix(m)) n++;
      });
      if (n === 0) return;
      fixAllBtn.disabled = true;
      const saved = await saveData();
      rebuildAll();
      renderDiagnostics();
      if (saved) showUndoToast(`Исправлено записей: ${n}`);
    });
  }

  // запись «Страна» за год по найденному пропуску; контекст берём у записи, которая
  // и выявила пропуск: обычно это та же поездка, с той же целью и компанией
  const addMissingCountry = m => {
    const src = m.source || {};
    const entry = {
      id: genId(),
      type: 'country',
      name: COUNTRY_RU[m.countryKey] || m.countryKey,
      year: m.year,
      month: src.month,
      photos: [],
      notes: '',
      purpose: src.purpose,
      company: src.company,
      community: src.community,
      season: src.season,
      color: DEFAULT_COLOR.country,
      status: 'visited',
      trip: src.trip,
      // по одной в архив: следующая в той же поездке встаёт после предыдущей
      tripOrder: src.trip ? nextTripOrder(src.trip) : undefined,
      countryKey: m.countryKey
    };
    allEntries.push(entry);
    return entry;
  };
  const yearsList = container.querySelector('#diagCountryYears details');
  if (yearsList) yearsList.addEventListener('toggle', () => (diagCountryYearsOpen = yearsList.open));
  container.querySelectorAll('[data-addcountry-idx]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const m = missingCountryYears[parseInt(btn.dataset.addcountryIdx, 10)];
      if (!m) return;
      const entry = addMissingCountry(m);
      recordBulkAction('отметку страны', null, [], [entry.id]);
      btn.disabled = true;
      const saved = await saveData();
      rebuildAll();
      renderDiagnostics();
      if (saved) showUndoToast(`Отмечена страна: ${entry.name}, ${m.year}`);
    });
  });
  // «Отметить все» (v3.30): пачкой — одна запись в хранилище, одна перестройка карты
  // (слои — по разнице: создаются только новые) и одна отмена на всю пачку
  const addAllCountriesBtn = container.querySelector('#addAllCountriesBtn');
  if (addAllCountriesBtn)
    addAllCountriesBtn.addEventListener('click', async () => {
      if (!missingCountryYears.length) return;
      addAllCountriesBtn.disabled = true;
      const ids = missingCountryYears.map(m => addMissingCountry(m).id);
      recordBulkAction(`отметку стран (${ids.length})`, null, [], ids);
      const saved = await saveData();
      rebuildAll();
      renderDiagnostics();
      if (saved) showUndoToast(`Отмечено стран за годы: ${ids.length.toLocaleString('ru-RU')}`);
    });

  // привязать перелёты к поездкам: место в поездке — по дате (tripOrderFor)
  const attachFlights = async list => {
    if (!list.length) return;
    recordBulkAction(
      list.length > 1 ? `привязку перелётов (${list.length})` : 'привязку перелёта',
      list.map(f => f.entry),
      ['trip', 'tripOrder'],
      []
    );
    list
      .slice()
      .sort((a, b) => (a.entry.dateFrom || '').localeCompare(b.entry.dateFrom || ''))
      .forEach(f => {
        f.entry.tripOrder = tripOrderFor(
          allEntries.filter(x => x.trip === f.trip),
          f.entry.dateFrom || null
        );
        f.entry.trip = f.trip;
      });
    const saved = await saveData();
    rebuildAll();
    renderDiagnostics();
    updateDiagnosticsBadge();
    if (saved) showUndoToast(list.length > 1 ? `Привязано перелётов: ${list.length}` : `Перелёт привязан к «${list[0].trip}»`);
  };
  container.querySelectorAll('[data-flighttrip]').forEach(btn => {
    btn.addEventListener('click', () => {
      const f = flightTrips[+btn.dataset.flighttrip];
      btn.disabled = true;
      if (f) attachFlights([f]);
    });
  });
  const allFlightsBtn = container.querySelector('#flightTripAllBtn');
  if (allFlightsBtn)
    allFlightsBtn.addEventListener('click', () => {
      allFlightsBtn.disabled = true;
      attachFlights(flightTrips.filter(f => f.sure));
    });
  container.querySelectorAll('[data-samespot]').forEach(btn => {
    btn.addEventListener('click', () => {
      const o = sameSpot[+btn.dataset.samespot];
      if (!o) return;
      dismissPair('место:' + o.names[0], o.names[1]);
      renderDiagnostics();
      updateDiagnosticsBadge();
    });
  });
  container.querySelectorAll('[data-flightnotrip]').forEach(btn => {
    btn.addEventListener('click', () => {
      const f = flightTrips[+btn.dataset.flightnotrip];
      if (!f) return;
      dismissPair('рейс:' + f.entry.id, 'поездка');
      renderDiagnostics();
      updateDiagnosticsBadge();
      toast('Больше не показываю — вернуть можно кнопкой «Показать скрытое»');
    });
  });

  container.querySelectorAll('[data-merge-idx]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const idx = parseInt(btn.dataset.mergeIdx, 10);
      const s = tripSuggestions[idx];
      if (!s) return;
      const input = container.querySelector(`[data-merge-name="${idx}"]`);
      const name = (input && input.value.trim()) || s.suggested;
      // порядок остановок задаём последовательно, как при добавлении вручную
      recordBulkAction(`объединение в «${name}»`, s.entries, ['trip', 'tripOrder'], []);
      s.entries.forEach(e => {
        e.trip = name;
        e.tripOrder = nextTripOrder(name);
      });
      btn.disabled = true;
      const saved = await saveData();
      rebuildAll();
      renderDiagnostics(); // пересчитываем: эта группа больше не предложение
      if (saved) showUndoToast(`Собрано в поездку «${name}»: ${s.entries.length}`);
    });
  });
}

async function diagReplacePlace(o, m) {
  if (!o || !m) return;
  const e = o.entry;
  const key = m.countryKey || findAnyCountryKeyByRuName(m.country, m.countryCode) || null;
  recordBulkAction('замену места', [e], [...WAYPOINT_GEOMETRY_FIELDS, 'lat', 'lng', 'countryKey'], []);
  let geo = { rebuilt: false };
  if (o.i == null) {
    e.name = m.name;
    e.lat = m.lat;
    e.lng = m.lng;
    if (key) e.countryKey = key;
  } else {
    const oldNames = e.waypointNames.slice();
    const n = e.waypointNames.length;
    e.waypointNames = e.waypointNames.slice();
    e.waypointCoords = (Array.isArray(e.waypointCoords) ? e.waypointCoords : Array(n).fill(null)).slice();
    e.waypointCountryKeys = (Array.isArray(e.waypointCountryKeys) ? e.waypointCountryKeys : Array(n).fill(null)).slice();
    e.waypointNames[o.i] = m.name;
    e.waypointCoords[o.i] = [m.lat, m.lng];
    e.waypointCountryKeys[o.i] = key;
    // у записанного трека линия не меняется, у маршрута «по городам» — перестраивается
    geo = await rebuildRouteGeometry(e, oldNames);
  }
  const saved = await saveData();
  rebuildAll();
  renderDiagnostics();
  updateDiagnosticsBadge();
  if (saved) showUndoToast(`${cleanPlaceName(o.name)} → ${m.name}` + geometryToastSuffix(geo));
}
