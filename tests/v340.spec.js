// v3.40: доступность и счёт.
//  — подсказки места и поиска слышны экранному диктору (combobox/listbox, сколько нашлось);
//  — «Проверка данных»: «страны по годам» — одной группой, а не 143 замечаниями; кнопки над списками;
//  — «городов» больше, чем своих отметок, — подписано, сколько из них только остановки маршрутов;
//  — телефон: лента лет одной строкой, плашки не выше пятой части карты;
//  — вкладка панели называется «Настройки», а не второе «Данные».
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, sampleEntries, encodePolyline } = require('./helpers');
const { largeData } = require('./fixtures/large-data');

const isPhone = info => info.project.name === 'phone';

async function openTab(page, info, tab) {
  if (isPhone(info)) await page.click(`[data-mtab-btn="${tab}"]`);
  else await page.click(`#stab-${tab}`);
}

// поле-combobox: раскрытие, роли строк, объявление числа, выбор стрелкой
async function checkCombobox(page, inputSel, boxSel, query) {
  const input = page.locator(inputSel);
  const box = page.locator(boxSel);
  const status = page.locator('#suggestStatus');
  await expect(input).toHaveAttribute('role', 'combobox');
  await expect(input).toHaveAttribute('aria-autocomplete', 'list');
  await expect(input).toHaveAttribute('aria-controls', boxSel.slice(1));
  await expect(input).toHaveAttribute('aria-expanded', 'false');
  await expect(box).toHaveAttribute('role', 'listbox');
  await expect(status).toHaveAttribute('aria-live', 'polite');

  await input.fill(query);
  await expect(input).toHaveAttribute('aria-expanded', 'true');
  const options = box.getByRole('option');
  await expect(options.first()).toBeVisible();
  const found = await box.locator('[role="option"]:not(.suggest-online, .ws-world, .ws-all)').count();
  expect(found).toBeGreaterThan(0);
  await expect(status).toHaveText(`Найдено: ${found}`);

  await input.press('ArrowDown');
  const active = box.locator('[role="option"][aria-selected="true"]');
  await expect(active).toHaveCount(1);
  await expect(input).toHaveAttribute('aria-activedescendant', await active.getAttribute('id'));

  await input.press('Escape');
  await expect(input).toHaveAttribute('aria-expanded', 'false');
  await expect(input).not.toHaveAttribute('aria-activedescendant', /./);
}

