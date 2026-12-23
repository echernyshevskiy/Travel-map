// v3.20: легенда, тёмная тема, скругления.
// 1. Перелёт и «хочу посетить» нарисованы по-разному — на карте и в легенде:
//    перелёт — круглые точки по дуге, план — штрих без заливки.
// 2. Лицензии и номер версии — не в теле легенды, а в окне «Источники».
// 3. Значки типов в списке объяснены «ключом» над списком.
// 4. Контраст подписей легенды, «Источников», ключа списка и цифр кластеров —
//    не ниже 4,5 : 1 в обеих темах (вычислением).
// 5. Тёмная тема: подложка-растр темнее порога («ночной атлас», а не светло-серая
//    плита), мини-карта «Истории» и линия поездки — в цветах темы.
// 6. На крупном масштабе заливка самых посещённых стран тише.
// 7. Скругления — только из шкалы DESIGN.md (кроме паспорта и Leaflet).
// 8. Телефон: при открытой клавиатуре (860 → 520) лента лет сворачивается в «Годы».
const { test, expect } = require('@playwright/test');
const { openApp, sampleEntries, expectNoErrors, toggleTheme } = require('./helpers');

const isPhone = info => info.project.name === 'phone';

const FLIGHT = {
  id: 'fl_test',
  type: 'route',
  activity: 'flight',
  name: 'Москва — Париж',
  year: 2023,
  month: 5,
  status: 'visited',
  photos: [],
  purpose: 'tourism',
  company: 'alone',
  color: '#3F5240',
  waypointCoords: [
    [55.97, 37.41],
    [49.0, 2.55]
  ],
  waypointNames: ['Москва', 'Париж'],
  distanceKm: 2480
};
const entriesWithFlight = () => sampleEntries().concat([FLIGHT]);

// ---------- цвет и контраст ----------
// разбор цвета, как его отдаёт браузер: rgb(…), rgba(…), color(srgb …)
const COLOR_HELPERS = `
  const parse = c => {
    const m = c.match(/rgba?\\(([^)]+)\\)/);
    if (m) {
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    const k = c.match(/color\\(srgb ([^)]+)\\)/);
    const p = k[1].split(/[ /]+/).filter(Boolean).map(Number);
    return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1];
  };
  const over = (top, bot) => [0, 1, 2].map(i => top[i] * top[3] + bot[i] * (1 - top[3])).concat(1);
  const lum = c => {
    const v = c.slice(0, 3).map(x => {
      x /= 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const ratio = (a, b) => {
    const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
  };
`;

// Худший контраст текста элемента: полупрозрачный фон плашки (и её родителей)
// накладывается на самый светлый и на самый тёмный цвет карты под ней.
async function worstContrast(page, sel) {
  return page.evaluate(
    ({ sel, helpers }) => {
      // eslint-disable-next-line no-new-func
      const h = new Function(helpers + 'return { parse, over, ratio };')();
      const els = [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length);
      return els.map(el => {
        const layers = [];
        for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
          const b = h.parse(getComputedStyle(n).backgroundColor);
          if (b[3] > 0) layers.push(b);
          if (b[3] >= 1) break;
        }
        const fg = h.parse(getComputedStyle(el).color);
        let worst = Infinity;
        for (const base of [
          [255, 255, 255, 1],
          [0, 0, 0, 1]
        ]) {
          let bg = base;
          for (let i = layers.length - 1; i >= 0; i--) bg = h.over(layers[i], bg);
          worst = Math.min(worst, h.ratio(h.over(fg, bg), bg));
        }
        return { text: (el.textContent || '').trim().slice(0, 30), ratio: Math.round(worst * 100) / 100 };
      });
    },
    { sel, helpers: COLOR_HELPERS }
  );
}

async function expandLegend(page) {
  if (await page.locator('#legend').evaluate(l => l.classList.contains('collapsed'))) await page.click('#legendToggle');
  await expect(page.locator('#legendBody')).toBeVisible();
}

