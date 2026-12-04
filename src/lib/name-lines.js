// Список названий на картинке итогов (v3.21): переносится по названиям целиком,
// а не обрезается на полуслове («Экваториальная Гви…»). Не помещается в отведённые
// строки — последняя заканчивается «и ещё N». tests/unit/name-lines.test.js.
//
// names   — названия по порядку;
// measure — ширина строки (на холсте — ctx.measureText(s).width);
// maxW    — ширина строки; maxLines — сколько строк можно занять.
// Возвращает { lines, shown } — строки (перенесённая кончается запятой) и сколько
// названий в них поместилось.
export function fitNameLines(names, measure, maxW, maxLines) {
  const list = (names || []).filter(Boolean).map(String);
  const rows = [];
  let i = 0;
  while (i < list.length && rows.length < maxLines) {
    const row = [list[i]];
    i++;
    // запятая в конце строки, если за ней будут ещё названия, — тоже в ширину
    while (i < list.length && measure([...row, list[i]].join(', ') + (i + 1 < list.length ? ',' : '')) <= maxW) {
      row.push(list[i]);
      i++;
    }
    rows.push(row);
  }
  if (i < list.length && rows.length) {
    // не поместились все: в последней строке освобождаем место под «и ещё N»
    const last = rows[rows.length - 1];
    const tail = () => ` и ещё ${list.length - i}`;
    while (last.length > 1 && measure(last.join(', ') + tail()) > maxW) {
      last.pop();
      i--;
    }
    const lines = rows.map((r, k) => r.join(', ') + (k < rows.length - 1 ? ',' : ''));
    lines[lines.length - 1] += tail();
    return { lines, shown: i };
  }
  return { lines: rows.map((r, k) => r.join(', ') + (k < rows.length - 1 ? ',' : '')), shown: list.length };
}
