// v3.22: замечания после финальной шлифовки (PR #72).
// 1. Сезон «Не указан» — по умолчанию; запись без месяца больше не становится «Летом».
// 2. Сообщества — из данных, а не вшитым списком клубов владельца; «+ своё сообщество».
// 3. Сообщение на компьютере — под шапкой, а не поверх её кнопок.
// 4. Квиз — наборы без вопросов («· 0») не показываются.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { openApp, sampleEntries, expectNoErrors } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const PHONE = { width: 412, height: 860 };
async function open(page, info, opts) {
  if (isPhone(info)) await page.setViewportSize(PHONE);
  return openApp(page, opts);
}
// форма «Добавить»; на телефоне нажатие на уже открытую вкладку закрыло бы шторку
async function openAdd(page, info) {
  if (await page.locator('#saveBtn').isVisible()) return;
  await page.click(isPhone(info) ? '[data-mtab-btn="add"]' : '#stab-add');
  await expect(page.locator('#saveBtn')).toBeVisible();
}
async function openMore(page) {
  if ((await page.locator('#formMoreToggle').getAttribute('aria-expanded')) !== 'true') await page.click('#formMoreToggle');
  await expect(page.locator('#fieldSeason')).toBeVisible();
}
async function addCountry(page, query, name) {
  await page.locator('.type-btn[data-type="country"]').click();
  await page.fill('#countrySearch', query);
  await page.locator('#countrySuggest .suggest-item', { hasText: name }).first().click();
  await page.locator('#saveBtn').click();
}
const entryOf = (page, key) => page.evaluate(k => allEntries.find(e => e.countryKey === k), key);
const optionTexts = (page, sel) => page.locator(sel + ' option').allTextContents();
const city = (id, name, extra = {}) => ({
  id,
  type: 'city',
  name,
  year: 2024,
  month: 5,
  lat: 50 + id.length,
  lng: 30 + id.length,
  countryKey: 'Russia',
  color: '#3F5240',
  photos: [],
  status: 'visited',
  purpose: 'tourism',
  ...extra
});

// ---------- 1. Сезон «Не указан» ----------
test('сезон: без месяца — «Не указан», в «Лето» не попадает; с месяцем — сезон из месяца', async ({ page }, info) => {
  const { errors } = await open(page, info, { entries: [] });
  await openAdd(page, info);
  await openMore(page);
  await expect(page.locator('#fieldSeason')).toHaveValue('');
  await expect(page.locator('#fieldSeason option').first()).toHaveText('Не указан');
  // без месяца: сезона в записи нет
  await addCountry(page, 'Финл', 'Финляндия');
  await expect.poll(() => entryOf(page, 'Finland')).toBeTruthy();
  const fin = await entryOf(page, 'Finland');
  expect(fin.month).toBeUndefined();
  expect(fin.season).toBeUndefined();
  // с месяцем: сезон подставляется из месяца
  await openAdd(page, info);
  await openMore(page);
  await page.selectOption('#fieldMonth', '1');
  await expect(page.locator('#fieldSeason')).toHaveValue('winter');
  await addCountry(page, 'Норв', 'Норвегия');
  await expect.poll(() => entryOf(page, 'Norway')).toBeTruthy();
  expect((await entryOf(page, 'Norway')).season).toBe('winter');
  // статистика по сезонам, тип путешественника, значки паспорта: запись без сезона — не «Лето»
  const stats = await page.evaluate(() => ({
    summer: allEntries.filter(e => e.season === 'summer').length,
    // портрет строится от трёх записей — третья тоже без сезона
    favorite: travelerProfile([...allEntries, { ...allEntries[0], id: 'x3' }], { homeKey: HOME_COUNTRY_KEY }).facts.favoriteSeason,
    badges: computeBadges()
      .filter(b => b.mark === '❋')
      .map(b => b.note)
  }));
  expect(stats.summer).toBe(0);
  expect(stats.favorite).toBe('winter');
  expect(stats.badges.join(' ')).not.toContain('Лето');
  // фильтр «Сезон»: только «Зима», и выбор её не роняет приложение
  const chips = page.locator('#seasonChips .chip');
  await expect(chips).toHaveText(['Все', 'Зима']);
  await page.evaluate(() => {
    activeSeasons.add('winter');
    applyFilters();
  });
  expect(await page.evaluate(() => allEntries.filter(passesFilter).map(e => e.countryKey))).toEqual(['Norway']);
  await expectNoErrors(errors);
});

