import { describe, it, expect } from 'vitest';
import { sortForList, isFutureYear, metaLine, metaParts, inYearKey } from '../../src/lib/list-order.js';

const e = (name, year, extra = {}) => ({ name, year, ...extra });

describe('sortForList — порядок «Списка» (v3.21)', () => {
  it('сначала текущий год и прошлое (от новых к старым), будущие годы — после, от ближнего', () => {
    const list = sortForList([e('А', 2024), e('Б', 2028), e('В', 2026), e('Г', 2027), e('Д', 2019)], 2026);
    expect(list.map(x => x.year)).toEqual([2026, 2024, 2019, 2027, 2028]);
  });
  it('в одном году без дат — по названию', () => {
    const list = sortForList([e('Тбилиси', 2025), e('Батуми', 2025), e('Казань', 2025)], 2026);
    expect(list.map(x => x.name)).toEqual(['Батуми', 'Казань', 'Тбилиси']);
  });
  it('в одном году — по календарю, а не по алфавиту (v3.25)', () => {
    const list = sortForList(
      [e('Абхазия', 2025, { month: 9 }), e('Ярославль', 2025, { month: 2 }), e('Минск', 2025, { month: 7 }), e('Batumi', 2025, { month: 12 })],
      2026
    );
    expect(list.map(x => x.name)).toEqual(['Ярославль', 'Минск', 'Абхазия', 'Batumi']);
  });
  it('без месяца — в начале года, как на ленте лет; среди них сначала без сезона, затем по сезонам', () => {
    const list = sortForList(
      [
        e('Январь', 2025, { month: 1 }),
        e('Осень', 2025, { season: 'autumn' }),
        e('Ничего', 2025),
        e('Зима', 2025, { season: 'winter' }),
        e('Лето', 2025, { season: 'summer' })
      ],
      2026
    );
    expect(list.map(x => x.name)).toEqual(['Ничего', 'Зима', 'Лето', 'Осень', 'Январь']);
  });
  it('точная дата важнее месяца и сортирует по дню; месяц без дня — вместе с 1-м числом, по названию', () => {
    const list = sortForList(
      [
        e('Двадцатое', 2025, { month: 5, dateFrom: '2025-05-20' }),
        e('Б-май', 2025, { month: 5 }),
        e('Третье', 2025, { month: 5, dateFrom: '2025-05-03' }),
        e('Старый месяц', 2025, { month: 1, dateFrom: '2025-06-01' }),
        e('А-первое', 2025, { month: 5, dateFrom: '2025-05-01' })
      ],
      2026
    );
    expect(list.map(x => x.name)).toEqual(['А-первое', 'Б-май', 'Третье', 'Двадцатое', 'Старый месяц']);
  });
  it('годы по-прежнему: прошлое от новых к старым, внутри года — январь → декабрь; «Впереди» — от ближнего', () => {
    const list = sortForList(
      [
        e('П-дек', 2024, { month: 12 }),
        e('П-янв', 2024, { month: 1 }),
        e('Т-мар', 2026, { month: 3 }),
        e('Б-28', 2028, { month: 2 }),
        e('Б-27-окт', 2027, { month: 10, status: 'wishlist' }),
        e('Б-27-апр', 2027, { month: 4, status: 'wishlist' })
      ],
      2026
    );
    expect(list.map(x => x.name)).toEqual(['Т-мар', 'П-янв', 'П-дек', 'Б-27-апр', 'Б-27-окт', 'Б-28']);
  });
  it('inYearKey совпадает с порядком ленты лет для записей с месяцем', () => {
    expect(inYearKey({ year: 2025, month: 3 })).toBeCloseTo(3 / 13);
    expect(inYearKey({ year: 2025 })).toBe(0);
    expect(inYearKey({ year: 2025, season: 'autumn' })).toBeLessThan(1 / 13);
  });
  it('сортирует 330 записей быстро и без изменения исходного массива', () => {
    const src = Array.from({ length: 330 }, (_, i) =>
      e('З' + i, 2005 + (i % 20), i % 3 ? { month: 1 + (i % 12), dateFrom: i % 5 ? null : `${2005 + (i % 20)}-0${1 + (i % 9)}-1${i % 9}` } : {})
    );
    const before = src.map(x => x.name).join();
    const t0 = performance.now();
    for (let k = 0; k < 20; k++) sortForList(src, 2026);
    const per = (performance.now() - t0) / 20;
    expect(per).toBeLessThan(20);
    expect(src.map(x => x.name).join()).toBe(before);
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
  it('metaParts — те же части массивом, для неразрывных фрагментов строки', () => {
    expect(metaParts(['2027', '—', ' Сообщество ', null, 'план'])).toEqual(['2027', 'Сообщество', 'план']);
  });
});
