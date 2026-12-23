// v3.50, первая часть мелочей разбора 22.12: вид и нажатия — одно поле в окнах,
// точка в сводке, паспорт, глобус, квиз, календарь, зоны нажатия, карточка
// маршрута, «+ заметка», поиск, плашка другой вкладки, вопрос о доме
const { test, expect } = require('@playwright/test');
const { openApp, sampleEntries, pickView, expectNoErrors } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const PHONE = { width: 390, height: 844 };
test.beforeEach(async ({ page }, info) => {
  if (isPhone(info)) await page.setViewportSize(PHONE);
});

const base = { photos: [], purpose: 'tourism', status: 'visited', color: '#3F5240', year: 2024, month: 6 };
const city = (id, name, lat, lng) => ({ ...base, id, type: 'city', name, lat, lng, countryKey: 'France', trip: 'Юг 2024' });
const trip = [city('a', 'Лион', 45.76, 4.84), city('b', 'Марсель', 43.3, 5.37), city('c', 'Ницца', 43.7, 7.27)];
const car = {
  ...base,
  id: 'car',
  type: 'country',
  name: 'Центральноафриканская Республика',
  countryKey: 'Central African Republic',
  color: '#A6592E'
};

const click = (page, id) => page.evaluate(i => document.getElementById(i).click(), id);
const box = (page, sel) => page.locator(sel).first().boundingBox();
const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const build of ['edit', 'friends']) {
  test(`F24 (${build}): в окнах на телефоне одно поле — содержимому не меньше 330 из 390 px`, async ({ page }, info) => {
    test.skip(!isPhone(info), 'только телефон');
    const { errors } = await openApp(page, { build });
    await click(page, 'openTipsBtn');
    expect((await box(page, '.tips-list .tip-card')).width).toBeGreaterThanOrEqual(330);
    await click(page, 'closeTipsModal');
    await click(page, 'openRunningBtn');
    expect((await box(page, '#runPBs')).width).toBeGreaterThanOrEqual(330);
    await expectNoErrors(errors);
  });

  test(`F20 (${build}): точка в сводке переносится вместе со следующим числом`, async ({ page }) => {
    const { errors } = await openApp(page, { build });
    const lonely = await page.evaluate(() =>
      [...document.querySelectorAll('#mapGlance .glance-sep')].filter(s => !s.closest('.mg-part, .glance-item').querySelector('b, .glance-num'))
    );
    expect(await page.locator('#mapGlance .glance-sep').count()).toBeGreaterThan(0);
    expect(lonely).toEqual([]);
    await expectNoErrors(errors);
  });

  test(`F41 (${build}): в паспорте доля не лежит на подписи, длинное название внутри печати`, async ({ page }) => {
    const { errors } = await openApp(page, { build, entries: [...sampleEntries(), car], home: true });
    await click(page, 'openPassportBtn');
    await page.click('#ppNext');
    const oval = await box(page, '.pp-bio-oval');
    for (const label of await page.locator('.pp-bio-field label').all()) expect(overlap(oval, await label.boundingBox())).toBe(false);
    // у друзей данные свои (из сборки): длинного названия там нет, печать та же
    if (build === 'edit') await page.fill('#passportSearchInput', 'Центрально');
    else await page.click('#ppNext');
    const over = await page
      .locator('#passportBook .stamp-name')
      .first()
      .evaluate(el => {
        const stamp = el.closest('.stamp');
        const range = document.createRange();
        range.selectNodeContents(el);
        const max = Math.max(...[...range.getClientRects()].map(r => r.width));
        return max - stamp.clientWidth;
      });
    expect(over).toBeLessThanOrEqual(0);
    await expectNoErrors(errors);
  });

  test(`F44 (${build}): под «Начать» в квизе ничего не видно`, async ({ page }) => {
    const { errors } = await openApp(page, { build });
    await page.setViewportSize({ width: 390, height: 600 });
    await click(page, 'openQuizBtn');
    const gap = await page.evaluate(() => {
      const body = document.getElementById('quizBody');
      return body.getBoundingClientRect().bottom - document.querySelector('.quiz-start-bar').getBoundingClientRect().bottom;
    });
    expect(Math.abs(gap)).toBeLessThanOrEqual(1);
    await expectNoErrors(errors);
  });

  test(`F40 (${build}): в календаре видны все месяцы, поездка отмечена кольцом`, async ({ page }) => {
    const { errors } = await openApp(page, { build });
    await click(page, 'openCalendarBtn');
    const hidden = await page.locator('#calendarModal .table-wrap').evaluate(el => el.scrollWidth - el.clientWidth);
    expect(hidden).toBeLessThanOrEqual(0);
    await expect(page.locator('#calendarCount')).toContainText('кружком');
    await expect(page.locator('#calendarTable td.traveled circle').first()).toBeAttached();
    await expectNoErrors(errors);
  });

  test(`F37 (${build}): флаг не отрывается от страны`, async ({ page }) => {
    const { errors } = await openApp(page, { build, entries: trip });
    const [name, country] = build === 'edit' ? ['Юг 2024', 'Франция'] : ['Кавказ 2023', 'Грузия'];
    await page.evaluate(n => openTripPage(n), name);
    expect(await page.locator('.tp-flags').textContent()).toContain('\u00a0' + country);
    expect(await page.locator('.tp-stop-name').first().textContent()).toContain('\u00a0');
    await expectNoErrors(errors);
  });

  test(`F50 (${build}): карточка маршрута не закрывает линию`, async ({ page }) => {
    const { errors } = await openApp(page, { build, home: true });
    await page.evaluate(() => showSavedEntry('rt_city'));
    await expect(page.locator('.leaflet-popup')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const card = document.querySelector('.leaflet-popup-content-wrapper').getBoundingClientRect();
          const map0 = map.getContainer().getBoundingClientRect();
          // точки по всей линии, а не только вершины: раньше карточка ложилась между ними
          const ends = [
            [55.75, 37.62],
            [56.86, 35.9],
            [59.94, 30.31]
          ].map(ll => map.latLngToContainerPoint(ll));
          const line = [];
          for (let i = 1; i < ends.length; i++)
            for (let t = 0; t <= 20; t++)
              line.push({ x: ends[i - 1].x + ((ends[i].x - ends[i - 1].x) * t) / 20, y: ends[i - 1].y + ((ends[i].y - ends[i - 1].y) * t) / 20 });
          return line.filter(p => {
            const x = map0.left + p.x;
            const y = map0.top + p.y;
            const covered = x > card.left && x < card.right && y > card.top && y < card.bottom;
            return covered || p.x < 0 || p.y < 0 || p.x > map0.width || p.y > map0.height;
          }).length;
        })
      )
      .toBe(0);
    await expectNoErrors(errors);
  });

  test(`F57 (${build}): подсказка поиска не лежит поверх списка`, async ({ page }, info) => {
    const { errors } = await openApp(page, { build });
    if (isPhone(info)) await page.evaluate(() => mnavShow('list'));
    else await page.evaluate(() => sideTabShow('list'));
    await page.click('#globalSearch');
    await page.fill('#globalSearch', 'ни');
    await expect(page.locator('#worldSuggest')).toBeVisible();
    const sug = await box(page, '#worldSuggest');
    expect(overlap(sug, await box(page, '#listKey'))).toBe(false);
    if (!isPhone(info)) expect(overlap(sug, await box(page, '#sideTabs'))).toBe(false);
    const input = await box(page, '#globalSearch');
    const clear = await box(page, '#clearSearchBtn');
    expect(Math.abs(clear.y + clear.height / 2 - (input.y + input.height / 2))).toBeLessThanOrEqual(2);
    // долгое нажатие на строку списка: подсказка закрывается только после отпускания
    const row = await box(page, '#entryList .entry-row');
    await page.mouse.move(row.x + 60, row.y + row.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(350);
    expect((await box(page, '#entryList .entry-row')).y).toBeCloseTo(row.y, 0);
    await page.mouse.up();
    await expect(page.locator('#worldSuggest')).toBeHidden();
    await expectNoErrors(errors);
  });
}

