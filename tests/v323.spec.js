// v3.23: телефон — экран и клавиатура (повторный разбор 05.12).
// 1. Маленький телефон при загрузке получал компьютерную раскладку: нижние
//    вкладки включались только при высоте от 601 px, а iPhone с панелями Safari
//    ~550 px. Теперь телефон стоя — всегда телефон; боком — как раньше.
// 2. Версия для друзей: «Легенда» лежала поверх плашки первого экрана.
// 3. Клавиатура: вкладки 58 px и закреплённые кнопки съедали форму, подсказки
//    города уходили под «Сохранить» и вкладки.
// 4. Кнопки и поля формы на телефоне — от 44 px; на компьютере форма прежняя.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const onlyPhone = info => test.skip(info.project.name !== 'phone', 'проверка для телефона');

const rect = (page, sel) =>
  page.evaluate(s => {
    const e = document.querySelector(s);
    if (!e || !e.getClientRects().length) return null;
    const r = e.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, width: r.width };
  }, sel);
const overlap = (a, b) => !!a && !!b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

for (const [w, h] of [
  [375, 560],
  [412, 520]
]) {
  for (const build of ['edit', 'friends']) {
    test(`загрузка на ${w}×${h} (${build === 'friends' ? 'друзья' : 'основная'}): телефонная раскладка с вкладками`, async ({ page }, info) => {
      onlyPhone(info);
      await page.setViewportSize({ width: w, height: h });
      const { errors } = await openApp(page, { build });
      await expect(page.locator('body')).toHaveClass(/\bmnav\b/);
      await expect(page.locator('#mnavBar')).toBeVisible();
      // кнопки шапки — во вкладке «Ещё», а не обрезаны справа
      expect(await page.evaluate(() => !!document.querySelector('#moreActionsSlot .header-actions'))).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
      // «Контуры» и другие кнопки карты не налезают друг на друга
      const boxes = await page.evaluate(() =>
        [...document.querySelectorAll('.map-controls .topo-toggle-btn, .leaflet-control-zoom, #resetViewBtn')]
          .filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
          .map(e => {
            const r = e.getBoundingClientRect();
            return { id: e.id || e.className, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
          })
      );
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i], boxes[j]), `${boxes[i].id} и ${boxes[j].id}`).toBe(false);
      await expectNoErrors(errors);
    });
  }
}

test('маленький телефон: клавиатура не переключает раскладку, поворот — переключает', async ({ page }, info) => {
  onlyPhone(info);
  await page.setViewportSize({ width: 375, height: 560 });
  const { errors } = await openApp(page);
  await page.locator('[data-mtab-btn="add"]').click();
  await page.locator('#citySearch').click();
  // клавиатура: окно ниже, чем шире — раскладка та же, форма открыта
  await page.setViewportSize({ width: 375, height: 300 });
  await page.waitForTimeout(150);
  await expect(page.locator('body')).toHaveClass(/\bmnav\b/);
  await expect(page.locator('body')).toHaveClass(/mtab-add/);
  await expect(page.locator('#citySearch')).toBeFocused();
  // боком (другая ширина, низкий экран) — своя раскладка без нижних вкладок
  await page.setViewportSize({ width: 740, height: 360 });
  await page.waitForTimeout(150);
  await expect(page.locator('body')).not.toHaveClass(/\bmnav\b/);
  await expect(page.locator('#mnavBar')).toBeHidden();
  await expectNoErrors(errors);
});

for (const [w, h] of [
  [412, 860],
  [375, 560]
]) {
  test(`друзья ${w}×${h}: «Легенда» не лежит на плашке первого экрана`, async ({ page }, info) => {
    onlyPhone(info);
    await page.setViewportSize({ width: w, height: h });
    const { errors } = await openApp(page, { build: 'friends' });
    await page.waitForTimeout(300);
    const plate = await rect(page, '#mapWelcome');
    expect(plate).not.toBeNull();
    expect(overlap(plate, await rect(page, '#legend'))).toBe(false);
    // и не на ленте лет
    expect(overlap(plate, await rect(page, '#timelineBar'))).toBe(false);
    // закрыли плашку — легенда вернулась
    await page.locator('.map-welcome-close').click();
    await expect(page.locator('#legend')).toBeVisible();
    await expectNoErrors(errors);
  });
}

