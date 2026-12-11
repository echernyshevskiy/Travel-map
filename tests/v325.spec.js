// v3.25: список, паспорт и «История» (правка 3 по повторному разбору 05.12).
// 1. Подпись под записью на компьютере: куски неразрывны вместе с «·», кнопки —
//    в строке названия, подпись — на всю ширину строки под ними.
// 2. Внутри года — по календарю (без месяца — в начале года, как на ленте лет).
// 3. Значки ссылок в строке — линейные ржавыми чернилами, а не цветные эмодзи.
// 4. Мелкие подписи паспорта — непрозрачные чернила, 13 px, контраст от 4,5 : 1.
// 5. Мини-карта «Истории»: после перехода к остановке — плитки или контуры стран.
const { test, expect } = require('@playwright/test');
const { openApp, sampleEntries, encodePolyline, expectNoErrors } = require('./helpers');
const { largeData } = require('./fixtures/large-data');

const isPhone = info => info.project.name === 'phone';
const PHONE = { width: 412, height: 860 };
async function open(page, info, opts) {
  if (isPhone(info)) await page.setViewportSize(PHONE);
  return openApp(page, opts);
}
async function showList(page, info) {
  if (isPhone(info)) await page.evaluate(() => mnavShow('list'));
  else await page.click('#stab-list');
  await page.waitForSelector('#entryList .entry-row');
}
// добавить записи в уже открытое приложение (и в версии для друзей)
const pushEntries = (page, list) =>
  page.evaluate(list => {
    allEntries.push(...list);
    rebuildAll();
  }, list);

// ---------- 1. подпись под записью на компьютере ----------
test('компьютер 1366×900: подпись не рвёт куски, «·» не висит в конце строки, кнопки — в строке названия', async ({ page }, info) => {
  test.skip(isPhone(info), 'раскладка компьютера');
  test.setTimeout(60_000);
  const data = largeData(encodePolyline);
  const { errors } = await openApp(page, { entries: data.entries, races: data.races, tripMeta: data.tripMeta });
  await showList(page, info);
  const r = await page.evaluate(() => {
    const out = { rows: 0, multi: 0, hang: [], split: [], narrow: [], btnOff: [] };
    document.querySelectorAll('#entryList .entry-row').forEach(row => {
      const meta = row.querySelector('.entry-meta');
      const name = row.querySelector('.entry-name');
      const acts = row.querySelector('.entry-actions');
      if (!meta || !meta.textContent.trim()) return;
      out.rows++;
      const mb = meta.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(meta).lineHeight) || 16;
      if (mb.height > lh * 1.5) out.multi++;
      // посимвольно: последний видимый символ каждой строки не «·»
      const range = document.createRange();
      const tw = document.createTreeWalker(meta, NodeFilter.SHOW_TEXT);
      const chars = [];
      let n;
      while ((n = tw.nextNode()))
        for (let i = 0; i < n.length; i++) {
          range.setStart(n, i);
          range.setEnd(n, i + 1);
          const rc = range.getClientRects()[0];
          if (rc && !/\s/.test(n.data[i])) chars.push({ ch: n.data[i], top: rc.top });
        }
      for (let i = 0; i < chars.length - 1; i++) if (chars[i + 1].top > chars[i].top + 2 && chars[i].ch === '·') out.hang.push(meta.textContent);
      // кусок, который помещается в строку целиком, не разорван
      meta.querySelectorAll('.mf').forEach(mf => {
        const h = mf.getBoundingClientRect().height;
        mf.style.whiteSpace = 'nowrap';
        const w = mf.getBoundingClientRect().width;
        mf.style.whiteSpace = '';
        if (h > lh * 1.5 && w <= mb.width) out.split.push(mf.textContent);
      });
      // подпись идёт под кнопками — почти до правого края строки
      const ab = acts.getBoundingClientRect();
      if (mb.right < ab.right - 12) out.narrow.push(Math.round(mb.width));
      // кнопки — на уровне названия, а не посередине строки
      const nb = name.getBoundingClientRect();
      const firstLine = nb.top + parseFloat(getComputedStyle(name).lineHeight) / 2;
      if (Math.abs(ab.top + ab.height / 2 - firstLine) > 10) out.btnOff.push(row.dataset.entryId);
    });
    return out;
  });
  expect(r.rows).toBeGreaterThanOrEqual(30);
  expect(r.hang, 'висящая «·»').toEqual([]);
  expect(r.split, 'разорванный кусок').toEqual([]);
  expect(r.narrow, 'подпись не на всю ширину').toEqual([]);
  expect(r.btnOff, 'кнопки не в строке названия').toEqual([]);
  // было: 24 из 40 подписей в две-три строки; стало — меньшинство
  expect(r.multi, `подписей в несколько строк: ${r.multi} из ${r.rows}`).toBeLessThanOrEqual(Math.ceil(r.rows / 4));
  await expectNoErrors(errors);
});

