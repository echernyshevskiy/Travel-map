// ---------- меню «Вид» на карте (v3.31) ----------
// Раньше у карты были отдельные кнопки подложки (перебирала четыре вида по кругу)
// и глобуса — вместе с темой и «Весь экран» на телефоне 375×560 они шли в два ряда
// и закрывали точки. Теперь вид карты выбирается в одном меню: «Обычная»,
// «Подробная» (только на сайте), «Рельеф», «Контуры», «Глобус». В установленном
// приложении (display-mode: standalone / fullscreen) кнопки «Весь экран» на карте
// нет — там он пункт этого меню (класс installed-app ниже). Выбор по-прежнему помнит
// браузер: подложка — travel-map-basemap, глобус — travel-map-view.
//
// updateViewMenu вызывают setBasemap, глобус и «Весь экран» — в том числе при
// запуске, раньше этого файла, поэтому она смотрит только на разметку и
// basemapMode (01-map.js), а не на переменные ниже.
function updateViewMenu() {
  const btn = document.getElementById('viewMenuBtn');
  const menu = document.getElementById('viewMenu');
  if (!btn || !menu) return;
  const onGlobe = document.body.classList.contains('globe-mode');
  const current = onGlobe ? 'globe' : basemapMode;
  menu.querySelectorAll('[data-view]').forEach(item => {
    item.setAttribute('aria-checked', String(item.dataset.view === current));
  });
  const full = document.getElementById('viewMenuFull');
  if (full) full.setAttribute('aria-checked', String(document.body.classList.contains('map-full')));
  const label = 'Вид карты: ' + (onGlobe ? 'Глобус' : BASEMAP_LABELS[basemapMode] || BASEMAP_LABELS.street);
  btn.title = label;
  btn.setAttribute('aria-label', label);
}

// Установленное приложение: окно без строки адреса и вкладок браузера. Классом, а
// не одним @media в стилях, — так это видно и проверяемо (iOS сообщает о том же
// через navigator.standalone).
const INSTALLED_MQ = window.matchMedia ? window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)') : null;
function applyInstalledApp() {
  document.body.classList.toggle('installed-app', !!((INSTALLED_MQ && INSTALLED_MQ.matches) || navigator.standalone === true));
}
applyInstalledApp();
if (INSTALLED_MQ && INSTALLED_MQ.addEventListener) INSTALLED_MQ.addEventListener('change', applyInstalledApp);

const viewMenuBtn = document.getElementById('viewMenuBtn');
const viewMenu = document.getElementById('viewMenu');
// «Подробная» грузит свою библиотеку с сайта — из файла с диска её не выбрать
if (!SERVED_OVER_HTTP) viewMenu.querySelector('[data-view="vector"]').remove();

function viewMenuItems() {
  // пункт «Весь экран» виден только в установленном приложении — невидимые пропускаем
  return [...viewMenu.querySelectorAll('[role^="menuitem"]')].filter(b => b.offsetParent !== null);
}
function viewMenuIsOpen() {
  return !viewMenu.hidden;
}
function openViewMenu() {
  if (viewMenuIsOpen()) return;
  updateViewMenu();
  viewMenu.hidden = false;
  viewMenuBtn.setAttribute('aria-expanded', 'true');
  document.body.classList.add('view-menu-open');
  const items = viewMenuItems();
  (items.find(b => b.getAttribute('aria-checked') === 'true') || items[0]).focus();
}
function closeViewMenu(returnFocus) {
  if (!viewMenuIsOpen()) return;
  viewMenu.hidden = true;
  viewMenuBtn.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('view-menu-open');
  if (returnFocus) viewMenuBtn.focus();
}
function pickView(item) {
  const view = item.dataset.view;
  if (item === document.getElementById('viewMenuFull')) {
    closeViewMenu(true);
    setMapFullscreen(!document.body.classList.contains('map-full'));
    return;
  }
  closeViewMenu(true);
  if (view === 'globe') {
    if (!globe.active) globeEnter();
    return;
  }
  // подложка: с шара — сначала на плоскую карту, затем нужная подложка
  if (globe.active) globeExit();
  if (view !== basemapMode) chooseBasemap(view);
  else updateViewMenu();
}

viewMenuBtn.addEventListener('click', () => {
  if (viewMenuIsOpen()) closeViewMenu(false);
  else openViewMenu();
});
viewMenuBtn.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    openViewMenu();
  }
});
viewMenu.addEventListener('click', e => {
  const item = e.target.closest('[role^="menuitem"]');
  if (item) pickView(item);
});
viewMenu.addEventListener('keydown', e => {
  const items = viewMenuItems();
  const i = items.indexOf(document.activeElement);
  const go = n => {
    e.preventDefault();
    items[(n + items.length) % items.length].focus();
  };
  if (e.key === 'ArrowDown') go(i + 1);
  else if (e.key === 'ArrowUp') go(i - 1);
  else if (e.key === 'Home') go(0);
  else if (e.key === 'End') go(items.length - 1);
  else if (e.key === 'Escape') {
    // только меню: «Весь экран» тоже закрывается по Escape — его не трогаем
    e.preventDefault();
    e.stopPropagation();
    closeViewMenu(true);
  } else if (e.key === 'Tab') closeViewMenu(false);
});
// нажатие мимо меню (на карту, панель, другую кнопку) закрывает его
document.addEventListener(
  'pointerdown',
  e => {
    if (viewMenuIsOpen() && !e.target.closest('.view-menu-wrap')) closeViewMenu(false);
  },
  true
);
updateViewMenu();
