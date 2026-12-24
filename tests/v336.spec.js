// v3.36: вторая половина мелочей повторного разбора (06.12).
// 1. «Подсказки» в «Ещё»: шесть карточек строятся при открытии; у друзей тот же пункт —
//    «Как смотреть эту карту» — возвращает приветствие.
// 2. Ссылка #trip=…: страница поездки пишет адрес в историю, по ссылке открывается
//    (в обеих версиях), «Назад» и «Вперёд» работают, неизвестное название — тихо карта.
// 3. Мини-карта поездки: контуры суши в своём слое, шкала по-русски.
// 4. Друзья: «Таблица отметок» в «Итогах» (группы «Данные» нет), вкладки панели 2 × 2,
//    в карточке места метки с подписями, а поездка — главная кнопка.
// 5. Квиз: «Начать» не уходит за край, набор помнится по режимам, после раунда — «Ещё раунд».
// 6. Телефон: при открытой клавиатуре в форме шапки шторки нет, и нажатие на
//    «Сохранить» не сдвигает форму.
const { test, expect } = require('@playwright/test');
const { openApp, sampleEntries, expectNoErrors } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const PHONE = { width: 412, height: 860 };
const BASE = 'https://travel-map.test/';
const TRIP = 'Кавказ 2023';

async function open(page, info, opts) {
  if (isPhone(info)) await page.setViewportSize(PHONE);
  return openApp(page, opts);
}
// пункты «Ещё»: на телефоне — вкладка «Ещё», на компьютере — шапка (меню или значок)
async function moreTab(page, info) {
  if (isPhone(info)) await page.click('[data-mtab-btn="more"]');
}
// новая загрузка страницы по адресу (не «обновить»): записи в localStorage остаются
async function gotoFresh(page, path) {
  await page.goto(BASE + path);
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
}
function entriesWithRoute() {
  return [
    ...sampleEntries().map(e =>
      e.id === 'ci_tb' ? { ...e, season: 'summer', company: 'friends' } : e.id === 'rt_gpx' ? { ...e, trip: TRIP, coordsEncoded: e.coordsEncoded } : e
    )
  ];
}

test('«Подсказки» в «Ещё»: шесть карточек, строятся при открытии', async ({ page }, info) => {
  const { errors } = await open(page, info);
  // до нажатия окно пустое — при запуске эта часть ничего не строит
  expect(await page.evaluate(() => document.getElementById('tipsBody').childElementCount)).toBe(0);
  await moreTab(page, info);
  await page.click('#openTipsBtn');
  await expect(page.locator('#tipsModal')).toBeVisible();
  await expect(page.locator('#tipsModal .tip-card')).toHaveCount(6);
  await expect(page.locator('#tipsModal .tip-card h3')).toHaveText(['Добавить место', 'Лента лет', 'Фильтры', 'Поездки', 'Паспорт', 'Резервная копия']);
  await page.click('#closeTipsModal');
  await expect(page.locator('#tipsModal')).toBeHidden();
  await expectNoErrors(errors);
});

test('друзья: «Как смотреть эту карту» возвращает приветствие; «Данные» и «Таблицы отметок» нет', async ({ page }, info) => {
  const { errors } = await open(page, info, { build: 'friends' });
  await expect(page.locator('#mapWelcome')).toBeVisible();
  await page.locator('#mapWelcome .map-welcome-close').click();
  await expect(page.locator('#mapWelcome')).toBeHidden();
  // группы и меню «Данные» нет; «Таблицу отметок» у друзей убрали (v3.55)
  await expect(page.locator('#dataMenuWrap, #moreGroupData, #openTableBtn')).toHaveCount(0);
  await moreTab(page, info);
  await expect(page.locator('#openTipsBtn')).toHaveAttribute('title', 'Как смотреть эту карту');
  await expect(page.locator('#openTipsBtn .theme-label')).toHaveText('Как смотреть эту карту');
  await page.click('#openTipsBtn');
  await expect(page.locator('#tipsModal')).toBeVisible();
  await expect(page.locator('#tipsModal h2')).toHaveText('Как смотреть эту карту');
  await expect(page.locator('#tipsModal .tip-card')).toHaveCount(6);
  expect(await page.locator('#tipsModal').innerText()).not.toMatch(/(^|[^а-яё])(вы|ваш[а-яё]*)(?![а-яё])/i);
  await page.click('.tips-welcome-btn');
  await expect(page.locator('#tipsModal')).toBeHidden();
  await expect(page.locator('#mapWelcome')).toBeVisible();
  await expect(page.locator('#mapWelcome .map-welcome-title')).toBeVisible();
  // после перезагрузки приветствие закрыто (запомнено), пункт по-прежнему его возвращает
  await gotoFresh(page, 'friends/?again');
  await expect(page.locator('#mapWelcome')).toBeHidden();
  await moreTab(page, info);
  await page.click('#openTipsBtn');
  await expect(page.locator('#tipsModal')).toBeVisible();
  await expectNoErrors(errors);
});

