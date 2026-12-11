// v3.27: полировка Б — решения владельца и правки облика.
// Решения: в строках списка нет удаления (удаляют из формы правки и карточки места);
// «Статистика» есть в «Ещё»; значок «Проверки данных» ржавый только для нового;
// у друзей нет выгрузок данных, «Карты без сети» и «Настроек».
// Правки: карточка без «· —», шторка не пустеет при закрытии, квиз не прыгает,
// легенда объясняет сердце и кружок с числом, значки вместо эмодзи, ◆ в поиске,
// страница поездки с одним названием и одним ведущим числом, год-оттиск под
// обложкой, читаемые неактивные остановки «Истории», мини-карта «Истории» по
// размеру рамки, стыки плиток «Обычной» не светятся.
const zlib = require('zlib');
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, sampleEntries } = require('./helpers');

const isPhone = info => info.project.name === 'phone';

// ровная картинка 256×256 нужного цвета — плитка «над океаном» или фото обложки
function png(r, g, b) {
  const t = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  const crc = buf => {
    let c = 0xffffffff;
    for (const x of buf) c = t[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(256, 0);
  ihdr.writeUInt32BE(256, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const row = Buffer.alloc(1 + 256 * 3);
  for (let i = 0; i < 256; i++) row.set([r, g, b], 1 + i * 3);
  const raw = Buffer.concat(Array(256).fill(row));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

// сколько пикселей снимка отличаются от первого (ровный цвет — 0)
async function offColourPixels(page, clip) {
  const buf = await page.screenshot({ clip });
  return page.evaluate(async b64 => {
    const im = new Image();
    im.src = 'data:image/png;base64,' + b64;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = im.width;
    c.height = im.height;
    const x = c.getContext('2d');
    x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 6) n++;
    return n;
  }, buf.toString('base64'));
}

const EMOJI = /[\u{1F4F7}\u{1F5FA}\u{1F4C4}\u{1F4CD}\u{1F5C2}]/u; // 📷 🗺 📄 📍 🗂

test('строка списка без удаления; «Удалить отметку» — в форме правки, с отменой', async ({ page }, info) => {
  const { errors } = await openApp(page);
  if (isPhone(info)) await page.evaluate(() => mnavShow('list'));
  else await page.click('#stab-list');
  const row = page.locator('.entry-row[data-entry-id="ci_kz"]');
  await expect(row).toBeVisible();
  await expect(page.locator('.entry-row [data-act="del"]')).toHaveCount(0);
  await expect(row.locator('[data-act="edit"]')).toHaveCount(1);
  // в форме добавления ссылки нет, в правке — есть
  await expect(page.locator('#editDeleteBtn')).toBeHidden();
  await page.evaluate(() => startEdit(allEntries.find(e => e.id === 'ci_kz')));
  await expect(page.locator('#editDeleteBtn')).toBeVisible();
  await expect(page.locator('#editDeleteBtn')).toHaveText('Удалить отметку');
  await page.locator('#editDeleteBtn').click();
  await expect(page.locator('#toast')).toContainText('Удалено: Казань');
  await page.locator('#undoDeleteBtn').click();
  await expect.poll(() => page.evaluate(() => allEntries.some(e => e.id === 'ci_kz'))).toBe(true);
  await expectNoErrors(errors);
});

test('«Статистика» в «Ещё» открывает «Список» → «Статистика»', async ({ page }, info) => {
  test.skip(!isPhone(info), 'на компьютере «Статистика» — своя вкладка панели');
  const { errors } = await openApp(page);
  await page.evaluate(() => mnavShow('more'));
  const btn = page.locator('#moreActionsSlot #openStatsBtn');
  await expect(btn).toBeVisible();
  await btn.click();
  await expect(page.locator('body')).toHaveClass(/mtab-list/);
  await expect(page.locator('body')).toHaveClass(/list-stats/);
  await expect(page.locator('#listSwitch [data-lsw="stats"]')).toHaveAttribute('aria-selected', 'true');
  await expectNoErrors(errors);
});

test('«Статистики» в шапке компьютера нет — там она вкладка панели', async ({ page }, info) => {
  test.skip(isPhone(info));
  await openApp(page);
  await expect(page.locator('#openStatsBtn')).toBeHidden();
});

test('значок «Проверки данных»: первый подсчёт тихий, новое — ржавое, после просмотра снова тихое', async ({ page }) => {
  // «Город a»…«Город f» рядом — похожие названия: замечания есть с самого начала
  // (буквы, а не цифры: разные числа с v3.30 — разные места, не опечатка)
  const similar = Array.from({ length: 6 }, (_, i) => ({
    id: 'v327_s' + i,
    type: 'city',
    name: 'Город ' + 'abcdef'[i],
    year: 2020,
    month: 1,
    lat: 46 + i * 0.05,
    lng: 2 + i * 0.05,
    countryKey: 'France',
    photos: [],
    purpose: 'tourism',
    status: 'visited',
    color: '#3F5240'
  }));
  const { errors } = await openApp(page, { entries: [...sampleEntries(), ...similar] });
  const badge = page.locator('#openDiagnosticsBtn .diag-badge');
  await expect(badge).toHaveClass(/is-quiet/);
  await expect(badge).toHaveAttribute('title', /новых нет$/);
  // появилось новое похожее название — значок ржавый
  await page.evaluate(() => {
    allEntries.push({ ...allEntries.find(e => e.id === 'v327_s0'), id: 'v327_new', name: 'Город z', lat: 46.4, lng: 2.4 });
    computeDiagnosticsBadgeNow();
  });
  await expect(badge).not.toHaveClass(/is-quiet/);
  await expect(badge).toHaveAttribute('title', /^Новых замечаний: \d+ из \d+$/);
  // открыли проверку — новое просмотрено, значок снова тихий
  await page.evaluate(() => document.getElementById('openDiagnosticsBtn').click());
  await expect(page.locator('#diagnosticsModal')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(() => computeDiagnosticsBadgeNow());
  await expect(badge).toHaveClass(/is-quiet/);
  await expectNoErrors(errors);
});

test('у друзей нет выгрузок данных, «Карты без сети», «Настроек» и вкладки «Данные»', async ({ page }, info) => {
  const { errors } = await openApp(page, { build: 'friends' });
  for (const id of ['backupSection', 'offlineMapSection', 'moreDataToggle', 'backupHint']) await expect(page.locator('#' + id)).toHaveCount(0);
  // разметка без <script>: код приложения с v3.33 стоит в <body>
  expect(
    await page.evaluate(() =>
      (() => {
        const b = document.body.cloneNode(true);
        b.querySelectorAll('script').forEach(s => s.remove());
        return b.innerHTML;
      })().includes('есть что проверить')
    )
  ).toBe(false);
  for (const label of ['JSON', 'CSV', 'XLSX', 'GPX', 'KML'])
    await expect(page.locator('button:visible', { hasText: new RegExp('^\\s*' + label) })).toHaveCount(0);
  if (isPhone(info)) {
    await page.evaluate(() => mnavShow('more'));
    await expect(page.locator('#mnavSheetTitle, .mnav-sheet-title').first()).toBeVisible();
    await expect(page.getByText('Резервная копия', { exact: false })).toHaveCount(0);
  } else await expect(page.locator('#stab-data')).toBeHidden();
  await expectNoErrors(errors);
});

test('карточка места: незнакомая цель или нет даты — без висящих «· —» и «·»', async ({ page }) => {
  // цель из старых данных, которой нет в списке целей; у Сочи нет ни года, ни месяца
  const entries = sampleEntries().map(e =>
    e.id === 'ci_kz' ? { ...e, purpose: 'old-purpose' } : e.id === 'ci_so' ? { ...e, year: undefined, month: undefined } : e
  );
  const { errors } = await openApp(page, { entries });
  const popup = page.locator('.leaflet-popup-content');
  await page.evaluate(() => focusEntry(allEntries.find(e => e.id === 'ci_kz')));
  await expect(popup).toContainText('Казань');
  let text = await popup.innerText();
  expect(text).not.toMatch(/·\s*—/);
  expect(text).toContain('2022');
  await page.evaluate(() => map.closePopup());
  await page.evaluate(() => focusEntry(allEntries.find(e => e.id === 'ci_so')));
  await expect(popup).toContainText('Сочи');
  text = await popup.innerText();
  expect(text).not.toMatch(/(^|\n)\s*·/); // строка не начинается с точки
  expect(text).toContain('Туризм');
  await expectNoErrors(errors);
});

test('шторка, уезжая вниз, не пустеет', async ({ page }, info) => {
  test.skip(!isPhone(info), 'шторка — только на телефоне');
  const { errors } = await openApp(page);
  await page.evaluate(() => mnavShow('list'));
  await page.waitForTimeout(400);
  const visibleRows = () => page.evaluate(() => [...document.querySelectorAll('.entry-row')].filter(r => r.getBoundingClientRect().height > 0).length);
  expect(await visibleRows()).toBeGreaterThan(0);
  await page.evaluate(() => mnavShow('map'));
  expect(await page.evaluate(() => document.body.dataset.mclosing)).toBe('list');
  expect(await visibleRows()).toBeGreaterThan(0); // раньше лист пустел сразу
  await expect.poll(() => page.evaluate(() => document.body.dataset.mclosing || '')).toBe('');
  await expectNoErrors(errors);
});

test('квиз: после ответа кнопки вариантов не сдвигаются', async ({ page }) => {
  const { errors } = await openApp(page);
  await page.evaluate(() => document.getElementById('openQuizBtn').click());
  const start = page.locator('#quizBody button').filter({ hasText: /^Начать$/ });
  if (await start.count()) await start.first().click();
  const opt = page.locator('#quizBody [data-qopt]').first();
  await expect(opt).toBeVisible();
  const before = await page.evaluate(() => [...document.querySelectorAll('#quizBody [data-qopt]')].map(b => Math.round(b.getBoundingClientRect().top)));
  await expect(page.locator('#quizNext')).toBeHidden();
  await opt.click();
  await expect(page.locator('#quizNext')).toBeVisible();
  const after = await page.evaluate(() => [...document.querySelectorAll('#quizBody [data-qopt]')].map(b => Math.round(b.getBoundingClientRect().top)));
  expect(after).toEqual(before);
  await expectNoErrors(errors);
});

test('легенда объясняет сердце и кружок с числом', async ({ page }) => {
  const { errors } = await openApp(page);
  const legend = page.locator('#legend');
  await expect(legend.locator('.lg-heart')).toHaveCount(1);
  await expect(legend.locator('.lg-cluster')).toHaveCount(1);
  const text = await legend.evaluate(el => el.textContent.replace(/\s+/g, ' '));
  expect(text).toContain('Любимый город — сердце');
  expect(text).toContain('Кружок с числом — несколько мест рядом');
  await expectNoErrors(errors);
});

const LINKED = {
  instagramUrl: 'https://www.instagram.com/p/example/',
  mapLinkUrl: 'https://example.com/map',
  docLinkUrl: 'https://example.com/doc'
};

test('ссылки в «Истории» и карточке места — линейные значки, не эмодзи', async ({ page }) => {
  const entries = sampleEntries().map(e => (e.id === 'ci_tb' ? { ...e, ...LINKED } : e));
  const { errors } = await openApp(page, { entries });
  await page.evaluate(() => openTripStory('Кавказ 2023'));
  const badges = page.locator('#storyFeed .story-card[data-entry-id="ci_tb"] .ig-badge');
  await expect(badges).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    await expect(badges.nth(i).locator('svg.row-ico')).toHaveCount(1);
    expect(await badges.nth(i).innerText()).not.toMatch(EMOJI);
  }
  await page.evaluate(() => (document.getElementById('storyModal').style.display = 'none'));
  await page.evaluate(() => focusEntry(allEntries.find(e => e.id === 'ci_tb')));
  const popup = page.locator('.leaflet-popup-content');
  await expect(popup).toContainText('Тбилиси');
  expect(await popup.innerText()).not.toMatch(EMOJI);
  expect(await popup.locator('svg.row-ico').count()).toBeGreaterThan(0);
  await expectNoErrors(errors);
});

test('поиск: маршрут без флага отмечен ◆, как в ключе списка, а не булавкой', async ({ page }, info) => {
  // пока список на виду, подсказка его записи не повторяет (v3.35) — смотрим на компьютере из «Статистики»
  test.skip(isPhone(info), 'на телефоне поиск стоит в «Списке»');
  const { errors } = await openApp(page);
  await page.click('#stab-stats');
  // ввод в поле сам открывает «Список», где своих строк нет, — подсказку рисуем при скрытом списке
  await page.evaluate(() => renderWorldSuggest('Поход'));
  const item = page.locator('.ws-own', { hasText: 'Поход в Подмосковье' });
  await expect(item).toBeVisible();
  await expect(item.locator('.ws-glyph')).toHaveText('◆');
  expect(await item.innerText()).not.toMatch(EMOJI);
  await expectNoErrors(errors);
});

test('страница поездки: название один раз, одно ведущее число, тихая «+ заметка»', async ({ page }, info) => {
  const { errors } = await openApp(page);
  await page.evaluate(() => openTripPage('Кавказ 2023'));
  await expect(page.locator('#tripPageTitle')).toHaveText('Кавказ 2023');
  const body = page.locator('#tripPageBody');
  expect(await body.evaluate(el => (el.textContent.match(/Кавказ 2023/g) || []).length)).toBe(0);
  await expect(body.locator('.tp-lead')).toHaveCount(1);
  await expect(body.locator('.tp-stat')).toHaveCount(0);
  const lead = await body.locator('.tp-lead b').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  const fact = await body.locator('.tp-facts').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  expect(lead).toBeGreaterThanOrEqual(2 * fact);
  const note = body.locator('.tp-add-note').first();
  await expect(note).toHaveCount(1);
  await expect(note).toHaveAttribute('aria-label', /^Добавить заметку к «/);
  const look = await note.evaluate(el => {
    const s = getComputedStyle(el);
    return { bg: s.backgroundColor, border: s.borderTopWidth };
  });
  expect(look.bg).toBe('rgba(0, 0, 0, 0)'); // ссылка, а не кнопка-плашка
  expect(look.border).toBe('0px');
  if (!isPhone(info)) {
    // на компьютере — при наведении на остановку
    expect(await note.evaluate(el => getComputedStyle(el).opacity)).toBe('0');
    await note.focus();
    await expect.poll(() => note.evaluate(el => getComputedStyle(el).opacity)).toBe('1');
  }
  await expectNoErrors(errors);
});

test('обложка поездки: под фото — год-оттиск; не загрузилось — оттиск остаётся', async ({ consoleErrors, page }, info) => {
  consoleErrors.allow(/status of 404 \(Not Found\) @ https:\/\/img\.example\.com\/broken\.png/); // битая обложка — нарочно
  const entries = sampleEntries().map(e =>
    e.id === 'ci_tb'
      ? { ...e, photos: ['https://img.example.com/ok.png'] }
      : e.id === 'ci_kz'
        ? { ...e, trip: 'Казань 2022', photos: ['https://img.example.com/broken.png'] }
        : e
  );
  const OK = png(120, 90, 60);
  const { errors } = await openApp(page, {
    entries,
    mocks: {
      'img.example.com/ok.png': () => ({ status: 200, contentType: 'image/png', body: OK }),
      'img.example.com/broken.png': () => ({ status: 404, body: '' })
    }
  });
  if (isPhone(info)) await page.evaluate(() => mnavShow('trips'));
  else await page.click('#stab-trips');
  const ok = page.locator('.trip-tile', { hasText: 'Кавказ 2023' }).locator('.trip-tile-lead');
  await expect(ok.locator('.trip-tile-stamp')).toHaveCount(1);
  await expect(ok.locator('img.trip-tile-cover.is-loaded')).toHaveCount(1);
  await expect.poll(() => ok.locator('img').evaluate(el => getComputedStyle(el).opacity)).toBe('1');
  const broken = page.locator('.trip-tile', { hasText: 'Казань 2022' }).locator('.trip-tile-lead');
  await expect(broken.locator('img')).toHaveCount(0);
  await expect(broken.locator('.trip-tile-stamp')).toBeVisible();
  await expectNoErrors(errors);
});

// контраст двух цветов «rgb(…)»
function contrast(a, b) {
  const lum = s => {
    const [r, g, bb] = s
      .match(/[\d.]+/g)
      .slice(0, 3)
      .map(v => {
        const c = +v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bb;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

for (const theme of ['light', 'dark'])
  test(`«История», ${theme}: «Остановка N из M» на неактивной карточке — от 4,5 : 1`, async ({ page }) => {
    const { errors } = await openApp(page, { theme });
    await page.evaluate(() => openTripStory('Кавказ 2023'));
    const card = page.locator('#storyFeed .story-card:not(.active)').first();
    await expect(card).toBeVisible();
    const c = await card.locator('.story-card-step').evaluate(el => {
      let op = 1;
      for (let n = el; n; n = n.parentElement) op *= +getComputedStyle(n).opacity;
      let bg = 'rgba(0, 0, 0, 0)';
      for (let n = el; n && /rgba\(0, 0, 0, 0\)|transparent/.test(bg); n = n.parentElement) bg = getComputedStyle(n).backgroundColor;
      return { fg: getComputedStyle(el).color, bg, op };
    });
    expect(c.op).toBe(1); // приглушение — цветом, не прозрачностью текста
    expect(contrast(c.fg, c.bg)).toBeGreaterThanOrEqual(4.5);
    await expectNoErrors(errors);
  });

test('мини-карта «Истории» сразу занимает рамку, когда та меняет размер', async ({ page }, info) => {
  test.skip(isPhone(info), 'на компьютере карта — колонка слева');
  const { errors } = await openApp(page);
  await page.evaluate(() => openTripStory('Кавказ 2023'));
  // первый перелёт к остановке закончился (он сам пересчитывает размер) — дальше карта стоит
  await page.waitForTimeout(3500);
  // рамка стала шире без изменения окна (раньше карта узнавала об этом только после перелёта)
  await page.evaluate(() => (document.querySelector('.story-map-pane').style.width = '55%'));
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const el = document.getElementById('storyMap');
          return Math.abs(storyMap.getSize().x - el.clientWidth);
        }),
      { timeout: 1000 }
    )
    .toBeLessThanOrEqual(1);
  await expectNoErrors(errors);
});

for (const theme of ['light', 'dark'])
  test(`«Обычная», ${theme}: стыки плиток над океаном не светятся`, async ({ page }, info) => {
    test.skip(isPhone(info));
    const TILE = png(170, 211, 223); // вода OpenStreetMap
    const { errors } = await openApp(page, { theme, mocks: { 'tile.openstreetmap.org': () => ({ status: 200, contentType: 'image/png', body: TILE }) } });
    // плитки на пиксель меньше — настоящие зазоры между ними, как при дробном масштабе
    await page.addStyleTag({ content: 'img.leaflet-tile{width:255px!important;height:255px!important}' });
    await page.evaluate(() => {
      setBasemap('street');
      map.setView([0, -150], 4, { animate: false });
    });
    await expect
      .poll(() => page.evaluate(() => [...document.querySelectorAll('#map img.leaflet-tile')].filter(i => i.complete && i.naturalWidth).length))
      .toBeGreaterThan(8);
    await page.waitForTimeout(500); // плитки проявляются за 0,2 с
    expect(await offColourPixels(page, { x: 450, y: 150, width: 550, height: 500 })).toBe(0);
    await page.evaluate(() => setBasemap('plain'));
    await expectNoErrors(errors);
  });
