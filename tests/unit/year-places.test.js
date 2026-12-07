import { describe, it, expect } from 'vitest';
import { cityKeyer, firstYears, statsByYear, yearBars } from '../../src/lib/year-places.js';
import { getAllCityVisits, distinctCityKeys } from '../../src/lib/visits.js';
import { countWord } from '../../src/lib/format.js';

// выдуманные записи: дом — Россия, Москва
const HOME = { homeKey: 'Russia', homeCity: 'Москва' };
const country = (key, year, month, extra = {}) => ({ type: 'country', countryKey: key, name: key, year, month, status: 'visited', ...extra });
const city = (name, key, year, month, extra = {}) => ({ type: 'city', name, countryKey: key, year, month, status: 'visited', ...extra });
const route = (year, month, names, keys, extra = {}) => ({
  type: 'route',
  name: names.join(' — '),
  year,
  month,
  status: 'visited',
  waypointNames: names,
  waypointCountryKeys: keys,
  waypointCoords: names.map(() => [0, 0]),
  ...extra
});

function run(all, visible = all) {
  const allVisits = getAllCityVisits(all.filter(e => e.status !== 'wishlist'));
  const keyOf = cityKeyer(allVisits);
  const first = firstYears(all, allVisits, { ...HOME, keyOf });
  const shown = visible.filter(e => e.status !== 'wishlist');
  const stats = statsByYear(shown, getAllCityVisits(shown), { ...HOME, keyOf });
  return { first, stats, bars: kind => yearBars(stats.years, first[kind], kind) };
}

describe('страны по годам', () => {
  it('разные страны за год, а не записи; новые — впервые за всю историю', () => {
    const data = [
      country('Georgia', 2018, 5),
      city('Тбилиси', 'Georgia', 2018, 5),
      city('Батуми', 'Georgia', 2018, 6),
      country('Georgia', 2019, 7),
      country('Armenia', 2019, 7),
      country('Armenia', 2019, 8) // вторая поездка в тот же год — та же страна
    ];
    const { bars } = run(data);
    expect(bars('countries')).toEqual([
      { year: 2018, total: 1, fresh: 1 },
      { year: 2019, total: 2, fresh: 1 }
    ]);
  });

  it('дом — только в годы с местом в домашней стране и никогда не «новый»', () => {
    const data = [
      country('Turkey', 2015, 7), // только за границей — дома в 2015 нет
      city('Казань', 'Russia', 2016, 3),
      route(2017, 8, ['Сочи', 'Адлер'], ['Russia', 'Russia'], { activity: 'hiking' }),
      route(2018, 9, ['Москва', 'Стамбул'], ['Russia', 'Turkey'], { activity: 'flight', transport: 'flight' })
    ];
    const { bars } = run(data);
    expect(bars('countries')).toEqual([
      { year: 2015, total: 1, fresh: 1 },
      { year: 2016, total: 1, fresh: 0 },
      { year: 2017, total: 1, fresh: 0 }
    ]);
  });

  it('пустые годы между первым и последним — нулевые столбики', () => {
    const { bars } = run([country('Italy', 2010, 1), country('Spain', 2013, 2)]);
    expect(bars('countries').map(b => [b.year, b.total])).toEqual([
      [2010, 1],
      [2011, 0],
      [2012, 0],
      [2013, 1]
    ]);
  });

  it('фильтр меняет столбики, но не новизну', () => {
    const data = [country('Italy', 2010, 1), country('Italy', 2012, 6), country('France', 2012, 6, { purpose: 'work' })];
    // фильтр «2012»: Италия в 2012 — повторная, хотя в отобранном её 2010 нет
    const { bars } = run(
      data,
      data.filter(e => e.year === 2012)
    );
    expect(bars('countries')).toEqual([{ year: 2012, total: 2, fresh: 1 }]);
  });

  it('планы и записи без года не считаются', () => {
    const { bars } = run([country('Japan', 2020, 1, { status: 'wishlist' }), country('Peru', null, null), country('Chile', 2021, 2)]);
    expect(bars('countries')).toEqual([{ year: 2021, total: 1, fresh: 1 }]);
  });
});

