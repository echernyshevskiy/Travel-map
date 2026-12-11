// v3.44: «Поездки», открытые при запуске, показывали «Поездок пока нет»: список
// рисовался раньше, чем читались данные, и после загрузки не перерисовывался.
// Все записи — выдуманные.
const { test, expect } = require('@playwright/test');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { openApp, sampleEntries, expectNoErrors, ROOT, APP } = require('./helpers');

const isPhone = info => info.project.name === 'phone';

function buildFriends(entries) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'friends-v344-'));
  const dataFile = path.join(tmp, 'data.json');
  fs.writeFileSync(dataFile, JSON.stringify({ savedAt: '2026-11-01T10:00:00.000Z', races: [], tripMeta: {}, entries }));
  const out = path.join(tmp, 'friends', 'index.html');
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-friends.mjs'), '--src', path.join(APP, 'index.html'), '--out', out, '--data', dataFile], {
    env: { ...process.env, FRIENDS_DELAY_DAYS: '0' }
  });
  return out;
}

// запомненная вкладка панели + запись всего, что успело показаться в «Поездках»
async function rememberTrips(page) {
  await page.addInitScript(() => {
    localStorage.setItem('travel-map-sidetab', 'trips');
    localStorage.setItem('travel-map-sidetab-friends', 'trips');
    window.__emptyTripsSeen = false;
    new MutationObserver(() => {
      if (document.querySelector('#tripsView .trips-empty')) window.__emptyTripsSeen = true;
    }).observe(document, { childList: true, subtree: true });
  });
}

async function expectTripsShown(page) {
  await expect(page.locator('#tripsView .trip-tile').first()).toBeVisible();
  await expect(page.locator('#tripsView')).toContainText('Кавказ 2023');
  await expect(page.locator('#tripsView .trips-empty')).toHaveCount(0);
}

for (const build of ['friends', 'edit']) {
  const label = build === 'friends' ? 'версия для друзей' : 'основная версия';
  const options = () => (build === 'friends' ? { build, friendsHtml: buildFriends(sampleEntries()), entries: [] } : {});

  test(`${label}, компьютер: запомненные «Поездки» видны сразу после загрузки`, async ({ page }, info) => {
    test.skip(isPhone(info), 'боковые вкладки — только на компьютере');
    await rememberTrips(page);
    const { errors } = await openApp(page, options());
    await expect(page.locator('body')).toHaveClass(/stab-trips/);
    await expectTripsShown(page);
    // «Поездок пока нет» не мелькало и до загрузки данных
    expect(await page.evaluate(() => window.__emptyTripsSeen)).toBe(false);
    await expectNoErrors(errors);
  });

  test(`${label}, телефон: «Поездки» открываются сразу после загрузки`, async ({ page }, info) => {
    test.skip(!isPhone(info), 'шторка — только на телефоне');
    await rememberTrips(page);
    const { errors } = await openApp(page, options());
    await page.click('[data-mtab-btn="trips"]');
    await expectTripsShown(page);
    expect(await page.evaluate(() => window.__emptyTripsSeen)).toBe(false);
    await expectNoErrors(errors);
  });
}

test('открытые «Поездки» обновляются, когда данные меняются', async ({ page }, info) => {
  await rememberTrips(page);
  const { errors } = await openApp(page);
  if (isPhone(info)) await page.click('[data-mtab-btn="trips"]');
  await expectTripsShown(page);
  const added = { ...sampleEntries().find(e => e.id === 'ci_kz'), id: 'imp_trip', name: 'Свияжск', trip: 'Волга 2022' };
  await page.setInputFiles('#importInput', {
    name: 'add.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ entries: [added] }))
  });
  await page.evaluate(() => document.getElementById('importModeAdd').click());
  await expect(page.locator('#tripsView')).toContainText('Волга 2022');
  await expectNoErrors(errors);
});

test('без поездок вкладка по-прежнему говорит об этом словами', async ({ page }, info) => {
  await rememberTrips(page);
  const { errors } = await openApp(page, { entries: sampleEntries().map(e => ({ ...e, trip: undefined })) });
  if (isPhone(info)) await page.click('[data-mtab-btn="trips"]');
  await expect(page.locator('#tripsView .trips-empty')).toContainText('Поездок пока нет');
  await expectNoErrors(errors);
});
