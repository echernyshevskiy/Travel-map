// ---------- сообщение с отменой ----------
// Отмена — главная защита от случайного удаления (подтверждений нет), поэтому
// сообщение держится 10 с, а пока на нём палец, мышь или фокус или вкладка
// свёрнута — не исчезает. На телефоне оно внизу, над вкладками, и кнопка
// «Отменить» — полноразмерная, под большой палец (v2.99).
const UNDO_MS = 10000;
const UNDO_MIN_AFTER_PAUSE_MS = 3000;

function showUndoToast(message) {
  const t = document.getElementById('toast');
  t.innerHTML = `<span class="toast-text">${escapeHtml(message)}</span><button type="button" id="undoDeleteBtn" class="toast-undo">Отменить</button>`;
  t.classList.add('has-undo');
  placeToast();
  t.style.display = 'flex';
  document.getElementById('undoDeleteBtn').addEventListener('click', undoLastAction);
  clearTimeout(t._timer);
  t._undo = true;
  t._holds = new Set();
  if (document.hidden) t._holds.add('hidden');
  undoTimerRun(t, UNDO_MS);
}

function undoTimerRun(t, ms) {
  clearTimeout(t._timer);
  t._undoLeft = ms;
  if (t._holds && t._holds.size) return; // на паузе — дотикает после
  t._undoAt = Date.now();
  t._timer = setTimeout(() => finishUndo(true), ms);
}

function undoHold(reason, on) {
  const t = document.getElementById('toast');
  if (!t || !t._undo) return;
  if (on) {
    if (!t._holds.size) {
      clearTimeout(t._timer);
      t._undoLeft = Math.max(0, t._undoLeft - (Date.now() - t._undoAt));
    }
    t._holds.add(reason);
  } else if (t._holds.delete(reason) && !t._holds.size) {
    undoTimerRun(t, Math.max(t._undoLeft, UNDO_MIN_AFTER_PAUSE_MS));
  }
}

(function setupUndoToast() {
  const t = document.getElementById('toast');
  if (!t) return;
  t.addEventListener('pointerenter', () => undoHold('pointer', true));
  t.addEventListener('pointerleave', () => undoHold('pointer', false));
  t.addEventListener('focusin', () => undoHold('focus', true));
  t.addEventListener('focusout', () => undoHold('focus', false));
  document.addEventListener('visibilitychange', () => undoHold('hidden', document.hidden));
})();

// Отмена больше недоступна: сообщение ушло по времени (expired), его сменило
// другое сообщение или новое отменяемое действие. Для удаления это момент,
// когда удаление окончательное: подчищаем осиротевшие поездки. Раньше при смене
// сообщения подчистка терялась.
function finishUndo(expired) {
  const t = document.getElementById('toast');
  if (t) {
    clearTimeout(t._timer);
    if (t._undo) {
      t.style.display = 'none';
      t.classList.remove('has-undo');
    }
    t._undo = false;
  }
  const a = lastAction;
  if (!a) return;
  lastAction = null;
  if (a.type === 'delete' && a.tripsToCleanup && a.tripsToCleanup.size) {
    a.tripsToCleanup.forEach(cleanupTripMetaIfOrphaned);
    if (expired) saveData();
  }
}

// Новое отменяемое действие: прежнее становится окончательным.
function setLastAction(action) {
  finishUndo(false);
  lastAction = action;
}

// Массовые действия (импорт из фото, объединение в поездку, исправление стран)
// меняют десятки записей разом. Универсальный снимок: запоминаем, какие записи
// были созданы, и прежнее состояние тех, что менялись.
function snapshotEntries(entries, fields) {
  return entries.map(e => {
    const snap = { id: e.id };
    // копия, а не ссылка: массивы (точки маршрута, их страны) правятся на месте,
    // и снимок по ссылке «отменял» бы на уже исправленное значение
    fields.forEach(f => {
      snap[f] = e[f] === undefined ? undefined : JSON.parse(JSON.stringify(e[f]));
    });
    return snap;
  });
}

function recordBulkAction(label, changed, fields, createdIds) {
  setLastAction({
    type: 'bulk',
    label,
    snapshot: changed ? snapshotEntries(changed, fields) : [],
    fields: fields || [],
    createdIds: createdIds || []
  });
}

async function undoLastAction() {
  if (!lastAction) return;
  // отмену уже нажали: сообщение убираем, но действие не «доводим» — его откатываем
  const t = document.getElementById('toast');
  clearTimeout(t._timer);
  t._undo = false;
  t.style.display = 'none';
  hideNewStamp(); // отменённая отметка — и печать снимаем
  t.classList.remove('has-undo');
  if (lastAction.type === 'races') {
    if (lastAction.removed) races = races.concat(lastAction.snapshot);
    lastAction = null;
    const saved = await saveData();
    renderRaces();
    if (saved) toast('Старт восстановлен');
    return;
  }
  if (lastAction.type === 'bulk') {
    // сначала убираем созданное, затем возвращаем прежние значения изменённым
    if (lastAction.createdIds.length) {
      const drop = new Set(lastAction.createdIds);
      allEntries = allEntries.filter(e => !drop.has(e.id));
      drop.forEach(id => decodedCoordsCache.delete(id));
    }
    lastAction.snapshot.forEach(snap => {
      const entry = allEntries.find(e => e.id === snap.id);
      if (!entry) return;
      lastAction.fields.forEach(f => {
        entry[f] = snap[f];
      });
    });
    const label = lastAction.label;
    lastAction = null;
    const saved = await saveData();
    rebuildAll();
    renderTable();
    // отменили исправление из открытой «Проверки данных» — находки возвращаются в окно (v3.30)
    const diagModal = document.getElementById('diagnosticsModal');
    if (diagModal && diagModal.style.display && diagModal.style.display !== 'none') renderDiagnostics();
    if (saved) toast(label ? `Отменено: ${label}` : 'Отменено');
    return;
  }
  if (lastAction.type === 'delete') {
    const items = [...lastAction.items].sort((a, b) => a.index - b.index);
    items.forEach(({ entry, index }) => {
      allEntries.splice(Math.min(index, allEntries.length), 0, entry);
    });
    const count = items.length;
    lastAction = null;
    const saved = await saveData();
    rebuildAll();
    renderTable();
    if (saved) toast(count > 1 ? `Восстановлено записей: ${count}` : 'Восстановлено');
  } else if (lastAction.type === 'edit') {
    const entry = allEntries.find(e => e.id === lastAction.id);
    if (entry)
      Object.keys(lastAction.snapshot).forEach(k => {
        entry[k] = lastAction.snapshot[k];
      });
    lastAction = null;
    const saved = await saveData();
    rebuildAll();
    renderTable();
    if (saved) toast('Правки отменены');
  }
}
