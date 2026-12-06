// v3.31: порядок на карте.
// 1) Кнопки карты: тема ушла в «Ещё», подложка и глобус — в меню «Вид», «Весь экран»
//    в установленном приложении — пункт того же меню. На телефоне 375×560 кнопки
//    стоят в один ряд и не закрывают точки.
// 2) Значки — линейные SVG вместо цветных эмодзи (кнопки карты, дом, карточка места,
//    страница поездки, таблица, поиск).
// 3) Европа не сливается в моховый клубок: маршрут тоньше и прозрачнее точки, кружок
//    с числом — бумажный с моховой обводкой, на мелком масштабе маршруты тише.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, pickView } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
// плитки «Обычной» и «Рельефа» отвечают — иначе после их сбоя приложение само
// переключится на контуры и спутает проверки выбора
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const rasterOk = () => ({ status: 200, contentType: 'image/png', body: PNG });
const mocks = { 'tile.openstreetmap.org': rasterOk, 'tile.opentopomap.org': rasterOk };
// цветные эмодзи-значки; флаги стран (пары региональных букв) сюда не попадают
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2B50}\u{23F8}-\u{23FA}]\u{FE0F}?/u;

// видимые кнопки в углу карты — по порядку
const mapControls = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('.map-controls button')]
      .filter(b => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden' && !b.closest('.view-menu'))
      .map(b => {
        const r = b.getBoundingClientRect();
        return {
          id: b.id,
          name: b.getAttribute('aria-label') || b.textContent.trim(),
          text: b.textContent,
          w: r.width,
          h: r.height,
          top: r.top,
          right: r.right
        };
      })
  );

// подмена «установленного приложения»: браузер в тестах display-mode не эмулирует
const asInstalled = page =>
  page.addInitScript(() => {
    const orig = window.matchMedia.bind(window);
    window.matchMedia = q => {
      if (/display-mode:\s*(standalone|fullscreen)/.test(q)) {
        const noop = () => {};
        return {
          matches: true,
          media: q,
          onchange: null,
          addEventListener: noop,
          removeEventListener: noop,
          addListener: noop,
          removeListener: noop,
          dispatchEvent: () => false
        };
      }
      return orig(q);
    };
  });

// ---------- 1. кнопки карты ----------
test('на карте — «Вид» и «Весь экран»; темы, глобуса и подложки отдельными кнопками нет', async ({ page }, info) => {
  const { errors } = await openApp(page);
  const ctl = await mapControls(page);
  expect(ctl.map(c => c.id)).toEqual(['mapFullBtn', 'viewMenuBtn']);
  for (const id of ['themeToggleBtn', 'globeToggleBtn', 'topoToggleBtn']) await expect(page.locator(`.map-controls #${id}`)).toHaveCount(0);
  const min = isPhone(info) ? 44 : 40;
  for (const c of ctl) {
    expect(c.name, c.id).toBeTruthy();
    expect(c.text, `${c.id}: без эмодзи`).not.toMatch(EMOJI);
    expect(c.w, `${c.id} шириной не меньше ${min}`).toBeGreaterThanOrEqual(min - 0.5);
    expect(c.h, `${c.id} высотой не меньше ${min}`).toBeGreaterThanOrEqual(min - 0.5);
  }
  // значки — линейные, скрыты от диктора; подпись у кнопки
  await expect(page.locator('#viewMenuBtn svg[aria-hidden="true"]')).toHaveCount(1);
  await expect(page.locator('#mapFullBtn svg[aria-hidden="true"]')).toHaveCount(1);
  await expect(page.locator('#viewMenuBtn')).toHaveAttribute('aria-label', 'Вид карты: Контуры');
  await expectNoErrors(errors);
});

test('телефон 375×560: кнопки карты в один ряд, точки не закрыты', async ({ page }, info) => {
  test.skip(!isPhone(info), 'телефон');
  await page.setViewportSize({ width: 375, height: 560 });
  const { errors } = await openApp(page);
  const ctl = await mapControls(page);
  // на низкой карте лента лет свёрнута в «Годы» — она тоже среди кнопок
  expect(ctl.map(c => c.id)).toEqual(['timelineOpenBtn', 'mapFullBtn', 'viewMenuBtn']);
  const tops = [...new Set(ctl.map(c => Math.round(c.top)))];
  expect(tops, 'один ряд').toHaveLength(1);
  for (const c of ctl) expect(c.right).toBeLessThanOrEqual(375);
  await expectNoErrors(errors);
});

