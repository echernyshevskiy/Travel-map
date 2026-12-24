// ---------- GPX upload ----------
document.getElementById('fileDrop').addEventListener('click', () => {
  document.getElementById('gpxInput').click();
});
document.getElementById('gpxInput').addEventListener('change', e => {
  const files = Array.from(e.target.files || []);
  if (files.length === 0) return;
  pendingGpxList = [];
  let failed = [];
  let processed = 0;

  function finishFile(result) {
    processed++;
    if (result) pendingGpxList.push(result);
    else failed.push(result);
    if (processed === files.length) {
      if (pendingGpxList.length) clearFormErrors();
      updateFileDropSummary(failed.length);
    }
  }

  files.forEach(file => {
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const parsed = parseGPX(ev.target.result);
        if (parsed.coords.length < 2) {
          finishFile(null, file.name);
          return;
        }
        const distanceKm = gpxDistanceKm(parsed);
        const elevationGain = gpxElevationGain(parsed);
        const maxElevation = parsed.elevations.length > 0 ? maxOf(parsed.elevations) : null;
        const durationMin = parsed.times.length > 1 ? (parsed.times[parsed.times.length - 1] - parsed.times[0]) / 60000 : null;
        const profile = parsed.elevations.length > 1 ? downsampleNumeric(parsed.elevations, 40) : null;
        const ds =
          parsed.segments.length > 1
            ? downsampleSegments(
                parsed.segments.map(g => g.coords),
                800
              )
            : { coords: downsample(parsed.coords), breaks: [] };
        const coords = ds.coords;
        const baseName = file.name.replace(/\.gpx$/i, '');
        // Дата старта — по местному времени МЕСТА, а не устройства.
        // В GPX время записано в UTC. Раньше оно переводилось в пояс телефона,
        // и трек, начатый поздним вечером в другой стране, мог записаться
        // следующим днём — а помните вы его тем вечером. Часовой пояс берём
        // из долготы первой точки: 15° долготы ≈ один час. Это приближение,
        // но ошибается максимум на час, тогда как пояс устройства — на сутки.
        let startYear = null,
          startMonth = null,
          startDate = null,
          endDate = null;
        if (parsed.times.length > 0) {
          const t = new Date(parsed.times[0]);
          if (!isNaN(t.getTime())) {
            const lng = parsed.coords.length ? parsed.coords[0][1] : null;
            const offsetH = lng !== null && isFinite(lng) ? Math.round(lng / 15) : 0;
            const local = new Date(t.getTime() + offsetH * 3600000);
            startYear = local.getUTCFullYear();
            startMonth = local.getUTCMonth() + 1;
            startDate = localDateAt(t.getTime(), lng);
            const lastT = new Date(parsed.times[parsed.times.length - 1]).getTime();
            const lastLng = parsed.coords.length ? parsed.coords[parsed.coords.length - 1][1] : lng;
            endDate = localDateAt(lastT, lastLng);
          }
        }
        const trackDaysInfo = countDistinctDays(parsed.times); // объединённый в один файл многодневный поход — не один день, а столько, сколько разных календарных дат встретилось в самом треке; если меток времени вовсе нет (например, файлы из планировщиков маршрутов вроде The Ride Atlas), auto-детект бессмысленен — тогда используется ручное поле «Число дней»
        finishFile({
          coords,
          segBreaks: ds.breaks,
          distanceKm,
          fileName: file.name,
          baseName,
          elevationGain,
          maxElevation,
          durationMin,
          profile,
          startYear,
          startMonth,
          startDate,
          endDate,
          trackDays: trackDaysInfo.days,
          hasTimeData: trackDaysInfo.hasTimeData
        });
      } catch (err) {
        finishFile(null);
      }
    };
    reader.onerror = () => finishFile(null);
    reader.readAsText(file);
  });
});

