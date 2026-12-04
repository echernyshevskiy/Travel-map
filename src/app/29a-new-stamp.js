// ---------- Новая печать (v3.02) ----------
// Первая отметка новой страны — событие, а не ещё одна строка в списке: на
// экран ставится та же печать, что появится в паспорте, с номером страны и
// кнопкой «Открыть паспорт». Повторная поездка в знакомую страну, город,
// маршрут и планы обходятся обычным «Добавлено». Карточка не мешает работе:
// не забирает фокус, сама уходит через несколько секунд (пока на ней палец,
// мышь или фокус — ждёт), её можно закрыть.
const NEW_STAMP_MS = 6500;

// снимок «какие печати уже есть» — берётся до изменения данных
function stampSnapshot() {
  return stampKeys(allEntries);
}

// Показать печать, если после действия появились новые страны.
// Возвращает true, если печать показана (тогда обычное «Добавлено» не нужно).
function celebrateNewStamps(before) {
  if (READ_ONLY || !before) return false;
  let info;
  try {
    info = newStamps(before, allEntries, { homeKey: HOME_COUNTRY_KEY });
  } catch (e) {
    logError('новая печать', e);
    return false;
  }
  if (!info) return false;
  showNewStamp(info);
  return true;
}

// разметка — в src/index.html; обработчики вешаются один раз
function newStampEl() {
  const el = document.getElementById('newStamp');
  if (el._ready) return el;
  el._ready = true;
  el.querySelector('.new-stamp-close').addEventListener('click', () => hideNewStamp());
  el.querySelector('.new-stamp-open').addEventListener('click', () => {
    const key = el.dataset.country;
    hideNewStamp();
    openPassportAt(key);
  });
  // пока человек читает или тянется к кнопке — не убираем
  const hold = on => () => {
    el._hold = on;
    if (!on) armNewStampTimer(el, 2500);
  };
  el.addEventListener('pointerenter', hold(true));
  el.addEventListener('pointerleave', hold(false));
  el.addEventListener('focusin', hold(true));
  el.addEventListener('focusout', hold(false));
  return el;
}

function armNewStampTimer(el, ms) {
  clearTimeout(el._timer);
  el._timer = setTimeout(() => {
    if (!el._hold) hideNewStamp();
  }, ms);
}

function showNewStamp(info) {
  const el = newStampEl();
  const first = info.fresh[0];
  const words = stampWording(info);
  el.querySelector('.new-stamp-mark').innerHTML = buildStampHtml({
    name: first.name,
    years: [first.year || new Date().getFullYear()],
    count: 1,
    color: first.color || DEFAULT_COLOR.country,
    countryKey: first.countryKey
  });
  el.querySelector('.new-stamp-title').textContent = words.title;
  el.querySelector('.new-stamp-text').textContent = words.text;
  el.dataset.country = first.countryKey;
  el.classList.toggle('is-milestone', info.stamps === 1 || !!info.milestone);
  // повторный показ подряд — анимация печати с начала
  el.hidden = true;
  el.classList.remove('is-in');
  void el.offsetWidth;
  el.hidden = false;
  el.classList.add('is-in');
  // сообщение («Изменения сохранены · Отменить») на телефоне — под печатью, а не поверх неё
  document.documentElement.style.setProperty('--new-stamp-gap', el.offsetHeight + 8 + 'px');
  el._hold = false;
  armNewStampTimer(el, NEW_STAMP_MS);
}

function hideNewStamp() {
  const el = document.getElementById('newStamp');
  if (!el || el.hidden) return;
  clearTimeout(el._timer);
  // фокус был внутри — не теряем его вместе с карточкой
  if (el.contains(document.activeElement)) document.activeElement.blur();
  el.hidden = true;
  el.classList.remove('is-in');
  document.documentElement.style.removeProperty('--new-stamp-gap');
}

// паспорт — сразу на развороте с новой печатью, и печать на нём «ставится» ещё раз
function openPassportAt(countryKey) {
  document.getElementById('openPassportBtn').click();
  const i = passportPages().all.findIndex(s => s.countryKey === countryKey);
  if (i < 0) return;
  passportSpread = 2 + Math.floor(Math.floor(i / PP_PER_PAGE) / 2);
  renderPassport();
  const s = [...document.querySelectorAll('#passportBook .stamp[data-country]')].find(x => x.dataset.country === countryKey);
  if (s) s.classList.add('stamp-fresh');
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.getElementById('newStamp') && !document.getElementById('newStamp').hidden) hideNewStamp();
});
