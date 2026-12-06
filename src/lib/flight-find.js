// Поиск перелётов для журнала: в истории Google Maps (сегменты «полёт» и
// слишком быстрые для земли переезды), в уже внесённых поездках (большие
// прыжки между городами) и в быстром вводе текстом («2026-09-12 SVO TGD»).
// Здесь — только разбор и правила, без интерфейса: src/app/34b-flight-finder.js.
// unit/flight-find.test.js.
import { haversine } from './geo.js';
import { gtlParseLL, gtlParseTime } from './timeline-parse.js';
import { parseIsoDate, localDateAt, isFlight } from './format.js';

// переезд считается перелётом по скорости, если он длиннее и быстрее этого.
// Скорость — от ухода с одной стоянки до прихода на следующую, то есть с
// дорогой в аэропорт и ожиданием: у рейса на 1500–2000 км это ~300 км/ч. Поезд
// «от двери до двери» медленнее 250 км/ч даже по скоростной линии. Короткие
// рейсы так не найти — их находит отметка «полёт» в самой истории
const JUMP_MIN_KM = 400;
const JUMP_MIN_KMH = 300;
const JUMP_LONG_KM = 600; // от 600 км хватает 250 км/ч
const JUMP_LONG_KMH = 250;
const fastJump = (km, h) => km >= JUMP_MIN_KM && h > 0 && km / h >= (km >= JUMP_LONG_KM ? JUMP_LONG_KMH : JUMP_MIN_KMH);
const JUMP_MAX_H = 24;
const isFlyType = t => typeof t === 'string' && /^fly/i.test(t.trim());

// местная дата: у новой выгрузки время записано со смещением («…+03:00»),
// у старого Takeout — в UTC, тогда — по долготе (как у фото)
export function localDateOf(stamp, ms, lng) {
  if (typeof stamp === 'string' && /^\d{4}-\d{2}-\d{2}T[^Z]*[+-]\d{2}:?\d{2}$/.test(stamp.trim())) return stamp.trim().slice(0, 10);
  return localDateAt(ms, lng);
}

function seg(from, to, s0, s1, how) {
  const t0 = gtlParseTime(s0),
    t1 = gtlParseTime(s1);
  if (!from || !to || !t0) return null;
  const km = haversine(from, to);
  return { from, to, t0, t1: t1 || t0, km, date: localDateOf(s0, t0, from[1]), how };
}
const fastEnough = f => f && fastJump(f.km, (f.t1 - f.t0) / 3600000);

// Сегменты-перелёты из выгрузки хронологии (Android, iPhone, Takeout).
// how: 'type' — Google сам отметил «полёт»; 'speed' — сегмент другого вида, но быстрый
export function gtlFindFlights(obj) {
  const out = [];
  const add = (f, typed) => {
    if (!f || f.km < 50) return;
    if (typed) out.push(f);
    else if (fastEnough(f)) out.push({ ...f, how: 'speed' });
  };
  const segs = Array.isArray(obj) ? obj : obj && Array.isArray(obj.semanticSegments) ? obj.semanticSegments : null;
  if (segs) {
    segs.forEach(sg => {
      const a = sg && sg.activity;
      if (!a) return;
      const tc = a.topCandidate || {};
      add(seg(gtlParseLL(a.start), gtlParseLL(a.end), sg.startTime, sg.endTime, 'type'), isFlyType(tc.type));
    });
    return out;
  }
  if (obj && Array.isArray(obj.timelineObjects)) {
    obj.timelineObjects.forEach(o => {
      const a = o && o.activitySegment;
      if (!a) return;
      const d = a.duration || {};
      const top = a.activityType || (Array.isArray(a.activities) && a.activities[0] && a.activities[0].activityType);
      add(
        seg(gtlParseLL(a.startLocation), gtlParseLL(a.endLocation), d.startTimestamp || d.startTimestampMs, d.endTimestamp || d.endTimestampMs, 'type'),
        isFlyType(top)
      );
    });
  }
  return out;
}

