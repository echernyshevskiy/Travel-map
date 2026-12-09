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

// ---------- исправления по проверке кода ----------
const flightE = (id, a, b, from, to, dateFrom) => ({
  id,
  type: 'route',
  activity: 'flight',
  name: `${a} — ${b}`,
  year: +dateFrom.slice(0, 4),
  month: +dateFrom.slice(5, 7),
  dateFrom,
  status: 'visited',
  color: '#3F5240',
  photos: [],
  airports: [a, b],
  distanceKm: 1000,
  waypointNames: [a === 'DME' ? 'Москва' : 'Доха', b === 'DOH' ? 'Доха' : 'Бангкок'],
  waypointCoords: [from, to],
  waypointCountryKeys: [a === 'DME' ? 'Russia' : 'Qatar', b === 'DOH' ? 'Qatar' : 'Thailand'],
  coordsEncoded: '_p~iF~ps|U_ulLnnqC'
});

test('перелёты: проверка данных не трогает аэропорты, пересадка — не страна', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const entries = [
    flightE('f1', 'DME', 'DOH', [55.41, 37.9], [25.27, 51.61], '2025-03-01'),
    flightE('f2', 'DOH', 'BKK', [25.27, 51.61], [13.69, 100.75], '2025-03-02')
  ];
  const { errors } = await openApp(page, { entries });
  const d = await page.evaluate(() => {
    const x = computeDiagnostics();
    return {
      offCenter: x.offCenter.length,
      missing: x.missingCountryYears.map(m => m.countryKey || m.key || m.year),
      noWp: x.routesNoWpCountry.length,
      mismatch: x.countryMismatches.length
    };
  });
  expect(d.offCenter).toBe(0);
  expect(d.missing).toEqual([]);
  expect(d.noWp).toBe(0);
  // перестроить перелёт по дорогам нельзя
  const rebuilt = await page.evaluate(async () => (await rebuildRouteGeometry(allEntries[0], allEntries[0].waypointNames)).rebuilt);
  expect(rebuilt).toBe(false);
  await expectNoErrors(errors);
});

test('правка: поход не становится перелётом; «Отменить» возвращает номер рейса', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const hike = {
    id: 'h1',
    type: 'route',
    activity: 'hiking',
    name: 'Поход',
    year: 2024,
    month: 7,
    status: 'visited',
    color: '#3F5240',
    photos: [],
    distanceKm: 12,
    coordsEncoded: '_p~iF~ps|U_ulLnnqC'
  };
  const fl = { ...flightE('f1', 'DME', 'DOH', [55.41, 37.9], [25.27, 51.61], '2025-03-01'), flightNo: 'QR 830' };
  const { errors } = await openApp(page, { entries: [hike, fl] });
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'h1')));
  expect(await page.locator('#fieldActivity option[value="flight"]').isDisabled()).toBe(true);
  // даже если значение подставить в обход списка — сохранится прежнее занятие
  await page.evaluate(() => (document.getElementById('fieldActivity').value = 'flight'));
  await page.click('#saveBtn');
  await expect.poll(() => page.evaluate(() => allEntries.find(e => e.id === 'h1').activity)).toBe('hiking');
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'f1')));
  await page.fill('#fieldFlightNo', 'QR 999');
  await page.click('#saveBtn');
  await expect.poll(() => page.evaluate(() => allEntries.find(e => e.id === 'f1').flightNo)).toBe('QR 999');
  await page.evaluate(() => undoLastAction());
  await expect.poll(() => page.evaluate(() => allEntries.find(e => e.id === 'f1').flightNo)).toBe('QR 830');
  // после правки перелёта у новой записи «Перелёт» снова доступен
  await page.evaluate(() => exitEditMode(true));
  expect(await page.locator('#fieldActivity option[value="flight"]').isDisabled()).toBe(false);
  await expectNoErrors(errors);
});

test('экспорт GPX: перелёт через линию перемены дат — долготы в пределах, два куска', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const { errors } = await openApp(page, { entries: [] });
  const r = await page.evaluate(() => {
    const a = [35.77, 140.39],
      b = [37.62, -122.38];
    allEntries.push({
      id: 'p1',
      type: 'route',
      activity: 'flight',
      name: 'Токио — Сан-Франциско',
      year: 2024,
      status: 'visited',
      color: '#3F5240',
      photos: [],
      airports: ['NRT', 'SFO'],
      distanceKm: 8200,
      waypointNames: ['Токио', 'Сан-Франциско'],
      waypointCoords: [a, b],
      waypointCountryKeys: ['Japan', 'United States of America'],
      coordsEncoded: encodePolyline(greatCircle(a, b, 64))
    });
    const xml = buildGpx().xml;
    const lons = [...xml.matchAll(/lon="([-\d.]+)"/g)].map(m => +m[1]);
    return { max: Math.max(...lons), min: Math.min(...lons), segs: (xml.match(/<trkseg>/g) || []).length };
  });
  expect(r.max).toBeLessThanOrEqual(180);
  expect(r.min).toBeGreaterThanOrEqual(-180);
  expect(r.segs).toBe(2);
  await expectNoErrors(errors);
});

test('Esc в окне «Добавить или заменить?» — отмена загрузки', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const { errors } = await openApp(page);
  await page.setInputFiles('#importInput', {
    name: 'b.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        entries: [{ id: 'n1', type: 'country', name: 'Грузия', countryKey: 'Georgia', year: 2020, status: 'visited', color: '#A6592E', photos: [] }]
      })
    )
  });
  await expect(page.locator('#importModeModal')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#importModeModal')).toBeHidden();
  await expect(page.locator('.toast').last()).toContainText('Загрузка отменена');
  expect(await page.locator('#importInput').inputValue()).toBe('');
  await expectNoErrors(errors);
});

test('импорт истории: снятая галочка не возвращается при перерисовке', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const { errors } = await openApp(page, { entries: [], home: true });
  await page.evaluate(() => document.getElementById('openPhotoImportBtn').click());
  await page.locator('[data-imp-tab="gtl"]').click();
  await page.setInputFiles('#gtlInput', path.join(__dirname, 'fixtures', 'timeline-android.json'));
  await expect(page.locator('.gtl-trip')).toHaveCount(2);
  const key = await page.locator('[data-gtl-name]').evaluateAll(els => els.find(e => e.value === 'Казань').dataset.gtlName);
  const kazan = page.locator(`[data-gtl-p="${key}"]`);
  await expect(kazan).toBeChecked();
  await kazan.uncheck();
  const country = page.locator('[data-gtl-c]').first();
  await country.uncheck();
  await page.evaluate(() => renderGtl());
  await expect(page.locator(`[data-gtl-p="${key}"]`)).not.toBeChecked();
  await expect(page.locator('[data-gtl-c]').first()).not.toBeChecked();
  await page.locator('#gtlApply').click();
  const names = await page.evaluate(() => allEntries.map(e => e.name));
  expect(names).not.toContain('Казань');
  expect(names).not.toContain('Грузия');
  await expectNoErrors(errors);
});

test('«общий вид» на компьютере забывает место, а не запоминает прежнее', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'на телефоне — свой стартовый вид');
  const { errors } = await openApp(page);
  await page.evaluate(() => map.setZoom(map.getZoom() + 3, { animate: false }));
  await page.click('#resetViewBtn');
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({ saved: localStorage.getItem('travel-map-mapview'), at: atStartView(), z: map.getZoom(), sz: startView.z }));
  expect(r.saved).toBeNull();
  expect(r.at).toBe(true);
  expect(r.sz).toBe(r.z);
  await expectNoErrors(errors);
});