// ---------- 1. перелёт и план различаются ----------
test('перелёт — точки по дуге, «хочу посетить» — штрих: на карте и в легенде рисунок разный', async ({ page }) => {
  const { errors } = await openApp(page, { entries: entriesWithFlight() });
  const r = await page.evaluate(() => {
    const flight = layers.fl_test.options;
    let plan = null;
    layers.c_jp.eachLayer(p => (plan = p.options));
    const dash = s =>
      String(s || '')
        .split(/[ ,]+/)
        .filter(Boolean)
        .map(Number);
    const sw = sel => getComputedStyle(document.querySelector(sel)).strokeDasharray;
    return {
      flight: dash(flight.dashArray),
      cap: flight.lineCap,
      plan: dash(plan.dashArray),
      planFill: plan.fillOpacity,
      lgFlight: sw('.lg-flight'),
      lgPlan: sw('.lg-plan')
    };
  });
  // перелёт: штрих почти нулевой длины с круглым концом — это точка
  expect(r.flight[0]).toBeLessThan(1);
  expect(r.cap).toBe('round');
  // план: штрих заметной длины, без заливки
  expect(r.plan[0]).toBeGreaterThanOrEqual(3);
  expect(r.planFill).toBe(0);
  // в легенде — тот же рисунок, и он разный
  expect(r.lgFlight).not.toBe(r.lgPlan);
  expect(parseFloat(r.lgFlight)).toBeLessThan(1);
  expect(parseFloat(r.lgPlan)).toBeGreaterThanOrEqual(3);
  await expandLegend(page);
  const legend = await page.locator('#legendBody').innerText();
  expect(legend).toMatch(/Перелёт — точки по дуге/);
  expect(legend).toMatch(/Хочу посетить — штрих без заливки/);
  expect(legend).not.toMatch(/пунктир — план/);
  await expectNoErrors(errors);
});

// ---------- 2. «Источники» ----------
test('лицензии и номер версии — в окне «Источники», а не в теле легенды', async ({ page }) => {
  const { errors } = await openApp(page);
  await expandLegend(page);
  const body = await page.locator('#legendBody').innerText();
  for (const s of ['Twemoji', 'CC BY', 'Natural Earth', 'ODbL', 'v3.']) expect(body).not.toContain(s);
  await expect(page.locator('#legendSourcesBtn')).toHaveText('Источники');
  await page.click('#legendSourcesBtn');
  const modal = page.locator('#sourcesModal');
  await expect(modal).toBeVisible();
  for (const s of ['Twemoji', 'Natural Earth', 'hflabs/city', 'OpenStreetMap']) await expect(modal).toContainText(s);
  await expect(page.locator('#legendVersion')).toHaveText(/^v3\.\d+$/);
  // подписи источников — без прозрачности и не ниже 4,5 : 1
  const r = await worstContrast(page, '#sourcesModal .legend-credits li, #sourcesModal .sources-version');
  expect(r.length).toBeGreaterThanOrEqual(5);
  for (const x of r) expect(x.ratio, `${x.text}: ${x.ratio}`).toBeGreaterThanOrEqual(4.5);
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await expectNoErrors(errors);
});

test('версия для друзей: легенда — для зрителя, версия и дата данных — в «Источниках»', async ({ page }) => {
  const { errors } = await openApp(page, { build: 'friends' });
  // пока видна плашка первого захода, легенда спрятана (v3.23) — закрываем её
  await page.locator('.map-welcome-close').click();
  await expandLegend(page);
  await expect(page.locator('#legendPlanText')).toHaveText(/В планах автора/);
  await expect(page.locator('#legendHomeText')).toHaveText(/Дом автора/);
  await expect(page.locator('#legendBody')).not.toContainText('RO');
  await page.click('#legendSourcesBtn');
  await expect(page.locator('#legendVersion')).toContainText('-RO');
  await expectNoErrors(errors);
});

// ---------- 3. ключ значков списка ----------
test('над списком — ключ значков: страна, город, маршрут, планы', async ({ page }, info) => {
  const { errors } = await openApp(page);
  if (isPhone(info)) await page.click('[data-mtab-btn="list"]');
  else await page.click('#stab-list');
  const key = page.locator('#listKey');
  await expect(key).toBeVisible();
  await expect(key).toContainText('страна');
  await expect(key).toContainText('город');
  await expect(key).toContainText('маршрут');
  await expect(key).toContainText('в планах');
  // те же значки, что в строках списка
  const shapes = await key.evaluate(k => [...k.querySelectorAll('.dot')].map(d => d.className));
  expect(shapes).toEqual(['dot country', 'dot city', 'dot route']);
  // пункты не слипаются: между «страна» и значком города — заметный отступ
  const gaps = await key.evaluate(k => {
    const it = [...k.children].map(c => c.getBoundingClientRect());
    return it.slice(1).map((b, i) => (Math.abs(b.top - it[i].top) < 4 ? b.left - it[i].right : 99));
  });
  for (const g of gaps) expect(g).toBeGreaterThanOrEqual(8);
  // ключ стоит над записями
  const keyBox = await key.boundingBox();
  const rowBox = await page.locator('#entryList .entry-row').first().boundingBox();
  expect(keyBox.y).toBeLessThan(rowBox.y);
  // на «Статистике» ключа нет
  if (isPhone(info)) await page.click('#listSwitch [data-lsw="stats"]');
  else await page.click('#stab-stats');
  await expect(key).toBeHidden();
  await expectNoErrors(errors);
});

