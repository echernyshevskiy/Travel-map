import { describe, it, expect } from 'vitest';
import { storyReadingLine, nearestCard } from '../../src/lib/story-focus.js';

describe('storyReadingLine — линия чтения «Истории» (v3.26)', () => {
  it('в начале ленты и без прокрутки — у верхнего края: активна первая остановка', () => {
    expect(storyReadingLine(0, 0, 900)).toBe(0);
    expect(storyReadingLine(0, 5000, 900)).toBe(0);
  });
  it('после первых движений прокрутки — около трети высоты', () => {
    expect(storyReadingLine(300, 9000, 900)).toBeCloseTo(300 + 600 * (300 / 9000));
  });
  it('в конце прокрутки — у нижнего края', () => {
    expect(storyReadingLine(500, 500, 900)).toBe(900);
  });
  it('только опускается вместе с прокруткой и не выходит за края', () => {
    let prev = -1;
    for (let t = 0; t <= 500; t += 5) {
      const y = storyReadingLine(t, 500, 900);
      expect(y).toBeGreaterThanOrEqual(prev);
      prev = y;
    }
    expect(storyReadingLine(250, 500, 900)).toBe(600);
    expect(storyReadingLine(-40, 500, 900)).toBe(0);
    expect(storyReadingLine(800, 500, 900)).toBe(900);
  });
});

describe('nearestCard — какая остановка активна', () => {
  // три карточки, все видны целиком (компьютер, остановок мало)
  const cards = [
    { top: 40, bottom: 240 },
    { top: 284, bottom: 484 },
    { top: 528, bottom: 728 }
  ];
  it('карточка, через которую проходит линия', () => {
    expect(nearestCard(cards, 300)).toBe(1);
    expect(nearestCard(cards, 700)).toBe(2);
  });
  it('линия в промежутке — ближайшая краем', () => {
    expect(nearestCard(cards, 250)).toBe(0);
    expect(nearestCard(cards, 280)).toBe(1);
  });
  it('при равенстве — верхняя', () => {
    expect(nearestCard(cards, 262)).toBe(0);
  });
  it('линия ниже всех — последняя; карточек нет — -1', () => {
    expect(nearestCard(cards, 900)).toBe(2);
    expect(nearestCard([], 100)).toBe(-1);
    expect(nearestCard(null, 100)).toBe(-1);
  });
  it('все видны целиком: раньше активной навсегда оставалась первая, теперь линия доходит до каждой', () => {
    const maxScroll = 200;
    const picked = [0, 50, 200].map(top => {
      const y = storyReadingLine(top, maxScroll, 800);
      return nearestCard(
        cards.map(c => ({ top: c.top - top, bottom: c.bottom - top })),
        y
      );
    });
    expect(picked).toEqual([0, 1, 2]);
    expect(nearestCard(cards, storyReadingLine(0, 0, 800))).toBe(0);
  });
});
