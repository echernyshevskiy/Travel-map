// ---------- selection tag helper ----------
function setSelectedTag(containerId, label, onClear) {
  clearFormErrors(); // место выбрано — ошибка «выберите…» больше не нужна
  addDraftTouch();
  const container = document.getElementById(containerId);
  container.innerHTML = '';
  const tag = document.createElement('div');
  tag.className = 'selected-tag';
  tag.innerHTML = `<span>✓ ${escapeHtml(label)}</span>`;
  const btn = document.createElement('button');
  btn.textContent = '✕';
  btn.title = 'Сбросить выбор';
  btn.setAttribute('aria-label', `Сбросить выбор: ${label}`);
  btn.addEventListener('click', () => {
    onClear();
    // пока выбор есть, поле поиска спрятано (стили) — после сброса курсор сразу в нём
    const search = document.getElementById(containerId.replace('SelectedTag', 'Search'));
    if (search && search.offsetParent) search.focus();
  });
  tag.appendChild(btn);
  container.appendChild(tag);
  // место города выбрано (поиск, карта, «Что здесь?») — пересчитать «и отметить страну»
  if (containerId === 'citySelectedTag') renderCityCountryAsk();
}
function clearCountrySelection() {
  pendingCountryKey = null;
  document.getElementById('countrySelectedTag').innerHTML = '';
  document.getElementById('countrySearch').value = '';
}
function clearCitySelection() {
  pendingLatLng = null;
  pendingCityName = null;
  pendingCityCountryKey = null;
  document.getElementById('citySelectedTag').innerHTML = '';
  document.getElementById('citySearch').value = '';
  const ccSel = document.getElementById('fieldCityCountry');
  if (ccSel) ccSel.value = '';
  renderCityCountryAsk();
}

// ---------- country autocomplete (local list) ----------
const countrySearchInput = document.getElementById('countrySearch');
const countrySuggestBox = document.getElementById('countrySuggest');
let countryHlIndex = -1;
let countryMatches = [];

countrySearchInput.addEventListener('input', () => {
  const q = countrySearchInput.value.trim().toLowerCase();
  countryHlIndex = -1;
  if (!q) {
    countrySuggestBox.style.display = 'none';
    return;
  }
  countryMatches = COUNTRY_LIST_SELECTABLE.filter(c => c.ru.toLowerCase().includes(q)).slice(0, 8);
  renderCountrySuggestions();
});
countrySearchInput.addEventListener('keydown', e => {
  if (countrySuggestBox.style.display === 'none') return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    countryHlIndex = Math.min(countryHlIndex + 1, countryMatches.length - 1);
    renderCountrySuggestions();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    countryHlIndex = Math.max(countryHlIndex - 1, 0);
    renderCountrySuggestions();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const idx = countryHlIndex >= 0 ? countryHlIndex : 0;
    if (countryMatches[idx]) pickCountry(countryMatches[idx]);
  } else if (e.key === 'Escape') {
    countrySuggestBox.style.display = 'none';
  }
});
document.addEventListener('click', e => {
  if (!countrySearchInput.contains(e.target) && !countrySuggestBox.contains(e.target)) countrySuggestBox.style.display = 'none';
});
function renderCountrySuggestions() {
  if (countryMatches.length === 0) {
    countrySuggestBox.innerHTML = `<div class="suggest-empty">Ничего не найдено</div>`;
    countrySuggestBox.style.display = 'block';
    fitSuggestBox(countrySuggestBox);
    return;
  }
  countrySuggestBox.innerHTML = '';
  countryMatches.forEach((m, i) => {
    const el = document.createElement('div');
    el.className = 'suggest-item' + (i === countryHlIndex ? ' hl' : '');
    el.textContent = m.ru;
    el.addEventListener('click', () => pickCountry(m));
    countrySuggestBox.appendChild(el);
  });
  countrySuggestBox.style.display = 'block';
  fitSuggestBox(countrySuggestBox);
}
function pickCountry(m) {
  pendingCountryKey = m.key;
  countrySearchInput.value = '';
  countrySuggestBox.style.display = 'none';
  setSelectedTag('countrySelectedTag', m.ru, clearCountrySelection);
  if (!document.getElementById('fieldName').value.trim()) {
    document.getElementById('fieldName').value = m.ru;
  }
}

