// v3.55: меню «Ещё» у друзей и ровные ряды на телефоне; настройки квиза одной
// строкой и «На карте» в итогах. Все записи — выдуманные.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, sampleEntries, pickView } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const EXTRA = ['openCompareBtn', 'openCalendarBtn', 'openMilestonesBtn', 'openCollectionsBtn', 'openTravelerBtn', 'openRunningBtn'];
const shownItems = page =>
  page
    .locator('button.header-menu-item:visible')
    .evaluateAll(bs => bs.map(b => b.id))
    .then(ids => ids.sort());

// пять ошибок подряд без кликов: раунд доводится до конца, все ответы неверные
async function failRound(page) {
  await page.evaluate(() => {
    while (quizState && quizState.active) {
      const k = quizState.queue[quizState.i];
      const right = quizState.mode === 'author' ? k.answer : k;
      quizAnswer(quizState.options.findIndex(o => o !== right));
      quizNext(false);
    }
  });
}
// «Где это?» марафоном: один пропуск — и сразу итог
async function missOnMap(page, during) {
  await page.click('#quizOptsBtn');
  await page.click('[data-qformat="marathon"]');
  await page.click('#quizStartBtn');
  if (during) await during();
  // человек отвечает не в тот же кадр: даём карте доехать
  await page.waitForTimeout(500);
  await page.click('#quizMapSkip');
  await page.waitForTimeout(800);
  await page.click('#quizMapNext');
}
async function openQuizWith(page, mode) {
  await page.evaluate(() => openQuiz());
  if (mode) await page.click(`[data-qmode="${mode}"]`);
}
const summary = page => page.locator('#quizOptsBtn span').first();
const view = page => page.evaluate(() => [+map.getCenter().lat.toFixed(2), +map.getCenter().lng.toFixed(2), map.getZoom()]);

