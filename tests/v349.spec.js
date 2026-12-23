// v3.49, четвёртая правка по разбору 22.12: регионы России поверх залитой страны,
// сводка и легенда на телефоне, отступы «Статистики», итоги и таблицы «Бега»,
// имена списков массовой правки, кнопки на странице поездки и в форме, зона
// нажатия на точки, отмена «Снять отметку» после выбора дома
const { test, expect } = require('@playwright/test');
const { openApp, sampleEntries, expectNoErrors } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const PHONE = { width: 390, height: 844 };
test.beforeEach(async ({ page }, info) => {
  if (isPhone(info)) await page.setViewportSize(PHONE);
});

const base = { photos: [], purpose: 'tourism', status: 'visited', color: '#3F5240', year: 2024 };
const city = (id, name, lat, lng, countryKey = 'France') => ({ ...base, id, type: 'city', name, lat, lng, countryKey });
const russia = [
  { ...base, id: 'c_ru', type: 'country', name: 'Россия', countryKey: 'Russia', color: '#A6592E' },
  city('ci_kz', 'Казань', 55.79, 49.12, 'Russia')
];
const setHome = (page, home) => page.addInitScript(h => localStorage.setItem('travel-map-home', JSON.stringify(h)), home);
const TBILISI = { name: 'Тбилиси, Грузия', lat: 41.69, lng: 44.8, countryKey: 'Georgia' };
const MOSCOW = { name: 'Москва, Россия', lat: 55.7558, lng: 37.6173, countryKey: 'Russia' };

const regionLook = page =>
  page.evaluate(() => {
    const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const style = ruRegionStyle({ properties: { name: [...ruRegionsState.visited.keys()][0] } });
    return { fill: style.fillColor, sage: css('--sage'), home: css('--map-home') };
  });

for (const theme of ['light', 'dark']) {
  test(`F17 (${theme}): дом не Россия — регионы мхом, в легенде строка`, async ({ page }) => {
    await setHome(page, TBILISI);
    const { errors } = await openApp(page, { entries: russia, races: [], theme });
    const look = await regionLook(page);
    expect(look.fill).toBe(look.sage);
    await expect(page.locator('#legendRuRegions')).not.toHaveAttribute('hidden');
    await expect(page.locator('#legendRuRegions')).toContainText('Регионы России');
    await expectNoErrors(errors);
  });
}

test('F17: у дома-России регионы прежние; без регионов строки нет', async ({ page }) => {
  await setHome(page, MOSCOW);
  const { errors } = await openApp(page, { entries: russia, races: [] });
  const look = await regionLook(page);
  expect(look.fill).toBe(look.home);
  await page.evaluate(() => {
    allEntries = [];
    rebuildAll();
  });
  await expect(page.locator('#legendRuRegions')).toBeHidden();
  await expectNoErrors(errors);
});

const cards = page =>
  page.evaluate(() => ({
    glance: !document.getElementById('mapGlance').classList.contains('collapsed'),
    legend: !document.getElementById('legend').classList.contains('collapsed')
  }));

for (const build of ['edit', 'friends']) {
  test(`F18 (${build}): на телефоне раскрыта только одна из сводки и легенды`, async ({ page }, info) => {
    const { errors } = await openApp(page, { build });
    const welcome = page.locator('body.friend-welcome');
    if (await welcome.count()) await page.evaluate(() => document.body.classList.remove('friend-welcome'));
    const open = async id => {
      await page.evaluate(id => {
        const glance = document.getElementById('mapGlance');
        if (id === 'glance' && glance.classList.contains('collapsed')) glance.click();
        if (id === 'legend' && document.getElementById('legend').classList.contains('collapsed')) document.getElementById('legendToggle').click();
      }, id);
    };
    await open('glance');
    await open('legend');
    expect(await cards(page)).toEqual(isPhone(info) ? { glance: false, legend: true } : { glance: true, legend: true });
    await open('glance');
    expect(await cards(page)).toEqual(isPhone(info) ? { glance: true, legend: false } : { glance: true, legend: true });
    await expectNoErrors(errors);
  });
}

test('F18: обе раскрытые с прошлой версии на телефоне не накладываются', async ({ page }, info) => {
  await page.addInitScript(() => {
    localStorage.setItem('travel-map-glance-collapsed', '0');
    localStorage.setItem('travel-map-legend-collapsed', '0');
  });
  await openApp(page);
  expect(await cards(page)).toEqual({ glance: true, legend: !isPhone(info) });
});

for (const theme of ['light', 'dark']) {
  test(`F21 (${theme}): заголовки «Статистики» не наезжают на строки выше`, async ({ page }, info) => {
    const { errors } = await openApp(page, { theme });
    await page.evaluate(phone => {
      if (!phone) return sideTabShow('stats');
      mnavShow('list');
      document.getElementById('openStatsBtn').click();
    }, isPhone(info));
    await expect(page.locator('#seasonTitle')).toBeVisible();
    const overlaps = await page.evaluate(() =>
      [...document.querySelectorAll('#mnavStatsSection > .section-title')].flatMap(title => {
        let prev = title.previousElementSibling;
        while (prev && !prev.getBoundingClientRect().height) prev = prev.previousElementSibling;
        if (!prev || !title.getBoundingClientRect().height) return [];
        // сами буквы: поле касания заголовка шире и может заходить на соседнюю строку
        const range = document.createRange();
        range.selectNodeContents(title);
        const over = prev.getBoundingClientRect().bottom - range.getBoundingClientRect().top;
        return over > 0.5 ? [`${title.textContent.trim()}: ${over}`] : [];
      })
    );
    expect(overlaps).toEqual([]);
    await expectNoErrors(errors);
  });
}

