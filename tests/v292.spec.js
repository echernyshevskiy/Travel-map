// v2.92: проверка данных — «Перелёт без поездки»: перелёты, рядом с которыми
// по датам есть поездка, предлагается к ней привязать (по одному или все
// уверенные разом); место в поездке — по дате
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const city = (id, name, lat, lng, trip, year, month, dateFrom, dateTo, tripOrder) => ({
  id,
  type: 'city',
  name,
  lat,
  lng,
  countryKey: 'Turkey',
  trip,
  tripOrder,
  year,
  month,
  ...(dateFrom ? { dateFrom } : {}),
  ...(dateTo ? { dateTo } : {}),
  status: 'visited',
  color: '#3F5240',
  photos: []
});
const flight = (id, a, b, year, month, dateFrom) => ({
  id,
  type: 'route',
  activity: 'flight',
  name: `${a} — ${b}`,
  year,
  month,
  ...(dateFrom ? { dateFrom } : {}),
  status: 'visited',
  color: '#3F5240',
  photos: [],
  airports: [a, b],
  distanceKm: 1750,
  waypointNames: [a, b],
  waypointCoords: [
    [55.97, 37.41],
    [41.26, 28.74]
  ],
  waypointCountryKeys: ['Russia', 'Turkey'],
  coordsEncoded: '_p~iF~ps|U_ulLnnqC'
});
const data = () => [
  city('c1', 'Стамбул', 41.01, 28.98, 'Стамбул', 2025, 6, '2025-06-12', '2025-06-16', 1),
  city('c2', 'Анкара', 39.93, 32.86, 'Стамбул', 2025, 6, '2025-06-16', '2025-06-17', 2),
  // старая поездка — только месяц
  city('c3', 'Анталья', 36.9, 30.7, 'Анталья', 2015, 8, null, null, 1),
  flight('f1', 'SVO', 'IST', 2025, 6, '2025-06-12'),
  flight('f2', 'ESB', 'SVO', 2025, 6, '2025-06-18'),
  flight('f3', 'SVO', 'AYT', 2015, 8, '2015-08-03'),
  // за 5 дней до начала: предлагается, но не в «привязать все»
  flight('f4', 'SVO', 'IST', 2025, 6, '2025-06-07'),
  // далеко от всех поездок — не предлагается
  flight('f5', 'SVO', 'LED', 2024, 2, '2024-02-02')
];
const openDiag = page =>
  page.evaluate(() => {
    renderDiagnostics();
    document.getElementById('diagnosticsModal').style.display = 'flex';
  });

test('перелёт без поездки: привязать все уверенные, по одному и «не из поездки»', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const { errors } = await openApp(page, { entries: data() });
  await openDiag(page);
  const rows = page.locator('[data-flighttrip]');
  await expect(rows).toHaveCount(4);
  const meta = await page.locator('.diag-row:has([data-flighttrip])').allTextContents();
  expect(meta.join('\n')).toContain('5 дн. до начала поездки');
  expect(meta.join('\n')).toContain('тот же месяц, у поездки нет точных дат');
  expect(meta.join('\n')).not.toContain('SVO → LED');
  // перелёты, для которых есть поездка, не предлагаются собрать в новую
  expect(await page.evaluate(() => computeDiagnostics().tripSuggestions.flatMap(s => s.entries.map(e => e.id)))).not.toContain('f1');
  await expect(page.locator('#flightTripAllBtn')).toHaveText('Привязать все 3 — в датах поездки ± 2 дня');
  await page.click('#flightTripAllBtn');
  await expect
    .poll(() => page.evaluate(() => ['f1', 'f2', 'f3', 'f4'].map(id => allEntries.find(e => e.id === id).trip || '')))
    .toEqual(['Стамбул', 'Стамбул', 'Анталья', '']);
  // по порядку дат: вылет — перед Стамбулом, обратно — после Анкары
  const order = await page.evaluate(() =>
    allEntries
      .filter(e => e.trip === 'Стамбул')
      .sort((a, b) => a.tripOrder - b.tripOrder)
      .map(e => e.id)
  );
  expect(order).toEqual(['f1', 'c1', 'c2', 'f2']);
  // остался один — за 5 дней до начала; «не из поездки» — скрыть
  await expect(rows).toHaveCount(1);
  await page.click('[data-flightnotrip="0"]');
  await expect(rows).toHaveCount(0);
  expect(await page.evaluate(() => allEntries.find(e => e.id === 'f4').trip)).toBeFalsy();
  // вернуть скрытое
  await page.click('#restorePairsBtn');
  await expect(rows).toHaveCount(1);
  await page.click('[data-flighttrip="0"]');
  await expect.poll(() => page.evaluate(() => allEntries.find(e => e.id === 'f4').trip)).toBe('Стамбул');
  await expectNoErrors(errors);
});

test('привязку можно отменить одним действием', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const { errors } = await openApp(page, { entries: data() });
  await openDiag(page);
  await page.click('#flightTripAllBtn');
  await expect.poll(() => page.evaluate(() => allEntries.filter(e => e.activity === 'flight' && e.trip).length)).toBe(3);
  await page.locator('.toast button').last().click();
  await expect.poll(() => page.evaluate(() => allEntries.filter(e => e.activity === 'flight' && e.trip).length)).toBe(0);
  await expectNoErrors(errors);
});

test('перелёты не считаются городами; импорт истории: «уже есть» через Новый год, но не по перелёту', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const manila = { ...city('m1', 'Манила', 14.6, 120.98, 'Филиппины', 2017, 12, null, null, 1), countryKey: 'Philippines' };
  const { errors } = await openApp(page, {
    entries: [manila, flight('f1', 'SVO', 'IST', 2025, 6, '2025-06-12'), flight('f9', 'SVO', 'IST', 2025, 6, '2025-06-20')]
  });
  const r = await page.evaluate(() => {
    const v = allEntries.filter(e => e.status !== 'wishlist');
    return {
      cities: distinctCityKeys(getAllCityVisits(v)).size,
      // город с декабря 2017 — «уже есть» и для визита 3 января 2018
      manilaJan: gtlKnownPlace({ from: Date.parse('2018-01-03T10:00:00Z'), lat: 14.61, lng: 120.99, name: 'Manila' }),
      manilaMar: gtlKnownPlace({ from: Date.parse('2018-03-03T10:00:00Z'), lat: 14.61, lng: 120.99, name: 'Manila' }),
      // перелёт в Стамбул не делает Стамбул посещённым городом
      istanbul: gtlKnownPlace({ from: Date.parse('2025-06-13T10:00:00Z'), lat: 41.2, lng: 28.8, name: 'Стамбул' }),
      // два перелёта по одному маршруту в один месяц — не дубль
      dupes: computeDiagnostics().duplicateGroups.length
    };
  });
  expect(r).toEqual({ cities: 1, manilaJan: true, manilaMar: false, istanbul: false, dupes: 0 });
  await expectNoErrors(errors);
});
