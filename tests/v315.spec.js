// v3.15: карточка места на карте и первый экран версии для друзей.
// 1. Карточка у верхнего края уходила под кнопки карты и за верх экрана: фото
//    без размера, отступ только от края карты. Крестик 24 × 24 ложился на
//    кнопку подложки, и нажатие переключало подложку. Теперь карточка держится
//    между плашками над картой, крестик 44 × 44 и по-русски.
// 2. В карточке главная кнопка — «Править», рядом «В списке», удаление — тихая
//    ссылка; поездка в карточке города открывает поездку.
// 3. Версия для друзей: русский заголовок без «RO», без обращений к владельцу,
//    подсказка про копию не перезаписывается, плашка первого захода.
const path = require('path');
const { test, expect } = require('@playwright/test');
const { openApp, sampleEntries, expectNoErrors, APP } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const PHOTO = 'https://travel-map.test/slow-photo.png';

function entries() {
  return sampleEntries().map(e => (e.id === 'ci_tb' ? { ...e, photos: [PHOTO] } : e));
}

// Ставит точку записи прямо под кнопки карты (у правого верхнего угла) и
// открывает её карточку — так, как если бы человек нажал на неё там.
async function openPopupAtTop(page, id) {
  await page.evaluate(async id => {
    const e = allEntries.find(x => x.id === id);
    map.setView([e.lat, e.lng], 9, { animate: false });
    const size = map.getSize();
    const p = map.latLngToContainerPoint([e.lat, e.lng]);
    map.panBy([p.x - (size.x - 70), p.y - 40], { animate: false });
    await new Promise(r => setTimeout(r, 300));
    layers[id].openPopup();
  }, id);
  await expect(page.locator('.leaflet-popup')).toBeVisible();
  await page.waitForTimeout(500); // подстройка карты под карточку
}

// что лежит над карточкой: шапка и кнопки карты
async function popupGeometry(page) {
  return page.evaluate(() => {
    const pop = document.querySelector('.leaflet-popup');
    const close = pop.querySelector('.leaflet-popup-close-button');
    const r = pop.getBoundingClientRect();
    const c = close.getBoundingClientRect();
    const hit = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
    const under = [...document.querySelectorAll('header, .map-controls > *')]
      .filter(el => el.getClientRects().length)
      .map(el => el.getBoundingClientRect())
      .filter(b => b.right > r.left && b.left < r.right)
      .map(b => b.bottom);
    return {
      top: r.top,
      closeTop: c.top,
      close: { w: c.width, h: c.height },
      hitIsClose: !!(hit && hit.closest('.leaflet-popup-close-button')),
      label: close.getAttribute('aria-label'),
      coveredTo: Math.max(0, ...under)
    };
  });
}

test('карточка у верхнего края не уходит под шапку и кнопки карты, крестик нажимается', async ({ page }) => {
  const { errors } = await openApp(page, { entries: entries() });
  // фото приходит с задержкой: раньше карточка вырастала после загрузки
  // (маршрут после openApp — позже заданный перехват главнее общего)
  await page.route(PHOTO, async route => {
    await new Promise(r => setTimeout(r, 900));
    route.fulfill({ path: path.join(APP, 'icon-192.png') });
  });
  await openPopupAtTop(page, 'ci_tb');
  const before = await popupGeometry(page);
  expect(before.top).toBeGreaterThanOrEqual(before.coveredTo);
  expect(before.close.w).toBeGreaterThanOrEqual(44);
  expect(before.close.h).toBeGreaterThanOrEqual(44);
  expect(before.hitIsClose).toBe(true);
  expect(before.label).toBe('Закрыть карточку');
  // фото загрузилось — карточка осталась на месте
  await expect.poll(() => page.locator('.leaflet-popup img[data-photo]').evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  const after = await popupGeometry(page);
  expect(Math.abs(after.closeTop - before.closeTop)).toBeLessThan(2);
  expect(after.hitIsClose).toBe(true);
  // нажатие на крестик закрывает карточку и не переключает подложку
  const basemap = await page.evaluate(() => localStorage.getItem('travel-map-basemap'));
  await page.locator('.leaflet-popup-close-button').click();
  await expect(page.locator('.leaflet-popup')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('travel-map-basemap'))).toBe(basemap);
  await expectNoErrors(errors);
});

