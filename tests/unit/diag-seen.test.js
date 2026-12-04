import { describe, it, expect } from 'vitest';
import { diagIssueKeys, countUnseen, shortKey } from '../../src/lib/diag-seen.js';

const CATS = ['noMonth', 'similarPairs', 'sameSpot', 'duplicateGroups', 'missingCountryYears'];
const d = () => ({
  noMonth: [{ id: 'a' }, { id: 'b' }],
  similarPairs: [['Тбилиси', 'Тбилис']],
  sameSpot: [{ a: { id: 'x' }, b: { id: 'y' }, km: 0.2, names: ['Х', 'У'] }],
  duplicateGroups: [[{ id: 'p' }, { id: 'q' }]],
  missingCountryYears: [{ key: 'Georgia', year: 2023, places: ['Тбилиси'] }]
});

describe('значок «Проверка данных»: только новые замечания (v3.21)', () => {
  it('ключи устойчивы: тот же набор данных — те же ключи', () => {
    expect(diagIssueKeys(d(), CATS)).toEqual(diagIssueKeys(d(), CATS));
    expect(diagIssueKeys(d(), CATS)).toHaveLength(6);
  });
  it('разные замечания — разные ключи', () => {
    const keys = diagIssueKeys(d(), CATS);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('после просмотра новых нет; появилось ещё одно — новое ровно одно', () => {
    const seen = new Set(diagIssueKeys(d(), CATS).map(shortKey));
    expect(countUnseen(diagIssueKeys(d(), CATS).map(shortKey), seen)).toBe(0);
    const more = d();
    more.noMonth.push({ id: 'c' });
    expect(countUnseen(diagIssueKeys(more, CATS).map(shortKey), seen)).toBe(1);
  });
  it('исправленное замечание не считается, другое в той же категории — новое', () => {
    const seen = new Set(diagIssueKeys(d(), CATS).map(shortKey));
    const next = d();
    next.noMonth = [{ id: 'a' }, { id: 'z' }];
    expect(countUnseen(diagIssueKeys(next, CATS).map(shortKey), seen)).toBe(1);
  });
  it('ничего не просмотрено — все замечания новые; отсутствующая категория не ломает подсчёт', () => {
    expect(countUnseen(diagIssueKeys({ noMonth: [{ id: 'a' }] }, CATS), [])).toBe(1);
  });
  it('shortKey — короткий и одинаковый для одной строки', () => {
    expect(shortKey('noMonth#a')).toBe(shortKey('noMonth#a'));
    expect(shortKey('noMonth#a')).not.toBe(shortKey('noMonth#b'));
    expect(shortKey('x'.repeat(500)).length).toBeLessThanOrEqual(7);
  });
});