function updateFileDropSummary(failedCount) {
  addDraftFilesChosen();
  const drop = document.getElementById('fileDrop');
  if (pendingGpxList.length === 0) {
    drop.textContent = 'Не удалось прочитать выбранные файлы';
    drop.classList.remove('has-file');
    return;
  }
  const totalKm = pendingGpxList.reduce((s, g) => s + g.distanceKm, 0);
  const totalElevation = pendingGpxList.reduce((s, g) => s + (g.elevationGain || 0), 0);
  let summary =
    pendingGpxList.length === 1
      ? `${pendingGpxList[0].fileName} — ${formatKm(pendingGpxList[0].distanceKm)}`
      : `${pendingGpxList.length} ${countWord(pendingGpxList.length, 'file')} — суммарно ${formatKm(totalKm)}`;
  if (totalElevation > 0) summary += `, +${Math.round(totalElevation)} м`;
  if (failedCount > 0) summary += ` (${failedCount} не удалось прочитать)`;
  drop.textContent = summary;
  drop.classList.add('has-file');

  // если у загруженных треков есть собственная дата и она у всех одна и та же —
  // отражаем это в самой форме (месяц/сезон/год), а не только в сохраняемых данных,
  // иначе на экране остаётся то, что было выставлено раньше вручную
  const detectedMonths = pendingGpxList.map(g => g.startMonth).filter(Boolean);
  const detectedYears = pendingGpxList.map(g => g.startYear).filter(Boolean);
  // покрытие подставляем по суммарному набору высоты загруженных треков
  const totKm = pendingGpxList.reduce((s, g) => s + (g.distanceKm || 0), 0);
  const totGain = pendingGpxList.reduce((s, g) => s + (g.elevationGain || 0), 0);
  const tSel = document.getElementById('fieldTerrain');
  if (tSel && totKm > 0) tSel.value = guessTerrain(totKm, totGain);
  if (detectedMonths.length > 0 && detectedMonths.every(m => m === detectedMonths[0])) {
    document.getElementById('fieldMonth').value = detectedMonths[0];
    const season = seasonForMonth(detectedMonths[0]);
    if (season) document.getElementById('fieldSeason').value = season;
    updateFormMoreSummary();
  }
  if (detectedYears.length > 0 && detectedYears.every(y => y === detectedYears[0])) {
    document.getElementById('fieldYear').value = detectedYears[0];
  }
}

function formatDuration(min) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h > 0 ? `${h} ч ${m} мин` : `${m} мин`;
}

function buildActivityBreakdownHtml(byActivity) {
  const blocks = [];
  if (byActivity.hiking) {
    const h = byActivity.hiking;
    const rows = [
      ['пройдено', formatKm(h.totalKm)],
      h.totalDurationMin > 0 ? ['время в пути', formatDuration(h.totalDurationMin)] : null,
      h.totalElevation > 0 ? ['набор высоты', `${Math.round(h.totalElevation)} м`] : null,
      ['активных дней', h.activeDays],
      ['в среднем за день', formatKm(h.avgKmPerDay)]
    ].filter(Boolean);
    blocks.push({ icon: 'boot', title: 'Поход', rows });
  }
  if (byActivity.running) {
    const r = byActivity.running;
    const pace = formatPace(r.avgPaceMinPerKm);
    const rows = [
      ['пройдено', formatKm(r.totalKm)],
      r.totalDurationMin > 0 ? ['время', formatDuration(r.totalDurationMin)] : null,
      pace ? ['средний темп', pace] : null
    ].filter(Boolean);
    blocks.push({ icon: 'runner', title: 'Бег', rows });
  }
  if (byActivity.roadtrip) {
    const rt = byActivity.roadtrip;
    const rows = [['пройдено', formatKm(rt.totalKm)], rt.citiesCount > 0 ? ['городов посещено', rt.citiesCount] : null].filter(Boolean);
    blocks.push({ icon: 'car', title: 'Автотрип', rows });
  }
  if (blocks.length === 0) return '';
  return blocks
    .map(
      b => `
    <div class="activity-breakdown">
      <div class="activity-breakdown-title">${uiIcon(b.icon)} ${b.title}</div>
      ${b.rows.map(([label, val]) => `<div class="trip-stat"><span>${label /* html-ok: подписи — наши строки, значения — числа и время */}</span><b>${val /* html-ok: подписи — наши строки, значения — числа и время */}</b></div>`).join('')}
    </div>
  `
    )
    .join('');
}

// ---------- save ----------
// новый маршрут по городам ждёт сервис дорог (v3.54): второе «Сохранить» дало бы дубль
let routeSaving = false;
// кнопка формы «Добавить»; в правке у неё своя подпись — не трогаем
function syncSaveBtn() {
  if (editingId) return;
  const btn = document.getElementById('saveBtn');
  btn.disabled = routeSaving;
  btn.textContent = routeSaving ? 'Строим маршрут…' : 'Сохранить';
}
document.getElementById('fieldYear').value = new Date().getFullYear();

