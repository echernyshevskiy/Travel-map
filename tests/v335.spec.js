// v3.35: мелкие замечания дизайн-разбора — слова и подписи, «Статистика» в шторке,
// «Другие форматы» в резервной копии, выбор GPX с клавиатуры, настоящий disabled у «Типа»,
// подписи краёв ленты лет, легенда без перелётов. Записи выдуманные; в версии для друзей —
// те же подписи.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, sampleEntries } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const base = { photos: [], purpose: 'tourism', status: 'visited', color: '#A6592E' };

test('«Хайкинг» стал «Поход», у токена и репозитория есть пояснения, GPX — «файл трека»', async ({ page }) => {
  const { errors } = await openApp(page);
  await expect(page.locator('#fieldActivity option[value="hiking"]')).toHaveText('Поход');
  // ключ данных прежний — подпись другая
  const labels = await page.evaluate(() => ACTIVITIES.map(a => a.key + ':' + a.ru));
  expect(labels).toContain('hiking:Поход');
  expect(await page.locator('body').innerText()).not.toContain('Хайкинг');
  const html = await page.locator('#syncConnectForm').innerHTML();
  expect(html).toContain('папка на GitHub');
  expect(html).toContain('пароль для приложения');
  expect(await page.locator('#gpxSourceFields label').first().innerText()).toContain('файл трека');
  await expectNoErrors(errors);
});

test('в версии для друзей: «Поход» и русское имя страны из импорта', async ({ page }) => {
  const entries = [{ ...base, id: 'g', type: 'country', name: 'Georgia', countryKey: 'Georgia', year: 2023, month: 5 }];
  const { errors } = await openApp(page, { build: 'friends', entries });
  expect(await page.evaluate(() => ACTIVITIES.find(a => a.key === 'hiking').ru)).toBe('Поход');
  expect(await page.evaluate(() => entryRowHtml(allEntries[0]))).toContain('Грузия');
  const names = await page.evaluate(() => passportPages().all.map(s => s.name));
  expect(names.length).toBeGreaterThan(0);
  for (const n of names) expect(n).toMatch(/[а-яё]/i);
  await expectNoErrors(errors);
});

test('английское имя страны из импорта в списке и на штампе — русское', async ({ page }) => {
  const entries = [
    { ...base, id: 'g', type: 'country', name: 'Georgia', countryKey: 'Georgia', year: 2023, month: 5 },
    { ...base, id: 't', type: 'city', name: 'Tbilisi', countryKey: 'Georgia', year: 2023, month: 5, lat: 41.7, lng: 44.8 }
  ];
  const { errors } = await openApp(page, { entries });
  const row = await page.evaluate(() => allEntries.map(e => entryRowHtml(e)));
  expect(row[0]).toContain('Грузия');
  expect(row[0]).not.toContain('>Georgia<');
  expect(row[1]).toContain('Tbilisi'); // название города своё — не трогаем
  expect(await page.evaluate(() => passportPages().all[0].name)).toBe('Грузия');
  await expectNoErrors(errors);
});

test('легенда: без перелётов строки о них нет, переключатель неактивен; строки об отсутствующем бледнее', async ({ page }) => {
  const entries = [{ ...base, id: 'c', type: 'city', name: 'Рим', countryKey: 'Italy', year: 2023, month: 5, lat: 41.9, lng: 12.5 }];
  const { errors } = await openApp(page, { entries });
  await expect(page.locator('#legendFlightsToggle')).toBeDisabled();
  await expect(page.locator('#legend [data-lg="flight"]')).toHaveAttribute('hidden', '');
  await expect(page.locator('#legend [data-lg="heart"]')).toHaveClass(/lg-absent/);
  await expect(page.locator('#legend [data-lg="plan"]')).toHaveClass(/lg-absent/);
  await expect(page.locator('#legend [data-lg="straight"]')).toHaveClass(/lg-absent/);
  await expectNoErrors(errors);
});