test('компьютер: название не заезжает под шесть кнопок строки (♡, четыре ссылки, ✎; ✕ убран в v3.27)', async ({ page }, info) => {
  test.skip(isPhone(info), 'раскладка компьютера');
  const { errors } = await openApp(page);
  await showList(page, info);
  await pushEntries(page, [
    {
      id: 'many',
      type: 'city',
      name: 'Очень длинное название города с припиской для проверки переноса',
      year: 2025,
      month: 3,
      lat: 41.7,
      lng: 44.8,
      countryKey: 'Georgia',
      status: 'visited',
      color: '#A6592E',
      photos: ['https://example.test/p.jpg'],
      instagramUrl: 'https://example.test/i',
      mapLinkUrl: 'https://example.test/m',
      docLinkUrl: 'https://example.test/d'
    }
  ]);
  const r = await page.evaluate(() => {
    const row = document.querySelector('.entry-row[data-entry-id="many"]');
    const name = row.querySelector('.entry-name');
    const range = document.createRange();
    range.selectNodeContents(name);
    const right = Math.max(...[...range.getClientRects()].map(x => x.right));
    return { n: row.querySelectorAll('.entry-actions > *').length, right, actsLeft: row.querySelector('.entry-actions').getBoundingClientRect().left };
  });
  expect(r.n).toBe(6);
  expect(r.right).toBeLessThanOrEqual(r.actsLeft + 1);
  await expectNoErrors(errors);
});

// ---------- 2. порядок внутри года ----------
test('список: внутри года — по календарю, без месяца — в начале года', async ({ page }, info) => {
  const base = { type: 'city', status: 'visited', color: '#3F5240', countryKey: 'Georgia', lat: 41.7, lng: 44.8, photos: [] };
  const entries = [
    { ...base, id: 'o_sep', name: 'Абастумани', year: 2020, month: 9 },
    { ...base, id: 'o_feb', name: 'Ялта', year: 2020, month: 2 },
    { ...base, id: 'o_jul', name: 'Мцхета', year: 2020, month: 7, dateFrom: '2020-07-20' },
    { ...base, id: 'o_jul5', name: 'Яблоновка', year: 2020, month: 7, dateFrom: '2020-07-05' },
    { ...base, id: 'o_none', name: 'Юрьев', year: 2020 },
    { ...base, id: 'o_sum', name: 'Батуми', year: 2020, season: 'summer' }
  ];
  const { errors } = await open(page, info, { entries });
  await showList(page, info);
  const ids = await page.locator('#entryList .entry-row').evaluateAll(rs => rs.map(r => r.dataset.entryId));
  expect(ids).toEqual(['o_none', 'o_sum', 'o_feb', 'o_jul5', 'o_jul', 'o_sep']);
  await expectNoErrors(errors);
});

test('версия для друзей: внутри года — тоже по календарю', async ({ page }, info) => {
  const { errors } = await open(page, info, { build: 'friends' });
  await showList(page, info);
  await pushEntries(page, [
    {
      id: 'f_dec',
      type: 'city',
      name: 'Ахалцихе',
      year: 2021,
      month: 12,
      lat: 41.6,
      lng: 43,
      countryKey: 'Georgia',
      status: 'visited',
      color: '#3F5240',
      photos: []
    },
    { id: 'f_jan', type: 'city', name: 'Яр', year: 2021, month: 1, lat: 41.6, lng: 43, countryKey: 'Georgia', status: 'visited', color: '#3F5240', photos: [] }
  ]);
  const months = await page.evaluate(() =>
    [...document.querySelectorAll('#entryList .entry-row')]
      .map(r => allEntries.find(e => e.id === r.dataset.entryId))
      .filter(e => e && e.year === 2021)
      .map(e => e.month)
  );
  expect(months.length).toBeGreaterThanOrEqual(3);
  expect(months).toEqual(months.slice().sort((a, b) => a - b));
  await expectNoErrors(errors);
});

