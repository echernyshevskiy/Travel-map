import { describe, it, expect } from 'vitest';
import {
  gtlFindFlights,
  flightJumps,
  mergeFound,
  nearestAirport,
  parseFlightText,
  sameFlight,
  tripRanges,
  pickTrip,
  nearestTrip,
  overlapTrip,
  tripOrderFor,
  tripHops,
  localDateOf,
  placeFlights,
  likelyTransit
} from '../../src/lib/flight-find.js';
import { gtlExtract } from '../../src/lib/timeline-parse.js';

// данные синтетические: аэропорты и время — для примера
const SVO = [55.97, 37.41],
  LED = [59.8, 30.26],
  KZN = [55.6, 49.28],
  IST = [41.26, 28.74];
const ll = ([a, b]) => `${a}°, ${b}°`;

describe('gtlFindFlights — сегменты «полёт» во всех трёх выгрузках', () => {
  it('Android (Timeline.json): тип FLYING, дата — местная по смещению', () => {
    const obj = {
      semanticSegments: [
        {
          startTime: '2024-05-10T23:40:00.000+03:00',
          endTime: '2024-05-11T01:00:00.000+03:00',
          activity: { start: { latLng: ll(SVO) }, end: { latLng: ll(LED) }, topCandidate: { type: 'FLYING', probability: 0.9 } }
        },
        {
          startTime: '2024-05-12T10:00:00.000+03:00',
          endTime: '2024-05-12T11:00:00.000+03:00',
          activity: { start: { latLng: ll(LED) }, end: { latLng: '59.9°, 30.3°' }, topCandidate: { type: 'IN_PASSENGER_VEHICLE' } }
        }
      ]
    };
    const f = gtlFindFlights(obj);
    expect(f).toHaveLength(1);
    expect(f[0].how).toBe('type');
    // в UTC это уже 10 мая, но вылет — поздно вечером 10-го по Москве
    expect(f[0].date).toBe('2024-05-10');
    expect(f[0].km).toBeGreaterThan(580);
  });
  it('iPhone (location-history.json): тип flying строчными, координаты geo:', () => {
    const obj = [
      {
        startTime: '2024-06-01T08:00:00.000+03:00',
        endTime: '2024-06-01T09:30:00.000+03:00',
        activity: { start: `geo:${SVO}`, end: `geo:${KZN}`, topCandidate: { type: 'flying', probability: '0.8' } }
      }
    ];
    const f = gtlFindFlights(obj);
    expect(f).toHaveLength(1);
    expect(f[0].to[1]).toBeCloseTo(49.28, 2);
  });
  it('старый Takeout: activityType FLYING; время в UTC — дата по долготе', () => {
    const obj = {
      timelineObjects: [
        {
          activitySegment: {
            startLocation: { latitudeE7: 559700000, longitudeE7: 374100000 },
            endLocation: { latitudeE7: 412600000, longitudeE7: 287400000 },
            duration: { startTimestamp: '2023-03-01T22:30:00Z', endTimestamp: '2023-03-02T01:30:00Z' },
            activityType: 'FLYING'
          }
        },
        {
          placeVisit: {
            location: { latitudeE7: 412600000, longitudeE7: 287400000 },
            duration: { startTimestamp: '2023-03-02T02:00:00Z', endTimestamp: '2023-03-05T02:00:00Z' }
          }
        }
      ]
    };
    const f = gtlFindFlights(obj);
    expect(f).toHaveLength(1);
    // 22:30 UTC — уже 2 марта по Москве (долгота 37° ≈ +2 ч по поясу «по долготе»)
    expect(f[0].date).toBe('2023-03-02');
  });
  it('быстрый сегмент без отметки «полёт» — по скорости; поезд — нет', () => {
    const fast = {
      startTime: '2024-01-01T10:00:00+03:00',
      endTime: '2024-01-01T13:00:00+03:00',
      activity: { start: { latLng: ll(SVO) }, end: { latLng: ll(IST) }, topCandidate: { type: 'UNKNOWN_ACTIVITY_TYPE' } }
    };
    const train = {
      startTime: '2024-01-05T10:00:00+03:00',
      endTime: '2024-01-05T14:00:00+03:00',
      activity: { start: { latLng: ll(SVO) }, end: { latLng: ll(LED) }, topCandidate: { type: 'IN_TRAIN' } }
    };
    const f = gtlFindFlights({ semanticSegments: [fast, train] });
    expect(f.map(x => x.how)).toEqual(['speed']);
  });
});