test('сезон: сохранённая запись без сезона при правке остаётся без него; старые записи не меняются', async ({ page }, info) => {
  const old = city('ci_old', 'Казань', { season: 'summer', month: undefined });
  const none = city('ci_none', 'Тверь', { month: undefined });
  const { errors } = await open(page, info, { entries: [old, none] });
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'ci_none')));
  await openMore(page);
  await expect(page.locator('#fieldSeason')).toHaveValue('');
  await page.fill('#fieldNotes', 'правка');
  await page.click('#saveBtn');
  await expect.poll(() => page.evaluate(() => allEntries.find(e => e.id === 'ci_none').notes)).toBe('правка');
  const after = await page.evaluate(() => allEntries.map(e => [e.id, e.season || null]));
  expect(after).toEqual([
    ['ci_old', 'summer'],
    ['ci_none', null]
  ]);
  await expectNoErrors(errors);
});

// ---------- 2. Сообщества из данных ----------
test('сообщества: у пустой карты чужих клубов нет; своё сохраняется, видно в фильтре и переживает экспорт и импорт', async ({ page, context }, info) => {
  const { errors } = await open(page, info, { entries: [] });
  await openAdd(page, info);
  await openMore(page);
  await page.selectOption('#fieldCompany', 'group');
  expect(await optionTexts(page, '#fieldCommunity')).toEqual(['Не указано', '+ своё сообщество']);
  await expect(page.locator('#communityNewRow')).toBeHidden();
  await page.selectOption('#fieldCommunity', '__new__');
  await expect(page.locator('#fieldCommunityNew')).toBeVisible();
  await expect(page.locator('#fieldCommunityNew')).toBeFocused();
  const NAME = 'Клуб «Ветер» <b>и</b> друзья';
  await page.fill('#fieldCommunityNew', '  ' + NAME + '  ');
  await addCountry(page, 'Финл', 'Финляндия');
  await expect.poll(() => entryOf(page, 'Finland')).toBeTruthy();
  expect((await entryOf(page, 'Finland')).community).toBe(NAME);
  // после сохранения своё сообщество — уже вариант списка и остаётся выбранным
  await openAdd(page, info);
  await openMore(page);
  await expect(page.locator('#fieldCommunity')).toHaveValue(NAME);
  expect(await optionTexts(page, '#fieldCommunity')).toEqual(['Не указано', NAME, '+ своё сообщество']);
  await expect(page.locator('#communityNewRow')).toBeHidden();
  // вторая запись без сообщества — в фильтре появляется группа «Сообщество»
  await page.selectOption('#fieldCompany', 'alone');
  await addCountry(page, 'Норв', 'Норвегия');
  await expect.poll(() => entryOf(page, 'Norway')).toBeTruthy();
  expect((await entryOf(page, 'Norway')).community).toBeUndefined();
  await expect(page.locator('#communityChips .chip')).toHaveText(['Все', NAME]);
  await page.evaluate(() => document.querySelectorAll('#communityChips .chip')[1].click());
  expect(await page.evaluate(() => allEntries.filter(passesFilter).map(e => e.countryKey))).toEqual(['Finland']);
  // название — текстом, а не разметкой: в списке, карточке и таблице
  expect(await page.evaluate(() => entryRowHtml(allEntries[0]))).toContain('Клуб «Ветер» &lt;b&gt;и&lt;/b&gt; друзья');
  expect(await page.evaluate(() => buildPopup(allEntries[0]))).not.toContain('<b>и</b>');
  // экспорт → импорт в пустую карту: сообщество на месте и в фильтре
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('exportBtn').click())]);
  const data = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  expect(data.entries.find(e => e.countryKey === 'Finland').community).toBe(NAME);
  const file = path.join(os.tmpdir(), `v322-backup-${info.project.name}.json`);
  fs.writeFileSync(file, JSON.stringify(data));
  const page2 = await context.newPage();
  const { errors: errors2 } = await open(page2, info, { entries: [] });
  await page2.setInputFiles('#importInput', file);
  await page2.evaluate(() => document.getElementById('importModeAdd').click());
  await expect.poll(() => page2.evaluate(() => allEntries.length)).toBe(2);
  expect(await page2.evaluate(() => allEntries.find(e => e.countryKey === 'Finland').community)).toBe(NAME);
  await expect(page2.locator('#communityChips .chip')).toHaveText(['Все', NAME]);
  // и проверка данных не считает его ошибкой
  expect(
    await page2.evaluate(() => {
      const withClub = diagKeysOf(computeDiagnostics());
      const saved = allEntries.map(e => e.community);
      allEntries.forEach(e => delete e.community);
      const without = diagKeysOf(computeDiagnostics());
      allEntries.forEach((e, i) => saved[i] && (e.community = saved[i]));
      return JSON.stringify(withClub) === JSON.stringify(without);
    })
  ).toBe(true);
  await expectNoErrors(errors);
  await expectNoErrors(errors2);
});

