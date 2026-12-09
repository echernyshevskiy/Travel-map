// v3.17: лента лет «Как росла карта». Без касания — «Все годы» (раньше ползунок
// стоял на последнем годе вместе с будущими планами, и «2027» читалось как
// «показан 2027»); подпись говорит, что видно («К 2020 году · 2 страны»); режим —
// два видимых варианта рядом; годы, где одни планы, в ленту не входят. По ▶ записи
// года появляются по календарю (без месяца — первыми), при «уменьшить движение» —
// годом целиком; ползунок пальцем — по годам. На телефоне лента сворачивается в «Годы».
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const base = { photos: [], purpose: 'tourism', status: 'visited', color: '#3F5240' };
const city = (id, name, year, countryKey, lat, lng, extra = {}) => ({ ...base, id, type: 'city', name, year, countryKey, lat, lng, ...extra });
const country = (id, key, year, extra = {}) => ({ ...base, id, type: 'country', name: key, countryKey: key, year, color: '#A6592E', ...extra });

// 2020: Франция (страна, май) и четыре города — без месяца, март, сентябрь, 20 сентября;
// 2021: Япония (страна) и город в январе; 2030 — только план
const ENTRIES = [
  country('fr', 'France', 2020, { month: 5 }),
  city('c-nomonth', 'Лион', 2020, 'France', 45.76, 4.84),
  city('c-mar', 'Париж', 2020, 'France', 48.85, 2.35, { month: 3 }),
  city('c-sep', 'Ницца', 2020, 'France', 43.7, 7.27, { month: 9 }),
  city('c-sep20', 'Марсель', 2020, 'France', 43.3, 5.37, { month: 9, dateFrom: '2020-09-20' }),
  country('jp', 'Japan', 2021, { month: 4 }),
  city('c-jan21', 'Токио', 2021, 'Japan', 35.68, 139.69, { month: 1 }),
  country('it-plan', 'Italy', 2030, { status: 'wishlist' }),
  city('c-plan', 'Рим', 2030, 'Italy', 41.9, 12.5, { status: 'wishlist' })
];
const CITY_IDS = ['c-nomonth', 'c-mar', 'c-sep', 'c-sep20', 'c-jan21', 'c-plan'];

