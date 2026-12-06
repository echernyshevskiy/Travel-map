// v3.29: найденные перелёты из истории — аэропорт по стоянке до вылета и после
// посадки, если первая точка «полёта» записана уже в воздухе (Тиват, а не
// Дубровник); перелёт, который длился намного дольше прямого рейса, помечен
// «возможна пересадка» и не отмечен
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const visit = (from, to, ll) => ({ startTime: from, endTime: to, visit: { topCandidate: { placeLocation: { latLng: ll } } } });
const fly = (from, to, a, b) => ({ startTime: from, endTime: to, activity: { start: { latLng: a }, end: { latLng: b }, topCandidate: { type: 'FLYING' } } });
const fileOf = obj => ({ name: 'Timeline.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(obj)) });

test('аэропорт — по стоянке рядом; долгий перелёт — «возможна пересадка»', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const { errors } = await openApp(page, { entries: [] });
  // синтетика
  const timeline = {
    semanticSegments: [
      // отель в Которе, вылет: первая точка полёта — над морем между Тиватом и Дубровником
      visit('2025-06-10T12:00:00.000+02:00', '2025-06-12T07:00:00.000+02:00', '42.42°, 18.77°'),
      fly('2025-06-12T09:10:00.000+02:00', '2025-06-12T10:20:00.000+02:00', '42.5°, 18.45°', '44.82°, 20.31°'),
      visit('2025-06-12T11:30:00.000+02:00', '2025-06-14T09:00:00.000+02:00', '44.81°, 20.46°'),
      // Москва → Кейптаун одним «перелётом» за 22 часа: пересадка не записана
      visit('2019-01-04T10:00:00.000+03:00', '2019-01-04T20:00:00.000+03:00', '55.75°, 37.62°'),
      fly('2019-01-04T23:00:00.000+03:00', '2019-01-05T19:00:00.000+02:00', '55.97°, 37.41°', '-33.97°, 18.6°'),
      visit('2019-01-05T21:00:00.000+02:00', '2019-01-09T09:00:00.000+02:00', '-33.92°, 18.42°')
    ]
  };
  await page.evaluate(() => document.getElementById('openPhotoImportBtn').click());
  await page.locator('[data-imp-tab="flights"]').click();
  await page.setInputFiles('#fltGtlInput', fileOf(timeline));
  await expect(page.locator('.flt-row')).toHaveCount(2);
  const rows = await page.evaluate(() => fltCands.map(c => ({ r: `${c.a.code}-${c.b.code}`, on: c.checked, tr: !!c.transit })));
  expect(rows).toContainEqual({ r: 'TIV-BEG', on: true, tr: false });
  expect(rows).toContainEqual({ r: 'SVO-CPT', on: false, tr: true });
  await expect(page.locator('.flt-row', { hasText: 'SVO → CPT' })).toContainText('возможна пересадка');
  await expect(page.locator('#fltStatus')).toContainText('с пересадкой: 1');
  await expectNoErrors(errors);
});
