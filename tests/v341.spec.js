// v3.41: сообщение после сохранения (F5), счётчик фильтров без многоточия (F7),
// смена типа записи при правке (F12), чья карта у друзей (FF4), квиз про автора и
// счёт сразу после ответа (FF5, FF8). Все записи — выдуманные.
const { test, expect } = require('@playwright/test');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { openApp, sampleEntries, expectNoErrors, readBaked, ROOT, APP } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('travel-map-data')).entries);

function buildFriends(data) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'friends-v341-'));
  const dataFile = path.join(tmp, 'data.json');
  fs.writeFileSync(dataFile, JSON.stringify({ savedAt: '2026-11-01T10:00:00.000Z', races: [], tripMeta: {}, ...data }));
  const out = path.join(tmp, 'friends', 'index.html');
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-friends.mjs'), '--src', path.join(APP, 'index.html'), '--out', out, '--data', dataFile], {
    env: { ...process.env, FRIENDS_DELAY_DAYS: '0' }
  });
  return { out, html: fs.readFileSync(out, 'utf8') };
}

async function addCity(page, info, name) {
  if (isPhone(info)) await page.click('[data-mtab-btn="add"]');
  await page.fill('#citySearch', name);
  await page.locator('#citySuggest .suggest-item', { hasText: name }).first().click();
  await page.click('#saveBtn');
}
async function editEntry(page, id) {
  await page.evaluate(i => startEdit(allEntries.find(e => e.id === i)), id);
}

test.describe('F5: сообщение после сохранения', () => {
  test('название, «Показать» и «Отменить»; отмена убирает запись', async ({ page }, info) => {
    const { errors } = await openApp(page);
    const before = (await stored(page)).length;
    await addCity(page, info, 'Торжок');
    const toast = page.locator('#toast');
    await expect(toast.locator('.toast-text')).toContainText('Город Торжок добавлен');
    await expect(toast.getByRole('button', { name: 'Показать' })).toBeVisible();
    await expect(page.locator('#toastLive')).toContainText('Город Торжок добавлен');
    // обе кнопки — в одной строке
    const show = await page.locator('#toastShowBtn').boundingBox();
    const undo = await page.locator('#undoDeleteBtn').boundingBox();
    expect(Math.abs(show.y - undo.y)).toBeLessThan(2);
    if (isPhone(info)) {
      const t = await toast.boundingBox();
      const nav = await page.locator('[data-mtab-btn="add"]').boundingBox();
      expect(t.y + t.height).toBeLessThan(nav.y);
    }
    await toast.getByRole('button', { name: 'Отменить' }).click();
    await expect.poll(async () => (await stored(page)).length).toBe(before);
    expect((await stored(page)).some(e => e.name === 'Торжок')).toBe(false);
    await expectNoErrors(errors);
  });

  test('«Показать» ведёт карту к записи', async ({ page }, info) => {
    const { errors } = await openApp(page);
    await addCity(page, info, 'Торжок');
    await page.click('#toastShowBtn');
    await expect(page.locator('.leaflet-popup')).toContainText('Торжок');
    await expectNoErrors(errors);
  });

  test('правка: «сохранён», «Отменить» возвращает прежнее', async ({ page }) => {
    const { errors } = await openApp(page);
    await editEntry(page, 'ci_kz');
    await page.fill('#fieldName', 'Казань осенью');
    await page.click('#saveBtn');
    await expect(page.locator('#toast .toast-text')).toHaveText('Город Казань осенью сохранён');
    await page.click('#undoDeleteBtn');
    await expect.poll(async () => (await stored(page)).find(e => e.id === 'ci_kz').name).toBe('Казань');
    await expectNoErrors(errors);
  });
});

test('F7: счётчик в «Фильтрах» переносится, а не обрезается (360 px)', async ({ page }, info) => {
  if (isPhone(info)) await page.setViewportSize({ width: 360, height: 740 });
  const { errors } = await openApp(page);
  const r = await page.evaluate(() => {
    const el = document.getElementById('filterCount');
    el.textContent = 'Показано 128 из 337: 40 стран, 70 городов и 18 маршрутов';
    const s = getComputedStyle(el);
    return { ellipsis: s.textOverflow, wrap: s.whiteSpace };
  });
  expect(r.ellipsis).not.toBe('ellipsis');
  expect(r.wrap).toBe('normal');
  await expectNoErrors(errors);
});

