// v3.53: черновик новой записи переживает перезагрузку (F55), точки остановок
// не забивают общий вид (F52), мелкие кнопки под палец на телефоне
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { openApp, expectNoErrors, sampleEntries, encodePolyline, ROOT } = require('./helpers');

const KEY = 'travel-map-add-draft';
const isPhone = info => info.project.name === 'phone';

const addTab = page => page.evaluate(() => mnavShow('add'));
const stored = page => page.evaluate(k => localStorage.getItem(k), KEY);
async function reload(page) {
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await addTab(page);
}
async function typeCity(page) {
  await addTab(page);
  await page.locator('#citySearch').fill('Казань');
  await page.locator('#citySuggest .suggest-item').first().click();
  await page.locator('#formMoreToggle').click();
  await page.locator('#fieldNotes').fill('Кремль вечером <img src=x onerror=alert(1)>');
  await page.locator('#fieldTrip').fill('Волга');
  await page.locator('#fieldPurpose').selectOption('business');
  await page.locator('#fieldYear').fill('2021');
  await page.locator('#fieldMonth').selectOption('7');
  await page.locator('#fieldHidden').check();
}

test('черновик города переживает перезагрузку, очищается кнопкой', async ({ page }) => {
  const { errors } = await openApp(page);
  await typeCity(page);
  await reload(page); // раньше задержки: запись при уходе со страницы
  await expect(page.locator('#draftNote')).toBeVisible();
  await expect(page.locator('#draftNote')).toContainText('черновик');
  await expect(page.locator('#citySelectedTag')).toContainText('Казань');
  await expect(page.locator('#fieldName')).toHaveValue('Казань');
  await expect(page.locator('#fieldCityCountry')).toHaveValue('Russia');
  await expect(page.locator('#fieldNotes')).toHaveValue('Кремль вечером <img src=x onerror=alert(1)>');
  await expect(page.locator('#fieldTrip')).toHaveValue('Волга');
  await expect(page.locator('#fieldPurpose')).toHaveValue('business');
  await expect(page.locator('#fieldYear')).toHaveValue('2021');
  await expect(page.locator('#fieldMonth')).toHaveValue('7');
  await expect(page.locator('#fieldHidden')).toBeChecked();
  page.once('dialog', d => d.accept());
  await page.locator('#draftClearBtn').click();
  await expect(page.locator('#draftNote')).toBeHidden();
  await expect(page.locator('#fieldNotes')).toHaveValue('');
  await expect(page.locator('#citySelectedTag')).toBeEmpty();
  expect(await stored(page)).toBe(null);
  await reload(page);
  await expect(page.locator('#draftNote')).toBeHidden();
  await expectNoErrors(errors);
});

test('страна и маршрут по городам восстанавливаются', async ({ page }) => {
  const { errors } = await openApp(page);
  await addTab(page);
  await page.locator('.type-btn[data-type="country"]').click();
  await page.locator('#countrySearch').fill('Арген');
  await page.locator('#countrySuggest .suggest-item').first().click();
  await page.locator('.type-btn[data-status="wishlist"]').click();
  await reload(page);
  await expect(page.locator('.type-btn[data-type="country"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#countrySelectedTag')).toContainText('Аргентина');
  await expect(page.locator('.type-btn[data-status="wishlist"]')).toHaveAttribute('aria-pressed', 'true');

  await page.locator('.type-btn[data-type="route"]').click();
  await page.locator('.type-btn[data-source="cities"]').click();
  for (const city of ['Казань', 'Самара']) {
    await page.locator('#routeCitySearch').fill(city);
    await page.locator('#routeCitySuggest .suggest-item').first().click();
  }
  await reload(page);
  await expect(page.locator('.type-btn[data-type="route"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.type-btn[data-source="cities"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#routeWaypointsList .waypoint-name')).toHaveText(['Казань', 'Самара']);
  await expect(page.locator('#fieldActivity')).toHaveValue('roadtrip');
  await expectNoErrors(errors);
});

