// v3.37: повторный заход открывается сразу из сохранённой копии, даже если тело
// страницы тянется очень долго; свежая страница качается в фоне, и открытая
// страница предлагает «Обновить» — только если страница действительно другая.
// Свой маленький сервер: он умеет отдавать страницу медленно, подменять её и
// обрывать на середине. Сервис-воркер настоящий (как в offline-sw.spec.js).
const { test, expect } = require('@playwright/test');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { ROOT, APP, sampleEntries, sampleRaces } = require('./helpers');

test.use({ serviceWorkers: 'allow' });

// номер версии — из исходника, чтобы тест не приходилось править в каждой версии
const VERSION = fs.readFileSync(path.join(ROOT, 'src', 'index.html'), 'utf8').match(/id="legendVersion">(v[\d.]+)</)[1];

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.css': 'text/css'
};
const VARIANTS = [
  { name: 'основная версия', dir: '', needsData: true, text: 'Доступна новая версия' },
  { name: 'версия для друзей', dir: 'friends/', needsData: false, text: 'Доступна новая версия карты' }
];
const sources = {};
const net = { marker: '1', bodyDelayMs: 0, abort: false, done: 0 };
let server, base;

const pageOf = dir => {
  const f = path.join(APP, dir + 'index.html');
  if (!sources[f]) sources[f] = fs.readFileSync(f, 'utf8');
  return sources[f];
};

test.beforeAll(async () => {
  for (const v of VARIANTS)
    expect(fs.existsSync(path.join(APP, v.dir + 'index.html')), 'нет ' + v.dir + 'index.html (для друзей — собрать build-friends)').toBe(true);
  server = http.createServer((req, res) => {
    let rel = decodeURIComponent(req.url.split(/[?#]/)[0]);
    if (rel.endsWith('/')) rel += 'index.html';
    const isPage = rel === '/index.html' || rel === '/friends/index.html';
    if (isPage) {
      const html = pageOf(rel.slice(1, -'index.html'.length)).replace('</head>', `<meta name="v337-marker" content="${net.marker}"></head>`);
      const body = Buffer.from(html);
      const half = Math.floor(body.length / 2);
      res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Content-Length': body.length });
      res.write(body.subarray(0, half));
      const rest = () => {
        if (net.abort) return res.destroy();
        res.end(body.subarray(half), () => net.done++);
      };
      if (net.bodyDelayMs) setTimeout(rest, net.bodyDelayMs);
      else rest();
      return;
    }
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

for (const v of VARIANTS) {
  test.describe(v.name, () => {
    test.beforeEach(async ({ context }) => {
      Object.assign(net, { marker: '1', bodyDelayMs: 0, abort: false, done: 0 });
      await context.route(
        url => !String(url).startsWith(base),
        r => r.abort()
      );
      if (v.needsData)
        await context.addInitScript(
          ({ entries, races }) => {
            if (location.protocol === 'about:') return; // на пустой стартовой странице хранилища нет
            if (!localStorage.getItem('travel-map-data')) {
              localStorage.setItem('travel-map-data', JSON.stringify({ entries, races, tripMeta: {} }));
              localStorage.setItem('travel-map-basemap', 'plain');
            }
          },
          { entries: sampleEntries(), races: sampleRaces() }
        );
    });
    const marker = page => page.evaluate(() => document.querySelector('meta[name="v337-marker"]')?.content);
    const url = () => base + v.dir;
    // первый заход + установка воркера + перезагрузка уже под его управлением
    async function install(page) {
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(url());
      expect(await marker(page)).toBe('1'); // копии не было — страница пришла из сети
      await page.evaluate(() => navigator.serviceWorker.ready);
      await page.reload();
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      return errors;
    }
    const waitServed = async n => {
      await expect.poll(() => net.done, { timeout: 15000 }).toBeGreaterThan(n);
      await new Promise(r => setTimeout(r, 500));
    };

    test('первый заход работает, повторный при долгом теле страницы — сразу', async ({ page }) => {
      const errors = await install(page);
      await expect(page.locator('#legendVersion')).toContainText(VERSION);
      net.bodyDelayMs = 20000; // заголовки быстро, тело — очень долго
      const t0 = Date.now();
      await page.goto(url(), { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#legendVersion', { state: 'attached' });
      const took = Date.now() - t0;
      expect(took, `открылось за ${took} мс`).toBeLessThan(6000);
      expect(await marker(page)).toBe('1');
      expect(errors).toEqual([]);
      net.bodyDelayMs = 0;
    });

    test('сообщение об обновлении: только если страница изменилась, по нажатию — обновляет', async ({ page }, info) => {
      await install(page);
      // та же страница: фоновая проверка идёт, сообщения нет
      let n = net.done;
      await page.reload();
      await waitServed(n);
      await expect(page.locator('#updateBar')).toHaveCount(0);
      // страница на сайте изменилась, но загрузка оборвалась: старая копия остаётся
      net.marker = '2';
      net.abort = true;
      await page.reload();
      await new Promise(r => setTimeout(r, 1500));
      await expect(page.locator('#updateBar')).toHaveCount(0);
      net.abort = false;
      await page.reload();
      expect(await marker(page)).toBe('1'); // копия не испортилась
      // теперь целиком: открыта старая, а сообщение предлагает обновить
      await expect(page.locator('#updateBar')).toBeVisible({ timeout: 15000 });
      await expect(page.locator('#updateBar')).toContainText(v.text);
      expect(await marker(page)).toBe('1');
      if (process.env.V337_SHOT && v.needsData) await page.screenshot({ path: path.join(process.env.V337_SHOT, `v337-${info.project.name}.png`) });
      await page.locator('#updateBar button').click();
      await page.waitForFunction(() => document.querySelector('meta[name="v337-marker"]')?.content === '2');
      await expect(page.locator('#updateBar')).toHaveCount(0);
      // и следующий заход — уже новая версия, без повторного сообщения
      n = net.done;
      await page.reload();
      expect(await marker(page)).toBe('2');
      await waitServed(n);
      await expect(page.locator('#updateBar')).toHaveCount(0);
    });
  });
}