describe('города по годам', () => {
  it('города из отметок и точек маршрутов, без домашнего; перелёт — не визит', () => {
    const data = [
      city('Тбилиси', 'Georgia', 2018, 5),
      route(2018, 5, ['Тбилиси', 'Мцхета', 'Москва'], ['Georgia', 'Georgia', 'Russia'], { activity: 'roadtrip' }),
      route(2019, 6, ['Москва', 'Рим'], ['Russia', 'Italy'], { activity: 'flight', transport: 'flight' }),
      city('Москва', 'Russia', 2019, 1),
      city('Тбилиси', 'Georgia', 2020, 4),
      city('Кутаиси', 'Georgia', 2020, 4)
    ];
    const { bars } = run(data);
    expect(bars('cities')).toEqual([
      { year: 2018, total: 2, fresh: 2 },
      { year: 2019, total: 0, fresh: 0 },
      { year: 2020, total: 2, fresh: 1 }
    ]);
  });

  it('одно название в разных странах — разные города, как в сводке', () => {
    const data = [city('Париж', 'France', 2015, 5), city('Париж', 'United States of America', 2016, 5), city('Париж', null, 2017, 5)];
    const all = getAllCityVisits(data);
    expect(distinctCityKeys(all).size).toBe(2);
    const { bars } = run(data);
    expect(bars('cities')).toEqual([
      { year: 2015, total: 1, fresh: 1 },
      { year: 2016, total: 1, fresh: 1 },
      { year: 2017, total: 1, fresh: 0 }
    ]);
  });

  it('без фильтров новые города за все годы дают «Посещено городов» без дома', () => {
    const data = [
      city('Рим', 'Italy', 2010, 1),
      city('Рим', 'Italy', 2011, 1),
      route(2011, 2, ['Флоренция', 'Пиза'], ['Italy', 'Italy']),
      city('Москва', 'Russia', 2012, 3)
    ];
    const { bars } = run(data);
    const fresh = bars('cities').reduce((s, b) => s + b.fresh, 0);
    expect(fresh).toBe(distinctCityKeys(getAllCityVisits(data)).size - 1);
  });
});

describe('сезонность в годах', () => {
  it('месяц — число лет с выездом, а не число записей', () => {
    const data = [
      country('Italy', 2010, 7),
      city('Рим', 'Italy', 2010, 7),
      city('Милан', 'Italy', 2010, 7),
      country('Spain', 2011, 7),
      country('Greece', 2012, 1),
      country('Peru', 2013, null), // без месяца — в годы с месяцем не входит
      country('Japan', 2014, 7, { status: 'wishlist' })
    ];
    const { stats } = run(data);
    const months = stats.months.map(s => s.size);
    expect(months[7]).toBe(2);
    expect(months[1]).toBe(1);
    expect(months[3]).toBe(0);
    expect(stats.monthYears).toBe(3);
  });

  it('нет месяцев — нечего считать', () => {
    const { stats } = run([country('Italy', 2010, null)]);
    expect(stats.months.every(s => s.size === 0)).toBe(true);
    expect(stats.monthYears).toBe(0);
  });
});

describe('подписи с единицами', () => {
  it('склонения: новые страны и города, «из N лет»', () => {
    expect([1, 2, 5, 21].map(n => countWord(n, 'newCountry'))).toEqual(['новая', 'новые', 'новых', 'новая']);
    expect([1, 2, 5, 11].map(n => countWord(n, 'newCity'))).toEqual(['новый', 'новых', 'новых', 'новых']);
    expect([1, 2, 12, 21].map(n => countWord(n, 'ofYears'))).toEqual(['года', 'лет', 'лет', 'года']);
  });
});
