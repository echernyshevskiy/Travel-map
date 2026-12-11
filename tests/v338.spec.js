// v3.38: ссылка для друзей не открывает основную карту, а вкладка панели,
// запомненная в основной версии, не оставляет панель друзей пустой.
// Сервис-воркер настоящий; обе версии на одном адресе и делят хранилище (как на сайте).
const { test, expect } = require('@playwright/test');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { APP, sampleEntries, sampleRaces } = require('./helpers');

test.use({ serviceWorkers: 'allow' });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.css': 'text/css' };
let server, base;

test.beforeAll(async () => {
  for (const d of ['', 'friends/'])
    expect(fs.existsSync(path.join(APP, d + 'index.html')), 'нет ' + d + 'index.html (для друзей — собрать build-friends)').toBe(true);
  server = http.createServer((req, res) => {
    let rel = decodeURIComponent(req.url.split(/[?#]/)[0]);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.join(APP, rel);
    if (!file.startsWith(APP) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(r => server.listen(0, r));
  base = `http://localhost:${server.address().port}/`;
});
test.afterAll(() => {
  server.closeAllConnections();
  return new Promise(r => server.close(r));
});

test.describe('v3.38', () => {
  test.beforeEach(async ({ context }) => {
    await context.route(
      url => !String(url).startsWith(base),
      r => r.abort()
    );
    await context.addInitScript(
      ({ entries, races }) => {
        if (location.protocol === 'about:') return; // на пустой стартовой странице хранилища нет
        if (location.pathname.includes('/friends/')) return;
        if (!localStorage.getItem('travel-map-data')) {
          localStorage.setItem('travel-map-data', JSON.stringify({ entries, races, tripMeta: {} }));
          localStorage.setItem('travel-map-basemap', 'plain');
        }
      },
      { entries: sampleEntries(), races: sampleRaces() }
    );
  });

  // основная версия открыта, воркер установлен и управляет страницей
  async function installMain(page) {
    await page.goto(base);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  }
  const expectFriends = async page => {
    await expect(page.locator('.ro-badge')).toHaveText('Только просмотр');
    await expect(page.locator('#stab-add')).toBeHidden();
  };

  test('после основной версии все адреса внутри области открывают версию для друзей', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
    await installMain(page);
    for (const suffix of ['friends/', 'friends/index.html', 'friends/#trip=%D0%9A%D0%B0%D0%B2%D0%BA%D0%B0%D0%B7%202023', 'friends/?x=1']) {
      await page.goto(base + suffix);
      await expectFriends(page);
    }
    // воркер друзей уже управляет страницей — и со второго захода то же
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.goto(base + 'friends/');
    await expectFriends(page);
  });

  test('основная версия по-прежнему открывается из копии', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
    await installMain(page);
    await page.goto(base + 'friends/');
    await expectFriends(page);
    await page.goto(base);
    await expect(page.locator('#stab-add')).toBeVisible();
    await expect(page.locator('.ro-badge')).toHaveCount(0);
    // копия есть и это главная
    const keys = await page.evaluate(async () => {
      const c = await caches.open('travel-map-shell-edit-v6');
      return (await c.keys()).map(r => new URL(r.url).pathname);
    });
    expect(keys).toEqual(['/']);
    // без сети — из копии
    await page.context().setOffline(true);
    await page.goto(base);
    await expect(page.locator('#stab-add')).toBeVisible();
  });

  test('вкладка «Данные», запомненная в основной, не оставляет панель друзей пустой', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'вкладки панели — только на компьютере');
    await installMain(page);
    await page.click('#stab-data');
    await expect(page.locator('#stab-data')).toHaveAttribute('aria-selected', 'true');
    await page.goto(base + 'friends/');
    await expectFriends(page);
    await expect(page.locator('#stab-list')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#entryList')).toBeVisible();
    // а основная помнит свою
    await page.goto(base);
    await expect(page.locator('#stab-data')).toHaveAttribute('aria-selected', 'true');
  });

  test('чужое запомненное значение вкладки (скрытая «Добавить») у друзей не ломает панель', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'вкладки панели — только на компьютере');
    await page.addInitScript(() => {
      if (location.protocol === 'about:') return; // на пустой стартовой странице хранилища нет
      if (location.pathname.includes('/friends/')) localStorage.setItem('travel-map-sidetab-friends', 'data');
    });
    await page.goto(base + 'friends/');
    await expect(page.locator('#stab-list')).toHaveAttribute('aria-selected', 'true');
  });
});
