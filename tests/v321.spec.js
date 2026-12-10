// v3.21: финальная шлифовка по разборам 02.12 (обе версии).
// 1. «Статистика» — четыре блока с ведущим числом, пояснения видны строкой.
// 2. «Ещё» — значки в оттисках; «Год в путешествиях» — одно главное число оттиском.
// 3. Список — без прочерков, планы будущих лет после прошлого, строка компактнее.
// 4. Сообщения — вверху по центру, не на кнопках формы.
// 5. Паспорт — перелистнули, разворот с начала.
// 6. Значок «Проверка данных» — ржавый только для новых замечаний.
// 7. Умолчания формы маршрута — нейтральные, сохранённые записи не меняются.
// 8. Версия для друзей: квиз «Где был автор» первым; остановки без фото — штамп.
// 9. Картинка итогов — индикатор при смене вида, названия стран целиком.
// 10. Подвкладки статистики — намёк на прокрутку, «Свернуть всё» отдельной строкой.
const { test, expect } = require('@playwright/test');
const { openApp, sampleEntries, expectNoErrors } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const PHONE = { width: 412, height: 860 };
async function open(page, info, opts) {
  if (isPhone(info)) await page.setViewportSize(PHONE);
  return openApp(page, opts);
}
async function showList(page, info) {
  await page.click(isPhone(info) ? '[data-mtab-btn="list"]' : '#stab-list');
  await page.waitForTimeout(250);
}
async function showStats(page, info) {
  if (isPhone(info)) {
    await page.click('[data-mtab-btn="list"]');
    await page.click('[data-lsw="stats"]');
  } else await page.click('#stab-stats');
  await page.waitForTimeout(300);
}
const overlaps = (a, b) => !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);

// ---------- 1. «Статистика» ----------
test('статистика: четыре блока, в каждом одно ведущее число, пояснения на виду', async ({ page }, info) => {
  const flight = {
    id: 'fl1',
    type: 'route',
    activity: 'flight',
    name: 'Москва — Тбилиси',
    year: 2023,
    month: 5,
    status: 'visited',
    photos: [],
    purpose: 'tourism',
    color: '#3F5240',
    waypointCoords: [
      [55.97, 37.41],
      [41.67, 44.95]
    ],
    waypointNames: ['Москва', 'Тбилиси'],
    distanceKm: 1650
  };
  const { errors } = await open(page, info, { entries: sampleEntries().concat([flight]) });
  await showStats(page, info);
  const blocks = page.locator('#mnavStatsSection .stat-block:visible');
  await expect(blocks).toHaveCount(4);
  const titles = await blocks.locator('.stat-block-title').allTextContents();
  expect(titles).toEqual(['Страны и места', 'Время в пути', 'Маршруты', 'Перелёты']);
  for (let i = 0; i < 4; i++) await expect(blocks.nth(i).locator('.stat-lead b')).toHaveCount(1);
  // ведущее число крупнее строк под ним
  const sizes = await page.evaluate(() => ({
    lead: parseFloat(getComputedStyle(document.getElementById('statCountriesF')).fontSize),
    row: parseFloat(getComputedStyle(document.getElementById('statCitiesF')).fontSize)
  }));
  expect(sizes.lead).toBeGreaterThan(sizes.row * 2);
  // пояснения — текстом на экране, а не только во всплывающей подсказке
  for (const re of [
    /Квадрат — клетка сетки около 1,5 × 1,5 км/,
    /Наибольший квадрат — самый большой сплошной квадрат/,
    /стран мира — доля стран и территорий/,
    /Море засчитывается/
  ]) {
    await expect(page.locator('#mnavStatsSection .stat-note', { hasText: re })).toBeVisible();
  }
  // километры маршрутов без фильтров — все наземные маршруты, перелёт не в счёт
  // (так же считал «Всего км» в шапке до v3.28)
  const km = await page.evaluate(() => [
    document.getElementById('statRouteKmF').textContent.replace(/\s/g, ''),
    String(Math.round(allEntries.filter(e => e.type === 'route' && e.status !== 'wishlist' && !isFlight(e)).reduce((s, r) => s + (r.distanceKm || 0), 0)))
  ]);
  expect(km[0]).toBe(km[1]);
  await expect(page.locator('#statFlightsF')).toHaveText('1');
  await expect(page.locator('body')).not.toContainText('Накопительно');
  await expectNoErrors(errors);
});

