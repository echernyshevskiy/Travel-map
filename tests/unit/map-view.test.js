import { describe, it, expect } from 'vitest';
import { createMapViewTally, mapViewParts, routeStopsNote } from '../../src/lib/map-view.js';
import { visitedCountryKeys, placeCountryKeys } from '../../src/lib/countries.js';
import { getAllCityVisits, distinctCityKeys } from '../../src/lib/visits.js';
import { quizGapNote } from '../../src/lib/count-notes.js';

const HOME = 'Russia';
const country = (k, extra = {}) => ({ type: 'country', name: k, countryKey: k, year: 2020, status: 'visited', ...extra });
const city = (name, k, extra = {}) => ({ type: 'city', name, countryKey: k, year: 2020, status: 'visited', ...extra });
const route = (names, keys, extra = {}) => ({
  type: 'route',
  name: 'r',
  waypointNames: names,
  waypointCountryKeys: keys,
  year: 2020,
  status: 'visited',
  ...extra
});

const tallyOf = list => {
  const t = createMapViewTally(HOME);
  list.forEach(e => t.add(e));
  return t;
};

describe('createMapViewTally — что на карте сейчас (v3.24)', () => {
  it('страны — записи-страны и дом, как в шапке; города — с остановками маршрутов', () => {
    const list = [
      country('France'),
      city('Париж', 'France'),
      city('Тбилиси', 'Georgia'),
      route(['Казань', 'Самара'], ['Russia', 'Russia']),
      country('Japan', { status: 'wishlist' })
    ];
    const t = tallyOf(list);
    // Франция и дом; Грузия — только город, страну не засчитывает
    expect(t.countries('any')).toBe(2);
    expect(t.cities()).toBe(4);
    expect(t.visited()).toBe(4);
  });
  it('дом: «any» — при любой видимой записи, «inHome» — только при месте в домашней стране', () => {
    const abroad = tallyOf([country('France'), city('Париж', 'France')]);
    expect(abroad.countries('any')).toBe(2);
    expect(abroad.countries('inHome')).toBe(1);
    const home = tallyOf([city('Казань', 'Russia')]);
    expect(home.countries('inHome')).toBe(1);
    // перелёт из дома — не место в домашней стране
    const flight = tallyOf([route(['Москва', 'Париж'], ['Russia', 'France'], { activity: 'flight' })]);
    expect(flight.countries('inHome')).toBe(0);
    expect(flight.cities()).toBe(0);
  });
  it('дом своей записью «Страна» не считается дважды', () => {
    expect(tallyOf([country('Russia'), country('France')]).countries('any')).toBe(2);
  });
  it('один город в двух странах — два города, как в distinctCityKeys', () => {
    const t = tallyOf([city('Париж', 'France'), city('Париж', null)]);
    expect(t.cities()).toBe(1);
    t.add(city('Париж', 'USA'));
    expect(t.cities()).toBe(2);
    t.add(city(' париж ', 'France'));
    expect(t.cities()).toBe(2);
  });
  it('пусто и после clear — ноль; без дома — ноль стран без записей-стран', () => {
    const t = tallyOf([country('France'), city('Рим', 'Italy')]);
    t.clear();
    expect([t.countries('any'), t.cities(), t.visited()]).toEqual([0, 0, 0]);
    const noHome = createMapViewTally(null);
    noHome.add(city('Рим', 'Italy'));
    expect(noHome.countries('any')).toBe(0);
  });
  it('на случайных наборах сходится с общими счётчиками при добавлении по одной записи', () => {
    let s = 11;
    const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
    const pick = a => a[Math.floor(rnd() * a.length)];
    const keys = ['Russia', 'France', 'Georgia', 'Italy', 'USA', null];
    const names = ['Париж', 'Рим', 'Тбилиси', 'Казань', 'Батуми', 'Нью-Йорк', ''];
    for (let run = 0; run < 40; run++) {
      const list = [];
      for (let i = 0; i < 30; i++) {
        const kind = rnd();
        const status = rnd() < 0.15 ? 'wishlist' : 'visited';
        if (kind < 0.3) list.push(country(pick(keys.filter(Boolean)), { status }));
        else if (kind < 0.7) list.push(city(pick(names), pick(keys), { status }));
        else {
          const n = 1 + Math.floor(rnd() * 3);
          list.push(
            route(
              Array.from({ length: n }, () => pick(names)),
              Array.from({ length: n }, () => pick(keys)),
              { status, activity: rnd() < 0.2 ? 'flight' : 'hiking' }
            )
          );
        }
      }
      const t = createMapViewTally(HOME);
      list.forEach((e, i) => {
        t.add(e);
        const seen = list.slice(0, i + 1);
        const visited = seen.filter(x => x.status !== 'wishlist');
        expect(t.countries('any')).toBe(visitedCountryKeys(seen, { homeKey: HOME }).size);
        expect(t.countries('inHome')).toBe(visitedCountryKeys(seen, { homeKey: HOME, home: 'inHome' }).size);
        expect(t.cities()).toBe(distinctCityKeys(getAllCityVisits(visited)).size);
      });
    }
  });
});

