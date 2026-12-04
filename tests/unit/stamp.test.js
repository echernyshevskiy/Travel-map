import { describe, it, expect } from 'vitest';
import { stampKeys, newStamps, stampWording } from '../../src/lib/stamp.js';

const c = (countryKey, name, extra = {}) => ({ type: 'country', countryKey, name, year: 2026, status: 'visited', ...extra });

describe('stampKeys', () => {
  it('считает только посещённые страны', () => {
    const keys = stampKeys([c('France', 'Франция'), c('Japan', 'Япония', { status: 'wishlist' }), { type: 'city', countryKey: 'Italy' }]);
    expect([...keys]).toEqual(['France']);
  });
});

describe('newStamps', () => {
  it('новая страна — печать', () => {
    const before = stampKeys([c('France', 'Франция')]);
    const r = newStamps(before, [c('France', 'Франция'), c('Italy', 'Италия', { color: '#A6592E' })]);
    expect(r.fresh).toEqual([{ countryKey: 'Italy', name: 'Италия', color: '#A6592E', year: 2026 }]);
    expect(r.total).toBe(2);
    expect(r.milestone).toBe(null);
  });
  it('повторная поездка, город и план — без печати', () => {
    const entries = [c('France', 'Франция')];
    const before = stampKeys(entries);
    expect(newStamps(before, [...entries, c('France', 'Франция', { year: 2027 })])).toBe(null);
    expect(newStamps(before, [...entries, { type: 'city', name: 'Рим', countryKey: 'Italy' }])).toBe(null);
    expect(newStamps(before, [...entries, c('Japan', 'Япония', { status: 'wishlist' })])).toBe(null);
  });
  it('план стал поездкой — печать', () => {
    const jp = c('Japan', 'Япония', { status: 'wishlist' });
    const before = stampKeys([jp]);
    jp.status = 'visited';
    expect(newStamps(before, [jp]).fresh[0].countryKey).toBe('Japan');
  });
  it('веха — когда действие перешагнуло круглое число', () => {
    const four = ['A', 'B', 'C', 'D'].map(k => c(k, k));
    expect(newStamps(stampKeys(four), [...four, c('E', 'E')]).milestone).toBe(5);
    const five = [...four, c('E', 'E')];
    expect(newStamps(stampKeys(five), [...five, c('F', 'F')]).milestone).toBe(null);
  });
  it('две записи одной новой страны — одна печать', () => {
    const r = newStamps(new Set(), [c('Italy', 'Италия'), c('Italy', 'Италия', { year: 2025 })]);
    expect(r.fresh).toHaveLength(1);
  });
  it('дом — в числе стран, но без печати (v3.16)', () => {
    const r = newStamps(new Set(), [c('Georgia', 'Грузия')], { homeKey: 'Russia' });
    expect(r.stamps).toBe(1);
    expect(r.total).toBe(2);
    expect(stampWording(r)).toEqual({ title: 'Первая печать', text: 'Грузия открывает ваш паспорт.' });
    // веха считается по странам вместе с домом: четыре печати + дом + новая = 6, порог 5 уже позади
    const four = ['A', 'B', 'C', 'D'].map(k => c(k, k));
    expect(newStamps(stampKeys(four), [...four, c('E', 'E')], { homeKey: 'Russia' }).milestone).toBe(null);
    const three = ['A', 'B', 'C'].map(k => c(k, k));
    const r5 = newStamps(stampKeys(three), [...three, c('D', 'D')], { homeKey: 'Russia' });
    expect(r5.milestone).toBe(5);
    expect(stampWording(r5).text).toBe('D — 5-я страна в паспорте. Круглое число.');
    // дом отмечен своей записью — он уже среди печатей, второй раз не считается
    expect(newStamps(new Set(['Russia']), [c('Russia', 'Россия'), c('Japan', 'Япония')], { homeKey: 'Russia' }).total).toBe(2);
  });
});

describe('stampWording', () => {
  it('первая, обычная, круглая и несколько', () => {
    expect(stampWording({ fresh: [{ name: 'Грузия' }], total: 1, milestone: null })).toEqual({
      title: 'Первая печать',
      text: 'Грузия открывает ваш паспорт.'
    });
    expect(stampWording({ fresh: [{ name: 'Италия' }], total: 12, milestone: null }).text).toBe('Италия — 12-я страна в паспорте.');
    expect(stampWording({ fresh: [{ name: 'Италия' }], total: 10, milestone: 10 }).title).toBe('10 стран!');
    expect(stampWording({ fresh: [{ name: 'Италия' }], total: 21, milestone: 20 }).title).toBe('20 стран!');
    const many = stampWording({ fresh: ['А', 'Б', 'В', 'Г', 'Д'].map(name => ({ name })), total: 22, milestone: 20 });
    expect(many).toEqual({ title: 'Новые печати: 5', text: 'А, Б, В и ещё 2. Теперь в паспорте 22 страны.' });
  });
});