describe('flightJumps и mergeFound', () => {
  const t = s => Date.parse(s);
  it('скачок между стоянками быстрее 300 км/ч — перелёт, даже без сегмента', () => {
    const pts = [
      { lat: SVO[0], lng: SVO[1], t: t('2024-02-01T06:00:00Z'), end: t('2024-02-01T07:00:00Z'), visit: true },
      { lat: IST[0], lng: IST[1], t: t('2024-02-01T11:30:00Z'), end: t('2024-02-03T07:00:00Z'), visit: true },
      // Стамбул → Москва поездом за двое суток — не перелёт
      { lat: SVO[0], lng: SVO[1], t: t('2024-02-05T07:00:00Z'), visit: true }
    ];
    const j = flightJumps(pts);
    expect(j).toHaveLength(1);
    expect(j[0].date).toBe('2024-02-01');
  });
  it('порог скорости: дальний рейс «от двери до двери» ~290 км/ч — перелёт, Сапсан — нет', () => {
    const at = (p, h, end) => ({
      lat: p[0],
      lng: p[1],
      t: Date.UTC(2024, 0, 1) + h * 3600000,
      end: end != null ? Date.UTC(2024, 0, 1) + end * 3600000 : undefined,
      visit: true
    });
    expect(flightJumps([at(IST, 0, 1), at(SVO, 7)])).toHaveLength(1); // 1750 км за 6 ч
    expect(flightJumps([at(SVO, 0, 1), at(LED, 4)])).toHaveLength(0); // 630 км за 3 ч
  });
  it('сегмент и скачок про один рейс — одна строка', () => {
    const seg = { from: SVO, to: IST, t0: 1000, t1: 1000 + 3 * 3600000, km: 1750, date: '2024-02-01', how: 'type' };
    const jump = { from: [55.75, 37.62], to: [41.0, 28.97], t0: 1000 - 3600000, t1: 1000 + 4 * 3600000, km: 1760, date: '2024-02-01', how: 'speed' };
    expect(mergeFound([jump, seg])).toEqual([seg]);
  });
});

describe('nearestAirport', () => {
  const ap = [
    { code: 'SVO', lat: 55.97, lng: 37.41, rank: 0 },
    { code: 'ZIA', lat: 55.55, lng: 38.15, rank: 1 },
    { code: 'XXS', lat: 55.9, lng: 37.5, rank: 2 }
  ];
  it('крупный аэропорт предпочтительнее малого чуть ближе; дальше предела — ничего', () => {
    expect(nearestAirport(ap, 55.92, 37.47).code).toBe('SVO');
    expect(nearestAirport(ap, 55.56, 38.14).code).toBe('ZIA');
    expect(nearestAirport(ap, 60, 30)).toBeNull();
  });
});

describe('parseFlightText — быстрый ввод', () => {
  const known = new Set(['SVO', 'TGD', 'IST', 'LED', 'VKO', 'KZN']);
  const parse = s => parseFlightText(s, c => known.has(c));
  it('дата, коды, номер рейса', () => {
    const { legs, errors } = parse('2026-09-12 SVO TGD SU 1234');
    expect(errors).toEqual([]);
    expect(legs).toEqual([{ from: 'SVO', to: 'TGD', dateFrom: '2026-09-12', year: 2026, month: 9, flightNo: 'SU 1234', line: 1 }]);
  });
  it('пересадка через дефис, дата по-русски; туда и обратно в одной строке', () => {
    const { legs } = parse('12.09.2026 svo-ist-tgd\n2026-09-12 SVO TGD 2026-09-20 SVO S71055');
    expect(legs.map(l => `${l.dateFrom} ${l.from}-${l.to}${l.flightNo ? ' ' + l.flightNo : ''}`)).toEqual([
      '2026-09-12 SVO-IST',
      '2026-09-12 IST-TGD',
      '2026-09-12 SVO-TGD',
      '2026-09-20 TGD-SVO S7 1055'
    ]);
  });
  it('только месяц или год; номер рейса, похожий на год, — не дата', () => {
    const { legs } = parse('2019-05 SVO LED\n2018 LED SVO SU 2017');
    expect(legs[0]).toMatchObject({ year: 2019, month: 5 });
    expect(legs[0].dateFrom).toBeUndefined();
    expect(legs[1]).toMatchObject({ year: 2018, flightNo: 'SU 2017' });
    expect(legs[1].month).toBeUndefined();
  });
  it('ошибки: нет даты, неизвестный код, непонятная строка, неверная дата', () => {
    const { legs, errors } = parse('SVO LED\n2026-01-01 SVO QQQ LED\nпривет\n2026-02-30 SVO LED');
    expect(legs.map(l => l.from + l.to)).toEqual(['SVOLED']);
    expect(errors.map(e => e.line)).toEqual([1, 2, 3, 4]);
    expect(errors[0].msg).toMatch(/нет даты/);
    expect(errors[1].msg).toMatch(/QQQ/);
  });
});

