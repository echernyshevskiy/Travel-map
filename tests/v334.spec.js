// v3.34: «Страны по годам» / «Города по годам» вместо «По годам» и «Новых стран в
// год», сезонность — в годах. Столбик — разные страны (города) за год, тёмная часть —
// впервые за всю историю; фильтр меняет столбики, но не новизну. Записи выдуманные.
const { test, expect } = require('@playwright/test');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { openApp, expectNoErrors, sampleEntries, ROOT, APP } = require('./helpers');
const { manyYearsEntries } = require('./fixtures/many-years');

const isPhone = info => info.project.name === 'phone';
const base = { photos: [], purpose: 'tourism', status: 'visited', color: '#A6592E' };
let n = 0;
const id = () => 'e' + ++n;
const country = (countryKey, name, year, month) => ({ ...base, id: id(), type: 'country', countryKey, name, year, month });
const city = (name, countryKey, year, month, lat = 41.7, lng = 44.8) => ({ ...base, id: id(), type: 'city', name, countryKey, year, month, lat, lng });

// Дом — Россия (по умолчанию). 2019: Италия + 3 города в ней (много записей — одна
// страна); 2020 — пусто; 2021: Италия снова, Франция впервые, Казань (дом в этом году);
// 2022: одна Испания. Месяцы: июль в 2019 и 2021, январь в 2022.
function entries() {
  n = 0;
  return [
    country('Italy', 'Италия', 2019, 7),
    city('Рим', 'Italy', 2019, 7, 41.9, 12.5),
    city('Флоренция', 'Italy', 2019, 7, 43.77, 11.25),
    city('Милан', 'Italy', 2019, 7, 45.46, 9.19),
    country('Italy', 'Италия', 2021, 7),
    country('France', 'Франция', 2021, 7),
    city('Рим', 'Italy', 2021, 7, 41.9, 12.5),
    city('Казань', 'Russia', 2021, 8, 55.79, 49.12),
    country('Spain', 'Испания', 2022, 1)
  ];
}

async function openStats(page, info) {
  if (isPhone(info)) {
    await page.click('[data-mtab-btn="more"]');
    await page.click('#openStatsBtn');
  } else await page.click('#stab-stats');
  await expect(page.locator('#yearChart')).toBeVisible();
}
const bars = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#yearChart .year-bar-wrap')].map(w => ({
      title: w.getAttribute('title'),
      sr: w.querySelector('.sr-only').textContent,
      fresh: w.querySelectorAll('.year-bar-new').length,
      repeat: w.querySelectorAll('.year-bar-repeat').length
    }))
  );

test('страны по годам: разные страны, новые и повторные, дом, пустой год; единицы в подсказке', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: entries() });
  await openStats(page, info);
  await expect(page.locator('#placesYearTitle')).toHaveText('Страны по годам');
  const b = await bars(page);
  expect(b.map(x => x.title)).toEqual([
    '2019 · 1 страна, из них 1 новая',
    '2020 · 0 стран',
    '2021 · 3 страны, из них 1 новая', // Италия повторно, Франция впервые, дом — Казань
    '2022 · 1 страна, из них 1 новая'
  ]);
  // подпись для диктора — та же, что во всплывающей подсказке
  expect(b.map(x => x.sr)).toEqual(b.map(x => x.title));
  expect(b.map(x => [x.fresh, x.repeat])).toEqual([
    [1, 0],
    [0, 0],
    [1, 1],
    [1, 0]
  ]);
  await expect(page.locator('#yearChart .year-bar-wrap').nth(1).locator('.year-bar')).toHaveClass(/is-zero/);
  await expect(page.locator('#yearChartHint')).toContainText('Всего стран: 4');
  await expect(page.locator('#placesYearNote')).toBeHidden();
  await expect(page.locator('.chart-key')).toContainText('новые');
  await expect(page.locator('.chart-key')).toContainText('повторные');
  await expectNoErrors(errors);
});