// ---------- 4. контраст в обеих темах ----------
for (const theme of ['light', 'dark']) {
  test(`контраст легенды, ключа списка и цифр кластеров — не ниже 4,5 (${theme})`, async ({ page }, info) => {
    const { errors } = await openApp(page, { theme });
    await expandLegend(page);
    const legend = await worstContrast(page, '#legendBody .legend-keys li span, #legendBody .legend-note, #legendSourcesBtn, #legendToggle');
    expect(legend.length).toBeGreaterThanOrEqual(9);
    for (const x of legend) expect(x.ratio, `${theme} легенда «${x.text}»: ${x.ratio}`).toBeGreaterThanOrEqual(4.5);
    // цифры кластера на его заливке
    const cl = await page.evaluate(helpers => {
      // eslint-disable-next-line no-new-func
      const h = new Function(helpers + 'return { parse, ratio };')();
      const d = document.createElement('div');
      d.className = 'cluster-icon cluster-m';
      d.textContent = '12';
      document.body.append(d);
      const cs = getComputedStyle(d);
      const r = h.ratio(h.parse(cs.color), h.parse(cs.backgroundColor));
      d.remove();
      return r;
    }, COLOR_HELPERS);
    expect(cl, `${theme}: цифры кластера ${cl}`).toBeGreaterThanOrEqual(4.5);
    if (isPhone(info)) await page.click('[data-mtab-btn="list"]');
    else await page.click('#stab-list');
    const key = await worstContrast(page, '#listKey .list-key-item, #listKey > span');
    expect(key.length).toBe(4);
    for (const x of key) expect(x.ratio, `${theme} ключ «${x.text}»: ${x.ratio}`).toBeGreaterThanOrEqual(4.5);
    await expectNoErrors(errors);
  });
}

// ---------- 5. тёмная подложка ----------
// Цвет плитки OSM (суша #f2efe9, вода #aad3df) пропускаем через тот же фильтр,
// что браузер применяет к панели плиток, и считаем яркость результата.
async function tileLuminance(page, sel) {
  return page.evaluate(
    ({ sel, helpers }) => {
      // eslint-disable-next-line no-new-func
      const h = new Function(helpers + 'return { parse };')();
      const filter = getComputedStyle(document.querySelector(sel)).filter;
      const c = document.createElement('canvas');
      c.width = c.height = 4;
      const ctx = c.getContext('2d');
      const out = {};
      for (const [name, color] of [
        ['land', '#f2efe9'],
        ['water', '#aad3df']
      ]) {
        ctx.clearRect(0, 0, 4, 4);
        ctx.filter = filter === 'none' ? 'none' : filter;
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 4, 4);
        const [r, g, b] = ctx.getImageData(1, 1, 1, 1).data;
        const v = [r, g, b].map(x => {
          x /= 255;
          return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
        });
        out[name] = Math.round((0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]) * 1000) / 1000;
      }
      out.filter = filter;
      void h;
      return out;
    },
    { sel, helpers: COLOR_HELPERS }
  );
}

test('тёмная тема: подложка-растр — тёмная, а не светло-серая плита; светлая — прежняя', async ({ page }) => {
  const { errors } = await openApp(page, { theme: 'dark' });
  const dark = await tileLuminance(page, '#map .leaflet-tile-pane');
  // было: приглушение сепией — суша с яркостью ~0,4 (светло-серая плита)
  expect(dark.land, dark.filter).toBeLessThan(0.06);
  expect(dark.water, dark.filter).toBeLessThan(0.1);
  // суша и вода всё ещё различимы
  expect(Math.abs(dark.land - dark.water)).toBeGreaterThan(0.005);
  // фон под плитками (пока грузятся) и мини-карты — тоже тёмные
  const bgs = await page.evaluate(helpers => {
    // eslint-disable-next-line no-new-func
    const h = new Function(
      helpers +
        'return { parse, lum: c => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; } };'
    )();
    return ['#map', '#storyMap'].map(s => h.lum(h.parse(getComputedStyle(document.querySelector(s)).backgroundColor)));
  }, COLOR_HELPERS);
  for (const l of bgs) expect(l).toBeLessThan(0.05);
  await toggleTheme(page);
  const light = await tileLuminance(page, '#map .leaflet-tile-pane');
  expect(light.land).toBeGreaterThan(0.6);
  await expectNoErrors(errors);
});

