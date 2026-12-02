// v3.13: полировка мелочей. Шторка списка называется «Список», как вкладка, а не
// второй раз «Записи»; в таблице название не рвётся посреди слова и флаг не
// отрывается от имени; сводка на карте переносится между частями; «Печать / PDF»
// в паспорте — одной строкой; после выбора города или страны пустое поле поиска
// над плашкой прячется, а «✕» возвращает его с курсором.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

test('шторка списка — «Список», а не второй раз «Записи»', async ({ page }) => {
  test.skip(test.info().project.name !== 'phone', 'шторка — только на телефоне');
  const { errors } = await openApp(page);
  await page.locator('[data-mtab-btn="list"]').click();
  await expect(page.locator('#mnavSheetTitle')).toHaveText('Список');
  await expectNoErrors(errors);
});

test('таблица: название не рвётся посреди слова, флаг держится за имя', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.evaluate(() => document.getElementById('openTableBtn').click());
  const cells = page.locator('#entriesTable td.name-cell');
  await expect(cells.first()).toBeVisible();
  const lines = await cells.evaluateAll(tds =>
    tds.map(td => {
      // число строк текста: высота содержимого / высота строки
      const r = document.createRange();
      r.selectNodeContents(td);
      const tops = new Set([...r.getClientRects()].map(x => Math.round(x.top)));
      return { text: td.textContent.trim(), lines: tops.size };
    })
  );
  const byName = name => lines.find(l => l.text.endsWith(name));
  expect(byName('Армения').lines).toBe(1);
  expect(byName('Казань').lines).toBe(1);
  // «Поход в Подмосковье» может уйти на две строки, но не на три («Подмосков|ье»)
  expect(byName('Поход в Подмосковье').lines).toBeLessThanOrEqual(2);
  await expectNoErrors(errors);
});

test('сводка на карте: «1% стран мира» не разрывается', async ({ page }) => {
  const { errors } = await openApp(page);
  const parts = page.locator('#mapGlanceCompact .mg-part');
  await expect(parts).toHaveCount(3);
  expect(await parts.last().evaluate(el => getComputedStyle(el).whiteSpace)).toBe('nowrap');
  await expectNoErrors(errors);
});

test('паспорт: «Печать / PDF» — одной строкой', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.evaluate(() => document.getElementById('openPassportBtn').click());
  const btn = page.locator('#ppPrint');
  await expect(btn).toBeVisible();
  const { h, lh } = await btn.evaluate(el => {
    const cs = getComputedStyle(el);
    return { h: el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom), lh: parseFloat(cs.lineHeight) || 20 };
  });
  expect(h).toBeLessThan(lh * 1.5);
  await expectNoErrors(errors);
});

test('выбран город — поле поиска спрятано, «✕» возвращает его с курсором', async ({ page }, info) => {
  const { errors } = await openApp(page);
  if (info.project.name === 'phone') await page.locator('[data-mtab-btn="add"]').click();
  const search = page.locator('#citySearch');
  await search.fill('Каза');
  await page.locator('#citySuggest > *').first().click();
  const tag = page.locator('#citySelectedTag .selected-tag');
  await expect(tag).toContainText('Казань');
  await expect(search).toBeHidden();
  const reset = tag.getByRole('button', { name: /Сбросить выбор: Казань/ });
  await reset.click();
  await expect(tag).toHaveCount(0);
  await expect(search).toBeVisible();
  await expect(search).toBeFocused();
  await expectNoErrors(errors);
});
