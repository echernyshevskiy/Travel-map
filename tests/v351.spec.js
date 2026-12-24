// v3.51, мелочи разбора 22.12: тексты, пустые экраны, подсказки
const { test, expect } = require('@playwright/test');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { openApp, pickView, expectNoErrors, sampleEntries, APP, ROOT } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
test.beforeEach(async ({ page }, info) => {
  if (isPhone(info)) await page.setViewportSize({ width: 390, height: 844 });
});

function buildFriends(data) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'friends-v351-'));
  const dataFile = path.join(tmp, 'data.json');
  fs.writeFileSync(dataFile, JSON.stringify({ savedAt: '2026-11-01T10:00:00.000Z', races: [], tripMeta: {}, ...data }));
  const out = path.join(tmp, 'friends', 'index.html');
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-friends.mjs'), '--src', path.join(APP, 'index.html'), '--out', out, '--data', dataFile], {
    env: { ...process.env, FRIENDS_DELAY_DAYS: '0' }
  });
  return out;
}
const openFriends = (page, entries = sampleEntries(), opts = {}) => openApp(page, { build: 'friends', friendsHtml: buildFriends({ entries }), ...opts });
const press = (page, id) => page.evaluate(i => document.getElementById(i).click(), id);
const showTrips = page => page.evaluate(() => (mnavOn() ? mnavShow('trips') : sideTabShow('trips', { remember: false })));
const editRoute = page => page.evaluate(() => startEdit(allEntries.find(e => e.id === 'rt_city')));

test('правка маршрута: поле замены — только после ✎, под точками регион и страна, без лишнего сообщения', async ({ page }) => {
  const { errors } = await openApp(page);
  await editRoute(page);
  const wrap = page.locator('#editWaypointSearchWrap');
  await expect(page.locator('#editWaypointsList .waypoint-row')).toHaveCount(3);
  await expect(wrap).toBeHidden();
  await expect(page.locator('#toast')).not.toContainText('перестроится');
  await expect(page.locator('#editWaypointsList .waypoint-where').first()).toContainText('Россия');
  await expect(page.locator('#editWaypointsList')).not.toContainText('55.75');
  await expect(page.locator('#editWaypointsList')).not.toContainText('object');
  await page.locator('[data-wp-edit="1"]').click();
  await expect(wrap).toBeVisible();
  await page.locator('[data-wp-edit="1"]').click();
  await expect(wrap).toBeHidden();
  await page.locator('#addWaypointBtn').click();
  await expect(wrap).toBeVisible();
  await expectNoErrors(errors);
});

test('без дома: «Указать дом» в настройках и в статистике, дуги на глобусе выключены с причиной', async ({ page }) => {
  const { errors } = await openApp(page, { entries: [], races: [] });
  await expect(page.locator('#homeChangeBtn')).toHaveText('Указать дом');
  await press(page, 'statSetHome');
  await expect(page.locator('#homeEditor')).toBeVisible();
  await page.evaluate(() => mnavShow('map'));
  await pickView(page, 'globe');
  const arcs = page.locator('#globeArcsBtn');
  await expect(arcs).toHaveAttribute('aria-pressed', 'false');
  await expect(arcs).toHaveAttribute('aria-disabled', 'true');
  await arcs.click({ force: true });
  await expect(page.locator('#toast')).toContainText('Дуги идут из дома');
  await expectNoErrors(errors);
});

test('с домом: «Изменить дом», ссылки в статистике нет, дуги работают', async ({ page }) => {
  const { errors } = await openApp(page, { home: true });
  await expect(page.locator('#homeChangeBtn')).toHaveText('Изменить дом');
  await expect(page.locator('#statSetHome')).toBeHidden();
  await expect(page.locator('#globeArcsBtn')).not.toHaveAttribute('aria-disabled', 'true');
  await expectNoErrors(errors);
});

test('пустая карта: «Год», таблица, фильтры и «Поездки»', async ({ page }) => {
  const { errors } = await openApp(page, { entries: [], races: [] });
  await press(page, 'openRecapBtn');
  await expect(page.locator('#recapModal .recap-share')).toBeHidden();
  await expect(page.locator('#recapYear')).toBeHidden();
  await page.locator('#recapAdd').click();
  await expect(page.locator('#recapModal')).toBeHidden();
  await expect(page.locator('#citySearch')).toBeVisible();

  await press(page, 'openTableBtn');
  await expect(page.locator('#entriesTableBody')).toHaveText('Записей пока нет.');
  await press(page, 'closeTableModal');

  await expect(page.locator('#filterActiveRow')).toHaveText('Фильтровать пока нечего');
  await expect(page.locator('#filterApplyBtn')).toBeHidden();
  await expect(page.locator('#filterSummarySection .filter-summary')).toBeHidden();

  await showTrips(page);
  await page.locator('#tripsView [data-trips-add]').click();
  await expect(page.locator('#fieldTrip')).toBeFocused();
  await expect(page.locator('#fieldTrip')).toBeInViewport();
  await expectNoErrors(errors);
});