const shownCities = page => page.evaluate(ids => ids.filter(id => cityCluster.hasLayer(layers[id])), CITY_IDS);
const label = page => page.locator('#timelineYearLabel');
async function setSlider(page, value) {
  await page.evaluate(v => {
    const s = document.getElementById('timelineSlider');
    s.value = v;
    s.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  await page.waitForTimeout(120); // перерисовка после ползунка отложена на 40 мс
}

test('без касания — «Все годы»: всё видно, подпись понятная, планы-годы не в ленте', async ({ page }) => {
  const { errors } = await openApp(page, { entries: ENTRIES });
  await expect(page.locator('#timelineBar .tl-title')).toHaveText('Как росла карта');
  await expect(label(page)).toHaveText('Все годы');
  const st = await page.evaluate(() => {
    const s = document.getElementById('timelineSlider');
    return { years: timelineYears, value: +s.value, max: +s.max, text: s.getAttribute('aria-valuetext') };
  });
  // 2030 — одни планы: в ленту не входит; последнее положение — «Все годы»
  expect(st.years).toEqual([2020, 2021]);
  expect(st.max).toBe(2);
  expect(st.value).toBe(2);
  expect(st.text).toBe('Все годы');
  // ничего не скрыто — и план на 2030 тоже на карте
  expect(await shownCities(page)).toEqual(CITY_IDS);
  // ▶ — рядом с подписью и подписан по смыслу
  await expect(page.locator('#timelinePlayBtn')).toHaveAttribute('aria-label', 'Показать, как росла карта');
  // режим — два видимых варианта, выбран «К этому году»
  await expect(page.locator('#timelineBar .tl-mode-btn')).toHaveText(['К этому году', 'Только этот год']);
  await expect(page.locator('.tl-mode-btn[data-mode="cumulative"]')).toHaveAttribute('aria-pressed', 'true');
  await expectNoErrors(errors);
});

test('подпись при перемотке в обоих режимах — с числом стран и склонением', async ({ page }) => {
  // телефон: ползунок и режим — в раскрытой ленте (v3.40)
  await page.addInitScript(() => localStorage.setItem('travel-map-timeline-open', '1'));
  const { errors } = await openApp(page, { entries: ENTRIES });
  await setSlider(page, 0);
  // Франция + дом (без фильтров дом считается всегда, как в шапке)
  await expect(label(page)).toHaveText('К 2020 году · 2 страны');
  expect(await shownCities(page)).toEqual(['c-nomonth', 'c-mar', 'c-sep', 'c-sep20']);
  await setSlider(page, 1);
  await expect(label(page)).toHaveText('К 2021 году · 3 страны');
  await page.click('.tl-mode-btn[data-mode="single"]');
  await expect(page.locator('.tl-mode-btn[data-mode="single"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.tl-mode-btn[data-mode="cumulative"]')).toHaveAttribute('aria-pressed', 'false');
  // один год: дом — только если были дома (как в итогах года), в 2021 — только Япония
  await expect(label(page)).toHaveText('Только 2021 · 1 страна');
  expect(await shownCities(page)).toEqual(['c-jan21']);
  await expect(page.locator('#timelineSlider')).toHaveAttribute('aria-valuetext', 'Только 2021 · 1 страна');
  // «Все годы» — всё видно и при «Только этот год»
  await setSlider(page, 2);
  await expect(label(page)).toHaveText('Все годы');
  expect(await shownCities(page)).toEqual(CITY_IDS);
  // «Только этот год» с «Все годы» — сразу последний год, а не «ничего не поменялось»
  await page.click('.tl-mode-btn[data-mode="cumulative"]');
  await page.click('.tl-mode-btn[data-mode="single"]');
  await expect(label(page)).toHaveText('Только 2021 · 1 страна');
  await expectNoErrors(errors);
});

// Когда каждый город впервые оказался на карте после ▶ (мс от нажатия)
async function playAndWatch(page) {
  return page.evaluate(async ids => {
    const seen = {};
    const t0 = performance.now();
    document.getElementById('timelinePlayBtn').click();
    while (performance.now() - t0 < 4600) {
      ids.forEach(id => {
        if (seen[id] === undefined && cityCluster.hasLayer(layers[id])) seen[id] = Math.round(performance.now() - t0);
      });
      await new Promise(r => setTimeout(r, 10));
    }
    return { seen, label: document.getElementById('timelineYearLabel').textContent, playing: timelinePlaying };
  }, CITY_IDS);
}

test('▶: записи года появляются по календарю — без месяца первыми, дальше по месяцам и дням', async ({ page }) => {
  const { errors } = await openApp(page, { entries: ENTRIES });
  const { seen, label: end, playing } = await playAndWatch(page);
  // без месяца — сразу, март — позже, сентябрь — ещё позже, 20 сентября — после 1 сентября
  expect(seen['c-nomonth']).toBeLessThan(120);
  expect(seen['c-mar']).toBeGreaterThan(seen['c-nomonth'] + 150);
  expect(seen['c-sep']).toBeGreaterThan(seen['c-mar'] + 300);
  expect(seen['c-sep20']).toBeGreaterThan(seen['c-sep']);
  // весь 2020 — меньше чем за ~1,5 с, январь 2021 — после него
  expect(seen['c-sep20']).toBeLessThan(1500);
  expect(seen['c-jan21']).toBeGreaterThanOrEqual(1400);
  // в конце — «Все годы», вместе с планом
  expect(seen['c-plan']).toBeGreaterThan(seen['c-jan21']);
  expect(end).toBe('Все годы');
  expect(playing).toBe(false);
  await expectNoErrors(errors);
});

test('▶ при «уменьшить движение» — годом целиком, без подшагов', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { errors } = await openApp(page, { entries: ENTRIES });
  const { seen } = await playAndWatch(page);
  const y2020 = ['c-nomonth', 'c-mar', 'c-sep', 'c-sep20'].map(id => seen[id]);
  expect(Math.max(...y2020) - Math.min(...y2020)).toBeLessThan(60);
  expect(seen['c-jan21'] - seen['c-nomonth']).toBeGreaterThan(1200);
  await expectNoErrors(errors);
});

test('остановка посреди года — год целиком; ползунок пальцем — по годам', async ({ page }) => {
  const { errors } = await openApp(page, { entries: ENTRIES });
  await page.click('#timelinePlayBtn');
  await expect(page.locator('#timelinePlayBtn')).toHaveAttribute('aria-label', 'Остановить');
  await page.waitForTimeout(200); // в 2020 пока только запись без месяца
  await page.click('#timelinePlayBtn');
  await expect(label(page)).toHaveText('К 2020 году · 2 страны');
  expect(await shownCities(page)).toEqual(['c-nomonth', 'c-mar', 'c-sep', 'c-sep20']);
  // перемотка во время ▶ останавливает его и показывает год целиком
  await page.click('#timelinePlayBtn');
  await page.waitForTimeout(150);
  await setSlider(page, 1);
  expect(await page.evaluate(() => timelinePlaying)).toBe(false);
  expect(await shownCities(page)).toEqual(['c-nomonth', 'c-mar', 'c-sep', 'c-sep20', 'c-jan21']);
  await expectNoErrors(errors);
});

test('во время ▶ шар и прочие подписчики перерисовываются не на каждом подшаге', async ({ page }) => {
  // 2020: по записи на каждый месяц и ещё 30 с точными датами — десятки подшагов
  const many = [];
  for (let m = 1; m <= 12; m++) many.push(city('m' + m, 'Город ' + m, 2020, 'France', 44 + m * 0.3, 2 + m * 0.3, { month: m }));
  for (let d = 1; d <= 30; d++)
    many.push(city('d' + d, 'Деревня ' + d, 2020, 'France', 46 + d * 0.05, 1 + d * 0.1, { month: 6, dateFrom: `2020-06-${String(d).padStart(2, '0')}` }));
  many.push(city('y21', 'Токио', 2021, 'Japan', 35.68, 139.69, { month: 2 }));
  const { errors } = await openApp(page, { entries: many });
  const r = await page.evaluate(async () => {
    let hooks = 0;
    mapRedrawHooks.push(() => hooks++);
    document.getElementById('timelinePlayBtn').click();
    await new Promise(r => setTimeout(r, 1450)); // почти весь 2020
    return { hooks, shown: allEntries.filter(e => e.year === 2020 && cityCluster.hasLayer(layers[e.id])).length };
  });
  expect(r.shown).toBeGreaterThan(30);
  // запуск + начало года + не чаще раза в 0,4 с
  expect(r.hooks).toBeLessThanOrEqual(7);
  await expectNoErrors(errors);
});

test('кнопки ленты не меньше 40 px (компьютер) и 44 px (телефон), у ползунка виден фокус', async ({ page }, info) => {
  // телефон: ползунок и режим — в раскрытой ленте (v3.40)
  await page.addInitScript(() => localStorage.setItem('travel-map-timeline-open', '1'));
  const { errors } = await openApp(page, { entries: ENTRIES });
  const min = isPhone(info) ? 44 : 40;
  const sizes = await page.evaluate(() =>
    [...document.querySelectorAll('#timelineBar button, #timelineSlider')]
      .filter(el => el.getClientRects().length)
      .map(el => {
        const r = el.getBoundingClientRect();
        return { id: el.id || el.textContent.trim(), w: r.width, h: r.height };
      })
  );
  // ▶, два режима, ползунок (+ «Годы» на телефоне)
  expect(sizes.length).toBeGreaterThanOrEqual(isPhone(info) ? 5 : 4);
  const small = sizes.filter(b => b.h < min - 0.5 || (b.id !== 'timelineSlider' && b.w < min - 0.5));
  expect(small, JSON.stringify(small)).toEqual([]);
  // фокус с клавиатуры: с режима Shift+Tab назад — на ползунок, рамка ржавая 2 px
  await page.locator('.tl-mode-btn[data-mode="cumulative"]').focus();
  await page.keyboard.press('Shift+Tab');
  const f = await page.evaluate(() => {
    const s = document.getElementById('timelineSlider');
    const cs = getComputedStyle(s);
    return { active: document.activeElement === s, style: cs.outlineStyle, width: cs.outlineWidth };
  });
  expect(f).toEqual({ active: true, style: 'solid', width: '2px' });
  // стрелки двигают ползунок по годам
  await page.keyboard.press('Home');
  await expect(label(page)).toHaveText('К 2020 году · 2 страны');
  await expectNoErrors(errors);
});

test('телефон: лента сворачивается в «Годы» у кнопок карты и разворачивается обратно', async ({ page }, info) => {
  test.skip(!isPhone(info), 'сворачивается только на телефоне и маленькой карте');
  const { errors } = await openApp(page, { entries: ENTRIES });
  // с v3.40 на телефоне лента — строка; в кнопку она сворачивается на низкой карте
  // или остаётся свёрнутой у того, кто свернул её раньше
  await expect(page.locator('#timelineBar')).toBeVisible();
  await expect(page.locator('#timelineOpenBtn')).toBeHidden();
  await expect(page.locator('#timelineFoldBtn')).toBeHidden();
  const before = await page.evaluate(() => document.getElementById('mapGlance').getBoundingClientRect().bottom);
  await page.evaluate(() => {
    localStorage.setItem('travel-map-timeline-folded', '1');
    setTimelineFolded(true);
  });
  await expect(page.locator('#timelineBar')).toBeHidden();
  await expect(page.locator('#timelineOpenBtn')).toBeVisible();
  const open = await page.locator('#timelineOpenBtn').boundingBox();
  expect(open.height).toBeGreaterThanOrEqual(44);
  expect(open.width).toBeGreaterThanOrEqual(44);
  // сводка опускается на место ленты
  const after = await page.evaluate(() => document.getElementById('mapGlance').getBoundingClientRect().bottom);
  expect(after).toBeGreaterThan(before + 40);
  // запоминается
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await expect(page.locator('#timelineBar')).toBeHidden();
  await page.click('#timelineOpenBtn');
  await expect(page.locator('#timelineBar')).toBeVisible();
  await expect(page.locator('#timelinePlayBtn')).toBeFocused();
  await expect(page.locator('#timelineOpenBtn')).toBeHidden();
  await expectNoErrors(errors);
});

test('412 × 520: на маленькой карте лента по умолчанию свёрнута, кнопки не наезжают', async ({ page }, info) => {
  test.skip(!isPhone(info), 'раскладка телефона');
  await page.setViewportSize({ width: 412, height: 520 });
  const { errors } = await openApp(page, { entries: ENTRIES });
  await expect(page.locator('#timelineBar')).toBeHidden();
  await expect(page.locator('#timelineOpenBtn')).toBeVisible();
  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll('#mapWrap .map-controls button, #map .leaflet-control-zoom a, #mapGlance, #legend')]
      .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')
      .map(el => {
        const r = el.getBoundingClientRect();
        return { id: el.id || el.className, l: r.left, t: r.top, r: r.right, b: r.bottom };
      })
  );
  const hits = [];
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i],
        b = boxes[j];
      if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1) hits.push(a.id + ' × ' + b.id);
    }
  expect(hits).toEqual([]);
  await expectNoErrors(errors);
});

test('версия для друзей: лента лет та же', async ({ page }) => {
  const { errors } = await openApp(page, { build: 'friends' });
  await expect(page.locator('#timelineBar .tl-title')).toHaveText('Как росла карта');
  await expect(label(page)).toHaveText('Все годы');
  await page.click('#timelinePlayBtn');
  await page.waitForTimeout(500);
  await page.click('#timelinePlayBtn');
  await expect(label(page)).toHaveText(/^К \d{4} году · \d+ стран/);
  await expectNoErrors(errors);
});
