// ---------- найденные перелёты ----------
// Вкладка «Перелёты» в окне импорта: перелёты из истории Google Maps, подсказки
// по уже внесённым поездкам и быстрый ввод текстом собираются в один список с
// галочками. Повторы того, что уже есть в журнале, не отмечены; поездка
// подставляется по датам. Правила — в src/lib/flight-find.js.

let fltCands = [];
let fltGtlFound = null; // перелёты из файлов, выбранных во вкладке «Из истории Google Maps»
const fltCityKey = a => `${a.city}|${a.countryKey || ''}`;
const fltSortKey = c => c.dateFrom || `${c.year}-${String(c.month || 0).padStart(2, '0')}-00`;

// уже внесённые перелёты в виде для сравнения (sameFlight)
function fltKnown() {
  return allEntries.filter(isFlight).map(e => {
    const codes = e.airports || [];
    const A = airportsByCode && airportsByCode.get(codes[0]),
      B = airportsByCode && airportsByCode.get(codes[codes.length - 1]);
    const names = e.waypointNames || [],
      keys = e.waypointCountryKeys || [];
    return {
      fromCity: A ? fltCityKey(A) : `${names[0]}|${keys[0] || ''}`,
      toCity: B ? fltCityKey(B) : `${names[names.length - 1]}|${keys[keys.length - 1] || ''}`,
      dateFrom: e.dateFrom || null,
      year: e.year,
      month: e.month || null
    };
  });
}

// добавить найденное в список: c = { a, b, dateFrom?, year, month?, flightNo?, src, trip?, checked? }
function fltAdd(list) {
  const known = fltKnown();
  const ranges = tripRanges(allEntries);
  let added = 0,
    dups = 0,
    merged = 0;
  list.forEach(c => {
    if (!c.a || !c.b || c.a.code === c.b.code || fltCityKey(c.a) === fltCityKey(c.b) || !c.year) return;
    const k = { fromCity: fltCityKey(c.a), toCity: fltCityKey(c.b), dateFrom: c.dateFrom || null, year: c.year, month: c.month || null };
    const same = fltCands.find(x => sameFlight(x.k, k));
    if (same) {
      // тот же перелёт из другого источника: дополняем точной датой и номером рейса
      if (!same.dateFrom && c.dateFrom) Object.assign(same, { dateFrom: c.dateFrom, year: c.year, month: c.month, k: { ...same.k, ...k } });
      if (!same.flightNo && c.flightNo) same.flightNo = c.flightNo;
      if (!same.trip && c.trip) same.trip = c.trip;
      merged++;
      return;
    }
    const dup = known.some(x => sameFlight(x, k));
    if (dup) dups++;
    const trip = c.trip !== undefined ? c.trip : pickTrip(ranges, k);
    fltCands.push({
      ...c,
      k,
      km: haversine([c.a.lat, c.a.lng], [c.b.lat, c.b.lng]),
      dup,
      trip: trip || '',
      checked: !dup && c.checked !== false
    });
    added++;
  });
  fltCands.sort((x, y) => fltSortKey(x).localeCompare(fltSortKey(y)));
  renderFlt();
  return { added, dups, merged };
}