describe('sameFlight — повторы', () => {
  const f = (dateFrom, year, month, from = 'Москва|Russia', to = 'Казань|Russia') => ({ fromCity: from, toCity: to, dateFrom, year, month });
  it('та же пара городов и дата ± 1 день', () => {
    expect(sameFlight(f('2026-05-01', 2026, 5), f('2026-05-02', 2026, 5))).toBe(true);
    expect(sameFlight(f('2026-05-01', 2026, 5), f('2026-05-03', 2026, 5))).toBe(false);
    // обратный рейс — другой перелёт
    expect(sameFlight(f('2026-05-01', 2026, 5), f('2026-05-01', 2026, 5, 'Казань|Russia', 'Москва|Russia'))).toBe(false);
  });
  it('без точной даты — тот же месяц (или год)', () => {
    expect(sameFlight(f(null, 2026, 5), f('2026-05-20', 2026, 5))).toBe(true);
    expect(sameFlight(f(null, 2026, 5), f(null, 2026, 6))).toBe(false);
    expect(sameFlight(f(null, 2026, null), f(null, 2026, 6))).toBe(true);
  });
});

describe('поездки: даты, выбор поездки, место в поездке', () => {
  const entries = [
    { id: 'a', type: 'city', trip: 'Казань', year: 2026, month: 5, dateFrom: '2026-05-01', dateTo: '2026-05-04', tripOrder: 1 },
    { id: 'b', type: 'city', trip: 'Алтай', year: 2026, month: 6, dateFrom: '2026-06-30', tripOrder: 1 },
    { id: 'c', type: 'route', trip: 'Алтай', year: 2026, month: 7, dateFrom: '2026-07-02', trackDays: 8, tripOrder: 2 },
    { id: 'd', type: 'city', trip: 'Старое', year: 2015, month: 8, tripOrder: 1 },
    { id: 'w', type: 'city', trip: 'Мечта', status: 'wishlist', year: 2030, dateFrom: '2030-01-01' }
  ];
  const r = tripRanges(entries);
  it('даты поездки — с первого начала по последний конец (и многодневный трек)', () => {
    expect(r['Алтай']).toMatchObject({ from: '2026-06-30', to: '2026-07-09' });
    expect(r['Мечта']).toBeUndefined();
  });
  it('перелёт — в поездку, в чьи даты попадает (± 2 дня); без даты — по месяцу', () => {
    expect(pickTrip(r, { dateFrom: '2026-05-04' })).toBe('Казань');
    expect(pickTrip(r, { dateFrom: '2026-07-11' })).toBe('Алтай');
    expect(pickTrip(r, { dateFrom: '2026-07-20' })).toBeNull();
    expect(pickTrip(r, { year: 2015, month: 8 })).toBe('Старое');
    expect(pickTrip(r, { year: 2015, month: 9 })).toBeNull();
    // точная дата у перелёта, а у поездки — только месяц
    expect(pickTrip(r, { dateFrom: '2015-08-20', year: 2015, month: 8 })).toBe('Старое');
    // месяц поездки с датами — только по датам
    expect(pickTrip(r, { dateFrom: '2026-05-20', year: 2026, month: 5 })).toBeNull();
  });
  it('nearestTrip: насколько далеко от поездки и как найдено; дальше предела — нет', () => {
    expect(nearestTrip(r, { dateFrom: '2026-06-30' })).toEqual({ trip: 'Алтай', off: 0, by: 'dates' });
    expect(nearestTrip(r, { dateFrom: '2026-06-25' }, 7)).toEqual({ trip: 'Алтай', off: -5, by: 'dates' });
    expect(nearestTrip(r, { dateFrom: '2026-06-25' }, 2)).toBeNull();
    expect(nearestTrip(r, { dateFrom: '2026-07-12' }, 7)).toEqual({ trip: 'Алтай', off: 3, by: 'dates' });
    expect(nearestTrip(r, { dateFrom: '2015-08-03', year: 2015, month: 8 })).toEqual({ trip: 'Старое', off: 0, by: 'month' });
  });
  it('overlapTrip: поездка из истории попадает в уже внесённую по пересечению дат', () => {
    expect(overlapTrip(r, '2026-06-29', '2026-07-05')).toBe('Алтай');
    // приехали на следующий день после конца — ещё та же
    expect(overlapTrip(r, '2026-07-10', '2026-07-12')).toBe('Алтай');
    expect(overlapTrip(r, '2026-07-11', '2026-07-12')).toBeNull();
    // поездка без точных дат — по месяцу
    expect(overlapTrip(r, '2015-08-10', '2015-08-12')).toBe('Старое');
    expect(overlapTrip(r, 'плохо', null)).toBeNull();
  });
  it('overlapTrip: только соприкасаются даты — та же поездка, лишь если места рядом', () => {
    const tr = tripRanges([
      { type: 'city', trip: 'Черногория', lat: 42.43, lng: 19.26, year: 2026, month: 10, dateFrom: '2026-10-05', dateTo: '2026-10-15' },
      { type: 'city', trip: 'Без дат', lat: 42.43, lng: 19.26, year: 2025, month: 10 }
    ]);
    const dacha = [[55.93, 36.9]];
    const kotor = [[42.42, 18.77]];
    // вернулись 15-го, на дачу 16-го — не Черногория
    expect(overlapTrip(tr, '2026-10-16', '2026-10-18', dacha)).toBeNull();
    expect(overlapTrip(tr, '2026-10-16', '2026-10-18', kotor)).toBe('Черногория');
    // общий полный день — та же поездка, где бы ни были места
    expect(overlapTrip(tr, '2026-10-14', '2026-10-18', dacha)).toBe('Черногория');
    // только месяц — тоже лишь рядом
    expect(overlapTrip(tr, '2025-10-10', '2025-10-12', dacha)).toBeNull();
    expect(overlapTrip(tr, '2025-10-10', '2025-10-12', kotor)).toBe('Без дат');
  });
  it('место в поездке: перед первой остановкой, что начинается в этот день или позже', () => {
    const alt = entries.filter(e => e.trip === 'Алтай');
    expect(tripOrderFor(alt, '2026-06-30')).toBe(0.5);
    expect(tripOrderFor(alt, '2026-07-01')).toBe(1.5);
    expect(tripOrderFor(alt, '2026-07-12')).toBe(3);
    expect(tripOrderFor(alt, null)).toBe(3);
    // стыковка в один день: второй перелёт — после первого, но перед городом этого дня
    const withFlight = [...alt, { type: 'route', activity: 'flight', trip: 'Алтай', dateFrom: '2026-06-30', tripOrder: 0.5 }];
    expect(tripOrderFor(withFlight, '2026-06-30')).toBe(0.75);
  });
});