// «Бег»: выдуманные пробежки и старты с длинными названиями и просроченным планом
const runEntries = [
  ...sampleEntries(),
  ...[13200, 12, 14].map((km, i) => ({
    ...base,
    id: 'run' + i,
    type: 'route',
    activity: 'running',
    name: 'Пробежка по набережной ' + i,
    month: 5,
    coordsEncoded: '_p~iF~ps|U_ulLnnqC',
    distanceKm: km,
    durationMin: km * 6,
    terrain: 'road'
  }))
];
const runRaces = [
  {
    id: 'r1',
    name: 'Городской полумарафон имени выдуманной улицы',
    date: '2025-09-12',
    city: 'Нижний Новгород',
    country: 'Россия',
    distanceKm: 21.1,
    time: '1:49:30',
    place: 812,
    participants: 5400
  },
  { id: 'u1', name: 'Весенняя десятка', date: '2026-04-18', city: 'Ярославль', country: 'Россия', distanceKm: 10, status: 'upcoming' }
];
const openRunning = async (page, opts = {}) => {
  const res = await openApp(page, { entries: runEntries, races: runRaces, ...opts });
  await page.evaluate(() => document.getElementById('openRunningBtn').click());
  await expect(page.locator('#runTotals .tp-stat').first()).toBeVisible();
  return res;
};

for (const theme of ['light', 'dark']) {
  test(`F22 (${theme}): число и подпись итогов «Бега» раздельно, тысячи с разделителем`, async ({ page }) => {
    const { errors } = await openRunning(page, { theme });
    const tiles = await page.locator('#runTotals .tp-stat').evaluateAll(els =>
      els.map(el => ({
        b: el.querySelector('b').textContent,
        gap: el.querySelector('span').getBoundingClientRect().top - el.querySelector('b').getBoundingClientRect().bottom
      }))
    );
    for (const t of tiles) expect(t.gap).toBeGreaterThanOrEqual(0);
    expect(tiles[0].b).toMatch(/^13\s226$/);
    await expectNoErrors(errors);
  });
}

test('F23: таблицы стартов на 390 px видны целиком, без прокрутки вбок', async ({ page }, info) => {
  const { errors } = await openRunning(page);
  for (const id of ['upcomingBlock', 'racesBlock']) {
    const bad = await page.locator('#' + id).evaluate(box => {
      const right = box.getBoundingClientRect().right;
      return [...box.querySelectorAll('td, .race-share')].filter(el => el.getBoundingClientRect().right > right + 0.5).map(el => el.textContent.trim());
    });
    expect(bad).toEqual([]);
  }
  await expect(page.locator('#racesBlock')).toContainText('5:11');
  await expect(page.locator('#upcomingBlock .race-share')).toHaveText('пора вписать результат');
  if (isPhone(info)) {
    const label = await page.locator('#racesBlock td[data-th="Темп"]').evaluate(td => getComputedStyle(td, '::before').content);
    expect(label).toBe('"Темп"');
  }
  await expectNoErrors(errors);
});

test('F26: у списков массовой правки есть имя', async ({ page }) => {
  await openApp(page);
  for (const name of ['Сезон', 'Цель', 'Компания']) await expect(page.locator(`select[aria-label="${name} для выбранных записей"]`)).toHaveCount(1);
});

const openTripPageFor = async (page, opts = {}) => {
  const res = await openApp(page, opts);
  await page.evaluate(() => openTripPage('Кавказ 2023'));
  await expect(page.locator('#tripPageModal .tp-stop-name').first()).toBeVisible();
  return res;
};

test('F48: название остановки и заметка — кнопки, работают с клавиатуры', async ({ page }) => {
  const entries = sampleEntries().map(e => (e.id === 'ci_tb' ? { ...e, notes: 'Выдуманная заметка' } : e));
  const { errors } = await openTripPageFor(page, { entries });
  const name = page.locator('#tripPageModal .tp-stop-name').first();
  expect(await name.evaluate(el => el.tagName)).toBe('BUTTON');
  const note = page.locator('#tripPageModal .tp-stop-note');
  await note.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.tp-note-edit textarea')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(note).toBeFocused();
  await name.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#tripPageModal')).toBeHidden();
  await expectNoErrors(errors);
});

test('F48 (friends): название остановки — кнопка', async ({ page }) => {
  await openApp(page, { build: 'friends' });
  const trip = await page.evaluate(() => (allEntries.find(e => e.trip) || {}).trip);
  test.skip(!trip, 'в наборе для друзей нет поездок');
  await page.evaluate(t => openTripPage(t), trip);
  await expect(page.locator('#tripPageModal button.tp-stop-name').first()).toBeVisible();
});

