// v3.30: год в «Фильтрах» и лента лет больше не спорят; «Проверка данных» без
// ложных пар и с «Отметить все» (повторный разбор 06.12: F1, FF4, F2, F3).
// 1. Год выбран в «Фильтрах» — лента стоит на «Все годы», неактивна и вместо
//    подписи показывает ярлык «Фильтр: 2019 ✕»; ✕ снимает год. Над лентой второго
//    ярлыка года нет. То же в версии для друзей.
// 2. Лента не на «Все годы» — счётчик «Фильтров» говорит, что видно сейчас, и
//    называет ленту («Показано 5 из 9 — лента лет: К 2022 году · Все годы»).
// 3. Похожие названия: разные числа («Поход 2015» / «Поход 2016») — не пара;
//    «Это разные поездки» прячет пару навсегда — и после замены данных (импорт,
//    синхронизация). Длинный раздел свёрнут после пяти строк: «Показать ещё N».
// 4. «Отметить все (N)» у «страна за год не отмечена» — одна запись в хранилище,
//    одна перестройка карты и одна отмена на всю пачку.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const PHONE = { width: 375, height: 812 };
async function open(page, info, opts) {
  if (isPhone(info)) await page.setViewportSize(PHONE);
  const r = await openApp(page, opts);
  // на телефоне лента может быть свёрнута в «Годы» — разворачиваем
  await page.evaluate(() => setTimelineFolded(false));
  return r;
}
async function showFilters(page, info) {
  await page.click(isPhone(info) ? '[data-mtab-btn="filters"]' : '#stab-filters');
  await page.waitForTimeout(300);
}
async function backToMap(page, info) {
  if (isPhone(info)) await page.click('#mnavCloseBtn');
}
const setYear = (page, year) =>
  page.evaluate(y => {
    const s = document.getElementById('timelineSlider');
    s.value = String(timelineYears.indexOf(y));
    s.dispatchEvent(new Event('input', { bubbles: true }));
  }, year);

// ---------- 1. год в «Фильтрах» и лента лет ----------
for (const build of ['edit', 'friends'])
  test(`${build === 'friends' ? 'версия для друзей' : 'основная'}: год в «Фильтрах» — на ленте «Фильтр: год ✕», лента неактивна`, async ({ page }, info) => {
    const { errors } = await open(page, info, { build });
    const years = await page.evaluate(() => timelineYears.slice());
    expect(years.length).toBeGreaterThan(2);
    const y = years[1];
    const label = page.locator('#timelineFilterBtn');
    await expect(label).toBeHidden();
    await expect(page.locator('#timelineYearLabel')).toHaveText('Все годы');
    await showFilters(page, info);
    await page.locator('#yearChips .chip', { hasText: String(y) }).click();
    await backToMap(page, info);
    // ярлык вместо «Все годы»; ползунок, ▶ и режим выключены
    await expect(label).toBeVisible();
    await expect(label).toContainText(`Фильтр: ${y}`);
    await expect(label).toContainText('✕');
    await expect(label).toHaveAttribute('aria-label', `Фильтр года: ${y}. Снять фильтр`);
    await expect(page.locator('#timelineYearLabel')).toBeHidden();
    await expect(page.locator('#timelineSlider')).toBeDisabled();
    await expect(page.locator('#timelinePlayBtn')).toBeDisabled();
    for (const b of await page.locator('.tl-mode-btn').all()) await expect(b).toBeDisabled();
    await expect(page.locator('#timelineBar')).toHaveClass(/tl-locked/);
    // лента стоит на «Все годы» — фильтр один решает, что видно
    expect(await page.evaluate(() => timelineCurrentYear())).toBeUndefined();
    const shown = await page.evaluate(() => mapShown.list.map(e => e.year));
    expect(shown.length).toBeGreaterThan(0);
    expect(new Set(shown)).toEqual(new Set([y]));
    // второго ярлыка года над лентой нет
    await expect(page.locator('#mapFilterBar .mf-chip', { hasText: String(y) })).toHaveCount(0);
    // ярлык с полем касания не меньше 44 px (видимая бумажка ниже — поле добирает ::before)
    const hit = await label.evaluate(el => {
      const r = el.getBoundingClientRect();
      const b = getComputedStyle(el, '::before');
      return r.height - parseFloat(b.top) - parseFloat(b.bottom);
    });
    expect(hit).toBeGreaterThanOrEqual(44);
    // ✕ снимает год: лента снова активна, «Все годы»
    await label.click();
    await expect(label).toBeHidden();
    await expect(page.locator('#timelineYearLabel')).toHaveText('Все годы');
    await expect(page.locator('#timelineSlider')).toBeEnabled();
    await expect(page.locator('#timelinePlayBtn')).toBeEnabled();
    expect(await page.evaluate(() => activeYears.size)).toBe(0);
    await expect(page.locator('#timelineBar')).not.toHaveClass(/tl-locked/);
    await expectNoErrors(errors);
  });

