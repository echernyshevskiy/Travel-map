// v3.46, три серьёзных замечания разбора 22.12: правка точек маршрута — черновиком,
// страна залита один раз, приветствие друга не делит место с плашкой поездки
const { test, expect } = require('@playwright/test');
const { openApp, json, expectNoErrors, sampleEntries, encodePolyline } = require('./helpers');

const NOVGOROD = {
  display_name: 'Великий Новгород, Россия',
  lat: '58.52',
  lon: '31.27',
  name: 'Великий Новгород',
  address: { city: 'Великий Новгород', country: 'Россия', country_code: 'ru' },
  type: 'city',
  class: 'place',
  addresstype: 'city'
};

// ---------- правка точек ----------
const record = page => page.evaluate(() => JSON.stringify(allEntries.find(e => e.id === 'rt_city')));
const stored = page =>
  page.evaluate(async () => {
    await saveData();
    return JSON.stringify(allEntries.find(e => e.id === 'rt_city').waypointNames);
  });
async function replacePoint(page) {
  await page.locator('[data-wp-edit="1"]').click();
  await page.locator('#editWaypointSearch').fill('Новгород');
  await page.locator('#editWaypointSuggest [data-online-search]').click();
  await expect(page.locator('#editWaypointSuggest [data-online-search]')).toHaveCount(0);
  await page.locator('#editWaypointSuggest .suggest-item').first().click();
  await expect(page.locator('#editWaypointsList')).toContainText('Великий Новгород');
}
async function editRoute(page, opts = {}) {
  const app = await openApp(page, { mocks: { nominatim: json([NOVGOROD]) }, ...opts });
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'rt_city')));
  return app;
}

for (const [how, leave] of [
  ['«Отмена»', page => page.locator('#cancelEditBtn').click()],
  ['уход на другую вкладку', page => page.evaluate(() => mnavShow('map'))],
  [
    'Esc',
    async page => {
      await page.locator('#fieldYear').focus();
      await page.keyboard.press('Escape');
    }
  ]
]) {
  test(`замена и удаление точек без «Сохранить»: ${how} — маршрут прежний`, async ({ page }, info) => {
    test.skip(how === 'Esc' && info.project.name !== 'desktop', 'Esc — клавиатура компьютера');
    const { errors } = await editRoute(page);
    const go = how === 'уход на другую вкладку' && info.project.name === 'desktop' ? p => p.evaluate(() => sideTabShow('list')) : leave;
    const before = await record(page);
    await replacePoint(page);
    await page.locator('[data-wp-del="2"]').click();
    await expect(page.locator('#editWaypointsList [data-wp-del]')).toHaveCount(2);
    expect(await record(page)).toBe(before); // в записи пока ничего
    await go(page);
    await expect.poll(() => page.evaluate(() => editingId)).toBe(null);
    expect(await record(page)).toBe(before);
    await expectNoErrors(errors);
  });
}

test('после «Сохранить изменения» точки и линия в записи, одна отмена возвращает весь маршрут', async ({ page }) => {
  const { errors } = await editRoute(page);
  const before = JSON.parse(await record(page));
  await replacePoint(page);
  await page.locator('[data-wp-del="2"]').click();
  await page.locator('#saveBtn').click();
  await expect.poll(() => stored(page)).toContain('Великий Новгород');
  const after = JSON.parse(await record(page));
  expect(after.waypointNames).toHaveLength(2);
  expect(after.coordsEncoded).not.toBe(before.coordsEncoded);
  await page.locator('#undoDeleteBtn').click();
  await expect.poll(async () => JSON.parse(await record(page)).waypointNames).toEqual(before.waypointNames);
  const back = JSON.parse(await record(page));
  for (const f of ['name', 'coordsEncoded', 'distanceKm', 'waypointCoords', 'waypointCountryKeys']) expect(back[f]).toEqual(before[f]);
  await expectNoErrors(errors);
});