// Перелёты «по скорости» между соседними точками истории (gtlExtract): так
// видны рейсы, во время которых телефон был выключен и сегмента нет вовсе
export function flightJumps(points) {
  const pts = points.filter(p => p && isFinite(p.lat) && isFinite(p.t)).sort((a, b) => a.t - b.t);
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1],
      q = pts[i];
    const t0 = p.end && p.end > p.t ? p.end : p.t;
    const h = (q.t - t0) / 3600000;
    if (!(h > 0) || h > JUMP_MAX_H) continue;
    const km = haversine([p.lat, p.lng], [q.lat, q.lng]);
    if (!fastJump(km, h)) continue;
    out.push({ from: [p.lat, p.lng], to: [q.lat, q.lng], t0, t1: q.t, km, date: localDateAt(t0, p.lng), how: 'speed' });
  }
  return out;
}

// один перелёт, найденный разными способами (сегмент и скачок), — одной строкой:
// сегменты главнее, скачок рядом по времени с сегментом отбрасывается
export function mergeFound(list) {
  const sorted = list.slice().sort((a, b) => (a.how === 'type' ? 0 : 1) - (b.how === 'type' ? 0 : 1) || a.t0 - b.t0);
  const kept = [];
  const H = 3600000;
  sorted.forEach(f => {
    if (kept.some(k => f.t0 < k.t1 + 3 * H && f.t1 > k.t0 - 3 * H && haversine(f.to, k.to) < 150)) return;
    kept.push(f);
  });
  return kept.sort((a, b) => a.t0 - b.t0);
}

