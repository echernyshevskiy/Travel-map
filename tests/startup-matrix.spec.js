// Общий тест запуска: каждый раздел × обе версии × обе раскладки. «Холодный»
// запуск: состояние задано заранее, как его оставил прошлый визит (запомненная
// вкладка или адрес #…), и раздел должен показать данные сразу после загрузки.
// Ошибки в консоли роняют тест сами (tests/console-guard.js).
// Все записи — выдуманные.
//
// НОВЫЙ РАЗДЕЛ ПРИЛОЖЕНИЯ ОБЯЗАН ПОЯВИТЬСЯ В ТАБЛИЦЕ SECTIONS — одной строкой.
// Вкладку, которой нет в таблице, ловит последний тест файла.
const { test, expect } = require('@playwright/test');
const { openApp, encodePolyline, expectNoErrors } = require('./helpers');
const { largeData } = require('./fixtures/large-data');
const friendsSample = require('./fixtures/friends-sample.json');

const isPhone = info => info.project.name === 'phone';

// ---------- обе версии и числа из их данных ----------
// Числа считаются по самим данным фикстуры, а не записаны константами.
const HOME_COUNTRY = 'Russia'; // дом: в основной версии его задаёт home: true, у друзей он по умолчанию
function facts({ entries }) {
  const trips = [...new Set(entries.map(e => e.trip).filter(Boolean))];
  // «Посещено стран» в статистике — отмеченные записью «Страна» плюс страна дома (src/lib/countries.js)
  const countries = new Set([...entries.filter(e => e.type === 'country' && e.status !== 'wishlist').map(e => e.countryKey), HOME_COUNTRY]);
  const trip = trips[0];
  return { records: entries.length, trips: trips.length, countries: countries.size, trip, tripRecords: entries.filter(e => e.trip === trip).length };
}

const large = largeData(encodePolyline);
const VERSIONS = [
  { id: 'edit', label: 'основная версия', options: { ...large, home: true }, facts: facts(large) },
  // данные уже внутри app/friends/index.html (build-friends.mjs --data tests/fixtures/friends-sample.json)
  { id: 'friends', label: 'версия для друзей', options: { build: 'friends', entries: [], races: [] }, facts: facts(friendsSample) }
];

// ---------- проверки разделов ----------
const listCount = (page, n) => expect(page.locator('#listSwitchCount')).toHaveText(String(n));

async function checkList(page, f) {
  await expect(page.locator('#entryList .entry-row').first()).toBeVisible();
  await listCount(page, f.records);
}
async function checkTrips(page, f) {
  await expect(page.locator('#tripsView .trip-tile').first()).toBeVisible();
  await expect(page.locator('#tripsView .trip-tile')).toHaveCount(f.trips);
}
async function checkStats(page, f) {
  await expect(page.locator('#statCountriesF')).toBeVisible();
  await expect(page.locator('#statCountriesF')).toHaveText(String(f.countries));
}
async function checkFilters(page, f) {
  // чипы поездок: по одному на поездку и «Все»
  await expect(page.locator('#tripChips > *')).toHaveCount(f.trips + 1);
}
async function checkMap(page, f) {
  await expect(page.locator('#map .leaflet-marker-icon, #map path.leaflet-interactive').first()).toBeVisible();
  await listCount(page, f.records);
}

// ---------- таблица разделов ----------
// desktop — вкладка боковой панели; phone — нижняя вкладка (stats: true — ещё
// переключить «Список» на «Статистику»); area — что должно быть на экране и не пустым;
// editOnly — раздела нет в версии для друзей ('desktop' — нет только на компьютере).
const SECTIONS = [
  { name: 'Карта', phone: 'map', area: '#map', check: checkMap },
  { name: 'Добавить', desktop: 'add', phone: 'add', area: '#addEntrySection', editOnly: true },
  { name: 'Список', desktop: 'list', phone: 'list', area: '#entryList', check: checkList },
  { name: 'Поездки', desktop: 'trips', phone: 'trips', area: '#tripsView', check: checkTrips },
  { name: 'Статистика', desktop: 'stats', phone: 'list', stats: true, area: '#mnavStatsSection', check: checkStats },
  { name: 'Фильтры', desktop: 'filters', phone: 'filters', area: '#sidebar [data-mtab="filters"] >> visible=true', check: checkFilters },
  // у друзей на компьютере вкладки «Настройки» нет: настраивать нечего; на телефоне это «Ещё»
  { name: 'Настройки / Ещё', desktop: 'data', phone: 'more', area: '#sidebar [data-mtab="more"] >> visible=true', editOnly: 'desktop' }
];

