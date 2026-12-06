// Лента лет «Как росла карта» (v3.17): какие годы в ленте, когда внутри года
// появляется запись при проигрывании и что написать над ползунком.
// unit/year-ribbon.test.js.

import { countWord } from './format.js';

// Годы ленты — только те, где есть хоть одна посещённая запись. Год, где одни
// планы («Хочу посетить», обычно будущий), в ленту не входит: ползунок на
// «2027» читался как «показан 2027», хотя там нечего показывать.
export function ribbonYears(entries) {
  const years = new Set();
  (entries || []).forEach(e => {
    if (!e || e.status === 'wishlist') return;
    const y = Number(e.year);
    if (Number.isInteger(y)) years.add(y);
  });
  return [...years].sort((a, b) => a - b);
}

const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// Когда внутри своего года запись появляется при ▶ — число от 0 до 1.
// Год делится на 13 долей: первая — записи без месяца (одной пачкой в начале),
// дальше 12 месяцев; при точной дате — ещё и по дню внутри месяца.
export function yearStepAt(e) {
  if (!e) return 0;
  const month = Number(e.month);
  let m = Number.isInteger(month) && month >= 1 && month <= 12 ? month : 0;
  let dayFrac = 0;
  const d = typeof e.dateFrom === 'string' && /^(\d{4})-(\d{2})-(\d{2})/.exec(e.dateFrom);
  if (d && Number(d[1]) === Number(e.year)) {
    const dm = Number(d[2]);
    const dd = Number(d[3]);
    // дата важнее месяца: месяц в записи мог остаться от прежней правки
    if (dm >= 1 && dm <= 12) {
      m = dm;
      const len = dm === 2 && isLeap(Number(d[1])) ? 29 : MONTH_DAYS[dm - 1];
      if (dd >= 1 && dd <= len) dayFrac = (dd - 1) / len;
    }
  }
  if (!m) return 0;
  return (m + dayFrac) / 13;
}

// Записи одного года по шагам проигрывания: [{ at, entries }] по возрастанию at.
export function yearSteps(entries) {
  const byAt = new Map();
  (entries || []).forEach(e => {
    const at = yearStepAt(e);
    if (!byAt.has(at)) byAt.set(at, []);
    byAt.get(at).push(e);
  });
  return [...byAt.keys()].sort((a, b) => a - b).map(at => ({ at, entries: byAt.get(at) }));
}

// Подпись над ползунком — что сейчас видно на карте.
//   year === null            → «Все годы»
//   mode 'cumulative'        → «К 2015 году · 12 стран»
//   mode 'single'            → «Только 2015 · 3 страны»
export function ribbonCaption({ year, mode, countries }) {
  if (year === null || year === undefined) return 'Все годы';
  const head = mode === 'single' ? `Только ${year}` : `К ${year} году`;
  if (!Number.isFinite(countries)) return head;
  return `${head} · ${countries} ${countWord(countries, 'country')}`;
}

// Подписи под столбиками графиков «По годам» и «Новых стран в год» (v3.32). При
// многих годах подписи всех лет не помещаются в шторку телефона (375–412 px):
// столбики становятся уже подписи «19» — и раньше график раздвигал шторку вбок.
// До YEAR_TICKS_ALL лет подписан каждый год; больше — годы, кратные пяти, и края
// ряда, если ближайшая подпись не ближе трёх столбиков (иначе «19» и «20» слипаются).
export const YEAR_TICKS_ALL = 16;
export function yearChartTicks(years) {
  const n = (years || []).length;
  if (n <= YEAR_TICKS_ALL) return years.map(() => true);
  const on = years.map(y => Number(y) % 5 === 0);
  const near = (i, dir) => {
    for (let k = 1; k <= 2; k++) if (on[i + dir * k]) return true;
    return false;
  };
  if (!on[0] && !near(0, 1)) on[0] = true;
  if (!on[n - 1] && !near(n - 1, -1)) on[n - 1] = true;
  return on;
}
