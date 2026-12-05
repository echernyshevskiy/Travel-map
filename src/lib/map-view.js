// Что на карте сейчас (v3.24): сколько стран и городов у видимых записей —
// для сводки на карте и подписи ленты лет. Раньше сводка считала всё сразу и
// стояла рядом с лентой «К 2015 году · 22 страны» с числом 46.
//
// Счёт копится «по разнице»: при ▶ ленты лет записи только добавляются, и
// пересчитывать весь архив на каждом подшаге не нужно — add() для новых записей,
// clear() и заново — при перемотке, смене режима или фильтров.
//
// Правила те же, что у общих счётчиков:
//   страны — записи «Страна» (кроме планов) и дом (src/lib/countries.js);
//   города — уникальные города вместе с остановками маршрутов (src/lib/visits.js).
// unit/map-view.test.js сверяет с ними на случайных наборах.

import { entryLandKeys } from './countries.js';
import { isFlight, countWord } from './format.js';

const cityName = n => (n || '').trim().toLowerCase();

export function createMapViewTally(homeKey) {
  let visitedN = 0;
  let inHomeN = 0;
  let cityN = 0;
  const countries = new Set();
  // название города → страны, где оно встречалось (Париж во Франции и в Техасе — два города)
  const cities = new Map();

  const addCity = (name, countryKey) => {
    const n = cityName(name);
    if (!n) return;
    let ks = cities.get(n);
    if (!ks) {
      ks = new Set();
      cities.set(n, ks);
      cityN++;
    }
    if (!countryKey || ks.has(countryKey)) return;
    const before = Math.max(1, ks.size);
    ks.add(countryKey);
    cityN += Math.max(1, ks.size) - before;
  };

  return {
    // запись стала видна (планы не считаются)
    add(e) {
      if (!e || e.status === 'wishlist') return;
      visitedN++;
      if (e.type === 'country' && e.countryKey) countries.add(e.countryKey);
      if (homeKey && entryLandKeys(e).includes(homeKey)) inHomeN++;
      if (e.type === 'city') addCity(e.name, e.countryKey);
      else if (e.type === 'route' && Array.isArray(e.waypointNames) && !isFlight(e))
        e.waypointNames.forEach((name, i) => addCity(name, (e.waypointCountryKeys && e.waypointCountryKeys[i]) || null));
    },
    clear() {
      visitedN = 0;
      inHomeN = 0;
      cityN = 0;
      countries.clear();
      cities.clear();
    },
    // home: 'any' — дом, если видна хоть одна посещённая запись; 'inHome' — только
    // если видно место в домашней стране (как в countries.js)
    countries(home = 'any') {
      const withHome = homeKey && (home === 'any' ? visitedN > 0 : home === 'inHome' ? inHomeN > 0 : false);
      return countries.size + (withHome && !countries.has(homeKey) ? 1 : 0);
    },
    cities() {
      return cityN;
    },
    visited() {
      return visitedN;
    }
  };
}

// Части сводки на карте. Видно всё (лента на «Все годы», фильтров нет) — общие
// числа и доля стран мира, как раньше. Иначе — что на карте, с тихим «из» общего:
// «22 страны из 46 · 150 городов из 324»; доли мира у части архива нет — «3% стран
// мира» за один год или по фильтру «Спорт» ничего не говорит.
//   view   — { all, countries, cities } (что видно);
//   totals — { countries, cities } (весь архив, как в шапке и паспорте);
//   world  — сколько стран и территорий в справочнике.
// Возвращает [{ n, word, of, title }]: n — число («23%»), of — «из 46» или ''.
export function mapViewParts(view, totals, world) {
  const parts = [];
  if (!totals || !(totals.countries || totals.cities)) return parts;
  if (view.all) {
    if (totals.countries) parts.push({ n: String(totals.countries), word: countWord(totals.countries, 'country'), of: '' });
    if (totals.cities) parts.push({ n: String(totals.cities), word: countWord(totals.cities, 'city'), of: '' });
    if (totals.countries && world)
      parts.push({ n: `${Math.round((totals.countries / world) * 100)}%`, word: 'стран мира', of: '', title: 'доля стран и территорий из справочника' });
    return parts;
  }
  if (totals.countries) parts.push({ n: String(view.countries), word: countWord(view.countries, 'country'), of: `из ${totals.countries}` });
  if (totals.cities) parts.push({ n: String(view.cities), word: countWord(view.cities, 'city'), of: `из ${totals.cities}` });
  return parts;
}
