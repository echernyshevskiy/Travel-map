// v3.16: одно определение «стран» во всех местах — записи-страны плюс дом
// (src/lib/countries.js). Раньше шапка, сводка и паспорт считали только записи-
// страны, квиз добавлял дом, а тип путешественника — страны всех городов (на
// данных владельца 85 против 45). Город страну не засчитывает: при сохранении
// города в стране без отметки над «Сохранить» видна галочка «и отметить страну …».
// Итоги года: дом — только в годы с местами в домашней стране, «визитов» склоняется,
// «Чаще всего … · 1 визит» не показывается.
const { test, expect } = require('@playwright/test');
const { openApp, sampleEntries, expectNoErrors } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const base = { photos: [], purpose: 'tourism', status: 'visited', color: '#3F5240' };
const city = (id, name, year, countryKey, lat, lng, extra = {}) => ({ ...base, id, type: 'city', name, year, countryKey, lat, lng, ...extra });

async function openAdd(page, info) {
  if (isPhone(info)) await page.click('[data-mtab-btn="add"]');
  else await page.click('#stab-add');
}
async function pickCity(page, query, name) {
  await page.fill('#citySearch', query);
  await page.locator('#citySuggest .suggest-item', { hasText: name }).first().click();
}
// число перед словом «страна/страны/стран» в тексте
const countIn = text => {
  const m = String(text)
    .replace(/\s+/g, ' ')
    .match(/(\d+) ?стран/);
  return m ? Number(m[1]) : null;
};

