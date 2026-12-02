// v3.08: понятные тексты. Раньше: «Удалить 1 выбранных записей?», «Сохранено: 3 записей»,
// подсказка «Россия — домашний регион» при любом доме, «линия маршрута не перестраивается»
// (на деле перестраивается), «кликните» на телефоне.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const base = { photos: [], purpose: 'tourism', status: 'visited' };
const entries = [
  { ...base, id: 'v308_ge', type: 'country', name: 'Грузия', year: 2023, month: 5, countryKey: 'Georgia', color: '#A6592E' },
  { ...base, id: 'v308_kzn', type: 'city', name: 'Казань', year: 2024, month: 7, lat: 55.79, lng: 49.12, countryKey: 'Russia' },
  { ...base, id: 'v308_tver', type: 'city', name: 'Тверь', year: 2022, month: 1, lat: 56.86, lng: 35.9, countryKey: 'Russia' }
];

test('подтверждение удаления из таблицы склоняется', async ({ page }) => {
  const { errors } = await openApp(page, { entries, races: [] });
  await page.evaluate(() => document.getElementById('openTableBtn').click());
  await page.locator('.row-checkbox').first().check();
  // окно подтверждения закрываем сразу в обработчике: иначе нажатие ждёт ответа и тест виснет
  let asked = null;
  page.once('dialog', d => {
    asked = d.message();
    d.dismiss();
  });
  await page.evaluate(() => document.getElementById('bulkDelete').click());
  await expect.poll(() => asked).toBe('Удалить выбранное: 1 запись?');
  await expect.poll(() => page.evaluate(() => allEntries.length)).toBe(3);
  await expectNoErrors(errors);
});

test('скачивание копии называет число записей правильно', async ({ page }) => {
  const { errors } = await openApp(page, { entries, races: [] });
  await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('exportBtn').click())]);
  await expect(page.locator('#toast')).toHaveText('Файл скачан: 3 записи');
  await expectNoErrors(errors);
});

test('подсказки формы: дом по настройке, без «кликните», правда про линию маршрута', async ({ page }) => {
  const { errors } = await openApp(page, { entries, races: [] });
  await expect(page.locator('#homeCountryHint')).toHaveText(/^Россия — ваш дом/);
  const html = await page.evaluate(() => document.getElementById('addEntrySection').textContent);
  expect(html).not.toMatch(/[Кк]лик/);
  expect(html).not.toContain('не перестраивается');
  await expectNoErrors(errors);
});

test('в пустой карте скачивать нечего — сказано, что сделать', async ({ page }) => {
  const { errors } = await openApp(page, { entries: [], races: [] });
  await page.evaluate(() => document.getElementById('exportBtn').click());
  await expect(page.locator('#toast')).toHaveText('Пока нечего скачивать — сначала отметьте хотя бы одно место');
  await expectNoErrors(errors);
});
