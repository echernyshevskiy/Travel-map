// ---------- черновик новой записи (v3.53, F55) ----------
// Введённое в «Добавить», но не сохранённое, переживает перезагрузку: телефон
// может выгрузить страницу в фоне. Черновик лежит под своим ключом и только в
// этом браузере — в резервную копию, синхронизацию, экспорт и версию для друзей
// он не входит. Файлы (GPX) не храним, только имена — чтобы сказать, что выбрать
// заново. Правка прошлой записи черновик не пишет и не меняет.
const ADD_DRAFT_KEY = 'travel-map-add-draft';
const ADD_DRAFT_DELAY = 400; // не на каждую букву
// с ними форма уже не пустая; год, месяц, цель, компания и сезон остаются в форме
// после сохранения, поэтому сами по себе черновиком не считаются
const ADD_DRAFT_TEXT = [
  'fieldName',
  'fieldPhoto',
  'fieldInstagram',
  'fieldMapLink',
  'fieldDocLink',
  'fieldNotes',
  'fieldTrip',
  'fieldCommunityNew',
  'fieldFlightNo',
  'citySearch',
  'countrySearch',
  'routeCitySearch',
  'flightFromSearch',
  'flightToSearch'
];
const ADD_DRAFT_REST = [
  'fieldYear',
  'fieldMonth',
  'fieldDateFrom',
  'fieldDateTo',
  'fieldPurpose',
  'fieldCompany',
  'fieldCommunity',
  'fieldSeason',
  'fieldColor',
  'fieldCityCountry',
  'fieldActivity',
  'fieldTrackDays',
  'fieldTerrain'
];
let addDraftTimer = null;
let addDraftOwn = null; // строка, записанная или восстановленная этой вкладкой
let addDraftFrozen = false; // сохранение не удалось — очищенная форма не затирает черновик
let addDraftRestoring = false;
let addDraftStashed = null; // черновик, отложенный на время правки
let addDraftFiles = []; // имена треков из восстановленного черновика
let addFormRound = 0; // растёт, когда форму заняла уже другая новая запись

const draftField = id => document.getElementById(id);

// какие треки из черновика ещё не выбраны заново: выбор заменяет прежний список,
// поэтому из выбранных только часть — остальные называем; выбраны другие — не просим
function addDraftMissingFiles() {
  if (!pendingGpxList.length) return addDraftFiles;
  const have = new Set(pendingGpxList.map(g => g.fileName));
  return addDraftFiles.some(f => have.has(f)) ? addDraftFiles.filter(f => !have.has(f)) : [];
}

function addDraftCollect() {
  const fields = {};
  ADD_DRAFT_TEXT.concat(ADD_DRAFT_REST).forEach(id => (fields[id] = draftField(id).value));
  const files = pendingGpxList.length ? pendingGpxList.map(g => g.fileName).concat(addDraftMissingFiles()) : addDraftFiles;
  const tag = document.querySelector('#citySelectedTag .selected-tag span');
  const draft = {
    v: 1,
    type: currentType,
    status: currentStatus,
    source: routeSource,
    activityChosen,
    fields,
    favorite: draftField('fieldFavorite').checked,
    hidden: draftField('fieldHidden').checked,
    alsoCountry: draftField('fieldAlsoCountry').checked,
    dates: draftField('exactDatesFields').style.display !== 'none',
    more: !draftField('formMoreFields').hidden,
    city: pendingLatLng
      ? {
          lat: pendingLatLng.lat,
          lng: pendingLatLng.lng,
          name: pendingCityName,
          countryKey: pendingCityCountryKey,
          label: tag ? tag.textContent.replace(/^✓\s*/, '') : ''
        }
      : null,
    country: pendingCountryKey,
    waypoints: routeWaypoints,
    flight: { from: flightPick.from, to: flightPick.to },
    files
  };
  return addDraftMeaningful(draft) ? draft : null;
}
// есть ли в черновике что-то, кроме умолчаний
function addDraftMeaningful(d) {
  return (
    ADD_DRAFT_TEXT.some(id => d.fields[id].trim()) ||
    !!d.city ||
    !!d.country ||
    d.waypoints.length > 0 ||
    !!d.flight.from ||
    !!d.flight.to ||
    d.files.length > 0
  );
}

// убрать из хранилища только своё: черновик другой вкладки не трогаем
function addDraftRemoveOwn() {
  if (addDraftOwn !== null && prefGet(ADD_DRAFT_KEY) === addDraftOwn) prefRemove(ADD_DRAFT_KEY);
  addDraftOwn = null;
}