test('сообщества: старые ключи показываются прежними названиями, в прежнем порядке', async ({ page }, info) => {
  const entries = [
    city('ci_a', 'Казань', { company: 'group', community: 'route_community' }),
    city('ci_b', 'Тверь', { company: 'group', community: 'sila_territorii' }),
    city('ci_c', 'Псков', { company: 'group', community: 'power_of_running' }),
    city('ci_d', 'Сочи', { company: 'alone' })
  ];
  const { errors } = await open(page, info, { entries });
  await openAdd(page, info);
  await openMore(page);
  await page.selectOption('#fieldCompany', 'group');
  expect(await optionTexts(page, '#fieldCommunity')).toEqual(['Не указано', 'Сила Территории', 'Power of Running', 'Route Community', '+ своё сообщество']);
  await expect(page.locator('#communityChips .chip')).toHaveText(['Все', 'Сила Территории', 'Power of Running', 'Route Community']);
  // в списке и при правке — название, значение в данных прежнее
  expect(await page.evaluate(() => entryRowHtml(allEntries.find(e => e.id === 'ci_b')))).toContain('Сила Территории');
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'ci_c')));
  await expect(page.locator('#fieldCommunity')).toHaveValue('power_of_running');
  // своё название, совпадающее со старым, не плодит второй вариант
  await page.selectOption('#fieldCommunity', '__new__');
  await page.fill('#fieldCommunityNew', 'сила территории');
  await page.click('#saveBtn');
  await expect.poll(() => page.evaluate(() => allEntries.find(e => e.id === 'ci_c').community)).toBe('sila_territorii');
  // список вариантов — из кэша по версии данных: тот же, пока данные не менялись
  expect(
    await page.evaluate(() => {
      const a = communityOpts();
      const same = a === communityOpts();
      rebuildAll();
      return same && communityOpts() !== a;
    })
  ).toBe(true);
  await expectNoErrors(errors);
});

test('сообщества в версии для друзей: фильтр и подписи по данным', async ({ page }, info) => {
  const { errors } = await open(page, info, { build: 'friends' });
  await page.evaluate(() => {
    allEntries[0].company = 'group';
    allEntries[0].community = 'Горный клуб';
    allEntries[1].company = 'group';
    allEntries[1].community = 'sila_territorii';
    rebuildAll();
  });
  await expect(page.locator('#communityChips .chip')).toHaveText(['Все', 'Сила Территории', 'Горный клуб']);
  await page.evaluate(() => document.querySelectorAll('#communityChips .chip')[2].click());
  expect(await page.evaluate(() => allEntries.filter(passesFilter).length)).toBe(1);
  await expectNoErrors(errors);
});

// ---------- 3. Сообщение на компьютере — под шапкой ----------
test('сообщение не закрывает кнопки шапки на компьютере, на телефоне — вверху', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await page.evaluate(() => toast('Сохранено: проверочное сообщение'));
  const t = await page.locator('#toast').boundingBox();
  if (isPhone(info)) {
    expect(t.y).toBeLessThan(40);
  } else {
    const header = await page.locator('body > header').boundingBox();
    expect(t.y).toBeGreaterThanOrEqual(header.y + header.height);
    const buttons = await page
      .locator('body > header button:visible, body > header a:visible, body > header input:visible')
      .evaluateAll(els => els.map(e => e.getBoundingClientRect().toJSON()));
    expect(buttons.length).toBeGreaterThan(3);
    const hit = buttons.filter(b => !(b.right <= t.x || t.x + t.width <= b.left || b.bottom <= t.y || t.y + t.height <= b.top));
    expect(hit).toEqual([]);
    // и сообщение с «Отменить» — тоже
    await page.evaluate(() => showUndoToast('Удалено: проверка'));
    const u = await page.locator('#toast').boundingBox();
    expect(u.y).toBeGreaterThanOrEqual(header.y + header.height);
  }
  await expectNoErrors(errors);
});

// ---------- 4. Квиз без пустых наборов ----------
test('квиз: наборов с нулём вопросов нет', async ({ page }, info) => {
  const { errors } = await open(page, info, { entries: [] });
  await page.evaluate(() => {
    quizSave({ ...quizStore(), mode: 'flag', set: 'visited' });
    document.getElementById('openQuizBtn').click();
  });
  const chips = page.locator('#quizBody [data-qset]');
  await page.click('#quizOptsBtn'); // v3.55: наборы — за строкой настроек
  await expect(chips.first()).toBeVisible();
  const texts = await chips.allTextContents();
  expect(texts.filter(s => /·\s*0$/.test(s))).toEqual([]);
  await expect(page.locator('#quizBody [data-qset].disabled')).toHaveCount(0);
  // выбранный пустой набор заменён доступным — «Начать» нажимается
  await expect(page.locator('#quizBody [data-qset].active')).toHaveCount(1);
  await expect(page.locator('#quizStartBtn')).toBeEnabled();
  // то же в регионах России
  await page.locator('[data-qmode="ruregion"]').click();
  const rtexts = await chips.allTextContents();
  expect(rtexts.filter(s => /·\s*0$/.test(s))).toEqual([]);
  await expect(page.locator('#quizBody [data-qset].disabled')).toHaveCount(0);
  await expectNoErrors(errors);
});
