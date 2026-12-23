// v3.47, вторая правка по разбору 22.12: возврат после правки и из «Истории», один
// порядок остановок, переход к городу без прыжка на улицу, «Список» после
// «Статистики» и «Переслать» у друзей
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, sampleEntries } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const city = (id, name, lat, lng, extra = {}) => ({
  id,
  type: 'city',
  name,
  lat,
  lng,
  year: 2023,
  countryKey: 'Russia',
  color: '#3F5240',
  photos: [],
  purpose: 'tourism',
  status: 'visited',
  ...extra
});
// много городов — чтобы список прокручивался
const many = () => Array.from({ length: 40 }, (_, i) => city('m' + i, 'Город ' + String(i).padStart(2, '0'), 50 + i * 0.3, 30 + i * 0.7));

// ---------- возврат после правки ----------
const showList = (page, info) => page.evaluate(phone => (phone ? mnavShow('list') : sideTabShow('list')), isPhone(info));
const currentTab = (page, info) => page.evaluate(phone => (phone ? mnavTab : sideTabCurrent()), isPhone(info));
// на телефоне прокручивается панель, на компьютере — сам список в ней
const scrollTop = page => page.evaluate(() => Math.round(document.getElementById('sidebar').scrollTop + document.getElementById('entryList').scrollTop));

// место строки внутри панели: сама панель на телефоне выезжает и может ещё двигаться
const place = row => row.evaluate(el => Math.round(el.getBoundingClientRect().top - document.getElementById('sidebar').getBoundingClientRect().top));

async function editFromList(page, info) {
  await showList(page, info);
  const row = page.locator('#entryList .entry-row[data-entry-id="m30"]');
  await row.scrollIntoViewIfNeeded();
  // высоты строк браузер уточняет по мере прокрутки — ждём, пока строка встанет
  let at = null;
  await expect
    .poll(async () => {
      const was = at;
      await page.waitForTimeout(300);
      at = await place(row);
      return at === was;
    })
    .toBe(true);
  const before = await scrollTop(page);
  // нажатие без подводки: Playwright иначе сам прокрутил бы список к кнопке
  await row.locator('[data-act="edit"]').evaluate(el => el.click());
  await expect.poll(() => page.evaluate(() => editingId)).toBe('m30');
  return { row, before, at };
}

for (const [how, button] of [
  ['«Сохранить изменения»', '#saveBtn'],
  ['«Отмена»', '#cancelEditBtn']
]) {
  test(`правка из списка, ${how}: снова список на том же месте`, async ({ page }, info) => {
    const { errors } = await openApp(page, { entries: many() });
    const { row, before, at } = await editFromList(page, info);
    expect(before).toBeGreaterThan(0);
    await page.locator(button).click();
    await expect.poll(() => currentTab(page, info)).toBe('list');
    await expect(row).toBeInViewport();
    // строка на том же месте панели
    await expect.poll(async () => Math.abs((await place(row)) - at)).toBeLessThanOrEqual(2);
    await expectNoErrors(errors);
  });
}

test('правка из карточки на карте: после «Отмена» карточка снова открыта', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: [city('one', 'Тверь', 56.86, 35.9)] });
  await showList(page, info);
  await page.evaluate(() => focusEntry(allEntries[0]));
  await page.locator('.leaflet-popup [data-popup-act="edit"]').click();
  await page.locator('#cancelEditBtn').click();
  await expect(page.locator('.leaflet-popup')).toContainText('Тверь');
  if (isPhone(info)) expect(await currentTab(page, info)).toBe('map');
  await expectNoErrors(errors);
});

test('правка из таблицы: после сохранения таблица снова открыта', async ({ page }) => {
  const { errors } = await openApp(page, { entries: many() });
  await page.evaluate(() => document.getElementById('openTableBtn').click());
  const edit = page.locator('#entriesTableBody [data-row-id="m30"] [data-act="edit"]');
  await edit.click();
  await page.locator('#saveBtn').click();
  await expect(page.locator('#tableModal')).toBeVisible();
  await expect(edit).toBeInViewport();
  await expectNoErrors(errors);
});

test('ушли на другую вкладку сами — после этого никуда не возвращает', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: many() });
  await editFromList(page, info);
  await page.evaluate(phone => (phone ? mnavShow('filters') : sideTabShow('filters')), isPhone(info));
  await expect.poll(() => page.evaluate(() => editingId)).toBe(null);
  expect(await currentTab(page, info)).toBe('filters');
  await expectNoErrors(errors);
});

// ---------- «История» закрывается туда, откуда открыта ----------
const TRIP = 'Кавказ 2023';
const tripData = () => Array.from({ length: 12 }, (_, i) => city('s' + i, 'Стоянка ' + i, 41 + i * 0.2, 43 + i * 0.3, { trip: TRIP, tripOrder: i + 1 }));