test('тёмная тема: у «Подробной» свой тёмный стиль — фильтр растров к ней не применяется', async ({ page }) => {
  const { errors } = await openApp(page, { theme: 'dark' });
  const r = await page.evaluate(() => {
    const m = document.getElementById('map');
    const pane = m.querySelector('.leaflet-tile-pane');
    const raster = getComputedStyle(pane).filter;
    m.classList.add('vector-base');
    const vector = getComputedStyle(pane).filter;
    m.classList.remove('vector-base');
    return { raster, vector };
  });
  expect(r.raster).toContain('invert');
  expect(r.vector).not.toContain('invert');
  await expectNoErrors(errors);
});

test('тёмная тема: линия поездки и мини-карта «Истории» — в цветах темы', async ({ page }) => {
  const { errors } = await openApp(page, { theme: 'dark' });
  const r = await page.evaluate(() => {
    const trip = allEntries.find(e => e.trip).trip;
    openTripStory(trip);
    return new Promise(res =>
      setTimeout(() => {
        const ink = getComputedStyle(document.documentElement).getPropertyValue('--pin-rust').trim();
        const ring = getComputedStyle(document.documentElement).getPropertyValue('--pin-ring').trim();
        let marker = null;
        if (storyMarkersLayer) storyMarkersLayer.eachLayer(l => (marker = marker || l.options));
        res({ ink, ring, path: storyPathLayer && storyPathLayer.options.color, marker });
      }, 400)
    );
  });
  expect(r.ink).toBe('#d9944f');
  if (r.path) expect(r.path).toBe(r.ink);
  if (r.marker) {
    expect(r.marker.fillColor).toBe(r.ink);
    expect(r.marker.color).toBe(r.ring);
  }
  await expectNoErrors(errors);
});

// ---------- 6. заливка стран на крупном масштабе ----------
test('на крупном масштабе заливка стран тише, на общем виде — прежняя шкала', async ({ page }) => {
  const entries = sampleEntries();
  // пять визитов во Францию — самая насыщенная заливка
  for (let i = 0; i < 5; i++)
    entries.push({
      ...entries.find(e => e.type === 'country' && e.status !== 'wishlist'),
      id: 'c_fr' + i,
      name: 'Франция',
      countryKey: 'France',
      year: 2015 + i
    });
  const { errors } = await openApp(page, { entries, theme: 'dark' });
  const fill = () =>
    page.evaluate(() => {
      // v3.46: заливку несёт один слой из пяти
      let o = 0;
      for (let i = 0; i < 5; i++) layers['c_fr' + i].eachLayer(p => (o = Math.max(o, p.options.fillOpacity)));
      return o;
    });
  await page.evaluate(() => map.setView([46.5, 2.5], 3, { animate: false }));
  await page.waitForTimeout(150);
  // тёмная тема (v3.36): шкала уже и тише светлой — самая насыщенная 0,42 вместо 0,72
  expect(await fill()).toBeCloseTo(0.42, 2);
  await page.evaluate(() => map.setView([46.5, 2.5], 7, { animate: false }));
  await page.waitForTimeout(150);
  expect(await fill()).toBeLessThanOrEqual(0.35);
  await page.evaluate(() => map.setView([46.5, 2.5], 3, { animate: false }));
  await page.waitForTimeout(150);
  expect(await fill()).toBeCloseTo(0.42, 2);
  await expectNoErrors(errors);
});

// ---------- 7. скругления по шкале ----------
const SCALE = ['0px', '2px', '3px', '4px', '6px', '14px', '20px', '50%'];
// собственные правила приложения: без Leaflet, markercluster, MapLibre и паспорта
const FOREIGN = /leaflet|marker-cluster|maplibre|mapboxgl|\.pp-|\.stamp|passport/;