document.getElementById('fieldActivity').addEventListener('change', updateHikingDaysVisibility);
// галочка «и отметить страну» зависит от года — при его смене пересчитываем,
// иначе на экране осталось бы предложение, относящееся к прежнему году
document.getElementById('fieldYear').addEventListener('input', () => {
  try {
    renderCityCountryAsk();
  } catch (e) {
    logError('предложение отметить страну', e);
  }
});
document.getElementById('fieldCompany').addEventListener('change', updateCommunityVisibility);
document.getElementById('fieldCommunity').addEventListener('change', () => updateCommunityNewRow(true));

// ---------- точные даты в форме ----------
function setExactDatesOpen(open) {
  document.getElementById('exactDatesFields').style.display = open ? '' : 'none';
  const t = document.getElementById('exactDatesToggle');
  t.textContent = open ? '− убрать точные даты' : '+ точные даты';
  t.setAttribute('aria-expanded', open ? 'true' : 'false');
}
function setFormDates(from, to) {
  document.getElementById('fieldDateFrom').value = from || '';
  document.getElementById('fieldDateTo').value = to || '';
  setExactDatesOpen(!!from);
}
// даты из формы: { dateFrom, dateTo } — только корректные; конец не раньше начала
function readFormDates() {
  if (document.getElementById('exactDatesFields').style.display === 'none') return { dateFrom: undefined, dateTo: undefined };
  const from = document.getElementById('fieldDateFrom').value,
    to = document.getElementById('fieldDateTo').value;
  if (!parseIsoDate(from)) return { dateFrom: undefined, dateTo: undefined };
  return { dateFrom: from, dateTo: parseIsoDate(to) && to > from ? to : undefined };
}
function applyDates(entry, d) {
  if (d.dateFrom) entry.dateFrom = d.dateFrom;
  else delete entry.dateFrom;
  if (d.dateTo) entry.dateTo = d.dateTo;
  else delete entry.dateTo;
}
document.getElementById('exactDatesToggle').addEventListener('click', () => {
  const open = document.getElementById('exactDatesFields').style.display === 'none';
  if (!open) setFormDates('', '');
  else setExactDatesOpen(true);
});
// первый день задаёт год и месяц (и сезон — через обработчик месяца)
document.getElementById('fieldDateFrom').addEventListener('change', () => {
  const d = parseIsoDate(document.getElementById('fieldDateFrom').value);
  if (!d) return;
  document.getElementById('fieldYear').value = d.y;
  const m = document.getElementById('fieldMonth');
  m.value = String(d.m);
  m.dispatchEvent(new Event('change'));
  const to = document.getElementById('fieldDateTo');
  to.min = document.getElementById('fieldDateFrom').value;
});

document.getElementById('fieldMonth').addEventListener('change', () => {
  const month = parseInt(document.getElementById('fieldMonth').value);
  const season = seasonForMonth(month);
  if (season) document.getElementById('fieldSeason').value = season;
});