test('статистика без перелётов — три блока; «Покрытие трассы» пояснено строкой', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await showStats(page, info);
  await expect(page.locator('#mnavStatsSection .stat-block:visible')).toHaveCount(3);
  await page.click(isPhone(info) ? '[data-mtab-btn="add"]' : '#stab-add');
  await page.click('#typeToggle [data-type="route"]');
  await page.selectOption('#fieldActivity', 'running');
  await expect(page.locator('label[for="fieldTerrain"]')).toHaveText('Покрытие трассы');
  await expect(page.locator('#terrainField .hint')).toContainText('угадывается по набору высоты');
  await expectNoErrors(errors);
});

// ---------- 10. подвкладки статистики ----------
test('подвкладки статистики: затухание со стрелкой у края, «Свернуть всё» не в ленте', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await showStats(page, info);
  const nav = page.locator('.stats-nav');
  await expect(nav.locator('[data-sn-all]')).toHaveCount(0);
  const all = page.locator('.stats-tools [data-sn-all]');
  await expect(all).toBeVisible();
  // кнопка ниже ленты, а не в одном ряду с ней
  const [n, a] = [await nav.boundingBox(), await all.boundingBox()];
  expect(a.y).toBeGreaterThanOrEqual(n.y + n.height - 1);
  const b = await all.boundingBox();
  expect(b.height).toBeGreaterThanOrEqual(44);
  // лента шире экрана — справа намёк, слева нет
  await expect(nav).toHaveClass(/more-right/);
  await expect(nav).not.toHaveClass(/more-left/);
  expect(await nav.evaluate(el => getComputedStyle(el, '::after').opacity)).toBe('1');
  // долистали до конца — намёк справа гаснет, появляется слева
  await nav.evaluate(el => (el.scrollLeft = el.scrollWidth));
  await expect(nav).not.toHaveClass(/more-right/);
  await expect(nav).toHaveClass(/more-left/);
  await all.click();
  await expect(all).toHaveText('Развернуть всё');
  await expectNoErrors(errors);
});

