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
  // пока отметок нет, шапка компьютера прячет пустые разделы (стили map-empty)
  document.body.classList.toggle('map-empty', !READ_ONLY && allEntries.length === 0);
  const box = document.getElementById('mapWelcome');
  if (!box || READ_ONLY) return; // у друзей своя плашка (setupFriendWelcome)
  if (allEntries.length > 0 && !welcomeDone()) prefSet(WELCOME_KEY, 'done');
  const show = !READ_ONLY && allEntries.length === 0 && !welcomeDone();
  box.hidden = !show;
  // свёрнутая «Легенда» стоит вплотную под плашкой и задевала её край (v3.23);
  // на пустой карте объяснять нечего — пока плашка видна, легенда спрятана
  document.body.classList.toggle('map-welcome-on', show);
  if (!show) return;
  const home = document.getElementById('mapWelcomeHome');
  if (home) home.textContent = HAS_HOME ? HOME_LOCATION.name : 'не указан';
  const homeBtn = document.getElementById('mapWelcomeHomeBtn');
  if (homeBtn) homeBtn.textContent = HAS_HOME ? 'изменить' : 'указать';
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
// входа — «Паспорт» и «Поездки». Имя автора — только если владелец задал его в
// «Настройках» (v3.33); иначе без имени.
// Закрыли крестиком или воспользовались кнопкой — больше не появляется.
const FRIEND_WELCOME_KEY = 'travel-map-friend-welcome';

// «Поездки» — свой просмотр с карточками поездок (v3.19)
function openTripsFromWelcome() {
  if (mnavOn()) mnavShow('trips');
  else sideTabShow('trips', { focus: true });
}

// Приветствие и плашка поездки (ссылка #trip=) стояли на одном месте, и нажатие по
// «Паспорту» попадало в плашку (v3.46). Пока выбрана поездка, приветствие ждёт и
// появится, когда поездку снимут, — если его не закрыли. Открытое по просьбе
// («Как смотреть эту карту») видно и при поездке: стоит над строкой выбранного (стили).
let friendWelcomeWanted = false;
let friendWelcomeAsked = false;
function syncFriendWelcome() {
  const box = document.getElementById('mapWelcome');
  if (!box || !READ_ONLY) return;
  const show = friendWelcomeWanted && (friendWelcomeAsked || activeTrips.size === 0);
  box.hidden = !show;
  // плашка лежит на месте сводки — пока она видна, сводку прячем (стили)
  document.body.classList.toggle('friend-welcome', show);
}

// Плашка строится один раз — при запуске, если её ещё не закрывали, а иначе только
// когда зритель сам просит её вернуть (пункт «Как смотреть эту карту», v3.36).
let friendWelcomeBuilt = false;
function buildFriendWelcome(box) {
  if (friendWelcomeBuilt) return;
  friendWelcomeBuilt = true;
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
  // с именем автора (v3.33) — «Карта путешествий · Имя»
  const title = el('h2', 'map-welcome-title', friendsMapTitle(FRIENDS_AUTHOR));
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
  const dismiss = () => {
    prefSet(FRIEND_WELCOME_KEY, 'done');
    friendWelcomeWanted = false;
    syncFriendWelcome();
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
}
function showFriendWelcome(box) {
  buildFriendWelcome(box);
  friendWelcomeWanted = true;
  syncFriendWelcome();
}
function setupFriendWelcome(box) {
  if (prefGet(FRIEND_WELCOME_KEY) === 'done') {
    box.hidden = true;
    return;
  }
  showFriendWelcome(box);
}
// «Как смотреть эту карту» в «Ещё» (v3.36): то же приветствие по просьбе зрителя
function reopenFriendWelcome() {
  const box = document.getElementById('mapWelcome');
  if (!box || !READ_ONLY) return;
  if (mnavOn()) mnavShow('map');
  friendWelcomeAsked = true;
  showFriendWelcome(box);
  const close = box.querySelector('.map-welcome-close');
  if (close) close.focus({ preventScroll: true });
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
  document.getElementById('mapWelcomeHomeBtn').addEventListener('click', openHomeSettings);
  document.getElementById('mapWelcomeClose').addEventListener('click', () => {
    prefSet(WELCOME_KEY, 'done');
    box.hidden = true;
    document.body.classList.remove('map-welcome-on');
  });
})();

// Открыть «Дом» в настройках с раскрытым выбором города (с плашки приветствия и из вопроса про дом)
function openHomeSettings() {
  mnavShow('more');
  setMoreDataOpen(true); // на телефоне «Дом» — в свёрнутых «Данных и настройках» (v3.00)
  const section = document.getElementById('homeSection');
  const change = document.getElementById('homeChangeBtn');
  const editor = document.getElementById('homeEditor');
  if (change && editor && editor.hidden) change.click();
  if (section) setTimeout(() => section.scrollIntoView({ block: 'start' }), mnavOn() ? 280 : 0);
}
