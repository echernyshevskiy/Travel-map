// v3.48, третья правка по разбору 22.12: маршрут «По городам» — «Автотрип», подпись
// про «дни в пути» по источнику, причина выключенного «Статуса», новая точка и порядок
// в готовом маршруте, дом (сообщение, центр, двойная отметка), флажок страны до
// сохранения, массовая правка, «Скачать копию», раздел версии для друзей
const { test, expect } = require('@playwright/test');
const { openApp, json, expectNoErrors } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const openAdd = (page, info) => page.evaluate(phone => (phone ? mnavShow('add') : sideTabShow('add')), isPhone(info));
const openRouteForm = async (page, info) => {
  await openAdd(page, info);
  await page.locator('.type-btn[data-type="route"]').click();
};
const road = json({
  code: 'Ok',
  routes: [
    {
      distance: 500000,
      geometry: {
        coordinates: [
          [37.6, 55.7],
          [35.9, 56.9]
        ]
      }
    }
  ]
});
const NOVGOROD = json([
  {
    display_name: 'Великий Новгород, Россия',
    lat: '58.52',
    lon: '31.27',
    name: 'Великий Новгород',
    address: { city: 'Великий Новгород', country: 'Россия', country_code: 'ru' },
    type: 'city',
    class: 'place',
    addresstype: 'city'
  }
]);

async function addWaypointByName(page, name) {
  await page.fill('#routeCitySearch', name);
  await page.locator('#routeCitySuggest .suggest-item').first().click();
}

test('F6: «По городам» — «Автотрип»; выбранное человеком занятие не меняется', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: [], races: [], mocks: { 'project-osrm': road } });
  await openRouteForm(page, info);
  const activity = page.locator('#fieldActivity');
  await expect(activity).toHaveValue('hiking');
  await page.locator('.type-btn[data-source="cities"]').click();
  await expect(activity).toHaveValue('roadtrip');
  await page.locator('.type-btn[data-source="gpx"]').click();
  await expect(activity).toHaveValue('hiking');
  await activity.selectOption('cycling');
  await page.locator('.type-btn[data-source="cities"]').click();
  await expect(activity).toHaveValue('cycling');
  await expectNoErrors(errors);
});

test('F6, F7: новый маршрут по городам — автотрип; у похода дни в пути сохраняются', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: [], races: [], mocks: { 'project-osrm': road } });
  await openRouteForm(page, info);
  await page.locator('.type-btn[data-source="cities"]').click();
  await addWaypointByName(page, 'Тверь');
  await addWaypointByName(page, 'Казань');
  await page.locator('#saveBtn').click();
  await expect.poll(() => page.evaluate(() => allEntries.filter(e => e.type === 'route').map(e => e.activity))).toEqual(['roadtrip']);
  await openRouteForm(page, info);
  await page.locator('#fieldActivity').selectOption('hiking');
  await page.locator('.type-btn[data-source="cities"]').click();
  await expect(page.locator('#trackDaysHint')).toHaveText('(сколько дней заняла дорога — укажите сами)');
  await page.fill('#fieldTrackDays', '3');
  await addWaypointByName(page, 'Тверь');
  await addWaypointByName(page, 'Казань');
  await page.locator('#saveBtn').click();
  await expect.poll(() => page.evaluate(() => allEntries.filter(e => e.activity === 'hiking').map(e => e.trackDays))).toEqual([3]);
  await expectNoErrors(errors);
});

test('F7: про файл подпись говорит только там, где он есть', async ({ page }, info) => {
  const { errors } = await openApp(page);
  await openRouteForm(page, info);
  const hint = page.locator('#trackDaysHint');
  await expect(hint).toHaveText('(если в файле нет меток времени по дням — определите сами)');
  await page.locator('.type-btn[data-source="cities"]').click();
  await page.locator('#fieldActivity').selectOption('hiking');
  await expect(hint).not.toContainText('файл');
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'rt_gpx')));
  await expect(hint).toHaveText('(если в файле трека не было меток времени по дням — проверьте число)');
  await expectNoErrors(errors);
});

test('F9: у маршрута написано, почему «Статус» выключен', async ({ page }, info) => {
  const { errors } = await openApp(page);
  await openAdd(page, info);
  await page.locator('.type-btn[data-type="city"]').click();
  await expect(page.locator('#statusRouteHint')).toBeHidden();
  await page.locator('.type-btn[data-type="route"]').click();
  await expect(page.locator('#statusRouteHint')).toContainText('запланировать его нельзя');
  await expect(page.locator('#statusToggle')).toHaveAttribute('aria-describedby', 'statusRouteHint');
  await expectNoErrors(errors);
});

test('F10: в готовый маршрут добавляется точка и меняется порядок — по «Сохранить»', async ({ page }) => {
  const { errors } = await openApp(page, { mocks: { nominatim: NOVGOROD, 'project-osrm': road } });
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'rt_city')));
  const names = () => page.evaluate(() => allEntries.find(e => e.id === 'rt_city').waypointNames);
  const rows = page.locator('#editWaypointsList .waypoint-name');
  const before = ['Москва', 'Тверь', 'Санкт-Петербург'];

  await expect(page.locator('[data-wp-up="0"]')).toBeDisabled();
  await expect(page.locator('[data-wp-down="2"]')).toBeDisabled();
  await page.locator('#addWaypointBtn').click();
  await page.locator('#editWaypointSearch').fill('Новгород');
  await page.locator('#editWaypointSuggest [data-online-search]').click();
  await expect(page.locator('#editWaypointSuggest [data-online-search]')).toHaveCount(0);
  await page.locator('#editWaypointSuggest .suggest-item').first().click();
  await expect(rows).toHaveCount(4);
  await page.locator('[data-wp-up="3"]').click();
  await expect(rows.nth(2)).toContainText('Великий Новгород');
  await expect(page.locator('[data-wp-up="2"]')).toBeFocused();
  expect(await names()).toEqual(before); // в записи пока ничего

  await page.locator('#saveBtn').click();
  await expect.poll(names).toEqual(['Москва', 'Тверь', 'Великий Новгород', 'Санкт-Петербург']);
  const entry = await page.evaluate(() => allEntries.find(e => e.id === 'rt_city'));
  expect(entry.waypointCoords).toHaveLength(4);
  expect(entry.waypointCoords[2][0]).toBeCloseTo(58.52, 1);
  expect(entry.waypointCountryKeys[2]).toBe('Russia');
  await expectNoErrors(errors);
});

