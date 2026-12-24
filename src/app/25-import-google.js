// ---------- импорт истории местоположений Google Maps ----------
// Поддерживаем все виды выгрузки: новая с Android (Timeline.json:
// semanticSegments), с iPhone (location-history.json: массив сегментов с
// «geo:» координатами) и старый Google Takeout (Semantic Location History с
// timelineObjects и сырой Records.json). Из точек собираем «стоянки» в городах,
// стоянки вне дома — в поездки, а дальше как при импорте из фото: проверка,
// что уже отмечено, и добавление отмеченного.
const GTL_HOME_KM = 40; // дом и окрестности не считаем поездкой
const GTL_CITY_KM = 25; // точка относится к городу из справочника, если до него не дальше
const GTL_TRIP_GAP_H = 48; // разрыв больше двух суток — новая поездка
let gtlTrips = [];
let gtlShown = 30;
// город из справочника для точки — по сетке 1°, без перебора всех 4,7 тыс. городов
let gtlGrid = null;
// Насколько далеко от центра точка ещё «в этом городе»: у Москвы и Калуги —
// пригороды и аэропорт, у маленького города — только он сам. Иначе дача в 20 км
// от Дедовска называлась бы Дедовском; такая точка остаётся без названия, и его
// подбирает геокодер — с настоящим именем деревни или посёлка
const gtlCityRadiusKm = pop => (pop >= 1000 ? 25 : pop >= 300 ? 15 : pop >= 100 ? 10 : 6);
function gtlNearestCity(lat, lng, maxKm, byPop) {
  if (!gtlGrid) {
    gtlGrid = new Map();
    getWorldCities().forEach(c => {
      const k = Math.floor(c.lat) + ':' + Math.floor(c.lng);
      if (!gtlGrid.has(k)) gtlGrid.set(k, []);
      gtlGrid.get(k).push(c);
    });
  }
  let best = null,
    bestD = maxKm;
  const la = Math.floor(lat),
    lo = Math.floor(lng);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      (gtlGrid.get(la + i + ':' + (lo + j)) || []).forEach(c => {
        const d = haversine([lat, lng], [c.lat, c.lng]);
        if (byPop && d > gtlCityRadiusKm(c.pop || 0)) return;
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      });
    }
  return best;
}
function gtlBuildTrips(samples) {
  samples.sort((a, b) => a.t - b.t);
  // прореживаем путь: одна точка на 20 минут, стоянки (visit) — все
  const thin = [];
  let lastT = -Infinity;
  samples.forEach(p => {
    if (p.visit || p.t - lastT >= 20 * 60000) {
      thin.push(p);
      lastT = p.t;
    }
  });
  const stays = [];
  let cur = null;
  thin.forEach(p => {
    if (haversine([p.lat, p.lng], [HOME_LOCATION.lat, HOME_LOCATION.lng]) <= GTL_HOME_KM) {
      cur = null;
      return;
    }
    const c = gtlNearestCity(p.lat, p.lng, GTL_CITY_KM, true);
    const key = c ? 'c:' + c.name + ':' + c.lat.toFixed(2) : 'g:' + Math.round(p.lat * 4) / 4 + ':' + Math.round(p.lng * 4) / 4;
    if (cur && cur.key === key && p.t - cur.end < 18 * 3600000) {
      cur.end = Math.max(cur.end, p.end);
      cur.n++;
      if (p.visit) cur.visitMin += (p.end - p.t) / 60000;
      return;
    }
    cur = {
      key,
      name: c ? c.name : null,
      region: c ? c.region : '',
      lat: c ? c.lat : p.lat,
      lng: c ? c.lng : p.lng,
      exact: !!c,
      countryKey: c ? c.countryKey : null,
      start: p.t,
      end: p.end,
      n: 1,
      visitMin: p.visit ? (p.end - p.t) / 60000 : 0
    };
    stays.push(cur);
  });
  // проезд мимо (короче трёх часов без остановки) — не визит
  const kept = stays.filter(s => s.end - s.start >= 3 * 3600000 || s.visitMin >= 60);
  kept.forEach(s => {
    if (!s.countryKey) {
      const f = findCountryFeature({ lat: s.lat, lng: s.lng });
      s.countryKey = f ? f.properties.name : null;
    }
  });
  // поездки
  const trips = [];
  let tr = null;
  kept.forEach(s => {
    if (!tr || s.start - tr.to > GTL_TRIP_GAP_H * 3600000) {
      tr = { from: s.start, to: s.end, places: [] };
      trips.push(tr);
    }
    tr.to = Math.max(tr.to, s.end);
    const same = tr.places.find(p => p.key === s.key);
    if (same) {
      same.to = Math.max(same.to, s.end);
      same.hours += (s.end - s.start) / 3600000;
    } else
      tr.places.push({
        key: s.key,
        name: s.name,
        region: s.region,
        lat: s.lat,
        lng: s.lng,
        exact: s.exact,
        countryKey: s.countryKey,
        from: s.start,
        to: s.end,
        hours: (s.end - s.start) / 3600000
      });
  });
  return trips.reverse(); // свежие сверху
}
// уже отмечено? Город — рядом (30 км) или с тем же названием в тот же месяц ±1;
// страна — запись страны в том же году
function gtlKnownPlace(p) {
  // месяц визита — по местному времени места, а не часам устройства (Новый год в другом поясе)
  const day = localDateAt(p.from, p.lng) || new Date(p.from).toISOString().slice(0, 10);
  const y = +day.slice(0, 4),
    m = +day.slice(5, 7);
  // тот же месяц ± 1, в том числе через Новый год (декабрь — январь); без месяца — тот же год
  const near = getAllCityVisits(allEntries.filter(e => e.status !== 'wishlist')).some(v => {
    if (v.month ? Math.abs(v.year * 12 + v.month - (y * 12 + m)) > 1 : v.year !== y) return false;
    if (v.lat != null && haversine([v.lat, v.lng], [p.lat, p.lng]) <= 30) return true;
    return p.name && normSearch(v.name) === normSearch(p.name);
  });
  return near;
}
function gtlKnownCountry(k, from, lng) {
  const y = +(localDateAt(from, lng) || new Date(from).toISOString()).slice(0, 4);
  return allEntries.some(e => e.type === 'country' && e.countryKey === k && e.status !== 'wishlist' && e.year === y);
}
const gtlFmtRange = (a, b) => {
  const da = new Date(a),
    db = new Date(b);
  const o = { day: 'numeric', month: 'short' };
  return da.toDateString() === db.toDateString()
    ? da.toLocaleDateString('ru-RU', { ...o, year: 'numeric' })
    : da.getFullYear() === db.getFullYear()
      ? `${da.toLocaleDateString('ru-RU', o)} — ${db.toLocaleDateString('ru-RU', { ...o, year: 'numeric' })}`
      : `${da.toLocaleDateString('ru-RU', { ...o, year: 'numeric' })} — ${db.toLocaleDateString('ru-RU', { ...o, year: 'numeric' })}`;
};
function gtlTripTitle(t) {
  const foreign = [...new Set(t.places.map(p => p.countryKey).filter(k => k && k !== HOME_COUNTRY_KEY))];
  const d = new Date(t.from);
  const when = `${monthLabel(d.getMonth() + 1) || ''} ${d.getFullYear()}`.trim();
  if (foreign.length === 1) return `${COUNTRY_RU[foreign[0]] || foreign[0]}, ${when}`;
  const names = t.places.map(p => p.name).filter(Boolean);
  return names.length ? `${names.slice(0, 2).join(' — ')}${names.length > 2 ? ' и др.' : ''}, ${when}` : `Поездка, ${when}`;
}
function renderGtl() {
  const box = document.getElementById('gtlResults');
  const yearSel = document.getElementById('gtlYear');
  const hide = document.getElementById('gtlHideKnown').checked;
  const year = yearSel.value;
  gtlTrips.forEach(t => {
    t.places.forEach(p => {
      p.known = gtlKnownPlace(p);
    });
    // дата страны — первый день в ней, а не начало поездки (Казань 28 декабря →
    // Тбилиси 3 января: Грузия — январь нового года); галочка, снятая вручную, сохраняется
    const prev = new Map((t.countries || []).map(c => [c.key, c]));
    t.countries = [...new Set(t.places.map(p => p.countryKey).filter(k => k && k !== HOME_COUNTRY_KEY))].map(k => {
      const first = t.places.filter(p => p.countryKey === k).reduce((a, p) => (p.from < a.from ? p : a));
      return { key: k, from: first.from, lng: first.lng, known: gtlKnownCountry(k, first.from, first.lng), on: prev.has(k) ? prev.get(k).on : undefined };
    });
  });
  // поездка на те же дни уже внесена — места пойдут в неё, а не в новую
  const ranges = tripRanges(allEntries);
  gtlTrips.forEach(t => {
    const lng = t.places[0] ? t.places[0].lng : 0;
    t.existing = overlapTrip(
      ranges,
      localDateAt(t.from, lng),
      localDateAt(t.to, lng),
      t.places.map(p => [p.lat, p.lng])
    );
  });
  let list = gtlTrips.filter(t => year === 'all' || new Date(t.from).getFullYear() === +year);
  if (hide) list = list.filter(t => t.places.some(p => !p.known) || t.countries.some(c => !c.known));
  const total = list.length;
  list = list.slice(0, gtlShown);
  if (!total) {
    box.innerHTML = `<div class="hint u-pad-modal">${gtlTrips.length ? 'Всё из этой выборки уже есть на карте.' : 'Поездок вне дома не нашлось.'}</div>`;
    return;
  }
  box.innerHTML =
    list
      .map(t => {
        const ti = gtlTrips.indexOf(t);
        const rows = [];
        t.countries.forEach((c, ci) => {
          if (hide && c.known) return;
          rows.push(
            `<label class="gtl-row${c.known ? ' known' : ''}"><input type="checkbox" data-gtl-c="${ti}:${ci}" ${(c.on != null ? c.on : !c.known) ? 'checked' : ''}> ${countryFlag(c.key)} <span style="flex:1;">${escapeHtml(COUNTRY_RU[c.key] || c.key)} — страна</span>${c.known ? '<small>уже есть</small>' : ''}</label>`
          );
        });
        t.places.forEach((p, pi) => {
          if (hide && p.known) return;
          rows.push(`<div class="gtl-row${p.known ? ' known' : ''}"><input type="checkbox" data-gtl-p="${ti}:${pi}" ${(p.on != null ? p.on : !p.known && !!p.name) ? 'checked' : ''} aria-label="Добавить">
        <input type="text" data-gtl-name="${ti}:${pi}" value="${escapeAttr(p.name || '')}" placeholder="${p.named ? escapeAttr('впишите название' + (p.hint ? ' (' + p.hint + ')' : '')) : 'определяю место…'}">
        <small>${escapeHtml(gtlFmtRange(p.from, p.to))}${p.known ? ' · уже есть' : ''}</small></div>`);
        });
        return `<div class="gtl-trip"><div class="gtl-trip-head"><b>${t.countries.map(c => countryFlag(c.key)).join('')} ${escapeHtml(gtlFmtRange(t.from, t.to))}</b>
      <span>мест: ${t.places.length}</span></div>${rows.join('')}
      <label class="gtl-tripname"><input type="checkbox" data-gtl-trip="${ti}" ${(t.tripOn != null ? t.tripOn : t.places.length > 1 || !!t.existing) ? 'checked' : ''}> поездка
        <input type="text" data-gtl-tripname="${ti}" value="${escapeAttr(t.tripName != null ? t.tripName : t.existing || gtlTripTitle(t))}"></label>${
          t.existing && (t.tripName == null || t.tripName === t.existing)
            ? '<div class="hint gtl-existing">Эта поездка уже есть — места добавятся в неё по датам.</div>'
            : ''
        }</div>`;
      })
      .join('') +
    `<div class="u-pad-modal-top">
      ${total > gtlShown ? `<button class="cancel-edit u-mt0" id="gtlMore">Показать ещё ${Math.min(30, total - gtlShown)} из ${total - gtlShown}</button>` : ''}
      <button class="cancel-edit" id="gtlApply" style="margin-top:8px;border-color:var(--amber-dim);color:var(--amber);">Добавить отмеченное</button>
      <div class="hint">Города добавятся с месяцем и годом визита, отмеченные «поездка» — объединятся в поездку с этим названием. Всё можно отменить.</div></div>`;
  box.querySelectorAll('[data-gtl-name]').forEach(inp =>
    inp.addEventListener('input', () => {
      const [ti, pi] = inp.dataset.gtlName.split(':').map(Number);
      const p = gtlTrips[ti].places[pi];
      p.name = inp.value.trim();
      const cb = box.querySelector(`[data-gtl-p="${ti}:${pi}"]`);
      if (cb && p.name) cb.checked = p.on = true;
    })
  );
  box.querySelectorAll('[data-gtl-tripname]').forEach(inp =>
    inp.addEventListener('input', () => {
      gtlTrips[+inp.dataset.gtlTripname].tripName = inp.value;
    })
  );
  const more = document.getElementById('gtlMore');
  if (more)
    more.addEventListener('click', () => {
      gtlShown += 30;
      renderGtl();
      gtlNameUnknown();
    });
  document.getElementById('gtlApply').addEventListener('click', applyGtl);
}
// галочки запоминаются в gtlTrips: список перерисовывается («Показать ещё»,
// фильтры, названия мест по ходу), и снятая галочка не должна вернуться
document.getElementById('gtlResults').addEventListener('change', e => {
  const d = e.target.dataset || {};
  if (d.gtlC) {
    const [ti, ci] = d.gtlC.split(':').map(Number);
    gtlTrips[ti].countries[ci].on = e.target.checked;
  } else if (d.gtlP) {
    const [ti, pi] = d.gtlP.split(':').map(Number);
    gtlTrips[ti].places[pi].on = e.target.checked;
  } else if (d.gtlTrip) gtlTrips[+d.gtlTrip].tripOn = e.target.checked;
});
// названия для мест вне справочника (деревни, нацпарки) — у геокодера, по одному.
// Новый запрос во время работы не теряется: после текущего прохода — ещё один;
// новый файл обрывает проход по старому (gtlRun)
let gtlNaming = false,
  gtlNamingAgain = false,
  gtlRun = 0;