document.getElementById('saveBtn').addEventListener('click', async ev => {
  const byKeyboard = ev.detail === 0;
  if (READ_ONLY) {
    toast(VIEW_ONLY_MSG);
    return;
  }
  // v3.39: название набрано целиком, а подсказку не нажали — точное единственное совпадение принимаем
  if (currentType === 'city' && !pendingLatLng) {
    const typed = normSearch(document.getElementById('citySearch').value);
    if (typed.length >= 2) {
      const pool = mergeSettlementMatches(cityMatches, localCitySearch(typed, 8).map(cityAsMatch));
      const exact = pool.filter(m => normSearch(m.name) === typed);
      if (exact.length === 1) pickCity(exact[0]);
      else if (exact.length > 1) {
        showFieldError(document.getElementById('citySearch'), `Выберите, какой из ${exact.length} городов`);
        return;
      } else if (document.querySelector('#citySuggest .suggest-empty') && /Ищу/.test(document.getElementById('citySuggest').textContent)) {
        showFieldError(document.getElementById('citySearch'), 'Ищу… подождите секунду и нажмите «Сохранить» ещё раз');
        return;
      }
    }
  }
  // точки маршрута ещё перестраиваются — дожидаемся, чтобы сохранить готовую линию
  if (editingId && currentType === 'route' && routeDraft && routeDraft.busy) {
    const draft = routeDraft;
    const btn = document.getElementById('saveBtn');
    btn.disabled = true;
    btn.textContent = 'Строим маршрут…';
    // пока ждём, точки могут поменять ещё раз — тогда ждём и новый ответ
    while (draft.busy) {
      await draft.pending;
      if (routeDraft !== draft) return; // пока ждали, правку отменили
    }
    btn.disabled = false;
    btn.textContent = 'Сохранить изменения';
  }
  const name = document.getElementById('fieldName').value.trim();
  const year = parseInt(document.getElementById('fieldYear').value) || new Date().getFullYear();
  const month = parseInt(document.getElementById('fieldMonth').value) || undefined;
  const photos = document
    .getElementById('fieldPhoto')
    .value.split('\n')
    .map(s => normalizePhotoUrl(s.trim()))
    .filter(Boolean);
  const instagramUrl = document.getElementById('fieldInstagram').value.trim();
  const mapLinkUrl = document.getElementById('fieldMapLink').value.trim();
  const docLinkUrl = document.getElementById('fieldDocLink').value.trim();
  const notes = document.getElementById('fieldNotes').value.trim();
  const hideFromFriends = document.getElementById('fieldHidden').checked;
  const entriesBefore = allEntries.length;
  const stampsBefore = stampSnapshot(); // новая страна — новая печать (29a-new-stamp.js)
  const purpose = document.getElementById('fieldPurpose').value || undefined; // «Не указано» — значения нет (v3.39)
  const company = document.getElementById('fieldCompany').value || undefined;
  const community = formCommunityValue();
  // своё сообщество после сохранения остаётся выбранным — уже вариантом списка
  if (community && document.getElementById('fieldCommunity').value === COMMUNITY_NEW) fillCommunitySelect(community);
  // «Не указан» (v3.22) — сезона в записи нет, а не «Лето»
  const season = document.getElementById('fieldSeason').value || undefined;
  const color = document.getElementById('fieldColor').value;
  const status = currentType === 'route' ? 'visited' : currentStatus;
  const trip = document.getElementById('fieldTrip').value.trim();
  const formDates = readFormDates();
  let countryAsk = null;

  if (editingId) {
    const entry = allEntries.find(x => x.id === editingId);
    if (entry) {
      // смена типа (v3.41): новому типу нужно своё место — проверяем до изменения записи
      const retype = currentType !== entry.type && typeTargets(entry.type).includes(currentType);
      if (retype && currentType === 'city' && !pendingLatLng) {
        showFieldError(document.getElementById('citySearch'), 'Выберите город из подсказок или укажите точку на карте');
        return;
      }
      if (retype && currentType === 'country' && (!pendingCountryKey || pendingCountryKey === HOME_COUNTRY_KEY)) {
        showFieldError(
          document.getElementById('countrySearch'),
          pendingCountryKey ? 'Это ваш дом — выберите другую страну' : 'Выберите страну из подсказок или на карте'
        );
        return;
      }
      // копия всей записи: «Отменить» возвращает её целиком, вместе с прежним типом
      const snapshot = JSON.parse(JSON.stringify(entry));
      const metaBefore = entry.trip && tripMeta[entry.trip] ? { [entry.trip]: JSON.parse(JSON.stringify(tripMeta[entry.trip])) } : null;
      if (retype) {
        changeEntryType(entry, currentType);
        decodedCoordsCache.delete(entry.id);
      } else if (entry.type === 'route' && applyRouteDraft(entry, routeDraft)) decodedCoordsCache.delete(entry.id);
      entry.name = name || entry.name;
      entry.year = year;
      entry.month = month;
      entry.photos = photos;
      entry.instagramUrl = instagramUrl;
      entry.notes = notes;
      applyDates(entry, formDates);
      entry.mapLinkUrl = mapLinkUrl;
      entry.docLinkUrl = docLinkUrl;
      entry.purpose = purpose;
      entry.company = company;
      entry.community = community;
      entry.season = season;
      entry.color = color;
      if (hideFromFriends) entry.hidden = true;
      else delete entry.hidden;
      const oldTrip = entry.trip;
      if (entry.trip !== trip) entry.tripOrder = trip ? nextTripOrder(trip) : undefined;
      entry.trip = trip;
      if (oldTrip !== trip) cleanupTripMetaIfOrphaned(oldTrip);
      if (entry.type !== 'route') entry.status = status;
      if (entry.type === 'route') {
        // перелёт остаётся перелётом (линия — дуга между аэропортами), меняется только номер рейса
        if (isFlight(entry)) {
          const no = cleanFlightNo(document.getElementById('fieldFlightNo').value);
          if (no) entry.flightNo = no;
          else delete entry.flightNo;
        } else {
          // и обычный маршрут перелётом не становится: у него нет аэропортов, а
          // вернуть занятие потом нельзя (у перелёта выбор занятия закрыт)
          const act = document.getElementById('fieldActivity').value;
          if (act !== 'flight') entry.activity = act;
        }
        entry.trackDays = parseInt(document.getElementById('fieldTrackDays').value) || entry.trackDays || 1;
        entry.terrain = entry.activity === 'running' ? document.getElementById('fieldTerrain').value : undefined;
      }
      if (entry.type === 'city') {
        entry.favorite = document.getElementById('fieldFavorite').checked;
        // страна теперь явно видна в форме, поэтому применяем её всегда —
        // иначе исправить её можно было бы только заново найдя город
        entry.countryKey = document.getElementById('fieldCityCountry').value || null;
      }
      if (entry.type === 'city' && pendingLatLng) {
        // координаты меняем только если во время именно этого редактирования
        // реально искали и выбрали город заново
        entry.lat = pendingLatLng.lat;
        entry.lng = pendingLatLng.lng;
      }
      if (entry.type === 'country' && pendingCountryKey) {
        entry.countryKey = pendingCountryKey;
      }
      setLastAction({ type: 'edit', id: entry.id, snapshot, tripMeta: metaBefore });
    }
    const saved = await saveData();
    exitEditMode();
    rebuildAll();
    editReturn(byKeyboard);
    if (saved) showSavedToast(entry ? entrySavedText(entry, true) : 'Изменения сохранены', entry && entry.id);
    if (saved) celebrateNewStamps(stampsBefore);
    return;
  }

  // черновик новой записи (v3.53) уходит только после удачного сохранения
  addDraftBeforeSave();
  if (currentType === 'route') {
    const activity = document.getElementById('fieldActivity').value;

    if (activity === 'flight') {
      const r = buildFlightEntry({ name, year, month, photos, instagramUrl, mapLinkUrl, docLinkUrl, notes, purpose, company, community, season, color, trip });
      if (r.error) {
        // поле, которое осталось пустым, или «Куда», если аэропорты совпали
        showFieldError(document.getElementById(flightPick.from ? 'flightToSearch' : 'flightFromSearch'), r.error);
        return;
      }
      r.entry.tripOrder = nextTripOrder(trip);
      applyDates(r.entry, formDates);
      allEntries.push(r.entry);
      resetFlightForm();
      markNewEntriesHidden(entriesBefore, hideFromFriends);
      resetEntryFormFields();
      const saved = await saveData();
      addDraftAfterSave(saved);
      rebuildAll();
      if (saved) showAddedToast(entriesBefore, `${entrySavedText(r.entry)}, ${Math.round(r.entry.distanceKm).toLocaleString('ru-RU')} км`);
      return;
    }

    if (routeSource === 'cities') {
      if (routeWaypoints.length < 2) {
        showFieldError(document.getElementById('routeCitySearch'), 'Добавьте минимум 2 города для маршрута');
        return;
      }

      // всё для записи берём из формы до ожидания: потом в ней может быть уже другое
      const sent = JSON.parse(JSON.stringify(addDraftCollect()));
      const round = addFormRound;
      const waypoints = sent.waypoints;
      // у маршрута по городам дни в пути вводит только человек (v3.48); один день не записываем
      const days = activity === 'hiking' ? parseInt(document.getElementById('fieldTrackDays').value) || 1 : 1;
      routeSaving = true;
      syncSaveBtn();
      const roadRoute = await fetchRoadRoute(waypoints);
      routeSaving = false;
      syncSaveBtn();

      let coords, distanceKm, isEstimated;
      if (roadRoute) {
        coords = roadRoute.coords;
        distanceKm = roadRoute.distanceKm;
        isEstimated = false;
      } else {
        coords = waypoints.map(w => [w.lat, w.lng]);
        distanceKm = trackDistanceKm(coords);
        isEstimated = true;
      }

      const autoName = `${waypoints[0].name} — ${waypoints[waypoints.length - 1].name}`;
      addDraftRelease(sent, round);
      // за время ожидания могли добавиться другие записи — номер берём сейчас
      const from = allEntries.length;
      allEntries.push({
        id: genId(),
        trackDays: days > 1 ? days : undefined,
        type: 'route',
        name: name || autoName,
        year,
        month,
        photos,
        instagramUrl,
        mapLinkUrl,
        docLinkUrl,
        notes,
        purpose,
        company,
        community,
        season,
        color,
        activity,
        status: 'visited',
        trip,
        tripOrder: nextTripOrder(trip),
        coordsEncoded: encodePolyline(coords),
        distanceKm,
        elevationGain: null,
        maxElevation: null,
        durationMin: null,
        profile: null,
        waypointNames: waypoints.map(w => w.name),
        waypointCoords: waypoints.map(w => [w.lat, w.lng]),
        waypointCountryKeys: waypoints.map(w => w.countryKey || null),
        isEstimated
      });
      markNewEntriesHidden(from, hideFromFriends, formDates);
      const saved = await saveData();
      addDraftAfterRouteSave(saved, sent);
      rebuildAll();
      if (saved) {
        const text = entrySavedText(allEntries[from]);
        showAddedToast(from, isEstimated ? `${text} прямой линией: сервис дорог недоступен` : `${text} по дорогам`);
      }
      suggestMissingCountriesForWaypoints(waypoints);
      return;
    }

    if (pendingGpxList.length === 0) {
      showFieldError(document.getElementById('fileDrop'), 'Загрузите один или несколько GPX-файлов');
      return;
    }
    const multi = pendingGpxList.length > 1;
    pendingGpxList.forEach((g, gi) => {
      // заданное название — как есть; имя файла — только если название пустое.
      // Несколько файлов под одним названием различаем номером
      const routeName = name ? (multi ? `${name} (${gi + 1})` : name) : g.baseName;
      allEntries.push({
        id: genId(),
        type: 'route',
        name: routeName,
        year: g.startYear || year,
        month: g.startMonth || month,
        photos,
        instagramUrl,
        mapLinkUrl,
        docLinkUrl,
        notes,
        purpose,
        company,
        community,
        season: (g.startMonth && seasonForMonth(g.startMonth)) || season,
        color,
        activity,
        status: 'visited',
        trip,
        tripOrder: nextTripOrder(trip),
        coordsEncoded: encodePolyline(g.coords),
        segBreaks: g.segBreaks && g.segBreaks.length ? g.segBreaks : undefined,
        distanceKm: g.distanceKm,
        elevationGain: g.elevationGain,
        maxElevation: g.maxElevation,
        durationMin: g.durationMin,
        profile: g.profile,
        dateFrom: g.startDate || undefined,
        dateTo: g.endDate && g.startDate && g.endDate > g.startDate ? g.endDate : undefined,
        trackDays: g.hasTimeData ? g.trackDays : parseInt(document.getElementById('fieldTrackDays').value) || 1,
        terrain: activity === 'running' ? document.getElementById('fieldTerrain').value || guessTerrain(g.distanceKm, g.elevationGain) : undefined
      });
    });
    const addedCount = pendingGpxList.length;
    pendingGpxList = [];
    const drop = document.getElementById('fileDrop');
    drop.textContent = 'Нажмите, чтобы выбрать один или несколько .gpx файлов';
    drop.classList.remove('has-file');
    document.getElementById('gpxInput').value = '';
    markNewEntriesHidden(entriesBefore, hideFromFriends);
    resetEntryFormFields();
    const saved = await saveData();
    addDraftAfterSave(saved);
    rebuildAll();
    if (saved) showAddedToast(entriesBefore, addedCount === 1 ? entrySavedText(allEntries[entriesBefore]) : `Добавлено маршрутов: ${addedCount}`);
    return;
  } else if (currentType === 'city') {
    if (!pendingLatLng) {
      showFieldError(document.getElementById('citySearch'), 'Выберите город из подсказок или укажите точку на карте');
      return;
    }
    const finalName = name || pendingCityName || 'Без названия';
    // «и отметить страну …» (07-autocomplete.js) — решение берём до сброса выбора города
    countryAsk = takeCityCountryAsk();
    const favorite = document.getElementById('fieldFavorite').checked;
    allEntries.push({
      id: genId(),
      type: 'city',
      name: finalName,
      year,
      month,
      photos,
      instagramUrl,
      mapLinkUrl,
      docLinkUrl,
      notes,
      purpose,
      company,
      community,
      season,
      color,
      favorite,
      status,
      trip,
      tripOrder: nextTripOrder(trip),
      lat: pendingLatLng.lat,
      lng: pendingLatLng.lng,
      countryKey: document.getElementById('fieldCityCountry').value || pendingCityCountryKey || null
    });
    // страна — после города, с теми же годом, месяцем, поездкой и целью; даты и
    // «не показывать друзьям» ей проставит markNewEntriesHidden, как городу
    if (countryAsk) {
      const wish = countryAsk.mode === 'wishlist' && allEntries.find(e => e.id === countryAsk.id);
      if (wish) countryAsk.before = snapshotEntries([wish], COUNTRY_ASK_FIELDS);
      countryAsk.entry = applyCityCountryAsk(countryAsk, { year, month, purpose, company, community, season, trip });
    }
    clearCitySelection();
    document.getElementById('fieldFavorite').checked = false;
  } else {
    // country
    if (!pendingCountryKey) {
      showFieldError(document.getElementById('countrySearch'), 'Выберите страну из подсказок или на карте');
      return;
    }
    const ruName = COUNTRY_RU[pendingCountryKey] || pendingCountryKey;
    allEntries.push({
      id: genId(),
      type: 'country',
      name: name || ruName,
      year,
      month,
      photos,
      instagramUrl,
      mapLinkUrl,
      docLinkUrl,
      notes,
      purpose,
      company,
      community,
      season,
      color,
      status,
      trip,
      tripOrder: nextTripOrder(trip),
      countryKey: pendingCountryKey
    });
    clearCountrySelection();
  }

  markNewEntriesHidden(entriesBefore, hideFromFriends);
  resetEntryFormFields();

  const saved = await saveData();
  addDraftAfterSave(saved);
  rebuildAll();
  if (saved) {
    const withCountry = countryAsk && countryAsk.entry ? `, и страна ${COUNTRY_RU[countryAsk.key] || countryAsk.key}` : '';
    showAddedToast(entriesBefore, entrySavedText(allEntries[entriesBefore]) + withCountry, countryAsk && countryAsk.before);
    celebrateNewStamps(stampsBefore);
  }
});
const COUNTRY_ASK_FIELDS = ['status', 'year', 'month', 'season', 'trip', 'tripOrder', 'dateFrom', 'dateTo', 'purpose', 'company', 'community'];

