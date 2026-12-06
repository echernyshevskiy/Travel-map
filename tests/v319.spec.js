// v3.19: навигация и «Поездки».
// 1. У поездок свой вход: вкладка на телефоне (у друзей — на месте «Добавить»)
//    и вкладка панели на компьютере; внутри — карточки от новых к старым,
//    поиск по названию, нажатие открывает страницу поездки, на ней — история
//    и «Показать на карте».
// 2. Выбранная поездка видна на карте ярлыком «Поездка: … · N мест · ✕»,
//    ссылка #trip= держится в адресе, пока поездка выбрана.
// 3. Поиск при открытой клавиатуре (412 × 520): свои записи первыми, мировой
//    справочник — свёрнутым пунктом; список закрывается касанием мимо и прокруткой.
// 4. Ловушка нуля: выбранное видно ярлыками с ✕, при 0 найденных — плашка со
//    сбросом; сетка годов не сдвигается при первом выборе.
// 5. Плашка первого захода у друзей и название поездки в карточке города ведут
//    в «Поездки».
const { test, expect } = require('@playwright/test');
const { openApp, sampleEntries, expectNoErrors } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const PHONE = { width: 412, height: 860 };
const TRIP = 'Кавказ 2023';

// ещё десять поездок разных лет — чтобы был поиск и порядок «от новых к старым»
function manyTrips() {
  const extra = [];
  for (let i = 0; i < 10; i++) {
    extra.push({
      id: 'mt' + i,
      type: 'city',
      name: 'Город ' + i,
      year: 2010 + i,
      month: 6,
      lat: 50 + i * 0.3,
      lng: 30 + i * 0.5,
      countryKey: 'Ukraine',
      color: '#3F5240',
      status: 'visited',
      photos: [],
      notes: '',
      purpose: 'tourism',
      trip: 'Поездка ' + (2010 + i)
    });
  }
  return [...sampleEntries(), ...extra];
}
async function open(page, info, opts) {
  if (isPhone(info)) await page.setViewportSize(PHONE);
  return openApp(page, opts);
}
async function showTrips(page, info) {
  await page.click(isPhone(info) ? '[data-mtab-btn="trips"]' : '#stab-trips');
  await expect(page.locator('#tripsView .trip-tile').first()).toBeVisible();
}
async function showFilters(page, info) {
  await page.click(isPhone(info) ? '[data-mtab-btn="filters"]' : '#stab-filters');
  await page.waitForTimeout(300);
}
// группа «Поездки» в фильтрах свёрнута по умолчанию (v3.11)
async function openTripGroup(page) {
  const title = page
    .locator('#tripChips')
    .locator('xpath=ancestor::div[contains(concat(" ", @class, " "), " section ")][1]')
    .locator(':scope > .section-title');
  if (await title.evaluate(t => t.classList.contains('collapsed'))) await title.click();
}
const box = async loc => {
  const b = await loc.boundingBox();
  return b ? { w: Math.round(b.width), h: Math.round(b.height), y: Math.round(b.y), bottom: Math.round(b.y + b.height) } : null;
};

test('вход «Поездки»: вкладка на телефоне и компьютере, карточки от новых к старым, поиск', async ({ page }, info) => {
  const { errors } = await open(page, info, { entries: manyTrips() });
  const entry = page.locator(isPhone(info) ? '[data-mtab-btn="trips"]' : '#stab-trips');
  await expect(entry).toBeVisible();
  await expect(entry).toContainText('Поездки');
  const b = await box(entry);
  expect(b.h).toBeGreaterThanOrEqual(isPhone(info) ? 44 : 40);
  // список строится только при открытии
  expect(await page.locator('#tripsView .trip-tile').count()).toBe(0);
  await showTrips(page, info);
  const names = await page.locator('#tripsView .trip-tile-name').allTextContents();
  expect(names.length).toBe(11);
  expect(names.slice(0, 2)).toEqual([TRIP, 'Поездка 2019']);
  expect(names[names.length - 1]).toBe('Поездка 2010');
  // годы, места и страны на карточке
  await expect(page.locator('.trip-tile', { hasText: TRIP }).locator('.trip-tile-meta')).toContainText('2023');
  await expect(page.locator('.trip-tile', { hasText: TRIP }).locator('.trip-tile-meta')).toContainText('1 страна');
  // поездок больше восьми — есть поиск по названию
  await page.fill('#tripsSearch', 'кавк');
  await expect(page.locator('#tripsView li:not([hidden]) .trip-tile')).toHaveCount(1);
  await expect(page.locator('#tripsView li:not([hidden]) .trip-tile-name')).toHaveText(TRIP);
  await page.fill('#tripsSearch', 'нет такой');
  await expect(page.locator('.trips-none')).toBeVisible();
  await page.fill('#tripsSearch', '');
  await expect(page.locator('#tripsView li:not([hidden])')).toHaveCount(11);
  // карточки — кнопки не ниже 44 px, с названием
  for (const s of await page.locator('.trip-tile').evaluateAll(bs => bs.map(x => x.getBoundingClientRect().height))) expect(s).toBeGreaterThanOrEqual(44);
  await expectNoErrors(errors);
});

