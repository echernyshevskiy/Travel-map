// Какой трек пробежки — это официальный старт. Нужно медали («показать трек на
// карте») и календарю бега (километры старта без трека — без двойного счёта).
// Раньше брался первый трек того же месяца с похожей дистанцией: два старта на
// 10 км в октябре (Мещерский в Москве и забег в Херцег-Нови) путались.
// Правила:
//   1. трек с точной датой — только в тот же день (± 1 день: часовой пояс,
//      трек записан с вечера) и с похожей дистанцией (± 25 %);
//   2. трек без точной даты (только месяц) — тот же месяц и дистанция; если
//      таких несколько — тот, где в названии или точках маршрута есть город
//      старта, а без такой подсказки — никакой (лучше без трека, чем чужой);
//   3. один трек — одному старту.
// unit/race-match.test.js
import { normSearch } from './format.js';

const DAY = 86400000;
const dayOf = s => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + 'T12:00:00Z') : NaN);
const distOk = (e, r) => e.distanceKm > 0 && r.distanceKm > 0 && Math.abs(e.distanceKm - r.distanceKm) / r.distanceKm < 0.25;
const distGap = (e, r) => Math.abs(e.distanceKm - r.distanceKm) / r.distanceKm;
function placeHit(e, r) {
  const city = normSearch(r.city || '');
  if (!city) return false;
  const hay = normSearch([e.name, e.trip, ...(Array.isArray(e.waypointNames) ? e.waypointNames : [])].filter(Boolean).join(' '));
  return hay.includes(city);
}

// races — старты с датой ('ГГГГ-ММ-ДД'); runs — записи-пробежки.
// Возвращает Map: id старта → запись-трек.
export function matchRaceTracks(races, runs) {
  const out = new Map();
  const used = new Set();
  const list = (races || []).filter(r => r && r.id && !Number.isNaN(dayOf(r.date)) && r.distanceKm > 0);
  // 1. точная дата
  list.forEach(r => {
    const t = dayOf(r.date);
    let best = null,
      bestKey = Infinity;
    (runs || []).forEach(e => {
      if (used.has(e.id) || !distOk(e, r)) return;
      const d = dayOf(e.dateFrom);
      if (Number.isNaN(d)) return;
      const gap = Math.abs(d - t) / DAY;
      if (gap > 1) return;
      const key = gap * 10 + distGap(e, r);
      if (key < bestKey) {
        bestKey = key;
        best = e;
      }
    });
    if (best) {
      out.set(r.id, best);
      used.add(best.id);
    }
  });
  // 2. трек известен только месяцем
  list.forEach(r => {
    if (out.has(r.id)) return;
    const y = +r.date.slice(0, 4),
      m = +r.date.slice(5, 7);
    const cands = (runs || []).filter(e => !used.has(e.id) && Number.isNaN(dayOf(e.dateFrom)) && e.year === y && e.month === m && distOk(e, r));
    const near = cands.filter(e => placeHit(e, r));
    const pool = near.length ? near : cands.length === 1 ? cands : [];
    if (!pool.length) return;
    const best = pool.reduce((a, e) => (distGap(e, r) < distGap(a, r) ? e : a));
    out.set(r.id, best);
    used.add(best.id);
  });
  return out;
}