document.getElementById('cancelEditBtn').addEventListener('click', ev => {
  exitEditMode();
  editReturn(ev.detail === 0);
});

// «Удалить отметку» в правке (v3.27): удаление уходит из строк списка, здесь и в
// карточке места оно остаётся — с той же отменой в сообщении. Правка закрывается
// без «изменения не сохранены»: запись удалена целиком.
document.getElementById('editDeleteBtn').addEventListener('click', async ev => {
  const id = editingId;
  if (!id) return;
  const byKeyboard = ev.detail === 0;
  exitEditMode();
  editGoBack();
  await deleteEntry(id);
  // с клавиатуры — на «Отменить»: строки удалённой записи больше нет
  const undo = document.getElementById('undoDeleteBtn');
  if (byKeyboard && undo) undo.focus({ preventScroll: true });
});

// Были ли изменения в форме правки — чтобы при уходе без «Сохранить» сказать,
// что они не сохранились (без изменений сообщение было бы лишним).
let editDirty = false;
['input', 'change'].forEach(ev =>
  document.getElementById('addEntrySection').addEventListener(ev, e => {
    // набор в поиске замены точки сам по себе ничего не меняет — точки сверяет черновик
    if (editingId && e.target.id !== 'editWaypointSearch') editDirty = true;
  })
);
// Уйти из правки, не нажав «Сохранить» (крестик шторки, смахивание, другая
// вкладка, «Назад», Esc), — значит отменить её. Раньше форма оставалась в режиме
// правки невидимой, и следующая «Добавить» открывала старую запись с кнопкой
// «Сохранить изменения» — её легко было перезаписать (v3.14).
function leaveEditMode() {
  clearFormErrors();
  if (!editingId) return;
  editFrom = null; // ушли в другое место сами — возвращать некуда
  const dirty = editDirty || routeDraftChanged(routeDraft);
  exitEditMode();
  if (dirty) toast('Правка отменена — изменения не сохранены');
}

