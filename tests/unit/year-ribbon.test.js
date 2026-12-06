import { describe, it, expect } from 'vitest';
import { ribbonYears, yearStepAt, yearSteps, ribbonCaption, yearChartTicks } from '../../src/lib/year-ribbon.js';

const e = (year, extra = {}) => ({ type: 'city', name: 'x', year, status: 'visited', ...extra });

describe('ribbonYears — годы ленты (v3.17)', () => {
  it('по возрастанию, без повторов', () => {
    expect(ribbonYears([e(2021), e(2019), e(2021), e(2023)])).toEqual([2019, 2021, 2023]);
  });
  it('год, где одни планы, в ленту не входит', () => {
    expect(ribbonYears([e(2023), e(2027, { status: 'wishlist' })])).toEqual([2023]);
  });
  it('план в году с посещёнными записями год не убирает', () => {
    expect(ribbonYears([e(2023), e(2023, { status: 'wishlist' })])).toEqual([2023]);
  });
  it('пусто и мусор — пустая лента', () => {
    expect(ribbonYears([])).toEqual([]);
    expect(ribbonYears(null)).toEqual([]);
    expect(ribbonYears([e(undefined), e('abc'), null])).toEqual([]);
  });
});

describe('yearStepAt — когда запись появляется внутри года', () => {
  it('без месяца — в самом начале, раньше января', () => {
    expect(yearStepAt(e(2020))).toBe(0);
    expect(yearStepAt(e(2020, { month: 1 }))).toBeGreaterThan(0);
  });
  it('месяцы по порядку', () => {
    const at = [1, 2, 6, 12].map(m => yearStepAt(e(2020, { month: m })));
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(at[3]).toBeLessThan(1);
  });
  it('точная дата — внутри своего месяца, после его начала и до следующего', () => {
    const may = yearStepAt(e(2020, { month: 5 }));
    const may20 = yearStepAt(e(2020, { month: 5, dateFrom: '2020-05-20' }));
    const jun = yearStepAt(e(2020, { month: 6 }));
    expect(may20).toBeGreaterThan(may);
    expect(may20).toBeLessThan(jun);
  });
  it('дата важнее месяца; дата другого года не учитывается', () => {
    expect(yearStepAt(e(2020, { month: 1, dateFrom: '2020-03-01' }))).toBe(yearStepAt(e(2020, { month: 3 })));
    expect(yearStepAt(e(2020, { month: 4, dateFrom: '2019-12-30' }))).toBe(yearStepAt(e(2020, { month: 4 })));
  });
  it('кривой месяц — как без месяца', () => {
    expect(yearStepAt(e(2020, { month: 13 }))).toBe(0);
    expect(yearStepAt(e(2020, { month: '' }))).toBe(0);
  });
});

describe('yearSteps — шаги проигрывания', () => {
  it('сначала записи без месяца, дальше по календарю, одинаковые — одним шагом', () => {
    const a = e(2020, { name: 'июль', month: 7 }),
      b = e(2020, { name: 'без' }),
      c = e(2020, { name: 'март', month: 3 }),
      d = e(2020, { name: 'июль2', month: 7 });
    const steps = yearSteps([a, b, c, d]);
    expect(steps.map(s => s.entries.map(x => x.name))).toEqual([['без'], ['март'], ['июль', 'июль2']]);
  });
});

describe('ribbonCaption — подпись над ползунком', () => {
  it('без выбранного года — «Все годы»', () => {
    expect(ribbonCaption({ year: null })).toBe('Все годы');
  });
  it('накопительно и один год, со склонением', () => {
    expect(ribbonCaption({ year: 2015, mode: 'cumulative', countries: 12 })).toBe('К 2015 году · 12 стран');
    expect(ribbonCaption({ year: 2015, mode: 'single', countries: 3 })).toBe('Только 2015 · 3 страны');
    expect(ribbonCaption({ year: 2015, mode: 'single', countries: 1 })).toBe('Только 2015 · 1 страна');
    expect(ribbonCaption({ year: 2015, mode: 'cumulative', countries: 0 })).toBe('К 2015 году · 0 стран');
  });
});

describe('подписи лет под графиками (v3.32)', () => {
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  it('до 16 лет подписан каждый год', () => {
    expect(yearChartTicks(range(2010, 2025)).every(Boolean)).toBe(true);
    expect(yearChartTicks([2019])).toEqual([true]);
    expect(yearChartTicks([])).toEqual([]);
  });
  it('больше — кратные пяти и края ряда, если рядом нет подписи', () => {
    const ys = range(2001, 2026);
    const t = yearChartTicks(ys);
    expect(ys.filter((y, i) => t[i])).toEqual([2001, 2005, 2010, 2015, 2020, 2025]);
  });
  it('край рядом с кратным пяти не подписан — подписи не слипаются', () => {
    const ys = range(1999, 2021);
    const t = yearChartTicks(ys);
    expect(ys.filter((y, i) => t[i])).toEqual([2000, 2005, 2010, 2015, 2020]);
  });
  it('годы с пропусками (график «По годам») — тоже по значению года', () => {
    const ys = [1990, 1993, 1995, 1996, 1998, 2001, 2002, 2003, 2004, 2006, 2008, 2010, 2011, 2013, 2015, 2017, 2019, 2021];
    const t = yearChartTicks(ys);
    expect(ys.filter((y, i) => t[i])).toEqual([1990, 1995, 2010, 2015, 2021]);
  });
});