test('у друзей нет ни года, ни поездок: без «Добавить отметку»', async ({ page }) => {
  const { errors } = await openFriends(page, [{ ...sampleEntries().find(e => e.id === 'c_jp') }]);
  await press(page, 'openRecapBtn');
  await expect(page.locator('#recapModal .recap-share')).toBeHidden();
  await expect(page.locator('#recapAdd')).toHaveCount(0);
  await press(page, 'closeRecapModal');
  await showTrips(page);
  await expect(page.locator('#tripsView .trips-empty')).toHaveText('Поездок пока нет.');
  await expect(page.locator('#tripsView button')).toHaveCount(0);
  await expectNoErrors(errors);
});

for (const build of ['edit', 'friends']) {
  const open = page => (build === 'friends' ? openFriends(page) : openApp(page));

  test(`${build}: легенда без перелётов, ромб маршрута в таблице, меню и подсказки`, async ({ page }, info) => {
    const { errors } = await open(page);
    await expect(page.locator('#legend [data-lg="flight"]')).toHaveAttribute('hidden', '');
    await expect(page.locator('[aria-haspopup="true"]')).toHaveCount(0);
    await expect(page.locator('.leaflet-control-attribution a[href="https://leafletjs.com"]').first()).toHaveAttribute(
      'title',
      'Библиотека интерактивных карт'
    );
    // у друзей таблицы отметок нет (v3.55)
    if (build === 'edit') {
      await press(page, 'openTableBtn');
      const route = page.locator('#entriesTableBody tr[data-row-id="rt_city"] td:nth-child(2) span');
      await expect(route).toHaveAttribute('style', /rotate\(45deg\)/);
      await press(page, 'closeTableModal');
    }
    if (!isPhone(info)) await expect(page.locator('.search-kbd')).toBeVisible();
    else await expect(page.locator('.search-kbd')).toBeHidden();
    await expectNoErrors(errors);
  });

  test(`${build}: поездка считается в записях, разница с остановками объяснена`, async ({ page }) => {
    const { errors } = await open(page);
    await showTrips(page);
    await expect(page.locator('#tripsView .trip-tile-meta').first()).toContainText('2 записи');
    await page.evaluate(() => openTripStory('Кавказ 2023'));
    await expect(page.locator('#storyFeed .story-card-step').first()).toContainText('Запись 1 из 2');
    await press(page, 'closeStoryModal');
    await page.evaluate(() => openTripPage('Кавказ 2023'));
    await expect(page.locator('#tripPageBody .tp-section')).toHaveText('Маршрут · 1 остановка · отметки стран не в счёт');
    await expectNoErrors(errors);
  });

  test(`${build}: ссылка на пропавшую поездку объясняет и ведёт ко всем`, async ({ page }) => {
    const hash = '#trip=' + encodeURIComponent('Нет такой');
    const { errors } = await (build === 'friends' ? openFriends(page, sampleEntries(), { hash }) : openApp(page, { hash }));
    const box = page.locator('#tripMissing');
    await expect(box).toContainText('Такой поездки на карте нет');
    await page.getByRole('button', { name: 'Все поездки' }).click();
    await expect(box).toBeHidden();
    await expect(page.locator('#tripsView .trip-tile')).toHaveCount(1);
    await expectNoErrors(errors);
  });
}

test('у друзей поиск не предлагает искать новые места, а хозяин карты всюду «друг»', async ({ page }) => {
  const { errors } = await openFriends(page);
  await page.evaluate(() => (mnavOn() ? mnavShow('list') : sideTabShow('list')));
  await page.fill('#globalSearch', 'Казань');
  await expect(page.locator('#worldSuggest .ws-head')).toContainText('Записи на карте');
  await expect(page.locator('#worldSuggest')).not.toContainText('Найти новое место');
  await page.fill('#globalSearch', 'Йцукенг');
  await expect(page.locator('#worldSuggest .ws-head')).toContainText('Записи на карте: 0');
  await expect(page.locator('#worldSuggest')).not.toContainText('в сети');
  await expect(page.locator('header h1')).toContainText('Карта друга');
  // ни одной видимой или скрытой подписи со словом «автор»
  await page.evaluate(() => openQuiz());
  const text = await page.evaluate(() => {
    const body = document.body.cloneNode(true);
    body.querySelectorAll('script, style').forEach(n => n.remove());
    return body.textContent;
  });
  expect(text).not.toMatch(/[Аа]втор(?!ск)/);
  await expectNoErrors(errors);
});

for (const build of ['edit', 'friends']) {
  test(`${build}: подписи поиска обещают только то, что он ищет`, async ({ page }) => {
    const { errors } = await (build === 'friends' ? openFriends(page) : openApp(page));
    const input = page.locator('#globalSearch');
    const friends = build === 'friends';
    await expect(input).toHaveAttribute('placeholder', friends ? 'Найти место на карте…' : 'Записи, страна или город мира…');
    await expect(input).toHaveAttribute('aria-label', friends ? 'Поиск по записям карты' : 'Поиск по записям, странам и городам');
    await expect(page.locator('#worldSuggest')).toHaveAttribute('aria-label', friends ? 'Найденные записи' : 'Найденные записи и места');
    await expectNoErrors(errors);
  });
}