// ---------- 2. «Ещё» и «Год в путешествиях» ----------
test('«Ещё»: у каждого пункта значок в оттиске, пункты не ниже 44 px; в шапке компьютера значков нет', async ({ page }, info) => {
  const { errors } = await open(page, info);
  if (isPhone(info)) {
    await page.click('[data-mtab-btn="more"]');
    const items = page.locator('#moreActionsSlot button:visible:has(svg.more-ico)');
    const n = await items.count();
    expect(n).toBeGreaterThan(10);
    for (let i = 0; i < n; i++) {
      const it = items.nth(i);
      await expect(it.locator('svg.more-ico')).toBeVisible();
      expect((await it.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
    // значки не озвучиваются: имя кнопки — по-прежнему её подпись
    await expect(page.locator('#openPassportBtn')).toHaveAccessibleName('Паспорт');
  } else {
    await page.click('#openDataMenu'); // v3.32: пункты — в меню шапки
    await expect(page.locator('#openTableBtn')).toBeVisible();
    // кроме темы (v3.31) и «Подсказок» (v3.36): на компьютере это квадратные кнопки со значком
    await expect(page.locator('header .more-ico:visible')).toHaveCount(2);
    await expect(page.locator('header #themeToggleBtn .more-ico')).toBeVisible();
    await expect(page.locator('header #openTipsBtn .more-ico')).toBeVisible();
  }
  await expectNoErrors(errors);
});

test('«Год в путешествиях»: одно главное число — страны года оттиском, остальное строками', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.evaluate(() => document.getElementById('openRecapBtn').click());
  await page.selectOption('#recapYear', '2023');
  await expect(page.locator('#recapBody .recap-grid')).toHaveCount(0);
  const stamp = page.locator('#recapBody .recap-stamp');
  await expect(stamp).toHaveCount(1);
  await expect(stamp).toContainText('2023');
  await expect(stamp.locator('.recap-num')).toHaveText('1');
  await expect(stamp).toContainText('страна');
  await expect(stamp).toContainText('из них впервые — 1');
  await expect(page.locator('#recapBody .recap-figs li')).not.toHaveCount(0);
  // главное число заметно крупнее остальных
  const px = await page.evaluate(() => [
    parseFloat(getComputedStyle(document.querySelector('#recapBody .recap-num')).fontSize),
    parseFloat(getComputedStyle(document.querySelector('#recapBody .recap-figs b')).fontSize)
  ]);
  expect(px[0]).toBeGreaterThan(px[1] * 1.8);
  await expectNoErrors(errors);
});

// ---------- 3. список ----------
test('список: без прочерков, планы будущих лет — после прошлого, строка компактная', async ({ page }, info) => {
  const now = new Date().getFullYear();
  const entries = sampleEntries().map(e => {
    if (e.id === 'c_jp') return { ...e, year: now + 1 }; // план на будущий год
    if (e.id === 'ci_so') return { ...e, purpose: undefined, company: 'group', community: 'route_community' }; // пустая цель
    if (e.id === 'ci_pt') return { ...e, purpose: 'нет-такой', month: 12 };
    return e;
  });
  const { errors } = await open(page, info, { entries });
  await showList(page, info);
  const metas = await page.locator('#entryList .entry-meta').allTextContents();
  expect(metas.length).toBeGreaterThan(5);
  for (const m of metas) expect(m, m).not.toMatch(/(^|· )—( ·|$)/);
  // годы: сначала прошлое и текущий год по убыванию, будущие — в конце
  const heads = await page.locator('#entryList .entry-year-head').evaluateAll(hs => hs.map(h => +h.firstChild.textContent));
  const past = heads.filter(y => y <= now);
  expect(heads.slice(0, past.length)).toEqual(past.slice().sort((a, b) => b - a));
  expect(heads[heads.length - 1]).toBe(now + 1);
  // перед будущими годами — пометка «Впереди»
  const order = await page.locator('#entryList > div').evaluateAll(ds => ds.map(d => d.className.split(' ')[0]));
  const fi = order.indexOf('entry-future-head');
  expect(fi).toBeGreaterThan(0);
  expect(order[fi + 1]).toBe('entry-year-head');
  if (isPhone(info)) {
    // строка — не выше ~76 px (было ~110: кнопки отдельным рядом), кнопки 44 × 44
    const hs = await page.locator('#entryList .entry-row').evaluateAll(rs => rs.map(r => Math.round(r.getBoundingClientRect().height)));
    expect(Math.max(...hs), hs.join(',')).toBeLessThanOrEqual(80);
    const btn = await page.locator('.entry-row[data-entry-id="ci_kz"] [data-act="edit"]').boundingBox();
    expect(btn.width).toBeGreaterThanOrEqual(44);
    expect(btn.height).toBeGreaterThanOrEqual(44);
    // план с тремя кнопками (♡ ✓ ✎; ✕ убран в v3.27) — тоже в одну строку с названием
    const plan = { ...sampleEntries()[3], id: 'plan_city', name: 'Кутаиси', status: 'wishlist', year: now - 1 };
    await page.evaluate(p => {
      allEntries.push(p);
      rebuildAll();
    }, plan);
    const row = page.locator('.entry-row[data-entry-id="plan_city"]');
    await expect(row.locator('.entry-actions > *')).toHaveCount(3);
    expect((await row.boundingBox()).height).toBeLessThanOrEqual(80);
  }
  // «Показать в списке» находит запись будущего года в том же порядке
  await page.evaluate(() => showEntryInList('c_jp'));
  await expect(page.locator('.entry-row[data-entry-id="c_jp"]')).toBeVisible();
  await expectNoErrors(errors);
});

// ---------- 4. сообщения ----------
test('сообщение вверху по центру и не ложится на кнопки открытой формы', async ({ page }, info) => {
  const { errors } = await open(page, info);
  await showList(page, info);
  await page.locator('.entry-row[data-entry-id="ci_kz"] [data-act="edit"]').click();
  await expect(page.locator('#cancelEditBtn')).toBeVisible();
  await page.locator('#cancelEditBtn').scrollIntoViewIfNeeded();
  await page.evaluate(() => toast('Восстановлено'));
  const t = await page.locator('#toast').boundingBox();
  const vw = page.viewportSize().width;
  expect(t.y).toBeLessThan(80);
  expect(Math.abs(t.x + t.width / 2 - vw / 2)).toBeLessThan(3);
  for (const sel of ['#cancelEditBtn', '#saveBtn']) expect(overlaps(t, await page.locator(sel).boundingBox()), sel).toBe(false);
  if (isPhone(info)) {
    // как с клавиатурой: окно 520 px — сообщение всё так же сверху
    await page.setViewportSize({ width: 412, height: 520 });
    await page.waitForTimeout(300);
    await page.evaluate(() => toast('Восстановлено'));
    const t2 = await page.locator('#toast').boundingBox();
    expect(t2.y).toBeLessThan(80);
    const c = await page.locator('#cancelEditBtn').boundingBox();
    if (c) expect(overlaps(t2, c)).toBe(false);
  }
  await expectNoErrors(errors);
});

// ---------- 5. паспорт ----------
const COUNTRIES = [
  'France',
  'Germany',
  'Italy',
  'Spain',
  'Portugal',
  'Greece',
  'Turkey',
  'Austria',
  'Hungary',
  'Poland',
  'Czech Republic',
  'Norway',
  'Sweden',
  'Finland',
  'Estonia',
  'Latvia',
  'Lithuania',
  'Armenia',
  'Japan',
  'China',
  'India',
  'Egypt',
  'Morocco',
  'Mexico',
  'Brazil',
  'Argentina',
  'Chile',
  'Peru',
  'Canada',
  'Iceland'
];
const manyCountries = () =>
  COUNTRIES.map((k, i) => ({
    id: 'mc' + i,
    type: 'country',
    name: k,
    countryKey: k,
    year: 2000 + (i % 20),
    month: 1 + (i % 12),
    status: 'visited',
    photos: [],
    purpose: 'tourism',
    color: '#A6592E'
  }));

test('паспорт: перелистнули — разворот открывается с начала', async ({ page }, info) => {
  await page.setViewportSize({ width: isPhone(info) ? 412 : 1366, height: 600 });
  const { errors } = await openApp(page, { entries: sampleEntries().concat(manyCountries()) });
  await page.evaluate(() => document.getElementById('openPassportBtn').click());
  await expect(page.locator('#passportBook')).toBeVisible();
  const scroller = () =>
    page.evaluate(() => {
      const book = document.getElementById('passportBook');
      for (let el = book.parentElement; el; el = el.parentElement)
        if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
          return { top: el.scrollTop, book: Math.round(book.getBoundingClientRect().top - el.getBoundingClientRect().top) };
        }
      return null;
    });
  let checked = 0;
  for (let i = 0; i < 4; i++) {
    await page.locator('#ppNext').click();
    const s = await scroller();
    if (!s) continue;
    // долистали разворот до низа, к кнопкам, и перелистнули
    await page.evaluate(() => {
      const book = document.getElementById('passportBook');
      for (let el = book.parentElement; el; el = el.parentElement) if (el.scrollHeight > el.clientHeight + 1) el.scrollTop = el.scrollHeight;
    });
    await page.locator('#ppNext').click();
    const after = await scroller();
    if (!after) continue;
    // начало разворота — на экране, у верхнего края области прокрутки
    expect(after.book, JSON.stringify(after)).toBeGreaterThanOrEqual(-2);
    expect(after.book).toBeLessThan(40);
    checked++;
    break;
  }
  expect(checked, 'нашёлся разворот выше окна').toBe(1);
  await expectNoErrors(errors);
});

// ---------- 6. значок проверки данных ----------
test('значок «Проверка данных»: ржавый — только для новых замечаний, просмотренные — тихо', async ({ page }) => {
  // записи без месяца — замечания проверки
  const entries = sampleEntries().map(e => ({ ...e, month: undefined }));
  const { errors } = await openApp(page, { entries });
  const badge = page.locator('#openDiagnosticsBtn .diag-badge');
  await expect(badge).toBeAttached();
  // v3.27: проверку здесь ещё не открывали — отсчёт с первого подсчёта, замечания
  // не «новые», значок тихий (раньше «99+» горело ржавым, пока окно не откроют)
  await expect(badge).toHaveClass(/is-quiet/);
  const total = await badge.evaluate(b => b.firstChild.textContent);
  // открыли проверку — всё в ней просмотрено
  await page.evaluate(() => document.getElementById('openDiagnosticsBtn').click());
  await expect(page.locator('#diagnosticsModal')).toBeVisible();
  await page.evaluate(() => document.getElementById('closeDiagnosticsModal').click());
  await expect(badge).toHaveClass(/is-quiet/);
  await expect(badge).toHaveAttribute('title', /новых нет/);
  expect(await badge.evaluate(b => b.firstChild.textContent)).toBe(total);
  // тихий значок не залит ржавчиной
  const bg = await badge.evaluate(b => getComputedStyle(b).backgroundColor);
  expect(bg).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
  // после перезапуска — так же тихо
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
  await expect(badge).toHaveClass(/is-quiet/);
  // появилось новое замечание — ржавый счётчик ровно с ним
  await page.evaluate(() => {
    allEntries.push({
      id: 'nm_new',
      type: 'city',
      name: 'Гюмри',
      lat: 40.79,
      lng: 43.85,
      countryKey: 'Armenia',
      year: 2024,
      status: 'visited',
      photos: [],
      purpose: 'tourism',
      color: '#A6592E'
    });
    updateDiagnosticsBadge();
  });
  await expect(badge).not.toHaveClass(/is-quiet/);
  await expect(badge).toHaveText('1');
  await expect(badge).toHaveAttribute('title', /^Новых замечаний: 1 из \d+$/);
  await expectNoErrors(errors);
});

// ---------- 7. умолчания ----------
test('новый маршрут: по умолчанию не «Бег», источник без названия часов; сохранённые не меняются', async ({ page }, info) => {
  const runner = { ...sampleEntries().find(e => e.id === 'rt_gpx'), id: 'rt_run', name: 'Утренняя пробежка', activity: 'running' };
  const { errors } = await open(page, info, { entries: sampleEntries().concat([runner]) });
  await page.click(isPhone(info) ? '[data-mtab-btn="add"]' : '#stab-add');
  await page.click('#typeToggle [data-type="route"]');
  await expect(page.locator('#fieldActivity')).toHaveValue('hiking');
  const label = await page.locator('#gpxSourceFields label').textContent();
  expect(label).not.toContain('Coros');
  expect(label).toContain('GPX');
  // правка сохранённой пробежки — вид прежний
  await showList(page, info);
  await page.locator('.entry-row[data-entry-id="rt_run"] [data-act="edit"]').click();
  await expect(page.locator('#fieldActivity')).toHaveValue('running');
  await page.click('#cancelEditBtn');
  expect(await page.evaluate(() => allEntries.find(e => e.id === 'rt_run').activity)).toBe('running');
  // после выхода из правки — снова нейтральное умолчание (на телефоне форма так и открыта)
  if (!(await page.locator('#typeToggle').isVisible())) await page.click(isPhone(info) ? '[data-mtab-btn="add"]' : '#stab-add');
  await page.click('#typeToggle [data-type="route"]');
  await expect(page.locator('#fieldActivity')).toHaveValue('hiking');
  await expectNoErrors(errors);
});

// ---------- 8. версия для друзей ----------
test('друзья: квиз «Где был автор» — первым и выбран; остановки без фото — штамп с номером', async ({ page }, info) => {
  const { errors } = await open(page, info, { build: 'friends' });
  await page.evaluate(() => document.getElementById('openQuizBtn').click());
  // v3.41: у друзей первым выбран режим вопросов об авторе; наборы стран — у остальных режимов
  await expect(page.locator('#quizBody [data-qmode]').first()).toHaveAttribute('data-qmode', 'author');
  await page.locator('[data-qmode="flag"]').click();
  const first = page.locator('#quizBody [data-qset]').first();
  await expect(first).toHaveAttribute('data-qset', 'visited');
  await expect(first).toContainText('Где был автор');
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => closeQuiz());
  await page.evaluate(() => openTripStory('Кавказ 2023'));
  const cards = page.locator('#storyFeed .story-card');
  await expect(cards.first()).toBeVisible();
  await expect(page.locator('#storyFeed .story-card-swatch')).toHaveCount(0);
  const n = await cards.count();
  for (let i = 0; i < n; i++) {
    const c = cards.nth(i);
    if (await c.locator('img').count()) continue;
    await expect(c.locator('.story-stamp-num')).toHaveText(String(i + 1));
  }
  await expect(page.locator('#storyFeed .story-stamp-flag').first()).not.toBeEmpty();
  for (const m of await page.locator('#storyFeed .story-card-meta').allTextContents()) expect(m).not.toMatch(/(^|· )—( ·|$)/);
  await expectNoErrors(errors);
});