test('GPX в черновике не хранится — названы файлы для повторного выбора', async ({ page }) => {
  const { errors } = await openApp(page);
  await addTab(page);
  await page.locator('.type-btn[data-type="route"]').click();
  const gpx = '<?xml version="1.0"?><gpx><trk><trkseg><trkpt lat="55.1" lon="37.1"/><trkpt lat="55.2" lon="37.2"/></trkseg></trk></gpx>';
  await page.locator('#gpxInput').setInputFiles({ name: 'progulka.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpx) });
  await expect(page.locator('#fileDrop')).toContainText('progulka.gpx');
  await reload(page);
  await expect(page.locator('#draftNote')).toContainText('выберите заново: progulka.gpx');
  expect((await stored(page)).includes('55.1')).toBe(false);
  await expectNoErrors(errors);
});

test('пустая форма и умолчания — не черновик; сохранение убирает черновик', async ({ page }) => {
  const { errors } = await openApp(page);
  await addTab(page);
  await page.locator('.type-btn[data-type="country"]').click();
  await page.locator('#fieldYear').fill('2020');
  await page.locator('#fieldMonth').selectOption('3');
  await page.evaluate(() => addDraftWrite());
  expect(await stored(page)).toBe(null);

  await page.locator('#countrySearch').fill('Арген');
  await page.locator('#countrySuggest .suggest-item').first().click();
  await expect.poll(() => stored(page)).not.toBe(null);
  await page.locator('#saveBtn').click();
  await expect.poll(() => stored(page)).toBe(null);
  await reload(page);
  await expect(page.locator('#draftNote')).toBeHidden();
  await expectNoErrors(errors);
});

test('сохранение не удалось — черновик остаётся', async ({ page }) => {
  const { errors } = await openApp(page);
  await typeCity(page);
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'travel-map-data') throw new DOMException('нет места', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  });
  await page.locator('#saveBtn').click();
  await expect(page.locator('#toast')).toContainText('Не удалось сохранить');
  await page.evaluate(() => addDraftWrite()); // очищенная форма черновик не затирает
  await reload(page);
  await expect(page.locator('#fieldName')).toHaveValue('Казань');
  await expect(page.locator('#fieldTrip')).toHaveValue('Волга');
  await expectNoErrors(errors);
});

test('правка записи не трогает черновик и не подмешивает свои значения', async ({ page }) => {
  const { errors } = await openApp(page);
  await typeCity(page);
  await expect.poll(async () => (await stored(page)) || '').toContain('Волга');
  const before = await stored(page);
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'ci_so')));
  await expect(page.locator('#draftNote')).toBeHidden();
  await page.locator('#fieldYear').fill('1999');
  await page.evaluate(() => addDraftWrite());
  expect(await stored(page)).toBe(before);
  await page.locator('#cancelEditBtn').click();
  await addTab(page);
  await expect(page.locator('#fieldName')).toHaveValue('Казань');
  await expect(page.locator('#fieldTrip')).toHaveValue('Волга');
  await expect(page.locator('#fieldNotes')).toHaveValue(/Кремль/);
  await expect(page.locator('#draftNote')).toBeVisible();
  expect(await stored(page)).toBe(before);

  // без черновика выход из правки — к чистой форме, как раньше
  page.once('dialog', d => d.accept());
  await page.locator('#draftClearBtn').click();
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'ci_so')));
  await page.locator('#saveBtn').click();
  await expect(page.locator('#fieldName')).toHaveValue('');
  expect(await stored(page)).toBe(null);
  await expectNoErrors(errors);
});

test('испорченный черновик и недоступная запись не ломают запуск и сохранение', async ({ page, consoleErrors }) => {
  consoleErrors.allow('хранилище переполнено: travel-map-add-draft');
  consoleErrors.allow('Черновик не читается');
  const { errors } = await openApp(page);
  for (const raw of ['{oops', '{"v":9}', '{"v":1,"type":"city","fields":{},"waypoints":[null,{"name":5}],"city":{"lat":"x"}}']) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, raw]);
    await reload(page);
    await expect(page.locator('#entryList')).toContainText('Казань');
  }
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'travel-map-add-draft') throw new DOMException('нет места', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  });
  await reload(page);
  await page.locator('.type-btn[data-type="country"]').click();
  await page.locator('#countrySearch').fill('Арген');
  await page.locator('#countrySuggest .suggest-item').first().click();
  const before = await page.evaluate(() => allEntries.length);
  await page.locator('#saveBtn').click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('travel-map-data')).entries.length)).toBe(before + 1);
  await expectNoErrors(errors);
});

test('вторая вкладка: сохранённый в первой черновик не возвращается', async ({ page, context }) => {
  const { errors } = await openApp(page);
  await typeCity(page);
  await expect.poll(async () => (await stored(page)) || '').toContain('Волга');
  const other = await context.newPage();
  await openApp(other);
  await addTab(other);
  await expect(other.locator('#fieldTrip')).toHaveValue('Волга');
  await page.locator('#saveBtn').click();
  await expect.poll(() => stored(page)).toBe(null);
  await expect(other.locator('#draftNote')).toBeHidden();
  await other.close({ runBeforeUnload: true });
  expect(await stored(page)).toBe(null);
  await expectNoErrors(errors);
});

