// v3.03: цвет по правилам атласа.
// - Точки городов в тёмной теме: цвета палитры светлеют, обводка — сливочная
//   (раньше моховая точка с тёмной обводкой тонула в тёмной оливе).
// - Выбранное в переключателях — ржавой заливкой (было: моховые пилюли, режим
//   квиза — только рамкой).
// - Подсказки в полях, подписи легенды, ржавый текст на картоне — не ниже 4,5 : 1.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

// контраст двух цветов вида rgb(r, g, b)
function contrast(a, b) {
  const lum = s => {
    const [r, g, bl] = s
      .match(/\d+(\.\d+)?/g)
      .slice(0, 3)
      .map(Number)
      .map(v => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const cityDot = (page, name) =>
  page.evaluate(n => {
    let el = null;
    map.eachLayer(l => {
      if (l.options && l.options.title === n && l._icon) el = l._icon.firstElementChild;
    });
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { fill: cs.backgroundColor, ring: cs.borderTopColor };
  }, name);

test('тёмная тема: точки городов светлые, со сливочной обводкой', async ({ page }) => {
  const { errors } = await openApp(page, { theme: 'dark' });
  const land = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--plain-land-fill').trim());
  expect(land).toBe('#2a2b20');
  const dot = await cityDot(page, 'Казань');
  expect(dot).not.toBeNull();
  // моховая точка заметна на тёмной суше (было ~1,4 : 1)
  expect(contrast(dot.fill, 'rgb(42, 43, 32)')).toBeGreaterThan(3);
  expect(contrast(dot.ring, 'rgb(42, 43, 32)')).toBeGreaterThan(7);
  expectNoErrors(errors);
});

test('светлая тема: точки как прежде — цвет записи и тёмная обводка', async ({ page }) => {
  const { errors } = await openApp(page, { theme: 'light' });
  const dot = await cityDot(page, 'Казань');
  expect(dot.fill).toBe('rgb(63, 82, 64)'); // #3F5240 из данных
  expect(dot.ring).toBe('rgb(43, 59, 46)');
  // в данных цвет не меняется
  expect(await page.evaluate(() => allEntries.find(e => e.id === 'ci_kz').color)).toBe('#3F5240');
  expectNoErrors(errors);
});

for (const theme of ['light', 'dark']) {
  test(`подсказка в поле поиска читается (${theme})`, async ({ page }) => {
    const { errors } = await openApp(page, { theme });
    const r = await page.evaluate(() => {
      const el = document.getElementById('globalSearch');
      return { ph: getComputedStyle(el, '::placeholder').color, bg: getComputedStyle(el).backgroundColor };
    });
    expect(contrast(r.ph, r.bg)).toBeGreaterThanOrEqual(4.5);
    expectNoErrors(errors);
  });
}

test('выбранный режим квиза залит ржавчиной, а не только обведён', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const { errors } = await openApp(page, { theme: 'light' });
  const r = await page.evaluate(() => {
    const host = document.createElement('div');
    host.innerHTML = '<button class="quiz-mode active"><b>Т</b><span>подпись</span></button>';
    document.body.appendChild(host);
    const b = host.firstChild;
    const amber = getComputedStyle(document.documentElement).getPropertyValue('--amber').trim();
    const out = { bg: getComputedStyle(b).backgroundColor, sub: getComputedStyle(b.querySelector('span')).color, amber };
    host.remove();
    return out;
  });
  expect(r.bg).toBe('rgb(146, 78, 40)'); // --amber #924e28
  expect(contrast(r.sub, r.bg)).toBeGreaterThanOrEqual(4.5);
  expectNoErrors(errors);
});

test('телефон: выбранное в «Записи / Статистика» — ржавой заливкой', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'переключатель есть только на телефоне');
  const { errors } = await openApp(page, { theme: 'light' });
  await page.evaluate(() => mnavShow('list'));
  const sel = page.locator('#listSwitch button[aria-selected="true"]');
  await expect(sel).toBeVisible();
  const r = await sel.evaluate(b => ({
    bg: getComputedStyle(b).backgroundColor,
    color: getComputedStyle(b).color,
    radius: getComputedStyle(b).borderTopLeftRadius
  }));
  expect(r.bg).toBe('rgb(146, 78, 40)');
  expect(r.radius).toBe('3px');
  expect(contrast(r.color, r.bg)).toBeGreaterThanOrEqual(4.5);
  expectNoErrors(errors);
});

test('подписи источников и номер версии в легенде — не ниже 4,5 : 1', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  const { errors } = await openApp(page, { theme: 'light' });
  const r = await page.evaluate(() => {
    const out = [];
    for (const el of [document.querySelector('.legend-credits'), document.getElementById('legendVersion')]) {
      if (!el) continue;
      const cs = getComputedStyle(el);
      out.push({ color: cs.color, opacity: cs.opacity });
    }
    return { items: out, bg: getComputedStyle(document.documentElement).getPropertyValue('--panel').trim() };
  });
  expect(r.items.length).toBe(2);
  for (const it of r.items) {
    expect(it.opacity).toBe('1');
    expect(contrast(it.color, 'rgb(231, 223, 199)')).toBeGreaterThanOrEqual(4.5);
  }
  expectNoErrors(errors);
});

// Слияние v3.02 вернуло старые подписи статистики (до v3.01); v3.03 их восстанавливает.
test('подписи статистики — как в v3.01', async ({ page }) => {
  const { errors } = await openApp(page);
  const label = id => page.locator(`#${id}`).locator('xpath=preceding-sibling::span');
  await expect(label('statYearsF')).toHaveText('Лет с поездками');
  await expect(label('statMonthsTraveledF')).toHaveText('Месяцев в пути');
  await expect(label('statMonthsStreakF')).toHaveText('Месяцев в пути подряд, рекорд');
  await expect(page.locator('body')).not.toContainText('Пропутешествовано');
  expectNoErrors(errors);
});
