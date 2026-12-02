// v3.07: экраны между телефоном и компьютером. Остальные тесты держат два
// размера (1366 px и Pixel 7), а ломалось между ними: на планшете шапка
// раздвигала страницу шире экрана, на телефоне 320 px нижние вкладки
// требовали 350 px и браузер уменьшал всю страницу, на телефоне боком
// вкладка «Данные» уходила за край панели, сводка и легенда накрывали
// друг друга и ленту лет.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const MAP_UI = ['.leaflet-control-zoom', '.map-controls', '#mapGlance', '#legend', '#timelineBar', '#mnavBar', '.compass-rose'];

const measure = sel =>
  (() => {
    const de = document.documentElement;
    const boxes = sel
      .map(q => {
        const e = document.querySelector(q);
        if (!e || !e.offsetParent) return null;
        return { q, r: e.getBoundingClientRect() };
      })
      .filter(Boolean);
    const overlaps = [];
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r,
          b = boxes[j].r;
        if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)
          overlaps.push(boxes[i].q + ' × ' + boxes[j].q);
      }
    const glance = document.getElementById('mapGlance');
    const compact = glance.querySelector('.mg-compact');
    const glanceOver = glance.classList.contains('collapsed')
      ? Math.round(compact.getBoundingClientRect().left + compact.scrollWidth - glance.getBoundingClientRect().right)
      : 0;
    return {
      zoomedOut: window.innerWidth - de.clientWidth,
      wider: de.scrollWidth - de.clientWidth,
      overlaps,
      glanceOver
    };
  })();

for (const [w, h] of [
  [320, 640],
  [820, 1180],
  [1024, 768],
  [915, 412]
]) {
  test(`${w}×${h}: страница не шире экрана, плашки карты не накрывают друг друга`, async ({ page }, info) => {
    test.skip(info.project.name !== 'phone', 'размер задаётся в тесте — достаточно одного прогона');
    await page.setViewportSize({ width: w, height: h });
    const { errors } = await openApp(page);
    await page.waitForTimeout(400);
    const m = await page.evaluate(measure, MAP_UI);
    expect(m.zoomedOut, 'браузер уменьшил страницу').toBe(0);
    expect(m.wider, 'страница шире экрана').toBeLessThanOrEqual(0);
    expect(m.overlaps).toEqual([]);
    expect(m.glanceOver, 'текст свёрнутой сводки шире её рамки').toBeLessThanOrEqual(0);
    await expectNoErrors(errors);
  });
}

test('320 px: все пять нижних вкладок на экране и нажимаются', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'телефон');
  await page.setViewportSize({ width: 320, height: 640 });
  const { errors } = await openApp(page);
  const bar = await page.locator('#mnavBar').boundingBox();
  expect(bar.y + bar.height).toBeLessThanOrEqual(640 + 1);
  expect(bar.x + bar.width).toBeLessThanOrEqual(320 + 1);
  await page.locator('[data-mtab-btn="list"]').click();
  await expect(page.locator('[data-mtab-btn="list"]')).toHaveAttribute('aria-selected', 'true');
  await expectNoErrors(errors);
});

test('планшет: окно открывается по центру экрана, а не со сдвигом', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'размер задаётся в тесте');
  await page.setViewportSize({ width: 820, height: 1180 });
  const { errors } = await openApp(page);
  await page.evaluate(() => openTripPage(allEntries.find(e => e.trip).trip));
  const panel = page.locator('#tripPageModal .modal-panel');
  await expect(panel).toBeVisible();
  const r = await panel.boundingBox();
  expect(r.x).toBeGreaterThanOrEqual(0);
  expect(r.x + r.width).toBeLessThanOrEqual(820 + 1);
  await expectNoErrors(errors);
});

test('телефон боком: все вкладки боковой панели видны', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'размер задаётся в тесте');
  await page.setViewportSize({ width: 740, height: 360 });
  const { errors } = await openApp(page);
  const out = await page.evaluate(() => {
    const side = document.getElementById('sidebar').getBoundingClientRect();
    return [...document.querySelectorAll('#sideTabs [data-stab]:not([hidden])')]
      .filter(b => {
        const r = b.getBoundingClientRect();
        return r.right > side.right + 1 || r.left < side.left - 1;
      })
      .map(b => b.textContent.trim());
  });
  expect(out, 'вкладки за краем панели').toEqual([]);
  await expectNoErrors(errors);
});