async function gtlNameUnknown() {
  if (gtlNaming) {
    gtlNamingAgain = true;
    return;
  }
  gtlNaming = true;
  const run = gtlRun;
  let pending = false;
  // поле, в котором сейчас печатают, не перерисовываем — иначе пропадёт фокус
  const typing = () =>
    document.activeElement && document.activeElement.closest && document.activeElement.closest('#gtlResults') && document.activeElement.type === 'text';
  try {
    const year = document.getElementById('gtlYear').value;
    const todo = [];
    gtlTrips
      .slice()
      .filter(t => year === 'all' || new Date(t.from).getFullYear() === +year)
      .slice(0, gtlShown)
      .forEach(t =>
        t.places.forEach(p => {
          if (!p.name && !p.named) todo.push(p);
        })
      );
    const status = document.getElementById('gtlStatus');
    for (let i = 0; i < todo.length; i++) {
      if (run !== gtlRun) return;
      const p = todo[i];
      p.named = true;
      status.textContent = `Определяю названия мест: ${i + 1} из ${todo.length}…`;
      try {
        const r = await reverseGeocode(p.lat, p.lng, true);
        if (r && r.name) {
          p.name = r.name;
          if (r.countryKey) p.countryKey = r.countryKey;
        }
      } catch (e) {
        /* нет сети или геокодер не ответил — подсказка ниже */
      }
      if (!p.name) {
        // геокодер недоступен — подскажем ближайший город той же страны, но название не подставляем
        const c = gtlNearestCity(p.lat, p.lng, 150);
        if (c && (!p.countryKey || c.countryKey === p.countryKey)) p.hint = `рядом: ${c.name}, ${Math.round(haversine([p.lat, p.lng], [c.lat, c.lng]))} км`;
      }
      if (i % 3 === 2 || i === todo.length - 1) {
        if (typing()) pending = true;
        else renderGtl();
      }
    }
    if (pending) renderGtl();
    status.textContent = gtlSummary;
  } finally {
    gtlNaming = false;
    if (gtlNamingAgain) {
      gtlNamingAgain = false;
      if (run === gtlRun) gtlNameUnknown();
    }
  }
}
let gtlSummary = '';
async function handleGtlFiles(files) {
  const status = document.getElementById('gtlStatus');
  const list = Array.from(files || []);
  if (!list.length) return;
  document.getElementById('gtlResults').innerHTML = '';
  gtlTrips = [];
  gtlShown = 30;
  gtlRun++;
  gtlNamingAgain = false;
  const bar = document.getElementById('gtlProgress');
  bar.style.display = 'block';
  bar.value = 0;
  const samples = [],
    flightSegs = [];
  document.getElementById('gtlFlightsHint').style.display = 'none';
  for (let i = 0; i < list.length; i++) {
    status.textContent = `Читаю ${list[i].name}${list.length > 1 ? ` (${i + 1} из ${list.length})` : ''}…`;
    await new Promise(r => setTimeout(r, 0));
    try {
      const text = await list[i].text();
      const obj = JSON.parse(text);
      const pts = gtlExtract(obj);
      // перелёты из того же файла — для вкладки «Перелёты» (34b-flight-finder.js)
      gtlFindFlights(obj).forEach(f => flightSegs.push(f));
      for (let j = 0; j < pts.length; j++) samples.push(pts[j]);
    } catch (e) {
      toast(`Не удалось прочитать ${list[i].name}: это не выгрузка хронологии`);
    }
    bar.value = ((i + 1) / list.length) * 0.7;
  }
  if (!samples.length) {
    bar.style.display = 'none';
    status.textContent =
      'В файле не нашлось точек с координатами и временем. Нужен Timeline.json, location-history.json или файлы из Semantic Location History.';
    return;
  }
  status.textContent = `Точек: ${samples.length.toLocaleString('ru-RU')}. Собираю поездки…`;
  await new Promise(r => setTimeout(r, 0));
  gtlTrips = gtlBuildTrips(samples);
  fltGtlFound = { segs: flightSegs, pts: samples };
  gtlShowFlightsHint(mergeFound([...flightSegs, ...flightJumps(samples)]).length);
  bar.value = 1;
  setTimeout(() => {
    bar.style.display = 'none';
  }, 800);
  const years = [...new Set(gtlTrips.map(t => new Date(t.from).getFullYear()))].sort((a, b) => b - a);
  const sel = document.getElementById('gtlYear');
  sel.innerHTML =
    `<option value="all">все годы (${gtlTrips.length})</option>` +
    years.map(y => `<option value="${y}">${y} (${gtlTrips.filter(t => new Date(t.from).getFullYear() === y).length})</option>`).join('');
  // много лет истории — начинаем с последнего года, чтобы не утонуть в списке
  sel.value = gtlTrips.length > 40 && years.length ? String(years[0]) : 'all';
  document.getElementById('gtlFilters').style.display = gtlTrips.length ? 'flex' : 'none';
  const first = samples.reduce((m, p) => Math.min(m, p.t), Infinity),
    last = samples.reduce((m, p) => Math.max(m, p.t), 0);
  gtlSummary = `Точек: ${samples.length.toLocaleString('ru-RU')} · ${new Date(first).getFullYear()}–${new Date(last).getFullYear()} · ${HAS_HOME ? 'поездок вне дома' : 'поездок'}: ${gtlTrips.length}`;
  status.textContent = gtlSummary;
  // без дома отбрасывать нечего (v3.43) — говорим об этом прямо
  document.getElementById('gtlNoHome').hidden = HAS_HOME;
  renderGtl();
  gtlNameUnknown();
}
function gtlShowFlightsHint(n) {
  const el = document.getElementById('gtlFlightsHint');
  el.style.display = n ? '' : 'none';
  if (!n) return;
  el.innerHTML = `✈ В истории есть перелёты: ${n}. <button type="button" class="link-btn" id="gtlToFlights">Посмотреть и добавить в журнал →</button>`;
  document.getElementById('gtlToFlights').addEventListener('click', () => {
    document.querySelector('[data-imp-tab="flights"]').click();
    fltShowTimeline(fltGtlFound.segs, fltGtlFound.pts);
  });
}
async function applyGtl() {
  if (READ_ONLY) return;
  const box = document.getElementById('gtlResults');
  const created = [];
  const base = { photos: [], purpose: 'tourism', status: 'visited', favorite: false };
  // страна за год — одна отметка, даже если за раз добавляются две поездки в неё
  const countryYears = new Set();
  gtlTrips.forEach((t, ti) => {
    const tripOn = box.querySelector(`[data-gtl-trip="${ti}"]`);
    const tripName = tripOn && tripOn.checked ? (t.tripName != null ? t.tripName : t.existing || gtlTripTitle(t)).trim() || null : null;
    const note = `Из истории Google Maps: ${gtlFmtRange(t.from, t.to)}`;
    (t.countries || []).forEach((c, ci) => {
      const cb = box.querySelector(`[data-gtl-c="${ti}:${ci}"]`);
      if (!cb || !cb.checked) return;
      const day = localDateAt(c.from, c.lng) || new Date(c.from).toISOString().slice(0, 10);
      const year = +day.slice(0, 4),
        month = +day.slice(5, 7);
      if (countryYears.has(c.key + '|' + year)) return;
      countryYears.add(c.key + '|' + year);
      const e = {
        ...base,
        id: genId(),
        type: 'country',
        name: COUNTRY_RU[c.key] || c.key,
        countryKey: c.key,
        year,
        month,
        season: seasonForMonth(month),
        color: DEFAULT_COLOR.country,
        notes: note
      };
      if (tripName) {
        e.trip = tripName;
        e.tripOrder = nextTripOrder(tripName);
      }
      allEntries.push(e);
      created.push(e.id);
    });
    t.places.forEach((p, pi) => {
      const cb = box.querySelector(`[data-gtl-p="${ti}:${pi}"]`);
      if (!cb || !cb.checked || !p.name) return;
      const d = new Date(p.from);
      // точные даты — местные, по долготе места (как у фото)
      const dateFrom = localDateAt(p.from, p.lng),
        dateTo = localDateAt(p.to, p.lng);
      const e = {
        ...base,
        id: genId(),
        type: 'city',
        name: p.name,
        lat: p.lat,
        lng: p.lng,
        countryKey: p.countryKey || null,
        year: dateFrom ? +dateFrom.slice(0, 4) : d.getFullYear(),
        month: dateFrom ? +dateFrom.slice(5, 7) : d.getMonth() + 1,
        season: seasonForMonth(dateFrom ? +dateFrom.slice(5, 7) : d.getMonth() + 1),
        color: DEFAULT_COLOR.city,
        notes: `Из истории Google Maps: ${gtlFmtRange(p.from, p.to)}`
      };
      if (dateFrom) {
        e.dateFrom = dateFrom;
        if (dateTo && dateTo > dateFrom) e.dateTo = dateTo;
      }
      if (tripName) {
        // в уже внесённую поездку — на своё место по дате, в новую — по порядку
        const inTrip = allEntries.filter(x => x.trip === tripName);
        e.trip = tripName;
        e.tripOrder = inTrip.length ? tripOrderFor(inTrip, dateFrom) : nextTripOrder(tripName);
      }
      allEntries.push(e);
      created.push(e.id);
    });
  });
  if (!created.length) {
    toast('Отметьте в списке хотя бы одно место');
    return;
  }
  recordBulkAction(`импорт из Google Maps (${created.length})`, null, [], created);
  const saved = await saveData();
  rebuildAll();
  renderGtl();
  if (saved) showUndoToast(`Добавлено из истории Google Maps: ${created.length}`);
}
document.querySelectorAll('[data-imp-tab]').forEach(b =>
  b.addEventListener('click', () => {
    const tab = b.dataset.impTab;
    document.querySelectorAll('[data-imp-tab]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
    document.getElementById('impPhotoPane').style.display = tab === 'photo' ? '' : 'none';
    document.getElementById('impGtlPane').style.display = tab === 'gtl' ? '' : 'none';
    document.getElementById('impFlightPane').style.display = tab === 'flights' ? '' : 'none';
  })
);
document.getElementById('gtlSetHome').addEventListener('click', () => {
  document.getElementById('closePhotoImportModal').click();
  openHomeSettings();
});
document.getElementById('gtlDrop').addEventListener('click', () => document.getElementById('gtlInput').click());
document.getElementById('gtlInput').addEventListener('change', e => {
  handleGtlFiles(e.target.files);
  e.target.value = '';
});
document.getElementById('gtlYear').addEventListener('change', () => {
  gtlShown = 30;
  renderGtl();
  gtlNameUnknown();
});
document.getElementById('gtlHideKnown').addEventListener('change', () => renderGtl());

document.getElementById('openPhotoImportBtn').addEventListener('click', () => {
  document.getElementById('photoStatus').textContent = '';
  document.getElementById('photoResults').innerHTML = '';
  photoClusters = [];
  document.getElementById('photoImportModal').style.display = 'flex';
});
document.getElementById('closePhotoImportModal').addEventListener('click', () => {
  document.getElementById('photoImportModal').style.display = 'none';
});
document.getElementById('photoImportModal').addEventListener('click', e => {
  if (e.target.id === 'photoImportModal') document.getElementById('photoImportModal').style.display = 'none';
});
document.getElementById('photoDrop').addEventListener('click', () => document.getElementById('photoInput').click());
document.getElementById('photoInput').addEventListener('change', e => {
  handlePhotoFiles(e.target.files);
  e.target.value = '';
});

// Правка отдельной точки сохранённого маршрута. Раньше, чтобы исправить один
// неверно определившийся город, приходилось пересоздавать весь маршрут.
let editWaypointIndex = -1;
let editWaypointAdding = false; // «Добавить точку»: найденный город встанет в конец (v3.48)
let editWaypointMatches = [];
let editWaypointTimer = null;

// После замены или удаления точки маршрут «по городам» строится заново:
// по дорогам, а если сервис недоступен — прямыми отрезками. Раньше менялись
// только названия и координаты точек, а линия и километраж оставались старыми.
const WAYPOINT_GEOMETRY_FIELDS = ['waypointNames', 'waypointCoords', 'waypointCountryKeys', 'coordsEncoded', 'segBreaks', 'distanceKm', 'isEstimated', 'name'];
// записанный трек (GPX: профиль высот, дни в пути, время) — не «маршрут по
// городам»: его линию по остановкам не перестраиваем, остановки — лишь подписи
// перелёт — как записанный трек: его дуга строится по аэропортам, перестраивать её
// по дорогам (OSRM) или прямой нельзя
function hasRecordedTrack(e) {
  if (isFlight(e)) return true;
  // одно число дней — ещё не трек, если у записи есть точки остановок (v3.46):
  // «Сохранить изменения» пишет дни любому маршруту, и маршрут по городам после
  // первой правки переставал перестраиваться. Загрузка GPX точек не создаёт
  const daysOnly = e.trackDays != null && !(e.waypointNames && e.waypointNames.length);
  return (
    !e.isEstimated &&
    !!e.coordsEncoded &&
    (daysOnly ||
      (Array.isArray(e.segBreaks) && e.segBreaks.length > 0) ||
      (Array.isArray(e.profile) && e.profile.length > 0) ||
      e.durationMin > 0 ||
      e.elevationGain > 0)
  );
}
async function rebuildRouteGeometry(entry, oldNames) {
  if (hasRecordedTrack(entry)) return { rebuilt: false, track: true };
  const pts = (entry.waypointCoords || [])
    .map((c, i) => (c && c[0] != null && c[1] != null ? { lat: c[0], lng: c[1], name: entry.waypointNames[i] } : null))
    .filter(Boolean);
  if (pts.length < 2) return { rebuilt: false };
  toast('Перестраиваю маршрут…');
  const road = await fetchRoadRoute(pts);
  const coords = road ? road.coords : pts.map(p => [p.lat, p.lng]);
  entry.coordsEncoded = encodePolyline(coords);
  delete entry.segBreaks; // маршрут по городам — одна линия
  entry.distanceKm = road ? road.distanceKm : trackDistanceKm(coords);
  entry.isEstimated = !road;
  // автоназвание «Первый — Последний» следует за сменой конечных точек,
  // написанное вручную название не трогаем
  const names = entry.waypointNames;
  if (oldNames && oldNames.length && entry.name === `${oldNames[0]} — ${oldNames[oldNames.length - 1]}`) {
    entry.name = `${names[0]} — ${names[names.length - 1]}`;
  }
  return { rebuilt: true, estimated: !road };
}
function geometryToastSuffix(res) {
  if (!res.rebuilt) return '';
  return res.estimated ? ' · линия по прямой: сервис дорог недоступен' : ' · маршрут перестроен по дорогам';
}

// ---------- черновик правки точек (v3.46) ----------
// Замена и удаление точек меняют только черновик (src/lib/route-draft.js): запись,
// карта и хранилище меняются по «Сохранить изменения» (08-save.js).
const DRAFT_FIELDS = WAYPOINT_GEOMETRY_FIELDS.filter(f => f !== 'name'); // название — из поля формы
const DRAFT_LINE_FIELDS = ['coordsEncoded', 'segBreaks', 'distanceKm', 'isEstimated'];
const DRAFT_SAVE_NOTE = ' — сохранится по кнопке «Сохранить изменения»';

function routeDraftFor(entry) {
  if (!routeDraft || routeDraft.id !== entry.id) routeDraft = createRouteDraft(entry, DRAFT_FIELDS);
  return routeDraft;
}
// то, что сейчас показывает форма: черновик, а пока точки не трогали — сама запись
function editedRoute(entry) {
  return entry && routeDraft && routeDraft.id === entry.id ? routeDraft.work : entry;
}

// Линия черновика строится в стороне и переносится, только если за это время правку
// не отменили и точки не поменяли ещё раз: запоздавший ответ ничего не записывает.
function rebuildDraftLine(draft) {
  const seq = ++draft.seq;
  // «записанный трек или маршрут по городам» решает запись до правки: линия,
  // перестроенная в черновике, не должна запрещать следующее перестроение
  const next = JSON.parse(JSON.stringify(draft.base));
  ['waypointNames', 'waypointCoords', 'waypointCountryKeys'].forEach(f => (next[f] = draft.work[f]));
  const run = rebuildRouteGeometry(next, null)
    .then(res => {
      if (routeDraft !== draft || seq !== draft.seq) return null;
      if (res.rebuilt)
        DRAFT_LINE_FIELDS.forEach(f => {
          if (next[f] === undefined) delete draft.work[f];
          else draft.work[f] = next[f];
        });
      return res;
    })
    .catch(err => {
      logError('перестроение маршрута', err);
      return null;
    });
  return trackDraftWork(draft, run);
}

async function changeDraftPoints(entry, message, change) {
  const draft = routeDraftFor(entry);
  const w = draft.work;
  const before = w.waypointNames.slice();
  // массивы координат и стран могли не существовать у старых маршрутов
  if (!Array.isArray(w.waypointCoords)) w.waypointCoords = before.map(() => null);
  if (!Array.isArray(w.waypointCountryKeys)) w.waypointCountryKeys = before.map(() => null);
  change(w);
  editWaypointAdding = false;
  if (!hasRecordedTrack(draft.base)) {
    const name = document.getElementById('fieldName');
    name.value = followAutoName(name.value, before, w.waypointNames);
  }
  editWaypointIndex = -1;
  renderEditWaypoints();
  const res = await rebuildDraftLine(draft);
  if (res) toast(message + geometryToastSuffix(res) + DRAFT_SAVE_NOTE);
}

function renderEditWaypoints() {
  const field = document.getElementById('editWaypointsField');
  const list = document.getElementById('editWaypointsList');
  const entry = editedRoute(allEntries.find(e => e.id === editingId));
  // у перелёта точки — аэропорты; заменять их городами нельзя
  if (!entry || entry.type !== 'route' || isFlight(entry) || !entry.waypointNames || entry.waypointNames.length === 0) {
    field.style.display = 'none';
    return;
  }
  field.style.display = 'block';
  document.getElementById('addWaypointBtn').setAttribute('aria-pressed', String(editWaypointAdding));
  // поле ввода — только когда ясно, что оно меняет: выбрана точка (✎) или добавляется новая (v3.51)
  document.getElementById('editWaypointSearchWrap').hidden = !editWaypointAdding && editWaypointIndex < 0;
  document.getElementById('editWaypointSearch').placeholder = editWaypointAdding
    ? 'Новая точка в конец — введите город…'
    : 'Заменить выбранную точку — введите город…';
  list.innerHTML = entry.waypointNames
    .map((name, i) => {
      const c = entry.waypointCoords && entry.waypointCoords[i];
      const key = entry.waypointCountryKeys && entry.waypointCountryKeys[i];
      const flag = key ? countryFlag(key) : '';
      // под названием — регион и страна из встроенных справочников, без сети; не знаем — пусто (v3.51)
      const region = c && c[0] != null && key === 'Russia' ? regionForPoint(c[0], c[1], key) : null;
      const where = [region && region.name, key ? COUNTRY_RU[key] : ''].filter(Boolean).join(', ');
      return `<div class="waypoint-row${i === editWaypointIndex ? ' wp-editing' : ''}">
      <span class="waypoint-index">${i + 1}</span>
      <span class="waypoint-name">${flag ? flag + ' ' : ''}${escapeHtml(name)}
        ${where ? `<span class="waypoint-where">${escapeHtml(where)}</span>` : ''}
      </span>
      <div class="waypoint-actions">
        <button data-wp-up="${i}" title="Выше" aria-label="Выше" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button data-wp-down="${i}" title="Ниже" aria-label="Ниже" ${i === entry.waypointNames.length - 1 ? 'disabled' : ''}>↓</button>
        <button data-wp-edit="${i}" title="Заменить точку" aria-label="Заменить точку">✎</button>
        <button data-wp-del="${i}" title="Убрать точку" aria-label="Убрать точку">✕</button>
      </div>
    </div>`;
    })
    .join('');

  list.querySelectorAll('[data-wp-up]').forEach(btn => btn.addEventListener('click', () => moveDraftPoint(+btn.dataset.wpUp, -1)));
  list.querySelectorAll('[data-wp-down]').forEach(btn => btn.addEventListener('click', () => moveDraftPoint(+btn.dataset.wpDown, 1)));
  list.querySelectorAll('[data-wp-edit]').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = parseInt(btn.dataset.wpEdit, 10);
      editWaypointIndex = editWaypointIndex === i ? -1 : i;
      editWaypointAdding = false;
      renderEditWaypoints();
      const search = document.getElementById('editWaypointSearch');
      if (editWaypointIndex >= 0) {
        search.value = entry.waypointNames[editWaypointIndex];
        search.focus();
      } else {
        search.value = '';
        document.getElementById('editWaypointSuggest').style.display = 'none';
      }
    });
  });
  list.querySelectorAll('[data-wp-del]').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = parseInt(btn.dataset.wpDel, 10);
      if (entry.waypointNames.length <= 2) {
        toast('В маршруте должно остаться хотя бы две точки');
        return;
      }
      changeDraftPoints(
        allEntries.find(x => x.id === editingId),
        'Точка убрана',
        w => {
          const keep = (_, j) => j !== i;
          w.waypointNames = w.waypointNames.filter(keep);
          w.waypointCoords = w.waypointCoords.filter(keep);
          w.waypointCountryKeys = w.waypointCountryKeys.filter(keep);
        }
      );
    });
  });
}