for (const [how, close] of [
  ['крестик', page => page.locator('#closeStoryModal').click()],
  ['Esc', page => page.keyboard.press('Escape')],
  ['«Назад»', page => page.goBack()]
]) {
  test(`«История» со страницы поездки, ${how}: та же страница и прокрутка`, async ({ page }) => {
    const { errors } = await openApp(page, { entries: tripData() });
    await page.evaluate(name => openTripPage(name), TRIP);
    const box = page.locator('#tripPageModal .table-wrap');
    await box.evaluate(el => (el.scrollTop = 120));
    // вызов нажатия без подводки к кнопке — иначе Playwright сам прокрутит страницу
    await page.evaluate(() => document.querySelector('[data-tp-story]').click());
    await expect(page.locator('#storyModal')).toBeVisible();
    await close(page);
    await expect(page.locator('#storyModal')).toBeHidden();
    await expect(page.locator('#tripPageModal')).toBeVisible();
    expect(await box.evaluate(el => el.scrollTop)).toBe(120);
    await expect.poll(() => page.evaluate(() => decodeURIComponent(location.hash))).toBe('#trip=' + TRIP);
    // и страницу закрыть по-прежнему можно: «Назад» убирает и её, и адрес
    await page.goBack();
    await expect(page.locator('#tripPageModal')).toBeHidden();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('');
    await expectNoErrors(errors);
  });
}

test('«История», открытая не со страницы поездки, страницу не открывает', async ({ page }) => {
  const { errors } = await openApp(page, { entries: tripData() });
  await page.evaluate(name => openTripStory(name), TRIP);
  await page.locator('#closeStoryModal').click();
  await expect(page.locator('#storyModal')).toBeHidden();
  await expect(page.locator('#tripPageModal')).toBeHidden();
  await expectNoErrors(errors);
});

// ---------- один порядок остановок ----------
// номера остановок (tripOrder) нарочно против дат; «Привал» — без даты
const mixed = () => [
  city('late', 'Июльск', 43, 40, { trip: TRIP, tripOrder: 1, month: 7 }),
  city('free', 'Привал', 44, 41, { trip: TRIP, tripOrder: 2 }),
  city('early', 'Майск', 45, 42, { trip: TRIP, tripOrder: 3, month: 5 })
];
const ORDER = ['Майск', 'Привал', 'Июльск'];
const shownNames = locator => locator.allTextContents().then(list => list.map(t => (t.match(/Майск|Привал|Июльск/) || [''])[0]));

test('«История», страница, карточка, линия на карте и облёт — один порядок', async ({ page }) => {
  const { errors } = await openApp(page, { entries: mixed() });
  await page.evaluate(name => openTripStory(name), TRIP);
  expect(await shownNames(page.locator('#storyFeed h3'))).toEqual(ORDER);
  await page.locator('#closeStoryModal').click();
  await page.evaluate(name => openTripPage(name), TRIP);
  expect(await shownNames(page.locator('#tripPageBody .tp-stop-name'))).toEqual(ORDER);
  const rest = await page.evaluate(name => {
    renderTripCard(name);
    focusTrip(name);
    return {
      card: [...document.querySelectorAll('#tripOrderList .waypoint-name')].map(n => n.textContent),
      line: tripPathLayer.getLatLngs().map(p => p.lat),
      tour: globeTourEntries({ trip: name }).map(e => e.name),
      stored: allEntries.map(e => e.tripOrder)
    };
  }, TRIP);
  expect(rest.card).toEqual(ORDER);
  expect(rest.line).toEqual([45, 44, 43]);
  expect(rest.tour).toEqual(ORDER);
  expect(rest.stored).toEqual([1, 2, 3]); // показ номера не переписывает
  await expectNoErrors(errors);
});

test('стрелки: где порядок задан датой — выключены и объяснены, без даты — двигают', async ({ page }) => {
  const { errors } = await openApp(page, {
    entries: [...mixed(), city('mid', 'Июньск', 46, 43, { trip: TRIP, tripOrder: 4, month: 6 })]
  });
  await page.evaluate(name => renderTripCard(name), TRIP);
  const row = id => page.locator(`#tripOrderList [data-id="${id}"]`);
  const names = () => page.locator('#tripOrderList .waypoint-name').allTextContents();
  // Майск, Привал, Июньск, Июльск: две последние — с разными датами
  expect(await names()).toEqual(['Майск', 'Привал', 'Июньск', 'Июльск']);
  await expect(row('mid').locator('[data-act="down"]')).toBeDisabled();
  await expect(row('late').locator('[data-act="up"]')).toBeDisabled();
  await expect(page.locator('#tripCard .hint')).toContainText('по датам');
  await page.evaluate(() => document.querySelector('#tripOrderList [data-id="free"] [data-act="up"]').click());
  await expect.poll(names).toEqual(['Привал', 'Майск', 'Июньск', 'Июльск']);
  await expectNoErrors(errors);
});

