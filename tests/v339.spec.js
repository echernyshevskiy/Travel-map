// v3.39: защита данных, ошибки и умолчания.
//  — напоминание о копии считает записи и давность (импорт 337 записей — не «одна правка»);
//  — сетевые и фоновые сбои не дают аварийную плашку, настоящая поломка — по-русски и спокойно;
//  — точное название города принимается без нажатия подсказки;
//  — «Цель» и «Компания» по умолчанию «Не указано»;
//  — у новой карты нет дома, о нём спрашивают после первой записи.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, sampleEntries } = require('./helpers');

const isPhone = info => info.project.name === 'phone';

function manyCities(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: 'imp_' + i,
    type: 'city',
    name: 'Город ' + i,
    year: 2020,
    lat: 40 + (i % 50) * 0.3,
    lng: 10 + Math.floor(i / 50) * 0.3,
    countryKey: 'France',
    status: 'visited',
    color: '#3F5240',
    photos: []
  }));
}
async function openNudgeHost(page, info) {
  if (isPhone(info)) await page.click('[data-mtab-btn="more"]');
  else await page.click('#openDataMenu');
}

test.describe('копия на виду', () => {
  test('импорт 337 записей → строка «Копия не скачивалась»; после скачивания её нет', async ({ page }, info) => {
    const { errors } = await openApp(page, { entries: [], races: [] });
    await expect(page.locator('#backupNudgeBtn')).toBeHidden();
    await page.setInputFiles('#importInput', {
      name: 'copy.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ entries: manyCities(337) }))
    });
    await page.click('#importModeAdd');
    await expect.poll(() => page.evaluate(() => allEntries.length)).toBe(337);
    await openNudgeHost(page, info);
    const nudge = page.locator('#backupNudgeBtn');
    await expect(nudge).toBeVisible();
    await expect(nudge).toContainText('Копия не скачивалась · 337 записей');
    const [dl] = await Promise.all([page.waitForEvent('download'), nudge.click()]);
    expect(dl.suggestedFilename()).toMatch(/^travel-map-/);
    await expect(nudge).toBeHidden();
    await expectNoErrors(errors);
  });

  test('копия старше 30 дней и есть правки → «Копия — 40 дней назад»', async ({ page }, info) => {
    const old = new Date(Date.now() - 40 * 86400000).toISOString();
    await page.addInitScript(o => localStorage.setItem('travel-map-backup-state', JSON.stringify(o)), { changes: 3, lastAt: old });
    const { errors } = await openApp(page);
    await openNudgeHost(page, info);
    await expect(page.locator('#backupNudgeBtn')).toContainText('Копия — 40 дней назад');
    await expectNoErrors(errors);
  });

  test('свежая копия — строки нет; без записей — тоже; «Резервная копия» стоит выше «Синхронизации»', async ({ page }) => {
    const { errors } = await openApp(page);
    await expect(page.locator('#backupNudgeBtn')).toBeHidden();
    const order = await page.evaluate(() => {
      const b = document.getElementById('backupSection'),
        s = document.getElementById('syncSection');
      return !!(b.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(order).toBe(true);
    await expectNoErrors(errors);
  });
});

test.describe('аварийная плашка', () => {
  const rejection = () =>
    window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection', { promise: Promise.resolve(), reason: new TypeError('A network error occurred') }));

  test('сетевой сбой — только в журнал, плашки нет', async ({ page, consoleErrors }) => {
    consoleErrors.allow('фоновая операция: TypeError: A network error occurred'); // сбой вызывает сам тест
    const { errors } = await openApp(page);
    await page.evaluate(rejection);
    await expect(page.locator('[role="alert"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.body.innerText.includes('network error'))).toBe(false);
    await expect.poll(() => page.evaluate(() => errorLog.list().some(x => /network error/.test(JSON.stringify(x))))).toBe(true);
    await expectNoErrors(errors);
  });

  test('настоящая поломка — плашка по-русски, без Claude, подробности под «Подробнее»', async ({ page }) => {
    const { errors } = await openApp(page);
    await page.evaluate(() => showFatalErrorBanner('Не удалось инициализировать интерфейс: тест.'));
    const banner = page.locator('[role="alert"]');
    await expect(banner).toContainText('Что-то сломалось');
    await expect(banner).toContainText('Данные в безопасности');
    await expect(banner).toContainText('скачайте копию в «Ещё»');
    expect(await banner.innerText()).not.toMatch(/Claude|network/i);
    await expect(banner.locator('details')).toContainText('Подробнее');
    await expect(banner.locator('details div')).toBeHidden();
    await banner.locator('summary').click();
    await expect(banner.locator('details div')).toContainText('тест');
    await expectNoErrors(errors);
  });

  test('ошибка скрипта, пока заставка на месте, — плашка; после запуска — только журнал', async ({ page, consoleErrors }) => {
    consoleErrors.allow('скрипт: Error: boom'); // ошибку вызывает сам тест
    const { errors } = await openApp(page);
    const err = () => window.dispatchEvent(new ErrorEvent('error', { message: 'boom', error: new Error('boom') }));
    await expect(page.locator('#bootOverlay')).toHaveCount(0); // заставка убирается через 0,4 с после запуска
    await page.evaluate(err);
    await expect(page.locator('[role="alert"]')).toHaveCount(0); // приложение уже поднялось
    await page.evaluate(() => {
      const d = document.createElement('div');
      d.id = 'bootOverlay';
      document.body.appendChild(d);
    });
    await page.evaluate(err);
    await expect(page.locator('[role="alert"]')).toContainText('Что-то сломалось');
    expect(errors).toEqual([]);
  });

  test('у друзей: фоновые сбои не видны, плашка — без совета про копию', async ({ page, consoleErrors }) => {
    consoleErrors.allow('фоновая операция: TypeError: A network error occurred'); // сбой вызывает сам тест
    const { errors } = await openApp(page, { build: 'friends' });
    await page.evaluate(rejection);
    await expect(page.locator('[role="alert"]')).toHaveCount(0);
    await page.evaluate(() => showFatalErrorBanner('тест'));
    const banner = page.locator('[role="alert"]');
    await expect(banner).toContainText('Что-то сломалось');
    expect(await banner.innerText()).not.toMatch(/копи|Ещё|Claude/);
    await expectNoErrors(errors);
  });
});

test.describe('форма', () => {
  test('название города набрано целиком — «Сохранить» принимает его без подсказки', async ({ page }, info) => {
    const { errors } = await openApp(page, { entries: [], races: [] });
    if (isPhone(info)) await page.click('[data-mtab-btn="add"]');
    else await page.click('#stab-add');
    await page.locator('.type-btn[data-type="city"]').click();
    await page.fill('#citySearch', 'тбилиси');
    await page.locator('#saveBtn').click();
    await expect.poll(() => page.evaluate(() => allEntries.filter(e => e.type === 'city').map(e => e.name))).toEqual(['Тбилиси']);
    await expectNoErrors(errors);
  });

  test('«Не указано» у цели и компании: запись без значений, «Туризм · Один» не подставляется', async ({ page }, info) => {
    const { errors } = await openApp(page, { entries: [], races: [] });
    if (isPhone(info)) await page.click('[data-mtab-btn="add"]');
    else await page.click('#stab-add');
    const opts = id => page.locator(id + ' option').allTextContents();
    expect((await opts('#fieldPurpose'))[0]).toBe('Не указано');
    expect((await opts('#fieldCompany'))[0]).toBe('Не указано');
    await expect(page.locator('#fieldPurpose')).toHaveValue('');
    await expect(page.locator('#fieldCompany')).toHaveValue('');
    await page.locator('.type-btn[data-type="country"]').click();
    await page.fill('#countrySearch', 'Финл');
    await page.locator('#countrySuggest .suggest-item', { hasText: 'Финляндия' }).first().click();
    await page.locator('#saveBtn').click();
    await expect.poll(() => page.evaluate(() => allEntries.length)).toBe(1);
    const e = await page.evaluate(() => allEntries[0]);
    expect(e.purpose).toBeUndefined();
    expect(e.company).toBeUndefined();
    // после перезагрузки тоже пусто: старые умолчания не возвращаются
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
    const again = await page.evaluate(() => allEntries[0]);
    expect(again.purpose).toBeUndefined();
    expect(await page.evaluate(() => entryRowHtml(allEntries[0]))).not.toMatch(/Туризм|в одиночку/);
    await expectNoErrors(errors);
  });

  test('старые записи с явной целью и компанией читаются как раньше', async ({ page }) => {
    const entries = [{ ...sampleEntries()[0], purpose: 'tourism', company: 'alone' }, ...sampleEntries().slice(1)];
    const { errors } = await openApp(page, { entries });
    const id = entries[0].id;
    const e = await page.evaluate(i => allEntries.find(x => x.id === i), id);
    expect(e.purpose).toBe('tourism');
    expect(e.company).toBe('alone');
    await expectNoErrors(errors);
  });
});

test.describe('дом', () => {
  test('новая пустая карта: дома нет, статистика и карта не ломаются', async ({ page }) => {
    const { errors } = await openApp(page, { entries: [], races: [] });
    expect(await page.evaluate(() => HAS_HOME)).toBe(false);
    expect(await page.evaluate(() => HOME_COUNTRY_KEY)).toBeNull();
    await expect(page.locator('#homeCurrent')).toHaveText('Не указан');
    await expect(page.locator('.home-marker')).toHaveCount(0);
    await expect(page.locator('#mapWelcomeHome')).toHaveText('не указан');
    await page.evaluate(() => rebuildAll());
    await expectNoErrors(errors);
  });

  test('после первой записи спрашивают про дом; «Позже» — больше не спрашивают', async ({ page }, info) => {
    const { errors } = await openApp(page, { entries: [], races: [] });
    if (isPhone(info)) await page.click('[data-mtab-btn="add"]');
    else await page.click('#stab-add');
    await page.locator('.type-btn[data-type="city"]').click();
    await page.fill('#citySearch', 'Тбилиси');
    await page.locator('#saveBtn').click();
    const ask = page.locator('#homeAsk');
    await expect(ask).toBeVisible();
    await expect(ask).toContainText('Где ваш дом?');
    if (isPhone(info) && (await page.locator('#mnavCloseBtn').isVisible())) await page.click('#mnavCloseBtn'); // шторка формы закрывает карточку — она под ней
    await page.click('#homeAskLater');
    await expect(ask).toBeHidden();
    expect(await page.evaluate(() => HAS_HOME)).toBe(false);
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
    expect(await page.evaluate(() => HAS_HOME)).toBe(false); // Москва не возвращается
    await expect(page.locator('#homeAsk')).toBeHidden();
    await expectNoErrors(errors);
  });

  test('карта с записями и без настройки дома — дом по-прежнему Москва', async ({ page }) => {
    const { errors } = await openApp(page);
    expect(await page.evaluate(() => HAS_HOME)).toBe(true);
    expect(await page.evaluate(() => HOME_LOCATION.name)).toBe('Москва, Россия');
    await expectNoErrors(errors);
  });
});
