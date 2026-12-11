// Проверка опубликованного сайта (tests-live/, .github/workflows/live-check.yml).
// Отдельно от playwright.config.js: здесь настоящий сайт, без подмены
// https://travel-map.test/, и с рабочим сервис-воркером.
//   npx playwright test -c playwright.live.config.js
//
// ПРИВАТНОСТЬ: в версии для друзей на сайте настоящие данные владельца, а журнал
// запусков публичный. Поэтому ни снимков, ни видео, ни трасс, ни HTML-отчётов —
// и ничего из этого не включать «на время отладки».
const { defineConfig, devices } = require('@playwright/test');

// без этого Playwright при падении сам сохраняет текстовый снимок страницы (error-context.md)
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';
// чтобы запросы сервис-воркера к чужим адресам тоже обрывались, как и запросы страницы
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';

module.exports = defineConfig({
  testDir: './tests-live',
  timeout: 3 * 60_000,
  workers: 1,
  retries: 0,
  reporter: 'list',
  preserveOutput: 'never',
  use: {
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    trace: 'off',
    screenshot: 'off',
    video: 'off',
    serviceWorkers: 'allow',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } }
  ]
});
