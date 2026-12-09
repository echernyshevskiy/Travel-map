// v3.11: упрощение — «Ещё» оглавлением из трёх групп, в фильтрах раскрыт только
// год (выбранное видно в заголовке свёрнутой группы), пустая карта на компьютере
// без нулей и пустых кнопок в шапке.
const { test, expect } = require('@playwright/test');
const { openApp, sampleEntries, expectNoErrors } = require('./helpers');
// настоящее замечание (дубль): «страны по годам» в числе на значке с v3.40 не считаются
const withDuplicate = list => list.concat({ ...list.find(e => e.id === 'ci_kz'), id: 'ci_kz2' });

test('«Ещё»: три группы по смыслу, настройки свёрнуты', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'вкладка «Ещё» есть только на телефоне');
  const { errors } = await openApp(page, { entries: withDuplicate(sampleEntries()) });
  await page.click('[data-mtab-btn="more"]');
  await expect(page.locator('#moreActionsSlot .more-group-title:visible')).toHaveText(['Итоги', 'Фото и игры', 'Данные', 'Оформление']); // v3.31: + тема
  await page.waitForFunction(() => document.getAnimations().length === 0);
  const tops = await page.evaluate(() =>
    Object.fromEntries([...document.querySelectorAll('#moreActionsSlot [id]')].map(el => [el.id, el.getBoundingClientRect().top]))
  );
  const between = (ids, from, to) => {
    for (const id of ids) {
      expect(tops[id], id).toBeGreaterThan(tops[from]);
      expect(tops[id], id).toBeLessThan(tops[to]);
    }
  };
  between(['openStatsBtn', 'openPassportBtn', 'openRecapBtn', 'openCalendarBtn', 'openMilestonesBtn', 'openTravelerBtn'], 'moreGroupSummary', 'moreGroupMedia');
  between(['openGalleryBtn', 'openDiaryBtn', 'exportSnapshotBtn', 'openQuizBtn'], 'moreGroupMedia', 'moreGroupData');
  between(['openPhotoImportBtn', 'openTableBtn', 'openDiagnosticsBtn', 'openChangelogBtn'], 'moreGroupData', 'moreGroupLook');
  between(['themeToggleBtn'], 'moreGroupLook', 'moreDataToggle');
  // все пункты одного веса: ни один не залит
  const fills = await page
    .locator('#moreActionsSlot .header-btn:visible, #moreActionsSlot .header-menu-item:visible')
    .evaluateAll(els => [...new Set(els.map(el => getComputedStyle(el).backgroundColor))]);
  expect(fills).toEqual(['rgba(0, 0, 0, 0)']);
  // проверка данных — на виду со своим счётчиком, поэтому точка у «Настроек» не горит
  await expect(page.locator('#openDiagnosticsBtn .diag-badge')).toBeVisible();
  await expect(page.locator('#moreDataDot')).toBeHidden();
  const toggle = page.locator('#moreDataToggle');
  await expect(toggle).toHaveText(/^Настройки/);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  for (const sel of ['#syncSection', '#homeSection', '#offlineMapSection']) await expect(page.locator(sel)).toBeHidden();
  await toggle.click();
  for (const sel of ['#syncSection', '#homeSection', '#offlineMapSection']) await expect(page.locator(sel)).toBeVisible();
  await expectNoErrors(errors);
});

test('фильтры: раскрыт только год, выбранное — в заголовке свёрнутой группы', async ({ page }, info) => {
  const { errors } = await openApp(page);
  if (info.project.name === 'phone') await page.click('[data-mtab-btn="filters"]');
  else await page.click('#stab-filters');
  const title = text => page.locator('#sidebar .section-title', { hasText: text });
  await expect(page.locator('#yearChips')).toBeVisible();
  await expect(page.locator('#monthChips')).toBeHidden();
  await expect(page.locator('#statusChips')).toBeHidden();
  await expect(title('Фильтр по месяцу')).toHaveAttribute('aria-expanded', 'false');
  // слои карты — не фильтр, остаются открытыми
  await expect(page.locator('[data-layer="city"]')).toBeVisible();

  await title('Фильтр по месяцу').click();
  await page.locator('#monthChips .chip', { hasText: 'Май' }).click();
  await page.locator('#monthChips .chip', { hasText: 'Июль' }).click();
  await page.locator('#monthChips .chip', { hasText: 'Апрель' }).click();
  await title('Фильтр по месяцу').click();
  await expect(page.locator('#monthChips')).toBeHidden();
  await expect(title('Фильтр по месяцу').locator('.filter-picked')).toHaveText(' · Апрель, Май +1');

  // после сброса приписка уходит
  await page.click('#resetFiltersBtn');
  await expect(title('Фильтр по месяцу').locator('.filter-picked')).toHaveCount(0);

  // раскрытие запоминается
  await title('Статус').click();
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  if (info.project.name === 'phone') await page.click('[data-mtab-btn="filters"]');
  else await page.click('#stab-filters');
  await expect(page.locator('#statusChips')).toBeVisible();
  await expect(page.locator('#monthChips')).toBeHidden();
  await expectNoErrors(errors);
});

test('пустая карта на компьютере: без нулей и пустых кнопок, подсказка ведёт к форме', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'шапка с кнопками — на компьютере');
  const { errors } = await openApp(page, { entries: [], races: [] });
  for (const sel of ['#openTableBtn', '#openGalleryBtn', '#openQuizBtn', '#openDiagnosticsBtn']) await expect(page.locator(sel)).toBeHidden();
  // v3.32: «Импорт» — пункт меню «Данные ▾»
  for (const sel of ['#openSummaryMenu', '#openDataMenu']) await expect(page.locator(sel)).toBeVisible();
  await page.click('#openDataMenu');
  await expect(page.locator('#openPhotoImportBtn')).toBeVisible();
  await page.keyboard.press('Escape');
  // форма добавления уже открыта слева — вместо второй кнопки строка со стрелкой
  await expect(page.locator('#mapWelcome')).toBeVisible();
  await expect(page.locator('#mapWelcomeHint')).toBeVisible();
  await expect(page.locator('#mapWelcomeAdd')).toBeHidden();
  // на другой вкладке формы не видно — кнопка возвращается
  await page.click('#stab-list');
  await expect(page.locator('#mapWelcomeAdd')).toBeVisible();
  await expect(page.locator('#mapWelcomeHint')).toBeHidden();
  await expectNoErrors(errors);
});

test('с отметками шапка компьютера — как раньше', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'шапка с кнопками — на компьютере');
  const { errors } = await openApp(page);
  // v3.32: пункты — в меню «Фото и игры ▾» и «Данные ▾»
  await page.click('#openMediaMenu');
  for (const sel of ['#openGalleryBtn', '#openQuizBtn']) await expect(page.locator(sel)).toBeVisible();
  await page.click('#openDataMenu');
  for (const sel of ['#openTableBtn', '#openDiagnosticsBtn']) await expect(page.locator(sel)).toBeVisible();
  await expectNoErrors(errors);
});
