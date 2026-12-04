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