test('черновик не попадает в резервную копию и версию для друзей', async ({ page }) => {
  const html = path.join(os.tmpdir(), `tm-v353-${process.pid}-${Date.now()}.html`);
  execFileSync('node', [path.join(ROOT, 'scripts/build-friends.mjs'), '--data', path.join(ROOT, 'tests/fixtures/friends-sample.json'), '--out', html]);
  const { errors } = await openApp(page);
  await typeCity(page);
  await expect.poll(async () => (await stored(page)) || '').toContain('Волга');
  const mine = await stored(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('exportBtn').click())]);
  expect(fs.readFileSync(await download.path(), 'utf8')).not.toContain('Волга');

  const friend = await page.context().newPage();
  await openApp(friend, { build: 'friends', friendsHtml: html });
  await expect(friend.locator('#draftNote')).toBeHidden();
  expect(await friend.locator('#fieldTrip').inputValue()).toBe('');
  await friend.close({ runBeforeUnload: true });
  expect(await stored(page)).toBe(mine);
  fs.rmSync(html, { force: true });
  await expectNoErrors(errors);
});

test('поля на телефоне при открытой клавиатуре видны', async ({ page }, info) => {
  test.skip(!isPhone(info), 'только телефон');
  const { errors } = await openApp(page);
  await typeCity(page);
  await reload(page);
  await page.setViewportSize({ width: 412, height: 420 });
  for (const sel of ['#fieldName', '#fieldNotes']) {
    await page.locator(sel).focus();
    await expect(page.locator(sel)).toBeInViewport();
  }
  await expectNoErrors(errors);
});

// сохранение записи не удаётся, пока выставлен window.__full
const breakSaving = page =>
  page.evaluate(() => {
    const set = Storage.prototype.setItem;
    window.__full = true;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'travel-map-data' && window.__full) throw new DOMException('нет места', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  });
// как сохраняется то, что не прошло: сразу, после очистки кэша или в хранилище окружения
const laterSaves = {
  браузер: () => {
    window.__full = false;
  },
  'повтор после переполнения': () => {
    const set = Storage.prototype.setItem;
    let left = 1;
    Storage.prototype.setItem = function (k, v) {
      window.__full = k === 'travel-map-data' && left-- > 0;
      return set.call(this, k, v);
    };
  },
  'хранилище окружения': () => {
    window.storage = { get: async () => null, set: async () => true };
  }
};
for (const [how, repair] of Object.entries(laterSaves)) {
  test(`после сбоя прошло другое сохранение (${how}) — черновика-дубля нет`, async ({ page }) => {
    const { errors } = await openApp(page);
    await typeCity(page);
    await breakSaving(page);
    await page.locator('#saveBtn').click();
    await expect(page.locator('#toast')).toContainText('Не удалось сохранить');
    expect(await stored(page)).toContain('Казань');
    await page.evaluate(repair);
    expect(await page.evaluate(() => saveData())).toBe(true);
    expect(await stored(page)).toBe(null);
    await page.locator('#fieldTrip').fill('Ока'); // набранное дальше снова пишется
    await expect.poll(async () => (await stored(page)) || '').toContain('Ока');
    expect(await stored(page)).not.toContain('Казань');
    await expectNoErrors(errors);
  });
}

test('после сбоя черновик другой вкладки не удаляется; набранное переживает правку', async ({ page }) => {
  const { errors } = await openApp(page);
  await typeCity(page);
  await breakSaving(page);
  await page.locator('#saveBtn').click();
  await expect(page.locator('#toast')).toContainText('Не удалось сохранить');
  await page.locator('#fieldTrip').fill('Ока');
  await page.evaluate(k => localStorage.setItem(k, 'чужой черновик'), KEY);
  await page.evaluate(() => {
    window.__full = false;
    return saveData();
  });
  expect(await stored(page)).not.toBe(null);
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'ci_so')));
  await page.locator('#cancelEditBtn').click();
  await expect(page.locator('#fieldTrip')).toHaveValue('Ока');
  await expectNoErrors(errors);
});

