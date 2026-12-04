// Значок «Проверка данных» (v3.21): ржавый счётчик — только замечания, которых
// человек ещё не видел. Открыл проверку — всё, что в ней было, считается
// просмотренным, и значок успокаивается: остаётся тихое число без заливки.
// Новые замечания (после импорта, правки) снова зажигают счётчик — и только ими.
// tests/unit/diag-seen.test.js.

// ключ одного замечания: категория + записи, которых оно касается
function itemKey(x, depth = 0) {
  if (x === null || x === undefined) return '';
  if (typeof x !== 'object') return String(x);
  if (depth > 3) return '';
  if (Array.isArray(x)) return x.map(v => itemKey(v, depth + 1)).join('+');
  if (x.id !== undefined && x.id !== null) return String(x.id);
  const parts = [];
  for (const k of ['entry', 'entries', 'items', 'a', 'b', 'i', 'name', 'names', 'key', 'countryKey', 'year', 'value', 'label', 'suggested']) {
    if (x[k] !== undefined) parts.push(k + ':' + itemKey(x[k], depth + 1));
  }
  return parts.join('|');
}

// все замечания проверки — списком ключей; d — результат computeDiagnostics,
// categories — какие его поля считаются замечаниями (как в счётчике)
export function diagIssueKeys(d, categories) {
  const keys = [];
  for (const cat of categories) {
    const list = d && Array.isArray(d[cat]) ? d[cat] : [];
    list.forEach((it, n) => {
      const k = itemKey(it);
      keys.push(cat + '#' + (k || n));
    });
  }
  return keys;
}

// сколько замечаний новые — их ключей нет среди просмотренных
export function countUnseen(keys, seen) {
  const s = seen instanceof Set ? seen : new Set(seen || []);
  let n = 0;
  for (const k of keys) if (!s.has(k)) n++;
  return n;
}

// Хранить ключи короткими: хэш FNV-1a — 8 символов вместо длинной строки.
// Совпадение двух хэшей лишь спрячет одно новое замечание, данные не трогает.
export function shortKey(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
