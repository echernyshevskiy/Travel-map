// v3.43: мелкая шлифовка по разбору 09.12.2026 (F10, F13, F16–F24, FF6, FF7,
// FF9–FF11) и честное «дом не указан» при импорте истории Google. Все записи — выдуманные.
const { test, expect } = require('@playwright/test');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { openApp, sampleEntries, encodePolyline, expectNoErrors, ROOT, APP } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const city = (id, name, extra) => ({
  id,
  type: 'city',
  name,
  year: 2023,
  month: 5,
  lat: 41.7,
  lng: 44.8,
  countryKey: 'Georgia',
  color: '#3F5240',
  status: 'visited',
  photos: [],
  ...extra
});

function buildFriends(entries) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'friends-v343-'));
  const dataFile = path.join(tmp, 'data.json');
  fs.writeFileSync(dataFile, JSON.stringify({ savedAt: '2026-11-01T10:00:00.000Z', races: [], tripMeta: {}, entries }));
  const out = path.join(tmp, 'friends', 'index.html');
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-friends.mjs'), '--src', path.join(APP, 'index.html'), '--out', out, '--data', dataFile], {
    env: { ...process.env, FRIENDS_DELAY_DAYS: '0' }
  });
  return out;
}

test('F10: темп в «Проверке данных» — с одним «/км»', async ({ page }) => {
  const fast = {
    id: 'rt_fast',
    type: 'route',
    name: 'Слишком быстрая пробежка',
    year: 2024,
    month: 6,
    activity: 'running',
    distanceKm: 10,
    durationMin: 12,
    color: '#3F5240',
    status: 'visited',
    photos: [],
    coordsEncoded: encodePolyline([
      [55.7, 37.6],
      [55.75, 37.7]
    ])
  };
  const { errors } = await openApp(page, { entries: [...sampleEntries(), fast] });
  await page.evaluate(() => document.getElementById('openDiagnosticsBtn').click());
  const body = page.locator('#diagnosticsModal');
  await expect(body).toContainText('Слишком быстрая пробежка');
  expect(await body.textContent()).not.toMatch(/\/км\s*\/км/);
  await expectNoErrors(errors);
});

test('F17: паспорт говорит, сколько стран и печатей и почему их не поровну', async ({ page }) => {
  const { errors } = await openApp(page, { home: true });
  await page.evaluate(() => document.getElementById('openPassportBtn').click());
  await expect(page.locator('#passportCount')).toHaveText(/^3 страны из \d+ \(\d+% мира\) · 2 печати: дома печать не ставят$/);
  await expectNoErrors(errors);
});

test.describe('F13: после удаления из правки — туда, откуда пришли', () => {
  const has = page => page.evaluate(() => allEntries.some(e => e.id === 'ci_kz'));

  test('из списка — в список, отмена возвращает запись', async ({ page }, info) => {
    const { errors } = await openApp(page);
    await page.click(isPhone(info) ? '[data-mtab-btn="list"]' : '#stab-list');
    await page.locator('#entryList .entry-row[data-entry-id="ci_kz"] [data-act="edit"]').click();
    await page.click('#editDeleteBtn');
    if (isPhone(info)) await expect(page.locator('body')).toHaveClass(/\bmtab-list\b/);
    else await expect(page.locator('#stab-list')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#saveBtn')).toBeHidden();
    await page.click('#undoDeleteBtn');
    await expect.poll(() => has(page)).toBe(true);
    await expectNoErrors(errors);
  });

  test('с карты — на карту', async ({ page }, info) => {
    const { errors } = await openApp(page);
    if (!isPhone(info)) await page.click('#stab-stats');
    await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'ci_kz')));
    await page.click('#editDeleteBtn');
    if (isPhone(info)) await expect(page.locator('body')).not.toHaveClass(/\bmtab-open\b/);
    else await expect(page.locator('#stab-stats')).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => has(page)).toBe(false);
    await expectNoErrors(errors);
  });
});

test('F16: заголовок раздела не повторяет название вкладки', async ({ page }) => {
  const { errors } = await openApp(page);
  const title = page.locator('#mnavStatsSection > .section-title').first();
  await expect(title).toHaveText('Сводка (с учётом фильтров)');
  await expectNoErrors(errors);
});

test('F18: главная кнопка настроек одна — копия', async ({ page }) => {
  const { errors } = await openApp(page);
  await expect(page.locator('#exportBtn')).toHaveClass(/\bsave-btn\b/);
  await expect(page.locator('#syncConnectBtn')).not.toHaveClass(/\bsave-btn\b/);
  const order = await page.evaluate(() => [...document.querySelectorAll('#backupSection, #syncSection')].map(s => s.id));
  expect(order).toEqual(['backupSection', 'syncSection']);
  await expectNoErrors(errors);
});

