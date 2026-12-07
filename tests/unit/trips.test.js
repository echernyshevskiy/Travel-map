import { describe, it, expect } from 'vitest';
import { buildTripList, tripMetaLine, filterTrips, placesWord, tripYearsLabel } from '../../src/lib/trips.js';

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
    expect(t).toMatchObject({ years: '2022–2023', places: 3, countries: 2, planned: false, stampYear: '2023' });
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