test('ответ сервиса дорог после «Отмены» ничего не записывает, а «Сохранить» его дожидается', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const { errors } = await editRoute(page);
  const held = [];
  await page.route('**/router.project-osrm.org/**', route => held.push(route));
  const answer = () => held.splice(0).forEach(r => r.fulfill(json({ code: 'NoRoute', routes: [] })));
  const before = await record(page);
  await page.locator('[data-wp-del="1"]').click();
  await expect.poll(() => held.length).toBeGreaterThan(0);
  await page.locator('#cancelEditBtn').click();
  answer();
  await page.waitForTimeout(300);
  expect(await record(page)).toBe(before);

  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'rt_city')));
  await page.locator('[data-wp-del="1"]').click();
  await expect.poll(() => held.length).toBeGreaterThan(0);
  await page.locator('#saveBtn').click();
  await expect(page.locator('#saveBtn')).toBeDisabled();
  expect(await record(page)).toBe(before);
  answer();
  await expect.poll(async () => JSON.parse(await record(page)).waypointNames.length).toBe(2);
  expect(JSON.parse(await record(page)).isEstimated).toBe(true);
  await expect(page.locator('#saveBtn')).toBeEnabled();
  await expectNoErrors(errors);
});

test('«Обновить координаты» — тоже в черновике; «не сохранены» — только когда это правда', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const { errors } = await editRoute(page);
  const before = await record(page);
  await page.locator('#refreshWaypointsBtn').click();
  await expect(page.locator('#refreshWaypointsBtn')).toBeEnabled();
  expect(await record(page)).toBe(before);
  await page.locator('#cancelEditBtn').click();

  // только поиск замены, без выбора, — менять нечего
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'rt_city')));
  await page.locator('[data-wp-edit="1"]').click();
  await page.locator('#editWaypointSearch').fill('Новг');
  await page.evaluate(() => sideTabShow('list'));
  await expect(page.locator('#toast')).not.toContainText('не сохранены');

  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'rt_city')));
  await page.locator('[data-wp-del="1"]').click();
  await page.evaluate(() => sideTabShow('list'));
  await expect(page.locator('#toast')).toContainText('не сохранены');
  expect(await record(page)).toBe(before);
  await expectNoErrors(errors);
});

// маршрут по городам из четырёх точек с «дорожной» линией: сервис дорог отвечает линией через точки
const roads = url => {
  const pts = url
    .split('/driving/')[1]
    .split('?')[0]
    .split(';')
    .map(p => p.split(',').map(Number));
  return json({ code: 'Ok', routes: [{ distance: pts.length * 100000, geometry: { coordinates: pts } }] })(url);
};
function cityRoute(extra = {}) {
  const points = [
    [55.75, 37.62],
    [56.86, 35.9],
    [58.0, 33.3],
    [59.94, 30.31]
  ];
  const e = sampleEntries().find(x => x.id === 'rt_city');
  return {
    ...e,
    coordsEncoded: encodePolyline(points),
    distanceKm: 800,
    isEstimated: false,
    elevationGain: null,
    maxElevation: null,
    durationMin: null,
    profile: null,
    waypointNames: ['Москва', 'Тверь', 'Валдай', 'Санкт-Петербург'],
    waypointCoords: points,
    waypointCountryKeys: points.map(() => 'Russia'),
    ...extra
  };
}
const openRoute = async (page, entry) => {
  const app = await openApp(page, { entries: [entry], mocks: { 'router.project-osrm.org': roads } });
  await page.evaluate(id => startEdit(allEntries.find(e => e.id === id)), entry.id);
  return app;
};
const line = page => page.evaluate(() => allEntries[0].coordsEncoded + ' ' + allEntries[0].distanceKm);
const points = page => page.locator('#editWaypointsList [data-wp-del]');