describe('tripHops — подсказки по поездкам', () => {
  const home = { name: 'Москва', lat: 55.75, lng: 37.62 };
  it('от дома до первой остановки, между далёкими остановками и домой', () => {
    const entries = [
      { type: 'city', trip: 'Япония', name: 'Осака', lat: 34.69, lng: 135.5, year: 2025, month: 4, dateFrom: '2025-04-12', dateTo: '2025-04-15', tripOrder: 1 },
      { type: 'city', trip: 'Япония', name: 'Киото', lat: 35.01, lng: 135.77, year: 2025, month: 4, dateFrom: '2025-04-15', tripOrder: 2 },
      { type: 'city', trip: 'Япония', name: 'Токио', lat: 35.68, lng: 139.69, year: 2025, month: 4, dateFrom: '2025-04-18', dateTo: '2025-04-25', tripOrder: 3 }
    ];
    const h = tripHops(entries, home);
    expect(h.map(x => `${x.fromName}→${x.toName} ${x.dateFrom}`)).toEqual(['Москва→Осака 2025-04-12', 'Токио→Москва 2025-04-25']);
  });
  it('внесённый перелёт — тоже остановка: этот прыжок больше не предлагается, обратный — да', () => {
    const entries = [
      {
        type: 'route',
        activity: 'flight',
        trip: 'Казань',
        year: 2026,
        month: 5,
        dateFrom: '2026-05-01',
        waypointNames: ['Москва', 'Казань'],
        waypointCoords: [SVO, KZN],
        tripOrder: 1
      },
      { type: 'city', trip: 'Казань', name: 'Казань', lat: 55.79, lng: 49.12, year: 2026, month: 5, tripOrder: 2 }
    ];
    expect(tripHops(entries, home).map(x => `${x.fromName}→${x.toName}`)).toEqual(['Казань→Москва']);
  });
});