test.describe('F12: смена типа записи при правке', () => {
  test('город → страна: общие поля переносятся, о пропаже предупреждают, отмена возвращает', async ({ page }) => {
    const entries = sampleEntries().map(e => (e.id === 'ci_tb' ? { ...e, notes: 'Серные бани', favorite: true } : e));
    const { errors } = await openApp(page, { entries });
    await editEntry(page, 'ci_tb');
    await expect(page.locator('.type-btn[data-type="route"]')).toBeDisabled();
    await page.click('.type-btn[data-type="country"]');
    await expect(page.locator('#typeChangeText')).toHaveText('Пропадут: точка на карте, отметка «любимое».');
    await expect(page.locator('#countrySelectedTag')).toContainText('Грузия');
    // передумал
    await page.click('#typeChangeBack');
    await expect(page.locator('#typeChangeNote')).toBeHidden();
    await expect(page.locator('.type-btn[data-type="city"]')).toHaveAttribute('aria-pressed', 'true');
    await page.click('.type-btn[data-type="country"]');
    await page.click('#saveBtn');
    const e = (await stored(page)).find(x => x.id === 'ci_tb');
    expect(e).toMatchObject({ type: 'country', name: 'Тбилиси', countryKey: 'Georgia', notes: 'Серные бани', trip: 'Кавказ 2023', year: 2023, month: 5 });
    expect(e.lat).toBeUndefined();
    expect(e.favorite).toBeUndefined();
    await page.click('#undoDeleteBtn');
    await expect.poll(async () => (await stored(page)).find(x => x.id === 'ci_tb').type).toBe('city');
    expect((await stored(page)).find(x => x.id === 'ci_tb')).toMatchObject({ lat: 41.69, lng: 44.8, favorite: true });
    await expectNoErrors(errors);
  });

  test('маршрут → город: названы пропадающие поля, город надо выбрать; id тот же', async ({ page }) => {
    const { errors } = await openApp(page);
    await editEntry(page, 'rt_city');
    await page.click('.type-btn[data-type="city"]');
    await expect(page.locator('#typeChangeText')).toContainText('Пропадут: линия маршрута, точки маршрута, расстояние');
    await page.click('#saveBtn');
    await expect(page.locator('#citySearchError')).toBeVisible();
    await page.fill('#citySearch', 'Торжок');
    await page.locator('#citySuggest .suggest-item', { hasText: 'Торжок' }).first().click();
    await page.click('#saveBtn');
    const e = (await stored(page)).find(x => x.id === 'rt_city');
    expect(e).toMatchObject({ type: 'city', name: 'Москва — Санкт-Петербург', year: 2025 });
    expect(e.coordsEncoded).toBeUndefined();
    expect(e.waypointNames).toBeUndefined();
    await expectNoErrors(errors);
  });
});

test.describe('FF4: чья это карта', () => {
  test('в своей карте — подсказка, пока имя пустое', async ({ page }, info) => {
    const { errors } = await openApp(page);
    if (isPhone(info)) {
      await page.click('[data-mtab-btn="more"]');
      await page.click('#moreDataToggle');
    } else await page.click('#stab-data');
    const nudge = page.locator('#friendsAuthorNudge');
    await expect(nudge).toHaveText('Публикуете версию для друзей? Впишите имя — они увидят, чья это карта.');
    await page.fill('#friendsAuthorInput', 'Тестовый Автор');
    await page.locator('#friendsAuthorInput').press('Enter');
    await expect(nudge).toBeHidden();
    await expectNoErrors(errors);
  });

  test('у друзей без имени — «Карта друга»', async ({ page }) => {
    const { out } = buildFriends({ entries: sampleEntries() });
    const { errors } = await openApp(page, { build: 'friends', friendsHtml: out });
    await expect(page.locator('header h1')).toContainText('Карта друга');
    await expect(page.locator('#mapWelcomeTitle')).toHaveText('Карта друга');
    await expectNoErrors(errors);
  });
});

const city = (id, name, countryKey, lat, lng, year) => ({
  id,
  type: 'city',
  name,
  countryKey,
  lat,
  lng,
  year,
  status: 'visited',
  photos: [],
  color: '#3F5240',
  notes: 'СЕКРЕТ-ЗАМЕТКА'
});
const quizEntries = () => [
  city('q1', 'Лиссабон', 'Portugal', 38.72, -9.14, 2019),
  city('q2', 'Мадрид', 'Spain', 40.42, -3.7, 2020),
  city('q3', 'Рим', 'Italy', 41.9, 12.5, 2021),
  city('q4', 'Вена', 'Austria', 48.21, 16.37, 2022),
  city('q5', 'Прага', 'Czech Republic', 50.08, 14.43, 2023),
  city('q6', 'Берлин', 'Germany', 52.52, 13.4, 2024),
  { ...city('q7', 'Тайный город', 'France', 45.76, 4.84, 2018), hidden: true }
];

test.describe('FF5, FF8: квиз про автора', () => {
  test('у друзей — вопросы по карте без личного, счёт сразу после ответа', async ({ page }) => {
    const { out, html } = buildFriends({ entries: quizEntries() });
    expect(JSON.stringify(readBaked(html))).not.toContain('СЕКРЕТ');
    const { errors } = await openApp(page, { build: 'friends', friendsHtml: out });
    await page.evaluate(() => openQuiz());
    await expect(page.locator('[data-qmode="author"]')).toHaveAttribute('aria-pressed', 'true');
    await page.click('#quizStartBtn');
    const q = await page.evaluate(() => quizState.queue[0]);
    expect(q.text).toMatch(/автор/);
    const all = await page.evaluate(() => JSON.stringify(quizState.queue));
    expect(all).not.toContain('СЕКРЕТ');
    expect(all).not.toContain('Тайный город');
    await expect(page.locator('.quiz-correct')).toHaveText('верно: 0');
    await page.locator('.quiz-opt').nth(q.options.indexOf(q.answer)).click();
    await expect(page.locator('.quiz-correct')).toHaveText('верно: 1');
    await expectNoErrors(errors);
  });

  test('мало записей — режима нет', async ({ page }) => {
    const { errors } = await openApp(page, { entries: quizEntries().slice(0, 3) });
    await page.evaluate(() => openQuiz());
    await expect(page.locator('[data-qmode="flag"]')).toBeVisible();
    await expect(page.locator('[data-qmode="author"]')).toHaveCount(0);
    await expectNoErrors(errors);
  });
});
