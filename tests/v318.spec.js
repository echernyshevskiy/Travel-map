// v3.18: доступность.
// 1. Чипы фильтров (и переключатели типа и статуса в форме) — настоящие кнопки
//    с aria-pressed, нажимаются с клавиатуры; на телефоне зона касания 44 px.
// 2. После закрытия окна, шторки, карточки или правки фокус возвращается туда,
//    откуда их открыли.
// 3. Точки и кластеры на карте названы («Казань, 2022», «2 отметки»), крестик
//    карточки — по-русски, кнопки в строке списка — с названием записи.
// 4. У полей ввода и ползунка ленты лет видна рамка фокуса.
// 5. Строки списка открываются с клавиатуры.
// 6. Контраст счётчиков, значка Instagram и буквы «N» — не ниже 4,5 в обеих темах.
// 7. Мелкие кнопки на телефоне — не меньше 44 × 44, на компьютере — 24 × 24.
// 8. Точки на карте в порядке Tab — после кнопок карты и ленты лет.
const { test, expect } = require('@playwright/test');
const { openApp, sampleEntries, expectNoErrors } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const PHONE = { width: 412, height: 860 };

async function openPhone(page, info, opts) {
  if (isPhone(info)) await page.setViewportSize(PHONE);
  return openApp(page, opts);
}
async function showTab(page, info, tab) {
  if (isPhone(info)) await page.click(`[data-mtab-btn="${tab}"]`);
  else await page.click(tab === 'list' ? '#stab-list' : tab === 'filters' ? '#stab-filters' : tab === 'add' ? '#stab-add' : '#stab-stats');
  await page.waitForTimeout(250);
}
// размеры видимых элементов
async function sizes(page, sel) {
  return page.evaluate(
    sel =>
      [...document.querySelectorAll(sel)]
        .filter(e => e.getClientRects().length)
        .map(e => {
          const r = e.getBoundingClientRect();
          return { w: Math.round(r.width), h: Math.round(r.height), what: e.getAttribute('aria-label') || e.textContent.trim().slice(0, 20) };
        }),
    sel
  );
}
async function expectMin(page, sel, min) {
  const list = await sizes(page, sel);
  expect(list.length, `${sel} не найден на экране`).toBeGreaterThan(0);
  for (const s of list) {
    expect(s.w, `${sel} «${s.what}» шириной ${s.w}`).toBeGreaterThanOrEqual(min);
    expect(s.h, `${sel} «${s.what}» высотой ${s.h}`).toBeGreaterThanOrEqual(min);
  }
}
const focusInfo = page =>
  page.evaluate(() => {
    const a = document.activeElement;
    return { id: a.id, label: a.getAttribute('aria-label'), text: (a.textContent || '').trim().slice(0, 30), cls: a.className && a.className.toString() };
  });
// отметить нажатие с клавиатуры: фокус на элемент и Enter
async function pressOn(page, sel) {
  await page.locator(sel).first().focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(350);
}