// Переставить точку соседней (v3.48); курсор остаётся на той же стрелке уехавшей точки
function moveDraftPoint(i, step) {
  const entry = allEntries.find(x => x.id === editingId);
  const j = i + step;
  if (!entry || j < 0 || j >= editedRoute(entry).waypointNames.length) return;
  changeDraftPoints(entry, 'Порядок точек изменён', w => {
    ['waypointNames', 'waypointCoords', 'waypointCountryKeys'].forEach(f => {
      const a = w[f];
      while (a.length < w.waypointNames.length) a.push(null);
      [a[i], a[j]] = [a[j], a[i]];
    });
  });
  const row = document.querySelectorAll('#editWaypointsList .waypoint-row')[j];
  const same = row && row.querySelector(step < 0 ? '[data-wp-up]' : '[data-wp-down]');
  if (same) (same.disabled ? row.querySelector(step < 0 ? '[data-wp-down]' : '[data-wp-up]') : same).focus();
}
document.getElementById('addWaypointBtn').addEventListener('click', () => {
  editWaypointAdding = !editWaypointAdding;
  editWaypointIndex = -1;
  renderEditWaypoints();
  const search = document.getElementById('editWaypointSearch');
  search.value = '';
  document.getElementById('editWaypointSuggest').style.display = 'none';
  if (editWaypointAdding) search.focus();
});

