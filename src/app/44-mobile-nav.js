// ---------- нижние вкладки на телефоне ----------
// Раскладка включается на узком экране (до 768 px), если он стоит вертикально
// или достаточно высок (не ниже 601 px). Раньше нужна была высота от 601 px, и
// маленький iPhone с панелями Safari (~550 px) получал компьютерную раскладку:
// без вкладок, с обрезанной шапкой (v3.23). Порог высоты остался только для
// телефона боком — у него своя раскладка (app.css, orientation: landscape).
// CSS её стили привязаны к классу body.mnav, который ставится здесь. Кнопки
// шапки переезжают во вкладку «Ещё» (сами элементы, не копии — обработчики на
// них остаются), при выходе возвращаются на место.
// Высота — «высота экрана при этой ширине»: экранная клавиатура уменьшает окно
// (interactive-widget=resizes-content), и раньше раскладка выключалась прямо во
// время ввода — панель закрывалась, поле теряло фокус. Уменьшение высоты при
// той же ширине раскладку не меняет; поворот (другая ширина) — меняет.
const MNAV_MQ = window.matchMedia('(max-width:768px)');
let mnavSizeW = window.innerWidth,
  mnavSizeH = window.innerHeight;
function mnavWanted() {
  const w = window.innerWidth,
    h = window.innerHeight;
  if (w !== mnavSizeW) {
    mnavSizeW = w;
    mnavSizeH = h;
  } else mnavSizeH = Math.max(mnavSizeH, h);
  // «стоя» — тоже по наибольшей высоте при этой ширине: с клавиатурой окно
  // становится шире, чем выше, но раскладка от этого не меняется
  return MNAV_MQ.matches && (mnavSizeH >= mnavSizeW || mnavSizeH >= 601);
}
// ---------- клавиатура на телефоне (v3.23) ----------
// Пока курсор в текстовом поле шторки и клавиатура открыта, нижние вкладки
// спрятаны, а шторка опускается до низа окна (стили body.mnav-typing): 58 px
// вкладок над клавиатурой съедали место у полей, подсказки уходили под них.
// Клавиатура открыта — окно (или видимая его часть на iPhone) заметно ниже,
// чем было при этой ширине. Только по фокусу нельзя: на Android «Назад» убирает
// клавиатуру, а курсор остаётся в поле — вкладки пропали бы без причины.
// Всё дёшево: чтение размеров окна и один класс, без перерисовки панели.
const MNAV_TEXT_INPUT = /^(text|search|number|url|email|tel|password)$/;
function mnavTextField(el) {
  if (!el || !el.tagName) return false;
  if (el.tagName === 'TEXTAREA') return true;
  return el.tagName === 'INPUT' && MNAV_TEXT_INPUT.test(el.type);
}
function mnavKeyboardUp() {
  const vv = window.visualViewport;
  const h = Math.min(window.innerHeight, vv ? vv.height * vv.scale : Infinity);
  return h < mnavSizeH - 120;
}
function mnavFocusedField() {
  const el = document.activeElement;
  const sheet = document.getElementById('sidebar');
  return mnavTextField(el) && sheet && sheet.contains(el) ? el : null;
}
// поле в фокусе — к верху шторки, под её закреплённую шапку (и переключатель
// «Записи / Статистика» в «Списке»): ниже остаётся место для подсказок
function mnavFieldToTop(el) {
  const sheet = document.getElementById('sidebar');
  if (!el || !sheet || !sheet.contains(el)) return;
  let top = sheet.getBoundingClientRect().top;
  ['mnavSheetHead', 'listSwitch'].forEach(id => {
    const n = document.getElementById(id);
    const r = n && n.offsetParent ? n.getBoundingClientRect() : null;
    if (r && r.height) top = Math.max(top, r.bottom);
  });
  const d = el.getBoundingClientRect().top - top - 30; // 30 — место для подписи поля
  if (Math.abs(d) > 6) sheet.scrollTop += d;
}
let mnavTypingField = null;
// Нажатие на кнопку формы («Сохранить») уводит курсор из поля — раньше вкладки
// возвращались в этот же миг, форма съезжала на 58 px, и палец попадал мимо кнопки
// (v3.36). Пока палец или мышь на кнопке шторки, раскладку «с клавиатурой» держим;
// отпустили — обновляем.
let mnavTypingHold = false;
let mnavTypingHoldTimer = null;
function mnavTypingRelease() {
  if (!mnavTypingHold) return;
  mnavTypingHold = false;
  clearTimeout(mnavTypingHoldTimer);
  mnavUpdateTyping();
}
function mnavUpdateTyping() {
  if (mnavTypingHold) return;
  const el = mnavOn() && mnavTab !== 'map' ? mnavFocusedField() : null;
  const on = !!el && mnavKeyboardUp();
  const body = document.body;
  if (body.classList.contains('mnav-typing') !== on) body.classList.toggle('mnav-typing', on);
  // поле поднимаем, когда клавиатура открылась или курсор перешёл в другое поле
  if (on && el !== mnavTypingField) requestAnimationFrame(() => mnavFieldToTop(el));
  mnavTypingField = on ? el : null;
}
const MNAV_TITLES = { list: 'Список', filters: 'Фильтры', trips: 'Поездки', add: 'Новая отметка', more: 'Ещё' };
const MNAV_TABS = ['list', 'filters', 'trips', 'add', 'more'];
let mnavTab = 'map';
let mnavPushed = false; // панель добавила шаг в историю браузера
// Правка — не «Добавить» (v3.26): пока идёт правка, нижняя вкладка «Добавить» не
// подсвечена — шторка подписана «Правка отметки», а на компьютере вкладка формы
// называется «Правка». Раньше подсвечивалась «Добавить», хотя запись правят, а не
// добавляют. Любая вкладка уводит из правки и отменяет её (v3.14), поэтому
// подсвечивать вкладку, откуда пришли, тоже было бы неправдой.
function editTabsSync() {
  const editing = !!editingId;
  if (mnavOn()) {
    const addBtn = document.querySelector('[data-mtab-btn="add"]');
    if (addBtn) addBtn.setAttribute('aria-selected', String(mnavTab === 'add' && !editing));
    const title = document.getElementById('mnavSheetTitle');
    if (title && mnavTab === 'add') title.textContent = editing ? 'Правка отметки' : MNAV_TITLES.add;
  }
  const st = document.getElementById('stab-add');
  const label = editing ? 'Правка' : 'Добавить';
  if (st && st.textContent !== label) st.textContent = label;
}
function mnavOn() {
  return document.body.classList.contains('mnav');
}
// «Статистика» на телефоне живёт в «Списке» (переключатель «Записи / Статистика»), но шторка
// с ней называется «Статистика», а не «Список» (v3.35). Если её открыли из «Ещё», подсвечена
// нижняя вкладка «Ещё», откуда пришли, — отдельной вкладки «Статистика» внизу нет.
let mnavStatsFromMore = false;
// «Статистику» в «Списке» включил пункт из «Ещё», а не сам человек (v3.47): вкладка
// «Список» после этого снова показывает записи
let listStatsBorrowed = false;
function mnavStatsSync() {
  if (!mnavOn() || mnavTab === 'map') return;
  const stats = mnavTab === 'list' && document.body.classList.contains('list-stats');
  const title = document.getElementById('mnavSheetTitle');
  if (title && mnavTab !== 'add') title.textContent = stats ? 'Статистика' : MNAV_TITLES[mnavTab] || '';
  const lit = stats && mnavStatsFromMore ? 'more' : mnavTab;
  document.querySelectorAll('[data-mtab-btn]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mtabBtn === lit)));
}
function setListView(view) {
  document.body.classList.toggle('list-stats', view === 'stats');
  document.querySelectorAll('#listSwitch [data-lsw]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.lsw === view)));
  const sb = document.getElementById('sidebar');
  if (sb && mnavOn()) sb.scrollTop = 0;
  if (!mnavOn())
    sideTabFromMtab('list'); // на компьютере «Записи» и «Статистика» — отдельные вкладки
  else if (view === 'entries' && mnavTab === 'list') listFollowMap();
  mnavStatsSync();
}
document.querySelectorAll('#listSwitch [data-lsw]').forEach(b =>
  b.addEventListener('click', () => {
    mnavStatsFromMore = false; // переключили сами внутри «Списка» — подсвечен «Список»
    listStatsBorrowed = false;
    setListView(b.dataset.lsw);
  })
);
// «Статистика» в «Ещё» (v3.27, решение владельца): на телефоне она живёт в «Списке»
// (переключатель «Записи / Статистика»), а этот пункт открывает тот же вид — его
// там не искали. На компьютере пункта нет: «Статистика» — своя вкладка панели.
document.getElementById('openStatsBtn').addEventListener('click', () => {
  const own = document.body.classList.contains('list-stats') && !listStatsBorrowed;
  mnavShow('list');
  setListView('stats');
  listStatsBorrowed = mnavOn() && !own;
  mnavStatsFromMore = mnavOn();
  mnavStatsSync();
});
function mnavShow(tab) {
  if (!mnavOn()) {
    sideTabFromMtab(tab);
    return;
  } // на компьютере — та же вкладка боковой панели (44a-side-tabs.js)
  if (READ_ONLY && tab === 'add') tab = 'map';
  mnavStatsFromMore = false;
  // правка живёт только во вкладке «Добавить»: ушли из неё — правка отменена (08-save.js)
  if (tab !== 'add') leaveEditMode();
  const wasOpen = mnavTab !== 'map';
  const changed = tab !== mnavTab;
  const prevTab = mnavTab;
  mnavTab = tab;
  const body = document.body;
  if (tab === 'list' && listStatsBorrowed) {
    listStatsBorrowed = false;
    setListView('entries');
  }
  if (tab === 'map' && wasOpen) mnavKeepWhileClosing(prevTab);
  else if (tab !== 'map') mnavKeepWhileClosing(null);
  MNAV_TABS.forEach(t => body.classList.toggle('mtab-' + t, t === tab));
  body.classList.toggle('mtab-open', tab !== 'map');
  document.querySelectorAll('[data-mtab-btn]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mtabBtn === tab)));
  const title = document.getElementById('mnavSheetTitle');
  // заголовок уезжающей шторки остаётся прежним (v3.27)
  if (title && tab !== 'map') title.textContent = MNAV_TITLES[tab] || '';
  editTabsSync();
  mnavStatsSync();
  if (changed && tab !== 'map') document.getElementById('sidebar').scrollTop = 0;
  // «Назад» на Android закрывает панель, а не уходит со страницы.
  // Шаг истории общий с окнами (32a-dialogs.js): снимаем его тем же способом,
  // чтобы открытое поверх окно не закрылось этим переходом.
  if (tab !== 'map' && !wasOpen) {
    mnavPushed = historyPushStep();
  } else if (tab === 'map' && wasOpen && mnavPushed) {
    mnavPushed = false;
    historyBackSilently();
  }
  if (tab === 'map' && wasOpen) mnavReturnFocus(prevTab);
  mnavUpdateTyping(); // шторка закрылась — вкладки возвращаются, даже если поле не потеряло фокус
  // «Поездки» строятся только при открытии и берутся из кэша, пока данные не менялись (v3.19)
  if (tab === 'trips') renderTripsView();
  // список догоняет карту, если ленту лет двигали, пока шторка была закрыта (v3.26)
  if (tab === 'list') listFollowMap();
}
// Шторка уезжает вниз 0,24 с. Раньше её разделы прятались сразу, и вниз ехал
// пустой бумажный лист. Теперь до конца движения видна та вкладка, что была
// открыта (body[data-mclosing], стили — app.css), — шторка уезжает целиком (v3.27).
let mnavClosingTimer = null;
function mnavKeepWhileClosing(prevTab) {
  const body = document.body;
  clearTimeout(mnavClosingTimer);
  if (!prevTab || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    delete body.dataset.mclosing;
    return;
  }
  body.dataset.mclosing = prevTab;
  mnavClosingTimer = setTimeout(() => {
    if (mnavTab === 'map') delete body.dataset.mclosing;
  }, 300);
}
// Шторка закрылась, а фокус остался в ней (крестик, Esc, «Назад») — ставим его
// на нижнюю вкладку, которая шторку открыла (v3.18), а не теряем.
function mnavReturnFocus(prevTab) {
  const a = document.activeElement;
  const sheet = document.getElementById('sidebar');
  if (a && a !== document.body && !(sheet && sheet.contains(a)) && a.id !== 'mnavCloseBtn') return;
  const btn = document.querySelector('[data-mtab-btn="' + prevTab + '"]');
  if (btn && btn.getClientRects().length) btn.focus({ preventScroll: true });
}
window.addEventListener('popstate', () => {
  if (mnavOn() && mnavTab !== 'map') {
    const prevTab = mnavTab;
    setTimeout(() => mnavReturnFocus(prevTab), 0);
    mnavTab = 'map'; // уже ушли назад по истории — второй раз не возвращаемся
    mnavPushed = false;
    leaveEditMode();
    mnavKeepWhileClosing(prevTab);
    MNAV_TABS.forEach(t => document.body.classList.remove('mtab-' + t));
    document.body.classList.remove('mtab-open');
    document.querySelectorAll('[data-mtab-btn]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mtabBtn === 'map')));
    mnavUpdateTyping();
  }
});
function mnavApplyMode() {
  const on = mnavWanted();
  const was = mnavOn();
  // шторка встаёт на место без анимации (v3.33, стили mnav-snap): при запуске она
  // уезжала вниз пустым листом из компьютерного положения панели
  if (on && !was) {
    document.body.classList.add('mnav-snap');
    requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('mnav-snap')));
  }
  document.body.classList.toggle('mnav', on);
  const actions = document.querySelector('.header-actions');
  const slot = document.getElementById('moreActionsSlot');
  const header = document.querySelector('header');
  if (actions && slot && header) {
    if (on && actions.parentElement !== slot) slot.appendChild(actions);
    if (!on && actions.parentElement !== header) header.appendChild(actions);
  }
  if (on && !was) {
    mnavTab = 'map';
    // поворот экрана посреди правки (компьютерная раскладка → телефонная) её не отменяет
    mnavShow(editingId ? 'add' : 'map');
  }
  if (!on && was) {
    MNAV_TABS.forEach(t => document.body.classList.remove('mtab-' + t));
    document.body.classList.remove('mtab-open');
    mnavTab = 'map';
    if (mnavPushed) {
      mnavPushed = false;
      historyBackSilently();
    }
  }
  if (on !== was) {
    setTimeout(() => map.invalidateSize(), 60);
    // вкладки боковой панели компьютера — обратная сторона той же раскладки
    if (typeof sideTabsApplyMode === 'function' && document.body.classList.contains('stabs') === on) sideTabsApplyMode();
  }
}
// Значки пунктов «Ещё» (v3.21): линейные, тем же пером, что нижние вкладки, в
// оттиске-рамке — оглавление атласа, а не голый текстовый список. Рисуются в коде
// (никаких внешних картинок); в шапке компьютера скрыты стилями.
const MORE_ICONS = {
  openStatsBtn: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5V12l6 6M12 12H3.5"/>',
  openPassportBtn:
    '<rect x="5" y="3" width="14" height="18" rx="1.5"/><circle cx="12" cy="10.5" r="3.2"/><path d="M8.8 10.5h6.4M12 7.3c-1.2 1-1.2 5.4 0 6.4M12 7.3c1.2 1 1.2 5.4 0 6.4M9 17h6"/>',
  openRecapBtn:
    '<circle cx="12" cy="10" r="6"/><path d="M12 6.8l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3zM8.5 15l-1.5 6 5-2.5 5 2.5-1.5-6"/>',
  openCompareBtn: '<path d="M4 20V10M9 20V5M15 20v-8M20 20V7M3 20h18"/>',
  openCalendarBtn: '<rect x="3.5" y="5" width="17" height="15" rx="1.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M7.5 13h2M11 13h2M14.5 13h2M7.5 16.5h2M11 16.5h2"/>',
  openMilestonesBtn: '<path d="M6 21V4M6 4.5h11l-2.5 3.5L17 11.5H6"/>',
  openCollectionsBtn: '<path d="M7 3.5h10v17l-5-3.5-5 3.5z"/><path d="M10 8h4"/>',
  openTravelerBtn: '<circle cx="12" cy="12" r="8.5"/><path d="M12 5.5l1.8 6.5L12 18.5l-1.8-6.5zM5.5 12H8M16 12h2.5"/>',
  openGalleryBtn: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="9" r="1.3"/>',
  openDiaryBtn: '<path d="M6 3.5h11.5v17H6a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 6 3.5zM8 3.5v17M11 8h4M11 11.5h4"/>',
  exportSnapshotBtn: '<rect x="7" y="2.5" width="10" height="19" rx="1.5"/><path d="M10 18.5h4M12 6v6M9.5 8.5 12 6l2.5 2.5"/>',
  openQuizBtn: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1.1.9-1.1 1.6v.6M12 16.8v.2"/>',
  openRunningBtn: '<circle cx="14.5" cy="4.5" r="1.6"/><path d="M8 21l3-5.5 2.5 2V21M7 11l3.5-3.5h3l2 3.5 3 1M10.5 7.5 9 13l4.5 4.5"/>',
  openPhotoImportBtn: '<path d="M12 3.5v10M8 9.5l4 4 4-4M4 14.5v4.5a1.5 1.5 0 0 0 1.5 1.5h13a1.5 1.5 0 0 0 1.5-1.5v-4.5"/>',
  openTableBtn: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15"/>',
  openDiagnosticsBtn: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M8 10.5l1.8 1.8 3.2-3.6"/>',
  openChangelogBtn: '<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4M12 8v4.5l3 2"/>',
  backupNudgeBtn: '<path d="M12 3.5v10M8 9.5l4 4 4-4M4 14.5v4.5a1.5 1.5 0 0 0 1.5 1.5h13a1.5 1.5 0 0 0 1.5-1.5v-4.5"/>',
  openTipsBtn: '<path d="M9.5 17.5h5M10.5 20.5h3M12 3.5a5.7 5.7 0 0 0-3.4 10.3c.6.5.9 1.2.9 2.2h5c0-1 .3-1.7.9-2.2A5.7 5.7 0 0 0 12 3.5z"/>'
};
(function setupMoreIcons() {
  Object.entries(MORE_ICONS).forEach(([id, paths]) => {
    const b = document.getElementById(id);
    if (!b || b.querySelector('.more-ico')) return;
    b.insertAdjacentHTML(
      'afterbegin',
      `<svg class="more-ico" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths /* html-ok: свои значки из кода */}</svg>`
    );
  });
})();

// «Настройки» во вкладке «Ещё»: синхронизация, копии, дом и карта без сети
// нужны редко, поэтому свёрнуты в один раздел. Раскрытие запоминается. Когда с
// синхронизацией что-то не так, у свёрнутого заголовка горит точка. Проверка
// данных и журнал с v3.11 стоят в группе «Данные» на виду — у проверки свой счётчик.
const MORE_DATA_KEY = uiKey('travel-map-more-data-open');
function setMoreDataOpen(open) {
  document.body.classList.toggle('more-data-open', open);
  const t = document.getElementById('moreDataToggle');
  if (t) t.setAttribute('aria-expanded', String(open));
}
function updateMoreDataDot() {
  const dot = document.getElementById('moreDataDot');
  if (!dot) return;
  const syncDot = document.getElementById('mnavSyncDot');
  dot.hidden = !(syncDot && syncDot.classList.contains('on'));
}
(function setupMoreData() {
  const t = document.getElementById('moreDataToggle');
  if (!t) return;
  let open = false;
  try {
    open = localStorage.getItem(MORE_DATA_KEY) === '1';
  } catch (e) {
    /* хранилище недоступно — раздел свёрнут */
  }
  setMoreDataOpen(open);
  t.addEventListener('click', () => {
    const next = !document.body.classList.contains('more-data-open');
    setMoreDataOpen(next);
    prefSet(MORE_DATA_KEY, next ? '1' : '0');
  });
})();
function updateMnavBadge() {
  const dot = document.getElementById('mnavFilterDot');
  if (dot) dot.classList.toggle('on', !!anyFilterActive());
}
(function setupMobileNav() {
  if (READ_ONLY) {
    const addBtn = document.querySelector('[data-mtab-btn="add"]');
    if (addBtn) addBtn.style.display = 'none';
  }
  document.querySelectorAll('[data-mtab-btn]').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.mtabBtn;
      // повторное нажатие на открытую вкладку убирает панель
      // «Список» под «Статистикой» из «Ещё» (подсвечено «Ещё») — это не повтор: нужны записи
      mnavShow(tab === mnavTab && !(tab === 'list' && listStatsBorrowed) ? 'map' : tab);
    });
  });
  document.getElementById('mnavCloseBtn').addEventListener('click', () => mnavShow('map'));
  // Esc в правке — как «Отмена»: на телефоне закрывает шторку, на компьютере —
  // если курсор в форме. Слушаем на погружении, чтобы увидеть открытую подсказку
  // поиска раньше, чем её закроет обработчик поля: тогда Esc закрывает только её.
  document.addEventListener(
    'keydown',
    e => {
      if (e.key !== 'Escape' || !editingId || e.defaultPrevented) return;
      if (openModalIds().length || document.body.classList.contains('map-full')) return;
      if ([...document.querySelectorAll('.suggest-box')].some(b => b.style.display !== 'none' && b.offsetParent !== null)) return;
      if (mnavOn()) {
        if (mnavTab === 'add') mnavShow('map');
      } else if (document.getElementById('addEntrySection').contains(e.target)) leaveEditMode();
    },
    true
  );
  document.getElementById('filterApplyBtn').addEventListener('click', () => mnavShow('map'));
  // смахивание шапки панели вниз закрывает её
  const head = document.getElementById('mnavSheetHead');
  let y0 = null;
  head.addEventListener(
    'touchstart',
    e => {
      y0 = e.touches[0].clientY;
    },
    { passive: true }
  );
  head.addEventListener(
    'touchmove',
    e => {
      if (y0 === null) return;
      if (e.touches[0].clientY - y0 > 60) {
        y0 = null;
        mnavShow('map');
      }
    },
    { passive: true }
  );
  head.addEventListener(
    'touchend',
    () => {
      y0 = null;
    },
    { passive: true }
  );
  // «Сохранить» и другие кнопки шторки при открытой клавиатуре — см. mnavTypingHold
  document.getElementById('sidebar').addEventListener(
    'pointerdown',
    e => {
      if (!document.body.classList.contains('mnav-typing') || !e.target.closest || !e.target.closest('button, a, [role="button"]')) return;
      mnavTypingHold = true;
      clearTimeout(mnavTypingHoldTimer);
      mnavTypingHoldTimer = setTimeout(mnavTypingRelease, 700); // запасной выход: click так и не пришёл
    },
    true
  );
  ['click', 'pointercancel'].forEach(t => document.addEventListener(t, () => setTimeout(mnavTypingRelease, 0), true));
  window.addEventListener('resize', mnavApplyMode);
  // клавиатура открылась (окно стало ниже) — поле формы, в котором курсор, должно
  // остаться видным над закреплёнными кнопками (отступ — scroll-padding в app.css)
  // Открытая клавиатура (v3.23) поднимает поле к верху шторки — mnavUpdateTyping.
  window.addEventListener('resize', () => {
    mnavUpdateTyping();
    if (document.body.classList.contains('mnav-typing')) return;
    const el = document.activeElement;
    if (mnavOn() && mnavTab === 'add' && el && el !== document.body && document.getElementById('addEntrySection').contains(el)) {
      el.scrollIntoView({ block: 'nearest' });
    }
  });
  // iPhone не уменьшает окно под клавиатуру — уменьшается только видимая часть
  if (window.visualViewport) window.visualViewport.addEventListener('resize', mnavUpdateTyping);
  document.addEventListener('focusin', mnavUpdateTyping);
  // курсор ушёл из поля: новое место фокуса известно только после события
  document.addEventListener('focusout', () => {
    if (document.body.classList.contains('mnav-typing')) setTimeout(mnavUpdateTyping, 0);
  });
  mnavApplyMode();
})();
