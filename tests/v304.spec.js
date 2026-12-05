// v3.04: полировка.
// - Линии и остановки маршрутов (их рисует холст) в тёмной теме берут те же
//   высветленные цвета, что точки городов, и перекрашиваются при смене темы.
// - Поле даты — как остальные поля (раньше белое браузерное в тёмной теме).
// - «640,0 км» с запятой в итогах года (там оставалась точка).
// - Кнопка «наверх» не закрывает «Удалить» у последней записи.
// - В форме добавления нет второго заголовка «Добавить отметку»; «Город»
//   отделён от кнопок статуса тем же шагом, что «Статус» от кнопок типа.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const routeInks = page =>
  page.evaluate(() => ({
    line: layers.rt_city.options.color,
    stops: routeStopsLayer.getLayers().map(l => [l.options.fillColor, l.options.color])
  }));

test('маршруты: светлые линии и остановки в тёмной теме, перекраска при смене темы', async ({ page }) => {
  const { errors } = await openApp(page, { theme: 'light' });
  let ink = await routeInks(page);
  expect(ink.line.toLowerCase()).toBe('#3f5240');
  expect(ink.stops.length).toBeGreaterThan(0);
  expect(ink.stops[0][0].toLowerCase()).toBe('#3f5240');
  expect(ink.stops[0][1].toLowerCase()).toBe('#2b3b2e');

  await page.click('#themeToggleBtn');
  ink = await routeInks(page);
  expect(ink.line.toLowerCase()).toBe('#9dbba5'); // --pin-moss тёмной темы
  expect(ink.stops[0][0].toLowerCase()).toBe('#9dbba5');
  expect(ink.stops[0][1].toLowerCase()).toBe('#e8e0c8'); // сливочная обводка
  // в данных цвет прежний
  expect(await page.evaluate(() => allEntries.find(e => e.id === 'rt_city').color)).toBe('#3F5240');

  await page.click('#themeToggleBtn');
  ink = await routeInks(page);
  expect(ink.line.toLowerCase()).toBe('#3f5240');
  expectNoErrors(errors);
});

test('поле даты в тёмной теме — тёмное, как остальные поля', async ({ page }) => {
  const { errors } = await openApp(page, { theme: 'dark' });
  const look = await page.evaluate(() => {
    const d = getComputedStyle(document.getElementById('syncTokenExpInput'));
    const t = getComputedStyle(document.getElementById('syncRepoInput'));
    return { date: d.backgroundColor, text: t.backgroundColor, scheme: d.colorScheme, radius: d.borderTopLeftRadius };
  });
  expect(look.date).toBe(look.text);
  expect(look.scheme).toBe('dark');
  expect(look.radius).toBe('3px');
  expectNoErrors(errors);
});

test('итоги года: километры с запятой', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.evaluate(() => document.getElementById('openRecapBtn').click());
  await page.selectOption('#recapYear', '2025');
  const text = await page.locator('#recapBody').innerText();
  expect(text).toContain('640,0 км');
  expect(text).not.toContain('640.0');
  expectNoErrors(errors);
});

test('кнопка «наверх» не закрывает «Удалить» у последней записи', async ({ page }, info) => {
  // на компьютере список листается внутри себя, и кнопки «наверх» над ним нет
  test.skip(info.project.name !== 'phone', 'только телефон');
  const { errors } = await openApp(page);
  await page.click('[data-mtab-btn="list"]');
  await page.evaluate(() => {
    const sb = document.getElementById('sidebar');
    sb.scrollTop = sb.scrollHeight;
    sb.dispatchEvent(new Event('scroll'));
  });
  await expect(page.locator('#scrollTopBtn')).toBeVisible();
  const overlap = await page.evaluate(() => {
    const acts = [...document.querySelectorAll('#entryList .entry-actions > :last-child')];
    const a = acts[acts.length - 1].getBoundingClientRect();
    const b = document.getElementById('scrollTopBtn').getBoundingClientRect();
    return !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
  });
  expect(overlap).toBe(false);
  expectNoErrors(errors);
});

test('форма добавления: один заголовок и ровный шаг между группами', async ({ page }, info) => {
  const { errors } = await openApp(page);
  if (info.project.name === 'phone') await page.click('[data-mtab-btn="add"]');
  else await page.click('#stab-add');
  await expect(page.locator('#addEntrySection .section-title')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Добавить отметку' })).toHaveCount(1);
  const gaps = await page.evaluate(() => {
    const r = el => el.getBoundingClientRect();
    const type = r(document.getElementById('typeToggle'));
    const statusLabel = r(document.getElementById('statusLabel'));
    const status = r(document.getElementById('statusToggle'));
    const cityLabel = r(document.querySelector('#cityFields > label'));
    return [statusLabel.top - type.bottom, cityLabel.top - status.bottom];
  });
  expect(Math.abs(gaps[0] - gaps[1])).toBeLessThan(2);
  expectNoErrors(errors);
});