function addDraftWrite() {
  clearTimeout(addDraftTimer);
  addDraftTimer = null;
  if (READ_ONLY || addDraftFrozen || editingId) return;
  const draft = addDraftCollect();
  if (!draft) {
    addDraftRemoveOwn();
    addDraftNote(false);
    return;
  }
  const raw = JSON.stringify(draft);
  if (prefSet(ADD_DRAFT_KEY, raw)) addDraftOwn = raw;
}

// форма изменилась — записать чуть погодя
function addDraftTouch() {
  if (READ_ONLY || addDraftRestoring || editingId) return;
  clearTimeout(addDraftTimer);
  addDraftTimer = setTimeout(addDraftWrite, ADD_DRAFT_DELAY);
}
// уходим со страницы — не ждать задержки; пишем только несохранённые изменения
function addDraftFlush() {
  if (addDraftTimer) addDraftWrite();
}

// перед «Сохранить»: черновик на диске совпадает с тем, что в форме
function addDraftBeforeSave() {
  addDraftWrite();
}
function addDraftAfterSave(saved) {
  clearTimeout(addDraftTimer);
  addDraftTimer = null;
  addDraftFrozen = !saved;
  // пока шло сохранение («Строим маршрут…»), могли открыть правку: отложенное —
  // это та самая запись, и после правки возвращать её нельзя
  addDraftStashed = null;
  if (!saved) return;
  addDraftRemoveOwn();
  addDraftFiles = [];
  addDraftNote(false);
}
// ---------- маршрут по городам: пока ждём дороги (v3.54) ----------
// За эти секунды в форме могли открыть правку, начать новую запись или поменять
// точки. Поэтому убираем только то, что ушло в запись и осталось как было.
const ADD_ENTRY_TEXT = ['fieldName', 'fieldPhoto', 'fieldInstagram', 'fieldMapLink', 'fieldDocLink', 'fieldNotes', 'fieldTrip'];
const addDraftSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// что осталось от черновика d после сохранения sent; пусто — null
function addDraftLeft(d, sent) {
  if (!d) return null;
  const fields = { ...d.fields };
  ADD_DRAFT_TEXT.forEach(id => {
    if (fields[id] === sent.fields[id]) fields[id] = '';
  });
  if (fields.fieldColor === sent.fields.fieldColor) fields.fieldColor = DEFAULT_COLOR[d.type];
  const left = {
    ...d,
    fields,
    hidden: d.hidden && !sent.hidden,
    city: addDraftSame(d.city, sent.city) ? null : d.city,
    country: d.country === sent.country ? null : d.country,
    waypoints: addDraftSame(d.waypoints, sent.waypoints) ? [] : d.waypoints,
    flight: addDraftSame(d.flight, sent.flight) ? { from: null, to: null } : d.flight,
    files: addDraftSame(d.files, sent.files) ? [] : d.files
  };
  return addDraftMeaningful(left) ? left : null;
}

// ответ пришёл: очистить сохранённое в форме, а во время правки — в отложенном черновике
function addDraftRelease(sent, round) {
  const sameEntry = round === addFormRound; // нет — поля уже другой новой записи
  if (addDraftSame(routeWaypoints, sent.waypoints)) {
    routeWaypoints = [];
    renderRouteWaypoints();
  }
  if (editingId) {
    if (sameEntry) addDraftStashed = addDraftLeft(addDraftStashed, sent);
    else if (addDraftStashed && addDraftSame(addDraftStashed.waypoints, sent.waypoints)) addDraftStashed.waypoints = [];
    return;
  }
  if (!sameEntry) return;
  ADD_ENTRY_TEXT.forEach(id => {
    if (draftField(id).value === sent.fields[id]) draftField(id).value = '';
  });
  if (sent.hidden) draftField('fieldHidden').checked = false;
  if (draftField('fieldColor').value === sent.fields.fieldColor) setFieldColor(DEFAULT_COLOR[currentType]);
  updateFormMoreSummary();
}

// то же, что addDraftAfterSave, но набранное за время ожидания не пропадает
function addDraftAfterRouteSave(saved, sent) {
  clearTimeout(addDraftTimer);
  addDraftTimer = null;
  addDraftFrozen = !saved;
  if (!saved) {
    // на диске — несохранённая запись, что бы ни набрали в форме после нажатия
    const disk = prefGet(ADD_DRAFT_KEY);
    const raw = JSON.stringify(sent);
    if ((disk === null || disk === addDraftOwn) && prefSet(ADD_DRAFT_KEY, raw)) addDraftOwn = raw;
    return;
  }
  addDraftRemoveOwn();
  addDraftFiles = [];
  addDraftNote(false);
  if (!editingId) {
    if (addDraftLeft(addDraftCollect(), sent)) addDraftWrite();
  } else if (addDraftStashed) {
    const raw = JSON.stringify(addDraftStashed);
    if (prefSet(ADD_DRAFT_KEY, raw)) addDraftOwn = raw;
  }
}