// ближайший аэропорт: в пределах maxKm, крупный предпочтительнее малого
// рядом (у Москвы точка в Шереметьеве и так ближе всего к SVO)
export function nearestAirport(airports, lat, lng, maxKm = 50) {
  let best = null,
    bestScore = Infinity;
  for (const a of airports) {
    if (Math.abs(a.lat - lat) > 1 || Math.abs(a.lng - lng) > 2.5) continue;
    const d = haversine([lat, lng], [a.lat, a.lng]);
    if (d > maxKm) continue;
    const score = d + (a.rank || 0) * 12;
    if (score < bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

// ---------- быстрый ввод текстом ----------
// Строка: дата, коды аэропортов, номер рейса. Несколько кодов подряд — перелёты
// с пересадкой в один день; дата между кодами начинает новый день:
//   2026-09-12 SVO TGD SU 1234
//   12.09.2026 SVO-IST-TGD
//   2026-09-12 SVO TGD 2026-09-20 SVO      (туда и обратно)
//   2019-05 SVO LED · 2019 SVO LED          (известен только месяц или год)
const pad = n => String(n).padStart(2, '0');
function parseDateToken(tok) {
  let m;
  if ((m = tok.match(/^(\d{4})-(\d{2})-(\d{2})$/))) return parseIsoDate(tok) ? { dateFrom: tok, year: +m[1], month: +m[2] } : null;
  if ((m = tok.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/))) {
    const iso = `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
    return parseIsoDate(iso) ? { dateFrom: iso, year: +m[3], month: +m[2] } : null;
  }
  if ((m = tok.match(/^(\d{4})-(\d{2})$/)) && +m[2] >= 1 && +m[2] <= 12) return { year: +m[1], month: +m[2] };
  if (/^(19|20)\d{2}$/.test(tok)) return { year: +tok };
  return undefined;
}
export function parseFlightText(text, isAirport) {
  const legs = [],
    errors = [];
  String(text || '')
    .split(/\r?\n/)
    .forEach((raw, li) => {
      const line = raw.trim();
      if (!line || line.startsWith('#')) return;
      const toks = line
        .split(/[\s,;→>—–/·|]+/)
        .flatMap(t => (/^[A-Za-z]{3}(-[A-Za-z]{3})+$/.test(t) ? t.split('-') : [t]))
        .filter(Boolean);
      let when = null,
        prev = null,
        last = null,
        unknown = [],
        made = 0;
      for (let i = 0; i < toks.length; i++) {
        const t = toks[i];
        const d = parseDateToken(t);
        if (d === null) {
          unknown.push(t);
          continue;
        }
        if (d) {
          when = d;
          continue;
        }
        // номер рейса: «SU 1234», «SU1234», «S7 1055», «5J 643»
        const fn = t.match(/^([A-Z][A-Z0-9]|[0-9][A-Z])(\d{1,4}[A-Z]?)$/i);
        if (fn && last) {
          last.flightNo = `${fn[1]} ${fn[2]}`.toUpperCase();
          continue;
        }
        if (/^([A-Z][A-Z0-9]|[0-9][A-Z])$/i.test(t) && /^\d{1,4}[A-Z]?$/i.test(toks[i + 1] || '') && last) {
          last.flightNo = `${t} ${toks[i + 1]}`.toUpperCase();
          i++;
          continue;
        }
        if (/^[A-Za-z]{3}$/.test(t)) {
          const code = t.toUpperCase();
          if (!isAirport(code)) {
            unknown.push(code);
            continue;
          }
          if (prev && prev !== code) {
            if (!when) {
              errors.push({ line: li + 1, text: line, msg: 'нет даты — напишите в начале строки, например 2026-09-12 или 2026' });
              return;
            }
            last = { from: prev, to: code, ...when, line: li + 1 };
            legs.push(last);
            made++;
          }
          prev = code;
          continue;
        }
        unknown.push(t);
      }
      if (!made)
        errors.push({ line: li + 1, text: line, msg: unknown.length ? `не понял: ${unknown.slice(0, 3).join(', ')}` : 'нужны хотя бы два кода аэропорта' });
      else if (unknown.some(u => /^[A-Z]{3}$/.test(u)))
        errors.push({ line: li + 1, text: line, msg: `неизвестный код: ${unknown.filter(u => /^[A-Z]{3}$/.test(u)).join(', ')}` });
    });
  return { legs, errors };
}

// ---------- повторы ----------
// Тот же перелёт — те же города вылета и прилёта (аэропорт может быть другим:
// SVO и VKO — оба Москва) и та же дата ± 1 день; если точной даты нет у
// одного из двух — тот же год и месяц (или год, если месяца нет)
const DAY = 86400000;
export function sameFlight(a, b) {
  if (!a || !b || a.fromCity !== b.fromCity || a.toCity !== b.toCity) return false;
  const da = a.dateFrom && parseIsoDate(a.dateFrom),
    db = b.dateFrom && parseIsoDate(b.dateFrom);
  if (da && db) return Math.abs(da.t - db.t) <= DAY;
  if (a.year !== b.year) return false;
  return !a.month || !b.month || a.month === b.month;
}

// ---------- поездки ----------
function endOf(e) {
  if (e.dateTo && parseIsoDate(e.dateTo)) return e.dateTo;
  if (e.dateFrom && parseIsoDate(e.dateFrom)) {
    const n = Number(e.trackDays) > 1 ? Math.floor(Number(e.trackDays)) - 1 : 0;
    return n ? new Date(parseIsoDate(e.dateFrom).t + n * DAY).toISOString().slice(0, 10) : e.dateFrom;
  }
  return null;
}
// даты поездок: { имя: { from, to, months: Set('ГГГГ-М') } }
export function tripRanges(entries) {
  const out = {};
  entries.forEach(e => {
    if (!e || !e.trip || e.status === 'wishlist') return;
    const r = out[e.trip] || (out[e.trip] = { from: null, to: null, months: new Set(), pts: [] });
    // где была поездка (города и точки маршрутов, без аэропортов) — чтобы не
    // приписать ей поездку из истории в другом краю (overlapTrip)
    if (e.type === 'city' && isFinite(e.lat) && isFinite(e.lng)) r.pts.push([e.lat, e.lng]);
    else if (e.type === 'route' && !isFlight(e) && Array.isArray(e.waypointCoords)) e.waypointCoords.forEach(c => c && r.pts.push(c));
    if (e.dateFrom && parseIsoDate(e.dateFrom)) {
      if (!r.from || e.dateFrom < r.from) r.from = e.dateFrom;
      const end = endOf(e);
      if (!r.to || end > r.to) r.to = end;
    }
    if (e.year) r.months.add(`${e.year}-${e.month || ''}`);
  });
  return out;
}
// поездка для перелёта: в чьи даты он попадает (± 2 дня — вылет накануне,
// возвращение на следующий день); из нескольких — самая короткая. Без точной
// даты — единственная поездка того же месяца
export function pickTrip(ranges, f) {
  const t = nearestTrip(ranges, f, 2);
  return t ? t.trip : null;
}
// Ближайшая по датам поездка: { trip, off, by }. off — сколько дней перелёт до
// начала поездки (меньше нуля) или после её конца (больше нуля), 0 — в её датах;
// by: 'dates' — по датам, 'month' — по месяцу. Дальше maxDays — не предлагается.
// Из нескольких — ближайшая, при равенстве — самая короткая.
export function nearestTrip(ranges, f, maxDays = 2) {
  const d = f.dateFrom && parseIsoDate(f.dateFrom);
  let best = null,
    bestKey = Infinity;
  Object.entries(ranges).forEach(([name, r]) => {
    if (!d || !r.from) return;
    const from = parseIsoDate(r.from).t,
      to = parseIsoDate(r.to || r.from).t;
    const off = d.t < from ? -Math.round((from - d.t) / DAY) : d.t > to ? Math.round((d.t - to) / DAY) : 0;
    if (Math.abs(off) > maxDays) return;
    const key = Math.abs(off) * 1000 + (to - from) / DAY;
    if (key < bestKey) {
      bestKey = key;
      best = { trip: name, off, by: 'dates' };
    }
  });
  if (best) return best;
  // по месяцу: и для перелёта без точной даты, и для поездки, где точных дат нет
  // (старые поездки часто записаны только месяцем)
  const year = d ? d.y : f.year,
    month = d ? d.m : f.month;
  if (!year) return null;
  const same = Object.entries(ranges).filter(
    ([, r]) => (!d || !r.from) && (month ? r.months.has(`${year}-${month}`) : [...r.months].some(m => m.startsWith(year + '-')))
  );
  return same.length === 1 ? { trip: same[0][0], off: 0, by: 'month' } : null;
}

// Уже внесённая поездка на те же дни — для импорта истории: места поездки из
// истории (с from по to, 'ГГГГ-ММ-ДД') кладутся в неё, а не в новую. Даты
// пересекаются (± 1 день: приехали вечером, уехали утром) — берётся поездка с
// наибольшим пересечением; у поездки без точных дат — тот же месяц, если такая одна.
// pts — места из истории: если даты лишь соприкасаются (или совпал только месяц),
// а места дальше NEAR_KM от мест поездки — это другая поездка (вернулись из
// Черногории и на следующий день поехали на дачу)
const NEAR_KM = 300;
function nearTrip(r, pts) {
  if (!pts || !pts.length || !r.pts || !r.pts.length) return true;
  return pts.some(p => r.pts.some(q => haversine(p, q) <= NEAR_KM));
}
export function overlapTrip(ranges, from, to, pts) {
  const a = parseIsoDate(from),
    b = parseIsoDate(to || from);
  if (!a || !b) return null;
  let best = null,
    bestKey = -Infinity;
  Object.entries(ranges).forEach(([name, r]) => {
    if (!r.from) return;
    const rf = parseIsoDate(r.from).t,
      rt = parseIsoDate(r.to || r.from).t;
    if (a.t > rt + DAY || b.t < rf - DAY) return;
    const overlap = Math.min(b.t, rt) - Math.max(a.t, rf);
    // общий хотя бы один полный день — та же поездка; меньше — только если рядом
    if (overlap < DAY && !nearTrip(r, pts)) return;
    const key = overlap - (rt - rf) / 1000;
    if (key > bestKey) {
      bestKey = key;
      best = name;
    }
  });
  if (best) return best;
  const months = new Set([`${a.y}-${a.m}`, `${b.y}-${b.m}`]);
  const same = Object.entries(ranges).filter(([, r]) => !r.from && [...months].some(m => r.months.has(m)));
  return same.length === 1 && nearTrip(same[0][1], pts) ? same[0][0] : null;
}

// место перелёта в поездке: перед первой записью, которая начинается позже
// (или в тот же день — прилетели и поселились), иначе в конце
export function tripOrderFor(tripEntries, dateFrom) {
  const list = tripEntries.filter(e => e.type !== 'country').sort((a, b) => (a.tripOrder || 0) - (b.tripOrder || 0));
  const max = list.reduce((m, e) => Math.max(m, e.tripOrder || 0), 0);
  if (!dateFrom) return max + 1;
  // перелёты того же дня уже стоят раньше (их вносят по порядку: SVO→IST, потом
  // IST→TGD) — новая запись встаёт после них, но перед городом этого дня
  const i = list.findIndex(e => e.dateFrom && (e.dateFrom > dateFrom || (e.dateFrom === dateFrom && !isFlight(e))));
  if (i < 0) return max + 1;
  const next = list[i].tripOrder || 0;
  const prev = i > 0 ? list[i - 1].tripOrder || 0 : next - 1;
  return (prev + next) / 2;
}

// Подсказки по поездкам: прыжки между соседними остановками поездки (и от дома
// до первой, и от последней домой) длиннее minKm — скорее всего, перелёты.
// Остановки — города, точки маршрутов и концы уже внесённых перелётов (тогда
// прыжок, который уже внесён, становится коротким и не предлагается).
export function tripHops(entries, home, minKm = 600) {
  const byTrip = {};
  entries.forEach(e => {
    if (e && e.trip && e.status !== 'wishlist' && e.type !== 'country') (byTrip[e.trip] || (byTrip[e.trip] = [])).push(e);
  });
  const out = [];
  Object.entries(byTrip).forEach(([trip, list]) => {
    list.sort((a, b) => (a.tripOrder || 0) - (b.tripOrder || 0));
    const stops = [];
    list.forEach(e => {
      const base = { year: e.year, month: e.month || null, dateFrom: e.dateFrom || null, dateTo: endOf(e) };
      if (e.type === 'city' && isFinite(e.lat) && isFinite(e.lng)) stops.push({ ...base, ll: [e.lat, e.lng], name: e.name, countryKey: e.countryKey || null });
      else if (e.type === 'route' && Array.isArray(e.waypointCoords) && e.waypointCoords.length) {
        const n = e.waypointCoords.length;
        e.waypointCoords.forEach((c, i) => {
          if (!c) return;
          stops.push({
            ...base,
            // у точки маршрута своей даты нет: начало — у первой, конец — у последней
            dateFrom: i === 0 ? base.dateFrom : null,
            dateTo: i === n - 1 ? base.dateTo : null,
            ll: c,
            // прыжки внутри одной записи (между точками маршрута, концы перелёта) — не подсказки
            within: e,
            name: (e.waypointNames && e.waypointNames[i]) || '',
            countryKey: (e.waypointCountryKeys && e.waypointCountryKeys[i]) || null
          });
        });
      }
    });
    if (!stops.length) return;
    const homeStop = home && isFinite(home.lat) && isFinite(home.lng) ? { ll: [home.lat, home.lng], name: home.name || 'Дом', home: true } : null;
    const seq = homeStop ? [homeStop, ...stops, homeStop] : stops;
    for (let i = 1; i < seq.length; i++) {
      const a = seq[i - 1],
        b = seq[i];
      if (a.within && a.within === b.within) continue;
      const km = haversine(a.ll, b.ll);
      if (km < minKm) continue;
      // дата перелёта: день прибытия в следующую остановку; домой — день отъезда из последней
      const ref = b.home ? a : b;
      const dateFrom = b.home ? a.dateTo || null : b.dateFrom || null;
      out.push({
        trip,
        from: a.ll,
        to: b.ll,
        fromName: a.name,
        toName: b.name,
        km,
        dateFrom,
        year: dateFrom ? +dateFrom.slice(0, 4) : ref.year,
        month: dateFrom ? +dateFrom.slice(5, 7) : ref.month || null
      });
    }
  });
  return out;
}

// ---------- аэропорты найденного перелёта и пересадки ----------
// Первая точка «полёта» часто записана уже в воздухе, в стороне от аэропорта:
// вылет из Тивата становился «Дубровником». Поэтому аэропорт ищется так:
//   1) точка сегмента у самого аэропорта (до 15 км) — это он и есть (рулёжка,
//      посадка; в городе с несколькими аэропортами так и различаются SVO и VKO);
//   2) иначе — по последней стоянке перед вылетом (первой после посадки), если
//      она была за полсуток до вылета и недалеко (до 150 км) от точки сегмента:
//      отель в Которе → Тиват;
//   3) иначе — ближайший к точке сегмента, как раньше (до 50 км).
const AT_AIRPORT_KM = 15;
const STAY_MAX_H = 12;
const STAY_MAX_KM = 150;
function airportNear(airports, ll, maxKm) {
  return ll ? nearestAirport(airports, ll[0], ll[1], maxKm) : null;
}
function pickAirport(airports, segLL, stayLL) {
  const exact = airportNear(airports, segLL, AT_AIRPORT_KM);
  if (exact) return exact;
  if (stayLL && haversine(segLL, stayLL) <= STAY_MAX_KM) {
    const byStay = airportNear(airports, stayLL, 50);
    if (byStay) return byStay;
  }
  return airportNear(airports, segLL, 50);
}
// Прямой рейс на km летит примерно km / 800 ч плюс взлёт и посадка; если от
// начала до конца найденного «перелёта» прошло намного больше — скорее всего,
// между ними была пересадка, которую телефон не записал (выключен, авиарежим)
export function likelyTransit(f) {
  if (!f || !(f.km >= 1500) || !(f.t1 > f.t0)) return false;
  const h = (f.t1 - f.t0) / 3600000;
  const direct = f.km / 800 + 1;
  // у скачка между стоянками сверху ещё дорога в аэропорт и ожидание
  return h > direct + (f.how === 'speed' ? 6 : 3);
}
// found — перелёты (gtlFindFlights + flightJumps, после mergeFound); points —
// точки истории (gtlExtract). Возвращает [{ f, a, b, transit }]; a или b — null,
// если аэропорта рядом нет
export function placeFlights(found, points, airports) {
  const stays = (points || []).filter(p => p && p.visit && isFinite(p.lat)).sort((x, y) => x.t - y.t);
  const H = 3600000;
  const before = t => {
    let best = null;
    for (const p of stays) {
      if (p.t > t + H) break;
      if ((p.end || p.t) >= t - STAY_MAX_H * H) best = p;
    }
    return best ? [best.lat, best.lng] : null;
  };
  const after = t => {
    for (const p of stays) if (p.t >= t - H && p.t <= t + STAY_MAX_H * H) return [p.lat, p.lng];
    return null;
  };
  return (found || []).map(f => ({
    f,
    a: pickAirport(airports, f.from, before(f.t0)),
    b: pickAirport(airports, f.to, after(f.t1)),
    transit: likelyTransit(f)
  }));
}
