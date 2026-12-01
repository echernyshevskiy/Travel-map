// v3.05: экранная клавиатура не выключает телефонную раскладку. Раньше её
// включал медиа-запрос «не ниже 601 px»: клавиатура уменьшала окно, раскладка
// переключалась на компьютерную, панель «Записи» закрывалась и выкидывало на карту
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

test('поиск в «Записях»: открытая клавиатура не закрывает панель', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'нижние вкладки — на телефоне');
  const { errors } = await openApp(page);
  const vp = page.viewportSize();
  await page.locator('[data-mtab-btn="list"]').click();
  await expect(page.locator('body')).toHaveClass(/mtab-list/);
  await page.locator('#globalSearch').click();
  await expect(page.locator('#globalSearch')).toBeFocused();
  // клавиатура: та же ширина, окно ниже 601 px
  await page.setViewportSize({ width: vp.width, height: 420 });
  await page.waitForTimeout(200);
  await expect(page.locator('body')).toHaveClass(/\bmnav\b/);
  await expect(page.locator('body')).toHaveClass(/mtab-list/);
  await expect(page.locator('#globalSearch')).toBeFocused();
  await page.keyboard.type('Каз');
  await expect(page.locator('#globalSearch')).toHaveValue('Каз');
  // поле видно над клавиатурой
  const box = await page.locator('#globalSearch').boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(420);
  // клавиатура убрана — всё на месте
  await page.setViewportSize(vp);
  await page.waitForTimeout(200);
  await expect(page.locator('body')).toHaveClass(/mtab-list/);
  expect(await page.evaluate(() => mnavTab)).toBe('list');
  await expectNoErrors(errors);
});

test('форма добавления: клавиатура не переключает раскладку и не уводит на карту', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'нижние вкладки — на телефоне');
  const { errors } = await openApp(page);
  const vp = page.viewportSize();
  await page.locator('[data-mtab-btn="add"]').click();
  await page.locator('#citySearch').click();
  await page.setViewportSize({ width: vp.width, height: 400 });
  await page.waitForTimeout(200);
  await expect(page.locator('body')).toHaveClass(/mtab-add/);
  await expect(page.locator('#citySearch')).toBeFocused();
  // «Сохранить» видна над клавиатурой
  const save = await page.locator('#saveBtn').boundingBox();
  expect(save.y + save.height).toBeLessThanOrEqual(400);
  await page.setViewportSize(vp);
  await expectNoErrors(errors);
});

test('поворот телефона по-прежнему меняет раскладку', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'нижние вкладки — на телефоне');
  const { errors } = await openApp(page);
  const vp = page.viewportSize();
  await expect(page.locator('body')).toHaveClass(/\bmnav\b/);
  // альбомная: шире и ниже — компьютерная раскладка с боковой панелью
  await page.setViewportSize({ width: vp.height, height: vp.width });
  await page.waitForTimeout(200);
  await expect(page.locator('body')).not.toHaveClass(/\bmnav\b/);
  await expect(page.locator('body')).toHaveClass(/\bstabs\b/);
  await expect(page.locator('#mnavBar')).toBeHidden();
  await page.setViewportSize(vp);
  await page.waitForTimeout(200);
  await expect(page.locator('body')).toHaveClass(/\bmnav\b/);
  await expect(page.locator('body')).not.toHaveClass(/\bstabs\b/);
  await expect(page.locator('#mnavBar')).toBeVisible();
  await expectNoErrors(errors);
});