test('«Поездки» строятся заново, только когда изменились данные', async ({ page }, info) => {
  const { errors } = await open(page, info, { entries: manyTrips() });
  await showTrips(page, info);
  const first = await page.evaluate(() => {
    const el = document.querySelector('#tripsView .trip-tile');
    renderTripsView();
    return el === document.querySelector('#tripsView .trip-tile');
  });
  expect(first, 'повторное открытие берёт готовый список').toBe(true);
  await page.evaluate(async () => {
    allEntries.push({ id: 'new1', type: 'city', name: 'Новый', year: 2030, lat: 10, lng: 10, status: 'visited', photos: [], trip: 'Самая новая' });
    rebuildAll();
    renderTripsView();
  });
  await expect(page.locator('#tripsView .trip-tile-name').first()).toHaveText('Самая новая');
  await expectNoErrors(errors);
});

test('версия для друзей: «Поездки» на месте «Добавить»', async ({ page }, info) => {
  const { errors } = await open(page, info, { build: 'friends' });
  if (isPhone(info)) {
    const tabs = await page.locator('#mnavBar .mnav-btn').evaluateAll(bs => bs.filter(b => b.getClientRects().length).map(b => b.textContent.trim()));
    expect(tabs).toEqual(['Карта', 'Список', 'Фильтры', 'Поездки', 'Ещё']);
  } else {
    await expect(page.locator('#stab-add')).toBeHidden();
    await expect(page.locator('#stab-trips')).toBeVisible();
  }
  await page.click(isPhone(info) ? '[data-mtab-btn="trips"]' : '#stab-trips');
  await expect(page.locator('#tripsView .trip-tile').first()).toBeVisible();
  await expect(page.locator('#tripsView')).not.toContainText('Впишите');
  await expectNoErrors(errors);
});

