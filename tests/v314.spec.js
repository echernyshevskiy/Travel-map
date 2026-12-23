// v3.14: «прилипающая» правка. Раньше крестик шторки на телефоне закрывал её, но
// форма оставалась в режиме правки: следующая «Добавить» открывала старую запись
// с кнопкой «Сохранить изменения». После сохранения правки свёрнутые под
// «Подробнее» цель, компания, сезон и страна города переходили в новую запись.
// Теперь уход из правки без сохранения — отмена, выход из правки — к чистой форме,
// а запомненные между записями цель · компания · сезон видны строкой под «Подробнее».
const { test, expect } = require('@playwright/test');
const { openApp, sampleEntries, expectNoErrors } = require('./helpers');

// запись с «нестандартными» скрытыми полями — их не должна получить новая
const PARIS = {
  id: 'ci_paris',
  type: 'city',
  name: 'Париж',
  year: 2018,
  month: 1,
  lat: 48.85,
  lng: 2.35,
  countryKey: 'France',
  color: '#3F5240',
  photos: [],
  status: 'visited',
  purpose: 'business',
  company: 'friends',
  season: 'winter'
};
const entries = () => [...sampleEntries().filter(e => e.id !== 'ci_pf'), PARIS];
const isPhone = info => info.project.name === 'phone';

async function openList(page, info) {
  if (isPhone(info)) await page.click('[data-mtab-btn="list"]');
  else await page.click('#stab-list');
}
async function openAdd(page, info) {
  if (isPhone(info)) await page.click('[data-mtab-btn="add"]');
  else await page.click('#stab-add');
}
// правка через ✎ в списке — как это делает человек
async function editFromList(page, info, id) {
  await openList(page, info);
  await page.locator(`#entryList .entry-row[data-entry-id="${id}"] [data-act="edit"]`).click();
  await expect(page.locator('#saveBtn')).toHaveText('Сохранить изменения');
}
async function expectCleanForm(page) {
  await expect(page.locator('#saveBtn')).toHaveText('Сохранить');
  await expect(page.locator('#cancelEditBtn')).toBeHidden();
  expect(await page.evaluate(() => editingId)).toBeNull();
  await expect(page.locator('#fieldName')).toHaveValue('');
  await expect(page.locator('#fieldPurpose')).toHaveValue('');
  await expect(page.locator('#fieldCompany')).toHaveValue('');
  // сезон по умолчанию — «Не указан» (v3.22), а не «Лето»
  await expect(page.locator('#fieldSeason')).toHaveValue('');
  await expect(page.locator('#fieldCityCountry')).toHaveValue('');
  await expect(page.locator('#fieldYear')).toHaveValue(String(new Date().getFullYear()));
}
async function addCountry(page, query, name) {
  await page.locator('.type-btn[data-type="country"]').click();
  await page.fill('#countrySearch', query);
  await page.locator('#countrySuggest .suggest-item', { hasText: name }).first().click();
  await page.locator('#saveBtn').click();
}

test('правка → закрыть → «Добавить»: чистая форма и кнопка «Сохранить»', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: entries() });
  await editFromList(page, info, 'ci_paris');
  if (isPhone(info)) await expect(page.locator('#mnavSheetTitle')).toHaveText('Правка отметки');
  await expect(page.locator('#fieldPurpose')).toHaveValue('business');
  // поменяли заметку и ушли, не сохранив
  await page.locator('#fieldNotes').fill('черновик, который не нужен');
  if (isPhone(info)) {
    await page.click('#mnavCloseBtn');
    await expect(page.locator('#sidebar')).toBeHidden();
  } else await page.click('#stab-list');
  await expect(page.locator('#toast')).toContainText('Правка отменена');
  await openAdd(page, info);
  if (isPhone(info)) await expect(page.locator('#mnavSheetTitle')).toHaveText('Новая отметка');
  await expectCleanForm(page);
  // запись не тронута
  const paris = await page.evaluate(() => allEntries.find(e => e.id === 'ci_paris'));
  expect(paris.notes || '').toBe('');
  expect(paris.purpose).toBe('business');
  await expectNoErrors(errors);
});

test('новая запись после правки не получает чужих цели, компании, сезона и страны', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: entries() });
  // правка сохранена — форма всё равно возвращается к чистой
  await editFromList(page, info, 'ci_paris');
  await page.locator('#saveBtn').click();
  await expect(page.locator('#saveBtn')).toHaveText('Сохранить');
  // после сохранения — снова список, откуда открыли правку (v3.47)
  if (isPhone(info)) await page.click('#mnavCloseBtn');
  await openAdd(page, info);
  await expectCleanForm(page);
  // цель и компания по умолчанию «Не указано» (v3.39) — строки-итога нет
  await expect(page.locator('#formMoreSummary')).toBeHidden();
  await addCountry(page, 'Финл', 'Финляндия');
  await expect.poll(() => page.evaluate(() => allEntries.some(e => e.countryKey === 'Finland'))).toBe(true);
  const fin = await page.evaluate(() => allEntries.find(e => e.countryKey === 'Finland'));
  expect(fin.purpose).toBeUndefined();
  expect(fin.company).toBeUndefined();
  expect(fin.season).toBeUndefined();
  expect(fin.year).toBe(new Date().getFullYear());
  await expectNoErrors(errors);
});

