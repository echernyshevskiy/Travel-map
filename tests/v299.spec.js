// v2.99: удаление из списка и отмена.
// Раньше «✕» удалял строку, список сдвигался, и второе касание той же точки
// удаляло следующую запись; «Отменить» было мелкой ссылкой вверху экрана на 7 с.
// Теперь удалённая строка остаётся на месте как «удалено · Вернуть», сообщение с
// отменой держится 10 с (и стоит, пока его трогают), на телефоне — внизу над
// вкладками, кнопка от 44 px. Не записалось удаление — запись возвращается.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

async function openList(page, info) {
  if (info.project.name === 'desktop') await page.click('#stab-list');
  else await page.evaluate(() => mnavShow('list'));
  await expect(page.locator('#entryList .entry-row').first()).toBeVisible();
}

const ids = page => page.evaluate(() => allEntries.map(e => e.id));

test('«✕» в списке: строка остаётся на месте, второе касание ничего не удаляет, «Вернуть» возвращает', async ({ page }, info) => {
  const { errors } = await openApp(page);
  await openList(page, info);
  const before = await ids(page);
  const row = page.locator('.entry-row[data-entry-id="ci_kz"]');
  const next = page.locator('#entryList .entry-row').filter({ hasText: 'Сочи' });
  await row.scrollIntoViewIfNeeded();
  const nextY = (await next.boundingBox()).y;
  const del = row.locator('[data-act="del"]');
  const box = await del.boundingBox();

  await del.click();
  const ghost = page.locator('.entry-ghost[data-ghost-id="ci_kz"]');
  await expect(ghost).toBeVisible();
  // второе касание той же точки (двойной тап): на месте «✕» теперь «Вернуть»,
  // но в первые полсекунды оно не срабатывает — удалена ровно одна запись
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(ghost).toBeVisible();
  expect((await ids(page)).length).toBe(before.length - 1);
  await expect(ghost).toContainText('Казань');
  await expect(ghost).toContainText('удалено');
  expect(await ids(page)).not.toContain('ci_kz');
  // следующая запись не сдвинулась
  const nextY2 = (await next.boundingBox()).y;
  expect(Math.abs(nextY2 - nextY), `было ${nextY}, стало ${nextY2}`).toBeLessThan(2);
  // в данных её нет и после перезагрузки не будет
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('travel-map-data')).entries.some(e => e.id === 'ci_kz'))).toBe(false);

  // счётчик записей ghost-строку не считает
  const n = await page.evaluate(() => allEntries.filter(passesFilter).length);
  if (info.project.name === 'phone') await expect(page.locator('#listSwitchCount')).toHaveText(String(n));

  await page.waitForTimeout(600);
  await ghost.locator('[data-act="restore"]').click();
  await expect(page.locator('.entry-row[data-entry-id="ci_kz"]')).toBeVisible();
  await expect(page.locator('.entry-ghost')).toHaveCount(0);
  await expect(page.locator('#toast')).toContainText('Восстановлено');
  expect((await ids(page)).sort()).toEqual([...before].sort());
  await expectNoErrors(errors);
});

// v3.21: на телефоне сообщение вверху по центру, как в DESIGN.md: внизу оно ложилось
// на кнопки открытой формы («Отмена», «Сохранить»)
test('сообщение с отменой: кнопка под палец, на телефоне — вверху, над вкладками не висит', async ({ page }, info) => {
  const { errors } = await openApp(page);
  await openList(page, info);
  await page.locator('.entry-row[data-entry-id="ci_so"] [data-act="del"]').click();
  const t = page.locator('#toast');
  await expect(t).toBeVisible();
  await expect(t).toContainText('Удалено: Сочи');
  const btn = page.locator('#undoDeleteBtn');
  const b = await btn.boundingBox();
  expect(b.height).toBeGreaterThanOrEqual(info.project.name === 'phone' ? 44 : 32);
  if (info.project.name === 'phone') {
    const bar = await page.locator('#mnavBar').boundingBox();
    const tb = await t.boundingBox();
    expect(tb.y + tb.height).toBeLessThanOrEqual(bar.y);
    expect(tb.y).toBeLessThan(page.viewportSize().height / 4);
  }
  await btn.click();
  await expect.poll(() => ids(page)).toContain('ci_so');
  await expect(page.locator('.entry-ghost')).toHaveCount(0);
  await expectNoErrors(errors);
});

test('отмена держится 10 с и не исчезает, пока на ней мышь; потом удаление окончательное', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'наведение мыши — только на компьютере');
  await page.clock.install();
  const { errors } = await openApp(page, {});
  await openList(page, info);
  // Тбилиси — последняя запись поездки «Кавказ 2023» после Грузии: удаляем обе,
  // описание поездки должно подчиститься, когда отмена станет недоступна
  await page.evaluate(() => {
    tripMeta['Кавказ 2023'] = { note: 'проверка' };
  });
  await page.locator('.entry-row[data-entry-id="c_ge"] [data-act="del"]').click();
  await expect(page.locator('#toast')).toBeVisible();
  // второе удаление вытесняет первое: первое — окончательное, его строка уходит
  await page.locator('.entry-row[data-entry-id="ci_tb"] [data-act="del"]').click();
  await expect(page.locator('.entry-ghost[data-ghost-id="c_ge"]')).toHaveCount(0);
  await expect(page.locator('.entry-ghost[data-ghost-id="ci_tb"]')).toBeVisible();

  await page.clock.fastForward(8000);
  await expect(page.locator('#toast')).toBeVisible(); // раньше к 7 с уже исчезало
  await page.hover('#undoDeleteBtn');
  await page.clock.fastForward(30000);
  await expect(page.locator('#toast')).toBeVisible();
  await page.mouse.move(5, 5);
  await page.clock.fastForward(3500);
  await expect(page.locator('#toast')).toBeHidden();
  await expect(page.locator('.entry-ghost')).toHaveCount(0);
  // поездки больше нет ни у одной записи — её описание подчищено и записано
  await expect
    .poll(() => page.evaluate(() => Object.prototype.hasOwnProperty.call(JSON.parse(localStorage.getItem('travel-map-data')).tripMeta || {}, 'Кавказ 2023')))
    .toBe(false);
  await expectNoErrors(errors);
});

test('удаление не записалось — запись остаётся в списке и на карте', async ({ page }, info) => {
  const { errors } = await openApp(page);
  await openList(page, info);
  const before = await ids(page);
  await page.evaluate(() => {
    changedElsewhere = true; // «данные изменены в другой вкладке» — сохранение откажет
  });
  await page.locator('.entry-row[data-entry-id="ci_so"] [data-act="del"]').click();
  await expect(page.locator('#toast')).toContainText('Не сохранено');
  await expect(page.locator('#undoDeleteBtn')).toHaveCount(0);
  await expect(page.locator('.entry-row[data-entry-id="ci_so"]')).toBeVisible();
  await expect(page.locator('.entry-ghost')).toHaveCount(0);
  expect(await ids(page)).toEqual(before);
  await expectNoErrors(errors);
});

test('с клавиатуры: после удаления фокус на «Вернуть», после возврата — снова на «Удалить»', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'клавиатура — на компьютере');
  const { errors } = await openApp(page);
  await openList(page, info);
  await page.locator('.entry-row[data-entry-id="ci_kz"] [data-act="del"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.entry-ghost[data-ghost-id="ci_kz"] [data-act="restore"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.entry-row[data-entry-id="ci_kz"] [data-act="del"]')).toBeFocused();
  await expectNoErrors(errors);
});
