// Тесты открывают страницы прямо из файлов репозитория: сервер не нужен,
// запросы к адресу https://travel-map.test/ отдаются из папки app/ (как на сайте),
// всё остальное (тайлы, шрифты, геокодер) либо подменяется в тесте, либо
// блокируется — так результат не зависит от сети.
const { defineConfig, devices } = require('@playwright/test');

// Любой тест падает на ошибках в консоли — подключается здесь, до загрузки файлов тестов.
require('./tests/console-guard').install();

// Запросы сервис-воркера (tests/offline-sw.spec.js) Playwright перехватывает
// только с этим флагом — иначе «Подробная» карта в тесте без сети ходила бы
// в настоящую сеть мимо подмены. Остальные тесты сервис-воркер отключают.
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';

// Замеры скорости чувствительны к нагрузке, поэтому на GitHub идут отдельной машиной
// по одному тесту (PERF_TESTS=only), а из остальных машин исключаются (PERF_TESTS=skip).
// Без переменной, как при локальном запуске, берутся все тесты. Новый файл с замерами — добавить сюда.
const PERF_FILES = ['regress-scale', 'v260', 'v271', 'v278', 'v317'].map(name => `**/${name}.spec.js`);
const perf = process.env.PERF_TESTS;

module.exports = defineConfig({
  testDir: './tests',
  // tests/unit/*.test.js — модульные тесты Vitest (npm run test:unit), не Playwright
  testMatch: perf === 'only' ? PERF_FILES : '**/*.spec.js',
  testIgnore: perf === 'skip' ? PERF_FILES : [],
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
