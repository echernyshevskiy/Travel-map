// Любой браузерный тест падает, если на странице были ошибки (docs/DEVELOPMENT.md,
// «Ошибки в консоли»). Собирается:
//   • необработанные ошибки и отклонённые обещания (pageerror);
//   • console.error (сюда же браузер пишет нарушения политики безопасности);
//   • записи журнала ошибок приложения: logError (src/app/00a-errlog.js) пишет
//     каждую в консоль предупреждением «[Карта путешествий] …».
// Ожидаемую ошибку тест разрешает сам, с её текстом:
//   test('…', async ({ page, consoleErrors }) => { consoleErrors.allow('сеть недоступна'); … });
// Образец — строка или регулярное выражение; у ошибок загрузки в нём можно указать и адрес.
//
// Подключается из playwright.config.js: install() подменяет `test`, который файлы
// тестов берут из '@playwright/test', поэтому сами файлы менять не нужно. Что
// подмена работает, проверяет tests/console-guard.spec.js.
const base = require('@playwright/test');
const { KNOWN_ERRORS } = require('./known-console-errors');

const SITE = 'https://travel-map.test/';
const APP_LOG = '[Карта путешествий] ';

// тесты в одном рабочем процессе идут по очереди — приёмник один, на текущий тест
let current = null;

function watch(context) {
  context.on('console', message => {
    if (!current) return;
    const type = message.type();
    const text = message.text();
    if (type === 'error') current.found.push({ kind: 'console.error', text, url: message.location().url });
    else if (type === 'warning' && text.startsWith(APP_LOG)) current.found.push({ kind: 'журнал приложения', text });
  });
  context.on('weberror', e => {
    if (current) current.found.push({ kind: 'ошибка страницы', text: String((e.error() && e.error().message) || e.error()) });
  });
  context.on('requestfailed', request => {
    if (current && request.failure() && request.failure().errorText === 'net::ERR_FAILED') current.blocked.add(request.url());
  });
}

// Шум от самих тестов: внешние адреса (тайлы, шрифты, геокодер) они обрывают
// через route.abort(), и браузер пишет об этом в консоль. Признак точный: этот
// самый запрос оборван, и он не к своему сайту.
function isBlockedByTest(item, blocked) {
  return item.kind === 'console.error' && item.text === 'Failed to load resource: net::ERR_FAILED' && !item.url.startsWith(SITE) && blocked.has(item.url);
}

const matches = (text, pattern) => (typeof pattern === 'string' ? text.includes(pattern) : pattern.test(text));

function unexpected({ found, blocked, allowed }) {
  const expected = [...allowed, ...KNOWN_ERRORS.map(k => k.text)];
  // образец сверяется с текстом ошибки, а у ошибок загрузки — «текст @ адрес»
  return found.filter(item => !isBlockedByTest(item, blocked) && !expected.some(p => matches(item.url ? `${item.text} @ ${item.url}` : item.text, p)));
}

const guarded = base.test.extend({
  // все контексты браузера, в том числе созданные тестом самим (browser.newContext, browser.newPage)
  browser: [
    async ({ browser }, use) => {
      const original = browser.newContext;
      browser.newContext = async (...args) => {
        const context = await original.apply(browser, args);
        watch(context);
        return context;
      };
      await use(browser);
      browser.newContext = original;
    },
    { scope: 'worker' }
  ],
  consoleErrors: [
    async ({}, use) => {
      const state = { found: [], blocked: new Set(), allowed: [] };
      current = state;
      await use({ allow: (...patterns) => state.allowed.push(...patterns) });
      current = null;
      const bad = unexpected(state);
      if (bad.length) {
        const lines = bad.slice(0, 20).map(b => `  • ${b.kind}: ${b.text.slice(0, 400)}${b.url ? ` (${b.url.slice(0, 120)})` : ''}`);
        throw new Error(
          `Ошибки в консоли: ${bad.length}\n${lines.join('\n')}\n` +
            'Ожидаемую ошибку разрешите в тесте: consoleErrors.allow("текст") — docs/DEVELOPMENT.md, «Ошибки в консоли».'
        );
      }
    },
    { auto: true }
  ]
});

function install() {
  const id = require.resolve('@playwright/test');
  require.cache[id].exports = { ...base, test: guarded, default: guarded };
}

module.exports = { install };