test('год в фильтре при перемотанной ленте — лента возвращается на «Все годы»; ▶ не запускается', async ({ page }, info) => {
  const { errors } = await open(page, info);
  const years = await page.evaluate(() => timelineYears.slice());
  await setYear(page, years[0]);
  await expect(page.locator('#timelineAllBtn')).toBeVisible();
  await page.evaluate(
    y => {
      activeYears.add(y);
      buildYearChips();
      applyFilters();
    },
    years[years.length - 1]
  );
  expect(await page.evaluate(() => timelineCurrentYear())).toBeUndefined();
  await expect(page.locator('#timelineAllBtn')).toBeHidden();
  // ▶ при фильтре не играет, даже если вызвать напрямую
  await page.evaluate(() => startTimelinePlay());
  expect(await page.evaluate(() => timelinePlaying)).toBe(false);
  // несколько лет — перечнем
  await page.evaluate(y => {
    activeYears.add(y);
    buildYearChips();
    applyFilters();
  }, years[0]);
  await expect(page.locator('#timelineFilterBtn')).toContainText(`Фильтр: ${years[0]}, ${years[years.length - 1]}`);
  await expectNoErrors(errors);
});

test('свёрнутая лента: год из фильтра — на кнопке «Годы» и ярлыком над картой', async ({ page }, info) => {
  test.skip(!isPhone(info), 'сворачивается только на тесной карте');
  const { errors } = await open(page, info);
  const y = await page.evaluate(() => timelineYears[1]);
  await page.evaluate(() => setTimelineFolded(true));
  await page.evaluate(y => {
    activeYears.add(y);
    buildYearChips();
    applyFilters();
  }, y);
  const openBtn = page.locator('#timelineOpenBtn');
  await expect(openBtn).toHaveText(String(y));
  await expect(openBtn).toHaveAttribute('aria-label', new RegExp(`^Фильтр года: ${y}`));
  // лента не видна — ярлык года в строке над ней остаётся
  await expect(page.locator('#mapFilterBar .mf-chip', { hasText: String(y) })).toBeVisible();
  // развернули — ярлык переезжает на ленту
  await openBtn.click();
  await expect(page.locator('#timelineFilterBtn')).toBeVisible();
  await expect(page.locator('#mapFilterBar .mf-chip', { hasText: String(y) })).toHaveCount(0);
  await expectNoErrors(errors);
});

// ---------- 2. честный счётчик «Фильтров» ----------
test('лента не на «Все годы» — счётчик «Фильтров» говорит, что видно, и возвращает все годы', async ({ page }, info) => {
  const { errors } = await open(page, info);
  const total = await page.evaluate(() => allEntries.length);
  const count = page.locator('#filterCount');
  const years = await page.evaluate(() => timelineYears.slice());
  const y = years[Math.floor(years.length / 2)];
  await setYear(page, y);
  await showFilters(page, info);
  const shown = await page.evaluate(y => allEntries.filter(e => e.year <= y).length, y);
  expect(shown).toBeLessThan(total);
  await expect(count).toContainText(new RegExp(`Показано ${shown} из ${total} \\(.+\\) — лента лет: К ${y} году`));
  await expect(count).not.toContainText('Всего');
  await expect(count).toBeInViewport();
  // с фильтром — пересечение фильтра и ленты, то же число, что на карте
  await page.evaluate(() => {
    activeLayerTypes.delete('route');
    applyFilters();
  });
  const both = await page.evaluate(() => mapShown.list.length);
  await expect(count).toContainText(new RegExp(`Показано ${both} из ${total} \\(.+\\) — лента лет`));
  await page.evaluate(() => {
    activeLayerTypes.add('route');
    applyFilters();
  });
  // «Все годы» прямо в счётчике
  await count.locator('[data-tl-all]').click();
  await expect(count).toHaveText(new RegExp(`^Всего ${total} \\S+( \\(.+\\))?$`));
  expect(await page.evaluate(() => timelineCurrentYear())).toBeUndefined();
  await expectNoErrors(errors);
});

