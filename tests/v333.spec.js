// v3.33: версия для друзей — первая загрузка (FF1), имя автора (FF2), дом без
// города (FF3); в режиме просмотра нет кнопок, которые меняют данные.
// Имена и город — выдуманные: «Тестовый Автор», «Тестоград».
const { test, expect } = require('@playwright/test');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { openApp, sampleEntries, sampleRaces, expectNoErrors, readBaked, ROOT, APP } = require('./helpers');

const NAME = 'Тестовый Автор';
const HOME = { name: 'Тестоград, Россия', lat: 54.2, lng: 45.1, countryKey: 'Russia' };

// Версия для друзей из файла данных — тем же скриптом, что и на сайте
function buildFriends(data) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'friends-v333-'));
  const dataFile = path.join(tmp, 'data.json');
  fs.writeFileSync(dataFile, typeof data === 'string' ? data : JSON.stringify(data));
  const out = path.join(tmp, 'friends', 'index.html');
  const log = execFileSync(
    process.execPath,
    [path.join(ROOT, 'scripts', 'build-friends.mjs'), '--src', path.join(APP, 'index.html'), '--out', out, '--data', dataFile],
    {
      env: { ...process.env, FRIENDS_DELAY_DAYS: '0' }
    }
  ).toString();
  return { out, html: fs.readFileSync(out, 'utf8'), log };
}
const sampleData = extra => ({ savedAt: '2026-11-01T10:00:00.000Z', entries: sampleEntries(), races: sampleRaces(), tripMeta: {}, ...extra });

// Дом на этом устройстве — выдуманный город (настройка, в файл данных не пишется)
async function seedHome(page) {
  await page.addInitScript(home => localStorage.setItem('travel-map-home', JSON.stringify(home)), HOME);
}

// Поле «Имя автора для версии для друзей»: на телефоне — «Ещё» → «Данные и
// настройки», на компьютере — вкладка «Данные» боковой панели
async function authorField(page, info) {
  if (info.project.name === 'phone') {
    await page.click('[data-mtab-btn="more"]');
    if (!(await page.locator('#friendsAuthorInput').isVisible())) await page.click('#moreDataToggle');
  } else await page.click('#stab-data');
  const input = page.locator('#friendsAuthorInput');
  await input.scrollIntoViewIfNeeded();
  return input;
}

async function friendsFacts(page) {
  return page.evaluate(() => {
    const marker = document.querySelector('.home-marker');
    const holder = marker && marker.closest('[aria-label]');
    const plate = document.getElementById('mapWelcomeTitle');
    return {
      h1: document.querySelector('header h1').textContent.replace(/\s+/g, ' ').trim(),
      author: (document.querySelector('header .ro-author') || { textContent: '' }).textContent.replace(/^\s*·\s*/, '') || null,
      plate: plate ? plate.textContent : null,
      homeLabel: holder && holder.getAttribute('aria-label'),
      homeTitle: holder && holder.getAttribute('title'),
      statHome: (document.getElementById('statHomeF') || {}).textContent || null
    };
  });
}

