// v2.95: первый запуск. На пустой карте — подсказка с одним действием
// («Отметить первое место»), загрузкой из файла и сменой дома; после первой
// записи или крестика больше не показывается. Пустой список ведёт в форму, а не
// «к форме выше». Фильтр «Сообщество» виден, только когда сообщества есть в данных.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, sampleEntries } = require('./helpers');

test('пустая карта: подсказка ведёт в форму, после первой записи исчезает и не возвращается', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: [] });
  const card = page.locator('#mapWelcome');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Ваша карта пока пуста');
  await expect(page.locator('#mapWelcomeHome')).toHaveText('Москва, Россия');

  // v3.11: на компьютере форма уже открыта слева — кнопка появляется на другой вкладке
  if (info.project.name === 'desktop') await page.click('#stab-list');
  await page.locator('#mapWelcomeAdd').click();
  await expect(page.locator('#citySearch')).toBeFocused();

  // запись добавлена — подсказка уходит и помнит это
  await page.evaluate(() => {
    allEntries.push({ id: 'w1', type: 'city', name: 'Казань', lat: 55.79, lng: 49.12, countryKey: 'Russia', year: 2026, status: 'visited', photos: [] });
    rebuildAll();
  });
  await expect(card).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('travel-map-welcome'))).toBe('done');

  // даже если потом всё удалить
  await page.evaluate(() => {
    allEntries.length = 0;
    rebuildAll();
  });
  await expect(card).toBeHidden();
  await expectNoErrors(errors);
});

test('крестик прячет подсказку насовсем', async ({ page }) => {
  const { errors } = await openApp(page, { entries: [] });
  await page.locator('#mapWelcomeClose').click();
  await expect(page.locator('#mapWelcome')).toBeHidden();
  await page.reload();
  await expect(page.locator('#map')).toBeVisible();
  await expect(page.locator('#mapWelcome')).toBeHidden();
  await expectNoErrors(errors);
});

test('«изменить» у дома открывает настройку дома', async ({ page }) => {
  const { errors } = await openApp(page, { entries: [] });
  await page.locator('#mapWelcomeHomeBtn').click();
  await expect(page.locator('#homeEditor')).toBeVisible();
  await expect(page.locator('#homeSearch')).toBeFocused();
  await expectNoErrors(errors);
});

test('с записями подсказки нет', async ({ page }) => {
  const { errors } = await openApp(page);
  await expect(page.locator('#mapWelcome')).toBeHidden();
  await expectNoErrors(errors);
});

test('пустой список: кнопка «Добавить отметку» вместо «через форму выше»', async ({ page }) => {
  const { errors } = await openApp(page, { entries: [] });
  await page.evaluate(() => mnavShow('list'));
  const empty = page.locator('#entryList .empty-state');
  await expect(empty).toBeVisible();
  await expect(empty).not.toContainText('форму выше');
  await page.locator('#emptyAddBtn').click();
  await expect(page.locator('#citySearch')).toBeFocused();
  await expectNoErrors(errors);
});

test('фильтр «Сообщество» виден, только если сообщество есть в данных', async ({ page }) => {
  const entries = sampleEntries().map(e => ({ ...e, community: undefined }));
  const { errors } = await openApp(page, { entries });
  await expect(page.locator('#communityFilterSection')).toBeHidden();
  await page.evaluate(() => {
    allEntries[0].company = 'group';
    allEntries[0].community = 'power_of_running';
    rebuildAll();
  });
  await page.evaluate(() => mnavShow('filters'));
  await expect(page.locator('#communityFilterSection')).toBeVisible();
  await expectNoErrors(errors);
});