test('правка, открытая пока строится маршрут: сохранённый маршрут в форму не возвращается', async ({ page }) => {
  const { errors } = await openApp(page);
  await addTab(page);
  await page.locator('.type-btn[data-type="route"]').click();
  await page.locator('.type-btn[data-source="cities"]').click();
  for (const city of ['Казань', 'Самара']) {
    await page.locator('#routeCitySearch').fill(city);
    await page.locator('#routeCitySuggest .suggest-item').first().click();
  }
  let answer;
  const road = new Promise(done => (answer = done));
  await page.route('**/router.project-osrm.org/**', async r => {
    await road; // «Строим маршрут…», пока тест не отпустит
    await r.fulfill({ status: 200, contentType: 'application/json', body: '{"code":"NoRoute"}' });
  });
  const before = await page.evaluate(() => allEntries.length);
  await page.locator('#saveBtn').click();
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'ci_so')));
  answer();
  await expect.poll(() => page.evaluate(() => allEntries.length)).toBe(before + 1);
  await expect.poll(() => stored(page)).toBe(null);
  await page.evaluate(() => exitEditMode());
  await expect(page.locator('#draftNote')).toBeHidden();
  await expect(page.locator('#routeWaypointsList .waypoint-name')).toHaveCount(0);
  await expectNoErrors(errors);
});

const track = name => ({
  name,
  mimeType: 'application/gpx+xml',
  buffer: Buffer.from('<?xml version="1.0"?><gpx><trk><trkseg><trkpt lat="55.1" lon="37.1"/><trkpt lat="55.2" lon="37.2"/></trkseg></trk></gpx>')
});
async function draftWithTracks(page, names) {
  await addTab(page);
  await page.locator('.type-btn[data-type="route"]').click();
  await page.locator('#gpxInput').setInputFiles(names.map(track));
  await expect(page.locator('#fileDrop')).toContainText(names.length > 1 ? 'суммарно' : names[0]);
  await reload(page);
  await expect(page.locator('#draftNote')).toContainText(`выберите заново: ${names.join(', ')}`);
}

test('треки выбраны заново — строка больше не просит; выбраны не все — называет остальные', async ({ page }) => {
  const { errors } = await openApp(page);
  await draftWithTracks(page, ['a.gpx', 'b.gpx']);
  const note = page.locator('#draftNoteText');
  await page.locator('#gpxInput').setInputFiles([track('a.gpx')]);
  await expect(note).toContainText('Ещё не выбраны: b.gpx');
  await reload(page); // невыбранный не забыт
  await expect(note).toContainText('a.gpx, b.gpx');
  await page.locator('#gpxInput').setInputFiles([track('a.gpx'), track('b.gpx')]);
  await expect(note).toHaveText('Это черновик — запись ещё не сохранена.');
  await page.locator('#gpxInput').setInputFiles([track('другой.gpx')]);
  await expect(note).toHaveText('Это черновик — запись ещё не сохранена.');
  await expectNoErrors(errors);
});

test('новая запись с карты или из поиска не просит треки прежнего черновика', async ({ page }) => {
  const { errors } = await openApp(page);
  await draftWithTracks(page, ['a.gpx']);
  await page.evaluate(() => prefillCityForm('Казань', L.latLng(55.79, 49.12), 'Russia'));
  await expect(page.locator('#draftNote')).toBeHidden();
  await expect.poll(async () => (await stored(page)) || '').toContain('Казань');
  expect(await stored(page)).not.toContain('a.gpx');
  await reload(page);
  await expect(page.locator('#draftNote')).toBeVisible();
  await expect(page.locator('#draftNote')).not.toContainText('a.gpx');
  await expectNoErrors(errors);
});

// ---------- точки остановок (F52) ----------
const route = (id, trip, pts, extra) => ({
  id,
  type: 'route',
  name: id,
  year: 2024,
  color: '#3F5240',
  status: 'visited',
  photos: [],
  activity: 'roadtrip',
  trip,
  coordsEncoded: encodePolyline(pts.map(p => p.slice(1))),
  distanceKm: 500,
  waypointNames: pts.map(p => p[0]),
  waypointCoords: pts.map(p => p.slice(1)),
  ...extra
});
const stops = [
  route('rt_road', 'Юг', [
    ['Тверь', 56.86, 35.9],
    ['Торжок', 57.04, 34.96]
  ]),
  route(
    'rt_air',
    '',
    [
      ['Пулково', 59.8, 30.26],
      ['Адлер', 43.45, 39.95]
    ],
    { activity: 'flight' }
  )
];
const shownStops = page =>
  page.evaluate(() => ({
    road: map.hasLayer(routeStopsLayer),
    air: map.hasLayer(flightStopsLayer),
    lines: ['rt_road', 'rt_air'].map(id => !!layers[id] && (layers[id].__flight ? flightsLayer : map).hasLayer(layers[id]))
  }));
