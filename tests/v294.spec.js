// v2.94: окно импорта прокручивается (длинный список поездок из истории);
// место из истории называется городом только рядом с ним (у маленького
// города — в пределах нескольких км); поездка из истории не приписывается
// далёкой поездке, с которой лишь соприкасается по датам
const { test, expect } = require('@playwright/test');
const path = require('path');
const { openApp, expectNoErrors } = require('./helpers');

const visit = (from, to, ll) => ({ startTime: from, endTime: to, visit: { topCandidate: { placeLocation: { latLng: ll } } } });
const fileOf = obj => ({ name: 'Timeline.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(obj)) });

test('окно импорта: длинный список поездок из истории прокручивается', async ({ page }) => {
  const { errors } = await openApp(page, { entries: [], home: true });
  await page.evaluate(() => document.getElementById('openPhotoImportBtn').click());
  await page.locator('[data-imp-tab="gtl"]').click();
  await page.setInputFiles('#gtlInput', path.join(__dirname, 'fixtures', 'timeline-android.json'));
  await expect(page.locator('.gtl-trip')).toHaveCount(2);
  // размножаем поездки, чтобы список стал длиннее окна
  await page.evaluate(() => {
    for (let i = 0; i < 4; i++) gtlTrips.push(...gtlTrips.slice(0, 2).map(t => ({ ...t, places: t.places.map(p => ({ ...p })) })));
    renderGtl();
  });
  const r = await page.evaluate(() => {
    const panel = document.querySelector('#photoImportModal .modal-panel').getBoundingClientRect();
    const wrap = document.querySelector('#impGtlPane .table-wrap');
    return { panelBottom: panel.bottom, wrapBottom: wrap.getBoundingClientRect().bottom, scrollable: wrap.scrollHeight > wrap.clientHeight + 50 };
  });
  expect(r.scrollable).toBe(true);
  // прокручиваемая часть не выходит за окно — значит, долистать можно до конца
  expect(r.wrapBottom).toBeLessThanOrEqual(r.panelBottom + 1);
  await page.locator('#gtlApply').scrollIntoViewIfNeeded();
  await expect(page.locator('#gtlApply')).toBeInViewport();
  await expectNoErrors(errors);
});

test('место в 7 км от маленького города — не этот город; поездка после возвращения — не та же', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const entries = [
    {
      id: 'k1',
      type: 'city',
      name: 'Котор',
      lat: 42.42,
      lng: 18.77,
      countryKey: 'Montenegro',
      trip: 'Черногория',
      tripOrder: 1,
      year: 2026,
      month: 10,
      dateFrom: '2026-10-05',
      dateTo: '2026-10-15',
      status: 'visited',
      color: '#3F5240',
      photos: []
    }
  ];
  const { errors } = await openApp(page, { entries });
  const timeline = {
    semanticSegments: [
      visit('2026-10-15T20:00:00.000+03:00', '2026-10-16T09:00:00.000+03:00', '55.75°, 37.62°'),
      // дача в ~7 км от Истры (35 тыс. жителей) и в ~45 км от дома
      visit('2026-10-16T11:00:00.000+03:00', '2026-10-18T17:00:00.000+03:00', '55.95°, 36.95°'),
      visit('2026-10-18T19:00:00.000+03:00', '2026-10-30T09:00:00.000+03:00', '55.75°, 37.62°'),
      // а в 2 км от центра Калуги — это Калуга
      visit('2026-11-01T11:00:00.000+03:00', '2026-11-02T17:00:00.000+03:00', '54.53°, 36.28°'),
      visit('2026-11-02T20:00:00.000+03:00', '2026-11-10T09:00:00.000+03:00', '55.75°, 37.62°')
    ]
  };
  await page.evaluate(() => document.getElementById('openPhotoImportBtn').click());
  await page.locator('[data-imp-tab="gtl"]').click();
  await page.setInputFiles('#gtlInput', fileOf(timeline));
  await expect(page.locator('.gtl-trip')).toHaveCount(2);
  const r = await page.evaluate(() =>
    gtlTrips.map(t => ({ names: t.places.map(p => p.name || ''), exact: t.places.map(p => p.exact), existing: t.existing || null }))
  );
  const dacha = r.find(t => !t.names.includes('Калуга'));
  expect(dacha.exact).toEqual([false]);
  expect(dacha.names[0]).not.toBe('Истра');
  // Черногория кончилась 15-го, дача — с 16-го и за 2000 км: другая поездка
  expect(dacha.existing).toBeNull();
  expect(r.find(t => t.names.includes('Калуга'))).toBeTruthy();
  await expectNoErrors(errors);
});

// Сторож: у каждого окна прокручиваемая часть (.table-wrap) лежит в колонке,
// которая не растёт выше окна. Обёртка без flex и min-height: 0 между
// .modal-panel и .table-wrap обрезала бы длинный список без прокрутки, как
// было со вкладками окна импорта
test('во всех окнах прокручиваемая часть не обрезается обёрткой', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'стили одни и те же');
  await openApp(page);
  const bad = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.modal-panel').forEach(panel => {
      const m = panel.closest('.modal-overlay');
      const was = m.style.display;
      m.style.display = 'flex';
      panel.querySelectorAll('.table-wrap').forEach(tw => {
        // спрятанные вкладки окна показываем на время проверки
        const restore = [];
        for (let el = tw; el && el !== panel; el = el.parentElement)
          if (el.style.display === 'none') {
            restore.push(el);
            el.style.display = '';
          }
        for (let el = tw.parentElement; el && el !== panel; el = el.parentElement) {
          const c = getComputedStyle(el);
          const ok = (c.display === 'flex' && c.flexDirection === 'column' && c.minHeight === '0px') || /auto|scroll/.test(c.overflowY);
          if (!ok) out.push(`${m.id}: #${el.id || el.className}`);
        }
        restore.forEach(el => (el.style.display = 'none'));
      });
      m.style.display = was;
    });
    return out;
  });
  expect(bad).toEqual([]);
});
