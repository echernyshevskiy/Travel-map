// Сколько стран посещено — одно определение для всех счётчиков (v3.16).
// Страна засчитывается, только если у неё есть своя запись «Страна» (кроме
// «Хочу посетить»); города и маршруты страну не засчитывают — для этого форма
// при сохранении города предлагает отметить и страну. Домашняя страна
// засчитывается всегда, когда есть хоть одна посещённая запись: отметить её
// как страну нельзя, а «в своей стране вы, конечно, были». Печати в паспорте
// у дома нет — печати считает stampKeys (src/lib/stamp.js).
//
// Режимы для дома (opts.home):
//   'any'    — дом в счёте, если есть хоть одна посещённая запись (шапка, сводка,
//              паспорт, квиз, вехи, тип путешественника);
//   'inHome' — только если среди записей есть место в домашней стране (итоги
//              года, поездка, статистика при включённых фильтрах: год, где
//              были только за границей, дом не засчитывает);
//   'never'  — без дома (печати).
// unit/countries.test.js.

import { isFlight } from './format.js';

const visited = e => !!e && e.status !== 'wishlist';

// Страны, где запись «стоит на земле»: страна — она сама, город — его страна,
// маршрут — страны его точек. Перелёт — нет: его страны — это аэропорты, а не
// поездка (так же считает тип путешественника).
export function entryLandKeys(e) {
  if (!e) return [];
  if (e.type === 'route') {
    if (isFlight(e)) return [];
    const keys = new Set((e.waypointCountryKeys || []).filter(Boolean));
    if (e.countryKey) keys.add(e.countryKey);
    return [...keys];
  }
  return e.countryKey ? [e.countryKey] : [];
}

export function visitedCountryKeys(entries, opts = {}) {
  const homeKey = opts.homeKey || null;
  const mode = opts.home || 'any';
  const keys = new Set();
  let any = false,
    inHome = false;
  (entries || []).forEach(e => {
    if (!visited(e)) return;
    any = true;
    if (e.type === 'country' && e.countryKey) keys.add(e.countryKey);
    if (homeKey && mode === 'inHome' && !inHome && entryLandKeys(e).includes(homeKey)) inHome = true;
  });
  if (homeKey && ((mode === 'any' && any) || (mode === 'inHome' && inHome))) keys.add(homeKey);
  return keys;
}

export function countVisitedCountries(entries, opts) {
  return visitedCountryKeys(entries, opts).size;
}

// Страны мест одной поездки (v3.24): страны всех её записей — записи-страны,
// страны городов и точек маршрутов (entryLandKeys; пересадки перелётов — нет).
// Раньше у поездки считались только записи «Страна»: под восемью флагами стояло
// «2 страны», а у того, кто отмечает одни города, — «1 страна» (дом). Флаги на
// странице поездки и число под ними — один и тот же набор.
// Для всего архива правило прежнее (visitedCountryKeys): там страна засчитывается
// только своей записью, а печать в паспорте — только у записи-страны.
// opts.withPlans — и записи «Хочу посетить» (поездка, где одни планы).
export function placeCountryKeys(entries, opts = {}) {
  const keys = new Set();
  (entries || []).forEach(e => {
    if (!e || (!opts.withPlans && !visited(e))) return;
    entryLandKeys(e).forEach(k => keys.add(k));
  });
  return keys;
}

// Что спросить при сохранении посещённого города в стране key за год year
// (галочка «и отметить страну…» над «Сохранить»). null — спрашивать нечего:
// страна уже отмечена за этот год. Иначе:
//   { mode: 'new' }                       — записи-страны нет совсем: будет новая печать;
//   { mode: 'wishlist', id }              — страна в планах: отметить посещённой;
//   { mode: 'year', years: [2019, 2021] } — отмечена за другие годы: добавить и за этот.
// Визиты стран считаются по годам (топ стран, фильтр по году, «новые страны
// в год», «Проверка данных»), поэтому отметка за другой год вопрос не снимает.
export function countryAskFor(entries, key, year) {
  if (!key) return null;
  const same = (entries || []).filter(e => e && e.type === 'country' && e.countryKey === key);
  const seen = same.filter(visited);
  if (seen.some(e => e.year === year)) return null;
  const wish = same.find(e => e.status === 'wishlist');
  if (wish) return { mode: 'wishlist', id: wish.id };
  if (seen.length) return { mode: 'year', years: [...new Set(seen.map(e => e.year).filter(Boolean))].sort((a, b) => a - b) };
  return { mode: 'new' };
}

// Название страны в винительном падеже: «отметить Грузию», «Южную Корею»,
// «Боснию и Герцеговину», «Египет», «Перу». Правило для справочника
// src/data/country_ru.json, проверено на нём целиком в unit/countries.test.js.
const ACC_EXCEPTIONS = { 'Гвинея-Бисау': 'Гвинею-Бисау' };
const accWord = w => {
  if (w.length > 1 && w === w.toUpperCase()) return w; // США, ОАЭ
  if (/ая$/.test(w)) return w.slice(0, -2) + 'ую';
  if (/яя$/.test(w)) return w.slice(0, -2) + 'юю';
  if (/я$/.test(w)) return w.slice(0, -1) + 'ю';
  // «Никарагуа», «Самоа», «Папуа» не склоняются
  if (/[^аеёиоуыэюя]а$/i.test(w)) return w.slice(0, -1) + 'у';
  return w;
};
export function countryAccusative(name) {
  const s = String(name || '');
  if (ACC_EXCEPTIONS[s]) return ACC_EXCEPTIONS[s];
  // «Соломоновы острова», «Острова Кука» — множественное число, не меняется
  if (/остров/i.test(s)) return s;
  return s
    .split(' ')
    .map(w => {
      // в составных склоняется последняя часть: «Шри-Ланку», «Сьерра-Леоне»
      const parts = w.split('-');
      parts[parts.length - 1] = accWord(parts[parts.length - 1]);
      return parts.join('-');
    })
    .join(' ');
}

// Ключ страны по названию записи (v3.26) — для записей «Страна» без ключа
// справочника (так бывает после старого импорта). У такой записи нет флага, она
// не входит в число стран, а паспорт раньше давал ей печать — печатей
// становилось больше, чем стран. Теперь печать — только с ключом, а «Проверка
// данных» предлагает связать запись со справочником. Связываем, только если
// название точно совпадает с одной страной справочника (по-русски или
// по-английски, без учёта регистра и «ё»); иначе null — угадывать нельзя,
// запись получила бы чужую печать.
//   ruByKey — справочник { ключ: русское название }.
const normCountryName = s =>
  String(s || '')
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ');
export function countryKeyByName(name, ruByKey) {
  const n = normCountryName(name);
  if (!n || !ruByKey) return null;
  const hits = Object.keys(ruByKey).filter(k => normCountryName(ruByKey[k]) === n || normCountryName(k) === n);
  return hits.length === 1 ? hits[0] : null;
}