test('переключатель «Страны · Города»: заголовок, aria-pressed, выбор запоминается', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: entries() });
  await openStats(page, info);
  const btnCities = page.locator('#placesYearMode [data-places="cities"]');
  const btnCountries = page.locator('#placesYearMode [data-places="countries"]');
  await expect(btnCountries).toHaveAttribute('aria-pressed', 'true');
  if (isPhone(info)) {
    const h = await btnCities.evaluate(el => el.getBoundingClientRect().height);
    expect(h).toBeGreaterThanOrEqual(44);
  }
  await btnCities.click();
  await expect(btnCities).toHaveAttribute('aria-pressed', 'true');
  await expect(btnCountries).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#placesYearTitle')).toHaveText('Города по годам');
  // города: 2019 — Рим, Флоренция, Милан; 2021 — Рим (повторно) и Казань; 2022 — городов нет
  expect((await bars(page)).map(x => x.title)).toEqual(['2019 · 3 города, из них 3 новых', '2020 · 0 городов', '2021 · 2 города, из них 1 новый']);
  // навигация раздела ведёт к тому же заголовку
  await expect(page.locator('.stats-nav button', { hasText: 'По годам' })).toHaveCount(1);
  await expect(page.locator('.stats-nav button', { hasText: 'Новые страны' })).toHaveCount(0);

  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await openStats(page, info);
  await expect(page.locator('#placesYearTitle')).toHaveText('Города по годам');
  await expect(page.locator('#placesYearMode [data-places="cities"]')).toHaveAttribute('aria-pressed', 'true');
  await expectNoErrors(errors);
});

test('фильтр меняет столбики, но не новизну; приписка о фильтре', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: entries() });
  await openStats(page, info);
  await page.evaluate(() => {
    activeYears.add(2021);
    buildYearChips();
    applyFilters();
  });
  // отобран только 2021: Италия в нём — всё равно повторная (впервые — в 2019)
  expect((await bars(page)).map(x => x.title)).toEqual(['2021 · 3 страны, из них 1 новая']);
  await expect(page.locator('#placesYearNote')).toBeVisible();
  await expect(page.locator('#placesYearNote')).toContainText('С учётом фильтров');
  await expect(page.locator('#placesYearNote')).toContainText('впервые за всю историю');
  await page.evaluate(() => {
    activeYears.clear();
    buildYearChips();
    applyFilters();
  });
  await expect(page.locator('#placesYearNote')).toBeHidden();
  expect(await bars(page)).toHaveLength(4);
  await expectNoErrors(errors);
});

test('сезонность — в скольких годах: подпись — число лет, подсказка «Июль · 2 из 3 лет»', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: entries() });
  await openStats(page, info);
  await expect(page.locator('#seasonTitle')).toContainText('в скольких годах вы ездили в этом месяце');
  const cols = await page.evaluate(() =>
    [...document.querySelectorAll('#seasonChart .season-col')].map(c => ({ title: c.getAttribute('title'), cnt: c.querySelector('.season-cnt').textContent }))
  );
  expect(cols).toHaveLength(12);
  // июль: 2019 и 2021 (в 2021 — четыре записи, а год один); всего лет с месяцем — 3
  expect(cols[6]).toEqual({ title: 'Июль · 2 из 3 лет', cnt: '2' });
  expect(cols[7]).toEqual({ title: 'Август · 1 из 3 лет', cnt: '1' });
  expect(cols[0]).toEqual({ title: 'Январь · 1 из 3 лет', cnt: '1' });
  expect(cols[2]).toEqual({ title: 'Март · 0 из 3 лет', cnt: '' });
  await expectNoErrors(errors);
});

test('сезонность: ни у одной записи нет месяца — прежний пустой текст', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: entries().map(e => ({ ...e, month: undefined })) });
  await openStats(page, info);
  await expect(page.locator('#seasonChart')).toContainText('Ни у одной записи не указан месяц');
  await expectNoErrors(errors);
});