test('скругления — только 2, 3, 4, 6, 14, 20 px и 50 % (кроме паспорта и Leaflet)', async ({ page }) => {
  const { errors } = await openApp(page);
  const r = await page.evaluate(
    ({ FOREIGN }) => {
      const re = new RegExp(FOREIGN);
      const out = [];
      const seen = {};
      const walk = rules => {
        for (const rule of rules) {
          if (rule.cssRules && !rule.selectorText) walk(rule.cssRules);
          if (!rule.style || !rule.selectorText || re.test(rule.selectorText)) continue;
          for (const prop of [
            'border-radius',
            'border-top-left-radius',
            'border-top-right-radius',
            'border-bottom-left-radius',
            'border-bottom-right-radius'
          ]) {
            const v = rule.style.getPropertyValue(prop);
            if (!v || /var\(/.test(v)) continue;
            out.push({ sel: rule.selectorText, v });
          }
          const br = rule.style.getPropertyValue('border-radius');
          if (br) (seen[rule.selectorText] = seen[rule.selectorText] || []).push(br);
        }
      };
      for (const sh of document.styleSheets) {
        try {
          walk(sh.cssRules);
        } catch (e) {
          /* чужая таблица стилей */
        }
      }
      return { out, seen };
    },
    { FOREIGN: FOREIGN.source }
  );
  const bad = r.out.filter(x => x.v.split(/[\s/]+/).some(t => t && !SCALE.includes(t) && t !== '0' && t !== 'inherit'));
  expect(bad, bad.map(x => `${x.sel}: ${x.v}`).join('\n')).toEqual([]);
  // места из списка «Известных отклонений» DESIGN.md — по шкале
  const want = {
    '.cmp-delta': '20px',
    '.pb-delta': '20px',
    '.race-share': '20px',
    '.diag-badge': '20px',
    '.diag-count-badge': '20px',
    '.quiz-badge': '20px',
    '.globe-hint': '20px',
    '.collection-chip': '20px',
    '.color-sw.is-default': '20px',
    '.flight-tag': '20px',
    '.header-menu': '4px',
    '.recap-card': '4px',
    '.race-form': '4px',
    '.story-card': '4px',
    '.quiz-map-panel': '4px'
  };
  for (const [sel, v] of Object.entries(want)) {
    expect(r.seen[sel], sel).toContain(v);
    for (const x of r.seen[sel]) expect(SCALE, sel + ': ' + x).toContain(x);
  }
  await expectNoErrors(errors);
});

// ---------- 8. клавиатура на телефоне ----------
test('телефон: открылась клавиатура (860 → 520) — лента лет сворачивается в «Годы», убрали — разворачивается', async ({ page }, info) => {
  test.skip(!isPhone(info), 'раскладка телефона');
  await page.setViewportSize({ width: 412, height: 860 });
  const { errors } = await openApp(page);
  await expect(page.locator('#timelineBar')).toBeVisible();
  const share = () =>
    page.evaluate(() => {
      const m = document.getElementById('map').getBoundingClientRect();
      const parts = ['#legend', '#mapGlance', '#timelineBar']
        .map(s => document.querySelector(s))
        .filter(e => e && e.getClientRects().length && getComputedStyle(e).display !== 'none')
        .map(e => e.getBoundingClientRect());
      let hit = 0,
        tot = 0;
      const bot = Math.min(m.bottom, innerHeight);
      for (let y = m.top; y < bot; y += 2)
        for (let x = m.left; x < m.right; x += 2) {
          tot++;
          if (parts.some(q => x >= q.left && x < q.right && y >= q.top && y < q.bottom)) hit++;
        }
      return hit / tot;
    });
  await page.setViewportSize({ width: 412, height: 520 });
  await expect(page.locator('#timelineBar')).toBeHidden();
  await expect(page.locator('#timelineOpenBtn')).toBeVisible();
  expect(await share()).toBeLessThan(0.2);
  await page.setViewportSize({ width: 412, height: 860 });
  await expect(page.locator('#timelineBar')).toBeVisible();
  await expectNoErrors(errors);
});

test('телефон: ленту свернули сами — при смене высоты она так и остаётся', async ({ page }, info) => {
  test.skip(!isPhone(info), 'раскладка телефона');
  await page.setViewportSize({ width: 412, height: 520 });
  const { errors } = await openApp(page);
  await page.click('#timelineOpenBtn');
  await expect(page.locator('#timelineBar')).toBeVisible();
  await page.setViewportSize({ width: 412, height: 500 });
  await page.waitForTimeout(400);
  await expect(page.locator('#timelineBar')).toBeVisible();
  await expectNoErrors(errors);
});
