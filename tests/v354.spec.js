// v3.54: пока новый маршрут по городам ждёт сервис дорог, человек уходит в другие
// дела — ответ не должен трогать то, что теперь в форме
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, sampleEntries } = require('./helpers');

const KEY = 'travel-map-add-draft';
const other = {
  id: 'ci_other',
  type: 'city',
  name: 'Выдуманск',
  year: 2019,
  month: 5,
  lat: 56.1,
  lng: 40.4,
  status: 'visited',
  color: '#8a3b2e',
  photos: ['https://example.com/a.jpg'],
  instagramUrl: 'https://example.com/i',
  mapLinkUrl: 'https://example.com/m',
  docLinkUrl: 'https://example.com/d',
  notes: 'Чужая заметка',
  trip: 'Север',
  tripOrder: 1,
  hidden: true
};

const addTab = page => page.evaluate(() => mnavShow('add'));
const stored = page => page.evaluate(k => localStorage.getItem(k), KEY);
const count = page => page.evaluate(() => allEntries.length);
const route = page => page.evaluate(() => allEntries.find(e => e.type === 'route' && e.name === 'Волжский'));
const saveBtn = page => page.locator('#saveBtn');

// заполненный маршрут по городам и «Сохранить»; answer() отпускает сервис дорог
async function startSaving(page) {
  let answer;
  const road = new Promise(done => (answer = done));
  await page.route('**/router.project-osrm.org/**', async r => {
    await road;
    await r.fulfill({ status: 200, contentType: 'application/json', body: '{"code":"NoRoute"}' });
  });
  await addTab(page);
  await page.locator('.type-btn[data-type="route"]').click();
  await page.locator('.type-btn[data-source="cities"]').click();
  for (const city of ['Казань', 'Самара']) {
    await page.locator('#routeCitySearch').fill(city);
    await page.locator('#routeCitySuggest .suggest-item').first().click();
  }
  await page.locator('#fieldActivity').selectOption('hiking');
  await page.locator('#fieldTrackDays').fill('4');
  await page.locator('#formMoreToggle').click();
  await page.locator('#fieldName').fill('Волжский');
  await page.locator('#fieldTrip').fill('Волга');
  await page.locator('#fieldNotes').fill('Своя заметка');
  await page.locator('#fieldPhoto').fill('https://example.com/route.jpg');
  await page.locator('#fieldYear').fill('2021');
  await page.locator('#exactDatesToggle').click();
  await page.locator('#fieldDateFrom').fill('2021-07-03');
  await saveBtn(page).click();
  await expect(saveBtn(page)).toHaveText('Строим маршрут…');
  return answer;
}

async function open(page) {
  const app = await openApp(page, { entries: [...sampleEntries(), other] });
  return app;
}
const editOther = page => page.evaluate(() => startEdit(allEntries.find(e => e.id === 'ci_other')));
const formState = page =>
  page.evaluate(() => ({
    fields: [...document.querySelectorAll('#addEntrySection input, #addEntrySection select, #addEntrySection textarea')]
      .filter(f => f.id && f.type !== 'file')
      .map(f => [f.id, f.type === 'checkbox' ? f.checked : f.value]),
    button: [document.getElementById('saveBtn').textContent, document.getElementById('saveBtn').disabled],
    editing: editingId,
    type: currentType
  }));

const expectSavedRoute = async page => {
  const e = await route(page);
  expect(e).toMatchObject({
    name: 'Волжский',
    trip: 'Волга',
    notes: 'Своя заметка',
    photos: ['https://example.com/route.jpg'],
    year: 2021,
    trackDays: 4,
    dateFrom: '2021-07-03',
    waypointNames: ['Казань', 'Самара']
  });
  return e;
};

test('правка другой записи, открытая во время ожидания, остаётся нетронутой', async ({ page }) => {
  const { errors } = await open(page);
  const answer = await startSaving(page);
  const before = await count(page);
  await editOther(page);
  await page.locator('#fieldNotes').fill('Чужая заметка, дополненная');
  const form = await formState(page);
  answer();
  await expect.poll(() => count(page)).toBe(before + 1);
  await expect.poll(() => stored(page)).toBe(null);
  expect(await formState(page)).toEqual(form);
  await saveBtn(page).click();
  await expect.poll(() => page.evaluate(() => editingId)).toBe(null);
  const { tripOrder, ...kept } = other;
  expect(await page.evaluate(() => allEntries.find(e => e.id === 'ci_other'))).toMatchObject({ ...kept, notes: 'Чужая заметка, дополненная' });
  expect((await expectSavedRoute(page)).hidden).toBeUndefined();
  // форма «Добавить» — чистая: сохранённое в неё не вернулось
  await addTab(page);
  await expect(page.locator('#fieldName')).toHaveValue('');
  await expect(page.locator('#routeWaypointsList .waypoint-name')).toHaveCount(0);
  await expect(saveBtn(page)).toHaveText('Сохранить');
  await expect(saveBtn(page)).toBeEnabled();
  await expectNoErrors(errors);
});

test('вход в правку и выход из неё во время ожидания не дают сохранить дубль', async ({ page }) => {
  const { errors } = await open(page);
  const answer = await startSaving(page);
  const before = await count(page);
  await editOther(page);
  await page.locator('#cancelEditBtn').click();
  await addTab(page);
  await expect(saveBtn(page)).toHaveText('Строим маршрут…');
  await expect(saveBtn(page)).toBeDisabled();
  await saveBtn(page).click({ force: true });
  answer();
  await expect.poll(() => count(page)).toBe(before + 1);
  await expect(saveBtn(page)).toHaveText('Сохранить');
  await expect(saveBtn(page)).toBeEnabled();
  await expect(page.locator('#fieldName')).toHaveValue('');
  await expect(page.locator('#fieldTrip')).toHaveValue('');
  await expect(page.locator('#routeWaypointsList .waypoint-name')).toHaveCount(0);
  await expect(page.locator('#draftNote')).toBeHidden();
  expect(await stored(page)).toBe(null);
  expect(await count(page)).toBe(before + 1);
  await expectSavedRoute(page);
  await expectNoErrors(errors);
});