const zoomTo = (page, z) => page.evaluate(z => map.setView([55, 37], z, { animate: false }), z);

async function checkStops(page) {
  await zoomTo(page, 3);
  expect(await shownStops(page)).toEqual({ road: false, air: false, lines: [true, true] });
  await zoomTo(page, 6);
  expect(await shownStops(page)).toEqual({ road: true, air: true, lines: [true, true] });
  await zoomTo(page, 4);
  expect(await shownStops(page)).toEqual({ road: false, air: false, lines: [true, true] });
}

test('точки остановок: на обзоре скрыты, при приближении и у выбранной поездки видны', async ({ page }) => {
  const { errors } = await openApp(page, { entries: [...sampleEntries(), ...stops] });
  const summary = () => page.locator('#filterCount').textContent();
  await zoomTo(page, 6);
  const near = await summary();
  await checkStops(page);
  expect(await summary()).toBe(near); // числа от масштаба не зависят
  await page.evaluate(() => {
    activeTrips.add('Юг');
    applyFilters();
    map.setView([55, 37], 3, { animate: false });
  });
  expect(await page.evaluate(() => map.hasLayer(routeStopsLayer) && routeStopsLayer.getLayers().length)).toBe(2);
  await expectNoErrors(errors);
});

test('точки остановок в версии для друзей — так же', async ({ page }) => {
  const stamp = `${process.pid}-${Date.now()}`;
  const data = path.join(os.tmpdir(), `tm-v353-data-${stamp}.json`);
  const html = path.join(os.tmpdir(), `tm-v353-stops-${stamp}.html`);
  fs.writeFileSync(data, JSON.stringify({ entries: stops }));
  execFileSync('node', [path.join(ROOT, 'scripts/build-friends.mjs'), '--data', data, '--out', html]);
  const { errors } = await openApp(page, { build: 'friends', friendsHtml: html });
  await checkStops(page);
  fs.rmSync(data, { force: true });
  fs.rmSync(html, { force: true });
  await expectNoErrors(errors);
});

// ---------- мелкие кнопки ----------
// высота зоны нажатия: идём от середины кнопки вверх и вниз, пока попадаем в неё
const tapHeight = locator =>
  locator.evaluate(el => {
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const hit = y => {
      const at = document.elementFromPoint(x, y);
      return !!at && (at === el || el.contains(at));
    };
    let top = r.top + r.height / 2,
      bottom = top;
    while (top > r.top - 30 && hit(top - 1)) top--;
    while (bottom < r.bottom + 30 && hit(bottom + 1)) bottom++;
    return bottom - top + 1;
  });

test('мелкие кнопки на телефоне: зона нажатия не меньше 40 px', async ({ page }, info) => {
  test.skip(!isPhone(info), 'только сенсорный экран');
  const trip = [
    { id: 't1', type: 'city', name: 'Сочи', year: 2024, month: 6, lat: 43.6, lng: 39.7, trip: 'Юг', tripOrder: 1, status: 'visited', photos: [] },
    { id: 't2', type: 'city', name: 'Анапа', year: 2024, month: 6, lat: 44.9, lng: 37.3, trip: 'Юг', tripOrder: 2, status: 'visited', photos: [] }
  ];
  const run = (id, date, time) => ({ id, name: id, date, distanceKm: 10, time, place: 10, participants: 100 });
  const { errors } = await openApp(page, { entries: trip, races: [run('r1', '2023-05-01', '55:00'), run('r2', '2024-05-01', '52:00')] });
  const atLeast40 = async sel => expect(await tapHeight(page.locator(sel).first()), sel).toBeGreaterThanOrEqual(40);
  await page.evaluate(() => openTripPage('Юг'));
  await atLeast40('#closeTripPageModal');
  await atLeast40('.tp-stop-name');
  await page.locator('#closeTripPageModal').click();
  await page.evaluate(() => document.getElementById('openRunningBtn').click());
  await atLeast40('#raceAddBtn');
  await atLeast40('#runProgToggle [data-prog="pace"]');
  await atLeast40('#runProgToggle [data-prog="share"]');
  await expectNoErrors(errors);
});
