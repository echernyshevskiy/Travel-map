// v3.06: типографика.
// - Шкала текста поднята на ступень снизу: 12, 13, 14, 15, 16, 20, 24 px —
//   мельче 12 px текста нет (у Garamond маленькие строчные).
// - У Courier Prime нет кириллицы, и русские слова в «машинописных» строках
//   (шапка, строка под записью, статистика, легенда, итоги года) браузер
//   рисовал системным моноширинным шрифтом. Теперь в этих строках цифры —
//   Courier Prime, слова, пробелы и знаки — EB Garamond, системных шрифтов нет.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

// Какими шрифтами браузер на самом деле нарисовал текст элемента
async function renderedFonts(page, selector) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector });
  const fonts = new Map();
  for (const nodeId of nodeIds) {
    const { fonts: list } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    for (const f of list) fonts.set(f.familyName, fonts.get(f.familyName) || false || f.isCustomFont);
  }
  await cdp.detach();
  return { count: nodeIds.length, fonts: [...fonts].map(([name, custom]) => ({ name, custom })) };
}

const fontsReady = page => page.evaluate(() => document.fonts.ready.then(() => true));

test('шкала текста: на стартовом экране и в списке нет текста мельче 12 px', async ({ page }, info) => {
  const { errors } = await openApp(page);
  const tiny = () =>
    page.evaluate(() => {
      const out = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const el = n.parentElement;
        if (!n.nodeValue.trim() || !el || el.closest('.leaflet-control-attribution, svg')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > innerHeight) continue;
        if (parseFloat(getComputedStyle(el).fontSize) < 12) out.push(el.className || el.tagName);
      }
      return out;
    });
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fs-1').trim())).toBe('12px');
  expect(await tiny()).toEqual([]);
  if (info.project.name === 'phone') await page.click('[data-mtab-btn="list"]');
  else await page.click('#stab-list');
  expect(await tiny()).toEqual([]);
  expectNoErrors(errors);
});

test('машинописные строки: цифры — Courier Prime, русские слова — Garamond, без системных шрифтов', async ({ page }, info) => {
  const { errors } = await openApp(page);
  if (info.project.name === 'phone') await page.click('[data-mtab-btn="list"]');
  else await page.click('#stab-list');
  await fontsReady(page);
  const selectors = ['.entry-meta.mono'];
  // легенда и шапка со счётчиками видны на компьютере (на телефоне легенда свёрнута)
  if (info.project.name === 'desktop') selectors.push('#legendBody > div', 'header .stats span');
  for (const sel of selectors) {
    const { count, fonts } = await renderedFonts(page, sel);
    expect(count, sel).toBeGreaterThan(0);
    const names = fonts.map(f => f.name);
    expect(names, sel).toContain('EB Garamond');
    // системный моноширинный (Courier New, Droid Sans Mono…) больше не встречается
    expect(
      fonts.filter(f => !f.custom && !/emoji/i.test(f.name)), // значки-эмодзи (🏠) — системные, это нормально
      sel + ': ' + names.join(', ')
    ).toEqual([]);
  }
  // в строке под записью есть и машинописные цифры
  const meta = await renderedFonts(page, '.entry-meta.mono');
  expect(meta.fonts.map(f => f.name)).toContain('Courier Prime');
  expectNoErrors(errors);
});

test('пробелы и запятые между словами в машинописной строке — книжные, не широкие', async ({ page }) => {
  const { errors } = await openApp(page);
  await fontsReady(page);
  const w = await page.evaluate(() => {
    const span = document.createElement('span');
    span.className = 'mono'; // общий класс машинописных строк
    span.style.cssText = 'font-size:20px;white-space:pre;position:absolute';
    document.body.append(span);
    const width = t => ((span.textContent = t), span.getBoundingClientRect().width);
    const res = { space: width('а а') - width('аа'), digit: width('0') };
    span.remove();
    return res;
  });
  // у Courier Prime пробел — ширина цифры (0,6 em); у Garamond — около четверти em
  expect(w.space).toBeLessThan(w.digit * 0.7);
  expectNoErrors(errors);
});

test('итоги года: «(впервые)» — настоящий курсив Garamond, а не искусственный жирный', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.evaluate(() => document.getElementById('openRecapBtn').click());
  await page.selectOption('#recapYear', '2025');
  const i = page.locator('#recapBody .recap-hi i').first();
  await expect(i).toHaveText('(впервые)');
  expect(await i.evaluate(el => getComputedStyle(el).fontWeight)).toBe('500');
  expectNoErrors(errors);
});

test('замена точки маршрута: подсказки не накрывают пояснение и кнопку «Обновить координаты»', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'форма та же в обеих раскладках');
  const { errors } = await openApp(page);
  await page.route('**/nominatim.openstreetmap.org/**', () => {}); // сеть не нужна
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'rt_city')));
  await page.locator('[data-wp-edit="1"]').click();
  await page.fill('#editWaypointSearch', 'Тверь');
  await expect(page.locator('#editWaypointSuggest [data-wp-pick]').first()).toBeVisible();
  await page.locator('#refreshWaypointsBtn').scrollIntoViewIfNeeded();
  const layout = await page.evaluate(() => {
    const box = document.getElementById('editWaypointSuggest').getBoundingClientRect();
    const hint = document.querySelector('#editWaypointsField .hint').getBoundingClientRect();
    const btn = document.getElementById('refreshWaypointsBtn');
    const r = btn.getBoundingClientRect();
    return { boxBottom: box.bottom, hintTop: hint.top, onButton: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === btn };
  });
  expect(layout.hintTop).toBeGreaterThanOrEqual(layout.boxBottom - 1);
  expect(layout.onButton).toBe(true);
  expectNoErrors(errors);
});
