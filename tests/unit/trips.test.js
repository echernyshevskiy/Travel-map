import { describe, it, expect } from 'vitest';
import {
  buildTripList,
  tripMetaLine,
  filterTrips,
  placesWord,
  tripYearsLabel,
  orderStopsByDate,
  tripHasOwnPrefix,
  orderTripEntries,
  canSwapStops,
  swappedTripOrder
} from '../../src/lib/trips.js';

const e = (trip, year, extra = {}) => ({ type: 'city', name: 'x', trip, year, status: 'visited', ...extra });
const countries = list => new Set(list.map(x => x.countryKey).filter(Boolean)).size;

describe('buildTripList — карточки «Поездок» (v3.19)', () => {
  it('от новых к старым, записи без поездки не считаются', () => {
    const list = buildTripList([e('Старая', 2019), e('Новая', 2024), e(null, 2025), e('Средняя', 2021)], {}, countries);
    expect(list.map(t => t.name)).toEqual(['Новая', 'Средняя', 'Старая']);
  });
  it('в одном году — по месяцу и дате', () => {
    const list = buildTripList(
      [e('Май', 2023, { month: 5 }), e('Август', 2023, { month: 8 }), e('Март', 2023, { dateFrom: '2023-03-02', dateTo: '2023-03-09' })],
      {},
      countries
    );
    expect(list.map(t => t.name)).toEqual(['Август', 'Май', 'Март']);
  });
  it('годы, места и страны', () => {
    const [t] = buildTripList(
      [e('Кавказ', 2022, { countryKey: 'Georgia' }), e('Кавказ', 2023, { countryKey: 'Armenia' }), e('Кавказ', 2023, { countryKey: 'Armenia' })],
      {},
      countries
    );
    expect(t).toMatchObject({ years: '2022–2023', places: 3, countries: 2, planned: false, stampYear: '2022' });
  });
  it('годы — по посещённым записям; поездка из одних планов помечена', () => {
    const list = buildTripList([e('А', 2022), e('А', 2027, { status: 'wishlist' }), e('План', 2028, { status: 'wishlist' })], {}, countries);
    expect(list.find(t => t.name === 'А').years).toBe('2022');
    expect(list.find(t => t.name === 'План')).toMatchObject({ years: '2028', planned: true, countries: 0 });
  });
  it('обложка — выбранная, если она среди фото поездки, иначе первое фото', () => {
    const entries = [e('А', 2022, { photos: ['https://x/1.jpg', 'https://x/2.jpg'] })];
    expect(buildTripList(entries, { А: { coverPhoto: 'https://x/2.jpg' } }, countries)[0].cover).toBe('https://x/2.jpg');
    expect(buildTripList(entries, { А: { coverPhoto: 'https://x/gone.jpg' } }, countries)[0].cover).toBe('https://x/1.jpg');
    expect(buildTripList([e('Б', 2022)], {}, countries)[0].cover).toBe(null);
  });
  it('пусто и мусор', () => {
    expect(buildTripList([], {}, countries)).toEqual([]);
    expect(buildTripList(null, null, null)).toEqual([]);
    expect(buildTripList([null, e('', 2020)], {}, countries)).toEqual([]);
  });
});