// записи сохранились (любым действием): вместе с ними и та, чьё сохранение не
// удалось, — её черновик больше не нужен, а набранное после сбоя снова пишем
function addDraftAfterDataSaved() {
  if (!addDraftFrozen) return;
  addDraftFrozen = false;
  addDraftRemoveOwn();
  addDraftTouch();
}

// начали править запись: форму займут её значения — черновик откладываем
function addDraftStash() {
  if (READ_ONLY) return;
  addDraftFlush();
  addDraftStashed = addDraftCollect(); // после сбоя в форме только набранное позже
  addDraftNote(false);
}
function addDraftUnstash() {
  const draft = addDraftStashed;
  addDraftStashed = null;
  if (!draft) return;
  addDraftApply(draft);
  // пока шла правка, заморозка могла сняться — на диске пусто, записать заново
  if (prefGet(ADD_DRAFT_KEY) === null) addDraftWrite();
}

function addDraftNote(on) {
  const box = draftField('draftNote');
  box.hidden = !on;
  if (!on) return;
  const missing = addDraftMissingFiles().join(', ');
  const files = !missing
    ? ''
    : pendingGpxList.length
      ? ` Ещё не выбраны: ${missing} — выберите все файлы разом.`
      : ` Файлы треков в нём не хранятся, выберите заново: ${missing}.`;
  draftField('draftNoteText').textContent = 'Это черновик — запись ещё не сохранена.' + files;
}
// выбрали треки — просьба в строке могла устареть
function addDraftFilesChosen() {
  if (!draftField('draftNote').hidden) addDraftNote(true);
  addDraftTouch();
}
// начинают новую запись (с карты, из поиска, очистка): прежнее к ней не относится
function addDraftForget() {
  addFormRound++;
  addDraftFiles = [];
  addDraftNote(false);
}

// разбор сохранённого: всё проверяем — строка в хранилище могла испортиться
function addDraftParse(raw) {
  const d = JSON.parse(raw);
  if (!d || d.v !== 1 || !['country', 'city', 'route'].includes(d.type) || !d.fields || typeof d.fields !== 'object') return null;
  const str = v => (typeof v === 'string' ? v : '');
  const point = p => !!p && typeof p === 'object' && Number.isFinite(p.lat) && Number.isFinite(p.lng);
  const airport = a => (point(a) && typeof a.code === 'string' && typeof a.city === 'string' ? a : null);
  const fields = {};
  ADD_DRAFT_TEXT.concat(ADD_DRAFT_REST).forEach(id => (fields[id] = str(d.fields[id])));
  return {
    ...d,
    fields,
    city: point(d.city) ? { ...d.city, name: str(d.city.name) || null, countryKey: str(d.city.countryKey) || null, label: str(d.city.label) } : null,
    country: COUNTRY_RU[d.country] ? d.country : null,
    waypoints: (Array.isArray(d.waypoints) ? d.waypoints : [])
      .filter(w => point(w) && typeof w.name === 'string')
      .map(w => ({ name: w.name, lat: w.lat, lng: w.lng, countryKey: str(w.countryKey) || null })),
    flight: { from: airport(d.flight && d.flight.from), to: airport(d.flight && d.flight.to) },
    files: (Array.isArray(d.files) ? d.files : []).filter(f => typeof f === 'string')
  };
}

