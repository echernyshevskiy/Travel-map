import { describe, it, expect } from 'vitest';
import {
  badgeCount,
  escapeHtml,
  safeUrl,
  normSearch,
  formatPace,
  parseRaceTime,
  formatRaceTime,
  fmtDelta,
  daysWord,
  pluralVisits,
  recordsWord,
  presentOptions,
  monthsWord,
  cleanPlaceName,
  looksLikeAdminArea,
  parseIsoDate,
  formatDateRange,
  daysInclusive,
  dateSpan,
  localDateAt
} from '../../src/lib/format.js';

describe('escapeHtml и safeUrl', () => {
  it('экранирует все пять опасных символов', () => {
    expect(escapeHtml(`<img src=x onerror="a('b')">&`)).toBe('&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
    expect(escapeHtml(null)).toBe('');
  });
  it('ссылки без схемы получают https://, опасные схемы отбрасываются', () => {
    expect(safeUrl('maps.google.com/x')).toBe('https://maps.google.com/x');
    expect(safeUrl(' https://instagram.com/p/1 ')).toBe('https://instagram.com/p/1');
    expect(safeUrl('mailto:a@b.c')).toBe('mailto:a@b.c');
    expect(safeUrl('javascript:alert(1)')).toBe('');
    expect(safeUrl('JavaScript:alert(1)')).toBe('');
    expect(safeUrl('data:text/html,<b>')).toBe('');
    expect(safeUrl('')).toBe('');
  });
  it('поиск не различает регистр и ё/е', () => {
    expect(normSearch('  Орёл ')).toBe('орел');
  });
});

describe('темп', () => {
  it('округляет секунды без «4:60»', () => {
    expect(formatPace(5)).toBe('5:00 /км');
    expect(formatPace(4 + 59.7 / 60)).toBe('5:00 /км');
    expect(formatPace(4 + 59.4 / 60)).toBe('4:59 /км');
    expect(formatPace(6.25)).toBe('6:15 /км');
  });
  it('нет темпа — null', () => {
    expect(formatPace(0)).toBeNull();
    expect(formatPace(Infinity)).toBeNull();
    expect(formatPace(undefined)).toBeNull();
  });
});

describe('время забега', () => {
  it('понимает ч:мм:сс, мм:сс, доли секунды и запятую', () => {
    expect(parseRaceTime('1:38:24')).toBeCloseTo(98.4, 6);
    expect(parseRaceTime('48:12')).toBeCloseTo(48.2, 6);
    expect(parseRaceTime('48:12,5')).toBeCloseTo(48 + 12.5 / 60, 6);
    expect(parseRaceTime('45')).toBe(45);
  });
  it('мусор и ноль — null', () => {
    for (const s of ['', '  ', 'abc', '1::2', '0', '-5', '1:2:3:4']) expect(parseRaceTime(s)).toBeNull();
  });
  it('formatRaceTime — обратное преобразование', () => {
    expect(formatRaceTime(98.4)).toBe('1:38:24');
    expect(formatRaceTime(48.2)).toBe('48:12');
    expect(formatRaceTime(59.999)).toBe('1:00:00');
    expect(formatRaceTime(null)).toBe('—');
    for (const s of ['3:05:07', '42:00', '1:00:01']) expect(formatRaceTime(parseRaceTime(s))).toBe(s);
  });
  it('fmtDelta: знак и формат', () => {
    expect(fmtDelta(-1.5)).toBe('−1:30');
    expect(fmtDelta(0.25)).toBe('+0:15');
    expect(fmtDelta(61)).toBe('+1:01:00');
  });
});

describe('склонения', () => {
  const cases = [
    [1, 'день', 'визит', 'месяц'],
    [2, 'дня', 'визита', 'месяца'],
    [5, 'дней', 'визитов', 'месяцев'],
    [11, 'дней', 'визитов', 'месяцев'],
    [12, 'дней', 'визитов', 'месяцев'],
    [21, 'день', 'визит', 'месяц'],
    [22, 'дня', 'визита', 'месяца'],
    [111, 'дней', 'визитов', 'месяцев'],
    [0, 'дней', 'визитов', 'месяцев']
  ];
  it.each(cases)('%i → %s / %s / %s', (n, d, v, m) => {
    expect(daysWord(n)).toBe(d);
    expect(pluralVisits(n)).toBe(v);
    expect(monthsWord(n)).toBe(m);
  });
});

describe('названия мест от геокодера', () => {
  it.each([
    ['Theewaterskloof Local Municipality', 'Theewaterskloof'],
    ['Kouga Local Municipality', 'Kouga'],
    ['City of Cape Town Metropolitan Municipality', 'City of Cape Town'],
    ['Municipality of Kotor', 'Kotor'],
    ['городской округ Самара', 'Самара'],
    ['Тольятти городской округ', 'Тольятти'],
    ['Comune di Lucca', 'Lucca'],
    ['Gemeinde Zermatt', 'Zermatt'],
    ['Тбилиси', 'Тбилиси'],
    ['Orange County', 'Orange County'],
    ['', '']
  ])('%s → %s', (a, b) => expect(cleanPlaceName(a)).toBe(b));
  it('служебное слово целиком не выкидывает название', () => {
    expect(cleanPlaceName('Municipality')).toBe('Municipality');
  });
  it('районы и сельсоветы распознаются', () => {
    expect(looksLikeAdminArea('Ак-Суйский район')).toBe(true);
    expect(looksLikeAdminArea('Нарочский сельский Совет')).toBe(true);
    expect(looksLikeAdminArea('Kouga Local Municipality')).toBe(true);
    expect(looksLikeAdminArea('Казань')).toBe(false);
  });
});

describe('точные даты', () => {
  it('разбор проверяет и формат, и сам день', () => {
    expect(parseIsoDate('2025-09-12')).toMatchObject({ y: 2025, m: 9, d: 12 });
    for (const bad of ['2025-02-30', '2025-13-01', '12.09.2025', '', null, undefined, '2025-9-1']) expect(parseIsoDate(bad)).toBeNull();
    expect(parseIsoDate('2024-02-29')).not.toBeNull(); // високосный
  });
  it.each([
    ['2025-09-12', null, '12 сен 2025'],
    ['2025-09-12', '2025-09-12', '12 сен 2025'],
    ['2025-09-12', '2025-09-18', '12–18 сен 2025'],
    ['2025-06-28', '2025-07-03', '28 июн – 3 июл 2025'],
    ['2024-12-30', '2025-01-02', '30 дек 2024 – 2 янв 2025'],
    ['2025-05-09', '2025-05-11', '9–11 мая 2025'],
    ['2025-09-18', '2025-09-12', '18 сен 2025'], // конец раньше начала — только начало
    [null, '2025-09-12', null]
  ])('%s — %s → %s', (a, b, want) => expect(formatDateRange(a, b)).toBe(want));
  it('дни включительно, через границу месяца и года', () => {
    expect(daysInclusive('2025-09-12', '2025-09-18')).toBe(7);
    expect(daysInclusive('2024-12-30', '2025-01-02')).toBe(4);
    expect(daysInclusive('2025-09-12')).toBe(1);
    expect(daysInclusive('плохо')).toBe(0);
  });
  it('размах поездки по записям с датами', () => {
    expect(dateSpan([{ dateFrom: '2025-06-28', dateTo: '2025-07-01' }, { dateFrom: '2025-07-03' }, { year: 2025 }])).toEqual({
      from: '2025-06-28',
      to: '2025-07-03',
      days: 6
    });
    expect(dateSpan([{ year: 2025, month: 6 }])).toBeNull();
  });
  it('местная дата по долготе: вечер в Хабаровске — уже завтра по UTC', () => {
    const t = Date.UTC(2025, 5, 1, 15, 30); // 15:30 UTC = 01:30 следующего дня в UTC+10
    expect(localDateAt(t, 135)).toBe('2025-06-02');
    expect(localDateAt(t, -75)).toBe('2025-06-01');
    expect(localDateAt(NaN, 0)).toBeNull();
  });
});

import { placeStemGuess, minOf, maxOf } from '../../src/lib/format.js';
describe('placeStemGuess', () => {
  it('из сельсовета и района — название посёлка', () => {
    expect(placeStemGuess('Мирский сельский Совет')).toBe('Мир');
    expect(placeStemGuess('Нарочский сельский Совет')).toBe('Нароч');
    expect(placeStemGuess('Кочкорский район')).toBe('Кочкор');
    expect(placeStemGuess('Чохский сельсовет')).toBe('Чох');
    expect(placeStemGuess('Ак-Суйский район')).toBe('Ак-Суй');
  });
  it('иноязычные и обычные названия не портит', () => {
    expect(placeStemGuess('Kouga Local Municipality')).toBe('Kouga');
    expect(placeStemGuess('Ростов')).toBe('Ростов');
    expect(placeStemGuess('Городской округ Сочи')).toBe('Сочи');
  });
});

describe('minOf / maxOf', () => {
  it('как Math.min/Math.max, но без ограничения на длину', () => {
    expect(minOf([3, -1, 2])).toBe(-1);
    expect(maxOf([3, -1, 2])).toBe(3);
    expect(minOf([])).toBe(Infinity);
    expect(maxOf([])).toBe(-Infinity);
    // трек на полмиллиона точек: Math.max(...arr) здесь падает
    const big = Array.from({ length: 500_000 }, (_, i) => Math.sin(i) * 1000);
    big[123_456] = 9999;
    expect(maxOf(big)).toBe(9999);
    expect(() => Math.max(...Array.from({ length: 2_000_000 }, () => 1))).toThrow();
  });
});

describe('recordsWord', () => {
  it('склоняет «отметка»', () => {
    expect([1, 2, 5, 11, 12, 21, 24, 111].map(recordsWord)).toEqual(['отметка', 'отметки', 'отметок', 'отметок', 'отметок', 'отметка', 'отметки', 'отметок']);
  });
});

describe('presentOptions', () => {
  const opts = [{ key: 1 }, { key: 2 }, { key: 3 }];
  it('оставляет только варианты из данных', () => {
    expect(presentOptions(opts, [3, 1, 1, undefined], new Set()).map(o => o.key)).toEqual([1, 3]);
  });
  it('выбранный вариант без данных остаётся', () => {
    expect(presentOptions(opts, [1], new Set([2])).map(o => o.key)).toEqual([1, 2]);
  });
});

describe('pluralRu, countWord и formatKm', () => {
  it('склоняет после любого числа', async () => {
    const { pluralRu, countWord } = await import('../../src/lib/format.js');
    const f = ['страна', 'страны', 'стран'];
    expect([0, 1, 2, 5, 11, 12, 21, 22, 25, 101, 111, 1004].map(n => pluralRu(n, f))).toEqual([
      'стран',
      'страна',
      'страны',
      'стран',
      'стран',
      'стран',
      'страна',
      'страны',
      'стран',
      'страна',
      'стран',
      'страны'
    ]);
    expect(countWord(22, 'month')).toBe('месяца');
    expect(countWord(1, 'city')).toBe('город');
    expect(countWord(3, 'monthOnRoad')).toBe('месяца в пути');
    expect([1, 3, 12, 21].map(n => countWord(n, 'entry'))).toEqual(['запись', 'записи', 'записей', 'запись']);
    expect([1, 4, 5, 2002].map(n => countWord(n, 'tile'))).toEqual(['плитка', 'плитки', 'плиток', 'плитки']);
  });
  it('километры — с запятой', async () => {
    const { formatKm } = await import('../../src/lib/format.js');
    expect(formatKm(640)).toBe('640,0 км');
    expect(formatKm(162.04)).toBe('162,0 км');
    expect(formatKm(undefined)).toBe('0,0 км');
  });
});

describe('badgeCount', () => {
  it('до порога — как есть, больше — «99+»', () => {
    expect(badgeCount(0)).toBe('0');
    expect(badgeCount(7)).toBe('7');
    expect(badgeCount(99)).toBe('99');
    expect(badgeCount(100)).toBe('99+');
    expect(badgeCount(236162)).toBe('99+');
    expect(badgeCount(12, 9)).toBe('9+');
  });
  it('мусор — ноль', () => {
    expect(badgeCount(NaN)).toBe('0');
    expect(badgeCount(-3)).toBe('0');
    expect(badgeCount(undefined)).toBe('0');
    expect(badgeCount('5')).toBe('5');
  });
});

describe('pinLabel и clusterLabel (v3.18)', () => {
  it('имя точки — «Город, год», у мечты — «в планах»', async () => {
    const { pinLabel } = await import('../../src/lib/format.js');
    expect(pinLabel('Тбилиси', 2023, false)).toBe('Тбилиси, 2023');
    expect(pinLabel('Токио', 2027, true)).toBe('Токио, в планах');
    expect(pinLabel('  Казань ', null, false)).toBe('Казань');
    expect(pinLabel('', 2020, false)).toBe('Без названия, 2020');
  });
  it('имя кластера — число отметок со склонением', async () => {
    const { clusterLabel } = await import('../../src/lib/format.js');
    expect([1, 2, 5, 11, 21, 104].map(clusterLabel)).toEqual(['1 отметка', '2 отметки', '5 отметок', '11 отметок', '21 отметка', '104 отметки']);
  });
});