test('карточка не выше места между кнопками и нижними плашками — прокручивается, верх виден', async ({ consoleErrors, page }, info) => {
  consoleErrors.allow(/status of 404 \(Not Found\) @ https:\/\/travel-map\.test\/slow-photo\.png/); // фото в этом тесте нарочно не существует
  test.skip(!isPhone(info), 'клавиатура — только на телефоне');
  const { errors } = await openApp(page, { entries: entries() });
  // клавиатура открылась: окно ниже при той же ширине
  await page.setViewportSize({ width: 412, height: 520 });
  await expect(page.locator('body')).toHaveClass(/mnav/);
  await page.evaluate(() => map.invalidateSize());
  await openPopupAtTop(page, 'ci_tb');
  const g = await popupGeometry(page);
  expect(g.top).toBeGreaterThanOrEqual(g.coveredTo);
  expect(g.hitIsClose).toBe(true);
  const box = await page.locator('.leaflet-popup').boundingBox();
  const mapBox = await page.locator('#map').boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(mapBox.y + mapBox.height);
  await expectNoErrors(errors);
});

test('кнопки карточки места: главная — «Править», удаление — тихая ссылка, всё не меньше 44 px', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.evaluate(() => layers['ci_kz'] && focusEntry(allEntries.find(e => e.id === 'ci_kz')));
  const pop = page.locator('.leaflet-popup');
  await expect(pop).toBeVisible();
  const btns = await pop.locator('button').evaluateAll(list =>
    list.map(b => {
      const r = b.getBoundingClientRect();
      const cs = getComputedStyle(b);
      return { text: b.textContent.trim(), h: r.height, bg: cs.backgroundColor, act: b.dataset.popupAct };
    })
  );
  expect(btns.map(b => b.act)).toEqual(['edit', 'inlist', 'delete']);
  for (const b of btns) expect(b.h, b.text).toBeGreaterThanOrEqual(43.5); // 44 px с точностью до округления
  const amber = await page.evaluate(() => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--amber)';
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
  expect(btns[0].text).toBe('Править');
  expect(btns[0].bg).toBe(amber);
  // удаление — без заливки, сургучными чернилами
  expect(btns[2].text).toBe('Удалить отметку');
  expect(btns[2].bg).toBe('rgba(0, 0, 0, 0)');
  // «Править» открывает правку этой записи
  await pop.locator('[data-popup-act="edit"]').click();
  await expect(pop).toHaveCount(0);
  expect(await page.evaluate(() => editingId)).toBe('ci_kz');
  await expect(page.locator('#fieldName')).toHaveValue('Казань');
  await expectNoErrors(errors);
});

test('удаление из карточки по-прежнему отменяемо', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.evaluate(() => focusEntry(allEntries.find(e => e.id === 'ci_kz')));
  await page.locator('.leaflet-popup [data-popup-act="delete"]').click();
  expect(await page.evaluate(() => allEntries.some(e => e.id === 'ci_kz'))).toBe(false);
  await page.locator('#undoDeleteBtn').click();
  await expect.poll(() => page.evaluate(() => allEntries.some(e => e.id === 'ci_kz'))).toBe(true);
  await expectNoErrors(errors);
});

test('поездка в карточке города — кнопка, открывает поездку (и у друзей)', async ({ page }) => {
  const { errors } = await openApp(page, { build: 'friends' });
  await page.evaluate(() => focusEntry(allEntries.find(e => e.id === 'ci_tb')));
  const trip = page.locator('.leaflet-popup [data-popup-act="trip"]');
  await expect(trip).toHaveText('Поездка: Кавказ 2023'); // v3.36: у друзей — главная кнопка карточки
  expect((await trip.boundingBox()).height).toBeGreaterThanOrEqual(44);
  // у друзей в карточке нет правки и удаления
  await expect(page.locator('.leaflet-popup [data-popup-act="edit"], .leaflet-popup [data-popup-act="delete"]')).toHaveCount(0);
  await trip.click();
  await expect(page.locator('#tripPageModal')).toBeVisible();
  await expect(page.locator('#tripPageModal')).toContainText('Кавказ 2023');
  await expectNoErrors(errors);
});