test('основная версия: квиз по-прежнему начинается с «Весь мир»', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.evaluate(() => document.getElementById('openQuizBtn').click());
  await expect(page.locator('#quizBody [data-qset]').first()).toHaveAttribute('data-qset', 'world');
  await expect(page.locator('#quizBody [data-qset="world"]')).toHaveAttribute('aria-pressed', 'true');
  await expectNoErrors(errors);
});

// ---------- 9. картинка итогов ----------
test('картинка итогов: при смене вида сразу «Рисую картинку…», названия стран целиком', async ({ page }) => {
  const long = [
    'Democratic Republic of the Congo',
    'Central African Republic',
    'Bosnia and Herzegovina',
    'United Arab Emirates',
    'Equatorial Guinea',
    'Papua New Guinea',
    'Trinidad and Tobago'
  ];
  const entries = sampleEntries().concat(
    long.map((k, i) => ({
      id: 'lg' + i,
      type: 'country',
      name: k,
      countryKey: k,
      year: 2023,
      month: 4,
      status: 'visited',
      photos: [],
      purpose: 'tourism',
      color: '#A6592E'
    }))
  );
  const { errors } = await openApp(page, { entries });
  await page.evaluate(() => document.getElementById('openRecapBtn').click());
  await page.selectOption('#recapYear', '2023');
  await expect(page.locator('#recapPreview')).toBeVisible();
  await expect(page.locator('#recapPreviewWrap')).not.toHaveClass(/is-busy/);
  const busyAtOnce = await page.evaluate(() => {
    const b = [...document.querySelectorAll('#recapTemplates [data-template]')].find(x => x.dataset.template === 'map');
    b.click();
    const w = document.getElementById('recapPreviewWrap');
    return {
      busy: w.classList.contains('is-busy'),
      aria: w.getAttribute('aria-busy'),
      text: document.getElementById('recapPreviewBusy').hidden ? '' : document.getElementById('recapPreviewBusy').textContent
    };
  });
  expect(busyAtOnce).toEqual({ busy: true, aria: 'true', text: 'Рисую картинку…' });
  await expect(page.locator('#recapPreviewWrap')).not.toHaveClass(/is-busy/);
  await expect(page.locator('#recapPreviewBusy')).toBeHidden();
  // что пишется на холсте «Карты»: названия стран целиком, без «…»
  const texts = await page.evaluate(async () => {
    const out = [];
    const orig = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, ...rest) {
      out.push(String(t));
      return orig.call(this, t, ...rest);
    };
    try {
      await renderRecapCard(2023, 'map');
    } finally {
      CanvasRenderingContext2D.prototype.fillText = orig;
    }
    return out;
  });
  // строки «Впервые»: перенос по названиям, вторая кончается «и ещё N»
  const first = texts.findIndex(t => /Конго|Гвинея|Герцеговина|ОАЭ|Тобаго|Республика/.test(t));
  expect(first).toBeGreaterThanOrEqual(0);
  const lines = texts.slice(first, first + 2);
  for (const t of lines) expect(t, t).not.toContain('…');
  expect(lines[0]).toMatch(/,$/);
  expect(lines[1]).toMatch(/ и ещё \d+$/);
  // каждое показанное название — целиком, как в справочнике
  const shown = lines
    .join(' ')
    .replace(/ и ещё \d+$/, '')
    .split(/,\s*/)
    .filter(Boolean);
  const known = await page.evaluate(() => Object.values(COUNTRY_RU));
  for (const n of shown) expect(known, n).toContain(n);
  await expectNoErrors(errors);
});