function renderEditWaypointSuggest() {
  const box = document.getElementById('editWaypointSuggest');
  if (editWaypointMatches.length === 0) {
    box.innerHTML = `<div class="suggest-empty">Ничего не найдено</div>`;
    box.style.display = 'block';
    offerOnlineSearch(box, 'waypoint');
    return;
  }
  box.innerHTML = editWaypointMatches.map((m, i) => `<div class="suggest-item" data-wp-pick="${i}">${escapeHtml(m.full)}</div>`).join('');
  box.style.display = 'block';
  offerOnlineSearch(box, 'waypoint');
  box.querySelectorAll('[data-wp-pick]').forEach(el => {
    el.addEventListener('click', () => {
      const m = editWaypointMatches[parseInt(el.dataset.wpPick, 10)];
      const entry = allEntries.find(e => e.id === editingId);
      const i = editWaypointIndex;
      const adding = editWaypointAdding;
      if (!entry || (i < 0 && !adding)) return;
      editWaypointMatches = [];
      document.getElementById('editWaypointSearch').value = '';
      box.style.display = 'none';
      changeDraftPoints(entry, adding ? `Точка «${m.name}» добавлена` : `Точка заменена на «${m.name}»`, w => {
        const at = adding ? w.waypointNames.length : i;
        // у старых маршрутов массивы координат и стран бывают короче списка названий
        ['waypointCoords', 'waypointCountryKeys'].forEach(f => {
          while (w[f].length < at) w[f].push(null);
        });
        w.waypointNames[at] = m.name;
        w.waypointCoords[at] = [m.lat, m.lng];
        w.waypointCountryKeys[at] = m.countryKey || findAnyCountryKeyByRuName(m.country, m.countryCode);
      });
    });
  });
}

