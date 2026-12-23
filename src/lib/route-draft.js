// Черновик правки точек маршрута (v3.46). Замена, удаление и уточнение координат
// точек меняют только копию записи; в саму запись она переносится по «Сохранить
// изменения». «Отмена», уход с формы и Esc черновик просто выбрасывают.

const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const autoName = names => `${names[0]} — ${names[names.length - 1]}`;

// base — запись, какой она была при начале правки; work — то, что правят
export function createRouteDraft(entry, fields) {
  return { id: entry.id, fields, base: copy(entry), work: copy(entry), seq: 0, busy: 0, pending: null };
}

export function routeDraftChanged(draft) {
  return !!draft && draft.fields.some(f => JSON.stringify(draft.work[f]) !== JSON.stringify(draft.base[f]));
}

// перенести изменённое в запись; true — было что переносить
export function applyRouteDraft(entry, draft) {
  if (!draft || draft.id !== entry.id || !routeDraftChanged(draft)) return false;
  draft.fields.forEach(f => {
    if (draft.work[f] === undefined) delete entry[f];
    else entry[f] = copy(draft.work[f]);
  });
  return true;
}

// автоназвание «Первый — Последний» следует за крайними точками, своё — не трогаем
export function followAutoName(name, before, after) {
  return before && before.length && after.length && name === autoName(before) ? autoName(after) : name;
}

// ждать всё, что ещё считается для черновика (линия по дорогам, координаты)
export function trackDraftWork(draft, promise) {
  draft.busy++;
  const done = promise.finally(() => draft.busy--);
  draft.pending = Promise.all([draft.pending, done]);
  return done;
}