test('карточка поездки открывает страницу; на ней история и «Показать на карте» → ярлык на карте', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await showTrips(page, info);
  await page.locator('.trip-tile', { hasText: TRIP }).click();
  await expect(page.locator('#tripPageModal')).toBeVisible();
  await expect(page.locator('#tripPageTitle')).toHaveText(TRIP);
  // история — кнопкой на странице
  await page.locator('[data-tp-story]').click();
  await expect(page.locator('#storyModal')).toBeVisible();
  await page.click('#closeStoryModal');
  await expect(page.locator('#storyModal')).toBeHidden();
  await page.locator('.trip-tile', { hasText: TRIP }).click();
  await page.locator('[data-tp-show]').click();
  await expect(page.locator('#tripPageModal')).toBeHidden();
  const label = page.locator('#mapFilterBar .mf-trip');
  await expect(label).toBeVisible();
  await expect(label).toContainText('Поездка:');
  await expect(label).toContainText(TRIP);
  await expect(label).toContainText('2 места');
  await expect(page).toHaveURL(/#trip=/);
  // ярлык стоит над лентой лет и не наезжает на неё
  const lb = await box(label);
  const tl = await page.locator('#timelineBar').boundingBox();
  if (tl && tl.height) expect(lb.bottom).toBeLessThanOrEqual(Math.round(tl.y) + 1);
  // нажатие на название — страница поездки
  await page.locator('.mf-trip-open').click();
  await expect(page.locator('#tripPageModal')).toBeVisible();
  await page.click('#closeTripPageModal');
  await expect(page.locator('#tripPageModal')).toBeHidden();
  await expect(page).toHaveURL(/#trip=/);
  // ✕ снимает фильтр, ярлык и ссылку
  await page.locator('.mf-x').click();
  await expect(page.locator('#mapFilterBar')).toBeHidden();
  await page.waitForTimeout(200);
  expect(page.url()).not.toContain('#trip=');
  await expectNoErrors(errors);
});

test('ссылка #trip= остаётся в адресе после закрытия шторки и по ней открывается ярлык', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await showFilters(page, info);
  await openTripGroup(page);
  await page.locator('#tripChips .chip', { hasText: TRIP }).click();
  await expect(page).toHaveURL(/#trip=/);
  if (isPhone(info)) {
    await page.click('#mnavCloseBtn');
    await expect(page.locator('body')).not.toHaveClass(/mtab-open/);
  } else await page.click('#stab-list');
  await page.waitForTimeout(600);
  await expect(page).toHaveURL(/#trip=/);
  await expect(page.locator('#mapFilterBar .mf-trip')).toContainText(TRIP);
  // окно поверх (страница поездки) открыли и закрыли — ссылка на месте
  await page.locator('.mf-trip-open').click();
  await page.click('#closeTripPageModal');
  await page.waitForTimeout(600);
  await expect(page).toHaveURL(/#trip=/);
  // по ссылке после перезагрузки — тот же ярлык
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await expect(page.locator('#mapFilterBar .mf-trip')).toContainText(TRIP);
  await expectNoErrors(errors);
});

test('поиск при открытой клавиатуре (412 × 520): свои записи первыми, справочник свёрнут', async ({ page }, info) => {
  test.skip(!isPhone(info), 'клавиатура — на телефоне');
  const entries = sampleEntries();
  ['Калуга', 'Кострома', 'Каргополь', 'Кемь', 'Кизляр', 'Кандалакша'].forEach((name, i) =>
    entries.push({
      id: 'k' + i,
      type: 'city',
      name,
      year: 2015 + i,
      lat: 55 + i,
      lng: 35 + i,
      countryKey: 'Russia',
      status: 'visited',
      photos: [],
      purpose: 'tourism',
      color: '#3F5240'
    })
  );
  const { errors } = await open(page, info, { entries });
  await page.click('[data-mtab-btn="list"]');
  await page.waitForTimeout(300);
  // клавиатура уменьшает окно при той же ширине — раскладка остаётся телефонной
  await page.setViewportSize({ width: 412, height: 520 });
  await page.waitForTimeout(200);
  await page.locator('#globalSearch').click();
  await page.locator('#globalSearch').pressSequentially('ка', { delay: 30 });
  const sug = page.locator('#worldSuggest');
  await expect(sug).toBeVisible();
  await expect(sug.locator('.ws-own').first()).toBeVisible();
  // своих — от трёх до пяти, справочник — одной строкой
  const own = await sug.locator('.ws-own').count();
  expect(own).toBeGreaterThanOrEqual(3);
  expect(own).toBeLessThanOrEqual(5);
  await expect(sug.locator('.ws-world')).toHaveText(/Найти новое место/);
  await expect(sug).not.toContainText('Страны');
  // поле, свои записи и «Найти новое место…» видны над клавиатурой; нижние
  // вкладки, пока она открыта, спрятаны (v3.23) — граница по краю окна
  await expect(page.locator('#mnavBar')).toBeHidden();
  const barTop = 520;
  for (const loc of [page.locator('#globalSearch'), sug.locator('.ws-own').first(), sug.locator('.ws-own').nth(2), sug.locator('.ws-world')]) {
    const b = await box(loc);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.bottom).toBeLessThanOrEqual(Math.round(barTop) + 1);
  }
  // справочник раскрывается по нажатию, поле не теряет курсор
  await sug.locator('.ws-world').click();
  await expect(sug).toContainText('Города');
  await expect(page.locator('#globalSearch')).toBeFocused();
  // своя запись — переход к ней на карте
  await page.locator('#globalSearch').fill('');
  await page.locator('#globalSearch').pressSequentially('кемь', { delay: 30 });
  await expect(sug.locator('.ws-own')).toHaveCount(1);
  await sug.locator('.ws-own').click();
  await expect(page.locator('body')).not.toHaveClass(/mtab-open/);
  await expect(page.locator('.leaflet-popup')).toContainText('Кемь');
  await expectNoErrors(errors);
});

test('список подсказок закрывается касанием мимо и прокруткой панели', async ({ page }, info) => {
  const { errors } = await open(page, info);
  if (isPhone(info)) await page.click('[data-mtab-btn="list"]');
  await page.locator('#globalSearch').click();
  await page.locator('#globalSearch').pressSequentially('каз', { delay: 30 });
  const sug = page.locator('#worldSuggest');
  await expect(sug).toBeVisible();
  // касание мимо (по списку записей) — закрыт; фокус в поле не помогает ему остаться
  await page.locator('#globalSearch').focus();
  await page.evaluate(() => {
    const t = document.getElementById('entryList');
    t.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  });
  await expect(sug).toBeHidden();
  // прокрутка панели — закрыт
  await page.locator('#globalSearch').fill('');
  await page.locator('#globalSearch').pressSequentially('каз', { delay: 30 });
  await expect(sug).toBeVisible();
  await page.evaluate(() => document.getElementById('entryList').dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 120 })));
  await expect(sug).toBeHidden();
  await expectNoErrors(errors);
});