test('зоны касания: на телефоне 44 × 44, на компьютере кнопки строки 24 × 24', async ({ page }, info) => {
  const entries = sampleEntries().map(e => (e.id === 'ci_kz' ? { ...e, instagramUrl: 'https://www.instagram.com/p/test/' } : e));
  const { errors } = await openPhone(page, info, { entries });
  const min = isPhone(info) ? 44 : 24;
  await showTab(page, info, 'list');
  await expectMin(page, '.entry-row .entry-actions button', min);
  await page.fill('#globalSearch', 'Каз');
  if (isPhone(info)) await expectMin(page, '#clearSearchBtn', 44);
  await page.fill('#globalSearch', '');
  await showTab(page, info, 'filters');
  await expectMin(page, '.section-title.collapsible', min);
  if (isPhone(info)) {
    await expectMin(page, '#yearChips .chip', 44);
    await expectMin(page, '#mnavCloseBtn', 44);
    // «бумажка» чипа на вид прежняя — около 30 px
    const pill = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#yearChips .chip'), '::before').height));
    expect(pill).toBeLessThan(34);
    await showTab(page, info, 'add');
    await expectMin(page, '#exactDatesToggle', 44);
    await page.click('[data-mtab-btn="list"]');
    await page.click('[data-lsw="stats"]');
    await page.waitForTimeout(300);
    await expectMin(page, '.stats-nav button', 44);
    for (const [open, list] of [
      ['openPassportBtn', ['#closePassportModal', '#ppPrint', '#ppPrev', '#ppNext']],
      ['openRecapBtn', ['#closeRecapModal']],
      ['openQuizBtn', ['#closeQuizModal', '#quizBody .chip']]
    ]) {
      await page.evaluate(id => document.getElementById(id).click(), open);
      await page.waitForTimeout(400);
      // v3.55: кнопки формата и набора — за строкой настроек
      if (open === 'openQuizBtn') {
        await expectMin(page, '#quizOptsBtn', 44);
        await page.click('#quizOptsBtn');
      }
      for (const sel of list) await expectMin(page, sel, 44);
      await page.evaluate(sel => document.querySelector(sel).click(), list[0]);
      await page.waitForTimeout(200);
    }
    await page.click('[data-mtab-btn="map"]');
    await page.evaluate(() => layers.ci_kz.openPopup());
    await expect(page.locator('.leaflet-popup')).toBeVisible();
    await expectMin(page, '.leaflet-popup .popup-inlist-btn', 44);
    // раскладка не поехала: горизонтальной прокрутки нет ни на одном экране
    for (const tab of ['list', 'filters', 'add', 'more']) {
      await page.click(`[data-mtab-btn="${tab}"]`);
      await page.waitForTimeout(200);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('sidebar').scrollWidth <= innerWidth),
        tab
      ).toBe(true);
    }
  }
  await expectNoErrors(errors);
});

test('чипы и переключатели формы — кнопки, нажимаются с клавиатуры', async ({ page }, info) => {
  const { errors } = await openPhone(page, info);
  await showTab(page, info, 'filters');
  // все чипы — кнопки с состоянием «нажата»
  const notButtons = await page.evaluate(() =>
    [...document.querySelectorAll('.chip, .type-btn')].filter(c => c.tagName !== 'BUTTON' || !c.hasAttribute('aria-pressed')).map(c => c.textContent)
  );
  expect(notButtons).toEqual([]);
  const year = page.locator('#yearChips .chip', { hasText: '2023' });
  await year.focus();
  await page.keyboard.press('Enter');
  // список перерисован, а фокус остался на том же чипе
  await expect(page.locator('#yearChips .chip', { hasText: '2023' })).toHaveAttribute('aria-pressed', 'true');
  expect((await focusInfo(page)).text).toBe('2023');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(page.locator('#yearChips .chip', { hasText: '2022' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#yearChips .chip', { hasText: 'Все' })).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => [...activeYears].sort())).toEqual([2022, 2023]);
  // слои карты: «Города» выключается пробелом и отмечается aria-pressed
  const cities = page.locator('.chip[data-layer="city"]');
  await cities.focus();
  await page.keyboard.press('Space');
  await expect(cities).toHaveAttribute('aria-pressed', 'false');
  await expect(cities).not.toHaveClass(/active/);
  // переключатель типа в форме
  await showTab(page, info, 'add');
  const route = page.locator('.type-btn[data-type="route"]');
  await route.focus();
  await page.keyboard.press('Enter');
  await expect(route).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.type-btn[data-type="city"]')).toHaveAttribute('aria-pressed', 'false');
  await expectNoErrors(errors);
});

test('квиз: выбор формата с клавиатуры не теряет фокус', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.evaluate(() => document.getElementById('openQuizBtn').click());
  await page.locator('#quizOptsBtn').focus(); // v3.55: формат — за строкой настроек
  await page.keyboard.press('Enter');
  const marathon = page.locator('[data-qformat="marathon"]');
  await marathon.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-qformat="marathon"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.activeElement.dataset.qformat)).toBe('marathon');
  await expectNoErrors(errors);
});