test('версия для друзей: русский заголовок, без «RO» и обращений к владельцу', async ({ page }, info) => {
  const { errors } = await openApp(page, { build: 'friends' });
  await expect(page).toHaveTitle('Карта путешествий · только просмотр');
  expect(await page.locator('meta[property="og:title"]').getAttribute('content')).toBe('Карта путешествий · только просмотр');
  await expect(page.locator('header h1')).toContainText('Только просмотр');
  // v3.27: «Резервной копии» и «Настроек» у зрителя нет вовсе (tests/v327.spec.js)
  await expect(page.locator('#backupHint')).toHaveCount(0);
  // видимые тексты основных разделов
  const OWNER = /(^|[^а-яё])(вы|ваш[а-яё]*|вам|вас)(?![а-яё])/i;
  const tabs = isPhone(info) ? ['list', 'filters', 'more'] : ['list', 'stats', 'filters'];
  for (const t of tabs) {
    if (isPhone(info)) await page.click(`[data-mtab-btn="${t}"]`);
    else await page.click(`#stab-${t}`);
    await page.waitForTimeout(150);
    // «v3.NN-RO» в легенде — техническая пометка сборки, её оставили
    const text = (await page.evaluate(() => document.body.innerText)).replace(/v\d+\.\d+-RO/g, '');
    expect(text, t).not.toMatch(/(^|[^A-Za-z])RO([^A-Za-z]|$)/);
    expect(text.match(OWNER), t).toBeNull();
  }
  // всплывающие подсказки и тексты, которые появляются по запросу
  const extra = await page.evaluate(() => {
    renderTraveler();
    return [
      document.getElementById('ruRegionsChip').title,
      document.getElementById('collectionsSub').textContent,
      document.getElementById('travelerBody').innerText,
      quizTravelNote('Georgia'),
      quizTravelNote(HOME_COUNTRY_KEY)
    ].join('\n');
  });
  expect(extra.match(OWNER)).toBeNull();
  expect(extra).toContain('Автор был здесь');
  await expectNoErrors(errors);
});

test('версия для друзей: плашка первого захода показывается один раз', async ({ page }) => {
  const { errors } = await openApp(page, { build: 'friends' });
  const box = page.locator('#mapWelcome');
  await expect(box).toBeVisible();
  await expect(box).toContainText('Это карта путешествий');
  await expect(box.locator('#mapWelcomePassport')).toHaveText('Паспорт');
  await expect(box.locator('#mapWelcomeTrips')).toHaveText('Поездки');
  // без имени владельца и обращений к нему
  expect(await box.innerText()).not.toMatch(/(^|[^а-яё])(вы|ваш[а-яё]*)(?![а-яё])/i);
  const close = box.locator('.map-welcome-close');
  const cb = await close.boundingBox();
  expect(cb.width).toBeGreaterThanOrEqual(44);
  expect(cb.height).toBeGreaterThanOrEqual(44);
  await close.click();
  await expect(box).toBeHidden();
  // сводка, спрятанная под плашкой, вернулась
  await expect(page.locator('#mapGlance')).toBeVisible();
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await expect(page.locator('#mapWelcome')).toBeHidden(); // v3.36: плашка остаётся в разметке — «Как смотреть эту карту» её возвращает
  await expectNoErrors(errors);
});

test('версия для друзей: кнопки плашки ведут в паспорт и к поездкам', async ({ page }, info) => {
  const { errors } = await openApp(page, { build: 'friends' });
  await page.locator('#mapWelcomePassport').click();
  await expect(page.locator('#passportModal')).toBeVisible();
  await expect(page.locator('#mapWelcome')).toBeHidden();
  // и больше не появляется
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await expect(page.locator('#mapWelcome')).toBeHidden();
  // «Поездки» — у нового зрителя: чистое хранилище
  await page.evaluate(() => localStorage.removeItem('travel-map-friend-welcome'));
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  // с v3.19 — свой просмотр «Поездки», а не раздел фильтров
  await page.locator('#mapWelcomeTrips').click();
  await expect(page.locator('#tripsView .trip-tile').first()).toBeVisible();
  await expect(page.locator('#tripsView .trip-tile').first()).toBeInViewport();
  if (isPhone(info)) await expect(page.locator('body')).toHaveClass(/mtab-trips/);
  await expectNoErrors(errors);
});

test('основная версия: плашки для друзей нет', async ({ page }) => {
  const { errors } = await openApp(page);
  await expect(page.locator('#mapWelcome')).toBeHidden();
  await expect(page.locator('#mapWelcomePassport')).toHaveCount(0);
  await expectNoErrors(errors);
});