for (const [title, days] of [
  ['без дней', null],
  ['с указанными днями похода', '3']
]) {
  test(`маршрут по городам ${title}: после сохранения правки линия перестраивается и во второй раз`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
    const { errors } = await openRoute(page, cityRoute({ activity: 'hiking' }));
    let before = await line(page);
    for (const left of [3, 2]) {
      if (left === 2) await page.evaluate(() => startEdit(allEntries[0]));
      if (days && left === 3) await page.locator('#fieldTrackDays').fill(days);
      await page.locator('[data-wp-del="1"]').click();
      await expect(points(page)).toHaveCount(left);
      await page.locator('#saveBtn').click();
      await expect.poll(() => page.evaluate(() => allEntries[0].waypointNames.length)).toBe(left);
      expect(await line(page)).not.toBe(before);
      before = await line(page);
    }
    if (days) expect(await page.evaluate(() => allEntries[0].trackDays)).toBe(3);
    await expectNoErrors(errors);
  });
}

test('записанный трек без времени и высот при замене точек не перестраивается', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  // так его сохраняет загрузка GPX: дни указаны вручную, точек остановок нет или линия из кусков
  const track = cityRoute({ activity: 'hiking', trackDays: 1, segBreaks: [2] });
  const { errors } = await openRoute(page, track);
  const before = await line(page);
  await page.locator('[data-wp-del="1"]').click();
  await page.locator('#saveBtn').click();
  await expect.poll(() => page.evaluate(() => allEntries[0].waypointNames.length)).toBe(3);
  expect(await line(page)).toBe(before);
  await expectNoErrors(errors);
});

test('точку убрали, пока «Сохранить» ждёт дорогу: в записи линия по последним точкам', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const { errors } = await openRoute(page, cityRoute());
  const held = [];
  await page.route('**/router.project-osrm.org/**', route => held.push(route));
  const answer = () => held.splice(0).forEach(r => r.fulfill(roads(r.request().url())));
  await page.locator('[data-wp-del="1"]').click();
  await expect.poll(() => held.length).toBe(1);
  await page.locator('#saveBtn').click();
  await expect(page.locator('#saveBtn')).toBeDisabled();
  await page.locator('[data-wp-del="1"]').click();
  await expect.poll(() => held.length).toBe(2);
  const first = held.shift(); // ответ для уже устаревшего набора точек
  await first.fulfill(roads(first.request().url()));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => editingId)).toBe('rt_city'); // ждёт и второй ответ
  answer();
  await expect.poll(() => page.evaluate(() => allEntries[0].waypointNames.length)).toBe(2);
  expect(await page.evaluate(() => allEntries[0].distanceKm)).toBe(200); // дорога по двум точкам, а не по трём
  expect(await page.evaluate(() => layers.rt_city.getLatLngs().map(p => [+p.lat.toFixed(2), +p.lng.toFixed(2)]))).toEqual([
    [55.75, 37.62],
    [59.94, 30.31]
  ]);
  await expectNoErrors(errors);
});

// ---------- одна заливка на страну ----------
function manyVisits() {
  const entries = sampleEntries();
  const base = entries.find(e => e.id === 'c_ge');
  for (let i = 1; i <= 5; i++) entries.push({ ...base, id: 'c_ge' + i, year: 2010 + i });
  return entries;
}
// непрозрачности заливки всех видимых слоёв Грузии, что не равны нулю
const fills = page =>
  page.evaluate(() =>
    allEntries
      .filter(e => e.countryKey === 'Georgia' && e.type === 'country')
      .map(e => layers[e.id])
      .filter(l => map.hasLayer(l))
      .flatMap(l => l.getLayers().map(p => (p.options.opacity === 0 ? 0 : p.options.fillOpacity)))
      .filter(f => f > 0)
  );
const full = page => page.evaluate(() => countryFillOnMap('Georgia'));