document.getElementById('editWaypointSearch').addEventListener('input', e => {
  const q = e.target.value.trim();
  const box = document.getElementById('editWaypointSuggest');
  if (editWaypointIndex < 0 && !editWaypointAdding) {
    toast('Сначала выберите точку кнопкой ✎ или нажмите «Добавить точку»');
    box.style.display = 'none';
    return;
  }
  clearTimeout(editWaypointTimer);
  if (q.length < 2) {
    box.style.display = 'none';
    return;
  }
  editWaypointTimer = setTimeout(() => searchEditWaypoint(q, false), 120);
});
async function searchEditWaypoint(q, online) {
  const box = document.getElementById('editWaypointSuggest');
  try {
    // смещаем поиск к соседним точкам маршрута — как при создании,
    // чтобы не подхватить одноимённый город на другом континенте
    const entry = editedRoute(allEntries.find(x => x.id === editingId));
    let bias = null;
    if (entry && Array.isArray(entry.waypointCoords)) {
      // новая точка встаёт в конец — ищем рядом с последней
      const list = editWaypointAdding ? entry.waypointCoords.slice().reverse() : entry.waypointCoords;
      const near = list.find((c, j) => c && c[0] != null && j !== editWaypointIndex);
      if (near) bias = near;
    }
    const seq = ++suggestSeq.waypoint;
    const quick = localCitySearch(q, 8, bias).map(cityAsMatch);
    suggestOnline.waypoint = online ? null : () => searchEditWaypoint(q, true);
    if (quick.length || !online) {
      editWaypointMatches = quick;
      renderEditWaypointSuggest();
    }
    if (!online) return;
    if (!quick.length) box.innerHTML = '';
    box.insertAdjacentHTML('beforeend', '<div class="suggest-empty suggest-searching">Ищу в сети…</div>');
    box.style.display = 'block';
    const res = await queryNominatimSettlements(q, bias).catch(err => {
      if (quick.length) return [];
      throw err;
    });
    if (seq !== suggestSeq.waypoint) return;
    editWaypointMatches = mergeSettlementMatches(res, quick);
    renderEditWaypointSuggest();
    clearServiceIssue('поиск городов');
  } catch (err) {
    box.innerHTML = `<div class="suggest-empty">Нет соединения — попробуйте позже</div>`;
    box.style.display = 'block';
    reportServiceIssue('поиск городов');
  }
}
// Enter — искать в сети, как в остальных полях поиска места
document.getElementById('editWaypointSearch').addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const q = e.target.value.trim();
  if (editWaypointIndex < 0 || q.length < 2) return;
  clearTimeout(editWaypointTimer);
  searchEditWaypoint(q, true);
});

