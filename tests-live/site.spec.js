// Что видит посетитель опубликованного сайта: обе версии открываются, версия
// свежая, сервис-воркер основной версии не подменяет версию для друзей (v3.37).
//
// ПРИВАТНОСТЬ: в версии для друзей настоящие данные, а журнал запусков публичный.
// В лог — только числа и да/нет. Поэтому здесь нет проверок по локаторам и
// кликов (Playwright при ошибке цитирует текст страницы), а тексты ошибок
// консоли не печатаются — только их число и вид.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

// LIVE_SITE — только для отладки самой проверки на локальной копии сайта
const SITE = process.env.LIVE_SITE || require('../package.json').homepage; // с «/» на конце
const FRIENDS = SITE + 'friends/';
const WAIT_MS = Number(process.env.LIVE_WAIT_MINUTES || 0) * 60_000;
const expected = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8').match(/Версия: v(\d+)\.(\d+)/);
const asNumber = m => (m ? Number(m[1]) * 1000 + Number(m[2]) : 0);
const yes = v => (v ? 'да' : 'нет');

// ---------- версия свежая ----------
for (const [label, url] of [
  ['основная версия', SITE],
  ['версия для друзей', FRIENDS]
]) {
  test(`${label}: на сайте версия не старше, чем в репозитории`, async ({ request }, info) => {
    test.skip(info.project.name !== 'desktop', 'от раскладки не зависит');
    test.setTimeout(WAIT_MS + 3 * 60_000);
    const deadline = Date.now() + WAIT_MS;
    let found = null;
    let status = 0;
    for (;;) {
      // ?t= — мимо кэша GitHub Pages (он держит страницу до 10 минут)
      const res = await request.get(`${url}?t=${Date.now()}`, { timeout: 60_000 }).catch(() => null);
      status = res ? res.status() : 0;
      const html = res && res.ok() ? await res.text().catch(() => '') : '';
      found = html.match(/id="legendVersion">v(\d+)\.(\d+)/);
      if (asNumber(found) >= asNumber(expected) || Date.now() >= deadline) break;
      await new Promise(r => setTimeout(r, 30_000));
    }
    const show = m => (m ? `v${m[1]}.${m[2]}` : 'не найдена');
    console.log(`${label}: ответ ${status}, версия на сайте ${show(found)}, в репозитории ${show(expected)}`);
    expect(status, 'код ответа сайта').toBe(200);
    expect(asNumber(found), 'версия на сайте (3044 — это v3.44)').toBeGreaterThanOrEqual(asNumber(expected));
  });
}

// ---------- открытие в браузере ----------
// Чужие адреса (тайлы карты) обрываются: проверяется свой сайт, а не чужие
// серверы. Считаются все остальные ошибки.
async function watch(context) {
  const errors = [];
  const blocked = new Set();
  await context.route(
    url => !url.href.startsWith(new URL(SITE).origin + '/'),
    route => {
      blocked.add(route.request().url());
      return route.abort();
    }
  );
  context.on('console', m => {
    const text = m.text();
    if (m.type() === 'error') errors.push({ kind: 'console.error', text, url: m.location().url });
    else if (m.type() === 'warning' && text.startsWith('[Карта путешествий] ')) errors.push({ kind: 'журнал приложения', text });
  });
  context.on('weberror', e => errors.push({ kind: 'ошибка страницы', text: String(e.error().message) }));
  // известная, ждёт решения владельца: у страницы не задан значок вкладки, и браузер
  // сам просит favicon.ico в корне домена, которого там нет
  const noFavicon = e => e.url === new URL('/favicon.ico', SITE).href && e.text.includes('status of 404');
  return () => errors.filter(e => !(e.text === 'Failed to load resource: net::ERR_FAILED' && blocked.has(e.url)) && !noFavicon(e));
}

// только вид и число; из текста — разве что название типа ошибки (TypeError)
function summary(list) {
  const count = {};
  list.forEach(e => {
    const type = (e.text.match(/\b[A-Z][A-Za-z]*Error\b/) || [''])[0];
    const key = `${e.kind}${type ? ' ' + type : ''}`;
    count[key] = (count[key] || 0) + 1;
  });
  return Object.entries(count)
    .map(([k, n]) => `${k}: ${n}`)
    .join(', ');
}
function expectClean(errors, label) {
  const list = errors();
  console.log(`${label}: ошибок в консоли ${list.length}${list.length ? ` (${summary(list)})` : ''}`);
  expect(list.length, 'ошибок в консоли').toBe(0);
}

async function ready(page) {
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 60_000 });
  await page.waitForTimeout(3000); // поздние ошибки: фоновые загрузки, сервис-воркер
}
async function open(page, url) {
  const res = await page.goto(url);
  expect(res.status(), 'код ответа сайта').toBe(200);
  await ready(page);
}
const state = page =>
  page.evaluate(() => {
    const entries = window.__travelMap.allEntries;
    const shown = el => !!el && el.getClientRects().length > 0;
    return {
      readOnly: !!document.querySelector('.ro-badge'),
      canAdd: [...document.querySelectorAll('#stab-add, [data-mtab-btn="add"]')].some(shown),
      welcome: shown(document.getElementById('mapWelcome')),
      records: entries.length,
      trips: new Set(entries.map(e => e.trip).filter(Boolean)).size
    };
  });
const describe = s => `только просмотр: ${yes(s.readOnly)}, есть «Добавить»: ${yes(s.canAdd)}, записей ${s.records}, поездок ${s.trips}`;

function expectFriends(s) {
  expect(s.readOnly, 'есть пометка «Только просмотр»').toBe(true);
  expect(s.canAdd, 'есть вкладка «Добавить»').toBe(false);
  expect(s.records, 'число записей').toBeGreaterThan(0);
  expect(s.trips, 'число поездок').toBeGreaterThan(0);
}

test('основная версия открывается в чистом браузере', async ({ context, page }) => {
  const errors = await watch(context);
  await open(page, SITE);
  const s = await state(page);
  console.log(`основная версия: ${describe(s)}, приветствие первого запуска: ${yes(s.welcome)}`);
  expect(s.readOnly, 'есть пометка «Только просмотр»').toBe(false);
  expect(s.canAdd, 'есть вкладка «Добавить»').toBe(true);
  expect(s.records, 'число записей в чистом браузере').toBe(0);
  expect(s.welcome, 'видно приветствие первого запуска').toBe(true);
  expectClean(errors, 'основная версия');
});

test('версия для друзей открывается', async ({ context, page }) => {
  const errors = await watch(context);
  await open(page, FRIENDS);
  const s = await state(page);
  console.log(`версия для друзей: ${describe(s)}`);
  expectFriends(s);
  expectClean(errors, 'версия для друзей');
});

// v3.37: на устройстве, где открывали основную версию, её сервис-воркер отдавал
// свою копию и по адресу /friends/
test('после основной версии по адресу /friends/ открывается версия для друзей', async ({ context, page }) => {
  const errors = await watch(context);
  await open(page, SITE);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await ready(page);
  const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
  console.log(`сервис-воркер основной версии управляет страницей: ${yes(controlled)}`);
  expect(controlled, 'сервис-воркер установился').toBe(true);

  // первый заход и повторный: второй идёт уже через сервис-воркер самой версии для друзей
  for (const visit of ['первый заход', 'повторный заход']) {
    await open(page, FRIENDS);
    const s = await state(page);
    console.log(`/friends/, ${visit}: ${describe(s)}`);
    expectFriends(s);
  }
  expectClean(errors, 'переход между версиями');
});
