// Просмотр «Поездки» (v3.19): какие поездки есть, в каком порядке их показать,
// что написать на карточке и как искать по названию. Без DOM — unit/trips.test.js.

import { normSearch, countWord, pluralRu } from './format.js';

// «место / места / мест» — записи поездки на карте (страны, города, маршруты)
export function placesWord(n) {
  return pluralRu(n, ['место', 'места', 'мест']);
}

// Когда была запись: год, месяц и день, если они есть. Нужно только для
// порядка «от новых к старым», поэтому неизвестный месяц — начало года.
function whenKey(e) {
  const y = Number(e.year) || 0;
  let m = Number(e.month) || 0;
  let d = 0;
  const iso =
    typeof e.dateTo === 'string' && /^\d{4}-\d{2}-\d{2}/.test(e.dateTo)
      ? e.dateTo
      : typeof e.dateFrom === 'string' && /^\d{4}-\d{2}-\d{2}/.test(e.dateFrom)
        ? e.dateFrom
        : '';
  if (iso && Number(iso.slice(0, 4)) === y) {
    m = Number(iso.slice(5, 7)) || m;
    d = Number(iso.slice(8, 10)) || 0;
  }
  return y * 10000 + m * 100 + d;
}

function firstYear(entries) {
  const first = entries.reduce((m, e) => {
    const y = Number(e.year);
    return y > 0 && y < m ? y : m;
  }, Infinity);
  return first === Infinity ? '' : String(first);
}

// «Поездка: Кавказ», но не «Поездка: Поездка 2007» (v3.43)
export function tripHasOwnPrefix(name) {
  return /^\s*поездк/i.test(String(name || ''));
}

// Остановки на странице поездки — по датам (v3.43). Переставляются только записи с
// месяцем или точной датой; без них стоят на своём месте в порядке записи, как и
// записи одной даты (их порядок задаётся стрелками «Порядок остановок»).
export function orderStopsByDate(stops) {
  const list = [...(stops || [])].sort((a, b) => (a.tripOrder || 0) - (b.tripOrder || 0));
  const sorted = list.filter(dated).sort((a, b) => startKey(a) - startKey(b));
  let i = 0;
  return list.map(e => (dated(e) ? sorted[i++] : e));
}

const dated = e => !!(Number(e.month) || /^\d{4}-\d{2}-\d{2}/.test(e.dateFrom || ''));
const startKey = e => whenKey({ year: e.year, month: e.month, dateFrom: e.dateFrom });

// То же, но вместе со странами поездки («История», v3.47): остальные остановки идут
// в том же порядке, что и на странице поездки, где стран нет.
export function orderTripEntries(entries) {
  const stops = orderStopsByDate((entries || []).filter(e => e.type !== 'country'));
  let i = 0;
  return orderStopsByDate(entries).map(e => (e.type === 'country' ? e : stops[i++]));
}

// Можно ли поменять местами две соседние остановки стрелками: у остановок с разными
// датами порядок задан датой, и стрелка ничего бы не изменила.
export function canSwapStops(a, b) {
  return !!a && !!b && (!dated(a) || !dated(b) || startKey(a) === startKey(b));
}

// Новые номера после нажатия стрелки: stops — остановки в показанном порядке.
// Возвращает пары [запись, номер]; даты и сами записи не меняет.
export function swappedTripOrder(stops, index, direction) {
  const other = index + direction;
  if (!canSwapStops(stops[index], stops[other])) return [];
  const next = [...stops];
  [next[index], next[other]] = [next[other], next[index]];
  const nums = stops.map(e => e.tripOrder || 0).sort((a, b) => a - b);
  for (let i = 1; i < nums.length; i++) if (nums[i] <= nums[i - 1]) nums[i] = nums[i - 1] + 1;
  return next.map((e, i) => [e, nums[i]]);
}

// Годы поездки строкой: «2023», «2022–2023». Годы — по посещённым записям; если
// в поездке одни планы — по ним.
export function tripYearsLabel(years) {
  const ys = [...new Set((years || []).filter(y => Number.isInteger(y)))].sort((a, b) => a - b);
  if (!ys.length) return '';
  return ys.length > 1 ? `${ys[0]}–${ys[ys.length - 1]}` : String(ys[0]);
}

// Список поездок одним проходом по записям.
//   entries     — все записи;
//   meta        — tripMeta: { [поездка]: { coverPhoto } };
//   countriesOf — (записи поездки) → число стран (у приложения своё общее определение).
// Возвращает карточки от новых поездок к старым (по самой поздней записи); при
// равенстве — по названию.
export function buildTripList(entries, meta, countriesOf) {
  const groups = new Map();
  (entries || []).forEach(e => {
    if (!e || !e.trip) return;
    let g = groups.get(e.trip);
    if (!g) {
      g = { name: e.trip, all: [], visited: [], last: 0 };
      groups.set(e.trip, g);
    }
    g.all.push(e);
    if (e.status !== 'wishlist') g.visited.push(e);
  });
  const list = [];
  groups.forEach(g => {
    const base = g.visited.length ? g.visited : g.all;
    const last = base.reduce((m, e) => Math.max(m, whenKey(e)), 0);
    const photos = [];
    g.all.forEach(e => (Array.isArray(e.photos) ? e.photos : []).forEach(p => typeof p === 'string' && p && !photos.includes(p) && photos.push(p)));
    const m = (meta && meta[g.name]) || {};
    const cover = m.coverPhoto && photos.includes(m.coverPhoto) ? m.coverPhoto : photos[0] || null;
    const countries = countriesOf ? countriesOf(g.visited) : 0;
    list.push({
      name: g.name,
      years: tripYearsLabel(base.map(e => Number(e.year))),
      places: g.all.length,
      countries,
      cover,
      planned: g.visited.length === 0,
      // год на оттиске вместо обложки — год начала (v3.43); весь срок «2018–2019» —
      // строкой под названием
      stampYear: firstYear(base),
      last
    });
  });
  return list.sort((a, b) => b.last - a.last || a.name.localeCompare(b.name, 'ru'));
}

// Строка под названием: «12 мест · 3 страны» (год — на оттиске; у поездки на несколько лет — «2022–2023 · …»). Ноль стран не пишем.
export function tripMetaLine(t) {
  const parts = [];
  // год не повторяется (v3.35): он уже на оттиске слева, а у «Поход 2023» — ещё и в названии
  if (t.years && t.years !== t.stampYear && !(t.name && t.name.includes(t.years))) parts.push(t.years);
  parts.push(`${t.places} ${placesWord(t.places)}`);
  if (t.countries > 0) parts.push(`${t.countries} ${countWord(t.countries, 'country')}`);
  if (t.planned) parts.push('в планах');
  return parts.join(' · ');
}

// Поиск по названию поездки — без учёта регистра и «ё». Пустой запрос — все.
export function filterTrips(list, query) {
  const q = normSearch(query);
  if (!q) return list;
  return list.filter(t => normSearch(t.name).includes(q));
}

// Поле поиска нужно, только когда поездок много
export const TRIP_SEARCH_FROM = 8;
