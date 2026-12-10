import { describe, it, expect } from 'vitest';
import { savedMessage } from '../../src/lib/saved-message.js';
import { typeTargets, lostOnTypeChange, changeEntryType } from '../../src/lib/type-change.js';
import { buildAuthorQuiz, authorQuizAvailable } from '../../src/lib/author-quiz.js';

describe('сообщение после сохранения', () => {
  it('род и слова по типу записи', () => {
    expect(savedMessage({ type: 'city', name: 'Торжок' })).toBe('Город Торжок добавлен');
    expect(savedMessage({ type: 'city', name: 'Торжок' }, { edited: true })).toBe('Город Торжок сохранён');
    expect(savedMessage({ type: 'country', name: 'Франция', status: 'wishlist' }, { countryName: 'Франция' })).toBe('Страна Франция добавлена в планы');
    expect(savedMessage({ type: 'country', name: 'Отпуск' }, { countryName: 'Франция', edited: true })).toBe('Запись «Отпуск» сохранена');
    expect(savedMessage({ type: 'route', name: 'Кольцо' })).toBe('Маршрут «Кольцо» добавлен');
    expect(savedMessage({ type: 'route', activity: 'flight', airports: ['SVO', 'LED'] })).toBe('Перелёт SVO → LED добавлен');
  });
});

describe('смена типа', () => {
  it('в маршрут не переводим', () => {
    expect(typeTargets('city')).toEqual(['country']);
    expect(typeTargets('country')).toEqual(['city']);
    expect(typeTargets('route')).toEqual(['city', 'country']);
  });
  it('перелёт → город: названы пропажи, общие поля и id на месте', () => {
    const e = { id: 'x', type: 'route', activity: 'flight', airports: ['SVO', 'LED'], flightNo: 'SU1', distanceKm: 600, notes: 'ок', trip: 'Т' };
    expect(lostOnTypeChange(e, 'city')).toEqual(['линия перелёта', 'аэропорты', 'номер рейса', 'расстояние']);
    changeEntryType(e, 'city');
    expect(e).toEqual({ id: 'x', type: 'city', notes: 'ок', trip: 'Т' });
  });
  it('страна → город ничего не теряет', () => {
    expect(lostOnTypeChange({ type: 'country', countryKey: 'France' }, 'city')).toEqual([]);
  });
});

describe('квиз про автора', () => {
  const countries = ['A', 'B', 'C', 'D', 'E', 'F'].map((k, i) => ({ key: k, name: 'Страна ' + k, center: [0, i * 5] }));
  const entries = [1, 2, 3, 4, 5].map(i => ({ type: 'city', name: 'Город ' + i, countryKey: 'A', lat: 0, lng: i, year: 2020, status: 'visited' }));
  const cities = [{ name: 'Соседний', lat: 0, lng: 8, countryKey: 'B', pop: 500 }];
  it('мало записей — вопросов нет', () => {
    expect(authorQuizAvailable(entries.slice(0, 4))).toBe(false);
    expect(buildAuthorQuiz({ entries: entries.slice(0, 4), countries, cities })).toEqual([]);
  });
  it('неверные варианты — только страны, где не был', () => {
    const list = buildAuthorQuiz({ entries: [...entries, { type: 'country', countryKey: 'B', year: 2021, name: 'Б' }], countries, cities });
    const y = list.find(q => q.kind === 'year' && q.text.includes('2020'));
    expect(y.answer).toBe('Страна A');
    expect(y.options).toHaveLength(4);
    expect(y.options).not.toContain('Страна B');
    list.filter(q => q.answer === 'Нет').forEach(q => expect(q.text).toContain('Соседний'));
  });
});