test('ловушка нуля: ярлыки выбранного с ✕, плашка «Ничего не показано» и сброс', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await showFilters(page, info);
  await page.locator('#yearChips .chip', { hasText: '2019' }).click();
  await openTripGroup(page);
  await page.locator('#tripChips .chip', { hasText: TRIP }).click();
  await expect(page.locator('#filterCount')).toContainText('Показано 0');
  // строка выбранного в «Фильтрах» прилипает: видна и после прокрутки к поездкам
  await expect(page.locator('#filterActiveRow')).toContainText('2019');
  await expect(page.locator('#filterActiveRow')).toContainText(TRIP);
  await expect(page.locator('#filterActiveRow')).toBeInViewport();
  await expect(page.locator('#filterCount')).toBeInViewport();
  if (isPhone(info)) await page.click('#mnavCloseBtn');
  const plate = page.locator('#mapFilterBar .mf-empty');
  await expect(plate).toBeVisible();
  await expect(plate).toContainText('Ничего не показано');
  await expect(plate).toContainText('2019');
  // ✕ у года снимает только год — поездка остаётся, записи снова видны. Год на карте
  // называет лента лет (v3.30: «Фильтр: 2019 ✕»); свёрнута — ярлык над ней, как раньше
  const onRibbon = page.locator('#timelineFilterBtn');
  if (await onRibbon.isVisible()) await onRibbon.click();
  else await page.locator('#mapFilterBar .mf-chip', { hasText: '2019' }).click();
  await expect(plate).toBeHidden();
  await expect(page.locator('#mapFilterBar .mf-trip')).toContainText(TRIP);
  // снова ноль — «Сбросить» снимает всё
  await page.evaluate(() => {
    activeYears.add(2019);
    buildYearChips();
    applyFilters();
  });
  await expect(plate).toBeVisible();
  await page.locator('#mapFilterBar .mf-reset').click();
  await expect(page.locator('#mapFilterBar')).toBeHidden();
  await expect(page.locator('#filterCount')).toContainText('Всего');
  await page.waitForTimeout(200);
  expect(page.url()).not.toContain('#trip=');
  await expectNoErrors(errors);
});