test.describe('меню «Ещё»', () => {
  test('телефон: в ряду двух столбцов линии на одной высоте', async ({ page }, info) => {
    test.skip(!isPhone(info), 'вкладка «Ещё» есть только на телефоне');
    for (const build of ['edit', 'friends']) {
      const { errors } = await openApp(page, { build });
      await page.click('[data-mtab-btn="more"]');
      if (build === 'friends') await page.click('#friendMoreBtn');
      const boxes = await page
        .locator('#moreActionsSlot button.header-menu-item:visible, #moreActionsSlot button.header-btn:visible')
        .evaluateAll(bs => bs.map(b => b.getBoundingClientRect()).map(r => ({ top: r.top, bottom: r.bottom })));
      for (const a of boxes)
        for (const b of boxes)
          if (a.top < b.bottom - 4 && b.top < a.bottom - 4) {
            expect(Math.abs(a.top - b.top), build).toBeLessThan(1);
            expect(Math.abs(a.bottom - b.bottom), build).toBeLessThan(1);
          }
      await expectNoErrors(errors);
    }
  });

  test('основная версия: состав меню прежний, «Показать всё» нет', async ({ page }) => {
    const { errors } = await openApp(page);
    await expect(page.locator('#friendMoreBtn')).toHaveCount(0);
    for (const id of [...EXTRA, 'openTableBtn', 'exportSnapshotBtn']) await expect(page.locator('#' + id)).toHaveCount(1);
    await expectNoErrors(errors);
  });

  test('друзья, телефон: пять пунктов сразу, остальные под «Показать всё»', async ({ page }, info) => {
    test.skip(!isPhone(info), 'раскладка телефона');
    const { errors } = await openApp(page, { build: 'friends' });
    await expect(page.locator('#openTableBtn, #exportSnapshotBtn')).toHaveCount(0);
    await page.click('[data-mtab-btn="more"]');
    const main = ['openGalleryBtn', 'openPassportBtn', 'openQuizBtn', 'openRecapBtn', 'openStatsBtn'];
    expect(await shownItems(page)).toEqual([...main, 'friendMoreBtn'].sort());
    await expect(page.locator('#themeToggleBtn')).toBeVisible();
    await expect(page.locator('#openTipsBtn')).toBeVisible();
    const btn = page.locator('#friendMoreBtn');
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    expect((await btn.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await btn.click();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await expect(btn).toBeFocused();
    expect(await shownItems(page)).toEqual([...main, ...EXTRA, 'friendMoreBtn'].sort());
    const y = async id => (await page.locator('#' + id).boundingBox()).y;
    for (const id of EXTRA) expect(await y(id)).toBeGreaterThan(await y('friendMoreBtn'));
    // открытое держится, пока открыта страница
    await page.click('[data-mtab-btn="map"]');
    await page.click('[data-mtab-btn="more"]');
    await expect(page.locator('#openCompareBtn')).toBeVisible();
    await expectNoErrors(errors);
  });

  test('друзья, компьютер: тот же состав в меню «Итоги»', async ({ page }, info) => {
    test.skip(isPhone(info), 'раскладка компьютера');
    const { errors } = await openApp(page, { build: 'friends' });
    await page.click('#openSummaryMenu');
    expect(await shownItems(page)).toEqual(['friendMoreBtn', 'openPassportBtn', 'openRecapBtn']);
    await page.click('#friendMoreBtn');
    await expect(page.locator('#summaryMenu')).toBeVisible(); // меню не закрылось
    await expect(page.locator('#friendMoreBtn')).toBeFocused();
    expect(await shownItems(page)).toEqual(['friendMoreBtn', 'openPassportBtn', 'openRecapBtn', ...EXTRA].sort());
    await page.click('#openMediaMenu');
    expect(await shownItems(page)).toEqual(['openGalleryBtn', 'openQuizBtn']);
    await expectNoErrors(errors);
  });
});

test.describe('квиз: настройки одной строкой', () => {
  test('строка называет то, что запустится, в том числе после смены режима', async ({ page }) => {
    const { errors } = await openApp(page);
    await openQuizWith(page);
    const btn = page.locator('#quizOptsBtn');
    await expect(summary(page)).toHaveText('10 вопросов · Весь мир');
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#quizOpts')).toBeHidden();
    await btn.click();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await expect(btn).toBeFocused();
    await page.click('[data-qset="Европа"]');
    await expect(page.locator('[data-qset="Европа"]')).toBeFocused();
    await expect(summary(page)).toHaveText(/вопрос.* · Европа$/);
    await page.click('[data-qformat="marathon"]');
    await expect(summary(page)).toHaveText('Марафон · Европа');
    await page.click('[data-qmode="ruregion"]');
    await expect(summary(page)).toHaveText('Марафон · Все регионы');
    await page.click('[data-qmode="flag"]');
    await expect(summary(page)).toHaveText('Марафон · Европа');
    await page.click('#quizStartBtn');
    expect(await page.evaluate(() => [quizState.format, quizState.set])).toEqual(['marathon', 'Европа']);
    await expectNoErrors(errors);
  });

  test('прежний набор опустел — в строке и в игре «Весь мир»', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('travel-map-quiz', JSON.stringify({ mode: 'flag', format: 'round', set: 'planned' })));
    const { errors } = await openApp(page, { entries: sampleEntries().filter(e => e.status !== 'wishlist') });
    await openQuizWith(page);
    await expect(summary(page)).toHaveText('10 вопросов · Весь мир');
    await page.click('#quizStartBtn');
    expect(await page.evaluate(() => quizState.set)).toBe('world');
    await expectNoErrors(errors);
  });

  test('вопросы про автора — в строке только формат', async ({ page }) => {
    const { errors } = await openApp(page, { build: 'friends' });
    await openQuizWith(page, 'author');
    await expect(summary(page)).not.toContainText('·');
    await page.click('#quizOptsBtn');
    await expect(page.locator('[data-qset]')).toHaveCount(0);
    await expectNoErrors(errors);
  });

  test('узкий телефон: строка настроек и «Начать» на виду, выбор не под кнопкой', async ({ page }, info) => {
    test.skip(!isPhone(info), 'раскладка телефона');
    const { errors } = await openApp(page);
    await page.setViewportSize({ width: 360, height: 640 });
    await openQuizWith(page);
    const onTop = sel =>
      page.locator(sel).evaluate(el => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      });
    expect(await onTop('#quizOptsBtn')).toBe(true);
    expect(await onTop('#quizStartBtn')).toBe(true);
    await page.click('#quizOptsBtn');
    await page.click('[data-qset="Африка"]');
    await page.locator('[data-qset="Африка"]').scrollIntoViewIfNeeded();
    expect(await onTop('[data-qset="Африка"]')).toBe(true);
    expect(await onTop('#quizStartBtn')).toBe(true);
    await expectNoErrors(errors);
  });
});

