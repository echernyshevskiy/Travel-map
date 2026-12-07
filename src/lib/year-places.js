// «Страны по годам» / «Города по годам» и «Сезонность — в годах» (v3.34).
//
// Раньше графики «По годам» и «Сезонность» считали ЗАПИСИ: страна, каждый город,
// каждый маршрут и перелёт — по единице, и подробно записанная поездка весила в
// разы больше короткой. Теперь столбик года — число РАЗНЫХ стран (или городов),
// где были в этом году, а столбик месяца — в скольких годах был выезд в этом месяце.
//
// Правила те же, что у сводки:
//   страны — записи «Страна» плюс дом, если в этом году было место в домашней
//     стране (src/lib/countries.js, режим 'inHome'); дом никогда не «новый» —
//     как в «Годе в путешествиях»;
//   города — отметки городов и именованные точки маршрутов (src/lib/visits.js),
//     без домашнего города; одно название в разных странах — разные города,
//     как в distinctCityKeys.
// «Новая» — впервые за всю историю: первый год считается по всем записям, без
// фильтров (firstYears), а столбики — по отобранным (statsByYear).
// Всё — одним проходом по записям и одним по визитам городов. unit/year-places.test.js.

import { entryLandKeys } from './countries.js';

const isVisited = e => !!e && e.status !== 'wishlist';
const normName = s =>
  String(s || '')
    .trim()
    .toLowerCase();
const okYear = y => Number.isInteger(y) && y > 0;

// Ключ города для визита — тот же, что даёт distinctCityKeys: название, а если у
// названия встречаются разные страны — «название|страна». Визит без страны у
// такого названия относится к первой из его стран: distinctCityKeys тоже не
// заводит для него отдельного города.
export function cityKeyer(visits) {
  const byName = new Map();
  (visits || []).forEach(v => {
    const n = normName(v && v.name);
    if (!n) return;
    let s = byName.get(n);
    if (!s) byName.set(n, (s = new Set()));
    if (v.countryKey) s.add(v.countryKey);
  });
  return v => {
    const n = normName(v && v.name);
    if (!n) return null;
    const ks = byName.get(n);
    if (!ks || ks.size <= 1) return n;
    if (v.countryKey && ks.has(v.countryKey)) return n + '|' + v.countryKey;
    return n + '|' + ks.values().next().value;
  };
}

// Первый год каждой страны (по записям «Страна») и каждого города — по всей
// истории. Дом в странах и домашний город в городах не учитываются.
//   opts: { homeKey, homeCity, keyOf } — keyOf из cityKeyer.
export function firstYears(entries, cityVisits, opts = {}) {
  const homeCity = normName(opts.homeCity);
  const keyOf = opts.keyOf || cityKeyer(cityVisits);
  const countries = new Map();
  const cities = new Map();
  const put = (m, k, y) => {
    const was = m.get(k);
    if (was === undefined || y < was) m.set(k, y);
  };
  (entries || []).forEach(e => {
    if (!isVisited(e) || e.type !== 'country' || !e.countryKey || !okYear(e.year)) return;
    if (e.countryKey === opts.homeKey) return;
    put(countries, e.countryKey, e.year);
  });
  (cityVisits || []).forEach(v => {
    if (!v || v.status === 'wishlist' || !okYear(v.year)) return;
    const n = normName(v.name);
    if (!n || n === homeCity) return;
    const k = keyOf(v);
    if (k) put(cities, k, v.year);
  });
  return { countries, cities };
}

// Страны и города каждого года и годы каждого месяца — по отобранным записям.
//   entries     — записи (планы пропускаются);
//   cityVisits  — getAllCityVisits(entries);
//   opts        — { homeKey, homeCity, keyOf }.
// Возвращает:
//   years  — Map год → { countries: Set, cities: Set };
//   months — [13] наборы лет: months[7] — годы, где был выезд в июле;
//   monthYears — сколько лет, где хоть у одной записи указан месяц.
export function statsByYear(entries, cityVisits, opts = {}) {
  const homeKey = opts.homeKey || null;
  const homeCity = normName(opts.homeCity);
  const keyOf = opts.keyOf || cityKeyer(cityVisits);
  const years = new Map();
  const at = y => {
    let r = years.get(y);
    if (!r) years.set(y, (r = { countries: new Set(), cities: new Set() }));
    return r;
  };
  const months = Array.from({ length: 13 }, () => new Set());
  const withMonth = new Set();
  (entries || []).forEach(e => {
    if (!isVisited(e) || !okYear(e.year)) return;
    if (e.month >= 1 && e.month <= 12) {
      months[e.month].add(e.year);
      withMonth.add(e.year);
    }
    if (e.type === 'country' && e.countryKey) at(e.year).countries.add(e.countryKey);
    // дом — только если в этом году было место в домашней стране (как «Год в путешествиях»)
    else if (homeKey && e.type !== 'country') {
      const r = years.get(e.year);
      if ((!r || !r.countries.has(homeKey)) && entryLandKeys(e).includes(homeKey)) at(e.year).countries.add(homeKey);
    }
  });
  (cityVisits || []).forEach(v => {
    if (!v || v.status === 'wishlist' || !okYear(v.year)) return;
    const n = normName(v.name);
    if (!n || n === homeCity) return;
    const k = keyOf(v);
    if (k) at(v.year).cities.add(k);
  });
  return { years, months, monthYears: withMonth.size };
}

// Столбики графика: от первого до последнего года, где есть что считать; годы
// между ними без стран — нулевые столбики, а не пропуск.
//   kind — 'countries' | 'cities'; first — firstYears(...)[kind].
// [{ year, total, fresh }]: fresh — сколько из total впервые за всю историю.
export function yearBars(years, first, kind) {
  const ys = [];
  (years || new Map()).forEach((r, y) => {
    if (r[kind] && r[kind].size) ys.push(y);
  });
  if (!ys.length) return [];
  ys.sort((a, b) => a - b);
  const out = [];
  for (let y = ys[0]; y <= ys[ys.length - 1]; y++) {
    const set = years.get(y) && years.get(y)[kind];
    let total = 0,
      fresh = 0;
    if (set)
      set.forEach(k => {
        total++;
        if (first && first.get(k) === y) fresh++;
      });
    out.push({ year: y, total, fresh });
  }
  return out;
}