// ---------- 3–4. «Проверка данных» ----------
const city = (id, name, year, month, countryKey, lat, lng, trip) => ({
  id,
  type: 'city',
  name,
  year,
  month,
  lat,
  lng,
  countryKey,
  color: '#3F5240',
  status: 'visited',
  purpose: 'tourism',
  photos: [],
  notes: '',
  trip
});
// поездки «Поход 2001» … «Поход 2030»: раньше — сотни ложных пар
function numberedTrips() {
  const out = [];
  for (let i = 0; i < 30; i++) out.push(city('n' + i, 'Место ' + (i + 1), 2001 + (i % 20), 5, 'Russia', 55 + i * 0.3, 37 + i * 0.3, `Поход ${2001 + i}`));
  // настоящая опечатка — пара остаётся
  out.push(city('g1', 'Тбилиси', 2019, 6, 'Georgia', 41.7, 44.8, 'Грузия 2019'));
  out.push(city('g2', 'Батуми', 2019, 6, 'Georgia', 41.6, 41.6, 'Грузя 2019'));
  return out;
}
async function openDiag(page) {
  await page.evaluate(() => {
    renderDiagnostics();
    document.getElementById('diagnosticsModal').style.display = 'flex';
  });
}
const tripSection = page => page.locator('.diag-section:not(.diag-clean)', { hasText: 'Похожие названия поездок' });

test('похожие названия поездок: разные числа — не пара; «Это разные поездки» — навсегда', async ({ page }, info) => {
  test.skip(isPhone(info), 'достаточно одной раскладки');
  const { errors } = await openApp(page, { entries: numberedTrips(), races: [] });
  const pairs = await page.evaluate(() => computeDiagnostics().similarTripPairs);
  expect(pairs).toEqual([['Грузия 2019', 'Грузя 2019']]);
  await openDiag(page);
  const sec = tripSection(page);
  await expect(sec.locator('.diag-row')).toHaveCount(1);
  await sec.getByRole('button', { name: 'Это разные поездки' }).click();
  await expect(tripSection(page)).toHaveCount(0);
  // данные заменили целиком (как импорт или синхронизация) — пара не вернулась
  await page.evaluate(() => {
    localStorage.setItem('travel-map-data', JSON.stringify({ entries: allEntries.map(e => ({ ...e, id: e.id + '_imp' })), tripMeta: {}, races: [] }));
  });
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  expect(await page.evaluate(() => allEntries[0].id)).toMatch(/_imp$/);
  expect(await page.evaluate(() => computeDiagnostics().similarTripPairs.length)).toBe(0);
  // «Показать скрытое» возвращает
  await openDiag(page);
  await page.click('#restorePairsBtn');
  await expect(tripSection(page).locator('.diag-row')).toHaveCount(1);
  await expectNoErrors(errors);
});

test('значок проверки: ложные пары не считаются; ржавое — только новое', async ({ page }, info) => {
  test.skip(isPhone(info), 'достаточно одной раскладки');
  const { errors } = await openApp(page, { entries: numberedTrips(), races: [] });
  const keys = await page.evaluate(() => diagKeysOf(computeDiagnostics()).length);
  // 30 поездок с числами дали бы десятки пар; осталось немного настоящих замечаний
  expect(keys).toBeLessThan(10);
  const badge = page.locator('#openDiagnosticsBtn .diag-badge');
  await expect(badge).toHaveClass(/is-quiet/); // первый подсчёт — точка отсчёта (v3.27)
  // новая опечатка — ржавое число: только новые замечания, не все
  await page.evaluate(async () => {
    allEntries.push({ ...allEntries.find(e => e.id === 'g1'), id: 'g3', name: 'Мцхета', trip: 'Грузиия 2019' });
    await saveData();
    rebuildAll();
  });
  await expect(badge).not.toHaveClass(/is-quiet/);
  const after = await page.evaluate(() => diagKeysOf(computeDiagnostics()).length);
  expect(after).toBeGreaterThan(keys);
  await expect(badge).toHaveText(String(after - keys));
  await expectNoErrors(errors);
});