// ---------- city autocomplete (Nominatim live search, results in Russian) ----------
const citySearchInput = document.getElementById('citySearch');
const citySuggestBox = document.getElementById('citySuggest');
let cityHlIndex = -1;
let cityMatches = [];
let cityDebounceTimer = null;

citySearchInput.addEventListener('input', () => {
  const q = citySearchInput.value.trim();
  clearTimeout(cityDebounceTimer);
  if (!q || q.length < 2) {
    citySuggestBox.style.display = 'none';
    renderCityCountryAsk();
    return;
  }
  cityDebounceTimer = setTimeout(() => {
    fetchCitySuggestions(q);
    renderCityCountryAsk(); // название вписано целиком — «и отметить страну» видно до сохранения (v3.48)
  }, 120);
});
citySearchInput.addEventListener('keydown', e => {
  if (citySuggestBox.style.display === 'none') return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    cityHlIndex = Math.min(cityHlIndex + 1, cityMatches.length - 1);
    renderCitySuggestions();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    cityHlIndex = Math.max(cityHlIndex - 1, 0);
    renderCitySuggestions();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const idx = cityHlIndex >= 0 ? cityHlIndex : 0;
    if (cityMatches[idx]) pickCity(cityMatches[idx]);
    else if (suggestOnline.city) suggestOnline.city();
  } else if (e.key === 'Escape') {
    citySuggestBox.style.display = 'none';
  }
});
document.addEventListener('click', e => {
  if (!citySearchInput.contains(e.target) && !citySuggestBox.contains(e.target)) citySuggestBox.style.display = 'none';
});
// online — человек попросил искать в сети; при наборе — только справочник (см. offerOnlineSearch)
async function fetchCitySuggestions(q, online) {
  try {
    const seq = ++suggestSeq.city;
    const quick = localCitySearch(q, 8).map(cityAsMatch);
    suggestOnline.city = online ? null : () => fetchCitySuggestions(q, true);
    if (quick.length || !online) {
      cityMatches = quick;
      cityHlIndex = -1;
      renderCitySuggestions();
    }
    if (!online) return;
    // пока ждём сеть (запросы к Nominatim не чаще раза в секунду) — видно, что поиск идёт
    if (!quick.length) citySuggestBox.innerHTML = '';
    citySuggestBox.insertAdjacentHTML('beforeend', '<div class="suggest-empty suggest-searching">Ищу в сети…</div>');
    citySuggestBox.style.display = 'block';
    fitSuggestBox(citySuggestBox);
    const res = await queryNominatimSettlements(q).catch(err => {
      if (quick.length) return [];
      throw err;
    });
    if (seq !== suggestSeq.city) return; // пока ждали, пользователь набрал дальше
    cityMatches = mergeSettlementMatches(res, quick);
    cityHlIndex = -1;
    renderCitySuggestions();
    clearServiceIssue('поиск городов');
  } catch (err) {
    citySuggestBox.innerHTML = `<div class="suggest-empty">Нет связи — укажите место на карте (ссылка под полем)</div>`;
    reportServiceIssue('поиск городов');
  }
}
function renderCitySuggestions() {
  if (cityMatches.length === 0) {
    citySuggestBox.innerHTML = `<div class="suggest-empty">Ничего не найдено</div>`;
    citySuggestBox.style.display = 'block';
    offerOnlineSearch(citySuggestBox, 'city');
    fitSuggestBox(citySuggestBox);
    return;
  }
  citySuggestBox.innerHTML = '';
  cityMatches.forEach((m, i) => {
    const el = document.createElement('div');
    el.className = 'suggest-item' + (i === cityHlIndex ? ' hl' : '');
    el.textContent = m.full;
    el.addEventListener('click', () => pickCity(m));
    citySuggestBox.appendChild(el);
  });
  citySuggestBox.style.display = 'block';
  offerOnlineSearch(citySuggestBox, 'city');
  fitSuggestBox(citySuggestBox);
}
function pickCity(m) {
  pendingLatLng = { lat: m.lat, lng: m.lng };
  pendingCityName = m.name;
  pendingCityCountryKey = findAnyCountryKeyByRuName(m.country, m.countryCode);
  const ccSel = document.getElementById('fieldCityCountry');
  if (ccSel) ccSel.value = pendingCityCountryKey || '';
  citySearchInput.value = '';
  citySuggestBox.style.display = 'none';
  setSelectedTag('citySelectedTag', m.full, clearCitySelection);
  if (!document.getElementById('fieldName').value.trim()) {
    document.getElementById('fieldName').value = m.name;
  }
  renderCityCountryAsk();
}