// Грузия и Армения — записи-страны, Япония — в планах, Франция и США — только города,
// дом (Россия) — без своей записи: стран 3
test('стран везде одинаково: шапка, сводка, статистика, паспорт, квиз, вехи, тип путешественника', async ({ page }, info) => {
  const { errors } = await openApp(page);
  if (!isPhone(info)) await expect(page.locator('#statCountries')).toHaveText('3');
  expect(countIn(await page.locator('#mapGlanceFull').textContent())).toBe(3);
  expect(countIn(await page.locator('#mapGlanceCompact').textContent())).toBe(3);
  await expect(page.locator('#statCountriesF')).toHaveText('3');
  // континенты — по тем же странам: Грузия, Армения, Россия
  const continents = await page.locator('#continentStats').textContent();
  expect(continents).toMatch(/Азия\s*2\//);
  expect(continents).toMatch(/Европа\s*1\//);
  const inner = await page.evaluate(() => ({
    quiz: quizVisitedKeys().size,
    milestones: computeMilestones().countries,
    hint: document.getElementById('newCountriesHint').textContent
  }));
  expect(inner.quiz).toBe(3);
  expect(inner.milestones).toBe(3);
  expect(inner.hint).toContain('Всего стран: 3');

  // паспорт: в числе стран дом есть, печатей у него нет
  await page.evaluate(() => document.getElementById('openPassportBtn').click());
  // v3.24: разница «2 печати — 3 страны» объяснена прямо в строке
  await expect(page.locator('#passportCount')).toContainText('Собрано печатей: 2 + дом — без печати · стран: 3');
  await page.locator('#ppNext').click();
  await expect(page.locator('.pp-bio-photo b')).toHaveText('3');
  await expect(page.locator('.pp-mrz')).toContainText('3COUNTRIES');
  await page.keyboard.press('Escape');

  await page.evaluate(() => document.getElementById('openTravelerBtn').click());
  expect(countIn(await page.locator('#travelerBody .tt-facts').textContent())).toBe(3);
  await expectNoErrors(errors);
});

test('статистика с фильтром: дом — только если в отобранном есть место дома', async ({ page }) => {
  const { errors } = await openApp(page);
  // 2023: Грузия и Тбилиси — в России в этот год не были
  await page.evaluate(() => {
    activeYears.add(2023);
    applyFilters();
  });
  await expect(page.locator('#statCountriesF')).toHaveText('1');
  // 2022: только Казань — одна страна (дом), а не ноль
  await page.evaluate(() => {
    activeYears.clear();
    activeYears.add(2022);
    applyFilters();
  });
  await expect(page.locator('#statCountriesF')).toHaveText('1');
  await page.evaluate(() => {
    activeYears.clear();
    applyFilters();
  });
  await expect(page.locator('#statCountriesF')).toHaveText('3');
  await expectNoErrors(errors);
});

test('итоги года: поездка только по дому — 1 страна; за границей без дома; дом не «впервые»', async ({ page }) => {
  const { errors } = await openApp(page);
  const recap = y =>
    page.evaluate(year => {
      const r = computeRecap(year);
      return { countries: r.countries, fresh: r.newCountries };
    }, y);
  expect(await recap(2022)).toEqual({ countries: ['Russia'], fresh: [] }); // Казань
  expect(await recap(2025)).toEqual({ countries: ['Russia'], fresh: [] }); // Москва — Петербург
  expect(await recap(2023)).toEqual({ countries: ['Georgia'], fresh: ['Georgia'] }); // дома не были
  expect(await recap(2019)).toEqual({ countries: [], fresh: [] }); // Париж — город, без записи-страны
  await page.evaluate(() => document.getElementById('openRecapBtn').click());
  await page.selectOption('#recapYear', '2022');
  await expect(page.locator('#recapBody .recap-card').first()).toContainText('1');
  await expect(page.locator('#recapBody .recap-card').first()).toContainText('страна');
  await expectNoErrors(errors);
});

test('итоги года: «5 визитов», а при одном визите «Чаще всего» не показывается', async ({ page }) => {
  const tver = n => Array.from({ length: n }, (_, i) => city('tv' + i, 'Тверь', 2020, 'Russia', 56.86, 35.9, { month: i + 1 }));
  const entries = [...tver(5), city('kl', 'Калуга', 2020, 'Russia', 54.51, 36.26), city('ya', 'Ярославль', 2018, 'Russia', 57.63, 39.87)];
  const { errors } = await openApp(page, { entries });
  await page.evaluate(() => document.getElementById('openRecapBtn').click());
  await page.selectOption('#recapYear', '2020');
  await expect(page.locator('#recapBody .recap-hi')).toContainText('Тверь · 5 визитов');
  await page.selectOption('#recapYear', '2018');
  await expect(page.locator('#recapBody')).not.toContainText('Чаще всего');
  await expectNoErrors(errors);
});

test('город в новой стране: галочка «и отметить страну Италию» создаёт страну и печать', async ({ page }, info) => {
  const { errors } = await openApp(page);
  await openAdd(page, info);
  await expect(page.locator('#cityCountryAsk')).toBeHidden();
  await pickCity(page, 'Рим', 'Рим');
  const ask = page.locator('#cityCountryAsk');
  await expect(ask).toBeVisible();
  await expect(ask).toHaveText('и отметить страну Италию');
  await expect(page.locator('#fieldAlsoCountry')).toBeChecked();
  // шрифт — как у формы, а не системный
  expect(await ask.evaluate(el => getComputedStyle(el).fontFamily)).toMatch(/EB Garamond/);
  await page.locator('#saveBtn').click();
  await expect(page.locator('#newStamp')).toBeVisible();
  await expect(page.locator('#newStamp .new-stamp-title')).toHaveText('Новая печать');
  // Грузия, Армения, дом — и Италия четвёртая
  await expect(page.locator('#newStamp .new-stamp-text')).toHaveText('Италия — 4-я страна в паспорте.');
  const saved = await page.evaluate(() => allEntries.filter(e => e.countryKey === 'Italy').map(e => [e.type, e.status, e.year]));
  const year = new Date().getFullYear();
  expect(saved).toEqual([
    ['city', 'visited', year],
    ['country', 'visited', year]
  ]);
  await expect(page.locator('#cityCountryAsk')).toBeHidden();
  expect(countIn(await page.locator('#mapGlanceFull').textContent())).toBe(4);
  await expectNoErrors(errors);
});

test('галочку сняли — страна не отмечается, число стран прежнее', async ({ page }, info) => {
  const { errors } = await openApp(page);
  await openAdd(page, info);
  await pickCity(page, 'Рим', 'Рим');
  await page.locator('#fieldAlsoCountry').uncheck();
  await page.locator('#saveBtn').click();
  await expect(page.locator('#newStamp')).toBeHidden();
  expect(await page.evaluate(() => allEntries.filter(e => e.countryKey === 'Italy').map(e => e.type))).toEqual(['city']);
  expect(countIn(await page.locator('#mapGlanceFull').textContent())).toBe(3);
  await expectNoErrors(errors);
});

test('галочка: страна в планах, другой год, дом и уже отмеченная — свои подписи', async ({ page }, info) => {
  const entries = [...sampleEntries(), city('osaka', 'Осака', 2020, 'Japan', 34.69, 135.5)];
  const { errors } = await openApp(page, { entries });
  await openAdd(page, info);
  const ask = page.locator('#cityCountryAsk');
  // Япония в планах
  await pickCity(page, 'Токио', 'Токио');
  await expect(ask).toHaveText('и отметить Японию посещённой — сейчас в планах');
  // Грузия отмечена за 2023, в форме — другой год
  await page.locator('#citySelectedTag button').click();
  await page.fill('#fieldYear', '2025');
  await pickCity(page, 'Батуми', 'Батуми');
  await expect(ask).toHaveText('и отметить Грузию за 2025 год — уже есть за 2023');
  // тот же год — спрашивать нечего
  await page.fill('#fieldYear', '2023');
  await expect(ask).toBeHidden();
  // дом как страна не отмечается
  await page.locator('#citySelectedTag button').click();
  await pickCity(page, 'Казань', 'Казань');
  await expect(ask).toBeHidden();
  // «Хочу посетить» — не посещённый город, галочки нет
  await page.locator('#citySelectedTag button').click();
  await pickCity(page, 'Рим', 'Рим');
  await expect(ask).toBeVisible();
  await page.locator('.type-btn[data-status="wishlist"]').click();
  await expect(ask).toBeHidden();
  await expectNoErrors(errors);
});

test('страна в планах: галочка отмечает её посещённой тем же «Сохранить»', async ({ page }, info) => {
  const { errors } = await openApp(page);
  await openAdd(page, info);
  await page.fill('#fieldYear', '2026');
  await pickCity(page, 'Токио', 'Токио');
  await page.locator('#saveBtn').click();
  const jp = await page.evaluate(() => allEntries.filter(e => e.countryKey === 'Japan').map(e => [e.type, e.status, e.year]));
  expect(jp).toEqual([
    ['country', 'visited', 2026],
    ['city', 'visited', 2026]
  ]);
  await expect(page.locator('#newStamp')).toBeVisible();
  await expectNoErrors(errors);
});

test('телефон с клавиатурой (412×520): галочка и «Сохранить» видны, поле года — над ними', async ({ page }, info) => {
  test.skip(!isPhone(info), 'только телефон');
  const { errors } = await openApp(page);
  await openAdd(page, info);
  await pickCity(page, 'Рим', 'Рим');
  await page.locator('#fieldYear').focus();
  await page.setViewportSize({ width: 412, height: 520 });
  await expect(page.locator('#fieldYear')).toBeFocused();
  await expect(page.locator('#cityCountryAsk')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#saveBtn')).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const r = document.getElementById('fieldYear').getBoundingClientRect();
        const head = document.getElementById('mnavSheetHead').getBoundingClientRect();
        const a = document.getElementById('formActions').getBoundingClientRect();
        return r.top >= head.bottom - 1 && r.bottom <= a.top + 1;
      })
    )
    .toBe(true);
  // галочка — во всю строку, по ней легко попасть пальцем
  const box = await page.locator('#cityCountryAsk').boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(40);
  await expectNoErrors(errors);
});
