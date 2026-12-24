function renderHomeRegion() {
  if (!HAS_HOME) return; // дома нет — нечего закрашивать и нет метки
  const geom = getCountryGeometry(HOME_COUNTRY_KEY);
  if (!geom) return;
  const layer = (homeRegionLayer = L.geoJSON(geom, {
    style: { color: homeInk(), weight: 1.5, fillColor: homeInk(), fillOpacity: 0.1, dashArray: '2,5' },
    interactive: true
  }).addTo(map));
  // Домашний регион раньше показывал только справку: ни добавить город, ни
  // узнать, что здесь. Но по своей стране тоже ездят и открывают новые места.
  layer.on('click', ev => {
    L.DomEvent.stopPropagation(ev);
    if (placingCity || placingCountry || quizMapActive()) {
      handleMapClick(ev);
      return;
    }
    openCountryPopup(HOME_COUNTRY_KEY, ev.latlng);
  });

  // Метка дома (v3.31): домик синими чернилами дома с бумажной обводкой вместо
  // цветного эмодзи 🏠 — заметный и по форме не похожий на круглые точки городов
  const homeIcon = new LabeledDivIcon({
    label: READ_ONLY ? friendsHomeLabel(FRIENDS_AUTHOR, COUNTRY_RU[HOME_COUNTRY_KEY]) : 'Дом: ' + HOME_LOCATION.name,
    className: '',
    html: `<svg class="home-marker" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M3 11.2 12 3.6l9 7.6-1.6 1.6-1.2-1V20.5H5.8v-8.7l-1.2 1z"/><path class="home-marker-door" d="M10 20.5v-5h4v5"/></svg>`,
    iconSize: [22, 22],
    iconAnchor: [11, 13]
  });
  L.marker([HOME_LOCATION.lat, HOME_LOCATION.lng], { icon: homeIcon, zIndexOffset: -1000 })
    .addTo(map)
    .bindPopup(
      `<div style="font-family:var(--font-text);"><b class="home-popup-title">${uiIcon('home')} ${escapeHtml(READ_ONLY ? friendsHomeLabel(FRIENDS_AUTHOR, COUNTRY_RU[HOME_COUNTRY_KEY]) : HOME_LOCATION.name)}</b><br><span class="u-dim">Точка отсчёта для «самой дальней точки» в статистике.</span></div>`
    )
    .on('click', L.DomEvent.stopPropagation);
}

// Как дом назван на экране. У друзей — только страна (v3.33, FF3): город дома
// не показывается ни в подписях, ни в статистике, ни в паспорте.
function homeShownName() {
  return READ_ONLY ? COUNTRY_RU[HOME_COUNTRY_KEY] || 'дом друга' : HAS_HOME ? HOME_LOCATION.name : 'не указан';
}

