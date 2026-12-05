// Порядок и строка под записью в «Списке» (v3.21). tests/unit/list-order.test.js.
//
// Список — то, что человек пересматривает: сначала прошлое и текущий год (от
// новых к старым), а планы на будущие годы — после них, от ближайшего года к
// дальнему. Раньше первым шёл самый далёкий год, то есть одни планы.
// План внутри прошедшего или текущего года остаётся в своём году (он набран курсивом).
//
// Внутри года (v3.25) — по календарю, как страница дневника: январь → декабрь,
// точная дата — по дню. Записи без месяца — в начале года, как при ▶ на ленте
// лет (yearStepAt): «не знаю когда» → январь → … → декабрь. Между собой записи
// без месяца: сначала без сезона, затем по сезону (зима, весна, лето, осень).
// Одинаковое время — по названию. Раньше весь год шёл по алфавиту.

import { yearStepAt } from './year-ribbon.js';

// год записи как число; без года — в самый конец прошлого
const yearOf = e => (Number.isFinite(+e.year) && e.year !== null && e.year !== '' ? +e.year : -Infinity);

export function isFutureYear(year, nowYear) {
  return Number.isFinite(year) && year > nowYear;
}

const SEASON_RANK = { winter: 1, spring: 2, summer: 3, autumn: 4 };

// Место записи внутри её года: 0 — ни месяца, ни сезона; сезон без месяца —
// доли сотых (всё ещё раньше января, 1/13); с месяцем и датой — как на ленте лет.
export function inYearKey(e) {
  const at = yearStepAt(e);
  if (at > 0) return at;
  return (SEASON_RANK[e && e.season] || 0) / 100;
}

const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''));

// сравнение годов: прошлое и текущий год — по убыванию, будущие годы — по возрастанию после них
function compareYears(ya, yb, nowYear) {
  const fa = isFutureYear(ya, nowYear),
    fb = isFutureYear(yb, nowYear);
  if (fa !== fb) return fa ? 1 : -1;
  return fa ? ya - yb : yb - ya;
}

// сравнение для sort: годы как выше, в одном году — по календарю, затем по названию
export function compareForList(nowYear) {
  return (a, b) => compareYears(yearOf(a), yearOf(b), nowYear) || inYearKey(a) - inYearKey(b) || byName(a, b);
}

// Ключи считаются один раз на запись, а не в каждом сравнении: у владельца
// ~330 записей, и список пересортировывается при каждой правке и фильтре.
export function sortForList(entries, nowYear) {
  const keyed = entries.map(e => ({ e, y: yearOf(e), k: inYearKey(e) }));
  keyed.sort((a, b) => compareYears(a.y, b.y, nowYear) || a.k - b.k || byName(a.e, b.e));
  return keyed.map(x => x.e);
}

// Части строки под записью: только заполненное, без прочерков на месте пустых
// полей («2027 · — · Сообщество» → «2027 · Сообщество»). parts — уже подписанные
// значения по порядку; пустые, null и «—» выбрасываются.
export function metaParts(parts) {
  return parts.map(p => (p === null || p === undefined ? '' : String(p).trim())).filter(p => p && p !== '—' && p !== '-');
}

export function metaLine(parts) {
  return metaParts(parts).join(' · ');
}