test('фокус возвращается после окон, шторки, карточки и правки', async ({ page }, info) => {
  const { errors } = await openPhone(page, info);
  if (!isPhone(info)) {
    // паспорт и итоги года открываются из меню «Итоги ▾», которое при этом прячется
    for (const [open, close] of [
      ['#openPassportBtn', '#closePassportModal'],
      ['#openRecapBtn', '#closeRecapModal']
    ]) {
      await pressOn(page, '#openSummaryMenu');
      await pressOn(page, open);
      await expect(page.locator(close)).toBeVisible();
      await pressOn(page, close);
      expect((await focusInfo(page)).id, open).toBe('openSummaryMenu');
    }
    // v3.32: квиз — в меню «Фото и игры ▾»; меню прячется — фокус на его кнопку
    await pressOn(page, '#openMediaMenu');
    await pressOn(page, '#openQuizBtn');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    expect((await focusInfo(page)).id).toBe('openMediaMenu');
  } else {
    // шторка: крестик — фокус на нижнюю вкладку, которая её открыла
    await pressOn(page, '[data-mtab-btn="filters"]');
    await pressOn(page, '#mnavCloseBtn');
    expect(await page.evaluate(() => document.activeElement.dataset.mtabBtn)).toBe('filters');
    // паспорт из «Ещё»
    await pressOn(page, '[data-mtab-btn="more"]');
    await pressOn(page, '#openPassportBtn');
    await pressOn(page, '#closePassportModal');
    expect((await focusInfo(page)).id).toBe('openPassportBtn');
    await page.click('[data-mtab-btn="map"]');
  }
  // правка из строки списка: «Отмена» — фокус снова на ✎ этой строки
  await showTab(page, info, 'list');
  await pressOn(page, '.entry-row[data-entry-id="ci_kz"] [data-act="edit"]');
  await expect(page.locator('#cancelEditBtn')).toBeVisible();
  await pressOn(page, '#cancelEditBtn');
  expect((await focusInfo(page)).label).toBe('Редактировать «Казань»');
  // карточка: открыта с точки на карте, закрыта крестиком — фокус на точке
  if (isPhone(info)) await page.click('[data-mtab-btn="map"]');
  await page.evaluate(() => map.setView([55.79, 49.12], 9, { animate: false }));
  await page.waitForTimeout(300);
  await pressOn(page, '.leaflet-marker-icon[aria-label="Казань, 2022"]');
  await expect(page.locator('.leaflet-popup')).toBeVisible();
  await pressOn(page, '.leaflet-popup-close-button');
  await expect(page.locator('.leaflet-popup')).toHaveCount(0);
  expect((await focusInfo(page)).label).toBe('Казань, 2022');
  await expectNoErrors(errors);
});

for (const build of ['edit', 'friends']) {
  test(`имена для диктора: точки, кластеры, крестик карточки, кнопки списка${build === 'friends' ? ' (у друзей)' : ''}`, async ({ page }, info) => {
    const { errors } = await openPhone(page, info, { build });
    await page.evaluate(() => map.setView([30, 20], 2, { animate: false }));
    await page.waitForTimeout(400);
    const names = await page.evaluate(() => [...document.querySelectorAll('.leaflet-marker-icon[tabindex="0"]')].map(m => m.getAttribute('aria-label')));
    expect(names.length).toBeGreaterThan(0);
    expect(names.every(Boolean), names.join(' | ')).toBe(true);
    // на общем виде Россия собирается в кластер, отдельные города — «Город, год»
    expect(
      names.some(n => /^\d+ отмет(ка|ки|ок)$/.test(n)),
      names.join(' | ')
    ).toBe(true);
    expect(names).toContain('Париж, 2019');
    // внутренняя цифра кластера не дублирует имя
    expect(await page.locator('.cluster-icon[aria-hidden="true"]').count()).toBeGreaterThan(0);
    await page.evaluate(() => layers.ci_pf.openPopup());
    await expect(page.locator('.leaflet-popup-close-button')).toHaveAttribute('aria-label', 'Закрыть карточку');
    // разметка без <script>: код приложения с v3.33 стоит в <body>, а в Leaflet есть эти слова
    expect(
      await page.evaluate(() =>
        (() => {
          const b = document.body.cloneNode(true);
          b.querySelectorAll('script').forEach(s => s.remove());
          return b.innerHTML;
        })().includes('Close popup')
      )
    ).toBe(false);
    if (build === 'edit') {
      await showTab(page, info, 'list');
      const row = page.locator('.entry-row[data-entry-id="ci_tb"]');
      await expect(row.locator('[data-act="edit"]')).toHaveAttribute('aria-label', 'Редактировать «Тбилиси»');
    }
    await expectNoErrors(errors);
  });
}