test('F19: латинские названия в сводке — шрифтом текста', async ({ page }) => {
  const latin = city('ci_lis', 'Lisbon', { year: 2025, month: 11, lat: 38.72, lng: -9.14, countryKey: 'Portugal' });
  const { errors } = await openApp(page, { entries: [latin], races: [], home: true });
  const font = sel =>
    page.evaluate(s => {
      const el = document.querySelector(s);
      return el && { text: el.textContent, family: getComputedStyle(el).fontFamily };
    }, sel);
  for (const sel of ['#mapGlanceFull .fig-name', '#statFarthestF .fig-name']) {
    await expect.poll(async () => (await font(sel))?.text || '').toContain('Lisbon');
    const f = await font(sel);
    expect(f.family).toContain('EB Garamond');
    expect(f.family).not.toContain('Courier');
  }
  await expectNoErrors(errors);
});

test('F20 и F24: линейное сердце без встроенных стилей и «В одиночку»', async ({ page }) => {
  const { errors } = await openApp(page);
  const label = page.locator('label:has(#fieldFavorite)');
  await expect(label.locator('svg')).toHaveCount(1);
  expect(await label.innerHTML()).not.toContain('❤');
  expect(await label.innerHTML()).not.toContain('style=');
  await expect(page.locator('#fieldCompany option[value="alone"]')).toHaveText('В одиночку');
  await expect(page.locator('#bulkCompanyValue option[value="alone"]')).toHaveText('В одиночку');
  await expectNoErrors(errors);
});

test('F21: пока идёт поиск в сети, «Ищу…» видно и под длинным списком', async ({ page }, info) => {
  const { errors } = await openApp(page);
  await page.route('**/nominatim.openstreetmap.org/**', () => {}); // ответа нет — поиск «идёт»
  if (isPhone(info)) await page.click('[data-mtab-btn="add"]');
  await page.fill('#citySearch', 'сан');
  await page.locator('#citySuggest .suggest-online').click();
  const row = page.locator('#citySuggest .suggest-empty', { hasText: 'Ищу' });
  await expect(row).toBeVisible();
  const inside = await row.evaluate(el => {
    const r = el.getBoundingClientRect(),
      b = el.parentElement.getBoundingClientRect();
    return r.top >= b.top - 1 && r.bottom <= b.bottom + 1;
  });
  expect(inside).toBe(true);
  await expectNoErrors(errors);
});

test('F22: на оттиске поездки — год начала, срок — строкой', async ({ page }, info) => {
  const entries = [city('a', 'Тбилиси', { year: 2018, month: 12, trip: 'Зимовка' }), city('b', 'Батуми', { year: 2019, month: 1, trip: 'Зимовка' })];
  const { errors } = await openApp(page, { entries });
  await page.click(isPhone(info) ? '[data-mtab-btn="trips"]' : '#stab-trips');
  await expect(page.locator('.trip-tile-stamp').first()).toHaveText('2018');
  await expect(page.getByText('2018–2019').first()).toBeVisible();
  await expectNoErrors(errors);
});

test('F23: подписи мини-карты не наезжают, начало и конец на месте', async ({ page }) => {
  const wp = [
    [41.69, 44.8],
    [41.84, 44.72],
    [41.98, 44.11],
    [42.0, 44.0],
    [41.99, 43.98],
    [41.84, 43.38],
    [41.38, 43.28]
  ];
  const names = ['Тбилиси', 'Мцхета', 'Гори', 'Уплисцихе', 'Квахврели', 'Боржоми', 'Вардзия'];
  const route = {
    id: 'rt_ge',
    type: 'route',
    name: 'Тбилиси — Вардзия',
    year: 2023,
    month: 5,
    trip: 'Грузия',
    activity: 'roadtrip',
    color: '#3F5240',
    status: 'visited',
    photos: [],
    distanceKm: 260,
    isEstimated: true,
    coordsEncoded: encodePolyline(wp),
    waypointNames: names,
    waypointCoords: wp
  };
  const { errors } = await openApp(page, { entries: [route] });
  await page.evaluate(() => openTripPage('Грузия'));
  await page.locator('.tp-route-map').scrollIntoViewIfNeeded();
  const labels = page.locator('.tp-route-map .tp-map-label');
  await expect(labels.filter({ hasText: 'Тбилиси' })).toHaveCount(1);
  await expect(labels.filter({ hasText: 'Вардзия' })).toHaveCount(1);
  const overlaps = await labels.evaluateAll(els => {
    const r = els.map(e => e.getBoundingClientRect());
    let n = 0;
    r.forEach((a, i) =>
      r.slice(i + 1).forEach(b => {
        if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) n++;
      })
    );
    return n;
  });
  expect(overlaps).toBe(0);
  await expectNoErrors(errors);
});