const FLT_SRC = { gtl: 'из истории', speed: 'по скорости в истории', trip: 'по поездке', text: 'введено' };
function renderFlt() {
  const box = document.getElementById('fltResults');
  if (!fltCands.length) {
    box.innerHTML = '';
    return;
  }
  const trips = Object.entries(tripRanges(allEntries))
    .sort((a, b) => (b[1].from || '').localeCompare(a[1].from || '') || a[0].localeCompare(b[0]))
    .map(([name]) => name);
  const tripOptions = sel =>
    `<option value="">без поездки</option>` +
    trips.map(t => `<option value="${escapeAttr(t)}"${t === sel ? ' selected' : ''}>${escapeHtml(t)}</option>`).join('');
  const byYear = {};
  fltCands.forEach((c, i) => (byYear[c.year] || (byYear[c.year] = [])).push(i));
  const on = fltCands.filter(c => c.checked).length;
  box.innerHTML =
    Object.keys(byYear)
      .sort((a, b) => b - a)
      .map(y => {
        const rows = byYear[y].map(i => {
          const c = fltCands[i];
          const when = c.dateFrom ? formatDateRange(c.dateFrom) : c.month ? `${MONTHS[c.month - 1].short} ${c.year}` : String(c.year);
          const meta = [
            when,
            `${Math.round(c.km).toLocaleString('ru-RU')} км`,
            c.flightNo,
            FLT_SRC[c.src] || '',
            c.transit ? 'возможна пересадка — проверьте' : '',
            c.dup ? 'уже в журнале' : ''
          ]
            .filter(Boolean)
            .join(' · ');
          return `<div class="gtl-row flt-row${c.dup ? ' known' : ''}"><input type="checkbox" data-flt="${i}" ${c.checked ? 'checked' : ''} aria-label="Добавить перелёт">
        <span class="flt-main"><b>${escapeHtml(c.a.code)} → ${escapeHtml(c.b.code)}</b> ${escapeHtml(c.a.city)} — ${escapeHtml(c.b.city)}</span>
        <select data-flt-trip="${i}" aria-label="Поездка">${tripOptions(c.trip)}</select>
        <small>${escapeHtml(meta)}</small></div>`;
        });
        return `<div class="gtl-trip"><div class="gtl-trip-head"><b>${y}</b><span>перелётов: ${byYear[y].length}</span></div>${rows.join('')}</div>`;
      })
      .join('') +
    `<div class="u-pad-modal-top">
      <div class="flt-bulk"><button type="button" class="link-btn" id="fltAll">отметить все новые</button> · <button type="button" class="link-btn" id="fltNone">снять все</button> · <button type="button" class="link-btn" id="fltClear">очистить список</button></div>
      <button class="cancel-edit" id="fltApply" style="margin-top:8px;border-color:var(--amber-dim);color:var(--amber);"${on ? '' : ' disabled'}>Добавить отмеченные (${on})</button>
      <div class="hint">Каждый перелёт — отдельная запись с дугой большого круга. Поездка подставлена по датам, её можно поменять. Всё можно отменить.</div></div>`;
}
document.getElementById('fltResults').addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.flt != null) {
    fltCands[+t.dataset.flt].checked = t.checked;
    const on = fltCands.filter(c => c.checked).length;
    const btn = document.getElementById('fltApply');
    btn.textContent = `Добавить отмеченные (${on})`;
    btn.disabled = !on;
  } else if (t.dataset.fltTrip != null) fltCands[+t.dataset.fltTrip].trip = t.value;
});
document.getElementById('fltResults').addEventListener('click', e => {
  const id = e.target.id;
  if (id === 'fltAll' || id === 'fltNone') {
    fltCands.forEach(c => (c.checked = id === 'fltAll' && !c.dup));
    renderFlt();
  } else if (id === 'fltClear') {
    fltCands = [];
    renderFlt();
    fltStatus('');
  } else if (id === 'fltApply') applyFlt();
});
const fltStatus = text => (document.getElementById('fltStatus').textContent = text);

async function applyFlt() {
  if (READ_ONLY) return;
  const todo = fltCands.filter(c => c.checked);
  if (!todo.length) {
    toast('Отметьте в списке хотя бы один перелёт');
    return;
  }
  const created = [];
  todo.forEach(c => {
    const common = { photos: [], favorite: false, year: c.year, color: DEFAULT_COLOR.route };
    if (c.month) {
      common.month = c.month;
      common.season = seasonForMonth(c.month);
    }
    if (c.dateFrom) common.dateFrom = c.dateFrom;
    if (c.trip) {
      common.trip = c.trip;
      common.tripOrder = tripOrderFor(
        allEntries.filter(x => x.trip === c.trip),
        c.dateFrom
      );
    }
    const e = flightEntryFor(c.a, c.b, common, c.flightNo);
    allEntries.push(e);
    created.push(e.id);
  });
  fltCands = fltCands.filter(c => !c.checked);
  recordBulkAction(`перелёты (${created.length})`, null, [], created);
  const saved = await saveData();
  rebuildAll();
  // оставшиеся (не отмеченные) — сверить с журналом заново
  const rest = fltCands;
  fltCands = [];
  fltAdd(rest.map(({ k, km, dup, ...c }) => ({ ...c, checked: false })));
  if (saved) showUndoToast(`Добавлено перелётов: ${created.length}`);
}