test('F43: подсказка глобуса не под сводкой', async ({ page }, info) => {
  test.skip(!isPhone(info), 'только телефон');
  const { errors } = await openApp(page);
  await pickView(page, 'globe');
  const hint = await box(page, '#globeHint');
  expect(overlap(hint, await box(page, '#mapGlance'))).toBe(false);
  await click(page, 'mapGlance');
  expect(overlap(hint, await box(page, '#mapGlance'))).toBe(false);
  expect(overlap(hint, await box(page, '.map-controls'))).toBe(false);
  await expectNoErrors(errors);
});

test('F49, FF22, F59: мелкие кнопки под палец на телефоне', async ({ page }, info) => {
  test.skip(!isPhone(info), 'только сенсорный экран');
  const { errors } = await openApp(page, { entries: [...trip, ...sampleEntries()] });
  const atLeast = async (sel, min = 40) => {
    const b = await box(page, sel);
    expect(Math.round(b.height), sel).toBeGreaterThanOrEqual(min);
  };
  await page.evaluate(() => {
    mnavShow('add');
    document.querySelector('.type-btn[data-type="route"]').click();
  });
  await atLeast('[data-source="gpx"]');
  await page.evaluate(() => openTripPage('Юг 2024'));
  await atLeast('.tp-tour-btn');
  await atLeast('.tp-add-note');
  await click(page, 'closeTripPageModal');
  await click(page, 'openRunningBtn');
  await atLeast('.race-actions button', 44);
  await click(page, 'closeRunningModal');
  await click(page, 'openRecapBtn');
  await atLeast('#recapYear');
  await click(page, 'closeRecapModal');
  await click(page, 'openTableBtn');
  await atLeast('#entriesTableBody .row-check');
  expect((await box(page, '#entriesTableBody .row-check')).width).toBeGreaterThanOrEqual(40);
  // нажатие рядом с флажком, но в его зоне, выбирает строку
  const zone = await box(page, '#entriesTableBody .row-check');
  await page.mouse.click(zone.x + 4, zone.y + 4);
  await expect(page.locator('#entriesTableBody .row-checkbox').first()).toBeChecked();
  await expectNoErrors(errors);
});