test('FF6 и FF7: карточка у друзей без «Поездка: Поездка» и с подписью цели', async ({ page }) => {
  const out = buildFriends([
    city('ci_a', 'Тбилиси', { trip: 'Поездка 2023', purpose: 'tourism' }),
    city('ci_b', 'Казань', { trip: 'Волга', lat: 55.79, lng: 49.12, countryKey: 'Russia' })
  ]);
  const { errors } = await openApp(page, { build: 'friends', friendsHtml: out, entries: [] });
  await page.evaluate(() => focusEntry(allEntries.find(e => e.id === 'ci_a')));
  const card = page.locator('.leaflet-popup .epop');
  await expect(card.locator('.epop-trip-main')).toHaveText('Поездка 2023');
  await expect(card).toContainText('Цель: туризм');
  await page.evaluate(() => focusEntry(allEntries.find(e => e.id === 'ci_b')));
  await expect(page.locator('.leaflet-popup .epop-trip-main', { hasText: 'Волга' })).toHaveText('Поездка: Волга');
  await expectNoErrors(errors);
});

test('FF10: остановки поездки — по датам, без дат — в порядке записи', async ({ page }) => {
  const trip = { trip: 'Круг' };
  const entries = [
    city('a', 'Третий', { ...trip, month: 7, tripOrder: 1 }),
    city('b', 'Без даты', { ...trip, month: undefined, tripOrder: 2 }),
    city('c', 'Первый', { ...trip, month: 5, dateFrom: '2023-05-02', tripOrder: 3 }),
    city('d', 'Второй', { ...trip, month: 5, dateFrom: '2023-05-09', tripOrder: 4 })
  ];
  const { errors } = await openApp(page, { entries });
  await page.evaluate(() => openTripPage('Круг'));
  await expect(page.locator('.tp-stop-name')).toHaveText([/Первый/, /Без даты/, /Второй/, /Третий/]);
  await expectNoErrors(errors);
});

test('FF11: приветствие у друзей на телефоне невысокое и не закрывает вкладки', async ({ page }, info) => {
  test.skip(!isPhone(info), 'только телефон');
  const out = buildFriends(sampleEntries());
  const { errors } = await openApp(page, { build: 'friends', friendsHtml: out, entries: [] });
  const box = await page.locator('#mapWelcome').boundingBox();
  const nav = await page.locator('[data-mtab-btn="map"]').boundingBox();
  expect(box.height).toBeLessThanOrEqual(160);
  expect(box.y + box.height).toBeLessThan(nav.y);
  await expect(page.locator('#mapWelcomePassport')).toBeVisible();
  await expectNoErrors(errors);
});

test.describe('импорт истории Google без дома', () => {
  const load = async page => {
    await page.evaluate(() => document.getElementById('openPhotoImportBtn').click());
    await page.click('[data-imp-tab="gtl"]');
    await page.setInputFiles('#gtlInput', path.join(__dirname, 'fixtures', 'timeline-android.json'));
    await expect(page.locator('#gtlStatus')).toContainText('Точек:');
  };

  test('дома нет — об этом сказано, «Указать дом» открывает настройку', async ({ page }) => {
    // записей нет и дом не выбирали — дома у карты нет (v3.39)
    const { errors } = await openApp(page, { entries: [] });
    await load(page);
    await expect(page.locator('#gtlNoHome')).toBeVisible();
    await expect(page.locator('#gtlNoHome')).toContainText('Дом не указан — поездки рядом с домом не отброшены');
    await expect(page.locator('#gtlStatus')).not.toContainText('вне дома');
    await page.click('#gtlSetHome');
    await expect(page.locator('#photoImportModal')).toBeHidden();
    await expect(page.locator('#homeSearch')).toBeVisible();
    await expectNoErrors(errors);
  });

  test('дом есть — предупреждения нет', async ({ page }) => {
    const { errors } = await openApp(page, { home: true });
    await load(page);
    await expect(page.locator('#gtlNoHome')).toBeHidden();
    await expect(page.locator('#gtlStatus')).toContainText('поездок вне дома');
    await expectNoErrors(errors);
  });
});