// ---------- настройка «Дом» (B6) ----------
// Город выбирается из встроенного справочника (без сети); страна и часовой пояс
// берутся из него же. Хранится на этом устройстве (travel-map-home). После
// выбора приложение перезапускается: дом влияет на статистику, карточки стран,
// глобус, квиз и импорт — проще пересчитать всё с нуля, чем каждое по отдельности.
function saveHomeSetting(home) {
  prefSet(HOME_ASKED_KEY, '1'); // решение принято — больше не спрашиваем и Москву не подставляем
  if (home) prefSet(HOME_SETTING_KEY, JSON.stringify(home));
  else prefRemove(HOME_SETTING_KEY);
  // после перезапуска — сообщение и центр на доме (homeJustSet)
  try {
    if (home) sessionStorage.setItem(HOME_NEW_KEY, '1');
  } catch (e) {
    /* хранилище недоступно — обойдёмся без сообщения */
  }
  location.reload();
}
const HOME_NEW_KEY = 'travel-map-home-new';
// Вызывается из запуска (45-init.js), когда записи уже прочитаны и нарисованы (v3.48)
function homeJustSet() {
  try {
    if (!sessionStorage.getItem(HOME_NEW_KEY)) return;
    sessionStorage.removeItem(HOME_NEW_KEY);
  } catch (e) {
    return;
  }
  if (READ_ONLY || !HAS_HOME) return;
  map.setView([HOME_LOCATION.lat, HOME_LOCATION.lng], 5, { animate: false });
  toast(`Дом: ${HOME_LOCATION.name.split(',')[0]}`);
  offerHomeUnmark();
}
// дом как страна не отмечается — а отметка могла появиться раньше, чем его указали
const homeCountryMarks = () => allEntries.filter(e => e.type === 'country' && e.status !== 'wishlist' && e.countryKey === HOME_COUNTRY_KEY);
function offerHomeUnmark() {
  const marks = homeCountryMarks();
  const box = document.getElementById('homeDouble');
  if (!box || !marks.length) return;
  const years = [...new Set(marks.map(e => e.year))].sort((a, b) => a - b).join(', ');
  document.getElementById('homeDoubleText').textContent =
    `${COUNTRY_RU[HOME_COUNTRY_KEY]} — ваш дом, а в записях есть отметка этой страны (${years}). Дом не считается посещённой страной.`;
  document.getElementById('homeDoubleRemove').textContent = marks.length > 1 ? 'Снять отметки' : 'Снять отметку';
  box.hidden = false;
}
async function removeHomeMarks() {
  document.getElementById('homeDouble').hidden = true;
  const ids = new Set(homeCountryMarks().map(e => e.id));
  if (!ids.size) return;
  const items = [];
  allEntries.forEach((entry, index) => {
    if (ids.has(entry.id)) items.push({ entry, index });
  });
  const trips = new Set(items.map(i => i.entry.trip).filter(Boolean));
  const before = allEntries;
  allEntries = allEntries.filter(e => !ids.has(e.id));
  // описания опустевших поездок чистит finishUndo, когда «Отменить» уже недоступно (v3.49):
  // раньше они стирались сразу, и отмена возвращала отметку без описания поездки
  setLastAction({ type: 'delete', items, tripsToCleanup: trips });
  const saved = await saveData();
  if (!saved) {
    allEntries = before;
    lastAction = null;
  }
  rebuildAll();
  renderTable();
  if (saved) showUndoToast(items.length > 1 ? 'Отметки дома сняты' : 'Отметка дома снята');
}
document.getElementById('homeDoubleRemove').addEventListener('click', removeHomeMarks);
document.getElementById('homeDoubleKeep').addEventListener('click', () => {
  document.getElementById('homeDouble').hidden = true;
});
(function setupHomeSection() {
  const cur = document.getElementById('homeCurrent');
  const statHome = document.getElementById('statHomeF');
  if (statHome) statHome.textContent = homeShownName();
  const section = document.getElementById('homeSection');
  if (!cur || !section) return;
  // у друзей дом не настраивается: там всегда точка по умолчанию
  if (READ_ONLY) {
    section.remove();
    return;
  }
  cur.textContent = HAS_HOME ? HOME_LOCATION.name : 'Не указан';
  const btn = document.getElementById('homeChangeBtn'),
    editor = document.getElementById('homeEditor'),
    input = document.getElementById('homeSearch'),
    box = document.getElementById('homeSuggest'),
    reset = document.getElementById('homeResetBtn');
  reset.hidden = !HAS_HOME; // убирать нечего, пока дома нет
  btn.textContent = HAS_HOME ? 'Изменить дом' : 'Указать дом';
  const statSet = document.getElementById('statSetHome');
  if (statSet) {
    statSet.hidden = HAS_HOME;
    statSet.addEventListener('click', openHomeSettings);
  }
  let found = [];
  btn.addEventListener('click', () => {
    editor.hidden = !editor.hidden;
    btn.setAttribute('aria-expanded', String(!editor.hidden));
    if (!editor.hidden) input.focus();
  });
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'homeEditor');
  input.addEventListener('input', () => {
    found = localCitySearch(input.value, 8, HAS_HOME ? [HOME_LOCATION.lat, HOME_LOCATION.lng] : undefined).filter(
      c => c.countryKey && COUNTRY_RU[c.countryKey]
    );
    if (!found.length) {
      box.style.display = 'none';
      box.innerHTML = '';
      return;
    }
    box.innerHTML = found
      .map(
        (c, i) =>
          `<div class="suggest-item ws-item" role="option" tabindex="-1" data-home-i="${i}">${countryFlag(c.countryKey) || uiIcon('pin')} ${escapeHtml(c.name)}<span class="ws-sub">${escapeHtml([c.region, COUNTRY_RU[c.countryKey]].filter(Boolean).join(', '))}</span></div>`
      )
      .join('');
    box.style.display = 'block';
  });
  const pick = i => {
    const c = found[i];
    if (!c) return;
    const name = `${c.name}, ${COUNTRY_RU[c.countryKey]}`;
    saveHomeSetting({ name, lat: c.lat, lng: c.lng, countryKey: c.countryKey });
  };
  box.addEventListener('click', ev => {
    const it = ev.target.closest('[data-home-i]');
    if (it) pick(+it.dataset.homeI);
  });
  input.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' && found.length) {
      ev.preventDefault();
      pick(0);
    }
  });
  reset.addEventListener('click', () => saveHomeSetting(null));
})();

