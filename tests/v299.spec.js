// v2.99: удаление и отмена.
// Сообщение с отменой держится 10 с (и стоит, пока его трогают), на телефоне —
// вверху, кнопка от 44 px. Не записалось удаление — запись возвращается.
// v3.27: в строках списка удаления больше нет (✕ значил и «закрыть», и
// «удалить»); удаляют из формы правки и из карточки места — с той же отменой.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const ids = page => page.evaluate(() => allEntries.map(e => e.id));

// удалить запись так, как это делает человек: «✎» → «Удалить отметку» в конце формы
async function deleteViaEdit(page, id) {
  await page.evaluate(id => startEdit(allEntries.find(e => e.id === id)), id);
  const link = page.locator('#editDeleteBtn');
  await expect(link).toBeVisible();
  await link.click();
}

test('удаление из формы правки: отмена возвращает запись на место', async ({ page }) => {
  const { errors } = await openApp(page);
  const before = await ids(page);
  await deleteViaEdit(page, 'ci_kz');
  await expect(page.locator('#toast')).toContainText('Удалено: Казань');
  expect(await ids(page)).not.toContain('ci_kz');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('travel-map-data')).entries.some(e => e.id === 'ci_kz'))).toBe(false);
  // правка закрыта: форма снова «Добавить», ссылки удаления нет
  await expect(page.locator('#editDeleteBtn')).toBeHidden();
  expect(await page.evaluate(() => editingId)).toBeNull();
  await page.locator('#undoDeleteBtn').click();
  await expect(page.locator('#toast')).toContainText('Восстановлено');
  expect((await ids(page)).sort()).toEqual([...before].sort());
  await expectNoErrors(errors);
});

// v3.21: на телефоне сообщение вверху по центру, как в DESIGN.md: внизу оно ложилось
// на кнопки открытой формы («Отмена», «Сохранить»)
test('сообщение с отменой: кнопка под палец, на телефоне — вверху, над вкладками не висит', async ({ page }, info) => {
  const { errors } = await openApp(page);
  await deleteViaEdit(page, 'ci_so');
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
  await expectNoErrors(errors);
});

test('отмена держится 10 с и не исчезает, пока на ней мышь; потом удаление окончательное', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'наведение мыши — только на компьютере');
  await page.clock.install();
  const { errors } = await openApp(page, {});
  // Тбилиси — последняя запись поездки «Кавказ 2023» после Грузии: удаляем обе,
  // описание поездки должно подчиститься, когда отмена станет недоступна
  await page.evaluate(() => {
    tripMeta['Кавказ 2023'] = { note: 'проверка' };
  });
  await deleteViaEdit(page, 'c_ge');
  await expect(page.locator('#toast')).toBeVisible();
  // второе удаление вытесняет первое: первое — окончательное
  await deleteViaEdit(page, 'ci_tb');
  await expect(page.locator('#toast')).toContainText('Удалено: Тбилиси');

  await page.clock.fastForward(8000);
  await expect(page.locator('#toast')).toBeVisible(); // раньше к 7 с уже исчезало
  await page.hover('#undoDeleteBtn');
  await page.clock.fastForward(30000);
  await expect(page.locator('#toast')).toBeVisible();
  await page.mouse.move(5, 5);
  await page.clock.fastForward(3500);
  await expect(page.locator('#toast')).toBeHidden();
  // поездки больше нет ни у одной записи — её описание подчищено и записано
  await expect
    .poll(() => page.evaluate(() => Object.prototype.hasOwnProperty.call(JSON.parse(localStorage.getItem('travel-map-data')).tripMeta || {}, 'Кавказ 2023')))
    .toBe(false);
  await expectNoErrors(errors);
});

test('удаление не записалось — запись остаётся в списке и на карте', async ({ page }, info) => {
  const { errors } = await openApp(page);
  const before = await ids(page);
  await page.evaluate(() => {
    changedElsewhere = true; // «данные изменены в другой вкладке» — сохранение откажет
  });
  await deleteViaEdit(page, 'ci_so');
  await expect(page.locator('#toast')).toContainText('Не сохранено');
  await expect(page.locator('#undoDeleteBtn')).toHaveCount(0);
  if (info.project.name === 'desktop') await page.click('#stab-list');
  else await page.evaluate(() => mnavShow('list'));
  await expect(page.locator('.entry-row[data-entry-id="ci_so"]')).toBeVisible();
  expect(await ids(page)).toEqual(before);
  await expectNoErrors(errors);
});
