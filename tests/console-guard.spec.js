// Проверка самой проверки консоли (tests/console-guard.js): если подмена `test`
// перестанет работать (например, после обновления Playwright), эти тесты покраснеют.
const { test, expect } = require('@playwright/test');

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'от раскладки не зависит');
});

async function blank(page) {
  await page.route('**/*', route =>
    route.request().url() === 'https://travel-map.test/' ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title>' }) : route.abort()
  );
  await page.goto('https://travel-map.test/');
}
const consoleError = page => page.evaluate(() => console.error('нарочная ошибка'));

// test.fail(): тест считается пройденным, только если он упал
test('console.error роняет тест', async ({ page }) => {
  test.fail();
  await blank(page);
  await consoleError(page);
});

test('необработанное отклонение обещания роняет тест', async ({ page }) => {
  test.fail();
  await blank(page);
  const error = page.waitForEvent('pageerror');
  await page.evaluate(() => void Promise.reject(new Error('нарочное отклонение')));
  await error;
});

test('запись в журнал ошибок приложения роняет тест', async ({ page }) => {
  test.fail();
  await blank(page);
  await page.evaluate(() => console.warn('[Карта путешествий] нарочно: ошибка'));
});

test('ошибка в контексте, созданном самим тестом, тоже ловится', async ({ browser }) => {
  test.fail();
  const page = await browser.newPage();
  await blank(page);
  await consoleError(page);
  await page.close();
});

test('разрешённая ошибка и оборванный тестом внешний запрос тест не роняют', async ({ page, consoleErrors }) => {
  consoleErrors.allow('нарочная ошибка');
  await blank(page);
  await consoleError(page);
  const failed = page.waitForEvent('requestfailed');
  await page.evaluate(() => {
    const img = new Image();
    img.src = 'https://tiles.example.org/1.png';
    document.body.append(img);
  });
  expect((await failed).url()).toContain('tiles.example.org');
});
