// Тесты открывают страницы прямо из файлов репозитория: сервер не нужен,
// запросы к адресу https://travel-map.test/ отдаются из папки app/ (как на сайте),
// всё остальное (тайлы, шрифты, геокодер) либо подменяется в тесте, либо
// блокируется — так результат не зависит от сети.
const { defineConfig, devices } = require('@playwright/test');

// Запросы сервис-воркера (tests/offline-sw.spec.js) Playwright перехватывает
// только с этим флагом — иначе «Подробная» карта в тесте без сети ходила бы
// в настоящую сеть мимо подмены. Остальные тесты сервис-воркер отключают.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';

module.exports = defineConfig({
  testDir: './tests',
  // tests/unit/*.test.js — модульные тесты Vitest (npm run test:unit), не Playwright
  testMatch: '**/*.spec.js',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    trace: 'retain-on-failure',
    serviceWorkers: 'block', // сервис-воркер ходил бы в сеть мимо перехвата запросов
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } }
  ]
});