test('строка списка открывается с клавиатуры (и у друзей)', async ({ page }, info) => {
  for (const build of ['edit', 'friends']) {
    const { errors } = await openPhone(page, info, { build });
    await showTab(page, info, 'list');
    const main = page.locator('.entry-row[data-entry-id="ci_kz"] .entry-main');
    await expect(main).toHaveAttribute('role', 'button');
    await expect(main).toHaveAttribute('tabindex', '0');
    await main.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.leaflet-popup')).toContainText('Казань');
    await page.evaluate(() => map.closePopup());
    if (isPhone(info)) await showTab(page, info, 'list');
    await page.locator('.entry-row[data-entry-id="ci_pf"] .entry-main').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('.leaflet-popup')).toContainText('Париж');
    await expectNoErrors(errors);
  }
});

test('видимый фокус у полей ввода и ползунка ленты лет', async ({ page }, info) => {
  // телефон: ползунок и режим — в раскрытой ленте (v3.40)
  await page.addInitScript(() => localStorage.setItem('travel-map-timeline-open', '1'));
  const { errors } = await openPhone(page, info);
  const ring = sel =>
    page.evaluate(sel => {
      const s = getComputedStyle(document.querySelector(sel));
      return { style: s.outlineStyle, width: parseFloat(s.outlineWidth), color: s.outlineColor };
    }, sel);
  const amber = await page.evaluate(() => {
    const d = document.createElement('div');
    d.style.color = 'var(--amber)';
    document.body.appendChild(d);
    const c = getComputedStyle(d).color;
    d.remove();
    return c;
  });
  // ходим Tab-ом: рамка нужна именно при фокусе с клавиатуры
  const tabTo = async sel => {
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(sel => document.activeElement === document.querySelector(sel), sel)) return;
    }
    throw new Error('Tab не дошёл до ' + sel);
  };
  await showTab(page, info, 'add');
  await page.locator(isPhone(info) ? '#mnavCloseBtn' : '#stab-add').focus();
  for (const sel of ['#citySearch', '#fieldYear', '#fieldMonth']) {
    await tabTo(sel);
    const r = await ring(sel);
    expect(r.style, sel).toBe('solid');
    expect(r.width, sel).toBeGreaterThanOrEqual(2);
    expect(r.color, sel).toBe(amber);
  }
  await showTab(page, info, 'list');
  await page.locator('#globalSearch').focus();
  expect((await ring('#globalSearch')).width).toBeGreaterThanOrEqual(2);
  if (isPhone(info)) await page.click('[data-mtab-btn="map"]');
  await page.locator('#timelinePlayBtn').focus();
  await tabTo('#timelineSlider');
  const r = await ring('#timelineSlider');
  expect(r.style).toBe('solid');
  expect(r.width).toBeGreaterThanOrEqual(2);
  await expectNoErrors(errors);
});

// Контраст считается по цветам, как в WCAG: цвет текста с прозрачностью (своей
// и родителей) накладывается на фон под ним.
async function contrastOf(page, sel, under) {
  return page.evaluate(
    ({ sel, under }) => {
      const parse = c => {
        const m = c.match(/rgba?\(([^)]+)\)/);
        if (m) {
          const p = m[1]
            .split(/[ ,/]+/)
            .filter(Boolean)
            .map(Number);
          return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
        }
        // color(srgb r g b / a) — так браузер отдаёт color-mix
        const k = c.match(/color\(srgb ([^)]+)\)/);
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
      const el = document.querySelector(sel);
      if (!el) return null;
      // фон: первый непрозрачный у самого элемента или родителей; поверх карты — заданный цвет
      let bg = null;
      const layers = [];
      for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
        const b = parse(getComputedStyle(n).backgroundColor);
        if (b[3] > 0) layers.push(b);
        if (b[3] >= 1) {
          bg = b;
          break;
        }
      }
      if (!bg || under) {
        const d = document.createElement('div');
        d.style.color = under || 'var(--bg)';
        document.body.appendChild(d);
        bg = parse(getComputedStyle(d).color);
        d.remove();
        layers.length = 0;
      }
      let base = bg;
      layers
        .slice(0, -1)
        .reverse()
        .forEach(l => (base = over(l, base)));
      let alpha = 1;
      for (let n = el; n; n = n.parentElement) alpha *= parseFloat(getComputedStyle(n).opacity);
      const fg = parse(getComputedStyle(el).color);
      fg[3] *= alpha;
      const text = over(fg, base);
      const a = lum(text),
        b = lum(base);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    },
    { sel, under }
  );
}

