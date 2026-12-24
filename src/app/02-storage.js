// ---------- persistent service-status indicator ----------
const serviceIssues = new Set();
function reportServiceIssue(label) {
  serviceIssues.add(label);
  updateServiceStatus();
}
function clearServiceIssue(label) {
  if (serviceIssues.delete(label)) updateServiceStatus();
}
function updateServiceStatus() {
  const el = document.getElementById('serviceStatus');
  if (!el) return;
  if (serviceIssues.size === 0) {
    el.style.display = 'none';
    return;
  }
  el.textContent = '⚠ Недоступно: ' + [...serviceIssues].join(', ') + ' — место можно указать на карте';
  el.style.display = 'block';
}

let pendingGpxList = []; // array of {coords, distanceKm, fileName, elevationGain, maxElevation, durationMin, profile}
let editingId = null;
let routeDraft = null; // черновик правки точек маршрута (v3.46, 25-import-google.js)
let activeYears = new Set(); // empty = all
let activePurposes = new Set(); // empty = all
let activeCompanies = new Set(); // empty = all
let activeCommunities = new Set(); // empty = all
let activeSeasons = new Set(); // empty = all
let activeMonths = new Set(); // empty = all
let activeActivities = new Set(); // empty = all (routes only)
let activeStatuses = new Set(); // empty = all
let activeTrips = new Set(); // empty = all, freeform trip tags
let searchQuery = '';

// timeline state
let timelineYears = [];
let timelineIndex = 0;
let timelineMode = 'cumulative'; // 'cumulative' | 'single'
let timelinePlaying = false;
let timelineTimer = null;
let activeLayerTypes = new Set(['country', 'city', 'route']);

// На компьютере сообщение встаёт под шапкой (v3.22): вверху по центру оно на
// 2–3 с закрывало её кнопки. Низ шапки меряется при показе — шапка бывает в две
// строки и прячется во весь экран; положение задаёт --toast-top (app.css).
// На телефоне сообщение остаётся вверху: там своя переменная не нужна.
function placeToast() {
  const h = document.querySelector('body > header');
  const bottom = h && h.offsetParent !== null ? Math.max(0, Math.round(h.getBoundingClientRect().bottom)) : 0;
  document.documentElement.style.setProperty('--header-bottom', bottom + 'px');
}
function toast(msg) {
  const t = document.getElementById('toast');
  placeToast();
  // новое сообщение вытесняет «…Отменить»: отмена больше недоступна — доводим
  // прежнее действие до конца, а не бросаем его на полпути
  if (t._undo) finishUndo(false);
  t.classList.remove('has-undo');
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(t._timer);
  t._timer = setTimeout(() => {
    t.style.display = 'none';
  }, 2600);
}