// страна за год не отмечена: 8 разных стран за 2018 год без записи «Страна»
const COUNTRIES = ['France', 'Italy', 'Spain', 'Germany', 'Austria', 'Portugal', 'Greece', 'Netherlands'];
function missingCountries() {
  return COUNTRIES.map((k, i) => city('m' + i, 'Город ' + (i + 1), 2018, 4, k, 40 + i, 2 + i * 2));
}
const missSection = page => page.locator('.diag-section:not(.diag-clean)', { hasText: 'страна за этот год не отмечена' });

// восемь городов, записанных не в той стране, — раздел из восьми строк
const wrongCountry = () => COUNTRIES.map((k, i) => city('w' + i, 'Город ' + (i + 1), 2018, 4, 'France', 52.5 + i * 0.05, 13.4));

test('длинный раздел свёрнут после пяти строк — «Показать ещё N»', async ({ page }, info) => {
  const { errors } = await open(page, info, { entries: wrongCountry(), races: [] });
  await openDiag(page);
  const section = () => page.locator('.diag-section:not(.diag-clean)', { hasText: 'Несовпадение сохранённой и фактической страны' });
  const sec = section();
  await expect(sec.locator('.diag-count-badge')).toHaveText('8');
  await expect(sec.locator('.diag-row:visible')).toHaveCount(5);
  const more = sec.locator('.diag-show-more');
  await expect(more).toHaveText('Показать ещё 3');
  expect((await more.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await more.click();
  await expect(sec.locator('.diag-row:visible')).toHaveCount(8);
  await expect(more).toHaveCount(0);
  // фокус — на первую открывшуюся строку
  expect(await page.evaluate(() => [...document.activeElement.closest('.diag-list').children].indexOf(document.activeElement.closest('.diag-row')))).toBe(5);
  // после исправления раздел остаётся развёрнутым
  await sec.locator('[data-fixcountry-idx="0"]').click();
  await expect(section().locator('.diag-row:visible')).toHaveCount(7);
  await expectNoErrors(errors);
});

test('«Отметить все (N)»: одна запись в хранилище, одна перестройка, одна отмена', async ({ page }, info) => {
  const { errors } = await open(page, info, { entries: missingCountries(), races: [] });
  await openDiag(page);
  const btn = missSection(page).locator('#addAllCountriesBtn');
  await expect(btn).toHaveText('Отметить все (8)');
  await page.evaluate(() => {
    // перестройку считаем по её замеру (perfStep('rebuild') пишет в __tmPerf.rebuild)
    window.__calls = { rebuild: 0, setData: 0 };
    window.__tmPerf = new Proxy(window.__tmPerf || {}, {
      set(t, k, v) {
        if (k === 'rebuild') window.__calls.rebuild++;
        t[k] = v;
        return true;
      }
    });
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'travel-map-data') window.__calls.setData++;
      return set.call(this, k, v);
    };
  });
  await btn.click();
  await expect(missSection(page)).toHaveCount(0);
  const calls = await page.evaluate(() => window.__calls);
  expect(calls).toEqual({ rebuild: 1, setData: 1 });
  const countries = await page.evaluate(() => allEntries.filter(e => e.type === 'country' && e.year === 2018).map(e => e.countryKey));
  expect(countries.sort()).toEqual(COUNTRIES.slice().sort());
  await expect(page.locator('#toast')).toContainText('Отмечено стран за годы: 8');
  // одна отмена откатывает всю пачку, и находки возвращаются в открытое окно
  await page.click('#undoDeleteBtn');
  await expect(missSection(page).locator('#addAllCountriesBtn')).toHaveText('Отметить все (8)');
  expect(await page.evaluate(() => allEntries.filter(e => e.type === 'country').length)).toBe(0);
  await expect(page.locator('#toast')).toContainText('Отменено: отметку стран (8)');
  await expectNoErrors(errors);
});

test('версия для друзей: ярлык года на ленте, а «Отметить все» нет', async ({ page }, info) => {
  test.skip(isPhone(info), 'достаточно одной раскладки');
  const { errors } = await open(page, info, { build: 'friends' });
  await page.evaluate(() => {
    renderDiagnostics();
  });
  await expect(page.locator('#addAllCountriesBtn')).toHaveCount(0);
  await page.evaluate(() => {
    activeYears.add(timelineYears[0]);
    buildYearChips();
    applyFilters();
  });
  await expect(page.locator('#timelineFilterBtn')).toBeVisible();
  await expectNoErrors(errors);
});
