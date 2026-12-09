// v3.26: шлифовка, часть A — то, что вело себя неправильно (повторный разбор 05.12).
// 1. Список следует не только за фильтрами, но и за лентой лет: показывает то же,
//    что карта, со строкой «К 2023 году · N из M · Все годы». Во время ▶ список не
//    перестраивается на каждом подшаге: скрытый — при открытии, видимый — раз в год.
// 2. Лента не на «Все годы» — на ней кнопка «Все годы»; свёрнутая «Годы» называет год.
// 3. «История»: активна карточка у линии чтения; нажатие или фокус — тоже.
// 4. Подсказки города закрываются при любом уходе из поля; низ формы — вплотную к краю шторки.
// 5. При правке вкладка «Добавить» не подсвечена (на компьютере — «Правка»).
// 6. В правке поле «Город» показывает место записи; «Добавить» — по-прежнему чистая форма.
// 7. Паспорт: овал «1%» не закрывает номер страницы; запись «Страна» без ключа
//    справочника печати не даёт, а «Проверка данных» связывает её по точному названию.
const { test, expect } = require('@playwright/test');
const { openApp, sampleEntries, expectNoErrors } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const PHONE = { width: 412, height: 860 };
async function open(page, info, opts) {
  if (isPhone(info)) await page.setViewportSize(PHONE);
  return openApp(page, opts);
}
async function showList(page, info) {
  if (isPhone(info)) await page.locator('[data-mtab-btn="list"]').click();
  else await page.click('#stab-list');
}
// ползунок ленты — на год (как пальцем: событие input)
const setYear = (page, year) =>
  page.evaluate(y => {
    const s = document.getElementById('timelineSlider');
    s.value = String(timelineYears.indexOf(y));
    s.dispatchEvent(new Event('input', { bubbles: true }));
  }, year);
const listYears = page => page.evaluate(() => [...document.querySelectorAll('#entryList .entry-year-head')].map(h => parseInt(h.firstChild.textContent, 10)));
const rowCount = page => page.locator('#entryList .entry-row').count();

// ---------- 1–2. список и лента лет ----------
for (const build of ['edit', 'friends'])
  test(`${build === 'friends' ? 'версия для друзей' : 'основная'}: список показывает то же, что карта, и «Все годы» возвращает всё`, async ({ page }, info) => {
    const { errors } = await open(page, info, { build });
    const total = await page.evaluate(() => allEntries.length);
    const years = await page.evaluate(() => timelineYears.slice());
    expect(years.length).toBeGreaterThan(2);
    const y = years[Math.floor(years.length / 2)];
    await showList(page, info);
    await expect(page.locator('#listTimeline')).toHaveCount(0);
    expect(await rowCount(page)).toBe(total);
    await setYear(page, y);
    // строка над списком: что показано и сколько из скольких
    const line = page.locator('#listTimeline');
    await expect(line).toBeVisible();
    const shown = await page.evaluate(y => allEntries.filter(e => e.year <= y).length, y);
    await expect(line).toContainText(`К ${y} году · ${shown} из ${total}`);
    expect(await rowCount(page)).toBe(shown);
    expect(Math.max(...(await listYears(page)))).toBeLessThanOrEqual(y);
    // то же, что на карте: число в сводке совпадает со счётом видимых записей
    expect(await page.evaluate(() => mapShown.list.length)).toBe(shown);
    // «Только этот год» — только этот год
    await page.evaluate(() => document.querySelector('.tl-mode-btn[data-mode="single"]').click());
    await expect(line).toContainText(`Только ${y}`);
    expect(await listYears(page)).toEqual([y]);
    // «Все годы» в строке — лента и список целиком
    await page.locator('#listTimeline [data-tl-all]').click();
    await expect(page.locator('#listTimeline')).toHaveCount(0);
    expect(await rowCount(page)).toBe(total);
    expect(await page.evaluate(() => timelineCurrentYear())).toBeUndefined();
    await page.evaluate(() => document.querySelector('.tl-mode-btn[data-mode="cumulative"]').click());
    await expectNoErrors(errors);
  });

