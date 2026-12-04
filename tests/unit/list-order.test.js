import { describe, it, expect } from 'vitest';
import { sortForList, isFutureYear, metaLine } from '../../src/lib/list-order.js';

const e = (name, year, extra = {}) => ({ name, year, ...extra });

describe('sortForList — порядок «Списка» (v3.21)', () => {
  it('сначала текущий год и прошлое (от новых к старым), будущие годы — после, от ближнего', () => {
    const list = sortForList([e('А', 2024), e('Б', 2028), e('В', 2026), e('Г', 2027), e('Д', 2019)], 2026);
    expect(list.map(x => x.year)).toEqual([2026, 2024, 2019, 2027, 2028]);
  });
  it('в одном году — по названию', () => {
    const list = sortForList([e('Тбилиси', 2025), e('Батуми', 2025), e('Казань', 2025)], 2026);
    expect(list.map(x => x.name)).toEqual(['Батуми', 'Казань', 'Тбилиси']);
  });
  it('план текущего года остаётся в своём году', () => {
    const list = sortForList([e('План', 2026, { status: 'wishlist' }), e('Было', 2025), e('Потом', 2027, { status: 'wishlist' })], 2026);
    expect(list.map(x => x.name)).toEqual(['План', 'Было', 'Потом']);
  });
  it('без года — в конце прошлого, до будущих лет; исходный массив не меняется', () => {
    const src = [e('Без года'), e('Будущее', 2030), e('Старое', 2001)];
    const list = sortForList(src, 2026);
    expect(list.map(x => x.name)).toEqual(['Старое', 'Без года', 'Будущее']);
    expect(src[0].name).toBe('Без года');
  });
  it('isFutureYear', () => {
    expect(isFutureYear(2027, 2026)).toBe(true);
    expect(isFutureYear(2026, 2026)).toBe(false);
    expect(isFutureYear(-Infinity, 2026)).toBe(false);
  });
});

describe('metaLine — строка под записью без прочерков', () => {
  it('пустые поля и «—» выбрасываются', () => {
    expect(metaLine(['2027', '—', 'Сообщество', 'план'])).toBe('2027 · Сообщество · план');
    expect(metaLine(['дек 2007', '—'])).toBe('дек 2007');
    expect(metaLine(['', null, undefined, '  ', 'Туризм'])).toBe('Туризм');
  });
  it('ничего не заполнено — пустая строка', () => {
    expect(metaLine([null, '—'])).toBe('');
  });
});