test('сетка годов не сдвигается при первом выборе', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await showFilters(page, info);
  const chip = page.locator('#yearChips .chip', { hasText: '2021' });
  const before = (await chip.boundingBox()).y;
  await chip.click();
  await expect(page.locator('#resetFiltersBtn')).toBeVisible();
  const after = (await page.locator('#yearChips .chip', { hasText: '2021' }).boundingBox()).y;
  expect(Math.abs(after - before), `сдвиг ${after - before} px`).toBeLessThanOrEqual(1);
  // «Сбросить все» — не меньше 44 px
  expect((await box(page.locator('#resetFiltersBtn'))).h).toBeGreaterThanOrEqual(44);
  await page.click('#resetFiltersBtn');
  await expect(page.locator('#resetFiltersBtn')).toBeHidden();
  const back = (await page.locator('#yearChips .chip', { hasText: '2021' }).boundingBox()).y;
  expect(Math.abs(back - before)).toBeLessThanOrEqual(1);
  await expectNoErrors(errors);
});

test('новые кнопки: не меньше 44 px, с названием и видимым фокусом', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await page.evaluate(t => {
    activeTrips.add(t);
    activeYears.add(2019);
    activeMonths.add(1); // ярлык над лентой — у месяца: год с v3.30 называет сама лента
    buildFilterChips();
    applyFilters();
  }, TRIP);
  for (const sel of ['.mf-trip-open', '.mf-x', '#mapFilterBar .mf-chip', '.mf-reset']) {
    const loc = page.locator(sel).first();
    await expect(loc, sel).toBeVisible();
    const b = await box(loc);
    expect(b.h, sel).toBeGreaterThanOrEqual(44);
    expect(b.w, sel).toBeGreaterThanOrEqual(44);
    const name = await loc.evaluate(e => (e.getAttribute('aria-label') || e.textContent).trim());
    expect(name.length, sel).toBeGreaterThan(1);
  }
  await page.locator('.mf-x').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const outline = await page.locator('.mf-x').evaluate(e => getComputedStyle(e).outlineStyle + ' ' + getComputedStyle(e).outlineWidth);
  expect(outline).toContain('solid');
  // плитка поездки — видимый фокус
  await page.locator('.mf-reset').click();
  await showTrips(page, info);
  await page.locator('.trip-tile').first().focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  expect(
    await page
      .locator('.trip-tile')
      .first()
      .evaluate(e => getComputedStyle(e).outlineStyle)
  ).toBe('solid');
  await expectNoErrors(errors);
});

test('название поездки в карточке города ведёт на страницу поездки поверх «Поездок»', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await page.evaluate(() => focusEntry(allEntries.find(e => e.id === 'ci_tb')));
  const btn = page.locator('.leaflet-popup .epop-trip');
  await expect(btn).toBeVisible();
  await btn.click();
  await expect(page.locator('#tripPageModal')).toBeVisible();
  await expect(page.locator('#tripPageTitle')).toHaveText(TRIP);
  await page.click('#closeTripPageModal');
  await expect(page.locator('#tripsView .trip-tile.current')).toContainText(TRIP);
  if (isPhone(info)) await expect(page.locator('body')).toHaveClass(/mtab-trips/);
  else await expect(page.locator('#stab-trips')).toHaveAttribute('aria-selected', 'true');
  await expectNoErrors(errors);
});

test('друзья: «Поездки» в плашке первого захода ведут в просмотр поездок', async ({ page }, info) => {
  const { errors } = await open(page, info, { build: 'friends' });
  await page.locator('#mapWelcomeTrips').click();
  await expect(page.locator('#tripsView .trip-tile').first()).toBeVisible();
  await expect(page.locator('#tripsView .trip-tile').first()).toBeInViewport();
  if (isPhone(info)) await expect(page.locator('body')).toHaveClass(/mtab-trips/);
  else await expect(page.locator('#stab-trips')).toHaveAttribute('aria-selected', 'true');
  await expectNoErrors(errors);
});

test('тёмная тема: ярлык и карточки поездок читаются', async ({ page }, info) => {
  const { errors } = await open(page, info, { theme: 'dark' });
  await page.evaluate(t => {
    activeTrips.add(t);
    buildFilterChips();
    applyFilters();
  }, TRIP);
  const colors = await page.locator('.mf-trip-open').evaluate(e => [getComputedStyle(e).color, getComputedStyle(e.closest('.mf-trip')).backgroundColor]);
  expect(colors[0]).not.toBe(colors[1]);
  await expectNoErrors(errors);
});