test('лента не на «Все годы» — кнопка «Все годы» на ленте; на свёрнутой — год на кнопке', async ({ page }, info) => {
  // телефон: ползунок и режим — в раскрытой ленте (v3.40)
  await page.addInitScript(() => localStorage.setItem('travel-map-timeline-open', '1'));
  const { errors } = await open(page, info);
  const all = page.locator('#timelineAllBtn');
  if (isPhone(info)) await page.evaluate(() => setTimelineFolded(false));
  await expect(all).toBeHidden();
  const y = await page.evaluate(() => timelineYears[1]);
  await setYear(page, y);
  await expect(all).toBeVisible();
  // кнопка не налезает на соседей в шапке ленты
  const boxes = await page.evaluate(() =>
    ['#timelinePlayBtn', '.tl-text', '#timelineAllBtn', '#timelineFoldBtn']
      .map(s => document.querySelector(s))
      .filter(e => e && e.getClientRects().length)
      .map(e => e.getBoundingClientRect().toJSON())
  );
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].left).toBeGreaterThanOrEqual(boxes[i - 1].right - 0.5);
  const tapH = (await all.boundingBox()).height;
  expect(tapH).toBeGreaterThanOrEqual(isPhone(info) ? 44 : 40);
  if (isPhone(info)) {
    await page.evaluate(() => setTimelineFolded(true));
    await expect(page.locator('#timelineOpenBtn')).toHaveText(String(y));
    // кнопки карты остаются в одну строку
    const tops = await page.evaluate(() =>
      [...document.querySelectorAll('.map-controls .topo-toggle-btn')]
        .filter(b => b.getClientRects().length)
        .map(b => Math.round(b.getBoundingClientRect().top))
    );
    expect(new Set(tops).size).toBe(1);
    await page.evaluate(() => setTimelineFolded(false));
  }
  // с клавиатуры: фокус после нажатия — на ползунке, а не в никуда
  await all.focus();
  await page.keyboard.press('Enter');
  await expect(all).toBeHidden();
  expect(await page.evaluate(() => document.activeElement.id)).toBe('timelineSlider');
  expect(await page.evaluate(() => timelineCurrentYear())).toBeUndefined();
  await expect(page.locator('#timelineOpenBtn')).toHaveText('Годы');
  await expectNoErrors(errors);
});

test('после паузы ▶ лента остаётся на году (выбор не сбрасывается), «Все годы» видна', async ({ page }, info) => {
  const { errors } = await open(page, info);
  if (isPhone(info)) await page.evaluate(() => setTimelineFolded(false));
  await page.evaluate(() => document.getElementById('timelinePlayBtn').click());
  await page.waitForFunction(() => timelineIndex >= 1);
  await page.evaluate(() => document.getElementById('timelinePlayBtn').click());
  const y = await page.evaluate(() => timelineCurrentYear());
  expect(y).toBeDefined();
  await expect(page.locator('#timelineAllBtn')).toBeVisible();
  // ушли с карты и вернулись — лента там же
  await showList(page, info);
  await expect(page.locator('#listTimeline')).toBeVisible();
  if (isPhone(info)) await page.evaluate(() => mnavShow('map'));
  expect(await page.evaluate(() => timelineCurrentYear())).toBe(y);
  await expectNoErrors(errors);
});