// ---------- storage ----------
// READ_ONLY и запечённые данные — единственное, что отличает read-only сборку
// от обычной. В рабочей сборке плейсхолдеры подставляются как false / [] / {},
// в read-only — как true и реальный экспорт данных на момент сборки.
// Данные лежат в <script type="application/json" id="baked-data"> внутри
// index.html: в рабочей версии там пусто, в версию для друзей их подставляет
// scripts/build-friends.mjs. JSON-тег, а не константы в коде: код сжимается
// сборщиком, и искать в нём строки стало бы ненадёжно.
const BAKED = (() => {
  try {
    return JSON.parse(document.getElementById('baked-data').textContent) || {};
  } catch (e) {
    return {};
  }
})();
const READ_ONLY = BAKED.readOnly === true;
// одно сообщение на все попытки что-то изменить в версии для друзей
const VIEW_ONLY_MSG = 'Эта карта только для просмотра — изменить её нельзя';
const BAKED_ENTRIES = Array.isArray(BAKED.entries) ? BAKED.entries : [];
const BAKED_TRIP_META = BAKED.tripMeta && typeof BAKED.tripMeta === 'object' ? BAKED.tripMeta : {};
const BAKED_RACES = Array.isArray(BAKED.races) ? BAKED.races : [];
// Когда данные для версии друзей последний раз сохранялись (из файла синхронизации);
// в основной версии — null.
const BAKED_SAVED_AT = typeof BAKED.savedAt === 'string' ? BAKED.savedAt : null;
// Имя автора (v3.33): в версии для друзей — из сборки (пусто — подписи нейтральные:
// «автор»), в основной версии — своё поле в «Настройках» (36-home.js). Хранится в
// файле данных рядом с записями { name, updatedAt } и уходит в версию для друзей
// тем же путём: синхронизацией с GitHub или файлом резервной копии.
const FRIENDS_AUTHOR = READ_ONLY ? cleanAuthorName(BAKED.authorName) : '';
let friendsAuthor = { name: '', updatedAt: 0 };
// в файл данных — только если имя хоть раз задавали: старые файлы не меняются
const authorForFile = () => (friendsAuthor.updatedAt ? friendsAuthor : undefined);
let tripMeta = READ_ONLY ? BAKED_TRIP_META : {}; // { [tripName]: { narrative, coverPhoto } }
// Официальные старты — отдельная сущность, намеренно не связанная с картой:
// у многих забегов трека нет вовсе, а маршруты в приложении про путешествия,
// а не про результат. Хранится в том же объекте, что и записи, поэтому
// попадает в резервную копию и восстанавливается вместе с ними.
let races = READ_ONLY ? (Array.isArray(BAKED_RACES) ? BAKED_RACES : []) : [];
// Для синхронизации: когда что удалено (id → время). Без этого удалённая на
// одном устройстве запись «воскресала» бы с другого, где она ещё есть.
let syncTombstones = { entries: {}, races: {}, tripMeta: {} };
function normalizeTombstones(t) {
  const out = { entries: {}, races: {}, tripMeta: {} };
  if (t && typeof t === 'object') {
    ['entries', 'races', 'tripMeta'].forEach(k => {
      const src = t[k];
      if (src && typeof src === 'object')
        Object.keys(src).forEach(id => {
          const v = +src[id];
          if (isFinite(v) && v > 0) out[k][id] = v;
        });
    });
  }
  return out;
}
const LOCAL_STORAGE_KEY = 'travel-map-data';

function hasClaudeStorage() {
  // проверяем обе операции: saveData пользуется set, и если реализовано только
  // чтение, запись упала бы в ошибку вместо отката на хранилище браузера
  return typeof window.storage !== 'undefined' && window.storage && typeof window.storage.get === 'function' && typeof window.storage.set === 'function';
}

async function loadData() {
  if (READ_ONLY) {
    // сборка для друзей и так приходит без скрытых записей и заметок —
    // здесь страховка на случай, если файл собран из полного бэкапа
    allEntries = JSON.parse(JSON.stringify(BAKED_ENTRIES))
      .filter(e => isUsableEntry(e) && !e.hidden)
      .map(e => {
        // те же личные поля, что не пропускает сборка (PRIVATE_ENTRY в scripts/build-friends.mjs)
        delete e.notes;
        delete e.docLinkUrl;
        delete e.flightNo;
        return e;
      });
    tripMeta = JSON.parse(JSON.stringify(BAKED_TRIP_META));
    return;
  }
  // Запасной путь должен срабатывать не только когда хранилища окружения нет,
  // но и когда оно есть и сломано. Раньше обе попытки были в одном try: любая
  // ошибка первой уводила сразу в общий catch, и данные из браузера уже не
  // читались — то есть механизм запасного пути не работал в том самом случае,
  // ради которого задуман.
  if (hasClaudeStorage()) {
    try {
      const res = await window.storage.get('travel-data');
      if (res && res.value) {
        const parsed = JSON.parse(res.value);
        allEntries = parsed.entries || [];
        tripMeta = parsed.tripMeta || {};
        races = Array.isArray(parsed.races) ? parsed.races : [];
        syncTombstones = normalizeTombstones(parsed.tombstones);
        friendsAuthor = normalizeAuthor(parsed.author);
        return;
      }
    } catch (err) {
      // штатное переключение, а не сбой: данные читаются из браузера
      console.warn('Хранилище окружения недоступно — читаем из браузера:', err && err.message);
    }
  }
  try {
    // fall back to the browser's own storage — используется при открытии как
    // обычного файла или установленного PWA вне Claude, где window.storage нет
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      allEntries = parsed.entries || [];
      tripMeta = parsed.tripMeta || {};
      races = Array.isArray(parsed.races) ? parsed.races : [];
      syncTombstones = normalizeTombstones(parsed.tombstones);
      friendsAuthor = normalizeAuthor(parsed.author);
    }
  } catch (e) {
    // Сохранённое не читается (испорчено, обрезано). Раньше приложение молча
    // начинало с пустой базы, и первое же сохранение затирало исходную строку —
    // а по ней ещё можно было что-то восстановить. Теперь откладываем её
    // отдельно и не даём перезаписать, пока копия не отложена
    allEntries = [];
    tripMeta = {};
    races = [];
    logError('запуск: сохранённые данные не читаются', e);
    rescueUnreadableData();
    return;
  }
  // копия, отложенная в прошлый раз, ещё лежит: напоминаем, пока её не скачают и
  // не удалят — иначе после первого сохранения до неё было бы не добраться,
  // а место в хранилище она занимала бы вечно
  try {
    if (!READ_ONLY && localStorage.getItem(UNREADABLE_KEY)) showDataRescue(true);
  } catch (e) {
    /* хранилище недоступно — напоминать не о чем */
  }
}