// Выход из правки — всегда к чистой форме: и после «Сохранить изменения», и после
// отмены. Раньше после сохранения форма оставляла год, цель, компанию и сезон
// исправленной записи, а также её страну и место — и они молча уходили в
// следующую новую запись (поля свёрнуты под «Подробнее»).
function exitEditMode({ fresh = false } = {}) {
  const wasEditing = !!editingId;
  editingId = null;
  editDirty = false;
  routeDraft = null;
  clearCitySelection();
  clearCountrySelection();
  setTypeLocked(false);
  document.getElementById('routeSourceBlock').style.display = '';
  document.getElementById('cancelEditBtn').style.display = 'none';
  document.getElementById('editDeleteBtn').hidden = true;
  syncSaveBtn();
  setFormMoreOpen(false);
  resetEntryFormFields();
  document.getElementById('fieldActivity').value = 'hiking';
  activityChosen = false;
  applyDefaultActivity();
  document.getElementById('fieldActivity').disabled = false;
  document.querySelector('#fieldActivity option[value="flight"]').disabled = false;
  resetFlightForm();
  document.getElementById('fieldTerrain').value = 'road';
  document.getElementById('fieldTrackDays').value = 1;
  updateHikingDaysVisibility();
  document.getElementById('refreshWaypointsField').style.display = 'none';
  document.getElementById('editWaypointsField').style.display = 'none';
  editWaypointIndex = -1;
  editWaypointAdding = false;
  document.getElementById('fieldFavorite').checked = false;
  editTabsSync(); // форма снова «Добавить» — и вкладка тоже
  setFieldColor(DEFAULT_COLOR[currentType]);
  currentStatus = 'visited';
  document.querySelectorAll('.type-btn[data-status]').forEach(b => setChipActive(b, b.dataset.status === 'visited'));
  document.getElementById('fieldYear').value = new Date().getFullYear();
  document.getElementById('fieldMonth').value = ''; // сбрасывался не всегда — из-за этого месяц расходился с сезоном
  setFormDates('', '');
  document.getElementById('fieldPurpose').value = '';
  document.getElementById('fieldCompany').value = '';
  document.getElementById('fieldCommunity').value = '';
  updateCommunityVisibility();
  document.getElementById('fieldSeason').value = ''; // «Не указан»: без месяца сезон не угадываем (v3.22)
  updateFormMoreSummary();
  // после правки — обратно к черновику новой записи; fresh — форму сейчас заполнят заново
  if (fresh) addDraftForget();
  else if (wasEditing) addDraftUnstash();
}