test.describe('FF2: имя автора — из настроек основной версии в версию для друзей', () => {
  test('поле пустое — у друзей всё как раньше, «автор»; имя задано — в шапке, на плашке и в паспорте', async ({ page }, info) => {
    test.setTimeout(90000);
    // основная версия: имя вписано в настройках и сохранено в файле данных
    const { errors } = await openApp(page);
    const input = await authorField(page, info);
    await expect(input).toHaveValue('');
    await input.fill('  Тестовый   Автор ');
    await input.press('Enter');
    await expect(page.locator('#toast')).toContainText('Имя для версии для друзей сохранено');
    await expect(input).toHaveValue(NAME);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('travel-map-data')));
    expect(saved.author.name).toBe(NAME);
    expect(saved.author.updatedAt).toBeGreaterThan(0);
    // после перезапуска имя на месте
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
    await expect(await authorField(page, info)).toHaveValue(NAME);
    await expectNoErrors(errors);

    // версия для друзей без имени — нейтрально
    const plain = buildFriends(sampleData());
    expect(readBaked(plain.html).authorName).toBeUndefined();
    const p2 = await page.context().newPage();
    const o2 = await openApp(p2, { build: 'friends', friendsHtml: plain.out });
    const f2 = await friendsFacts(p2);
    expect(f2.author).toBeNull();
    expect(f2.h1).not.toContain('·');
    expect(f2.plate).toBe('Карта друга');
    expect(f2.homeLabel).toBe('Дом автора, Россия');
    await expectNoErrors(o2.errors);
    await p2.close();

    // с именем — тот самый файл данных основной версии
    const named = buildFriends({ ...sampleData(), author: saved.author });
    expect(readBaked(named.html).authorName).toBe(NAME);
    expect(named.log).not.toContain(NAME); // имя в отчёт сборки не пишется
    const p3 = await page.context().newPage();
    const o3 = await openApp(p3, { build: 'friends', friendsHtml: named.out });
    const f3 = await friendsFacts(p3);
    expect(f3.author).toBe(NAME);
    expect(f3.plate).toBe('Карта путешествий\u00a0· ' + NAME);
    expect(f3.homeLabel).toBe('Дом · ' + NAME + ', Россия');
    // имя видно в шапке на любой ширине (на телефоне — отдельной строкой под заголовком)
    await expect(p3.locator('header .ro-author')).toBeVisible();
    const box = await p3.locator('header .ro-author').boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(p3.viewportSize().width + 1);
    // паспорт: строка с именем на обложке
    await p3.click('#mapWelcomePassport');
    await expect(p3.locator('.pp-cover-holder')).toHaveText(NAME);
    // поля для имени у друзей нет
    expect(await p3.locator('#friendsAuthorInput').count()).toBe(0);
    await expectNoErrors(o3.errors);
  });

  test('имя стёрто — у друзей снова «автор»; разметка из имени не исполняется', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
    const { errors } = await openApp(page);
    const input = await authorField(page, info);
    await input.fill('<img src=x onerror=alert(1)>Тест');
    await input.press('Enter');
    const first = await page.evaluate(() => JSON.parse(localStorage.getItem('travel-map-data')).author);
    expect(first.name).not.toMatch(/[<>]/);
    await input.fill('');
    await input.press('Enter');
    await expect(page.locator('#toast')).toContainText('в версии для друзей будет «Карта друга»');
    const cleared = await page.evaluate(() => JSON.parse(localStorage.getItem('travel-map-data')).author);
    expect(cleared.name).toBe('');
    expect(cleared.updatedAt).toBeGreaterThanOrEqual(first.updatedAt);
    // резервная копия несёт имя (или его отсутствие) тоже
    const exported = await page.evaluate(() => JSON.parse(serializeSync(currentSyncData())));
    expect(exported.author).toEqual(cleared);
    const built = buildFriends({ ...sampleData(), author: cleared });
    expect(readBaked(built.html).authorName).toBeUndefined();
    // а хитрое имя в файле данных — только текстом
    const tricky = buildFriends({ ...sampleData(), author: { name: '<img src=x onerror=alert(1)>Тест', updatedAt: 5 } });
    expect(tricky.html).not.toContain('<img src=x');
    const p2 = await page.context().newPage();
    p2.on('dialog', () => errors.push('сработал alert из имени'));
    const o2 = await openApp(p2, { build: 'friends', friendsHtml: tricky.out });
    expect(await p2.locator('header .ro-author img, #mapWelcome img').count()).toBe(0);
    await expectNoErrors([...errors, ...o2.errors]);
  });

  test('имя доходит через синхронизацию с GitHub — тем же путём, что и записи', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
    // устройство с именем: файл данных уходит в репозиторий вместе с именем
    const { errors } = await openApp(page);
    await (await authorField(page, info)).fill(NAME);
    await page.locator('#friendsAuthorInput').press('Enter');
    const file = await page.evaluate(() => serializeSync(currentSyncData()));
    expect(JSON.parse(file).author.name).toBe(NAME);
    // другое устройство без имени получает его при слиянии
    const merged = await page.evaluate(remote => {
      const local = { ...currentSyncData(), author: { name: '', updatedAt: 0 } };
      return mergeSyncData(local, JSON.parse(remote)).author;
    }, file);
    expect(merged.name).toBe(NAME);
    // и ровно этот файл собирает версию для друзей (как в .github/workflows/friends.yml)
    expect(readBaked(buildFriends(file).html).authorName).toBe(NAME);
    await expectNoErrors(errors);
  });
});