test('легенда: с перелётом переключатель живой, а «Источники» на телефоне — цель 44 px', async ({ page }, info) => {
  const { errors } = await openApp(page); // в образце есть перелёт
  const hasFlight = await page.evaluate(() => allEntries.some(isFlight));
  if (hasFlight) {
    await expect(page.locator('#legendFlightsToggle')).toBeEnabled();
    await expect(page.locator('#legendFlightsText')).toHaveText('Перелёт — точки по дуге');
  }
  if (isPhone(info)) {
    // легенда на телефоне свёрнута — смотрим на заданную цель, а не на размер на экране
    expect(await page.locator('#legendSourcesBtn').evaluate(b => parseFloat(getComputedStyle(b).minHeight))).toBeGreaterThanOrEqual(44);
  }
  await expectNoErrors(errors);
});

test('лента лет: подписи первого и последнего года и засечки', async ({ page }) => {
  const { errors } = await openApp(page);
  const years = await page.evaluate(() => timelineYears.slice());
  expect(years.length).toBeGreaterThan(1);
  await expect(page.locator('#tlEdgeFirst')).toHaveText(String(years[0]));
  await expect(page.locator('#tlEdgeLast')).toHaveText(String(years[years.length - 1]));
  expect(await page.locator('#timelineSliderBox').evaluate(b => b.style.getPropertyValue('--tl-n'))).toBe(String(years.length));
  await expectNoErrors(errors);
});

test('«Статистика» из «Ещё»: шторка называется «Статистика», подсвечена вкладка «Ещё»', async ({ page }, info) => {
  test.skip(!isPhone(info), 'шторка — только на телефоне');
  const { errors } = await openApp(page);
  await page.click('[data-mtab-btn="more"]');
  await page.click('#openStatsBtn');
  await expect(page.locator('#mnavSheetTitle')).toHaveText('Статистика');
  await expect(page.locator('[data-mtab-btn="more"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-mtab-btn="list"]')).toHaveAttribute('aria-selected', 'false');
  // «Список» после этого — записи (v3.47)
  await page.click('[data-mtab-btn="list"]');
  await expect(page.locator('#mnavSheetTitle')).toHaveText('Список');
  // переключили сами внутри «Списка» — выбор сохраняется, подсвечен «Список»
  await page.click('#listSwitch [data-lsw="stats"]');
  await page.click('[data-mtab-btn="list"]'); // повторное нажатие закрывает шторку, следующее открывает снова
  await page.click('[data-mtab-btn="list"]');
  await expect(page.locator('#mnavSheetTitle')).toHaveText('Статистика');
  await expect(page.locator('[data-mtab-btn="list"]')).toHaveAttribute('aria-selected', 'true');
  await page.click('#listSwitch [data-lsw="entries"]');
  await expect(page.locator('#mnavSheetTitle')).toHaveText('Список');
  await expectNoErrors(errors);
});

test('резервная копия: одна главная кнопка, остальное — в «Других форматах», один вход загрузки', async ({ page }) => {
  const { errors } = await openApp(page);
  expect(await page.locator('#backupSection .save-btn').count()).toBe(1);
  expect(await page.locator('#backupSection #exportBtn').count()).toBe(1);
  const more = page.locator('#backupMore');
  expect(await more.evaluate(d => d.open)).toBe(false);
  expect(await more.locator('button').count()).toBe(4); // CSV, XLSX, GPX, KML
  expect(await page.locator('#importBtn').count()).toBe(1);
  await expectNoErrors(errors);
});

test('выбор GPX — настоящая кнопка: с клавиатуры открывает выбор файла, ошибка ставит на неё фокус', async ({ page }, info) => {
  const { errors } = await openApp(page);
  if (isPhone(info)) await page.click('[data-mtab-btn="add"]');
  else await page.click('#stab-add');
  await page.click('.type-btn[data-type="route"]');
  const drop = page.locator('#fileDrop');
  expect(await drop.evaluate(b => b.tagName)).toBe('BUTTON');
  await drop.focus();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]);
  expect(chooser.isMultiple()).toBe(true);
  // «Сохранить» без файла — подсказка и фокус на кнопке выбора
  await page.click('#saveBtn');
  await expect(page.locator('#fileDropError')).toContainText('Загрузите один или несколько GPX-файлов');
  await expect(drop).toBeFocused();
  await expectNoErrors(errors);
});