// После добавления новой записи форма намеренно оставляет год, месяц, даты, цель,
// компанию и сезон — обычно следующая точка из той же поездки. Цель, компания и
// сезон свёрнуты под «Подробнее», поэтому видны строкой под ним
// (updateFormMoreSummary, 06-form.js). Всё остальное, включая цвет, сбрасывается.
function resetEntryFormFields() {
  ['fieldName', 'fieldPhoto', 'fieldInstagram', 'fieldMapLink', 'fieldDocLink', 'fieldNotes', 'fieldTrip'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('fieldHidden').checked = false;
  setFieldColor(DEFAULT_COLOR[currentType]);
  updateFormMoreSummary();
}
// флаг «не показывать друзьям» — на все записи, созданные этим сохранением
// (GPX может дать сразу несколько маршрутов)
function markNewEntriesHidden(fromIndex, hidden, d = readFormDates()) {
  // точные даты из формы — новым записям, у которых нет своих (у GPX — из трека)
  if (d.dateFrom)
    for (let i = fromIndex; i < allEntries.length; i++) {
      if (!allEntries[i].dateFrom) applyDates(allEntries[i], d);
    }
  if (!hidden) return;
  for (let i = fromIndex; i < allEntries.length; i++) allEntries[i].hidden = true;
}

function genId() {
  return 'e_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function cleanupTripMetaIfOrphaned(tripName) {
  if (!tripName) return;
  const stillUsed = allEntries.some(e => e.trip === tripName);
  if (!stillUsed) delete tripMeta[tripName];
}

function nextTripOrder(tripName) {
  if (!tripName) return undefined;
  const existing = allEntries.filter(e => e.trip === tripName);
  return existing.reduce((m, e) => Math.max(m, e.tripOrder || 0), 0) + 1;
}

// ---------- layer type filter chips ----------
document.querySelectorAll('.chip[data-layer]').forEach(chip => {
  chip.addEventListener('click', () => {
    const t = chip.dataset.layer;
    setChipActive(chip, !chip.classList.contains('active'));
    if (activeLayerTypes.has(t)) activeLayerTypes.delete(t);
    else activeLayerTypes.add(t);
    applyFilters();
  });
});
