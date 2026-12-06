import { describe, it, expect } from 'vitest';
import { levenshteinWithin, numbersDiffer, numbersIn } from '../../src/lib/text-distance.js';

// эталон — полная таблица
function full(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
  return dp[a.length][b.length];
}

describe('levenshteinWithin', () => {
  it('знакомые пары', () => {
    expect(levenshteinWithin('коломна', 'коломбо', 2)).toBe(2);
    expect(levenshteinWithin('тбилиси', 'тбилис', 2)).toBe(1);
    expect(levenshteinWithin('москва', 'москва', 2)).toBe(0);
    expect(levenshteinWithin('москва', 'минск', 2)).toBe(3); // больше порога
    expect(levenshteinWithin('', 'ab', 2)).toBe(2);
    expect(levenshteinWithin('abc', '', 2)).toBe(3);
  });
  it('совпадает с полной таблицей на случайных строках (до порога)', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const word = () => Array.from({ length: 1 + Math.floor(rnd() * 9) }, () => 'абвгде'[Math.floor(rnd() * 6)]).join('');
    for (let t = 0; t < 4000; t++) {
      const a = word(),
        b = rnd() < 0.5 ? word() : a.slice(0, Math.floor(rnd() * a.length)) + 'аб'.slice(0, Math.floor(rnd() * 3)) + a.slice(Math.floor(rnd() * a.length));
      for (const k of [1, 2, 3]) {
        const d = full(a, b);
        expect(levenshteinWithin(a, b, k), `${a} / ${b} / k=${k}`).toBe(d <= k ? d : k + 1);
      }
    }
  });
});

describe('numbersDiffer (v3.30)', () => {
  it('разные числа — разные названия', () => {
    expect(numbersDiffer('Поездка 2015', 'Поездка 2016')).toBe(true);
    expect(numbersDiffer('Поход 1', 'Поход 2')).toBe(true);
    expect(numbersDiffer('Поездка 2005-весна', 'Поездка 2006-весна')).toBe(true);
    expect(numbersDiffer('Италия', 'Италия 2019')).toBe(true);
    expect(numbersDiffer('Италия 2018', 'Итали 2019')).toBe(true);
  });
  it('те же числа или их нет — сравнивать дальше', () => {
    expect(numbersDiffer('Грузия 2019', 'Грузя 2019')).toBe(false);
    expect(numbersDiffer('Коломна', 'Коломбо')).toBe(false);
    expect(numbersDiffer('Поход 01', 'Поход 1')).toBe(false);
    expect(numbersDiffer('', '')).toBe(false);
  });
  it('numbersIn', () => {
    expect(numbersIn('Алтай 2019, 2-я часть')).toEqual(['2019', '2']);
    expect(numbersIn('Без чисел')).toEqual([]);
    expect(numbersIn('007')).toEqual(['7']);
    expect(numbersIn('0')).toEqual(['0']);
  });
});
