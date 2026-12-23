import { describe, it, expect } from 'vitest';
import { createRouteDraft, routeDraftChanged, applyRouteDraft, followAutoName, trackDraftWork } from '../../src/lib/route-draft.js';

const FIELDS = ['waypointNames', 'coordsEncoded', 'segBreaks', 'distanceKm'];
const route = () => ({ id: 'r1', name: 'А — В', waypointNames: ['А', 'Б', 'В'], coordsEncoded: 'abc', segBreaks: [2], distanceKm: 100 });

describe('черновик точек маршрута', () => {
  it('не трогает запись до переноса', () => {
    const e = route();
    const d = createRouteDraft(e, FIELDS);
    expect(routeDraftChanged(d)).toBe(false);
    d.work.waypointNames.splice(1, 1);
    expect(e.waypointNames).toEqual(['А', 'Б', 'В']);
    expect(routeDraftChanged(d)).toBe(true);
  });

  it('переносит изменения и убирает пропавшие поля', () => {
    const e = route();
    const d = createRouteDraft(e, FIELDS);
    d.work.distanceKm = 50;
    delete d.work.segBreaks;
    expect(applyRouteDraft(e, d)).toBe(true);
    expect(e.distanceKm).toBe(50);
    expect('segBreaks' in e).toBe(false);
  });

  it('чужой и нетронутый черновики запись не меняют', () => {
    const e = route();
    const d = createRouteDraft(e, FIELDS);
    expect(applyRouteDraft(e, d)).toBe(false);
    d.work.distanceKm = 1;
    expect(applyRouteDraft({ id: 'r2' }, d)).toBe(false);
    expect(applyRouteDraft(e, null)).toBe(false);
  });

  it('автоназвание следует за крайними точками, своё остаётся', () => {
    expect(followAutoName('А — В', ['А', 'Б', 'В'], ['А', 'Б'])).toBe('А — Б');
    expect(followAutoName('Мой путь', ['А', 'В'], ['А', 'Б'])).toBe('Мой путь');
  });

  it('считает незаконченную работу', async () => {
    const d = createRouteDraft(route(), FIELDS);
    let release;
    trackDraftWork(d, new Promise(r => (release = r)));
    trackDraftWork(d, Promise.resolve());
    expect(d.busy).toBeGreaterThan(0);
    release();
    await d.pending;
    expect(d.busy).toBe(0);
  });
});
