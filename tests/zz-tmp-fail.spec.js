// ВРЕМЕННЫЙ файл: проверяем, что при падении собирается общий отчёт. Будет удалён следующим коммитом.
const { test, expect } = require('@playwright/test');

test('временная проверка отчёта: падает нарочно', async ({ page }) => {
  await page.setContent('<p>отчёт</p>');
  expect(1).toBe(2);
});