test('друзья на компьютере: вкладки панели — два ряда по два, не «3 + 1»', async ({ page }, info) => {
  test.skip(isPhone(info), 'вкладки панели — на компьютере');
  const { errors } = await open(page, info, { build: 'friends' });
  const boxes = await page.locator('#sideTabs [data-stab]:visible').evaluateAll(els => els.map(e => e.getBoundingClientRect()));
  expect(boxes.length).toBe(4);
  const rows = new Set(boxes.map(b => Math.round(b.top)));
  expect(rows.size).toBe(2);
  const widths = new Set(boxes.map(b => Math.round(b.width)));
  expect(widths.size).toBe(1);
  await expectNoErrors(errors);
});

test('друзья: в карточке места метки с подписями, поездка — главная кнопка', async ({ page }, info) => {
  const { errors } = await open(page, info, { build: 'friends' });
  // у друзей записи запечены в сборку — сезон и компанию задаём прямо в странице
  await page.evaluate(() => {
    const e = allEntries.find(x => x.id === 'ci_tb');
    e.season = 'summer';
    e.company = 'friends';
    focusEntry(e);
  });
  const popup = page.locator('.leaflet-popup .epop');
  await expect(popup).toContainText('Сезон: лето');
  await expect(popup).toContainText('Компания: с друзьями');
  await expect(popup.locator('.epop-trip')).toHaveCount(0);
  const main = popup.locator('.epop-primary[data-popup-act="trip"]');
  await expect(main).toBeVisible();
  await expect(main).toContainText('Поездка: ' + TRIP);
  await expect(popup.locator('[data-popup-act="edit"]')).toHaveCount(0);
  await main.click();
  await expect(page.locator('#tripPageModal')).toBeVisible();
  await expectNoErrors(errors);
});

test('страница поездки пишет #trip= в адрес; «Назад» и «Вперёд» работают', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await page.evaluate(name => openTripPage(name), TRIP);
  await expect(page.locator('#tripPageModal')).toBeVisible();
  expect(page.url()).toContain('#trip=' + encodeURIComponent(TRIP));
  await page.goBack();
  await expect(page.locator('#tripPageModal')).toBeHidden();
  expect(page.url()).not.toContain('#trip=');
  await page.goForward();
  await expect(page.locator('#tripPageModal')).toBeVisible();
  await expect(page.locator('#tripPageTitle')).toHaveText(TRIP);
  expect(page.url()).toContain('#trip=');
  // крестик — тоже «назад»: адрес чистый, окно закрыто
  await page.click('#closeTripPageModal');
  await expect(page.locator('#tripPageModal')).toBeHidden();
  await expect.poll(() => page.url()).not.toContain('#trip=');
  await expectNoErrors(errors);
});

for (const build of ['edit', 'friends']) {
  test(`ссылка #trip= открывает страницу поездки (${build === 'friends' ? 'друзья' : 'основная'})`, async ({ page }, info) => {
    const { errors } = await open(page, info, { build });
    const dir = build === 'friends' ? 'friends/' : '';
    await gotoFresh(page, dir + '?link#trip=' + encodeURIComponent(TRIP));
    await expect(page.locator('#tripPageModal')).toBeVisible();
    await expect(page.locator('#tripPageTitle')).toHaveText(TRIP);
    // обновление страницы окно не открывает (фильтр по поездке остаётся)
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
    await expect(page.locator('#tripPageModal')).toBeHidden();
    await expectNoErrors(errors);
  });
}

test('неизвестное название в #trip= — тихо открывается карта', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await gotoFresh(page, '?bad#trip=' + encodeURIComponent('Нет такой поездки'));
  await expect(page.locator('#tripPageModal')).toBeHidden();
  await expect(page.locator('#mapWelcome')).toBeHidden();
  expect(page.url()).not.toContain('#trip=');
  await expectNoErrors(errors);
});