test('точки, тип и поля изменены во время ожидания — в запись идёт прежнее, новое остаётся', async ({ page }) => {
  const { errors } = await open(page);
  const answer = await startSaving(page);
  const before = await count(page);
  await page.locator('#routeCitySearch').fill('Тверь');
  await page.locator('#routeCitySuggest .suggest-item').first().click();
  await page.locator('#fieldTrackDays').fill('9');
  await page.locator('#fieldTrip').fill('Ока');
  await page.locator('#fieldHidden').check();
  await page.locator('#exactDatesToggle').click(); // даты убраны
  await page.locator('.type-btn[data-type="city"]').click();
  answer();
  await expect.poll(() => count(page)).toBe(before + 1);
  expect((await expectSavedRoute(page)).hidden).toBeUndefined();
  await expect(page.locator('#fieldTrip')).toHaveValue('Ока');
  await expect(page.locator('#fieldHidden')).toBeChecked();
  await expect(page.locator('#fieldNotes')).toHaveValue(''); // ушло в запись
  await expect(page.locator('#fieldName')).toHaveValue('');
  await page.locator('.type-btn[data-type="route"]').click();
  await expect(page.locator('#routeWaypointsList .waypoint-name')).toHaveText(['Казань', 'Самара', 'Тверь']);
  await expect.poll(async () => (await stored(page)) || '').toContain('Ока');
  await expectNoErrors(errors);
});

test('новая запись с карты во время ожидания не теряется и не смешивается', async ({ page }) => {
  const { errors } = await open(page);
  const answer = await startSaving(page);
  const before = await count(page);
  await page.evaluate(() => prefillCityForm('Дальний', L.latLng(55, 45), 'Russia'));
  await page.locator('#formMoreToggle').click();
  await page.locator('#fieldTrip').fill('Волга'); // та же поездка — не значит «уже сохранено»
  await expect(saveBtn(page)).toBeDisabled();
  answer();
  await expect.poll(() => count(page)).toBe(before + 1);
  await expectSavedRoute(page);
  await expect(page.locator('#fieldName')).toHaveValue('Дальний');
  await expect(page.locator('#fieldTrip')).toHaveValue('Волга');
  await expect(page.locator('#citySelectedTag')).toContainText('Дальний');
  await expect.poll(async () => (await stored(page)) || '').toContain('Дальний');
  await expect(saveBtn(page)).toBeEnabled();
  await saveBtn(page).click();
  await expect.poll(() => count(page)).toBe(before + 2);
  expect(await page.evaluate(() => allEntries[allEntries.length - 1])).toMatchObject({ type: 'city', name: 'Дальний', notes: '', photos: [] });
  await expectNoErrors(errors);
});

test('другая запись, добавленная во время ожидания, не получает «не показывать» маршрута', async ({ page }) => {
  const { errors } = await open(page);
  const answer = await startSaving(page);
  await page.unroute('**/router.project-osrm.org/**');
  const before = await count(page);
  await page.evaluate(() => handleCountryPopupAction('visited', 'Argentina', L.latLng(-34, -64)));
  await expect.poll(() => count(page)).toBe(before + 1);
  answer();
  await expect.poll(() => count(page)).toBe(before + 2);
  const added = await page.evaluate(n => allEntries.slice(n), before);
  expect(added[0].dateFrom).toBeUndefined();
  expect(added[1]).toMatchObject({ type: 'route', dateFrom: '2021-07-03' });
  await expect(page.locator('#toast')).toContainText('Волжский');
  await expectNoErrors(errors);
});

test('набранное перед правкой во время ожидания возвращается без сохранённого', async ({ page }) => {
  const { errors } = await open(page);
  const answer = await startSaving(page);
  const before = await count(page);
  await page.locator('#fieldTrip').fill('Ока');
  await editOther(page);
  answer();
  await expect.poll(() => count(page)).toBe(before + 1);
  await expect.poll(async () => (await stored(page)) || '').toContain('Ока');
  expect(await stored(page)).not.toContain('Своя заметка');
  await page.locator('#cancelEditBtn').click();
  await addTab(page);
  await expect(page.locator('#fieldTrip')).toHaveValue('Ока');
  await expect(page.locator('#fieldNotes')).toHaveValue('');
  await expect(page.locator('#routeWaypointsList .waypoint-name')).toHaveCount(0);
  await expectNoErrors(errors);
});

test('сохранение после ожидания не удалось — черновик с введённым остаётся', async ({ page }) => {
  const { errors } = await open(page);
  const answer = await startSaving(page);
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'travel-map-data') throw new DOMException('нет места', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  });
  await editOther(page);
  answer();
  await expect(page.locator('#toast')).toContainText('Не удалось сохранить');
  await expect(page.locator('#fieldNotes')).toHaveValue('Чужая заметка');
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await addTab(page);
  await expect(page.locator('#fieldName')).toHaveValue('Волжский');
  await expect(page.locator('#fieldNotes')).toHaveValue('Своя заметка');
  await expect(page.locator('#routeWaypointsList .waypoint-name')).toHaveText(['Казань', 'Самара']);
  await expectNoErrors(errors);
});