function findAnyCountryKeyByRuName(ruName, isoCode) {
  if (isoCode) {
    const key = ISO_TO_COUNTRY_KEY[isoCode.toUpperCase()];
    if (key) return key;
  }
  if (!ruName) return null;
  const target = ruName.trim().toLowerCase();
  const match = COUNTRY_LIST.find(c => c.ru.toLowerCase() === target);
  return match ? match.key : null;
}

// Контекст берётся из той же формы, что заполняет пользователь. Один и тот же
// блок чтения полей и создания записи страны стоял в двух подсказках — по
// городу и по точкам маршрута. При добавлении поля в форму их легко было
// развести, поэтому вынесен в общее место.
function readFormContext() {
  const company = document.getElementById('fieldCompany').value || undefined;
  return {
    year: parseInt(document.getElementById('fieldYear').value) || new Date().getFullYear(),
    month: parseInt(document.getElementById('fieldMonth').value) || undefined,
    purpose: document.getElementById('fieldPurpose').value || undefined,
    company,
    community: formCommunityValue(),
    season: document.getElementById('fieldSeason').value || undefined,
    trip: document.getElementById('fieldTrip').value.trim()
  };
}

function makeCountryEntry(key, ctx) {
  return {
    id: genId(),
    type: 'country',
    name: COUNTRY_RU[key] || key,
    countryKey: key,
    photos: [],
    notes: '',
    color: DEFAULT_COLOR.country,
    status: 'visited',
    tripOrder: nextTripOrder(ctx.trip),
    ...ctx
  };
}

function suggestMissingCountriesForWaypoints(waypoints) {
  const container = document.getElementById('routeCountrySuggest');
  container.innerHTML = '';
  const keys = [...new Set(waypoints.map(w => w.countryKey).filter(k => k && k !== HOME_COUNTRY_KEY))];
  const missing = keys.filter(key => !allEntries.some(e => e.type === 'country' && e.countryKey === key && e.status !== 'wishlist'));
  if (missing.length === 0) return;

  const names = missing.map(key => COUNTRY_RU[key] || key);
  const banner = document.createElement('div');
  banner.className = 'selected-tag';
  banner.style.borderColor = 'var(--amber-dim)';
  banner.innerHTML = `<span>Также отметить как посещённые страны маршрута: ${names.map(escapeHtml).join(', ')}?</span>`;
  const btn = document.createElement('button');
  btn.textContent = missing.length > 1 ? 'Отметить все' : 'Отметить';
  btn.style.color = 'var(--amber)';
  btn.style.fontWeight = '600';
  btn.addEventListener('click', async () => {
    const ctx = readFormContext();
    missing.forEach(key => allEntries.push(makeCountryEntry(key, ctx)));
    const saved = await saveData();
    rebuildAll();
    if (saved) toast(`Добавлено стран: ${missing.length}`);
    container.innerHTML = '';
  });
  banner.appendChild(btn);
  container.appendChild(banner);
}