// ▶ при скрытом и видимом списке: сколько раз список перерисован (его содержимое
// заменено целиком) и сколько раз за это время менялся набор на карте (подшаги)
async function countListRenders(page) {
  await page.evaluate(() => {
    window.__listRenders = 0;
    window.__steps = 0;
    new MutationObserver(rs => {
      if (rs.some(r => r.removedNodes.length)) window.__listRenders++;
    }).observe(document.getElementById('entryList'), { childList: true });
    let last = -1;
    const tick = () => {
      const n = mapShown.list.length;
      if (n !== last) {
        if (last >= 0) window.__steps++;
        last = n;
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
}
// записи по месяцам: у каждого года ленты — несколько подшагов
function monthlyEntries() {
  const out = [];
  for (let y = 2018; y <= 2021; y++)
    for (let m = 1; m <= 12; m += 2)
      out.push({
        id: `m${y}_${m}`,
        type: 'city',
        name: `Город ${y}-${m}`,
        year: y,
        month: m,
        lat: 40 + m,
        lng: 20 + (y - 2018) * 5,
        countryKey: 'Italy',
        color: '#3F5240',
        photos: [],
        purpose: 'tourism',
        status: 'visited'
      });
  return out;
}

test('телефон: ▶ при закрытой шторке список не трогает; открыли — список как на карте', async ({ page }, info) => {
  test.skip(!isPhone(info), 'шторка телефона');
  const { errors } = await open(page, info, { entries: monthlyEntries() });
  await countListRenders(page);
  await page.evaluate(() => document.getElementById('timelinePlayBtn').click());
  await page.waitForFunction(() => timelineIndex >= 2, null, { timeout: 10_000 });
  expect(await page.evaluate(() => window.__steps)).toBeGreaterThan(6);
  expect(await page.evaluate(() => window.__listRenders)).toBe(0);
  // пауза при закрытой шторке — список всё ещё не трогаем
  await page.evaluate(() => document.getElementById('timelinePlayBtn').click());
  expect(await page.evaluate(() => window.__listRenders)).toBe(0);
  await page.locator('[data-mtab-btn="list"]').click();
  expect(await page.evaluate(() => window.__listRenders)).toBe(1);
  const r = await page.evaluate(() => ({ rows: document.querySelectorAll('#entryList .entry-row').length, onMap: mapShown.list.length }));
  expect(r.rows).toBe(Math.min(r.onMap, 40));
  await expect(page.locator('#listTimeline')).toBeVisible();
  await expectNoErrors(errors);
});

test('компьютер: ▶ при открытом списке — список обновляется раз в год, а не на каждом подшаге', async ({ page }, info) => {
  test.skip(isPhone(info), 'список на компьютере виден рядом с картой');
  const { errors } = await open(page, info, { entries: monthlyEntries() });
  await showList(page, info);
  await countListRenders(page);
  await page.evaluate(() => document.getElementById('timelinePlayBtn').click());
  await page.waitForFunction(() => timelineIndex >= 3, null, { timeout: 10_000 });
  const r = await page.evaluate(() => ({ renders: window.__listRenders, steps: window.__steps, idx: timelineIndex }));
  expect(r.steps).toBeGreaterThan(r.renders * 2);
  expect(r.renders).toBeLessThanOrEqual(r.idx + 1);
  // пауза — список догоняет карту
  await page.evaluate(() => document.getElementById('timelinePlayBtn').click());
  const after = await page.evaluate(() => ({ rows: document.querySelectorAll('#entryList .entry-row').length, onMap: mapShown.list.length }));
  expect(after.rows).toBe(Math.min(after.onMap, 40));
  await expect(page.locator('#listTimeline')).toBeVisible();
  await expectNoErrors(errors);
});

test('«Показать в списке» для записи вне выбранных лет — подсказка про «Все годы»', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await setYear(page, 2021);
  await page.waitForFunction(() => timelineCurrentYear() === 2021);
  await page.evaluate(() => showEntryInList('c_am'));
  await expect(page.locator('#toast')).toContainText('Все годы');
  await expectNoErrors(errors);
});

// ---------- 3. «История» ----------
function storyTrip() {
  const base = { photos: [], purpose: 'tourism', status: 'visited', type: 'city', trip: 'Италия', color: '#3F5240', year: 2022, month: 6 };
  return [
    { ...base, id: 's1', name: 'Рим', lat: 41.9, lng: 12.5, tripOrder: 1, countryKey: 'Italy' },
    { ...base, id: 's2', name: 'Флоренция', lat: 43.77, lng: 11.25, tripOrder: 2, countryKey: 'Italy' },
    { ...base, id: 's3', name: 'Венеция', lat: 45.44, lng: 12.33, tripOrder: 3, countryKey: 'Italy' }
  ];
}
const activeStop = page => page.evaluate(() => [...document.querySelectorAll('#storyFeed .story-card')].findIndex(c => c.classList.contains('active')));
const storyAt = (page, i) =>
  page.waitForFunction(i => {
    const card = document.querySelectorAll('#storyFeed .story-card')[i];
    const c = storyMap.getCenter();
    return Math.abs(c.lat - +card.dataset.lat) < 0.05 && Math.abs(c.lng - +card.dataset.lng) < 0.05;
  }, i);

test('«История»: все карточки видны — активную меняет нажатие и Tab, мини-карта летит к ней', async ({ page }, info) => {
  test.skip(isPhone(info), 'на компьютере все три карточки видны целиком');
  const { errors } = await open(page, info, { entries: storyTrip() });
  await page.evaluate(() => openTripStory('Италия'));
  await expect(page.locator('#storyFeed .story-card').first()).toHaveClass(/active/);
  // три остановки помещаются целиком — прокручивать нечего
  expect(await page.evaluate(() => document.getElementById('storyFeed').scrollHeight - document.getElementById('storyFeed').clientHeight)).toBeLessThan(400);
  await page.locator('#storyFeed .story-card').nth(2).click();
  expect(await activeStop(page)).toBe(2);
  await storyAt(page, 2);
  await page.locator('#storyFeed .story-card').nth(1).focus();
  expect(await activeStop(page)).toBe(1);
  await storyAt(page, 1);
  await expectNoErrors(errors);
});

test('«История»: при прокрутке до конца активна последняя остановка', async ({ page }, info) => {
  const { errors } = await open(page, info, { entries: storyTrip() });
  await page.evaluate(() => openTripStory('Италия'));
  expect(await activeStop(page)).toBe(0);
  await page.evaluate(() => {
    const f = document.getElementById('storyFeed');
    f.style.scrollBehavior = 'auto';
    f.querySelectorAll('.story-card').forEach(c => (c.style.minHeight = '45vh'));
    f.scrollTop = f.scrollHeight;
  });
  await expect.poll(() => activeStop(page)).toBe(2);
  await storyAt(page, 2);
  await page.evaluate(() => (document.getElementById('storyFeed').scrollTop = 0));
  await expect.poll(() => activeStop(page)).toBe(0);
  await expectNoErrors(errors);
});

// ---------- 4. форма на телефоне ----------
test('телефон: подсказки города закрываются, когда курсор ушёл в другое поле без касания', async ({ page }, info) => {
  test.skip(!isPhone(info), 'форма телефона');
  const { errors } = await open(page, info);
  await page.locator('[data-mtab-btn="add"]').click();
  await page.locator('#citySearch').fill('Каз');
  await expect(page.locator('#citySuggest')).toBeVisible();
  await page.evaluate(() => document.getElementById('fieldYear').focus());
  await expect(page.locator('#citySuggest')).toBeHidden();
  // а касание подсказки по-прежнему выбирает город
  await page.locator('#citySearch').fill('Каз');
  await expect(page.locator('#citySuggest .suggest-item').first()).toBeVisible();
  await page.locator('#citySuggest .suggest-item').first().tap();
  await expect(page.locator('#citySelectedTag .selected-tag')).toBeVisible();
  await expect(page.locator('#citySuggest')).toBeHidden();
  await expectNoErrors(errors);
});

const footerGap = page =>
  page.evaluate(() => {
    const sb = document.getElementById('sidebar');
    sb.scrollTop = sb.scrollHeight;
    const s = sb.getBoundingClientRect();
    return Math.round(s.top + sb.clientTop + sb.clientHeight - document.getElementById('formActions').getBoundingClientRect().bottom);
  });

test('телефон: форма прокручена до конца — «Сохранить/Отмена» вплотную к краю шторки, и с клавиатурой', async ({ page }, info) => {
  test.skip(!isPhone(info), 'шторка телефона');
  const { errors } = await open(page, info);
  await page.locator('[data-mtab-btn="add"]').click();
  expect(Math.abs(await footerGap(page))).toBeLessThanOrEqual(1);
  // клавиатура: курсор в поле, окно 412 × 520 (как в v3.23)
  await page.locator('#fieldYear').click();
  await page.setViewportSize({ width: 412, height: 520 });
  await page.waitForFunction(() => document.body.classList.contains('mnav-typing'));
  expect(Math.abs(await footerGap(page))).toBeLessThanOrEqual(1);
  // кнопка «наверх» не ложится на «Сохранить»
  await expect(page.locator('#scrollTopBtn')).toBeHidden();
  await expectNoErrors(errors);
});

// ---------- 5–6. правка ----------
test('правка: вкладка «Добавить» не подсвечена, в поле «Город» — место записи; «Добавить» потом — чистая форма', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await showList(page, info);
  await page.locator('#entryList .entry-row[data-entry-id="ci_kz"] [data-act="edit"]').click();
  if (isPhone(info)) {
    await expect(page.locator('#mnavSheetTitle')).toHaveText('Правка отметки');
    expect(await page.locator('[data-mtab-btn][aria-selected="true"]').count()).toBe(0);
  } else {
    await expect(page.locator('#stab-add')).toHaveText('Правка');
  }
  const tag = page.locator('#citySelectedTag .selected-tag');
  await expect(tag).toContainText('Сейчас: Казань, Россия');
  await expect(page.locator('#citySearch')).toBeHidden();
  // сбросить отметку — страна и место записи остаются, пока не выбрано другое
  await tag.locator('button').click();
  await expect(page.locator('#citySearch')).toBeVisible();
  expect(await page.locator('#fieldCityCountry').inputValue()).toBe('Russia');
  await page.locator('#fieldName').fill('Казань (лето)');
  await page.locator('#saveBtn').click();
  const e = await page.evaluate(() => allEntries.find(x => x.id === 'ci_kz'));
  expect(e).toMatchObject({ name: 'Казань (лето)', lat: 55.79, lng: 49.12, countryKey: 'Russia' });
  // «Добавить» — чистая форма, и вкладка снова «Добавить»
  if (isPhone(info)) await page.evaluate(() => mnavShow('add'));
  else await page.click('#stab-add');
  await expect(page.locator('#citySelectedTag')).toBeEmpty();
  if (isPhone(info)) await expect(page.locator('[data-mtab-btn="add"]')).toHaveAttribute('aria-selected', 'true');
  else await expect(page.locator('#stab-add')).toHaveText('Добавить');
  await expectNoErrors(errors);
});

test('правка страны: в поле «Страна» — страна записи; отмена возвращает «Добавить»', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'c_am')));
  await expect(page.locator('#countrySelectedTag .selected-tag')).toContainText('Сейчас: Армения');
  await page.locator('#cancelEditBtn').click();
  await expect(page.locator('#countrySelectedTag')).toBeEmpty();
  await expect(page.locator('#stab-add')).toHaveText('Добавить');
  await expectNoErrors(errors);
});

