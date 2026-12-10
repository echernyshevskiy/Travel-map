// v3.02: новая страна — новая печать. После первой отметки страны на экране
// появляется печать с её номером и кнопкой «Открыть паспорт»; повторная
// поездка в знакомую страну обходится обычным сообщением о добавлении.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

async function addCountry(page, query, name) {
  await page.evaluate(() => document.querySelector('.type-btn[data-type="country"]').click());
  await page.fill('#countrySearch', query);
  await page.locator('#countrySuggest .suggest-item', { hasText: name }).first().click();
  await page.evaluate(() => document.getElementById('saveBtn').click());
}

test('новая страна — печать с номером; открывает паспорт на нужном развороте', async ({ page }, info) => {
  const { errors } = await openApp(page);
  if (info.project.name === 'phone') await page.click('[data-mtab-btn="add"]');
  const card = page.locator('#newStamp');
  await expect(card).toBeHidden();
  // в примерах посещены Грузия, Армения и дом (v3.16: дом — в числе стран) — Финляндия станет четвёртой
  await addCountry(page, 'Финл', 'Финляндия');
  await expect(card).toBeVisible();
  await expect(card.locator('.new-stamp-title')).toHaveText('Новая печать');
  await expect(card.locator('.new-stamp-text')).toHaveText('Финляндия — 4-я страна в паспорте.');
  await expect(card.locator('.stamp .stamp-name')).toHaveText('Финляндия');
  // v3.41: рядом с печатью — обычное сообщение: в нём «Отменить»
  await expect(page.locator('#toast')).toContainText('Страна Финляндия добавлена');
  await card.locator('.new-stamp-open').click();
  await expect(card).toBeHidden();
  await expect(page.locator('#passportModal')).toBeVisible();
  await expect(page.locator('#passportBook .stamp.stamp-fresh[data-country="Finland"]')).toBeVisible();
  await expectNoErrors(errors);
});

test('знакомая страна — без печати; закрытие и Esc убирают печать', async ({ page }, info) => {
  const { errors } = await openApp(page);
  if (info.project.name === 'phone') await page.click('[data-mtab-btn="add"]');
  const card = page.locator('#newStamp');
  await addCountry(page, 'Груз', 'Грузия');
  await expect(page.locator('#toast .toast-text')).toHaveText('Страна Грузия добавлена');
  await expect(card).toBeHidden();
  await addCountry(page, 'Финл', 'Финляндия');
  await expect(card).toBeVisible();
  await card.locator('.new-stamp-close').click();
  await expect(card).toBeHidden();
  await addCountry(page, 'Норв', 'Норвегия');
  await expect(card).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await expectNoErrors(errors);
});

test('первая страна и круглое число — свои слова; план стал поездкой — тоже печать', async ({ page }) => {
  const c = (id, countryKey, name, status = 'visited') => ({ id, type: 'country', name, countryKey, year: 2024, status, photos: [], color: '#A6592E' });
  const { errors } = await openApp(page, { entries: [c('w1', 'Japan', 'Япония', 'wishlist')] });
  // план «Япония» отмечаем посещённым через окно «Когда вы там были?»
  // окно ждёт ответа — промис не ждём, иначе evaluate повиснет
  await page.evaluate(() => {
    upgradeToVisited('w1');
  });
  await page.click('#visitedApply');
  const card = page.locator('#newStamp');
  await expect(card.locator('.new-stamp-title')).toHaveText('Первая печать');
  await expect(card.locator('.new-stamp-text')).toHaveText('Япония открывает ваш паспорт.');
  // «Отменить» снимает и печать
  await page.click('#undoDeleteBtn');
  await expect(card).toBeHidden();
  await expectNoErrors(errors);
});

// v3.16: дом — в числе стран, поэтому пятая — уже четвёртая печать
test('пятая страна — веха', async ({ page }, info) => {
  const c = (id, countryKey, name) => ({ id, type: 'country', name, countryKey, year: 2024, status: 'visited', photos: [], color: '#A6592E' });
  const { errors } = await openApp(page, {
    entries: [c('a', 'Georgia', 'Грузия'), c('b', 'Armenia', 'Армения'), c('c', 'France', 'Франция')]
  });
  if (info.project.name === 'phone') await page.click('[data-mtab-btn="add"]');
  await addCountry(page, 'Финл', 'Финляндия');
  const card = page.locator('#newStamp');
  await expect(card).toHaveClass(/is-milestone/);
  await expect(card.locator('.new-stamp-title')).toHaveText('5 стран!');
  await expectNoErrors(errors);
});