// ---------- 3. линейные значки вместо цветных эмодзи ----------
const LINKED = {
  id: 'linked',
  type: 'city',
  name: 'Кутаиси',
  year: 2024,
  month: 6,
  lat: 42.27,
  lng: 42.7,
  countryKey: 'Georgia',
  status: 'visited',
  color: '#A6592E',
  hidden: true,
  photos: ['https://example.test/p.jpg', 'https://example.test/p2.jpg'],
  instagramUrl: 'https://example.test/i',
  mapLinkUrl: 'https://example.test/m',
  docLinkUrl: 'https://example.test/d'
};
const EMOJI = /[\u{1F5BC}\u{1F4F7}\u{1F5FA}\u{1F4C4}\u{1F512}]/u;

for (const build of ['edit', 'friends'])
  test(`${build === 'friends' ? 'версия для друзей' : 'основная'}: значки ссылок в строке — линейные, ржавыми чернилами, с названием`, async ({
    page
  }, info) => {
    const { errors } = await open(page, info, { build });
    await showList(page, info);
    await pushEntries(page, [LINKED]);
    const row = page.locator('.entry-row[data-entry-id="linked"]');
    await expect(row).toBeVisible();
    expect(await page.locator('#entryList').textContent()).not.toMatch(EMOJI);
    const links = await row.locator('a.row-link').evaluateAll(as =>
      as.map(a => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--amber-ink)';
        document.body.appendChild(probe);
        const ink = getComputedStyle(probe).color;
        probe.remove();
        const svg = a.querySelector('svg.row-ico');
        return {
          label: a.getAttribute('aria-label'),
          svg: !!svg,
          hidden: svg && svg.getAttribute('aria-hidden'),
          color: getComputedStyle(a).color,
          ink,
          w: a.getBoundingClientRect().width
        };
      })
    );
    expect(links.map(l => l.label)).toEqual(['Открыть фото «Кутаиси»', 'Instagram «Кутаиси»', 'Место на карте «Кутаиси»', 'Документ «Кутаиси»']);
    for (const l of links) {
      expect(l.svg).toBe(true);
      expect(l.hidden).toBe('true');
      expect(l.color).toBe(l.ink);
      expect(l.w).toBeGreaterThanOrEqual(isPhone(info) ? 40 : 24);
    }
    // «скрыта от друзей» — тоже значком, и только в основной версии
    const lock = row.locator('.mf-lock');
    if (build === 'friends') await expect(lock).toHaveCount(0);
    else await expect(lock).toHaveAttribute('aria-label', 'скрыта от друзей');
    await expectNoErrors(errors);
  });

// ---------- 4. контраст мелких подписей паспорта ----------
const CONTRAST = `
  const parse = c => { const m = c.match(/rgba?\\(([^)]+)\\)/); const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const lum = c => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const ratio = (a, b) => { const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x); return (l1 + 0.05) / (l2 + 0.05); };
  const varColor = name => { const s = document.createElement('span'); s.style.color = 'var(' + name + ')'; document.body.appendChild(s); const c = parse(getComputedStyle(s).color); s.remove(); return c; };
`;
async function passportCaptions(page, sels) {
  return page.evaluate(
    ({ sels, helpers }) => {
      const h = new Function(helpers + 'return { parse, ratio, varColor };')();
      // бумага паспорта — градиент из этих тонов; берём худший
      const papers = ['--pp-paper-1', '--pp-paper-2', '--pp-bio-1', '--pp-bio-2'].map(h.varColor);
      const out = {};
      sels.forEach(sel => {
        const els = [...document.querySelectorAll('#passportBook ' + sel)].filter(e => e.getBoundingClientRect().width > 0);
        if (!els.length) return;
        const cs = getComputedStyle(els[0]);
        const fg = h.parse(cs.color);
        out[sel] = { n: els.length, alpha: fg[3], size: parseFloat(cs.fontSize), ratio: Math.min(...papers.map(p => h.ratio(fg, p))) };
      });
      return out;
    },
    { sels, helpers: CONTRAST }
  );
}