// вернуть черновик в чистую форму «Добавить»
function addDraftApply(d) {
  addDraftRestoring = true;
  try {
    const f = d.fields;
    const set = id => (draftField(id).value = f[id]);
    applyTypeUI(d.type);
    currentStatus = d.status === 'wishlist' ? 'wishlist' : 'visited';
    document.querySelectorAll('.type-btn[data-status]').forEach(b => setChipActive(b, b.dataset.status === currentStatus));
    document.querySelector(`.type-btn[data-source="${d.source === 'cities' ? 'cities' : 'gpx'}"]`).click();
    activityChosen = !!d.activityChosen;
    ['fieldActivity', 'fieldTerrain', 'fieldTrackDays', 'fieldYear', 'fieldMonth', 'fieldPurpose', 'fieldCompany', 'fieldSeason'].forEach(set);
    // незнакомое значение списка оставило бы его пустым
    if (!draftField('fieldActivity').value) draftField('fieldActivity').value = 'hiking';
    if (!draftField('fieldTerrain').value) draftField('fieldTerrain').value = 'road';
    updateHikingDaysVisibility();
    updateCommunityVisibility();
    if (f.fieldCompany === 'group') fillCommunitySelect(f.fieldCommunity);
    setFormDates(f.fieldDateFrom, f.fieldDateTo);
    setExactDatesOpen(!!d.dates);
    if (/^#[0-9a-f]{6}$/i.test(f.fieldColor)) setFieldColor(f.fieldColor);
    ADD_DRAFT_TEXT.forEach(set);
    draftField('fieldFavorite').checked = !!d.favorite;
    draftField('fieldHidden').checked = !!d.hidden;
    if (d.city) {
      pendingLatLng = L.latLng(d.city.lat, d.city.lng);
      pendingCityName = d.city.name;
      pendingCityCountryKey = d.city.countryKey;
      set('fieldCityCountry');
      setSelectedTag('citySelectedTag', d.city.label || d.city.name || 'Точка на карте', clearCitySelection);
    } else set('fieldCityCountry');
    if (d.country) {
      pendingCountryKey = d.country;
      setSelectedTag('countrySelectedTag', COUNTRY_RU[d.country], clearCountrySelection);
    }
    routeWaypoints = d.waypoints;
    renderRouteWaypoints();
    flightPick.from = d.flight.from;
    flightPick.to = d.flight.to;
    renderFlightPicked();
    setFormMoreOpen(!!d.more);
    renderCityCountryAsk();
    draftField('fieldAlsoCountry').checked = d.alsoCountry !== false;
    updateFormMoreSummary();
    addDraftFiles = d.files;
    addDraftNote(true);
  } finally {
    addDraftRestoring = false;
  }
}

// при запуске, когда записи уже прочитаны
function addDraftRestore() {
  if (READ_ONLY) return;
  const raw = prefGet(ADD_DRAFT_KEY);
  if (!raw) return;
  try {
    const draft = addDraftParse(raw);
    if (!draft) throw new Error('незнакомый вид черновика');
    addDraftApply(draft);
    addDraftOwn = raw;
  } catch (e) {
    console.warn('Черновик не читается — удалён:', e && e.message);
    prefRemove(ADD_DRAFT_KEY);
  }
}

// «Очистить черновик» и замена всех данных из файла
function addDraftDiscard() {
  if (READ_ONLY) return;
  clearTimeout(addDraftTimer);
  addDraftTimer = null;
  addDraftStashed = null;
  addDraftFrozen = false;
  addDraftOwn = null;
  prefRemove(ADD_DRAFT_KEY);
  addDraftForget();
}
// пустая форма «Добавить»: то, что не сбрасывает выход из правки, — здесь
function addDraftResetForm() {
  exitEditMode({ fresh: true });
  routeWaypoints = [];
  renderRouteWaypoints();
  pendingGpxList = [];
  const drop = draftField('fileDrop');
  drop.textContent = 'Нажмите, чтобы выбрать один или несколько .gpx файлов';
  drop.classList.remove('has-file');
  draftField('gpxInput').value = '';
  draftField('routeCitySearch').value = '';
  draftField('routeCountrySuggest').innerHTML = '';
  document.querySelector('.type-btn[data-source="gpx"]').click();
}

if (!READ_ONLY) {
  const section = draftField('addEntrySection');
  ['input', 'change'].forEach(ev => section.addEventListener(ev, addDraftTouch));
  // выбор кнопками; добавленное подсказкой или картой отмечают setSelectedTag и соседи
  section.addEventListener('click', e => {
    if (e.target.closest('.type-btn, .color-sw, .selected-tag button, #exactDatesToggle, #formMoreToggle')) addDraftTouch();
  });
  draftField('draftClearBtn').addEventListener('click', () => {
    if (!confirm('Очистить черновик? Введённое в форме пропадёт.')) return;
    addDraftResetForm();
    addDraftDiscard();
  });
  window.addEventListener('pagehide', addDraftFlush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') addDraftFlush();
  });
  // другая вкладка сохранила или очистила черновик — не записывать его заново
  window.addEventListener('storage', e => {
    if (e.key !== ADD_DRAFT_KEY || e.newValue !== null) return;
    clearTimeout(addDraftTimer);
    addDraftTimer = null;
    addDraftOwn = null;
    addDraftStashed = null;
    addDraftNote(false);
  });
}
