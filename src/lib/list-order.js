// Порядок и строка под записью в «Списке» (v3.21). tests/unit/list-order.test.js.
//
// Список — то, что человек пересматривает: сначала прошлое и текущий год (от
// новых к старым), а планы на будущие годы — после них, от ближайшего года к
// дальнему. Раньше первым шёл самый далёкий год, то есть одни планы.
// План внутри прошедшего или текущего года остаётся в своём году (он набран курсивом).

// год записи как число; без года — в самый конец прошлого
const yearOf = e => (Number.isFinite(+e.year) && e.year !== null && e.year !== '' ? +e.year : -Infinity);

export function isFutureYear(year, nowYear) {
  return Number.isFinite(year) && year > nowYear;
}

// сравнение для sort: прошлое и текущий год — по убыванию, будущие годы — по возрастанию
// после них; в одном году — по названию
export function compareForList(nowYear) {
  return (a, b) => {
    const ya = yearOf(a),
      yb = yearOf(b);
    const fa = isFutureYear(ya, nowYear),
      fb = isFutureYear(yb, nowYear);
    if (fa !== fb) return fa ? 1 : -1;
    if (ya !== yb) return fa ? ya - yb : yb - ya;
    return String(a.name || '').localeCompare(String(b.name || ''));
  };
}

export function sortForList(entries, nowYear) {
  return entries.slice().sort(compareForList(nowYear));
}

// Строка под записью: только заполненное, без прочерков на месте пустых полей
// («2027 · — · Сообщество» → «2027 · Сообщество»). parts — уже подписанные
// значения по порядку; пустые, null и «—» выбрасываются.
export function metaLine(parts) {
  return parts
    .map(p => (p === null || p === undefined ? '' : String(p).trim()))
    .filter(p => p && p !== '—' && p !== '-')
    .join(' · ');
}