// Запомненная вкладка — под тем же ключом, что у приложения (SIDE_TAB_KEY, 44a-side-tabs.js)
async function rememberTab(page, versionId, tab) {
  await page.addInitScript(
    ([key, tab]) => localStorage.setItem(key, tab),
    [versionId === 'friends' ? 'travel-map-sidetab-friends' : 'travel-map-sidetab', tab]
  );
}

async function expectFilled(page, selector) {
  const area = page.locator(selector).first();
  await expect(area).toBeVisible();
  await expect.poll(async () => (await area.innerText()).trim().length + (await area.locator('svg, canvas, input, button').count())).toBeGreaterThan(0);
  // данные есть — значит, ни «Поездок пока нет», ни «Пока нет ни одной отметки»
  await expect(area).not.toContainText(/пока (нет|пусто|ничего нет)/i);
}

for (const version of VERSIONS) {
  test.describe(`запуск: ${version.label}`, () => {
    for (const section of SECTIONS) {
      test(`раздел «${section.name}»`, async ({ page }, info) => {
        const phone = isPhone(info);
        const tab = phone ? section.phone : section.desktop;
        test.skip(!tab, phone ? 'на телефоне такой вкладки нет' : 'на компьютере карта видна всегда, отдельной вкладки нет');
        const absent = section.editOnly === true || (section.editOnly === 'desktop' && !phone);
        test.skip(absent && version.id === 'friends', 'в версии для друзей раздела нет: только просмотр');
        // на телефоне запоминать нечего (запуск всегда с карты), но ключ мог остаться
        // после широкого экрана — запуск с ним тоже должен работать
        await rememberTab(page, version.id, section.desktop || 'list');
        const { errors } = await openApp(page, version.options);
        if (phone && tab !== 'map') {
          await page.click(`[data-mtab-btn="${tab}"]`);
          if (section.stats) await page.click('#listSwitch [data-lsw="stats"]');
        } else if (!phone) {
          await expect(page.locator('body')).toHaveClass(new RegExp(`\\bstab-${tab}\\b`));
        }
        await expectFilled(page, section.area);
        if (section.check) await section.check(page, version.facts);
        await expectNoErrors(errors);
      });
    }

    test('открытие по ссылке на поездку', async ({ page }) => {
      const { trip, tripRecords } = version.facts;
      const { errors } = await openApp(page, { ...version.options, hash: '#trip=' + encodeURIComponent(trip) });
      const modal = page.locator('#tripPageModal');
      await expect(modal).toBeVisible();
      await expect(modal).toContainText(trip);
      await expectFilled(page, '#tripPageModal');
      // под страницей поездки карта и список уже отобраны по ней
      await listCount(page, tripRecords);
      await expectNoErrors(errors);
    });
  });
}

test('каждая вкладка приложения есть в таблице разделов', async ({ page }, info) => {
  const phone = isPhone(info);
  await openApp(page);
  const attr = phone ? 'data-mtab-btn' : 'data-stab';
  const inApp = await page.locator(`[${attr}]`).evaluateAll((els, attr) => els.map(e => e.getAttribute(attr)), attr);
  const inTable = new Set(SECTIONS.map(s => (phone ? s.phone : s.desktop)).filter(Boolean));
  expect([...new Set(inApp)].filter(t => !inTable.has(t))).toEqual([]);
});
