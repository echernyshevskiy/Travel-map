// v3.55: у вопросов про автора есть место, которое можно показать на карте, —
// и его нет, когда название не определяет место однозначно
import { describe, it, expect } from 'vitest';
import { buildAuthorQuiz } from '../../src/lib/author-quiz.js';

const countries = [
  { key: 'A', name: 'Альфия', center: [10, 10] },
  { key: 'B', name: 'Бетия', center: [11, 11] },
  { key: 'C', name: 'Гаммия', center: [12, 12] },
  { key: 'D', name: 'Дельтия', center: [13, 13] },
  { key: 'E', name: 'Эпсилия', center: [14, 14] }
];
const city = (name, lat, lng, year) => ({ type: 'city', name, lat, lng, year, countryKey: 'A', status: 'visited' });
const entries = [
  city('Первый', 10, 10, 2020),
  city('Двойник', 10, 12, 2021),
  city('Двойник', 20, 30, 2022),
  city('Третий', 10.5, 10.5, 2023),
  city('Четвёртый', 9.5, 9.5, 2024)
];
const cities = [
  { name: 'Соседск', lat: 12, lng: 10, countryKey: 'B', pop: 500 },
  { name: 'Соседск', lat: 40, lng: 40, countryKey: 'B', pop: 1 }
];

describe('место вопроса для «На карте»', () => {
  const qs = buildAuthorQuiz({ entries, countries, cities, rnd: () => 0.3 });
  const byText = part => qs.find(q => q.text.includes(part));

  it('год — страна ответа', () => {
    expect(qs.find(q => q.kind === 'year').place).toEqual({ countryKey: 'A' });
  });
  it('город с карты — его точка', () => {
    expect(byText('Первый').place).toEqual({ name: 'Первый', lat: 10, lng: 10 });
  });
  it('два разных города с одним названием — места нет', () => {
    expect(byText('Двойник').place).toBeNull();
  });
  it('тёзка в той же стране у города из вопроса «нет» — места нет', () => {
    const q = byText('Соседск');
    if (q) expect(q.place).toBeNull();
  });
});