// ---------- дом ----------
const country = (id, key, name) => ({ id, type: 'country', name, countryKey: key, year: 2024, color: '#A6592E', status: 'visited', photos: [] });

async function chooseHome(page, info) {
  await page.evaluate(() => openHomeSettings());
  await page.fill('#homeSearch', 'Москва');
  await Promise.all([page.waitForEvent('load'), page.locator('#homeSuggest [data-home-i]').first().click()]);
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
}

for (const remove of [true, false]) {
  test(`F14, F16: выбрали дом — сообщение, центр на нём; двойная отметка: ${remove ? 'снять' : 'оставить'}`, async ({ page }, info) => {
    const { errors } = await openApp(page, { entries: [country('ru', 'Russia', 'Россия'), country('am', 'Armenia', 'Армения')], races: [] });
    await chooseHome(page, info);
    await expect(page.locator('#toast')).toContainText('Дом: Москва');
    const center = await page.evaluate(() => map.getCenter());
    expect(center.lat).toBeCloseTo(55.75, 0);
    expect(center.lng).toBeCloseTo(37.6, 0);
    const card = page.locator('#homeDouble');
    await expect(card).toContainText('Россия — ваш дом');
    if (isPhone(info) && (await page.locator('#mnavCloseBtn').isVisible())) await page.click('#mnavCloseBtn');
    await page.click(remove ? '#homeDoubleRemove' : '#homeDoubleKeep');
    await expect(card).toBeHidden();
    const ids = () => page.evaluate(() => allEntries.map(e => e.id).sort());
    await expect.poll(ids).toEqual(remove ? ['am'] : ['am', 'ru']);
    if (remove) {
      await page.click('#undoDeleteBtn');
      await expect.poll(ids).toEqual(['am', 'ru']);
    }
    await expectNoErrors(errors);
  });
}

test('F15: город вписан без выбора подсказки — флажок страны виден до сохранения', async ({ page }, info) => {
  const { errors } = await openApp(page);
  await openAdd(page, info);
  await page.locator('.type-btn[data-type="city"]').click();
  await page.fill('#citySearch', 'Рим');
  await expect(page.locator('#cityCountryAsk')).toHaveText('и отметить страну Италию');
  await page.locator('#fieldAlsoCountry').uncheck();
  await page.locator('#saveBtn').click();
  await expect.poll(() => page.evaluate(() => allEntries.filter(e => e.countryKey === 'Italy').map(e => e.type))).toEqual(['city']);
  await expectNoErrors(errors);
});

test('F25: массовая правка — сначала пусто, кнопки говорят, что сделают', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.evaluate(() => document.getElementById('openTableBtn').click());
  await page.locator('#selectAllCheckbox').check();
  for (const [id, text] of [
    ['Season', 'Поставить сезон'],
    ['Purpose', 'Поставить цель'],
    ['Company', 'Поставить компанию']
  ]) {
    await expect(page.locator(`#bulk${id}Value`)).toHaveValue('');
    await expect(page.locator(`#bulkApply${id}`)).toHaveText(text);
  }
  await expect(page.locator('#bulkApplyTrip')).toHaveText('Поставить поездку');
  const data = () => page.evaluate(() => JSON.stringify(allEntries.map(e => [e.season, e.purpose, e.company])));
  const before = await data();
  await page.locator('#bulkApplySeason').click();
  await expect(page.locator('#toast')).toContainText('Сначала выберите сезон');
  expect(await data()).toBe(before);
  await page.locator('#bulkSeasonValue').selectOption('winter');
  await page.locator('#bulkApplySeason').click();
  await expect.poll(() => page.evaluate(() => allEntries.every(e => e.season === 'winter'))).toBe(true);
  await expect(page.locator('#bulkSeasonValue')).toHaveValue('');
  await expectNoErrors(errors);
});

test('F28: напоминание о копии — кнопка «Скачать копию», состояние мелко', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('travel-map-backup-state', JSON.stringify({ changes: 3, lastAt: '2026-01-01T00:00:00Z' })));
  const { errors } = await openApp(page);
  if (isPhone(info)) await page.click('[data-mtab-btn="more"]');
  else await page.click('#openDataMenu');
  const btn = page.locator('#backupNudgeBtn');
  await expect(btn).toContainText('Скачать копию');
  await expect(btn.locator('small')).toContainText('Копия —');
  const [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
  expect(dl.suggestedFilename()).toMatch(/^travel-map-/);
  await expectNoErrors(errors);
});

test('F31: раздел «Версия для друзей» называет условие — нужна своя публикация', async ({ page }) => {
  const { errors } = await openApp(page);
  await expect(page.locator('#friendsAuthorHint')).toContainText('Сама она не появляется');
  await expect(page.locator('#friendsAuthorNudge')).toContainText('Публикуете версию для друзей?');
  await expectNoErrors(errors);
});