test('пустая карта: «Легенда» не задевает плашку первого запуска', async ({ page }, info) => {
  onlyPhone(info);
  const { errors } = await openApp(page, { entries: [], races: [] });
  const plate = await rect(page, '#mapWelcome');
  expect(plate).not.toBeNull();
  expect(overlap(plate, await rect(page, '#legend'))).toBe(false);
  await page.locator('#mapWelcomeClose').click();
  await expect(page.locator('#legend')).toBeVisible();
  await expectNoErrors(errors);
});

// загрузка на обычной высоте, потом «клавиатура» — окно 520 px
async function openWithKeyboard(page, tab) {
  await page.setViewportSize({ width: 412, height: 860 });
  const res = await openApp(page);
  await page.locator(`[data-mtab-btn="${tab}"]`).click();
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 412, height: 520 });
  await page.waitForTimeout(150);
  return res;
}

// подсказки целиком над закреплёнными кнопками; «Искать в сети» видна
async function expectSuggestAboveFooter(page) {
  await expect(page.locator('#citySuggest .suggest-online')).toBeVisible();
  const box = await rect(page, '#citySuggest');
  const foot = await rect(page, '#formActions');
  expect(box).not.toBeNull();
  expect(box.bottom).toBeLessThanOrEqual(foot.top + 1);
  const online = await rect(page, '#citySuggest .suggest-online');
  expect(online).not.toBeNull();
  expect(online.top).toBeGreaterThanOrEqual(box.top);
  expect(online.bottom).toBeLessThanOrEqual(box.bottom + 1);
  // видно не меньше четырёх строк городов
  const visible = await page.evaluate(() => {
    const b = document.getElementById('citySuggest').getBoundingClientRect();
    return [...document.querySelectorAll('#citySuggest .suggest-item:not(.suggest-online)')].filter(i => i.getBoundingClientRect().bottom <= b.bottom - 44 + 1)
      .length;
  });
  expect(visible).toBeGreaterThanOrEqual(4);
}

test('клавиатура в «Добавить»: вкладки спрятаны, подсказки не уходят под «Сохранить»', async ({ page }, info) => {
  onlyPhone(info);
  const { errors } = await openWithKeyboard(page, 'add');
  await page.locator('#citySearch').click();
  await expect(page.locator('#mnavBar')).toBeHidden();
  // шторка — до низа окна
  expect(Math.round((await rect(page, '#sidebar')).bottom)).toBe(520);
  await page.locator('#citySearch').pressSequentially('Сан');
  await expectSuggestAboveFooter(page);
  // поле — у верха шторки, под её шапкой
  const field = await rect(page, '#citySearch');
  // шапки шторки при клавиатуре нет (v3.36) — поле у верха самой шторки
  await expect(page.locator('#mnavSheetHead')).toBeHidden();
  const sheet = await rect(page, '#sidebar');
  expect(field.top).toBeGreaterThanOrEqual(sheet.top);
  expect(field.top).toBeLessThan(sheet.top + 60);
  // поле ниже по форме тоже поднимается к верху
  await page.keyboard.press('Escape'); // закрыть подсказки
  await expect(page.locator('#citySuggest')).toBeHidden();
  await page.locator('#fieldYear').click();
  await page.waitForTimeout(100);
  const year = await rect(page, '#fieldYear');
  expect(year.top).toBeLessThan(sheet.top + 160); // дальше форма не прокручивается; без строки-итога под «Подробнее» (v3.39) форма короче
  await expect(page.locator('#mnavBar')).toBeHidden();
  // курсор ушёл из поля — вкладки вернулись
  await page.evaluate(() => document.activeElement.blur()); // шапки с названием при клавиатуре нет (v3.36)
  await expect(page.locator('#mnavBar')).toBeVisible();
  await expectNoErrors(errors);
});

