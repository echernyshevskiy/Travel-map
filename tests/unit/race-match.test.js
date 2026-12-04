import { describe, it, expect } from 'vitest';
import { matchRaceTracks } from '../../src/lib/race-match.js';

// синтетика: два старта на 10 км в один месяц в разных городах
const races = [
  { id: 'r1', name: 'Мещерский 10', date: '2026-10-24', distanceKm: 10, city: 'Москва' },
  { id: 'r2', name: 'Забег у моря', date: '2026-10-04', distanceKm: 10, city: 'Херцег-Нови' }
];
const run = (id, extra) => ({ id, type: 'route', activity: 'running', year: 2026, month: 10, distanceKm: 10, ...extra });

describe('matchRaceTracks', () => {
  it('трек с датой — только своего дня, порядок записей не важен', () => {
    const runs = [run('herceg', { dateFrom: '2026-10-04', distanceKm: 10.1 }), run('mesch', { dateFrom: '2026-10-24', distanceKm: 9.9 })];
    const m = matchRaceTracks(races, runs);
    expect(m.get('r1').id).toBe('mesch');
    expect(m.get('r2').id).toBe('herceg');
  });
  it('у старта нет своего трека — чужой трек того же месяца не подставляется', () => {
    const runs = [run('herceg', { dateFrom: '2026-10-04' })];
    const m = matchRaceTracks(races, runs);
    expect(m.has('r1')).toBe(false);
    expect(m.get('r2').id).toBe('herceg');
  });
  it('± 1 день (часовой пояс) — тот же старт; другая дистанция — нет', () => {
    expect(matchRaceTracks([races[0]], [run('a', { dateFrom: '2026-10-25' })]).get('r1').id).toBe('a');
    expect(matchRaceTracks([races[0]], [run('a', { dateFrom: '2026-10-24', distanceKm: 21.1 })]).has('r1')).toBe(false);
  });
  it('трек только с месяцем: один — берётся; несколько — по городу старта, без подсказки — никакой', () => {
    expect(matchRaceTracks([races[0]], [run('a')]).get('r1').id).toBe('a');
    const two = [run('a', { name: 'Пробежка' }), run('b', { name: 'Grom', waypointNames: ['Москва', 'Москва'] })];
    expect(matchRaceTracks([races[0]], two).get('r1').id).toBe('b');
    expect(matchRaceTracks([races[0]], [run('a'), run('c')]).has('r1')).toBe(false);
  });
  it('один трек — одному старту; старт без даты или дистанции — без трека', () => {
    const m = matchRaceTracks([races[0], { ...races[0], id: 'r3' }], [run('a', { dateFrom: '2026-10-24' })]);
    expect([...m.keys()]).toEqual(['r1']);
    expect(
      matchRaceTracks(
        [
          { id: 'x', distanceKm: 10 },
          { id: 'y', date: '2026-10-24' }
        ],
        [run('a', { dateFrom: '2026-10-24' })]
      ).size
    ).toBe(0);
  });
});