// ---------- данные изменены в другой вкладке ----------
// Каждая вкладка держит свою копию записей и сохраняет её целиком: правка в
// одной вкладке молча затёрла бы правку из другой. Браузер сообщает о записи
// из другой вкладки событием storage — после него эта вкладка не сохраняет,
// а предлагает обновиться (в ней покажутся правки той вкладки).
let changedElsewhere = false;
function showChangedElsewhere() {
  if (document.getElementById('tabConflict')) return;
  const bar = document.createElement('div');
  bar.id = 'tabConflict';
  bar.className = 'data-rescue';
  bar.setAttribute('role', 'alert');
  const text = document.createElement('span');
  text.textContent = 'Данные изменены в другой вкладке. Обновите страницу, чтобы увидеть их; до этого правки здесь не сохраняются.';
  const btn = document.createElement('button');
  btn.textContent = 'Обновить';
  btn.addEventListener('click', () => location.reload());
  bar.append(text, btn);
  document.body.prepend(bar);
}
if (!READ_ONLY)
  window.addEventListener('storage', e => {
    if (e.storageArea !== localStorage || e.key !== LOCAL_STORAGE_KEY || e.newValue === e.oldValue) return;
    changedElsewhere = true;
    showChangedElsewhere();
  });

// ---------- нечитаемые сохранённые данные ----------
const UNREADABLE_KEY = 'travel-map-data-unreadable';
let unreadableRaw = null; // исходная строка, если её не удалось отложить в хранилище
let saveBlocked = false; // запись в основное место запрещена: исходник не отложен
function rescueUnreadableData() {
  let raw = null;
  try {
    raw = localStorage.getItem(LOCAL_STORAGE_KEY);
  } catch (e) {
    /* хранилище недоступно — читать нечего */
  }
  if (!raw) return;
  try {
    if (localStorage.getItem(UNREADABLE_KEY) !== raw) localStorage.setItem(UNREADABLE_KEY, raw);
  } catch (e) {
    // места на копию нет — держим строку в памяти и не пишем поверх неё
    unreadableRaw = raw;
    saveBlocked = true;
  }
  showDataRescue();
}
function downloadUnreadableData() {
  let raw = unreadableRaw;
  try {
    raw = raw || localStorage.getItem(UNREADABLE_KEY);
  } catch (e) {
    /* нет доступа — остаётся то, что в памяти */
  }
  if (!raw) return toast('Отложенной копии нет');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  a.download = `travel-map-unreadable-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function showDataRescue(earlier) {
  const show = () => {
    if (document.getElementById('dataRescue')) return;
    const bar = document.createElement('div');
    bar.id = 'dataRescue';
    bar.className = 'data-rescue';
    bar.setAttribute('role', 'alert');
    const text = document.createElement('span');
    text.textContent = earlier
      ? 'Лежит отложенная копия прежних данных, которые не читались. Скачайте её, если она ещё нужна, и удалите.'
      : saveBlocked
        ? 'Сохранённые данные не читаются, и места, чтобы отложить их копию, нет. Изменения сейчас не сохраняются — скачайте копию и загрузите резервную копию из файла.'
        : 'Сохранённые данные не читаются — карта открыта пустой. Исходная копия отложена: скачайте её и пришлите на разбор, или загрузите резервную копию из файла.';
    const dl = document.createElement('button');
    dl.textContent = 'Скачать копию';
    dl.addEventListener('click', downloadUnreadableData);
    const del = document.createElement('button');
    del.textContent = 'Удалить копию';
    del.addEventListener('click', () => {
      if (!confirm('Удалить отложенную копию? Восстановить её будет нельзя.')) return;
      try {
        localStorage.removeItem(UNREADABLE_KEY);
      } catch (e) {
        logError('удаление отложенной копии', e);
      }
      unreadableRaw = null;
      bar.remove();
      toast('Отложенная копия удалена');
    });
    const close = document.createElement('button');
    close.textContent = '✕';
    close.title = 'Скрыть';
    close.setAttribute('aria-label', 'Скрыть');
    close.addEventListener('click', () => bar.remove());
    // удалить — только когда копия уже отложена (не держится в памяти вместо хранилища)
    bar.append(text, dl, ...(saveBlocked ? [] : [del]), close);
    document.body.prepend(bar);
  };
  if (document.body) show();
  else window.addEventListener('DOMContentLoaded', show);
}
// Данные живут в хранилище браузера: очистка данных сайта, переустановка
// приложения или нехватка места на телефоне — и всё пропадёт. Экспорт есть,
// но о нём надо вспомнить. Считаем изменения с последней копии и мягко
// напоминаем — без модальных окон, просто строкой в разделе копий.
const BACKUP_STATE_KEY = 'travel-map-backup-state';
const BACKUP_REMIND_CHANGES = 25; // столько изменений — уже жаль потерять
const BACKUP_REMIND_DAYS = 30;
const BACKUP_REMIND_ENTRIES = 20; // копия ни разу не скачивалась, а записей уже столько — пора (v3.39)

function readBackupState() {
  try {
    return JSON.parse(localStorage.getItem(BACKUP_STATE_KEY) || '{}') || {};
  } catch (e) {
    return {};
  }
}
function writeBackupState(s) {
  prefSet(BACKUP_STATE_KEY, JSON.stringify(s));
}
// Просим браузер не удалять данные сайта при нехватке места. Без этого
// хранилище «временное»: Chrome на телефоне вправе очистить его сам. Chrome
// решает молча, Firefox может спросить — поэтому просим не при загрузке, а
// при первом сохранении, когда понятно, что человек ведёт здесь свои данные.
let persistRequested = false;
let storagePersisted = null; // null — неизвестно (браузер не сообщает)
function requestPersistentStorage() {
  if (persistRequested || READ_ONLY) return;
  persistRequested = true;
  try {
    if (!navigator.storage || !navigator.storage.persist) return;
    navigator.storage
      .persisted()
      .then(already => {
        if (already) return true;
        return navigator.storage.persist();
      })
      .then(granted => {
        storagePersisted = !!granted;
        renderBackupReminder();
      })
      .catch(() => {
        /* браузер отказал в ответе — остаётся «неизвестно» */
      });
  } catch (e) {
    /* браузер не поддерживает постоянное хранилище — ничего не просим */
  }
}
// сколько записей добавили разом (импорт): считается столько правок, а не одна (v3.39)
let pendingBulkChanges = 0;
function noteDataChanged() {
  if (READ_ONLY) return;
  requestPersistentStorage();
  const s = readBackupState();
  s.changes = (s.changes || 0) + 1 + pendingBulkChanges;
  pendingBulkChanges = 0;
  writeBackupState(s);
}
function markBackupDone() {
  writeBackupState({ changes: 0, lastAt: new Date().toISOString() });
  renderBackupReminder();
}

// Нужно ли напомнить о копии и что сказать (v3.39). null — не нужно.
// Чистая функция: всё берёт из аргументов, поэтому легко проверять.
function backupNudgeInfo(state, entryCount, now, syncRecent) {
  if (syncRecent) return null; // копии хранятся в истории репозитория
  const changes = +state.changes || 0; // число из хранилища браузера
  const lastMs = state.lastAt ? new Date(state.lastAt).getTime() : NaN;
  const hasLast = Number.isFinite(lastMs);
  const days = hasLast ? Math.max(0, Math.floor((now - lastMs) / 86400000)) : null;
  const never = !hasLast && (entryCount >= BACKUP_REMIND_ENTRIES || changes >= BACKUP_REMIND_CHANGES);
  const longAgo = hasLast && days >= BACKUP_REMIND_DAYS && changes > 0;
  const many = changes >= BACKUP_REMIND_CHANGES;
  if (!never && !longAgo && !many) return null;
  const ago = days === 0 ? 'сегодня' : days === 1 ? 'вчера' : `${days} ${daysWord(days)} назад`;
  const line = never ? `Копия не скачивалась · ${entryCount} ${countWord(entryCount, 'entry')}` : `Копия — ${ago}`;
  return { never, days, changes, line };
}

function renderBackupReminder() {
  if (READ_ONLY) return;
  const el = document.getElementById('backupReminder');
  const nudge = document.getElementById('backupNudgeBtn');
  const syncCfg = typeof readSyncConfig === 'function' ? readSyncConfig() : null;
  const syncRecent = !!(syncCfg && syncCfg.lastSyncAt && Date.now() - syncCfg.lastSyncAt < 14 * 86400000);
  const info = backupNudgeInfo(readBackupState(), allEntries.length, Date.now(), syncRecent);
  if (nudge) {
    nudge.hidden = !info;
    const label = nudge.querySelector('.backup-nudge-text');
    // кнопка называет действие, состояние копии — мелко под ним (v3.48)
    if (info && label) label.innerHTML = `Скачать копию<small>${escapeHtml(info.line)}</small>`;
    // у свёрнутого меню на компьютере — тихая точка на кнопке «Данные»
    const dataBtn = document.getElementById('openDataMenu');
    if (dataBtn) dataBtn.classList.toggle('has-nudge', !!info);
  }
  if (!el) return;
  if (!info) {
    el.style.display = 'none';
    return;
  }
  const volatile = storagePersisted === false ? ' Браузер не гарантирует сохранность при нехватке места.' : '';
  const detail = info.changes ? ` · ${info.changes} ${info.changes === 1 ? 'изменение' : info.changes < 5 ? 'изменения' : 'изменений'} с тех пор` : '';
  el.innerHTML = `<b>${escapeHtml(info.line)}</b>${escapeHtml(info.never ? '' : detail)}.<br>Стоит скачать файл — данные хранятся только в этом браузере.${volatile}`;
  el.style.display = 'block';
}

// ---------- журнал изменений ----------
// Сравниваем снимок данных до и после сохранения: так журнал ведётся сам,
// без правки двух десятков мест, которые меняют записи.
const CHANGELOG_KEY = 'travel-map-changelog';
const CHANGELOG_MAX = 300; // храним последние записи, иначе журнал раздуется
let changelogSnapshot = null;

function snapshotForLog() {
  const m = new Map();
  allEntries.forEach(e =>
    m.set(e.id, {
      name: e.name,
      type: e.type,
      year: e.year,
      month: e.month,
      status: e.status,
      trip: e.trip,
      notes: (e.notes || '').length,
      photos: (e.photos || []).length
    })
  );
  return m;
}
function readChangelog() {
  try {
    return JSON.parse(localStorage.getItem(CHANGELOG_KEY) || '[]') || [];
  } catch (e) {
    return [];
  }
}
function writeChangelog(list) {
  prefSet(CHANGELOG_KEY, JSON.stringify(list.slice(0, CHANGELOG_MAX)));
}
const LOG_FIELD_RU = { name: 'название', type: 'тип', year: 'год', month: 'месяц', status: 'статус', trip: 'поездка', notes: 'заметка', photos: 'фото' };

function recordChangelog() {
  if (READ_ONLY) return;
  const after = snapshotForLog();
  const before = changelogSnapshot;
  changelogSnapshot = after;
  if (!before) return; // первый снимок — сравнивать не с чем
  const events = [];
  const now = new Date().toISOString();
  after.forEach((v, id) => {
    if (!before.has(id)) events.push({ at: now, act: 'add', id, name: v.name, type: v.type });
  });
  before.forEach((v, id) => {
    if (!after.has(id)) {
      events.push({ at: now, act: 'del', id, name: v.name, type: v.type });
      return;
    }
    const now2 = after.get(id);
    const changed = Object.keys(LOG_FIELD_RU).filter(k => v[k] !== now2[k]);
    if (changed.length) events.push({ at: now, act: 'edit', id, name: now2.name, type: now2.type, fields: changed });
  });
  if (events.length === 0) return;
  writeChangelog([...events.reverse(), ...readChangelog()]);
}

async function saveData() {
  if (READ_ONLY) {
    toast(VIEW_ONLY_MSG);
    return false;
  }
  // отметить, что изменилось с прошлого сохранения (время правки, удаления) —
  // по этим отметкам синхронизация решает, чья версия записи новее
  if (changedElsewhere) {
    showChangedElsewhere();
    toast('Не сохранено: данные изменены в другой вкладке. Обновите страницу — иначе те правки потеряются');
    return false;
  }
  if (saveBlocked) {
    toast('Изменения не сохраняются: старые данные не читаются, а отложить их некуда. Скачайте их кнопкой «Скачать копию» вверху');
    return false;
  }
  const syncChanged = stampSyncChanges();
  const payload = JSON.stringify({ entries: allEntries, tripMeta, races, tombstones: syncTombstones, author: authorForFile() });
  // Та же причина, что и при загрузке: сбой хранилища окружения не должен
  // отменять запись в браузер. Пробуем первое, при неудаче идём во второе.
  if (hasClaudeStorage()) {
    try {
      const res = await window.storage.set('travel-data', payload, false);
      if (res) {
        noteDataChanged();
        renderBackupReminder();
        recordChangelog();
        addDraftAfterDataSaved();
        afterLocalSave(syncChanged);
        return true;
      }
    } catch (err) {
      console.warn('Хранилище окружения недоступно — пишем в браузер:', err && err.message);
    }
  }
  let addDraft = null; // черновик (v3.53), уступивший место записям
  try {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, payload);
    } catch (full) {
      // хранилище переполнено: освобождаем место за счёт кэша геокодера и
      // пробуем ещё раз
      addDraft = prefGet(ADD_DRAFT_KEY);
      prefRemove(ADD_DRAFT_KEY);
      try {
        localStorage.removeItem(GEO_CACHE_KEY);
        geoCacheMem = null;
        // карантин (отложенные проблемные записи) — это данные, а не кэш: не трогаем
      } catch (x) {
        /* нечего чистить */
      }
      localStorage.setItem(LOCAL_STORAGE_KEY, payload);
      if (addDraft) prefSet(ADD_DRAFT_KEY, addDraft);
      console.warn('Хранилище было переполнено — кэш геокодера очищен');
    }
    noteDataChanged();
    renderBackupReminder();
    recordChangelog();
    addDraftAfterDataSaved();
    afterLocalSave(syncChanged);
    return true;
  } catch (e) {
    // не сохранилось — черновик вернуть, если он поместится
    if (addDraft) prefSet(ADD_DRAFT_KEY, addDraft);
    toast(
      'Не удалось сохранить: браузер не даёт записать данные — возможно, кончилось место. Правки пропадут после перезагрузки — скачайте их: «Ещё» → «Настройки» → «Скачать копию данных»'
    );
    return false;
  }
}
