// ---------- первый запуск: подсказка на пустой карте ----------
// Новый человек открывает основную версию с пустой картой: без подсказки не
// ясно, с чего начать, и почему дом уже стоит в Москве. Плашка поверх карты
// предлагает одно действие — отметить первое место — и два запасных: загрузить
// свой файл и сменить дом. Показывается, пока нет ни одной записи; после первой
// записи или крестика больше не возвращается (настройка на этом устройстве).
// В версии для друзей вместо неё — плашка для зрителя (ниже, v3.15).
const WELCOME_KEY = 'travel-map-welcome';

function welcomeDone() {
  return prefGet(WELCOME_KEY) === 'done';
}

function renderWelcome() {
  // пока отметок нет, шапка компьютера прячет нули и пустые разделы (стили map-empty)
  document.body.classList.toggle('map-empty', !READ_ONLY && allEntries.length === 0);
  const box = document.getElementById('mapWelcome');
  if (!box || READ_ONLY) return; // у друзей своя плашка (setupFriendWelcome)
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

// ---------- версия для друзей: первый экран (v3.15) ----------
// Друг открывает чужую карту и не понимает, что это и куда нажимать. При первом
// заходе — та же бумажная плашка, но для зрителя: что это, что нажать, и два
// входа — «Паспорт» и «Поездки». Без имени владельца (решение владельца).
// Закрыли крестиком или воспользовались кнопкой — больше не появляется.
const FRIEND_WELCOME_KEY = 'travel-map-friend-welcome';

// «Поездки» — раздел фильтров с поездками (отдельный просмотр поездок — позже)
function openTripsFromWelcome() {
  mnavShow('filters');
  const chips = document.getElementById('tripChips');
  const section = chips && chips.closest('.section');
  if (!section) return;
  const body = chips.closest('.section-body');
  const title = body && body.previousElementSibling;
  if (body && body.style.display === 'none' && title && title.classList.contains('collapsible')) title.click();
  setTimeout(() => section.scrollIntoView({ block: 'start' }), mnavOn() ? 280 : 0);
}

function setupFriendWelcome(box) {
  if (prefGet(FRIEND_WELCOME_KEY) === 'done') {
    box.remove();
    return;
  }
  box.classList.add('map-welcome-friend');
  // от плашки основной версии остаются крестик и знак компаса
  [...box.children].forEach(el => {
    if (!el.matches('.map-welcome-close, .map-welcome-mark')) el.remove();
  });
  const close = box.querySelector('.map-welcome-close');
  close.setAttribute('aria-label', 'Скрыть подсказку');
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  const title = el('h2', 'map-welcome-title', 'Карта путешествий');
  title.id = 'mapWelcomeTitle';
  const text = el('p', 'map-welcome-text', 'Это карта путешествий — нажмите на страну или город, чтобы увидеть, когда там были и в какой поездке.');
  const acts = el('div', 'map-welcome-actions');
  const passport = el('button', 'map-welcome-add', 'Паспорт');
  passport.type = 'button';
  passport.id = 'mapWelcomePassport';
  const trips = el('button', 'map-welcome-second', 'Поездки');
  trips.type = 'button';
  trips.id = 'mapWelcomeTrips';
  acts.append(passport, trips);
  const note = el('p', 'map-welcome-note', 'Только просмотр — менять здесь ничего нельзя.');
  box.append(title, text, acts, note);
  // плашка лежит на месте сводки — пока она видна, сводку прячем (стили)
  document.body.classList.add('friend-welcome');
  const dismiss = () => {
    prefSet(FRIEND_WELCOME_KEY, 'done');
    box.hidden = true;
    document.body.classList.remove('friend-welcome');
  };
  close.addEventListener('click', dismiss);
  passport.addEventListener('click', () => {
    dismiss();
    document.getElementById('openPassportBtn').click();
  });
  trips.addEventListener('click', () => {
    dismiss();
    openTripsFromWelcome();
  });
  box.hidden = false;
}

(function setupWelcome() {
  const box = document.getElementById('mapWelcome');
  if (!box) return;
  if (READ_ONLY) {
    setupFriendWelcome(box);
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