test('F60, F8: «или указать на карте» — кнопка с отступом от поля', async ({ page }, info) => {
  const { errors } = await openApp(page);
  await page.evaluate(phone => (phone ? mnavShow('add') : sideTabShow('add')), isPhone(info));
  const btn = page.locator('#showCityMapMode');
  await expect(btn).toBeVisible();
  expect(await btn.evaluate(el => el.tagName)).toBe('BUTTON');
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await btn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#cityMapMode')).toBeVisible();
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  const [box, input] = await Promise.all([btn.boundingBox(), page.locator('#citySearch').boundingBox()]);
  if (isPhone(info)) expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.y - (input.y + input.height)).toBeGreaterThanOrEqual(0);
  // сами буквы — не ближе 6 px к полю
  const text = await btn.evaluate(el => {
    const r = document.createRange();
    r.selectNodeContents(el);
    return r.getBoundingClientRect().top;
  });
  expect(text - (input.y + input.height)).toBeGreaterThanOrEqual(6);
  await expectNoErrors(errors);
});

const pointOf = (page, id) =>
  page.evaluate(id => {
    const p = map.latLngToContainerPoint(layers[id].getLatLng());
    const r = map.getContainer().getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  }, id);
// две точки в ~55 px друг от друга — кластер их не объединяет
const nearCities = [city('ci_a', 'Первый', 47, 2), city('ci_b', 'Второй', 47, 2.3)];
const openNear = async (page, opts = {}) => {
  const res = await openApp(page, { entries: nearCities, races: [], ...opts });
  await page.evaluate(() => {
    document.body.classList.remove('friend-welcome');
    map.setView([47, 2.15], 9, { animate: false });
  });
  await expect(page.locator('.leaflet-marker-icon.leaflet-interactive').first()).toBeVisible();
  return res;
};

test('F58: пальцем мимо точки открывается ближайшая; мышью — только сама точка', async ({ page }, info) => {
  const { errors } = await openNear(page);
  const a = await pointOf(page, 'ci_a');
  const b = await pointOf(page, 'ci_b');
  const popup = page.locator('.leaflet-popup-content');
  if (!isPhone(info)) {
    await page.mouse.click(a.x, a.y - 16);
    await page.waitForTimeout(300);
    await expect(popup.filter({ hasText: 'Первый' })).toHaveCount(0);
  } else {
    await page.touchscreen.tap(a.x + 17, a.y);
    await expect(popup).toContainText('Первый');
    await page.evaluate(() => map.closePopup());
    await page.touchscreen.tap(b.x, b.y - 17);
    await expect(popup).toContainText('Второй');
  }
  await expectNoErrors(errors);
});

test('F58: кружок группы ловит палец в 18 px от середины', async ({ page }, info) => {
  test.skip(!isPhone(info), 'только сенсорный экран');
  await openNear(page);
  await page.evaluate(() => map.setView([47, 2.15], 6, { animate: false }));
  const cluster = page.locator('.cluster-icon');
  await expect(cluster).toHaveCount(1);
  const box = await cluster.boundingBox();
  // мышью в «сенсорном» окне: у касания Chrome сам подтягивает палец к ближайшей кнопке и прячет разницу
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + 18);
  await expect.poll(() => page.evaluate(() => map.getZoom())).toBeGreaterThan(6);
});

for (const build of ['friends']) {
  test(`F58 (${build}): зона нажатия есть и у друзей`, async ({ page }, info) => {
    test.skip(!isPhone(info), 'только сенсорный экран');
    await openApp(page, { build });
    const { id, name } = await page.evaluate(() => {
      document.body.classList.remove('friend-welcome');
      const e = allEntries.find(x => x.type === 'city' && x.status !== 'wishlist');
      map.setView([e.lat, e.lng], 10, { animate: false });
      return { id: e.id, name: e.name };
    });
    const p = await pointOf(page, id);
    await page.mouse.click(p.x + 16, p.y);
    await expect(page.locator('.leaflet-popup-content')).toContainText(name);
    // карточка самой точки, а не страны под ней (та тоже называет города)
    await expect(page.locator('.leaflet-popup-content .cpop-status')).toHaveCount(0);
  });
}

test('v3.49: «Снять отметку» дома и «Отменить» — описание поездки на месте', async ({ page }) => {
  await setHome(page, MOSCOW);
  const { errors } = await openApp(page, {
    entries: [{ ...russia[0], trip: 'Домой' }],
    races: [],
    tripMeta: { Домой: { narrative: 'Выдуманное описание' } }
  });
  await page.evaluate(() => removeHomeMarks());
  await page.locator('#undoDeleteBtn').click();
  await expect.poll(() => page.evaluate(() => allEntries.length)).toBe(1);
  expect(await page.evaluate(() => tripMeta['Домой'] && tripMeta['Домой'].narrative)).toBe('Выдуманное описание');
  await expectNoErrors(errors);
});