// ---------- имя автора для версии для друзей (v3.33) ----------
// Необязательное. Лежит в файле данных ({ name, updatedAt }, 02-storage.js) и
// уходит в версию для друзей тем же путём, что и записи, — синхронизацией с
// GitHub (43-sync.js) или файлом резервной копии. Сохраняется по уходу из поля
// и по Enter; у друзей раздела нет.
function renderFriendsAuthorField() {
  const input = document.getElementById('friendsAuthorInput');
  if (input && document.activeElement !== input) input.value = friendsAuthor.name;
  const nudge = document.getElementById('friendsAuthorNudge');
  if (nudge) nudge.hidden = !!friendsAuthor.name;
}
(function setupFriendsAuthor() {
  const section = document.getElementById('friendsAuthorSection');
  const input = document.getElementById('friendsAuthorInput');
  if (!section || !input) return;
  if (READ_ONLY) {
    section.remove();
    return;
  }
  input.maxLength = AUTHOR_NAME_MAX; // значение — после чтения данных (45-init.js)
  const commit = async () => {
    const name = cleanAuthorName(input.value);
    input.value = name;
    if (name === friendsAuthor.name) return;
    const before = friendsAuthor;
    friendsAuthor = { name, updatedAt: Date.now() };
    if (await saveData()) toast(name ? 'Имя для версии для друзей сохранено' : 'Имя убрано — в версии для друзей будет «Карта друга»');
    else {
      friendsAuthor = before;
      input.value = before.name;
    }
    renderFriendsAuthorField();
  };
  input.addEventListener('change', commit);
  input.addEventListener('keydown', ev => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      input.blur();
    }
  });
})();

// ---------- вопрос про дом (v3.39) ----------
// У новой карты дома нет. После первой сохранённой записи один раз спокойно спрашиваем;
// «Позже» — и в «Настройках» → «Дом» его можно указать когда угодно.
function maybeAskHome() {
  if (READ_ONLY || HAS_HOME || allEntries.length === 0 || prefGet(HOME_ASKED_KEY)) return;
  const box = document.getElementById('homeAsk');
  if (!box) return;
  prefSet(HOME_ASKED_KEY, '1');
  setTimeout(() => {
    box.hidden = false;
  }, 700);
}
(function setupHomeAsk() {
  const box = document.getElementById('homeAsk');
  if (!box) return;
  document.getElementById('homeAskLater').addEventListener('click', () => {
    box.hidden = true;
  });
  document.getElementById('homeAskYes').addEventListener('click', () => {
    box.hidden = true;
    openHomeSettings();
  });
})();