test.describe('FF3: город дома не попадает в версию для друзей', () => {
  test('ни в подписях, ни в подсказках, ни в статистике и паспорте, ни в файле', async ({ page }, info) => {
    test.setTimeout(60000);
    await seedHome(page);
    // основная версия: город дома — настройка устройства, в файл данных не идёт
    const main = await openApp(page);
    expect(await page.evaluate(() => localStorage.getItem('travel-map-data'))).not.toContain('Тестоград');
    expect(await page.evaluate(() => serializeSync(currentSyncData()))).not.toContain('Тестоград');
    // а в основной версии он по-прежнему виден целиком
    expect((await friendsFacts(page)).homeLabel).toBe('Дом: Тестоград, Россия');
    await expectNoErrors(main.errors);

    const built = buildFriends(sampleData({ author: { name: NAME, updatedAt: 1 } }));
    expect(built.html).not.toContain('Тестоград');
    // описание для превью ссылки — без города и без имени-пустышки
    const og = (built.html.match(/<meta property="og:description" content="([^"]*)"/) || [])[1] || '';
    expect(og).not.toMatch(/Москва|Тестоград|Дом:/);

    // версия для друзей открыта на том же устройстве — там, где дом задан
    const p2 = await page.context().newPage();
    const { errors } = await openApp(p2, { build: 'friends', friendsHtml: built.out });
    const f = await friendsFacts(p2);
    expect(f.homeLabel).toBe('Дом · ' + NAME + ', Россия');
    expect(f.homeTitle || '').not.toContain('Тестоград');
    expect(f.statHome).toBe('Россия');
    // всплывающая карточка дома
    await p2.evaluate(() => {
      const m = document.querySelector('.home-marker').closest('.leaflet-marker-icon');
      m.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await expect(p2.locator('.home-popup-title')).toContainText('Дом · ' + NAME);
    // паспорт: страница «о путешественнике»
    await p2.click('#mapWelcomePassport');
    await p2.evaluate(() => document.getElementById('ppNext').click());
    await p2.waitForTimeout(300);
    // нигде на странице — ни в тексте, ни в title/aria-label/подсказках
    // (вывод — только окрестности находки, не вся страница)
    const leaks = await p2.evaluate(() => {
      const h = document.documentElement.outerHTML;
      const out = [];
      for (let i = h.indexOf('Тестоград'); i >= 0; i = h.indexOf('Тестоград', i + 1)) out.push(h.slice(Math.max(0, i - 160), i + 40));
      return out;
    });
    expect(leaks).toEqual([]);
    await expectNoErrors(errors);
  });
});

test.describe('только просмотр: кнопок, которые меняют данные, нет', () => {
  // данные, на которых «Проверка данных» находит много: города без отметки
  // страны за год, город не в своей стране, похожие на одну поездку записи
  const entries = () => {
    const e = sampleEntries();
    e.find(x => x.id === 'ci_pf').countryKey = 'Germany'; // Париж записан не в ту страну
    e.push(
      {
        id: 'ci_x1',
        type: 'city',
        name: 'Лион',
        year: 2018,
        month: 6,
        lat: 45.76,
        lng: 4.84,
        countryKey: 'France',
        status: 'visited',
        color: '#3F5240',
        photos: []
      },
      {
        id: 'ci_x2',
        type: 'city',
        name: 'Анси',
        year: 2018,
        month: 6,
        lat: 45.9,
        lng: 6.13,
        countryKey: 'France',
        status: 'visited',
        color: '#3F5240',
        photos: []
      }
    );
    return e;
  };
  const CHANGING =
    '[data-fixcountry-idx], #fixAllCountriesBtn, [data-addcountry-idx], #addAllCountriesBtn, [data-merge-idx], [data-merge-name], [data-linkcountry], [data-fixcenter], [data-findplace], [data-dismiss-a], [data-flighttrip], #fixWpCountriesBtn, #restorePairsBtn';

  test('«Проверка данных»: в основной версии кнопки есть, у друзей — нет', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
    const main = await openApp(page, { entries: entries() });
    await page.evaluate(() => renderDiagnostics());
    expect(await page.locator('#diagnosticsBody [data-addcountry-idx]').count()).toBeGreaterThan(0);
    expect(await page.locator('#diagnosticsBody').locator(CHANGING).count()).toBeGreaterThan(2);
    await expectNoErrors(main.errors);

    const built = buildFriends(sampleData({ entries: entries() }));
    const p2 = await page.context().newPage();
    const { errors } = await openApp(p2, { build: 'friends', friendsHtml: built.out });
    await expect(p2.locator('#openDiagnosticsBtn')).toBeHidden();
    await p2.evaluate(() => renderDiagnostics());
    const body = p2.locator('#diagnosticsBody');
    await expect(body).toContainText('Франция'); // находки показаны…
    expect(await body.locator(CHANGING).count()).toBe(0); // …а кнопок «исправить» нет
    expect(await body.locator('input').count()).toBe(0);
    const texts = await body.locator('button').allTextContents();
    expect(texts.filter(t => /Отметить|Исправить|Объединить|Связать|Привязать|Перенести|Сократить/.test(t))).toEqual([]);
    await expectNoErrors(errors);
  });

  test('у друзей нет форм и кнопок правки на экране', async ({ page }) => {
    const { errors } = await openApp(page, { build: 'friends' });
    for (const sel of ['#friendsAuthorSection', '#homeChangeBtn', '#importBtn', '#syncConnectBtn', '#openPhotoImportBtn'])
      expect(await page.locator(sel + ':visible').count(), sel).toBe(0);
    await expectNoErrors(errors);
  });
});

test.describe('FF1: первая загрузка версии для друзей', () => {
  test('при включении телефонной раскладки лист не выезжает пустым', async ({ page }, info) => {
    test.skip(info.project.name !== 'phone', 'лист — только на телефоне');
    // На медленном телефоне браузер успевал нарисовать панель в раскладке
    // компьютера, и при переходе на телефонную она пустым листом уезжала вниз
    // как раз, когда гасла заставка. Тот же переход — поворот экрана: ширина
    // компьютера и обратно. Здесь он воспроизводится без случайностей загрузки.
    await page.addInitScript(() => {
      window.__sheetRuns = [];
      document.addEventListener(
        'transitionrun',
        e => {
          if (e.target && e.target.id === 'sidebar') window.__sheetRuns.push(e.propertyName);
        },
        true
      );
    });
    const { errors } = await openApp(page, { build: 'friends' });
    const phone = page.viewportSize();
    await page.setViewportSize({ width: 1200, height: 800 });
    await page.waitForFunction(() => !document.body.classList.contains('mnav'));
    await page.waitForTimeout(300);
    await page.evaluate(() => (window.__sheetRuns = []));
    await page.setViewportSize(phone);
    await page.waitForFunction(() => document.body.classList.contains('mnav'));
    await page.waitForTimeout(600); // дольше анимации листа (0,24 с): события о ней приходят с кадром
    expect(await page.evaluate(() => window.__sheetRuns)).toEqual([]);
    // а открывается лист по-прежнему плавно
    expect(await page.evaluate(() => document.body.classList.contains('mnav-snap'))).toBe(false);
    await page.click('[data-mtab-btn="trips"]');
    await expect.poll(() => page.evaluate(() => window.__sheetRuns)).toContain('transform');
    await expectNoErrors(errors);
  });

  test('заставка: сразу в нужной теме, с полосой загрузки; без анимации при «меньше движения»', async ({ page }, info) => {
    test.skip(info.project.name !== 'phone', 'достаточно одной раскладки');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // заставка живёт только во время загрузки — смотрим на неё в это время
    await page.addInitScript(() => {
      const seen = (window.__bootSeen = { theme: null, role: null, anim: null, steps: [] });
      new MutationObserver((_, obs) => {
        const bar = document.getElementById('bootBar');
        if (!bar || !bar.firstElementChild) return;
        obs.disconnect();
        seen.theme = document.documentElement.getAttribute('data-theme');
        seen.role = bar.getAttribute('role');
        seen.anim = getComputedStyle(bar.firstElementChild).animationName;
        new MutationObserver(() => seen.steps.push(bar.getAttribute('aria-valuenow'))).observe(bar, { attributes: true, attributeFilter: ['aria-valuenow'] });
      }).observe(document, { childList: true, subtree: true });
    });
    const { errors } = await openApp(page, { build: 'friends', theme: 'dark' });
    const seen = await page.evaluate(() => window.__bootSeen);
    expect(seen.theme).toBe('dark'); // тёмная с первого кадра, без вспышки светлой
    expect(seen.role).toBe('progressbar');
    expect(seen.anim).toBe('none');
    expect(seen.steps.at(-1)).toBe('100');
    // заставка не прячет текст до шрифтов навсегда: класс снят
    expect(await page.evaluate(() => document.documentElement.classList.contains('boot-fonts'))).toBe(false);
    await expectNoErrors(errors);
  });

  test('сборка: шрифты заставки — заранее, код — сразу после заставки, остальные шрифты — в конце', async ({}, info) => {
    test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
    const check = (html, prefix) => {
      const preloads = [...html.matchAll(/<link rel="preload" href="([^"]+)" as="font" type="font\/woff2" crossorigin>/g)].map(m => m[1]);
      expect(preloads.length).toBe(4);
      const boot = html.match(/<style id="appFonts">([\s\S]*?)<\/style>/)[1];
      for (const href of preloads) {
        expect(href.startsWith(prefix + 'fonts/')).toBe(true);
        expect(boot).toContain(`url(${href})`); // тот же адрес — иначе шрифт скачается дважды
      }
      const at = s => html.indexOf(s);
      expect(at('id="appFonts"')).toBeLessThan(at('</head>'));
      expect(at('<script type="module"')).toBeGreaterThan(at('id="bootOverlay"'));
      expect(at('<script type="module"')).toBeLessThan(at('<header'));
      expect(at('id="appFontsRest"')).toBeGreaterThan(at('<script type="module"'));
      expect(html).not.toMatch(/https?:\/\/(?!echernyshevskiy\.github\.io|www\.w3\.org)[^"'\s)]*\.(woff2|css)/);
    };
    check(fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), '');
    check(buildFriends(sampleData()).html, '../');
  });
});
