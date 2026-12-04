// ---------- нижние вкладки на телефоне ----------
// Раскладка включается на узком и достаточно высоком экране (не ниже 601 px);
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
  return MNAV_MQ.matches && mnavSizeH >= 601;
}
const MNAV_TITLES = { list: 'Список', filters: 'Фильтры', trips: 'Поездки', add: 'Новая отметка', more: 'Ещё' };
const MNAV_TABS = ['list', 'filters', 'trips', 'add', 'more'];
let mnavTab = 'map';
let mnavPushed = false; // панель добавила шаг в историю браузера
function mnavOn() {
  return document.body.classList.contains('mnav');
}
function setListView(view) {
  document.body.classList.toggle('list-stats', view === 'stats');
  document.querySelectorAll('#listSwitch [data-lsw]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.lsw === view)));
  const sb = document.getElementById('sidebar');
  if (sb && mnavOn()) sb.scrollTop = 0;
  if (!mnavOn()) sideTabFromMtab('list'); // на компьютере «Записи» и «Статистика» — отдельные вкладки
}
document.querySelectorAll('#listSwitch [data-lsw]').forEach(b => b.addEventListener('click', () => setListView(b.dataset.lsw)));
function mnavShow(tab) {
  if (!mnavOn()) {
    sideTabFromMtab(tab);
    return;
  } // на компьютере — та же вкладка боковой панели (44a-side-tabs.js)
  if (READ_ONLY && tab === 'add') tab = 'map';
  // правка живёт только во вкладке «Добавить»: ушли из неё — правка отменена (08-save.js)
  if (tab !== 'add') leaveEditMode();
  const wasOpen = mnavTab !== 'map';
  const changed = tab !== mnavTab;
  const prevTab = mnavTab;
  mnavTab = tab;
  const body = document.body;
  MNAV_TABS.forEach(t => body.classList.toggle('mtab-' + t, t === tab));
  body.classList.toggle('mtab-open', tab !== 'map');
  document.querySelectorAll('[data-mtab-btn]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mtabBtn === tab)));
  const title = document.getElementById('mnavSheetTitle');
  if (title) title.textContent = tab === 'add' && editingId ? 'Правка отметки' : MNAV_TITLES[tab] || '';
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
  // «Поездки» строятся только при открытии и берутся из кэша, пока данные не менялись (v3.19)
  if (tab === 'trips') renderTripsView();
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
    MNAV_TABS.forEach(t => document.body.classList.remove('mtab-' + t));
    document.body.classList.remove('mtab-open');
    document.querySelectorAll('[data-mtab-btn]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mtabBtn === 'map')));
  }
});
function mnavApplyMode() {
  const on = mnavWanted();
  const was = mnavOn();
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
  openChangelogBtn: '<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4M12 8v4.5l3 2"/>'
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
const MORE_DATA_KEY = 'travel-map-more-data-open';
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
      mnavShow(tab === mnavTab ? 'map' : tab);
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
  window.addEventListener('resize', mnavApplyMode);
  // клавиатура открылась (окно стало ниже) — поле формы, в котором курсор, должно
  // остаться видным над закреплёнными кнопками (отступ — scroll-padding в app.css)
  window.addEventListener('resize', () => {
    const el = document.activeElement;
    if (mnavOn() && mnavTab === 'add' && el && el !== document.body && document.getElementById('addEntrySection').contains(el)) {
      el.scrollIntoView({ block: 'nearest' });
    }
  });
  mnavApplyMode();
})();