// выпадающие меню шапки: «Итоги», «Фото и игры», «Данные» (v3.32 — три вместо одного;
// на телефоне их пункты стоят прямо в «Ещё», и меню не открываются)
const headerMenus = [];
function closeHeaderMenus(except) {
  headerMenus.forEach(m => {
    if (m !== except) m.close();
  });
}
document.querySelectorAll('.header-menu-btn').forEach(btn => {
  const menu = document.getElementById(btn.getAttribute('aria-controls'));
  if (!menu) return;
  let backdrop = null;
  const removeBackdrop = () => {
    if (backdrop) {
      backdrop.remove();
      backdrop = null;
    }
  };
  const close = () => {
    if (menu.style.display === 'none') return;
    menu.style.display = 'none';
    btn.setAttribute('aria-expanded', 'false');
    removeBackdrop();
  };
  const open = () => {
    closeHeaderMenus(entry);
    menu.style.display = 'block';
    btn.setAttribute('aria-expanded', 'true');
    // на телефоне меню показывается снизу экрана — затемнение делает понятным,
    // что это слой поверх интерфейса и куда нажать, чтобы закрыть
    const narrow = window.matchMedia && window.matchMedia('(max-width:768px)').matches;
    if (narrow && !backdrop) {
      backdrop = document.createElement('div');
      backdrop.className = 'header-menu-backdrop';
      backdrop.addEventListener('click', close);
      document.body.appendChild(backdrop);
    }
  };
  const entry = { close };
  headerMenus.push(entry);
  btn.addEventListener('click', e => {
    e.stopPropagation();
    if (menu.style.display === 'none') open();
    else close();
  });
  // пункт выбран — закрываем
  menu.addEventListener('click', close);
});
// клик мимо или Escape — закрываем все
document.addEventListener('click', e => {
  if (!e.target.closest || !e.target.closest('.header-menu')) closeHeaderMenus(null);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeHeaderMenus(null);
});
