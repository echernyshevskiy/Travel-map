// v3.00: упрощение «Ещё» и «Фильтров».
// В фильтрах — только варианты, которые есть в данных; группа без выбора скрыта;
// сверху счётчик «Показано N из M», на телефоне внизу «Показать на карте».
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, sampleEntries } = require('./helpers');

// раскладку «Ещё» на телефоне с v3.11 проверяет tests/v311.spec.js (три группы по смыслу)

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
  await expect(page.locator('#filterCount')).toHaveText(new RegExp(`^Всего ${entries.length} отметок( \\(.+\\))?$`));
  await expect(page.locator('#resetFiltersBtn')).toBeHidden();

  // v3.11: группы, кроме года, свёрнуты — раскрываем месяц
  await page.locator('#sidebar .section-title', { hasText: 'Фильтр по месяцу' }).click();
  await page.locator('#monthChips .chip', { hasText: 'Май' }).click();
  const may = entries.filter(e => e.month === 5).length;
  await expect(page.locator('#filterCount')).toHaveText(new RegExp(`^Показано ${may} \\S+ из ${entries.length}( \\(.+\\))?$`));
  await page.locator('#resetFiltersBtn').click();
  await expect(page.locator('#resetFiltersBtn')).toBeHidden();
  await expect(page.locator('#filterCount')).toHaveText(new RegExp(`^Всего ${entries.length} отметок( \\(.+\\))?$`));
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
