import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { visitedCountryKeys, countVisitedCountries, entryLandKeys, countryAskFor, countryAccusative, countryKeyByName } from '../../src/lib/countries.js';

const country = (k, extra = {}) => ({ type: 'country', name: k, countryKey: k, year: 2024, status: 'visited', ...extra });
const city = (k, extra = {}) => ({ type: 'city', name: 'город', countryKey: k, year: 2024, status: 'visited', ...extra });
const route = (keys, extra = {}) => ({ type: 'route', name: 'r', waypointCountryKeys: keys, year: 2024, status: 'visited', ...extra });
const HOME = { homeKey: 'Russia' };

describe('visitedCountryKeys — одно определение «стран» (v3.16)', () => {
  it('считаются только записи-страны, города страну не засчитывают', () => {
    const list = [country('France'), city('Georgia'), city('Italy'), route(['Spain'])];
    expect([...visitedCountryKeys(list)]).toEqual(['France']);
  });
  it('планы не считаются, повторы — одна страна', () => {
    const list = [country('France'), country('France', { year: 2020 }), country('Japan', { status: 'wishlist' })];
    expect(countVisitedCountries(list)).toBe(1);
  });
  it('дом — в счёте, если есть хоть одна посещённая запись', () => {
    expect(countVisitedCountries([country('France')], HOME)).toBe(2);
    expect(countVisitedCountries([city('Georgia')], HOME)).toBe(1);
    expect(countVisitedCountries([], HOME)).toBe(0);
    expect(countVisitedCountries([country('Japan', { status: 'wishlist' })], HOME)).toBe(0);
  });
  it('запись-страна для дома не даёт двойного счёта', () => {
    expect(countVisitedCountries([country('Russia'), country('France')], HOME)).toBe(2);
  });
  it('«inHome» — дом только при месте в домашней стране', () => {
    const abroad = [country('Turkey'), city('Turkey')];
    expect(countVisitedCountries(abroad, { ...HOME, home: 'inHome' })).toBe(1);
    expect(countVisitedCountries([...abroad, city('Russia')], { ...HOME, home: 'inHome' })).toBe(2);
    expect(countVisitedCountries([route(['Russia', 'Russia'])], { ...HOME, home: 'inHome' })).toBe(1);
    // поездка только по дому — одна страна, а не ноль
    expect(countVisitedCountries([city('Russia'), city('Russia')], { ...HOME, home: 'inHome' })).toBe(1);
  });
  it('перелёт из дома дом не засчитывает', () => {
    const fl = route(['Russia', 'Turkey'], { activity: 'flight', airports: ['SVO', 'AYT'] });
    expect(entryLandKeys(fl)).toEqual([]);
    expect(countVisitedCountries([fl, country('Turkey')], { ...HOME, home: 'inHome' })).toBe(1);
  });
  it('«never» — без дома (печати)', () => {
    expect(countVisitedCountries([country('France'), city('Russia')], { ...HOME, home: 'never' })).toBe(1);
  });
});

describe('countryAskFor — что спросить при сохранении города', () => {
  it('страны нет совсем — новая', () => {
    expect(countryAskFor([city('Georgia')], 'Georgia', 2024)).toEqual({ mode: 'new' });
  });
  it('страна уже отмечена за этот год — не спрашиваем', () => {
    expect(countryAskFor([country('Georgia')], 'Georgia', 2024)).toBeNull();
  });
  it('отмечена за другие годы — добавить и за этот', () => {
    expect(countryAskFor([country('Georgia', { year: 2021 }), country('Georgia', { year: 2019 })], 'Georgia', 2024)).toEqual({
      mode: 'year',
      years: [2019, 2021]
    });
  });
  it('страна в планах — отметить посещённой', () => {
    expect(countryAskFor([country('Georgia', { status: 'wishlist', id: 'w1' })], 'Georgia', 2024)).toEqual({ mode: 'wishlist', id: 'w1' });
  });
  it('без страны — нечего спрашивать', () => {
    expect(countryAskFor([], null, 2024)).toBeNull();
  });
});

describe('countryAccusative — «отметить страну …»', () => {
  it('склоняет женский род, прилагательные и составные', () => {
    expect(countryAccusative('Грузия')).toBe('Грузию');
    expect(countryAccusative('Южная Корея')).toBe('Южную Корею');
    expect(countryAccusative('Босния и Герцеговина')).toBe('Боснию и Герцеговину');
    expect(countryAccusative('Шри-Ланка')).toBe('Шри-Ланку');
    expect(countryAccusative('Гвинея-Бисау')).toBe('Гвинею-Бисау');
    expect(countryAccusative('Папуа — Новая Гвинея')).toBe('Папуа — Новую Гвинею');
  });
  it('не трогает мужской род, несклоняемые, аббревиатуры и острова', () => {
    ['Египет', 'Перу', 'Никарагуа', 'Самоа', 'США', 'ОАЭ', 'Сьерра-Леоне', 'Буркина-Фасо', 'Соломоновы острова', 'Маршалловы Острова', 'Беларусь'].forEach(n =>
      expect(countryAccusative(n)).toBe(n)
    );
  });
  it('весь справочник: только ожидаемые окончания, длина почти та же', () => {
    const ru = JSON.parse(readFileSync(new URL('../../src/data/country_ru.json', import.meta.url), 'utf8'));
    Object.values(ru).forEach(n => {
      const a = countryAccusative(n);
      expect(a.length).toBe(n.length);
      if (a !== n) expect(a).toMatch(/(у|ю)($|[\s-])/);
    });
  });
});

describe('countryKeyByName — запись «Страна» без ключа (v3.26)', () => {
  const ru = { georgia: 'Грузия', france: 'Франция', 'french guiana': 'Французская Гвиана', belarus: 'Беларусь', 'côte d’ivoire': 'Кот-д’Ивуар' };
  it('точное совпадение по-русски или по-английски — ключ', () => {
    expect(countryKeyByName('Грузия', ru)).toBe('georgia');
    expect(countryKeyByName('  франция ', ru)).toBe('france');
    expect(countryKeyByName('Georgia', ru)).toBe('georgia');
  });
  it('«ё» и лишние пробелы не мешают', () => {
    const r2 = { x: 'Тёплая  страна' };
    expect(countryKeyByName('теплая страна', r2)).toBe('x');
  });
  it('нет точного совпадения — null, не угадываем', () => {
    expect(countryKeyByName('Франц', ru)).toBe(null);
    expect(countryKeyByName('Грузия 2019', ru)).toBe(null);
    expect(countryKeyByName('', ru)).toBe(null);
    expect(countryKeyByName(null, ru)).toBe(null);
    expect(countryKeyByName('Грузия', null)).toBe(null);
  });
  it('название подходит к двум странам — null', () => {
    expect(countryKeyByName('Конго', { 'congo-a': 'Конго', 'congo-b': 'конго' })).toBe(null);
  });
});