// ---------- «и отметить страну» при сохранении города (v3.16) ----------
// Город страну не засчитывает (одно определение «стран» — src/lib/countries.js).
// Если у страны города нет посещённой записи за год из формы, над «Сохранить»
// видна галочка «и отметить страну Грузию»; она применяется тем же «Сохранить»,
// и новая страна получает печать в паспорте. Раньше здесь была подсказка с
// кнопкой «Добавить», которая отмечала страну сразу, ещё до сохранения города.
// Галочка по умолчанию стоит; снятая остаётся снятой, пока не сменится страна
// (страна, для которой она показана, — в data-key: функция зовётся и при запуске,
// раньше, чем дошла бы очередь до переменной этого файла).
// Город не выбран из подсказок, но вписан целиком и такой один — «Сохранить» возьмёт
// его сам (08-save.js), поэтому и про страну спрашиваем заранее (v3.48)
function typedCityMatch() {
  const typed = normSearch(document.getElementById('citySearch').value);
  if (typed.length < 2) return null;
  const pool = mergeSettlementMatches(cityMatches, localCitySearch(typed, 8).map(cityAsMatch));
  const exact = pool.filter(m => normSearch(m.name) === typed);
  return exact.length === 1 ? exact[0] : null;
}
function cityCountryAskState() {
  if (READ_ONLY || editingId || currentType !== 'city' || currentStatus !== 'visited') return null;
  const typed = pendingLatLng ? null : typedCityMatch();
  if (!pendingLatLng && !typed) return null;
  const key = typed ? findAnyCountryKeyByRuName(typed.country, typed.countryCode) : document.getElementById('fieldCityCountry').value || pendingCityCountryKey;
  // дом как страна не отмечается — он и так в счёте
  if (!key || key === HOME_COUNTRY_KEY || !COUNTRY_RU[key]) return null;
  const year = parseInt(document.getElementById('fieldYear').value, 10) || new Date().getFullYear();
  const ask = countryAskFor(allEntries, key, year);
  return ask ? { ...ask, key, year } : null;
}
function renderCityCountryAsk() {
  const box = document.getElementById('cityCountryAsk');
  if (!box) return;
  const st = cityCountryAskState();
  box.hidden = !st;
  if (!st) {
    delete box.dataset.key;
    return;
  }
  const acc = countryAccusative(COUNTRY_RU[st.key] || st.key);
  document.getElementById('cityCountryAskText').textContent =
    st.mode === 'wishlist'
      ? `и отметить ${acc} посещённой — сейчас в планах`
      : st.mode === 'year'
        ? `и отметить ${acc} за ${st.year} год — уже есть за ${st.years.join(', ')}`
        : `и отметить страну ${acc}`;
  if (box.dataset.key !== st.key) document.getElementById('fieldAlsoCountry').checked = true;
  box.dataset.key = st.key;
}
// Вызывается из «Сохранить» до записи города: что сделать со страной, если галочка
// видна и стоит. Состояние берётся заново — год и страну могли поменять.
function takeCityCountryAsk() {
  const box = document.getElementById('cityCountryAsk');
  if (!box || box.hidden || !document.getElementById('fieldAlsoCountry').checked) return null;
  return cityCountryAskState();
}
// Применить к данным (без сохранения — его делает «Сохранить»). ctx — поля города.
function applyCityCountryAsk(st, ctx) {
  if (!st) return null;
  if (st.mode === 'wishlist') {
    const wish = allEntries.find(e => e.id === st.id);
    if (!wish) return null;
    // как «Я был» в списке: год, месяц и сезон — из формы, даты — тоже (markNewEntriesHidden их не трогает)
    wish.status = 'visited';
    wish.year = ctx.year;
    if (ctx.month) {
      wish.month = ctx.month;
      wish.season = seasonForMonth(ctx.month);
    } else delete wish.month;
    applyDates(wish, readFormDates());
    return wish;
  }
  const entry = makeCountryEntry(st.key, ctx);
  allEntries.push(entry);
  return entry;
}
['change', 'input'].forEach(ev => document.getElementById('fieldCityCountry').addEventListener(ev, renderCityCountryAsk));

// Подсказки под полями формы закрываются, как только курсор ушёл из поля — куда
// угодно: Tab, «Далее» на клавиатуре телефона, переход в другое поле из кода
// (v3.26). Раньше их закрывало только касание вне поля, и при переходе без
// касания список оставался висеть поверх следующих полей. Нажатие в самом списке
// курсор из поля не уводит (mousedown без фокуса) — выбор подсказки срабатывает.
(function setupSuggestClose() {
  document.querySelectorAll('#addEntrySection .suggest-box').forEach(box => {
    const input = box.previousElementSibling;
    if (!input || input.tagName !== 'INPUT') return;
    box.addEventListener('mousedown', e => e.preventDefault());
    input.addEventListener('focusout', e => {
      if (e.relatedTarget && box.contains(e.relatedTarget)) return;
      box.style.display = 'none';
    });
  });
})();
