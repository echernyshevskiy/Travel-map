import { describe, it, expect } from 'vitest';
import { countryFill, fillBand, FILL_STEPS, FILL_STEPS_DARK } from '../../src/lib/map-fill.js';

describe('заливка страны по визитам и масштабу (v3.20)', () => {
  it('на общем виде — прежняя шкала по числу визитов', () => {
    expect([1, 2, 3, 4, 5, 9].map(v => countryFill(v))).toEqual([0.28, 0.4, 0.52, 0.62, 0.72, 0.72]);
    expect(countryFill(0)).toBe(FILL_STEPS[0]);
    expect(countryFill(undefined)).toBe(FILL_STEPS[0]);
  });
  it('ступени масштаба: до 4 — общий вид, 5 — средний, с 6 — крупный', () => {
    expect([0, 2, 4, 4.9, 5, 5.5, 6, 12, NaN].map(fillBand)).toEqual([0, 0, 0, 0, 1, 1, 2, 2, 0]);
  });
  it('на крупном масштабе самая посещённая страна — не сплошная плита', () => {
    expect(countryFill(5, 2)).toBeLessThanOrEqual(0.35);
    expect(countryFill(5, 1)).toBeLessThanOrEqual(0.52);
  });
  it('порядок «реже → чаще» сохраняется на любой ступени', () => {
    for (const band of [0, 1, 2]) {
      const row = [1, 2, 3, 4, 5].map(v => countryFill(v, band));
      for (let i = 1; i < row.length; i++) expect(row[i]).toBeGreaterThan(row[i - 1]);
    }
  });
  it('страна с одним визитом заметна и вблизи', () => {
    expect(countryFill(1, 2)).toBeGreaterThanOrEqual(0.12);
  });
  it('тёмная тема (v3.36): диапазон уже и тише светлого, порядок прежний, один визит заметен', () => {
    for (const band of [0, 1, 2]) {
      const dark = [1, 2, 3, 4, 5].map(v => countryFill(v, band, true));
      const light = [1, 2, 3, 4, 5].map(v => countryFill(v, band, false));
      for (let i = 1; i < dark.length; i++) expect(dark[i]).toBeGreaterThan(dark[i - 1]);
      dark.forEach((d, i) => expect(d).toBeLessThanOrEqual(light[i]));
      expect(dark[4] - dark[0]).toBeLessThan(light[4] - light[0]);
    }
    expect(Math.max(...FILL_STEPS_DARK)).toBeLessThanOrEqual(0.45);
    expect(countryFill(1, 2, true)).toBeGreaterThanOrEqual(0.09);
  });
});
