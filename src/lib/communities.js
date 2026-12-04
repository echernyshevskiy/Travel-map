// Сообщества (v3.22). Вшитого списка больше нет: у нового человека в форме
// были чужие клубы. Варианты берутся из самих данных, а своё сообщество
// сохраняется в записи как есть — названием. Ключи, которые писались раньше
// (до v3.22), показываются прежними названиями — данные не переписываются.

export const LEGACY_COMMUNITIES = [
  { key: 'sila_territorii', ru: 'Сила Территории' },
  { key: 'power_of_running', ru: 'Power of Running' },
  { key: 'route_community', ru: 'Route Community' }
];
const LEGACY_NAME = new Map(LEGACY_COMMUNITIES.map(c => [c.key, c.ru]));
const LEGACY_ORDER = new Map(LEGACY_COMMUNITIES.map((c, i) => [c.key, i]));

// самое длинное название, которое примет поле «Своё сообщество»
export const COMMUNITY_MAX_LEN = 60;

// подпись значения записи: старый ключ — прежним названием, своё — как есть
export function communityName(key) {
  if (typeof key !== 'string') return null;
  const k = key.trim();
  if (!k) return null;
  return LEGACY_NAME.get(k) || k;
}

// Варианты для формы и фильтра: только те, что есть в записях. Старые ключи —
// в прежнем порядке (у владельца всё выглядит как раньше), свои — следом, по алфавиту.
export function communityOptions(entries) {
  const keys = new Set();
  for (const e of entries || []) {
    const k = e && e.community;
    if (typeof k === 'string' && k.trim()) keys.add(k);
  }
  const opts = [...keys].map(key => ({ key, ru: communityName(key) }));
  return opts.sort((a, b) => {
    const la = LEGACY_ORDER.has(a.key) ? LEGACY_ORDER.get(a.key) : Infinity;
    const lb = LEGACY_ORDER.has(b.key) ? LEGACY_ORDER.get(b.key) : Infinity;
    if (la !== lb) return la - lb;
    return a.ru.localeCompare(b.ru, 'ru', { sensitivity: 'base' });
  });
}

// Значение для записи по введённому названию: лишние пробелы убираются, а если
// такое сообщество уже есть (без учёта регистра, в том числе старое — по
// названию), берётся его значение — чтобы один клуб не жил под двумя именами.
export function communityValueFor(name, options) {
  if (typeof name !== 'string') return '';
  const t = name.replace(/\s+/g, ' ').trim().slice(0, COMMUNITY_MAX_LEN);
  if (!t) return '';
  const low = t.toLocaleLowerCase('ru');
  const hit = (options || []).find(o => o.ru.toLocaleLowerCase('ru') === low || o.key.toLocaleLowerCase('ru') === low);
  if (hit) return hit.key;
  const legacy = LEGACY_COMMUNITIES.find(c => c.ru.toLocaleLowerCase('ru') === low);
  return legacy ? legacy.key : t;
}