// v3.41: город и страну можно поменять местами, маршрут — перевести в них
test('при правке записи недоступны только типы, в которые не перевести', async ({ page }, info) => {
  const { errors } = await openApp(page);
  if (isPhone(info)) await page.click('[data-mtab-btn="list"]');
  else await page.click('#stab-list');
  await page.locator('.entry-row [data-act="edit"]').first().click();
  const active = await page.locator('.type-btn[data-type].active').getAttribute('data-type');
  const off = active === 'route' ? [] : ['route'];
  for (const t of ['country', 'city', 'route']) {
    if (off.includes(t)) await expect(page.locator(`.type-btn[data-type="${t}"]`)).toBeDisabled();
    else await expect(page.locator(`.type-btn[data-type="${t}"]`)).toBeEnabled();
  }
  await expect(page.locator('#typeLockedHint')).toBeVisible({ visible: off.length > 0 });
  // отмена правки — типы снова доступны
  await page.click('#cancelEditBtn');
  for (const t of ['country', 'city', 'route']) await expect(page.locator(`.type-btn[data-type="${t}"]`)).toBeEnabled();
  await expectNoErrors(errors);
});

test('«Список»: подсказка поиска не повторяет записи под ней, поиск не сворачивается', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: sampleEntries() });
  if (isPhone(info)) await page.click('[data-mtab-btn="list"]');
  else await page.click('#stab-list');
  // поиск — не под сворачиваемым заголовком
  expect(await page.locator('#mnavSearchSection .section-title').count()).toBe(0);
  await page.locator('#globalSearch').click();
  await page.locator('#globalSearch').pressSequentially('м', { delay: 20 });
  await page.locator('#globalSearch').pressSequentially('о', { delay: 20 });
  const sug = page.locator('#worldSuggest');
  await expect(sug).toBeVisible();
  await expect(sug.locator('.ws-own')).toHaveCount(0);
  await expect(sug.locator('.ws-head').first()).toContainText('Ваши записи');
  await expectNoErrors(errors);
});

test('год в строке «Поездок» не повторяется, если он уже на оттиске', async ({ page }) => {
  const { errors } = await openApp(page);
  const r = await page.evaluate(() => ({
    same: tripMetaLine({ name: 'Грузия', years: '2023', stampYear: '2023', places: 3, countries: 1 }),
    range: tripMetaLine({ name: 'Грузия', years: '2022–2023', stampYear: '2023', places: 3, countries: 1 })
  }));
  expect(r.same).toBe('3 записи · 1 страна');
  expect(r.range).toBe('2022–2023 · 3 записи · 1 страна');
  await expectNoErrors(errors);
});

test('бег быстрее 2:00 /км — не «лучший темп года», а замечание в «Проверке данных»', async ({ page }) => {
  const run = (id, min, km) => ({
    ...base,
    id,
    type: 'route',
    name: 'Пробежка ' + id,
    activity: 'running',
    year: 2023,
    month: 5,
    distanceKm: km,
    durationMin: min,
    waypointNames: [],
    coords: [],
    lat: 55,
    lng: 37
  });
  const entries = [run('ok', 30, 5), run('odd', 0.33 * 5, 5)]; // 6:00 /км и 0:33 /км
  const { errors } = await openApp(page, { entries });
  const r = await page.evaluate(() => {
    const d = computeDiagnostics();
    return { odd: d.oddPace.map(e => e.id), best: computeRecap(2023).bestRun && computeRecap(2023).bestRun.id };
  });
  expect(r.odd).toEqual(['odd']);
  expect(r.best).toBe('ok');
  await expectNoErrors(errors);
});

test('компания в карточке места — фраза, а не одинокое «Друзья»', async ({ page }) => {
  const entries = [{ ...base, id: 'f', type: 'city', name: 'Рим', countryKey: 'Italy', year: 2023, month: 5, lat: 41.9, lng: 12.5, company: 'friends' }];
  const { errors } = await openApp(page, { entries });
  expect(await page.evaluate(() => companyPhrase('friends'))).toBe('с друзьями');
  expect(await page.evaluate(() => companyPhrase('alone'))).toBe('в одиночку');
  expect(await page.evaluate(() => entryRowHtml(allEntries[0]))).toContain('с друзьями');
  await expectNoErrors(errors);
});
