import { describe, it, expect } from 'vitest';
import { cleanAuthorName, normalizeAuthor, mergeAuthor, friendsMapTitle, friendsHomeLabel, AUTHOR_NAME_MAX } from '../../src/lib/author.js';

describe('cleanAuthorName — имя автора для версии для друзей (v3.33)', () => {
  it('пробелы по краям убираются, внутри схлопываются', () => {
    expect(cleanAuthorName('  Тестовый   Автор \n')).toBe('Тестовый Автор');
  });
  it('не строка или пусто — пустая строка', () => {
    expect(cleanAuthorName(null)).toBe('');
    expect(cleanAuthorName(42)).toBe('');
    expect(cleanAuthorName({ name: 'x' })).toBe('');
    expect(cleanAuthorName('   ')).toBe('');
  });
  it('угловые скобки и управляющие знаки — в пробел', () => {
    expect(cleanAuthorName('<b>Тест</b>')).toBe('b Тест /b');
    expect(cleanAuthorName('Тест\u0000\u202eАвтор')).toBe('Тест Автор');
  });
  it(`не длиннее ${AUTHOR_NAME_MAX} знаков, эмодзи не режутся пополам`, () => {
    expect(cleanAuthorName('я'.repeat(100))).toHaveLength(AUTHOR_NAME_MAX);
    const s = cleanAuthorName('🌍'.repeat(50));
    expect(Array.from(s)).toHaveLength(AUTHOR_NAME_MAX);
    expect(s).toBe('🌍'.repeat(AUTHOR_NAME_MAX));
  });
});

describe('normalizeAuthor и mergeAuthor', () => {
  it('испорченное значение — пустое имя без времени', () => {
    expect(normalizeAuthor(undefined)).toEqual({ name: '', updatedAt: 0 });
    expect(normalizeAuthor('Тест')).toEqual({ name: '', updatedAt: 0 });
    expect(normalizeAuthor({ name: ' Тест ', updatedAt: 'x' })).toEqual({ name: 'Тест', updatedAt: 0 });
  });
  it('побеждает более поздняя правка', () => {
    const a = { name: 'Первое', updatedAt: 100 },
      b = { name: 'Второе', updatedAt: 200 };
    expect(mergeAuthor(a, b).name).toBe('Второе');
    expect(mergeAuthor(b, a).name).toBe('Второе');
  });
  it('стёртое имя — тоже правка: позднее пустое затирает раннее', () => {
    expect(mergeAuthor({ name: 'Тест', updatedAt: 100 }, { name: '', updatedAt: 300 })).toEqual({ name: '', updatedAt: 300 });
  });
  it('при равном времени и без удалённого — своё', () => {
    expect(mergeAuthor({ name: 'Своё', updatedAt: 5 }, { name: 'Чужое', updatedAt: 5 }).name).toBe('Своё');
    expect(mergeAuthor({ name: 'Своё', updatedAt: 5 }, null).name).toBe('Своё');
  });
});

describe('подписи версии для друзей', () => {
  it('заголовок: с именем и без', () => {
    expect(friendsMapTitle('Тестовый Автор')).toBe('Карта путешествий\u00a0· Тестовый Автор');
    expect(friendsMapTitle('')).toBe('Карта путешествий');
    expect(friendsMapTitle(undefined)).toBe('Карта путешествий');
  });
  it('дом без города: «Дом автора» или «Дом · Имя», страна по желанию', () => {
    expect(friendsHomeLabel('')).toBe('Дом автора');
    expect(friendsHomeLabel('', 'Россия')).toBe('Дом автора, Россия');
    expect(friendsHomeLabel('Тестовый Автор', 'Россия')).toBe('Дом · Тестовый Автор, Россия');
  });
});