test('клавиатура в правке: то же самое; клавиатуру убрали — вкладки вернулись', async ({ page }, info) => {
  onlyPhone(info);
  await page.setViewportSize({ width: 412, height: 860 });
  const { errors } = await openApp(page);
  await page.evaluate(() => {
    mnavShow('add');
    startEdit(allEntries.find(e => e.type === 'city'));
  });
  await expect(page.locator('#cancelEditBtn')).toBeVisible();
  await page.setViewportSize({ width: 412, height: 520 });
  // в правке в поле — место записи (v3.26): чтобы искать другое, отметку сбрасывают
  await page.locator('#citySelectedTag .selected-tag button').click();
  await page.locator('#citySearch').click();
  await expect(page.locator('#mnavBar')).toBeHidden();
  await page.locator('#citySearch').pressSequentially('Мос');
  await expectSuggestAboveFooter(page);
  // «Назад» на Android убирает клавиатуру, курсор остаётся в поле — вкладки видны
  await page.setViewportSize({ width: 412, height: 860 });
  await expect(page.locator('#mnavBar')).toBeVisible();
  await expect(page.locator('#citySearch')).toBeFocused();
  await expectNoErrors(errors);
});

test('клавиатура в поиске «Списка»: вкладки спрятаны, подсказки до края окна', async ({ page }, info) => {
  onlyPhone(info);
  const { errors } = await openWithKeyboard(page, 'list');
  await page.locator('#globalSearch').click();
  await expect(page.locator('#mnavBar')).toBeHidden();
  await page.locator('#globalSearch').pressSequentially('Тб');
  await expect(page.locator('#worldSuggest')).toBeVisible();
  const box = await rect(page, '#worldSuggest');
  expect(box.bottom).toBeLessThanOrEqual(520);
  await expect(page.locator('#worldSuggest .ws-world')).toBeVisible(); // список на виду — своих строк нет (v3.35)
  // шторка закрылась — вкладки на месте
  await page.locator('#mnavCloseBtn').click();
  await expect(page.locator('#mnavBar')).toBeVisible();
  await expectNoErrors(errors);
});

const TARGETS = ['#typeToggle .type-btn', '#statusToggle .type-btn', '#saveBtn', '#citySearch', '#fieldYear', '#fieldMonth', '#formMoreSummaryEdit'];

test('телефон: кнопки и поля формы, списка и подсказок — от 44 px', async ({ page }, info) => {
  onlyPhone(info);
  const { errors } = await openApp(page);
  await page.locator('[data-mtab-btn="add"]').click();
  await page.waitForTimeout(300);
  // строка-итог под «Подробнее» есть, только когда что-то выбрано (v3.39)
  await page.evaluate(() => {
    document.getElementById('fieldPurpose').value = 'sport';
    document.getElementById('addEntrySection').dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.locator('#citySearch').pressSequentially('Сан');
  await expect(page.locator('#citySuggest .suggest-item').first()).toBeVisible();
  const heights = sel =>
    page.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect().height), sel);
  for (const sel of [...TARGETS, '#citySuggest .suggest-item']) {
    const hs = await heights(sel);
    expect(hs.length, sel).toBeGreaterThan(0);
    for (const v of hs) expect(v, sel).toBeGreaterThanOrEqual(44);
  }
  // «изменить» по-прежнему выглядит ссылкой в строке, а касание по её краю попадает в неё
  await page.evaluate(() => document.getElementById('formMoreSummaryEdit').scrollIntoView({ block: 'center' }));
  const edit = await rect(page, '#formMoreSummaryEdit');
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y).id, { x: edit.left + edit.width / 2, y: edit.top + 3 });
  expect(hit).toBe('formMoreSummaryEdit');
  await page.evaluate(() => startEdit(allEntries.find(e => e.type === 'city')));
  for (const v of await heights('#cancelEditBtn')) expect(v).toBeGreaterThanOrEqual(44);
  await page.evaluate(() => mnavShow('list'));
  for (const sel of ['#listSwitch button', '#globalSearch']) for (const v of await heights(sel)) expect(v, sel).toBeGreaterThanOrEqual(44);
  await expectNoErrors(errors);
});

test('компьютер: форма прежняя, плотная', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'проверка для компьютера');
  const { errors } = await openApp(page);
  await page.evaluate(() => mnavShow('add'));
  const h = await rect(page, '#typeToggle .type-btn');
  expect(h.height).toBeLessThan(40);
  expect((await rect(page, '#citySearch')).height).toBeLessThan(40);
  await expectNoErrors(errors);
});