test.describe('ширина графиков', () => {
  for (const [w, h] of [
    [375, 812],
    [412, 915]
  ]) {
    test(`30 лет, страны и города — не шире шторки на ${w} px`, async ({ page }, info) => {
      test.skip(!isPhone(info), 'шторка телефона');
      await page.setViewportSize({ width: w, height: h });
      const { errors } = await openApp(page, { entries: sampleEntries().concat(manyYearsEntries()) });
      await openStats(page, info);
      for (const mode of ['countries', 'cities']) {
        await page.click(`#placesYearMode [data-places="${mode}"]`);
        const m = await page.evaluate(() => {
          const sb = document.getElementById('sidebar').getBoundingClientRect();
          const c = document.getElementById('yearChart');
          const r = c.getBoundingClientRect();
          const head = document.querySelector('.places-year-head').getBoundingClientRect();
          const wraps = [...c.querySelectorAll('.year-bar-wrap')];
          return {
            sheetRight: sb.right,
            sheetScroll: document.getElementById('sidebar').scrollWidth - document.getElementById('sidebar').clientWidth,
            right: r.right,
            headRight: head.right,
            scroll: c.scrollWidth - c.clientWidth,
            n: wraps.length,
            last: wraps[wraps.length - 1].getBoundingClientRect().right
          };
        });
        expect(m.n, mode).toBeGreaterThanOrEqual(20);
        expect(m.sheetScroll, mode).toBeLessThanOrEqual(0);
        expect(m.right, mode).toBeLessThanOrEqual(m.sheetRight);
        expect(m.headRight, mode).toBeLessThanOrEqual(m.sheetRight);
        expect(m.last, mode).toBeLessThanOrEqual(m.right + 0.5);
        expect(m.scroll, mode).toBeLessThanOrEqual(0);
      }
      await expectNoErrors(errors);
    });
  }
});

test('два тона столбика — от 3 : 1 к фону и различимы, в светлой и тёмной теме', async ({ page }) => {
  const { errors } = await openApp(page, { entries: entries() });
  for (const theme of ['light', 'dark']) {
    await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
    const c = await page.evaluate(() => {
      const rgb = s =>
        s
          .match(/\d+(\.\d+)?/g)
          .slice(0, 3)
          .map(Number);
      const lum = c =>
        [0.2126, 0.7152, 0.0722].reduce((s, k, i) => {
          const x = c[i] / 255;
          return s + k * (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
        }, 0);
      const cr = (a, b) => {
        const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
        return (x + 0.05) / (y + 0.05);
      };
      const bg = rgb(getComputedStyle(document.getElementById('sidebar')).backgroundColor);
      const fresh = rgb(getComputedStyle(document.querySelector('#yearChart .year-bar-new')).backgroundColor);
      const repeat = rgb(getComputedStyle(document.querySelector('#yearChart .year-bar-repeat')).backgroundColor);
      return { fresh: cr(fresh, bg), repeat: cr(repeat, bg), between: cr(fresh, repeat) };
    });
    expect(c.fresh, theme).toBeGreaterThanOrEqual(3);
    expect(c.repeat, theme).toBeGreaterThanOrEqual(3);
    expect(c.between, theme).toBeGreaterThanOrEqual(1.8);
  }
  await expectNoErrors(errors);
});

test('версия для друзей: подписи в третьем лице, графики те же', async ({ page }, info) => {
  test.setTimeout(90000);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'friends-v334-'));
  const dataFile = path.join(tmp, 'data.json');
  fs.writeFileSync(dataFile, JSON.stringify({ savedAt: '2026-11-01T10:00:00.000Z', entries: entries(), races: [], tripMeta: {} }));
  const out = path.join(tmp, 'friends', 'index.html');
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-friends.mjs'), '--src', path.join(APP, 'index.html'), '--out', out, '--data', dataFile], {
    env: { ...process.env, FRIENDS_DELAY_DAYS: '0' }
  });
  await page.addInitScript(() => localStorage.setItem('travel-map-friend-welcome', 'done'));
  const { errors } = await openApp(page, { build: 'friends', friendsHtml: out });
  await openStats(page, info);
  await expect(page.locator('#seasonTitle')).toContainText('в скольких годах автор ездил в этом месяце');
  await expect(page.locator('#seasonTitle')).not.toContainText('вы ');
  expect((await bars(page)).map(x => x.title)).toEqual([
    '2019 · 1 страна, из них 1 новая',
    '2020 · 0 стран',
    '2021 · 3 страны, из них 1 новая',
    '2022 · 1 страна, из них 1 новая'
  ]);
  await expectNoErrors(errors);
});