// ---------- город без прыжка на улицу ----------
const twice = () => [
  city('y11', 'Салоники', 40.64, 22.94, { year: 2011 }),
  city('y26', 'Салоники', 40.64, 22.94, { year: 2026 }),
  city('solo', 'Тверь', 56.86, 35.9, { year: 2020 })
];
// прежняя карточка гаснет не сразу — смотрим на последнюю
const popup = page => page.locator('.leaflet-popup-content').last();

test('две записи в одной точке: не ближе 11-го масштаба и карточка нужной', async ({ page }) => {
  const { errors } = await openApp(page, { entries: twice() });
  for (const [id, year] of [
    ['y11', '2011'],
    ['y26', '2026']
  ]) {
    await page.evaluate(i => focusEntry(allEntries.find(e => e.id === i)), id);
    await expect(popup(page)).toContainText(year);
    expect(await page.evaluate(() => map.getZoom())).toBeLessThanOrEqual(11);
  }
  await expectNoErrors(errors);
});

test('быстрые нажатия подряд открывают последнюю, одиночный город — как раньше', async ({ page }) => {
  const { errors } = await openApp(page, { entries: twice() });
  await page.evaluate(() => ['y11', 'solo', 'y26'].forEach(i => focusEntry(allEntries.find(e => e.id === i))));
  await expect(popup(page)).toContainText('2026');
  await page.evaluate(() => focusEntry(allEntries.find(e => e.id === 'solo')));
  await expect(popup(page)).toContainText('Тверь');
  expect(await page.evaluate(() => map.getZoom())).toBeLessThanOrEqual(11);
  await expectNoErrors(errors);
});

test('закрытую карточку города переход сам снова не открывает', async ({ page }) => {
  const { errors } = await openApp(page, { entries: twice() });
  await page.evaluate(() => focusEntry(allEntries.find(e => e.id === 'solo')));
  await expect(popup(page)).toContainText('Тверь');
  await page.evaluate(() => map.closePopup());
  await page.waitForTimeout(1500); // дольше, чем длится доводка перехода
  await expect(page.locator('.leaflet-popup')).toHaveCount(0);
  await expectNoErrors(errors);
});

// ---------- «Список» после «Статистики» ----------
test('после «Ещё → Статистика» вкладка «Список» показывает записи, свой выбор внутри — остаётся', async ({ page }, info) => {
  test.skip(!isPhone(info), 'нижние вкладки есть только на телефоне');
  const { errors } = await openApp(page);
  const tab = name => page.locator(`[data-mtab-btn="${name}"]`).click();
  const stats = () => page.evaluate(() => document.body.classList.contains('list-stats'));
  await tab('more');
  await page.locator('#openStatsBtn').click();
  expect(await stats()).toBe(true);
  await tab('list');
  await expect.poll(() => page.evaluate(() => mnavTab)).toBe('list');
  expect(await stats()).toBe(false);
  // сам переключил на «Статистику» внутри «Списка» — она и остаётся
  await page.locator('#listSwitch [data-lsw="stats"]').click();
  await tab('map');
  await tab('list');
  expect(await stats()).toBe(true);
  await expectNoErrors(errors);
});

// ---------- «Переслать» ----------
const friendTrip = sampleEntries().find(e => e.trip).trip;

async function friendPage(page, stub) {
  await page.addInitScript(stub);
  const app = await openApp(page, { build: 'friends' });
  await page.evaluate(name => openTripPage(name), friendTrip);
  await page.locator('[data-tp-share]').click();
  return app;
}
const link = 'https://travel-map.test/friends/#trip=' + encodeURIComponent(friendTrip);

test('у друзей «Переслать» открывает системное окно с адресом страницы поездки', async ({ page }) => {
  const { errors } = await friendPage(page, () => {
    navigator.share = async data => (window.__shared = data);
  });
  await expect.poll(() => page.evaluate(() => window.__shared && window.__shared.url)).toBe(link);
  await expectNoErrors(errors);
});

test('без системного окна ссылка копируется', async ({ page }) => {
  const { errors } = await friendPage(page, () => {
    Object.defineProperty(navigator, 'share', { value: undefined });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => (window.__copied = t) } });
  });
  await expect(page.locator('#toast')).toContainText('Ссылка скопирована');
  expect(await page.evaluate(() => window.__copied)).toBe(link);
  await expectNoErrors(errors);
});

test('нельзя и скопировать — ссылка показана для ручного копирования', async ({ page }) => {
  const { errors } = await friendPage(page, () => {
    Object.defineProperty(navigator, 'share', { value: undefined });
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
  });
  await expect(page.locator('.tp-share-link input')).toHaveValue(link);
  await expectNoErrors(errors);
});

test('в основной версии кнопки нет, а подсказка не обещает пересылку', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.evaluate(name => openTripPage(name), friendTrip);
  await expect(page.locator('[data-tp-story]')).toBeVisible();
  await expect(page.locator('[data-tp-share]')).toHaveCount(0);
  await page.evaluate(() => renderTips());
  await expect(page.locator('#tipsBody')).not.toContainText('переслать');
  await expectNoErrors(errors);
});