describe('localDateOf', () => {
  it('смещение в строке главнее долготы', () => {
    expect(localDateOf('2024-05-10T23:40:00+03:00', Date.parse('2024-05-10T20:40:00Z'), 37)).toBe('2024-05-10');
    expect(localDateOf('2024-05-10T20:40:00Z', Date.parse('2024-05-10T20:40:00Z'), 140)).toBe('2024-05-11');
  });
});

it('gtlExtract не меняется: сегменты-перелёты дают точки как раньше', () => {
  const obj = {
    semanticSegments: [
      {
        startTime: '2024-05-10T10:00:00+03:00',
        endTime: '2024-05-10T12:00:00+03:00',
        activity: { start: { latLng: ll(SVO) }, end: { latLng: ll(LED) }, topCandidate: { type: 'FLYING' } }
      }
    ]
  };
  expect(gtlExtract(obj)).toHaveLength(2);
});

describe('placeFlights — аэропорты с поправкой на стоянки; пересадки', () => {
  // синтетика: два близких аэропорта (как Тиват и Дубровник), Москва, Кейптаун
  const ap = [
    { code: 'TIV', lat: 42.4, lng: 18.72, rank: 1 },
    { code: 'DBV', lat: 42.56, lng: 18.27, rank: 1 },
    { code: 'BEG', lat: 44.82, lng: 20.31, rank: 0 },
    { code: 'SVO', lat: 55.97, lng: 37.41, rank: 0 },
    { code: 'VKO', lat: 55.6, lng: 37.27, rank: 0 },
    { code: 'CPT', lat: -33.97, lng: 18.6, rank: 0 }
  ];
  const H = 3600000,
    T = Date.UTC(2025, 5, 12, 8);
  const stay = (lat, lng, t, end) => ({ lat, lng, t, end, visit: true });
  it('первая точка в воздухе между Тиватом и Дубровником — по отелю в Которе выбирается Тиват', () => {
    const f = { from: [42.5, 18.45], to: [44.82, 20.31], t0: T, t1: T + 1.2 * H, km: 280, how: 'type' };
    const pts = [stay(42.42, 18.77, T - 20 * H, T - 2 * H), stay(44.81, 20.46, T + 2 * H, T + 30 * H)];
    const [r] = placeFlights([f], pts, ap);
    expect(r.a.code).toBe('TIV');
    expect(r.b.code).toBe('BEG');
    // без стоянок — ближайший к точке, как раньше
    expect(placeFlights([f], [], ap)[0].a.code).toBe('DBV');
  });
  it('точка у самого аэропорта главнее стоянки: дома в Москве, а вылет из SVO', () => {
    const f = { from: [55.96, 37.42], to: [42.4, 18.72], t0: T, t1: T + 3.5 * H, km: 2000, how: 'type' };
    const pts = [stay(55.62, 37.3, T - 6 * H, T - 3 * H)];
    expect(placeFlights([f], pts, ap)[0].a.code).toBe('SVO');
  });
  it('стоянка давно (больше полусуток) или далеко — не учитывается', () => {
    const f = { from: [42.5, 18.45], to: [44.82, 20.31], t0: T, t1: T + H, km: 280, how: 'type' };
    expect(placeFlights([f], [stay(42.42, 18.77, T - 40 * H, T - 20 * H)], ap)[0].a.code).toBe('DBV');
    expect(placeFlights([f], [stay(48.85, 2.35, T - 5 * H, T - 2 * H)], ap)[0].a.code).toBe('DBV');
  });
  it('пересадка: Москва — Кейптаун за 20 часов при прямом ~13 ч', () => {
    expect(likelyTransit({ km: 10100, t0: T, t1: T + 20 * H, how: 'type' })).toBe(true);
    expect(likelyTransit({ km: 10100, t0: T, t1: T + 13.5 * H, how: 'type' })).toBe(false);
    // скачок между стоянками: дорога в аэропорт и ожидание — допуск больше
    expect(likelyTransit({ km: 2000, t0: T, t1: T + 8 * H, how: 'speed' })).toBe(false);
    expect(likelyTransit({ km: 2000, t0: T, t1: T + 12 * H, how: 'speed' })).toBe(true);
    // короткие перелёты не проверяются
    expect(likelyTransit({ km: 600, t0: T, t1: T + 10 * H, how: 'type' })).toBe(false);
  });
});