test('установленное приложение: «Весь экран» — пункт меню «Вид», а не кнопка на карте', async ({ page }, info) => {
  await asInstalled(page);
  const { errors } = await openApp(page);
  await expect(page.locator('body')).toHaveClass(/installed-app/);
  expect((await mapControls(page)).map(c => c.id)).toEqual(['viewMenuBtn']);
  await page.click('#viewMenuBtn');
  const full = page.locator('#viewMenuFull');
  await expect(full).toBeVisible();
  await expect(full).toHaveAttribute('aria-checked', 'false');
  await full.click();
  await expect(page.locator('body')).toHaveClass(/map-full/);
  await expect(page.locator('#viewMenu')).toBeHidden();
  // «Вид» виден и на развёрнутой карте — тем же пунктом карта сворачивается обратно
  await page.click('#viewMenuBtn');
  await expect(full).toHaveAttribute('aria-checked', 'true');
  await full.click();
  await expect(page.locator('body')).not.toHaveClass(/map-full/);
  if (!isPhone(info)) {
    await page.click('#viewMenuBtn');
    await full.click();
    await page.keyboard.press('Escape'); // на компьютере — и по Escape, как раньше
    await expect(page.locator('body')).not.toHaveClass(/map-full/);
  }
  await expectNoErrors(errors);
});

test('на сайте в меню «Вид» пункта «Весь экран» нет', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.click('#viewMenuBtn');
  await expect(page.locator('#viewMenu')).toBeVisible();
  await expect(page.locator('#viewMenuFull')).toBeHidden();
  await expectNoErrors(errors);
});

