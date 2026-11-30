// v2.93: импорт истории кладёт места в уже внесённую поездку на те же дни и
// ставит их по датам; у городов из истории — точные даты; проверка данных —
// «Одно место дважды»
const { test, expect } = require('@playwright/test');
const path = require('path');
const { openApp, expectNoErrors } = require('./helpers');

const city = (id, name, lat, lng, countryKey, trip, year, month, dateFrom, dateTo, tripOrder) => ({
  id,
  type: 'city',
  name,
  lat,
  lng,
  countryKey,
  ...(trip ? { trip, tripOrder } : {}),
  year,
  month,
  ...(dateFrom ? { dateFrom } : {}),
  ...(dateTo ? { dateTo } : {}),
  status: 'visited',
  color: '#3F5240',
  photos: []
});

test('импорт истории: поездка на те же дни уже есть — места добавляются в неё по датам', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  // в выгрузке (синтетика): Казань в мае 2024, Грузия 5–11 сентября 2024
  const entries = [city('t1', 'Тбилиси', 41.69, 44.8, 'Georgia', 'Грузия осенью', 2024, 9, '2024-09-05', '2024-09-07', 1)];
  const { errors } = await openApp(page, { entries });
  await page.evaluate(() => document.getElementById('openPhotoImportBtn').click());
  await page.locator('[data-imp-tab="gtl"]').click();
  await page.setInputFiles('#gtlInput', path.join(__dirname, 'fixtures', 'timeline-android.json'));
  await expect(page.locator('.gtl-trip')).toHaveCount(2);
  const georgia = page.locator('.gtl-trip', { hasText: 'Грузия — страна' });
  await expect(georgia.locator('[data-gtl-tripname]')).toHaveValue('Грузия осенью');
  await expect(georgia.locator('[data-gtl-trip]')).toBeChecked();
  await expect(georgia).toContainText('Эта поездка уже есть');
  const kazan = page.locator('.gtl-trip').filter({ hasNotText: 'Грузия — страна' });
  await expect(kazan).not.toContainText('Эта поездка уже есть');
  // безымянное место (без сети название не определить) — называем сами
  const names = await georgia.locator('[data-gtl-name]').evaluateAll(els => els.map(e => e.value));
  const i = names.findIndex(v => !v);
  if (i >= 0) await georgia.locator('[data-gtl-name]').nth(i).fill('Местиа');
  await page.locator('#gtlApply').click();
  await expect.poll(() => page.evaluate(() => allEntries.length)).toBeGreaterThan(1);
  const r = await page.evaluate(() =>
    allEntries
      .filter(e => e.type === 'city')
      .map(e => ({ name: e.name, trip: e.trip || '', from: e.dateFrom || '', to: e.dateTo || '', order: e.tripOrder, ym: `${e.year}-${e.month}` }))
  );
  const geo = r.filter(e => e.trip === 'Грузия осенью').sort((a, b) => a.order - b.order);
  // Тбилиси уже был (не задвоился), новое место — после него, с точными датами
  expect(geo.map(e => e.name)).toEqual(['Тбилиси', 'Местиа']);
  expect(geo[1].from).toBe('2024-09-08');
  expect(geo[1].to).toBe('2024-09-10');
  const kz = r.find(e => e.name === 'Казань');
  expect(kz).toMatchObject({ from: '2024-05-10', to: '2024-05-13', ym: '2024-5' });
  expect(kz.trip).not.toBe('Грузия осенью');
  await expectNoErrors(errors);
});

test('проверка данных: одно место дважды под разными названиями в один месяц', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const entries = [
    city('s1', 'Сочи', 43.585, 39.723, 'Russia', 'Юг', 2023, 6, null, null, 1),
    city('s2', 'Сочи (центр)', 43.59, 39.73, 'Russia', null, 2023, 6),
    // другой месяц — не пара
    city('s3', 'Хоста', 43.52, 39.87, 'Russia', null, 2023, 8),
    // то же название — это «Возможные дубли», не сюда
    city('s4', 'Сочи', 43.585, 39.723, 'Russia', null, 2023, 6),
    // далеко — не пара
    city('s5', 'Адлер', 43.43, 39.92, 'Russia', null, 2023, 6)
  ];
  const { errors } = await openApp(page, { entries });
  await page.evaluate(() => {
    renderDiagnostics();
    document.getElementById('diagnosticsModal').style.display = 'flex';
  });
  const rows = page.locator('.diag-row:has([data-samespot])');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Сочи');
  await expect(rows.first()).toContainText('Сочи (центр)');
  await expect(rows.first()).toContainText('км');
  await page.click('[data-samespot="0"]');
  await expect(rows).toHaveCount(0);
  await page.click('#restorePairsBtn');
  await expect(rows).toHaveCount(1);
  await expectNoErrors(errors);
});