for (const theme of ['light', 'dark'])
  test(`паспорт (${theme === 'dark' ? 'тёмная' : 'светлая'} тема): мелкие подписи — 13 px, непрозрачные, контраст от 4,5`, async ({ page }, info) => {
    test.skip(isPhone(info), 'цвета паспорта не зависят от раскладки');
    const { errors } = await openApp(page, { theme });
    await page.evaluate(() => document.getElementById('openPassportBtn').click());
    await page.click('#ppNext');
    const bio = await passportCaptions(page, ['.pp-page-head', '.pp-badge-body em', '.pp-bio-photo span', '.pp-bio-field label', '.pp-page-num']);
    await page.click('#ppNext');
    const visas = await passportCaptions(page, ['.pp-page-head', '.pp-page-num', '.pp-empty-page']);
    const all = {
      ...Object.fromEntries(Object.entries(bio).map(([k, v]) => ['сводка ' + k, v])),
      ...Object.fromEntries(Object.entries(visas).map(([k, v]) => ['визы ' + k, v]))
    };
    console.log('КОНТРАСТ паспорта', theme, JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, +v.ratio.toFixed(2)]))));
    for (const sel of ['сводка .pp-page-head', 'сводка .pp-badge-body em', 'сводка .pp-bio-photo span', 'сводка .pp-bio-field label', 'визы .pp-page-num'])
      expect(all[sel], sel).toBeTruthy();
    for (const [sel, v] of Object.entries(all)) {
      expect(v.alpha, sel).toBe(1);
      expect(v.size, sel).toBeGreaterThanOrEqual(13);
      expect(v.ratio, sel).toBeGreaterThanOrEqual(4.5);
    }
    await expectNoErrors(errors);
  });

// ---------- 5. мини-карта «Истории» ----------
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const tilesOk = { 'tile.openstreetmap.org': () => ({ status: 200, contentType: 'image/png', body: PNG }) };
const tilesDown = { 'tile.openstreetmap.org': () => ({ status: 503, body: '' }) };
const STOPS = [
  { id: 's_bat', name: 'Батуми', lat: 41.64, lng: 41.63, tripOrder: 3 },
  { id: 's_ist', name: 'Стамбул', lat: 41.01, lng: 28.98, tripOrder: 4 }
].map(s => ({ type: 'city', status: 'visited', color: '#A6592E', trip: 'Кавказ 2023', year: 2023, countryKey: 'Georgia', photos: [], ...s }));

async function openStory(page, info, { mocks, street = true, theme }) {
  const { errors } = await open(page, info, { build: 'friends', mocks, theme });
  // в тестах большая карта по умолчанию на «Контурах»; у друга — обычная
  if (street) await page.evaluate(() => setBasemap('street', { auto: true }));
  await page.evaluate(stops => {
    allEntries.push(...stops);
    openTripStory('Кавказ 2023');
    // Активной становится карточка, видная сильнее всех, при равенстве — верхняя.
    // Если две карточки видны целиком, прокрутка ко второй её не выбирает; высокие
    // карточки (целиком не видна ни одна) делают выбор однозначным
    document.querySelectorAll('#storyFeed .story-card').forEach(c => (c.style.minHeight = '80vh'));
  }, STOPS);
  await page.waitForFunction(() => storyMap && storyMap.getSize().y > 0);
  return errors;
}
// прокрутить к карточке k и дождаться, пока карта долетит до активной остановки;
// вернуть её номер. Активной должна стать k или дальше (у конца ленты — следующая,
// она видна целиком): пока активна прежняя карточка, а карта уже стоит на ней,
// проверка иначе сработала бы сразу, на старой остановке (так было на быстрой машине CI)
async function goToStop(page, k, zoom) {
  await page.evaluate(k => document.querySelectorAll('#storyFeed .story-card')[k].scrollIntoView({ block: 'center' }), k);
  const h = await page.waitForFunction(
    ({ k, zoom }) => {
      const cards = [...document.querySelectorAll('#storyFeed .story-card')];
      const i = cards.findIndex(c => c.classList.contains('active'));
      if (i < k) return false;
      const c = storyMap.getCenter();
      const ok = storyMap.getZoom() === zoom && Math.abs(c.lat - +cards[i].dataset.lat) < 0.01 && Math.abs(c.lng - +cards[i].dataset.lng) < 0.01;
      return ok ? i + 1 : false;
    },
    { k, zoom },
    { timeout: 10_000 }
  );
  return (await h.jsonValue()) - 1;
}
// что видно под центром мини-карты: загруженная плитка или контуры стран
const storyBase = page =>
  page.evaluate(() => {
    const box = document.getElementById('storyMap').getBoundingClientRect();
    const cx = box.left + box.width / 2,
      cy = box.top + box.height / 2;
    const tiles = [...document.querySelectorAll('#storyMap img.leaflet-tile-loaded')].filter(t => {
      const r = t.getBoundingClientRect();
      return r.left <= cx && r.right >= cx && r.top <= cy && r.bottom >= cy;
    });
    return { tileUnderCenter: tiles.length > 0, outlines: document.querySelectorAll('#storyMap path.plain-land').length };
  });