describe('mapViewParts — сводка на карте', () => {
  const totals = { countries: 46, cities: 324 };
  it('видно всё — общие числа и доля стран мира, без «из»', () => {
    const parts = mapViewParts({ all: true, countries: 46, cities: 324 }, totals, 200);
    expect(parts.map(p => `${p.n} ${p.word}${p.of ? ' ' + p.of : ''}`)).toEqual(['46 стран', '324 города', '23% стран мира']);
  });
  it('часть — что на карте, с тихим «из» общего, без доли мира', () => {
    const parts = mapViewParts({ all: false, countries: 22, cities: 101 }, totals, 200);
    expect(parts.map(p => `${p.n} ${p.word} ${p.of}`)).toEqual(['22 страны из 46', '101 город из 324']);
  });
  it('ноль на карте — честный ноль, а не пропуск', () => {
    const parts = mapViewParts({ all: false, countries: 0, cities: 0 }, totals, 200);
    expect(parts.map(p => `${p.n} ${p.word} ${p.of}`)).toEqual(['0 стран из 46', '0 городов из 324']);
  });
  it('нет посещённого — пусто', () => {
    expect(mapViewParts({ all: true, countries: 0, cities: 0 }, { countries: 0, cities: 0 }, 200)).toEqual([]);
  });
});

describe('placeCountryKeys — страны мест поездки (v3.24)', () => {
  it('записи-страны, города и точки маршрутов; без пересадок перелётов и без планов', () => {
    const trip = [
      country('France'),
      city('Рим', 'Italy'),
      city('Ницца', 'France'),
      route(['Женева', 'Шамони'], ['Switzerland', 'France']),
      route(['Доха', 'Париж'], ['Qatar', 'France'], { activity: 'flight' }),
      city('Барселона', 'Spain', { status: 'wishlist' })
    ];
    expect([...placeCountryKeys(trip)]).toEqual(['France', 'Italy', 'Switzerland']);
  });
  it('тот, кто отмечает одни города, видит страны своих городов', () => {
    const trip = [city('Тбилиси', 'Georgia'), city('Ереван', 'Armenia'), city('Баку', 'Azerbaijan')];
    expect(placeCountryKeys(trip).size).toBe(3);
    // общее правило «стран» для архива прежнее — только записи-страны и дом
    expect(visitedCountryKeys(trip, { homeKey: HOME, home: 'inHome' }).size).toBe(0);
  });
  it('withPlans — поездка, где одни планы', () => {
    const plan = [city('Рим', 'Italy', { status: 'wishlist' })];
    expect(placeCountryKeys(plan).size).toBe(0);
    expect([...placeCountryKeys(plan, { withPlans: true })]).toEqual(['Italy']);
  });
});

describe('quizGapNote — почему в «Где я был» меньше стран', () => {
  it('нет расхождения — пусто', () => {
    expect(quizGapNote({ total: 5, inQuiz: 5, missing: [] })).toBe('');
  });
  it('страны группируются по причине', () => {
    const note = quizGapNote({
      total: 46,
      inQuiz: 43,
      missing: [
        { name: 'Косово', reason: 'excluded' },
        { name: 'Тайвань', reason: 'excluded' },
        { name: 'Монако', reason: 'capital-in-name' }
      ]
    });
    expect(note).toBe(
      'Из 46 ваших стран здесь 43: Косово, Тайвань — территории и частично признанные в квиз не входят; Монако — столица звучит как сама страна.'
    );
  });
  it('в версии для друзей — страны автора', () => {
    expect(quizGapNote({ total: 3, inQuiz: 2, missing: [{ name: 'Косово', reason: 'excluded' }], whose: 'автора' })).toMatch(/^Из 3 стран автора здесь 2:/);
  });
});

describe('города только из остановок маршрутов (v3.40)', () => {
  it('город со своей отметкой и остановкой — не «только остановка»', () => {
    const t = tallyOf([city('Казань', 'Russia'), route(['Казань', 'Самара', 'Пенза'], ['Russia', 'Russia', 'Russia'])]);
    expect(t.cities()).toBe(3);
    expect(t.stopsOnly()).toBe(2);
    t.clear();
    expect(t.stopsOnly()).toBe(0);
  });
  it('подпись склоняется; без таких городов её нет', () => {
    expect(routeStopsNote(0)).toBe('');
    expect(routeStopsNote(1)).toBe('из них 1 — только остановка маршрута');
    expect(routeStopsNote(21)).toBe('из них 21 — только остановка маршрута');
    expect(routeStopsNote(11)).toBe('из них 11 — только остановки маршрутов');
    expect(routeStopsNote(94)).toBe('из них 94 — только остановки маршрутов');
  });
});