test('запомненные между записями цель · компания · сезон видны под «Подробнее»', async ({ page }, info) => {
  // сообщества в форме — из данных (v3.22): нужна запись с сообществом
  const club = { ...PARIS, id: 'ci_club', name: 'Лион', lat: 45.76, lng: 4.84, company: 'group', community: 'power_of_running' };
  const { errors } = await openApp(page, { entries: [...entries(), club] });
  await openAdd(page, info);
  await page.locator('#formMoreToggle').click();
  await expect(page.locator('#formMoreSummary')).toBeHidden(); // поля и так на виду
  await page.selectOption('#fieldPurpose', 'sport');
  await page.selectOption('#fieldCompany', 'couple');
  await page.selectOption('#fieldSeason', 'autumn');
  await page.locator('#fieldTrip').fill('Север');
  await addCountry(page, 'Финл', 'Финляндия');
  await expect.poll(() => page.evaluate(() => allEntries.some(e => e.countryKey === 'Finland'))).toBe(true);
  // поездка и цвет сброшены, цель · компания · сезон — запомнены и видны строкой
  await expect(page.locator('#fieldTrip')).toHaveValue('');
  await page.locator('#formMoreToggle').click();
  await expect(page.locator('#formMoreSummaryText')).toHaveText('Спорт · С парой · Осень');
  await page.locator('#formMoreSummaryEdit').click();
  await expect(page.locator('#formMoreFields')).toBeVisible();
  await expect(page.locator('#fieldPurpose')).toBeFocused();
  // сообщество показывается по имени
  await page.selectOption('#fieldCompany', 'group');
  await page.selectOption('#fieldCommunity', 'power_of_running');
  await page.locator('#formMoreToggle').click();
  await expect(page.locator('#formMoreSummaryText')).toHaveText('Спорт · Power of Running · Осень');
  await expectNoErrors(errors);
});

test('Esc в правке — отмена', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: entries() });
  await editFromList(page, info, 'ci_paris');
  await page.locator('#fieldNotes').focus();
  await page.keyboard.press('Escape');
  if (isPhone(info)) {
    await expect(page.locator('#sidebar')).toBeHidden();
    await openAdd(page, info);
  }
  await expectCleanForm(page);
  await expectNoErrors(errors);
});

test('Esc в поиске города при правке закрывает только подсказки', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: entries() });
  await editFromList(page, info, 'ci_kz');
  // в правке в поле — место записи (v3.26): чтобы искать другое, отметку сбрасывают
  await page.click('#citySelectedTag .selected-tag button');
  await page.fill('#citySearch', 'Каз');
  const box = page.locator('#citySuggest');
  await expect(box).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await expect(page.locator('#saveBtn')).toHaveText('Сохранить изменения');
  await expectNoErrors(errors);
});

test('телефон: «Назад» и переход на другую вкладку отменяют правку', async ({ page }, info) => {
  test.skip(!isPhone(info), 'нижние вкладки — только на телефоне');
  const { errors } = await openApp(page, { entries: entries() });
  await editFromList(page, info, 'ci_paris');
  await page.goBack();
  await expect(page.locator('#sidebar')).toBeHidden();
  expect(await page.evaluate(() => editingId)).toBeNull();
  await editFromList(page, info, 'ci_paris');
  await page.click('[data-mtab-btn="filters"]');
  expect(await page.evaluate(() => editingId)).toBeNull();
  await openAdd(page, info);
  await expectCleanForm(page);
  await expectNoErrors(errors);
});

test('правка из таблицы тоже отменяется уходом', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: entries() });
  await page.evaluate(() => document.getElementById('openTableBtn').click());
  await page.locator('#entriesTableBody [data-row-id="ci_paris"] [data-act="edit"]').click();
  await expect(page.locator('#saveBtn')).toHaveText('Сохранить изменения');
  if (isPhone(info)) await page.click('#mnavCloseBtn');
  else await page.click('#stab-filters');
  await openAdd(page, info);
  await expectCleanForm(page);
  await expectNoErrors(errors);
});

test('телефон с клавиатурой (412×520): поля формы видны над кнопками', async ({ page }, info) => {
  test.skip(!isPhone(info), 'только телефон');
  const { errors } = await openApp(page, { entries: entries() });
  await editFromList(page, info, 'ci_paris');
  // поле видно целиком: ниже шапки шторки и выше закреплённых кнопок
  const expectVisible = async id => {
    await expect
      .poll(
        () =>
          page.evaluate(sel => {
            const r = document.querySelector(sel).getBoundingClientRect();
            const head = document.getElementById('mnavSheetHead').getBoundingClientRect();
            const a = document.getElementById('formActions').getBoundingClientRect();
            return r.top >= head.bottom - 1 && r.bottom <= a.top + 1;
          }, id),
        { message: id }
      )
      .toBe(true);
  };
  // курсор поставили, затем открылась клавиатура: окно ниже при той же ширине
  await page.locator('#fieldYear').focus();
  await page.setViewportSize({ width: 412, height: 520 });
  await expect(page.locator('body')).toHaveClass(/mnav/);
  await expect(page.locator('#fieldYear')).toBeFocused();
  await expectVisible('#fieldYear');
  // и переход между полями при открытой клавиатуре
  for (const id of ['#fieldPurpose', '#fieldNotes', '#fieldMonth']) {
    await page.locator(id).focus();
    await expectVisible(id);
  }
  await expect(page.locator('#saveBtn')).toBeInViewport();
  await expectNoErrors(errors);
});