test.describe('подсказки для экранного диктора', () => {
  test('поле города: роли, раскрытие, «Найдено: N», Enter выбирает', async ({ page }, info) => {
    const { errors } = await openApp(page);
    await openTab(page, info, 'add');
    await page.click('.type-btn[data-type="city"]');
    await checkCombobox(page, '#citySearch', '#citySuggest', 'Тби');
    await page.fill('#citySearch', 'Лисса');
    await expect(page.locator('#citySearch')).toHaveAttribute('aria-expanded', 'true');
    await page.press('#citySearch', 'ArrowDown');
    await page.press('#citySearch', 'Enter');
    await expect(page.locator('#citySelectedTag')).toContainText('Лиссабон');
    await expect(page.locator('#citySearch')).toHaveAttribute('aria-expanded', 'false');
    await expectNoErrors(errors);
  });

  test('«Ничего не найдено» и «Ищу…» произносятся', async ({ page }, info) => {
    const { errors } = await openApp(page);
    let release;
    const wait = new Promise(r => (release = r));
    await page.route(/nominatim/, async route => {
      await wait;
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await openTab(page, info, 'add');
    await page.click('.type-btn[data-type="city"]');
    await page.fill('#citySearch', 'Ъъъщщ');
    await expect(page.locator('#suggestStatus')).toHaveText('Ничего не найдено');
    await page.click('#citySuggest .suggest-online');
    await expect(page.locator('#suggestStatus')).toHaveText('Ищу…');
    release();
    await expect(page.locator('#suggestStatus')).toHaveText('Ничего не найдено');
    await expectNoErrors(errors);
  });

  test('поле страны и поиск по карте', async ({ page }, info) => {
    const { errors } = await openApp(page);
    await openTab(page, info, 'add');
    await page.click('.type-btn[data-type="country"]');
    await checkCombobox(page, '#countrySearch', '#countrySuggest', 'Гер');
    await openTab(page, info, 'list');
    await checkCombobox(page, '#globalSearch', '#worldSuggest', 'Лиссаб');
    await expectNoErrors(errors);
  });

  test('поиск в версии для друзей', async ({ page }, info) => {
    const { errors } = await openApp(page, { build: 'friends' });
    // v3.51: у друзей в подсказке только свои записи; пока отфильтрованный список на виду, строк в ней нет
    if (isPhone(info)) await page.click('[data-mtab-btn="list"]');
    await page.fill('#globalSearch', 'Казань');
    await expect(page.locator('#worldSuggest .ws-head')).toHaveText('Записи на карте: 1 — в списке ниже');
    await expect(page.locator('#worldSuggest [role="option"]')).toHaveCount(0);
    await expectNoErrors(errors);
  });
});

test.describe('проверка данных', () => {
  test('страны по годам — одной группой сверху, значок без «99+», кнопки над списками', async ({ page }) => {
    const { errors } = await openApp(page, { ...largeData(encodePolyline), home: true });
    const badge = page.locator('#openDiagnosticsBtn .diag-badge');
    await expect(badge).toBeAttached();
    await expect(badge).not.toContainText('99+');
    await page.evaluate(() => document.getElementById('openDiagnosticsBtn').click());
    const group = page.locator('#diagnosticsBody > .diag-section').first();
    await expect(group).toHaveAttribute('id', 'diagCountryYears');
    const n = await page.evaluate(() => computeDiagnostics().missingCountryYears.length);
    expect(n).toBeGreaterThan(99);
    await expect(group.locator('.diag-section-title')).toHaveText(new RegExp(`^Страны по годам: ${n} отмет\\S+ можно добавить по вашим городам$`));
    await expect(group.locator('#addAllCountriesBtn')).toHaveText(`Отметить все (${n})`);
    await expect(group.locator('.diag-row').first()).toBeHidden();
    await group.locator('summary').click();
    await expect(group.locator('.diag-row').first()).toBeVisible();
    // в значке — только замечания, без этой группы
    const counted = await page.evaluate(() => diagKeysOf(computeDiagnostics()).length);
    expect(counted).toBeLessThan(n);
    // «разом» — над строками своего раздела
    const above = await page.evaluate(() =>
      [...document.querySelectorAll('#diagnosticsBody .diag-bulk')].map(b => {
        const list = b.parentElement.querySelector('.diag-list');
        return !!(b.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING);
      })
    );
    expect(above.length).toBeGreaterThanOrEqual(2);
    expect(above.every(Boolean)).toBe(true);
    await expect(page.locator('#fixAllCountriesBtn')).toBeVisible();
    await expectNoErrors(errors);
  });
});

test('счёт городов сходится и подписан: фильтры, сводка, статистика, паспорт', async ({ page }) => {
  // свои отметки городов: Тбилиси, Казань, Сочи и два Парижа; только остановки — Москва, Тверь, Петербург
  const { errors } = await openApp(page, { entries: sampleEntries() });
  const note = 'из них 3 — только остановки маршрутов';
  await expect(page.locator('#filterCount')).toContainText(`8 городов, ${note})`);
  await expect(page.locator('#mapGlanceCompact')).toContainText('8городов');
  await expect(page.locator('#statCitiesF')).toHaveText('8');
  await expect(page.locator('#statCitiesNote')).toHaveText(note);
  await page.evaluate(() => document.getElementById('openPassportBtn').click());
  await page.click('#ppNext');
  await expect(page.locator('#passportBook .pp-bio-field', { hasText: 'Городов посещено' })).toContainText(note);
  await expectNoErrors(errors);
});

test.describe('телефон: карта видна', () => {
  test.beforeEach(({}, info) => test.skip(!isPhone(info), 'только телефонная раскладка'));

  // доля высоты карты от верха самой высокой плашки до низа карты
  const share = page =>
    page.evaluate(() => {
      const map = document.getElementById('map').getBoundingClientRect();
      const tops = ['mapGlance', 'legend', 'timelineBar']
        .map(id => document.getElementById(id))
        .filter(el => el && el.getClientRects().length)
        .map(el => el.getBoundingClientRect().top);
      return (map.bottom - Math.min(...tops)) / map.height;
    });

  for (const [width, height] of [
    [390, 844],
    [360, 740]
  ]) {
    test(`плашки не выше пятой части карты — ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const { errors } = await openApp(page, { ...largeData(encodePolyline), home: true });
      await expect(page.locator('#timelinePlayBtn')).toBeVisible();
      await expect(page.locator('#timelineYearLabel')).toBeVisible();
      await expect(page.locator('#timelineSlider')).toBeHidden();
      await expect.poll(() => share(page)).toBeLessThanOrEqual(0.2);
      await expectNoErrors(errors);
    });
  }

  test('«Годы» раскрывает ленту, выбор запоминается; с клавиатурой — снова строка', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { errors } = await openApp(page);
    const btn = page.locator('#timelineRowBtn');
    const slider = page.locator('#timelineSlider');
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    expect((await btn.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await btn.click();
    await expect(slider).toBeVisible();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
    await expect(slider).toBeVisible();
    // открылась клавиатура — окно уменьшилось
    await page.setViewportSize({ width: 390, height: 520 });
    await expect(slider).toBeHidden();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(slider).toBeVisible();
    await btn.click();
    await expect(slider).toBeHidden();
    await expectNoErrors(errors);
  });
});

test('вкладка панели — «Настройки», меню шапки — «Данные»', async ({ page }, info) => {
  test.skip(isPhone(info), 'вкладки панели — на компьютере');
  const { errors } = await openApp(page);
  await expect(page.locator('#stab-data')).toHaveText('Настройки');
  await expect(page.locator('#openDataMenu')).toContainText('Данные');
  await expectNoErrors(errors);
});