test('F49: на компьютере ✓ ✎ ✕ у стартов не меньше 24 px', async ({ page }, info) => {
  test.skip(isPhone(info), 'только компьютер');
  const { errors } = await openApp(page);
  await click(page, 'openRunningBtn');
  for (const b of await page.locator('.race-actions button').all()) {
    const r = await b.boundingBox();
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(24);
  }
  await expectNoErrors(errors);
});

test('F27: в таблице город — круг, страна — квадрат', async ({ page }) => {
  const { errors } = await openApp(page);
  await click(page, 'openTableBtn');
  const radius = id => page.locator(`[data-row-id="${id}"] td:nth-child(2) span`).evaluate(el => getComputedStyle(el).borderRadius);
  expect(await radius('ci_kz')).toBe('50%');
  expect(await radius('c_am')).toBe('2px');
  await expectNoErrors(errors);
});

for (const theme of ['light', 'dark']) {
  test(`F53 (${theme}): «+ заметка» на компьютере не оставляет пустоты и доступна с клавиатуры`, async ({ page }, info) => {
    test.skip(isPhone(info), 'только компьютер');
    const { errors } = await openApp(page, { entries: trip, theme });
    await page.evaluate(() => openTripPage('Юг 2024'));
    const stop = page.locator('.tp-stop').first();
    const before = await stop.boundingBox();
    expect(before.height).toBeLessThan(75);
    const add = stop.locator('.tp-add-note');
    await expect(add).toHaveCSS('opacity', '0');
    await add.focus();
    await expect(add).toHaveCSS('opacity', '1');
    expect((await stop.boundingBox()).height).toBe(before.height);
    await expectNoErrors(errors);
  });

  test(`F61 (${theme}): плашка другой вкладки читается, кнопка общим шрифтом`, async ({ page }, info) => {
    const { errors } = await openApp(page, { theme });
    await page.evaluate(() => showChangedElsewhere());
    const look = await page.evaluate(() => {
      const bar = document.getElementById('tabConflict');
      const btn = bar.querySelector('button');
      const lum = c => {
        const [r, g, b] = c.match(/\d+/g).map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const s = getComputedStyle(bar);
      const [a, b] = [lum(s.color), lum(s.backgroundColor)].sort((x, y) => y - x);
      return { contrast: (a + 0.05) / (b + 0.05), font: getComputedStyle(btn).fontFamily, height: btn.getBoundingClientRect().height };
    });
    expect(look.contrast).toBeGreaterThanOrEqual(4.5);
    expect(look.font).toContain('Garamond');
    expect(look.height).toBeGreaterThanOrEqual(isPhone(info) ? 44 : 36);
    await expectNoErrors(errors);
  });
}

for (const id of ['homeAsk', 'homeDouble']) {
  test(`${id}: на компьютере карточка не закрывает ленту лет и сводку`, async ({ page }, info) => {
    test.skip(isPhone(info), 'только компьютер');
    const { errors } = await openApp(page);
    await page.evaluate(id => (document.getElementById(id).hidden = false), id);
    const card = await box(page, '#' + id);
    for (const sel of ['#timelineBar', '#mapGlance', '.map-controls', '.leaflet-control-zoom']) {
      expect(overlap(card, await box(page, sel)), sel).toBe(false);
    }
    await expectNoErrors(errors);
  });
}