test.describe('квиз: «На карте» в итогах', () => {
  for (const build of ['edit', 'friends']) {
    test(`показать ошибку и вернуться — ${build}`, async ({ page }) => {
      const { errors } = await openApp(page, { build });
      await openQuizWith(page, 'flag');
      await page.click('#quizStartBtn');
      await failRound(page);
      const results = await page.locator('#quizBody').innerText();
      const buttons = page.locator('.quiz-onmap');
      expect(await buttons.count()).toBeGreaterThan(0);
      const before = await view(page);
      const first = buttons.first();
      expect((await first.boundingBox()).height).toBeGreaterThanOrEqual(44);
      await first.click();
      await expect(page.locator('#quizModal')).toBeHidden();
      await expect(page.locator('#quizMapPanel')).toBeVisible();
      await expect(page.locator('#quizLookBack')).toBeFocused();
      await expect(page.locator('#map path.quiz-mark').first()).toBeAttached();
      // кнопкой
      await page.click('#quizLookBack');
      await expect(page.locator('#quizModal')).toBeVisible();
      await expect(first).toBeFocused();
      expect(await page.locator('#quizBody').innerText()).toBe(results);
      await expect(page.locator('#map path.quiz-mark')).toHaveCount(0);
      await expect.poll(() => view(page)).toEqual(before);
      // клавишей Esc
      await first.click();
      await page.keyboard.press('Escape');
      await expect(page.locator('#quizModal')).toBeVisible();
      // системным «Назад»
      await first.click();
      await page.goBack();
      await expect(page.locator('#quizModal')).toBeVisible();
      await expect(page.locator('#quizMapPanel')).toBeHidden();
      // и ещё один «Назад» закрывает сами итоги, не уводя со страницы
      await page.goBack();
      await expect(page.locator('#quizModal')).toBeHidden();
      await expectNoErrors(errors);
    });
  }

  test('кнопка «Квиз» возвращает к итогам, «Закрыть квиз» — закрывает', async ({ page }) => {
    const { errors } = await openApp(page);
    await openQuizWith(page, 'flag');
    await page.click('#quizStartBtn');
    await failRound(page);
    await page.locator('.quiz-onmap').first().click();
    await page.evaluate(() => openQuiz());
    await expect(page.locator('.quiz-mistakes')).toBeVisible();
    await page.locator('.quiz-onmap').first().click();
    await page.click('#quizLookClose');
    await expect(page.locator('#quizMapPanel')).toBeHidden();
    await expect(page.locator('#quizModal')).toBeHidden();
    expect(await page.evaluate(() => quizState)).toBeNull();
    await expectNoErrors(errors);
  });

  test('вопросы про автора: место из вопроса', async ({ page }) => {
    const { errors } = await openApp(page, { build: 'friends' });
    await openQuizWith(page, 'author');
    await page.click('#quizStartBtn');
    await failRound(page);
    await page.locator('.quiz-onmap').first().click();
    await expect(page.locator('#map path.quiz-mark').first()).toBeAttached();
    await expect(page.locator('#quizMapPanel .quiz-q')).not.toBeEmpty();
    await expectNoErrors(errors);
  });

  for (const mode of ['map', 'ruregion']) {
    test(`после «${mode}» подложка, вид и слои на месте`, async ({ page }) => {
      const { errors } = await openApp(page);
      await page.evaluate(() => map.setView([48, 12], 5, { animate: false }));
      const before = await view(page);
      await openQuizWith(page, mode);
      await missOnMap(page);
      await expect(page.locator('#quizModal')).toBeVisible();
      await expect.poll(() => view(page)).toEqual(before);
      await page.locator('.quiz-onmap').first().click();
      await expect(page.locator('#map path.quiz-mark').first()).toBeAttached();
      await expect(page.locator('#map')).not.toHaveClass(/quiz-clean/);
      await expect(page.locator('#map path.quiz-base')).toHaveCount(0);
      await page.click('#quizLookBack');
      await expect.poll(() => view(page)).toEqual(before);
      expect(await page.evaluate(() => basemapMode)).toBe('plain');
      await expectNoErrors(errors);
    });
  }

  test('игра и «На карте» с глобуса возвращают глобус', async ({ page }) => {
    const { errors } = await openApp(page);
    await pickView(page, 'globe');
    await expect(page.locator('body')).toHaveClass(/globe-mode/);
    await openQuizWith(page, 'map');
    await missOnMap(page, () => expect(page.locator('body')).not.toHaveClass(/globe-mode/));
    await expect(page.locator('body')).toHaveClass(/globe-mode/);
    await page.locator('.quiz-onmap').first().click();
    await expect(page.locator('body')).not.toHaveClass(/globe-mode/);
    await page.click('#quizLookBack');
    await expect(page.locator('body')).toHaveClass(/globe-mode/);
    await expectNoErrors(errors);
  });
});