test('шесть посещений страны — одна заливка; фильтр, лента лет, удаление и отмена отдают её другому слою', async ({ page }) => {
  const { errors } = await openApp(page, { entries: manyVisits() });
  const one = async () => expect(await fills(page)).toEqual([await full(page)]);
  await one();
  // фильтр года прячет прежнего несущего
  await page.evaluate(() => {
    activeYears.add(2012);
    applyFilters();
  });
  await one();
  await page.evaluate(() => {
    activeYears.clear();
    applyFilters();
  });
  // лента лет «к 2012 году»
  await page.evaluate(() => {
    timelineIndex = timelineYears.indexOf(2012);
    applyTimelineOpacity();
  });
  await one();
  await page.evaluate(() => {
    timelineIndex = timelineYears.length;
    applyTimelineOpacity();
  });
  await one();
  // удаление несущего и отмена
  await page.evaluate(() => deleteEntry('c_ge5'));
  await one();
  await page.locator('#undoDeleteBtn').click();
  await expect.poll(async () => (await fills(page)).length).toBe(1);
  // план поверх посещённой — пунктир без заливки
  await page.evaluate(() => {
    allEntries.find(e => e.id === 'c_ge5').status = 'wishlist';
    rebuildAll();
  });
  await one();
  // смена темы и крупный масштаб
  await page.evaluate(() => document.getElementById('themeToggleBtn').click());
  await one();
  await page.evaluate(() => map.setView([42, 43.5], 7, { animate: false }));
  await expect.poll(() => fills(page)).toEqual([await full(page)]);
  await expectNoErrors(errors);
});

// ---------- приветствие друга и плашка поездки ----------
const friendTrip = require('./fixtures/friends-sample.json').entries.find(e => e.trip && !e.hidden).trip;

test.describe('друг по ссылке на поездку', () => {
  const open = (page, hash = '') => openApp(page, { build: 'friends', hash });
  const overlap = page =>
    page.evaluate(() => {
      const box = id => {
        const el = document.getElementById(id);
        return el.hidden || !el.offsetParent ? null : el.getBoundingClientRect();
      };
      const a = box('mapWelcome'),
        b = box('mapFilterBar');
      return !!a && !!b && a.left < b.right && b.left < a.right && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    });

  test('приветствие ждёт, пока поездку не снимут', async ({ page }) => {
    const { errors } = await open(page, '#trip=' + encodeURIComponent(friendTrip));
    await expect(page.locator('#tripPageModal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#mapFilterBar [data-mf-trip-x]')).toBeVisible();
    await expect(page.locator('#mapWelcome')).toBeHidden();
    await page.locator('#mapFilterBar [data-mf-trip-x]').click();
    await expect(page.locator('#mapWelcome')).toBeVisible();
    await expectNoErrors(errors);
  });

  test('«Как смотреть эту карту» при выбранной поездке — над плашкой, не под ней', async ({ page }) => {
    const { errors } = await open(page, '#trip=' + encodeURIComponent(friendTrip));
    await page.keyboard.press('Escape');
    await expect(page.locator('#mapWelcome')).toBeHidden();
    await page.evaluate(() => reopenFriendWelcome());
    await expect(page.locator('#mapWelcome')).toBeVisible();
    await expect(page.locator('#mapFilterBar')).toBeVisible();
    expect(await overlap(page)).toBe(false);
    await expectNoErrors(errors);
  });

  test('фильтр при открытом приветствии не ложится на него', async ({ page }) => {
    const { errors } = await open(page);
    await expect(page.locator('#mapWelcome')).toBeVisible();
    await page.evaluate(() => {
      activeMonths.add(allEntries.find(e => e.month).month);
      applyFilters();
    });
    await expect(page.locator('#mapFilterBar')).toBeVisible();
    expect(await overlap(page)).toBe(false);
    await page.locator('#mapWelcomeClose').click();
    await expect(page.locator('#mapWelcome')).toBeHidden();
    await expectNoErrors(errors);
  });
});
