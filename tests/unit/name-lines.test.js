import { describe, it, expect } from 'vitest';
import { fitNameLines } from '../../src/lib/name-lines.js';

// ширина — по числу знаков: так проще считать в тесте
const m = s => s.length;

describe('fitNameLines — названия на картинке итогов целиком (v3.21)', () => {
  it('всё помещается в одну строку', () => {
    expect(fitNameLines(['Грузия', 'Армения'], m, 40, 2)).toEqual({ lines: ['Грузия, Армения'], shown: 2 });
  });
  it('переносит по названиям, а не по буквам', () => {
    const r = fitNameLines(['Сан-Марино', 'Афганистан', 'Экваториальная Гвинея'], m, 26, 2);
    // перенесённая строка кончается запятой — список читается дальше
    expect(r.lines).toEqual(['Сан-Марино, Афганистан,', 'Экваториальная Гвинея']);
    expect(r.lines.join(' ')).not.toContain('…');
  });
  it('не помещается — «и ещё N», ни одно название не обрезано', () => {
    const names = ['Грузия', 'Армения', 'Турция', 'Греция', 'Италия', 'Франция', 'Испания'];
    const r = fitNameLines(names, m, 24, 2);
    expect(r.lines).toHaveLength(2);
    expect(r.lines[1]).toMatch(/ и ещё \d+$/);
    const listed = r.lines
      .join(' ')
      .replace(/ и ещё \d+$/, '')
      .split(/,\s*/);
    listed.forEach(n => expect(names).toContain(n));
    expect(r.shown + Number(r.lines[1].match(/\d+$/)[0])).toBe(names.length);
    r.lines.forEach(l => expect(l.length).toBeLessThanOrEqual(24));
  });
  it('пустой список — пусто', () => {
    expect(fitNameLines([], m, 20, 2)).toEqual({ lines: [], shown: 0 });
  });
});
