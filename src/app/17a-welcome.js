// ---------- первый запуск: подсказка на пустой карте ----------
// Новый человек открывает основную версию с пустой картой: без подсказки не
// ясно, с чего начать, и почему дом уже стоит в Москве. Плашка поверх карты
// предлагает одно действие — отметить первое место — и два запасных: загрузить
// свой файл и сменить дом. Показывается, пока нет ни одной записи; после первой
// записи или крестика больше не возвращается (настройка на этом устройстве).
// В версии для друзей её нет.
const WELCOME_KEY = 'travel-map-welcome';

function welcomeDone() {
  return prefGet(WELCOME_KEY) === 'done';
}

function renderWelcome() {
  // пока отметок нет, шапка компьютера прячет нули и пустые разделы (стили map-empty)
  document.body.classList.toggle('map-empty', !READ_ONLY && allEntries.length === 0);
  const box = document.getElementById('mapWelcome');
  if (!box) return;
  if (allEntries.length > 0 && !welcomeDone()) prefSet(WELCOME_KEY, 'done');
  const show = !READ_ONLY && allEntries.length === 0 && !welcomeDone();
  box.hidden = !show;
  if (!show) return;
  const home = document.getElementById('mapWelcomeHome');
  if (home) home.textContent = HOME_LOCATION.name;
}

// Открыть форму добавления: на телефоне — вкладка «Добавить», на компьютере —
// та же вкладка боковой панели. Курсор — в поле города (город — тип по умолчанию).
function openAddFromEmpty() {
  if (READ_ONLY) return;
  mnavShow('add');
  // на телефоне шторка выезжает ~0,24 с — фокус после неё, иначе прокрутка дёргается
  setTimeout(
    () => {
      const input = document.getElementById('citySearch');
      if (input && input.offsetParent) input.focus();
    },
    mnavOn() ? 280 : 0
  );
}

(function setupWelcome() {
  const box = document.getElementById('mapWelcome');
  if (!box) return;
  if (READ_ONLY) {
    box.remove();
    return;
  }
  document.getElementById('mapWelcomeAdd').addEventListener('click', openAddFromEmpty);
  document.getElementById('mapWelcomeImport').addEventListener('click', () => {
    const btn = document.getElementById('importBtn');
    if (btn) btn.click();
  });
  document.getElementById('mapWelcomeHomeBtn').addEventListener('click', () => {
    mnavShow('more');
    setMoreDataOpen(true); // на телефоне «Дом» — в свёрнутых «Данных и настройках» (v3.00)
    const section = document.getElementById('homeSection');
    const change = document.getElementById('homeChangeBtn');
    const editor = document.getElementById('homeEditor');
    if (change && editor && editor.hidden) change.click();
    if (section) setTimeout(() => section.scrollIntoView({ block: 'start' }), mnavOn() ? 280 : 0);
  });
  document.getElementById('mapWelcomeClose').addEventListener('click', () => {
    prefSet(WELCOME_KEY, 'done');
    box.hidden = true;
  });
})();