test('«История» у друга: после перехода к следующей остановке под мини-картой лежат плитки', async ({ page }, info) => {
  const errors = await openStory(page, info, { mocks: tilesOk });
  const seen = [];
  for (const k of [1, 3]) {
    const at = await goToStop(page, k, 10);
    seen.push(at);
    await expect.poll(() => storyBase(page).then(b => b.tileUnderCenter), { message: 'остановка ' + (at + 1) }).toBe(true);
  }
  // это были разные остановки, и последняя — дальний перелёт (Стамбул)
  expect(seen[1]).toBe(3);
  expect(seen[0]).toBeLessThan(3);
  await expectNoErrors(errors);
});

test('«История»: плитки не грузятся — мини-карта переходит на контуры стран', async ({ consoleErrors, page }, info) => {
  consoleErrors.allow(/status of 503 \(Service Unavailable\) @ https:\/\/tile\.openstreetmap\.org\//); // плитки «ломает» сам тест
  const errors = await openStory(page, info, { mocks: tilesDown, theme: 'dark' });
  await expect.poll(() => storyBase(page).then(b => b.outlines)).toBeGreaterThan(50);
  await goToStop(page, 3, 6);
  expect((await storyBase(page)).outlines).toBeGreaterThan(50);
  // тёмная тема: контуры тёмные, вода — цвет моря темы, а не серый фон Leaflet
  const look = await page.evaluate(() => {
    const p = document.querySelector('#storyMap path.plain-land');
    const sea = document.createElement('span');
    sea.style.color = 'var(--map-sea)';
    document.body.appendChild(sea);
    const r = { fill: getComputedStyle(p).fill, bg: getComputedStyle(document.getElementById('storyMap')).backgroundColor, sea: getComputedStyle(sea).color };
    sea.remove();
    return r;
  });
  expect(look.bg).toBe(look.sea);
  expect(look.fill).not.toBe('rgb(239, 231, 210)');
  await expectNoErrors(errors);
});

test('«История»: большая карта на «Контурах» — мини-карта тоже на контурах, без запросов плиток', async ({ page }, info) => {
  const asked = [];
  page.on('request', r => {
    if (r.url().includes('tile.openstreetmap.org')) asked.push(r.url());
  });
  const errors = await openStory(page, info, { mocks: tilesOk, street: false });
  await expect.poll(() => storyBase(page).then(b => b.outlines)).toBeGreaterThan(50);
  expect(asked).toEqual([]);
  await expectNoErrors(errors);
});

// Фоновая вкладка: браузер не даёт кадров анимации. Подмена ставится до загрузки
// страницы — Leaflet запоминает функцию кадров при запуске, позже её не подменить.
const FREEZABLE_FRAMES = () => {
  const orig = window.requestAnimationFrame.bind(window);
  const origCancel = window.cancelAnimationFrame.bind(window);
  let q = [];
  let frozen = false;
  window.requestAnimationFrame = cb => (frozen ? (q.push(cb), -q.length) : orig(cb));
  window.cancelAnimationFrame = id => (id < 0 ? (q[-id - 1] = null) : origCancel(id));
  window.__tabHidden = on => {
    frozen = on;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => on });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
    if (!on) {
      const run = q;
      q = [];
      run.forEach(cb => cb && orig(cb));
    }
  };
};
const atIstanbul = () => Math.abs(storyMap.getCenter().lng - 28.98) < 0.01 && storyMap.getZoom() === 10;

test('«История»: вкладка ушла в фон посреди перелёта — карта сразу в точке назначения, а не «разъехавшейся»', async ({ page }, info) => {
  await page.addInitScript(FREEZABLE_FRAMES);
  const errors = await openStory(page, info, { mocks: tilesOk });
  expect(await goToStop(page, 0, 10)).toBe(0);
  // долгий перелёт к Стамбулу начался, и человек переключился на другую вкладку
  await page.evaluate(() => document.querySelectorAll('#storyFeed .story-card')[3].scrollIntoView({ block: 'center' }));
  await page.waitForFunction(() => storyMap.getZoom() < 9.9);
  await page.evaluate(() => window.__tabHidden(true));
  await page.waitForTimeout(300);
  expect(await page.evaluate(atIstanbul), 'в фоне перелёт не замирает на полпути').toBe(true);
  await expect.poll(() => storyBase(page).then(b => b.tileUnderCenter)).toBe(true);
  await page.evaluate(() => window.__tabHidden(false));
  await expectNoErrors(errors);
});