// ---------- 7. паспорт ----------
test('паспорт: овал «1%» не закрывает номер страницы', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await page.evaluate(() => document.getElementById('openPassportBtn').click());
  await page.evaluate(() => {
    passportSpread = 1;
    renderPassport();
  });
  const r = await page.evaluate(() => {
    const p = document.querySelector('.pp-page.right.pp-bio-page');
    const o = p.querySelector('.pp-bio-oval').getBoundingClientRect();
    // каждая строка текста страницы, кроме самого овала
    const hits = [];
    const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) {
      if (!t.textContent.trim() || t.parentElement.closest('.pp-bio-oval')) continue;
      const rg = document.createRange();
      rg.selectNodeContents(t);
      for (const b of rg.getClientRects()) if (b.left < o.right && o.left < b.right && b.top < o.bottom && o.top < b.bottom) hits.push(t.textContent.trim());
    }
    return hits;
  });
  expect(r).toEqual([]);
  await expectNoErrors(errors);
});

test('паспорт и проверка данных: запись «Страна» без ключа справочника — без печати, связать по названию', async ({ page }, info) => {
  const base = { photos: [], purpose: 'tourism', status: 'visited', type: 'country', color: '#A6592E' };
  const entries = sampleEntries().concat([
    { ...base, id: 'nk_fr', name: 'Франция', year: 2019 },
    { ...base, id: 'nk_x', name: 'Страна Чудес', year: 2020 }
  ]);
  const { errors } = await open(page, info, { entries });
  const counts = () => page.evaluate(() => ({ stamps: passportPages().all.length, countries: visitedCountries().size }));
  const before = await counts();
  // печати — только у записей с ключом: 2 (Грузия, Армения), стран — с домом 3
  expect(before).toEqual({ stamps: 2, countries: 3 });
  await page.evaluate(() => document.getElementById('openDiagnosticsBtn').click());
  const section = page.locator('.diag-section', { hasText: 'Страна не связана со справочником' });
  await expect(section).toBeVisible();
  await expect(section.locator('.diag-row')).toHaveCount(2);
  await expect(section).toContainText('по названию страна не нашлась');
  await section.locator('[data-linkcountry]').click();
  expect(await page.evaluate(() => allEntries.find(e => e.id === 'nk_fr').countryKey)).toBe('France');
  // теперь и печать, и страна в счёте
  expect(await counts()).toEqual({ stamps: 3, countries: 4 });
  await expect(page.locator('.diag-section', { hasText: 'Страна не связана со справочником' }).locator('.diag-row')).toHaveCount(1);
  await expectNoErrors(errors);
});