for (const theme of ['light', 'dark']) {
  test(`контраст счётчиков, значка Instagram и буквы «N» — ${theme === 'dark' ? 'тёмная' : 'светлая'} тема`, async ({ page }, info) => {
    const entries = sampleEntries().map(e => (e.id === 'ci_kz' ? { ...e, instagramUrl: 'https://www.instagram.com/p/test/' } : e));
    const { errors } = await openPhone(page, info, { entries, theme });
    const results = {};
    // буква «N» розы ветров лежит на карте: проверяем на воде и на суше
    results['N на воде'] = await contrastOf(page, '.compass-rose span', 'var(--map-sea)');
    results['N на суше'] = await contrastOf(page, '.compass-rose span', 'var(--plain-land-fill, var(--bg))');
    await showTab(page, info, 'list');
    results['год в списке'] = await contrastOf(page, '.entry-year-head span');
    if (isPhone(info)) {
      results['Записи N (выбрано)'] = await contrastOf(page, '#listSwitchCount');
      // и на невыбранной кнопке: переключаемся на «Статистику»
      await page.click('[data-lsw="stats"]');
      results['Записи N (не выбрано)'] = await contrastOf(page, '#listSwitchCount');
      await page.click('[data-mtab-btn="map"]');
    }
    await page.evaluate(() => layers.ci_kz.openPopup());
    await expect(page.locator('.leaflet-popup a.ig-badge')).toBeVisible();
    results['Instagram в карточке'] = await contrastOf(page, '.leaflet-popup a.ig-badge');
    for (const [k, v] of Object.entries(results)) expect(v, `${k}: ${v && v.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    await expectNoErrors(errors);
  });
}

test('порядок Tab: кнопки карты и лента лет — раньше точек на карте', async ({ page }, info) => {
  // телефон: ползунок и режим — в раскрытой ленте (v3.40)
  await page.addInitScript(() => localStorage.setItem('travel-map-timeline-open', '1'));
  const { errors } = await openPhone(page, info);
  const order = await page.evaluate(() => {
    const all = [...document.querySelectorAll('a[href], button, input, select, [tabindex]:not([tabindex="-1"])')].filter(
      e => e.getClientRects().length && !e.disabled && e.tabIndex >= 0
    );
    const idx = sel => all.findIndex(e => e.matches(sel));
    return {
      marker: idx('.leaflet-marker-icon'),
      zoom: idx('.leaflet-control-zoom-in'),
      reset: idx('#resetViewBtn'),
      view: idx('#viewMenuBtn'), // v3.31: тема ушла в «Ещё», на карте — «Вид»
      slider: idx('#timelineSlider')
    };
  });
  expect(order.marker).toBeGreaterThan(0);
  for (const k of ['zoom', 'reset', 'view', 'slider']) expect(order[k], k).toBeGreaterThanOrEqual(0);
  for (const k of ['zoom', 'reset', 'view', 'slider']) expect(order[k], `${k} раньше точек`).toBeLessThan(order.marker);
  // и на деле: первые нажатия Tab на телефоне попадают в кнопки, а не в точки
  if (isPhone(info)) {
    const firstTabs = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      firstTabs.push(await page.evaluate(() => document.activeElement.className.toString()));
    }
    expect(
      firstTabs.some(c => /leaflet-marker-icon/.test(c)),
      firstTabs.join(' | ')
    ).toBe(false);
  }
  await expectNoErrors(errors);
});
