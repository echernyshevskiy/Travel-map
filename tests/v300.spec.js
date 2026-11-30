// v3.00: упрощение «Ещё» и «Фильтров».
// «Ещё» на телефоне — три ступени: частое сверху, «Итоги», свёрнутые «Данные и настройки».
// В фильтрах — только варианты, которые есть в данных; группа без выбора скрыта;
// сверху счётчик «Показано N из M», на телефоне внизу «Показать на карте».
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, sampleEntries } = require('./helpers');

const top = (page, sel) => page.locator(sel).evaluate(el => el.getBoundingClientRect().top);

test('«Ещё»: частое сверху, данные и настройки свёрнуты и раскрываются', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'вкладка «Ещё» есть только на телефоне');
  const { errors } = await openApp(page);
  await page.click('[data-mtab-btn="more"]');
  await expect(page.locator('#moreActionsSlot .more-group-title:visible')).toHaveText(['Итоги']);
  // шторка выезжает с анимацией — ждём, пока встанет, и меряем всё одним снимком
  await page.waitForFunction(() => document.getAnimations().length === 0);
  const tops = await page.evaluate(() =>
    Object.fromEntries([...document.querySelectorAll('#moreActionsSlot [id]')].map(el => [el.id, el.getBoundingClientRect().top]))
  );
  for (const id of ['openPassportBtn', 'openRecapBtn', 'openQuizBtn', 'openGalleryBtn', 'openPhotoImportBtn', 'openTableBtn'])
    expect(tops[id], id).toBeLessThan(tops.moreGroupSummary);
  for (const id of ['openCalendarBtn', 'openCollectionsBtn', 'exportSnapshotBtn']) {
    expect(tops[id], id).toBeGreaterThan(tops.moreGroupSummary);
    expect(tops[id], id).toBeLessThan(tops.moreDataToggle);
  }
  const toggle = page.locator('#moreDataToggle');
  // свёрнуто: обслуживание не видно, но точка подсказывает, что внутри есть замечания проверки
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  for (const sel of ['#openDiagnosticsBtn', '#openChangelogBtn', '#syncSection', '#homeSection', '#offlineMapSection'])
    await expect(page.locator(sel)).toBeHidden();
  await expect(page.locator('#openDiagnosticsBtn .diag-badge')).toHaveCount(1);
  await expect(page.locator('#moreDataDot')).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  for (const sel of ['#openDiagnosticsBtn', '#openChangelogBtn', '#syncSection', '#homeSection', '#offlineMapSection'])
    await expect(page.locator(sel)).toBeVisible();
  // раскрытие запоминается
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await page.click('[data-mtab-btn="more"]');
  await expect(page.locator('#syncSection')).toBeVisible();
  await expectNoErrors(errors);
});

test('на компьютере вкладка «Данные» показывает всё, как раньше', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'боковые вкладки — на компьютере');
  const { errors } = await openApp(page);
  await page.click('#stab-data');
  for (const sel of ['#syncSection', '#homeSection', '#offlineMapSection']) await expect(page.locator(sel)).toBeVisible();
  await expect(page.locator('#moreDataToggle')).toBeHidden();
  await expectNoErrors(errors);
});

test('фильтры: только варианты из данных, пустые группы скрыты, счётчик и сброс', async ({ page }, info) => {
  const { errors } = await openApp(page);
  const entries = sampleEntries();
  if (info.project.name === 'phone') await page.click('[data-mtab-btn="filters"]');
  else await page.click('#stab-filters');
  // у примеров одна цель и нет компании, сообщества и сезона — выбирать не из чего
  for (const id of ['purposeChips', 'companyChips', 'communityChips', 'seasonChips']) await expect(page.locator('#' + id)).toBeHidden();
  const months = new Set(entries.map(e => e.month).filter(Boolean));
  await expect(page.locator('#monthChips .chip')).toHaveCount(months.size + 1);
  await expect(page.locator('#monthChips .chip', { hasText: 'Январь' })).toHaveCount(0);
  await expect(page.locator('#filterCount')).toHaveText(`Всего ${entries.length} отметок`);
  await expect(page.locator('#resetFiltersBtn')).toBeHidden();

  await page.locator('#monthChips .chip', { hasText: 'Май' }).click();
  const may = entries.filter(e => e.month === 5).length;
  await expect(page.locator('#filterCount')).toHaveText(new RegExp(`^Показано ${may} \\S+ из ${entries.length}$`));
  await page.locator('#resetFiltersBtn').click();
  await expect(page.locator('#resetFiltersBtn')).toBeHidden();
  await expect(page.locator('#filterCount')).toHaveText(`Всего ${entries.length} отметок`);
  await expectNoErrors(errors);
});

test('фильтры: один год и ни одной поездки — групп года и поездок нет', async ({ page }, info) => {
  const entries = sampleEntries()
    .filter(e => e.year === 2023)
    .map(e => ({ ...e, trip: undefined }));
  const { errors } = await openApp(page, { entries });
  if (info.project.name === 'phone') await page.click('[data-mtab-btn="filters"]');
  else await page.click('#stab-filters');
  await expect(page.locator('#yearChips')).toBeHidden();
  await expect(page.locator('#tripChips')).toBeHidden();
  // «Показывать» (слои) остаётся всегда
  await expect(page.locator('[data-layer="city"]')).toBeVisible();
  await expectNoErrors(errors);
});

test('«Показать на карте»: на телефоне закрывает шторку, на компьютере кнопки нет', async ({ page }, info) => {
  const { errors } = await openApp(page);
  if (info.project.name === 'phone') {
    await page.click('[data-mtab-btn="filters"]');
    const btn = page.locator('#filterApplyBtn');
    await expect(btn).toBeInViewport();
    await btn.click();
    await expect(page.locator('body')).not.toHaveClass(/mtab-open/);
  } else {
    await page.click('#stab-filters');
    await expect(page.locator('#filterApplyBtn')).toBeHidden();
  }
  await expectNoErrors(errors);
});