// ---------- меню «Вид» ----------
test('меню «Вид»: подложки и глобус, отметка у выбранного, без эмодзи', async ({ page }, info) => {
  const { errors } = await openApp(page, { mocks });
  const btn = page.locator('#viewMenuBtn');
  await expect(btn).toHaveAttribute('aria-haspopup', 'menu');
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  const menu = page.locator('#viewMenu');
  await expect(menu).toHaveAttribute('role', 'menu');
  // «Подробная» — только на сайте (тесты открывают приложение по https)
  const items = menu.locator('[role="menuitemradio"]');
  await expect(items).toHaveText(['Обычная', 'Подробная', 'Рельеф', 'Контуры без интернета', 'Глобус']);
  await expect(menu.locator('[aria-checked="true"]')).toHaveText(/Контуры/);
  expect(await menu.textContent()).not.toMatch(EMOJI);
  await expect(menu.locator('[role="menuitemradio"] svg[aria-hidden="true"]')).toHaveCount(5);
  // фокус — на выбранном пункте; пункты не меньше 40 (телефон — 44) px
  await expect(menu.locator('[data-view="plain"]')).toBeFocused();
  const min = isPhone(info) ? 44 : 40;
  for (const h of await items.evaluateAll(els => els.map(e => e.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(min - 0.5);
  // глобус и обратно на плоскую карту
  await menu.locator('[data-view="globe"]').click();
  await expect(menu).toBeHidden();
  await expect(page.locator('body')).toHaveClass(/globe-mode/);
  await expect(btn).toHaveAttribute('aria-label', 'Вид карты: Глобус');
  await expect(btn).toBeVisible(); // на шаре «Вид» остаётся
  await expect(page.locator('#globeArcsBtn svg')).toHaveCount(1);
  expect(await page.locator('#globeArcsBtn').textContent()).not.toMatch(EMOJI);
  await pickView(page, 'topo');
  await expect(page.locator('body')).not.toHaveClass(/globe-mode/);
  expect(await page.evaluate(() => basemapMode)).toBe('topo');
  await expect(btn).toHaveAttribute('aria-label', 'Вид карты: Рельеф');
  await expectNoErrors(errors);
});

test('меню «Вид» с клавиатуры: стрелки, Escape возвращает фокус, щелчок мимо закрывает', async ({ page }, info) => {
  test.skip(isPhone(info), 'клавиатура — на компьютере');
  const { errors } = await openApp(page, { mocks });
  await page.focus('#viewMenuBtn');
  await page.keyboard.press('Enter');
  const menu = page.locator('#viewMenu');
  await expect(menu).toBeVisible();
  await expect(menu.locator('[data-view="plain"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.locator('[data-view="globe"]')).toBeFocused();
  await page.keyboard.press('ArrowDown'); // по кругу
  await expect(menu.locator('[data-view="street"]')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(menu.locator('[data-view="globe"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(page.locator('#viewMenuBtn')).toBeFocused();
  await expect(page.locator('body')).not.toHaveClass(/globe-mode/);
  // стрелка вниз на кнопке тоже открывает; Enter выбирает пункт
  await page.keyboard.press('ArrowDown');
  await expect(menu).toBeVisible();
  await page.keyboard.press('ArrowUp'); // «Рельеф»
  await page.keyboard.press('Enter');
  await expect(menu).toBeHidden();
  expect(await page.evaluate(() => basemapMode)).toBe('topo');
  await expect(page.locator('#viewMenuBtn')).toBeFocused();
  // щелчок по карте закрывает меню, ничего не выбирая
  await page.click('#viewMenuBtn');
  await expect(menu).toBeVisible();
  await page.mouse.click(700, 500);
  await expect(menu).toBeHidden();
  expect(await page.evaluate(() => basemapMode)).toBe('topo');
  await expectNoErrors(errors);
});

// ---------- тема — в «Ещё» ----------
test('тема — в «Ещё»: на компьютере значок в шапке, на телефоне строка с подписью', async ({ page }, info) => {
  const { errors } = await openApp(page, { theme: 'light' });
  const btn = page.locator('#themeToggleBtn');
  if (isPhone(info)) {
    await expect(btn).toBeHidden(); // на телефоне — не на карте и не в шапке
    await page.click('[data-mtab-btn="more"]');
    await btn.scrollIntoViewIfNeeded();
    await expect(btn).toBeVisible();
    await expect(btn).toHaveText('Тёмная тема');
    await expect(page.locator('#moreGroupLook')).toBeVisible();
    // значок — в таком же оттиске, как у соседних пунктов, и строка той же высоты
    const ico = await btn.locator('svg').boundingBox();
    const near = await page.locator('#openTableBtn .more-ico').boundingBox();
    expect(Math.round(ico.width)).toBe(Math.round(near.width));
    expect(Math.round(ico.height)).toBe(Math.round(near.height));
    const row = await btn.boundingBox();
    expect(row.height).toBeLessThanOrEqual((await page.locator('#openTableBtn').boundingBox()).height + 1);
  } else {
    await expect(page.locator('header .header-actions #themeToggleBtn')).toBeVisible();
    // подпись — для диктора, на виду только значок
    await expect(btn).toHaveAccessibleName('Тёмная тема');
    const box = await btn.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(40);
  }
  await expect(btn.locator('svg[aria-hidden="true"]')).toHaveCount(1);
  expect(await btn.textContent()).not.toMatch(EMOJI);
  await btn.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(btn).toHaveAccessibleName('Светлая тема');
  await btn.click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');
  await expectNoErrors(errors);
});

test('телефон: при запуске страница не шире экрана (скрытая подпись темы не вылезает)', async ({ page }, info) => {
  test.skip(!isPhone(info), 'уменьшение страницы — только у телефонного браузера');
  // подпись темы спрятана «для диктора» (position: absolute); пока шапка при запуске
  // ещё компьютерная, она выходила за край — браузер уменьшал страницу, и приложение
  // считало, что открыта клавиатура: прятало нижние вкладки при фокусе в поле
  await page.addInitScript(() => {
    window.__maxW = 0;
    new MutationObserver(() => {
      window.__maxW = Math.max(window.__maxW, document.documentElement.scrollWidth);
    }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  await page.setViewportSize({ width: 412, height: 860 });
  const { errors } = await openApp(page);
  expect(await page.evaluate(() => window.__maxW)).toBeLessThanOrEqual(412);
  await page.click('[data-mtab-btn="list"]');
  await page.fill('#globalSearch', 'Каз');
  await expect(page.locator('body')).not.toHaveClass(/mnav-typing/);
  await expect(page.locator('[data-mtab-btn="filters"]')).toBeVisible();
  await expectNoErrors(errors);
});

test('выбор темы, подложки и глобуса сохраняется после перезагрузки', async ({ page }) => {
  const { errors } = await openApp(page, { theme: 'light', mocks });
  await page.evaluate(() => document.getElementById('themeToggleBtn').click());
  await pickView(page, 'topo');
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => basemapMode)).toBe('topo');
  await expect(page.locator('#viewMenuBtn')).toHaveAttribute('aria-label', 'Вид карты: Рельеф');
  await expect(page.locator('#themeToggleBtn .theme-label')).toHaveText('Светлая тема'); // на телефоне кнопка — в «Ещё»
  await pickView(page, 'globe');
  await page.reload();
  await page.waitForFunction(() => window.__travelMap && globe.active === true);
  await page.click('#viewMenuBtn');
  await expect(page.locator('#viewMenu [data-view="globe"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#viewMenu [data-view="topo"]')).toHaveAttribute('aria-checked', 'false');
  // с шара — на сохранённую подложку
  await page.locator('#viewMenu [data-view="topo"]').click();
  expect(await page.evaluate(() => [globe.active, basemapMode])).toEqual([false, 'topo']);
  await expectNoErrors(errors);
});

// ---------- 2. значки вместо эмодзи ----------
test('дом, карточка маршрута, страница поездки, календарь и таблица — без цветных эмодзи', async ({ page }, info) => {
  test.skip(isPhone(info), 'разметка общая — достаточно компьютера');
  const { errors } = await openApp(page);
  // метка дома на карте — линейный домик, отличимый от круглых точек
  const home = page.locator('.leaflet-marker-icon svg.home-marker');
  await expect(home).toHaveCount(1);
  const hm = await home.evaluate(el => ({ text: el.parentElement.textContent, fill: getComputedStyle(el).fill, w: el.getBoundingClientRect().width }));
  expect(hm.text).not.toMatch(EMOJI);
  expect(hm.w).toBeGreaterThanOrEqual(20);
  expect(hm.fill).toBe(
    await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue('--map-home')
        .trim()
        .replace(/^#(..)(..)(..)$/, (m, r, g, b) => `rgb(${parseInt(r, 16)}, ${parseInt(g, 16)}, ${parseInt(b, 16)})`)
    )
  );
  // карточка маршрута: «Облёт на глобусе» — значок, а не 🌍
  await page.evaluate(() => layers.rt_city.openPopup());
  const tour = page.locator('.leaflet-popup .popup-tour-btn');
  await expect(tour).toBeVisible();
  await expect(tour.locator('svg')).toHaveCount(1);
  expect(await page.locator('.leaflet-popup').textContent()).not.toMatch(EMOJI);
  // страница поездки
  await page.evaluate(() => openTripPage(allEntries.find(e => e.trip).trip));
  const tp = page.locator('#tripPageModal');
  await expect(tp).toBeVisible();
  expect(await tp.locator('.tp-actions, .tp-tour-btn').allTextContents()).not.toContainEqual(expect.stringMatching(EMOJI));
  await expect(tp.locator('[data-tp-story] svg')).toHaveCount(1);
  await page.keyboard.press('Escape');
  // календарь
  await page.evaluate(() => {
    renderCalendar();
  });
  expect(await page.locator('#calendarTable').textContent()).not.toMatch(EMOJI);
  expect(await page.locator('#calendarTable td.traveled svg').count()).toBeGreaterThan(0);
  // кнопки карты, шапка и легенда
  for (const sel of ['.map-controls', 'header', '#legend', '#timelineBar']) expect(await page.locator(sel).textContent(), sel).not.toMatch(EMOJI);
  await expectNoErrors(errors);
});

test('в исходниках интерфейса не осталось цветных эмодзи-значков', async ({}, info) => {
  test.skip(isPhone(info), 'одна проверка файлов');
  const fs = require('fs');
  const path = require('path');
  const dir = path.join(__dirname, '..', 'src');
  const files = [path.join(dir, 'index.html'), ...fs.readdirSync(path.join(dir, 'app')).map(f => path.join(dir, 'app', f))];
  // остаются: ❤ ♡ ✓ ✕ ▸ ▾ ↔ ⚠ ✈ © — знаки шрифта (без цветного варианта по умолчанию), флаги — содержимое.
  // Комментарии не в счёт; картинка для сторис (холст) рисует свои знаки.
  const COLOR =
    /[\u{1F300}-\u{1FAFF}\u{2600}-\u{2603}\u{2614}\u{2615}\u{2648}-\u{2653}\u{267F}\u{2693}\u{26A1}\u{26AA}-\u{26FF}\u{2B50}\u{23F8}-\u{23FA}]|\u{FE0F}/u;
  const found = [];
  for (const f of files) {
    if (/20-snapshot\.js$/.test(f)) continue;
    fs.readFileSync(f, 'utf8')
      .split('\n')
      .forEach((l, i) => {
        const t = l.trim();
        if (/^(\/\/|\*|\/\*|<!--)/.test(t)) return;
        const code = t.replace(/\/\/ .*$/, '').replace(/<!--.*?-->/g, '');
        if (COLOR.test(code)) found.push(`${path.basename(f)}:${i + 1} ${t.slice(0, 80)}`);
      });
  }
  expect(found).toEqual([]);
});

// ---------- 3. Европа: маршрут, точка и кружок различаются ----------
const COLOR = `
  const parse = c => {
    const m = c.match(/rgba?\\(([^)]+)\\)/);
    if (m) return m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    const h = c.trim().replace('#', '');
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  };
  const lum = c => {
    const v = c.slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = (c, bg, a) => c.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  return { parse, ratio, over, css };
`;
for (const theme of ['light', 'dark']) {
  test(`слои (${theme}): маршрут тоньше точки, кружок бумажный, контраст линий и цифр`, async ({ page }, info) => {
    test.skip(isPhone(info), 'цвета одни на обеих раскладках');
    const { errors } = await openApp(page, { theme });
    const r = await page.evaluate(
      ({ helpers, theme }) => {
        // eslint-disable-next-line no-new-func
        const h = new Function(helpers)();
        const route = layers.rt_city.options;
        const d = document.createElement('div');
        d.className = 'cluster-icon cluster-m';
        d.textContent = '12';
        document.body.append(d);
        const cs = getComputedStyle(d);
        const cl = { fill: h.parse(cs.backgroundColor), ink: h.parse(cs.color), ring: h.parse(cs.borderTopColor), ringW: parseFloat(cs.borderTopWidth) };
        d.remove();
        // фон под линиями — суша «Контуров» (в тёмной теме своя), и бумага «Обычной»
        const land = h.parse(theme === 'dark' ? h.css('--plain-land-fill') : '#efe7d2');
        const paper = h.parse(h.css('--panel'));
        const line = h.parse(h.css('--pin-moss'));
        const quiet = 0.85 * route.opacity; // мелкий масштаб: панель маршрутов приглушена
        return {
          weight: route.weight,
          opacity: route.opacity,
          lineLand: h.ratio(h.over(line, land, quiet), land),
          linePaper: h.ratio(h.over(line, paper, quiet), paper),
          numbers: h.ratio(cl.ink, cl.fill),
          ringLand: h.ratio(cl.ring, land),
          clusterIsPaper: cl.fill.slice(0, 3).join() === paper.slice(0, 3).join(),
          clusterNotDot: cl.fill.slice(0, 3).join() !== line.slice(0, 3).join(),
          ringW: cl.ringW
        };
      },
      { helpers: COLOR, theme }
    );
    expect(r.weight).toBeLessThan(3); // точка — 12 px с обводкой; маршрут — тонкий штрих
    expect(r.opacity).toBeLessThan(0.85);
    expect(r.lineLand, 'линия маршрута к суше').toBeGreaterThanOrEqual(3);
    expect(r.linePaper, 'линия маршрута к бумаге').toBeGreaterThanOrEqual(3);
    expect(r.numbers, 'цифры в кружке').toBeGreaterThanOrEqual(4.5);
    expect(r.ringLand, 'обводка кружка к суше').toBeGreaterThanOrEqual(3);
    expect(r.clusterIsPaper).toBe(true);
    expect(r.clusterNotDot).toBe(true);
    expect(r.ringW).toBeGreaterThanOrEqual(2);
    await expectNoErrors(errors);
  });
}

test('мелкий масштаб приглушает маршруты одним правилом, без перекраски линий', async ({ page }, info) => {
  test.skip(isPhone(info), 'достаточно одной раскладки');
  const { errors } = await openApp(page);
  await page.evaluate(() => map.setView([45, 20], 6, { animate: false }));
  await expect(page.locator('#map .leaflet-route-pane')).not.toHaveClass(/routes-quiet/);
  // перекраска линий не нужна: считаем вызовы setStyle у маршрутов
  await page.evaluate(() => {
    window.__restyles = 0;
    allEntries
      .filter(e => e.type === 'route')
      .forEach(e => {
        const l = layers[e.id];
        const o = l.setStyle.bind(l);
        l.setStyle = s => {
          window.__restyles++;
          return o(s);
        };
      });
    map.setView([45, 20], 3, { animate: false });
  });
  await expect(page.locator('#map .leaflet-route-pane')).toHaveClass(/routes-quiet/);
  expect(await page.evaluate(() => getComputedStyle(map.getPane('routePane')).opacity)).toBe('0.85');
  expect(await page.evaluate(() => window.__restyles)).toBe(0);
  await page.evaluate(() => map.setView([45, 20], 5, { animate: false }));
  await expect(page.locator('#map .leaflet-route-pane')).not.toHaveClass(/routes-quiet/);
  expect(await page.evaluate(() => getComputedStyle(map.getPane('routePane')).opacity)).toBe('1');
  await expectNoErrors(errors);
});

test('легенда рисует маршрут и кружок так же, как карта', async ({ page }, info) => {
  test.skip(isPhone(info), 'достаточно одной раскладки');
  const { errors } = await openApp(page);
  const lg = await page.evaluate(() => {
    const route = getComputedStyle(document.querySelector('#legend .lg-route'));
    const cl = getComputedStyle(document.querySelector('#legend .lg-cluster'));
    const n = getComputedStyle(document.querySelector('#legend .lg-cluster-n'));
    const d = document.createElement('div');
    d.className = 'cluster-icon';
    document.body.append(d);
    const icon = getComputedStyle(d);
    const out = {
      routeW: parseFloat(route.strokeWidth),
      routeOp: +route.strokeOpacity,
      fill: cl.fill,
      ink: n.fill,
      ring: cl.stroke,
      iconFill: icon.backgroundColor,
      iconInk: icon.color,
      iconRing: icon.borderTopColor
    };
    d.remove();
    return out;
  });
  const map = await page.evaluate(() => [layers.rt_city.options.weight, layers.rt_city.options.opacity]);
  expect([lg.routeW, lg.routeOp]).toEqual(map);
  expect(lg.fill).toBe(lg.iconFill);
  expect(lg.ink).toBe(lg.iconInk);
  expect(lg.ring).toBe(lg.iconRing);
  await expectNoErrors(errors);
});

// ---------- версия для друзей ----------
test('версия для друзей: те же кнопки карты и тема в «Ещё», без «Настроек»', async ({ page }, info) => {
  const { errors } = await openApp(page, { build: 'friends' });
  const ids = (await mapControls(page)).map(c => c.id);
  expect(ids).toEqual(['mapFullBtn', 'viewMenuBtn']);
  await page.click('#viewMenuBtn');
  await expect(page.locator('#viewMenu [role="menuitemradio"]')).toHaveCount(5);
  await page.keyboard.press('Escape');
  if (isPhone(info)) {
    await page.click('[data-mtab-btn="more"]');
    await page.locator('#themeToggleBtn').scrollIntoViewIfNeeded();
    await expect(page.locator('#themeToggleBtn')).toBeVisible();
    await expect(page.locator('#moreDataToggle')).toBeHidden();
  } else await expect(page.locator('#themeToggleBtn')).toBeVisible();
  await page.locator('#themeToggleBtn').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expectNoErrors(errors);
});