describe('подписи и поиск', () => {
  it('строка под названием', () => {
    expect(tripMetaLine({ years: '2023', places: 12, countries: 3 })).toBe('2023 · 12 мест · 3 страны');
    expect(tripMetaLine({ years: '2023', places: 1, countries: 0 })).toBe('2023 · 1 место');
    expect(tripMetaLine({ years: '2028', places: 2, countries: 0, planned: true })).toBe('2028 · 2 места · в планах');
    // год уже на оттиске — в строке не повторяется (v3.35); диапазон лет остаётся; год в названии — тоже
    expect(tripMetaLine({ name: 'Грузия', years: '2023', stampYear: '2023', places: 12, countries: 3 })).toBe('12 мест · 3 страны');
    expect(tripMetaLine({ name: 'Грузия', years: '2022–2023', stampYear: '2023', places: 3, countries: 0 })).toBe('2022–2023 · 3 места');
    expect(tripMetaLine({ name: 'Поход 2023', years: '2023', stampYear: '2022', places: 1, countries: 0 })).toBe('1 место');
  });
  it('склонение «мест»', () => {
    expect([1, 2, 5, 11, 21, 22].map(placesWord)).toEqual(['место', 'места', 'мест', 'мест', 'место', 'места']);
  });
  it('годы строкой', () => {
    expect(tripYearsLabel([2023, 2021, 2023])).toBe('2021–2023');
    expect(tripYearsLabel([])).toBe('');
  });
  it('поиск без регистра и «ё»', () => {
    const list = [{ name: 'Озёра Карелии' }, { name: 'Армения' }];
    expect(filterTrips(list, 'озера').map(t => t.name)).toEqual(['Озёра Карелии']);
    expect(filterTrips(list, '  ')).toBe(list);
    expect(filterTrips(list, 'xyz')).toEqual([]);
  });
});

describe('v3.43: порядок остановок и приставка «Поездка»', () => {
  const s = (id, tripOrder, extra = {}) => ({ id, tripOrder, year: 2023, ...extra });
  it('записи с датой идут по датам, без даты стоят на своём месте', () => {
    const list = [s('июль', 1, { month: 7 }), s('без', 2), s('май-9', 3, { month: 5, dateFrom: '2023-05-09' }), s('май-2', 4, { dateFrom: '2023-05-02' })];
    expect(orderStopsByDate(list).map(x => x.id)).toEqual(['май-2', 'без', 'май-9', 'июль']);
  });
  it('одна дата и без дат вовсе — порядок записи', () => {
    expect(orderStopsByDate([s('б', 2, { month: 5 }), s('а', 1, { month: 5 })]).map(x => x.id)).toEqual(['а', 'б']);
    expect(orderStopsByDate([s('б', 2), s('а', 1)]).map(x => x.id)).toEqual(['а', 'б']);
  });
  it('название, начинающееся с «Поездка», приставку не получает', () => {
    expect(tripHasOwnPrefix('Поездка 2007')).toBe(true);
    expect(tripHasOwnPrefix('Кавказ')).toBe(false);
  });
});

describe('один порядок остановок (v3.47)', () => {
  const stop = (name, tripOrder, extra = {}) => ({ type: 'city', name, tripOrder, year: 2023, ...extra });
  const late = stop('Позже', 1, { month: 7 });
  const free = stop('Без даты', 2);
  const early = stop('Раньше', 3, { month: 5 });
  const names = list => list.map(x => x.name);

  it('страны не сдвигают остальные остановки относительно страницы поездки', () => {
    const country = stop('Страна', 3, { type: 'country', month: 1 });
    const list = [late, free, country];
    expect(names(orderTripEntries(list).filter(x => x.type !== 'country'))).toEqual(names(orderStopsByDate([late, free])));
    expect(orderTripEntries(list)).toHaveLength(3);
  });
  it('стрелка работает без даты и при одной дате, при разных датах — нет', () => {
    expect(canSwapStops(late, early)).toBe(false);
    expect(canSwapStops(late, free)).toBe(true);
    expect(canSwapStops(late, { ...late, name: 'тот же месяц' })).toBe(true);
    expect(canSwapStops(late, undefined)).toBe(false);
    expect(swappedTripOrder([early, late], 0, 1)).toEqual([]);
  });
  it('после нажатия стрелки порядок на экране меняется ровно на этот шаг', () => {
    const shown = orderStopsByDate([late, free, early]);
    expect(names(shown)).toEqual(['Раньше', 'Без даты', 'Позже']);
    const moved = swappedTripOrder(shown, 1, -1).map(([x, tripOrder]) => ({ ...x, tripOrder }));
    expect(names(orderStopsByDate(moved))).toEqual(['Без даты', 'Раньше', 'Позже']);
    expect(early.tripOrder).toBe(3); // сами записи функция не меняет
  });
});