// ---------- источники ----------
// история Google Maps: сегменты «полёт» + слишком быстрые переезды
function fltFromTimeline(segments, points) {
  const found = mergeFound([...segments, ...flightJumps(points)]);
  let noAirport = 0,
    transits = 0;
  const list = [];
  // аэропорты — с поправкой на стоянки до и после, пересадки — по времени (flight-find.js)
  placeFlights(found, points, airportsList).forEach(({ f, a, b, transit }) => {
    if (!a || !b) {
      noAirport++;
      return;
    }
    if (transit) transits++;
    list.push({
      a,
      b,
      dateFrom: f.date,
      year: +f.date.slice(0, 4),
      month: +f.date.slice(5, 7),
      src: f.how === 'type' ? 'gtl' : 'speed',
      transit,
      // с пересадкой как один перелёт добавлять не стоит: впишите участки быстрым вводом
      checked: transit ? false : undefined
    });
  });
  return { list, found: found.length, noAirport, transits };
}
async function fltReadTimelineFiles(files) {
  const segs = [],
    pts = [];
  for (const file of Array.from(files || [])) {
    fltStatus(`Читаю ${file.name}…`);
    await new Promise(r => setTimeout(r, 0));
    try {
      const obj = JSON.parse(await file.text());
      gtlFindFlights(obj).forEach(s => segs.push(s));
      const p = gtlExtract(obj);
      for (let j = 0; j < p.length; j++) pts.push(p[j]);
    } catch (e) {
      toast(`Не удалось прочитать ${file.name}: это не выгрузка хронологии`);
    }
  }
  return { segs, pts };
}
async function fltShowTimeline(segs, pts) {
  try {
    await loadAirports();
  } catch (err) {
    logError('справочник аэропортов', err);
    fltStatus('Справочник аэропортов не загрузился — проверьте сеть и попробуйте ещё раз');
    return;
  }
  const r = fltFromTimeline(segs, pts);
  const { added, dups } = fltAdd(r.list);
  fltStatus(
    r.found
      ? `В истории перелётов: ${r.found}. Новых в списке: ${added - dups}` +
          (dups ? `, уже в журнале: ${dups}` : '') +
          (r.noAirport ? `, без аэропорта рядом (дальше 50 км): ${r.noAirport}` : '') +
          '.' +
          (r.transits ? ` Похоже на перелёт с пересадкой: ${r.transits} — не отмечены; впишите участки быстрым вводом («2019-01-05 SVO ADD CPT»).` : '')
      : 'Перелётов в истории не нашлось: Google отмечает их не всегда. Попробуйте подсказки по поездкам или быстрый ввод.'
  );
}
document.getElementById('fltGtlBtn').addEventListener('click', () => {
  // если файлы уже выбраны во вкладке истории — берём перелёты оттуда
  if (fltGtlFound) {
    fltShowTimeline(fltGtlFound.segs, fltGtlFound.pts);
    return;
  }
  document.getElementById('fltGtlInput').click();
});
document.getElementById('fltGtlInput').addEventListener('change', async e => {
  const files = e.target.files;
  if (files && files.length) {
    const { segs, pts } = await fltReadTimelineFiles(files);
    await fltShowTimeline(segs, pts);
  }
  e.target.value = '';
});

// подсказки по поездкам: большие прыжки между остановками
document.getElementById('fltTripsBtn').addEventListener('click', async () => {
  try {
    await loadAirports();
  } catch (err) {
    logError('справочник аэропортов', err);
    fltStatus('Справочник аэропортов не загрузился — проверьте сеть');
    return;
  }
  const list = tripHops(allEntries, HAS_HOME ? HOME_LOCATION : null, 600).map(h => ({
    a: nearestAirport(airportsList, h.from[0], h.from[1], 150),
    b: nearestAirport(airportsList, h.to[0], h.to[1], 150),
    dateFrom: h.dateFrom,
    year: h.year,
    month: h.month,
    trip: h.trip,
    src: 'trip',
    // короткие прыжки могли быть поездом или машиной — их отмечаете сами
    checked: h.km >= 1000
  }));
  const { added, dups, merged } = fltAdd(list);
  // у прыжка в глушь (дальше 150 км от аэропорта) подсказки нет
  const noAirport = list.filter(c => !c.a || !c.b).length;
  const tail = noAirport ? ` Без аэропорта в 150 км: ${noAirport}.` : '';
  fltStatus(
    (list.length && !added && merged
      ? `Подсказки по поездкам уже в списке (совпали с найденным: ${merged}).`
      : list.length && !added
        ? 'Новых подсказок по поездкам нет.'
        : list.length
          ? `Подсказок по поездкам: ${added}${dups ? `, из них уже в журнале: ${dups}` : ''}. Прыжки короче 1000 км не отмечены — могли быть поездом или машиной.`
          : 'В поездках не нашлось прыжков длиннее 600 км без перелёта.') + tail
  );
});

// быстрый ввод текстом
document.getElementById('fltParseBtn').addEventListener('click', async () => {
  const text = document.getElementById('fltText').value;
  if (!text.trim()) {
    fltStatus('Впишите перелёты: «2026-09-12 SVO TGD», по одному дню на строку');
    return;
  }
  try {
    await loadAirports();
  } catch (err) {
    logError('справочник аэропортов', err);
    fltStatus('Справочник аэропортов не загрузился — проверьте сеть');
    return;
  }
  const { legs, errors } = parseFlightText(text, code => airportsByCode.has(code));
  const { added, dups } = fltAdd(
    legs.map(l => ({
      a: airportsByCode.get(l.from),
      b: airportsByCode.get(l.to),
      dateFrom: l.dateFrom,
      year: l.year,
      month: l.month,
      flightNo: l.flightNo,
      src: 'text'
    }))
  );
  fltStatus(
    `Разобрано перелётов: ${legs.length}` +
      (added - dups < legs.length ? ` (новых в списке: ${added - dups})` : '') +
      (dups ? `, уже в журнале: ${dups}` : '') +
      (errors.length ? `. Не понял ${errors.length} — строка ${errors.map(e => `${e.line}: ${e.msg}`).join('; строка ')}` : '.')
  );
  if (!errors.length) document.getElementById('fltText').value = '';
});

// открыть окно импорта сразу на вкладке «Перелёты» (из формы перелёта)
function openFlightFinder() {
  document.getElementById('openPhotoImportBtn').click();
  const tab = document.querySelector('[data-imp-tab="flights"]');
  if (tab) tab.click();
}
document.getElementById('openFlightFinderBtn').addEventListener('click', openFlightFinder);