test('мини-карта поездки: контуры суши в своём слое, шкала по-русски', async ({ page }, info) => {
  const { errors } = await open(page, info, { entries: entriesWithRoute() });
  await page.evaluate(name => openTripPage(name), TRIP);
  const holder = page.locator('#tripPageBody .tp-route-map.has-map').first();
  await expect(holder).toBeVisible();
  await expect(holder.locator('.leaflet-tpLand-pane path').first()).toBeAttached();
  const scale = await holder.locator('.leaflet-control-scale-line').allTextContents();
  expect(scale.length).toBeGreaterThan(0);
  scale.forEach(t => expect(t).not.toMatch(/\bkm\b|\d m$/));
  expect(scale.join(' ')).toMatch(/км|\d м/);
  await expectNoErrors(errors);
});

test('квиз: «Начать» на виду в низком окне, набор помнится по режимам, после раунда — «Ещё раунд»', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await page.setViewportSize({ width: 412, height: 520 });
  await page.evaluate(() => openQuiz());
  const start = page.locator('#quizStartBtn');
  await expect(start).toBeVisible();
  const inView = async () => {
    const b = await start.boundingBox();
    return b.y >= 0 && b.y + b.height <= 520;
  };
  expect(await inView()).toBe(true);
  // набор помнится для каждого режима отдельно
  await page.click('#quizOptsBtn'); // v3.55: формат и набор свёрнуты в строку
  await page.click('[data-qset="Азия"]');
  await page.click('[data-qmode="capital"]');
  await page.click('[data-qset="Африка"]');
  await page.click('[data-qmode="flag"]');
  await expect(page.locator('[data-qset="Азия"]')).toHaveAttribute('aria-pressed', 'true');
  await page.click('[data-qmode="capital"]');
  await expect(page.locator('[data-qset="Африка"]')).toHaveAttribute('aria-pressed', 'true');
  // закрыли и открыли снова — то же
  await page.click('#closeQuizModal');
  await page.evaluate(() => openQuiz());
  await expect(page.locator('[data-qset="Африка"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await inView()).toBe(true);
  // раунд закончился — «Ещё раунд»
  await page.click('#quizStartBtn');
  await page.evaluate(() => quizFinish());
  await expect(page.locator('#quizAgainBtn')).toHaveText('Ещё раунд');
  await expectNoErrors(errors);
});

test('тёмная тема: заливка стран тише светлой, порядок «реже → чаще» сохранён', async ({ page }, info) => {
  const { errors } = await open(page, info);
  const read = () =>
    page.evaluate(() => {
      countryVisitCounts.set('Georgia', 3);
      return [countryFillOnMap('Georgia'), countryFill(5, 0, document.documentElement.dataset.theme === 'dark')];
    });
  const [lightMid, lightTop] = await read();
  await page.evaluate(() => document.getElementById('themeToggleBtn').click());
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const [darkMid, darkTop] = await read();
  expect(darkMid).toBeLessThan(lightMid);
  expect(darkTop).toBeLessThan(lightTop);
  expect(darkTop).toBeGreaterThan(darkMid);
  await expectNoErrors(errors);
});

test('телефон: клавиатура в форме — шапки шторки нет; нажатие «Сохранить» не сдвигает форму', async ({ page }, info) => {
  test.skip(!isPhone(info), 'клавиатура — на телефоне');
  const { errors } = await open(page, info);
  await page.locator('[data-mtab-btn="add"]').click();
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 412, height: 520 });
  await page.locator('#citySearch').click();
  await expect(page.locator('#mnavBar')).toBeHidden();
  await expect(page.locator('#mnavSheetHead')).toBeHidden();
  const before = await page.locator('#saveBtn').boundingBox();
  // палец лёг на «Сохранить»: курсор ушёл из поля, но форма стоит на месте
  const x = before.x + before.width / 2;
  await page.mouse.move(x, before.y + before.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(150);
  const during = await page.locator('#saveBtn').boundingBox();
  expect(Math.abs(during.y - before.y)).toBeLessThan(2);
  await expect(page.locator('#mnavBar')).toBeHidden();
  // отвели палец и отпустили — всё возвращается
  await page.mouse.move(x, 5);
  await page.mouse.up();
  await expect(page.locator('#mnavBar')).toBeVisible();
  await expect(page.locator('#mnavSheetHead')).toBeVisible();
  await expectNoErrors(errors);
});
