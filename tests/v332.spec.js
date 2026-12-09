// v3.32: телефон и доступность по разбору 06.12 (F4, F5, F6, F7, F11, F30):
// ошибка формы у самого поля, «Статус» — группа с недоступными вариантами у
// маршрута, наведение только при мыши и без бледных пар, графики «По годам» не
// шире шторки, ♥ в списке от 3 : 1, одинаковые группы «Итогов» и «Ещё».
// Проверка «нет :hover вне @media (hover: hover)» — модульная, tests/unit/hover-media.test.js.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, sampleEntries, toggleTheme } = require('./helpers');
const { manyYearsEntries } = require('./fixtures/many-years');

const isPhone = info => info.project.name === 'phone';

// контраст текста элемента с фоном под ним (первый непрозрачный фон у него или родителей)
async function contrastOf(page, sel) {
  return page.evaluate(sel => {
    const parse = c => {
      const p = c
        .match(/rgba?\(([^)]+)\)/)[1]
        .split(/[ ,/]+/)
        .filter(Boolean)
        .map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    };
    const lum = c =>
      [0.2126, 0.7152, 0.0722].reduce((s, k, i) => {
        const x = c[i] / 255;
        return s + k * (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
      }, 0);
    const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
    let bg = [255, 255, 255, 1];
    for (let n = el; n; n = n.parentElement) {
      const b = parse(getComputedStyle(n).backgroundColor);
      if (b[3] >= 1) {
        bg = b;
        break;
      }
    }
    const fg = parse(getComputedStyle(el).color);
    const mix = [0, 1, 2].map(i => fg[i] * fg[3] + bg[i] * (1 - fg[3]));
    const [a, b] = [lum(mix), lum(bg)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  }, sel);
}

async function openForm(page, info) {
  if (isPhone(info)) await page.click('[data-mtab-btn="add"]');
  else await page.click('#stab-add');
}

test.describe('ошибка формы — у самого поля (F4)', () => {
  test('страна не выбрана: строка под полем, рамка, фокус, aria; исправили — пропала', async ({ page }, info) => {
    const { errors } = await openApp(page);
    await openForm(page, info);
    await page.click('#typeToggle [data-type="country"]');
    await page.click('#saveBtn');
    const field = page.locator('#countrySearch');
    const note = page.locator('#countrySearchError');
    await expect(note).toBeVisible();
    await expect(note).toHaveText('Выберите страну из подсказок или на карте');
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAttribute('aria-describedby', /countrySearchError/);
    // строка — под полем, рамка — сургучными чернилами
    const [f, n] = [await field.boundingBox(), await note.boundingBox()];
    expect(n.y).toBeGreaterThanOrEqual(f.y + f.height - 1);
    expect(await field.evaluate(el => getComputedStyle(el).borderTopColor)).toBe(
      await page.evaluate(() => {
        const d = document.createElement('div');
        d.style.color = 'var(--danger-ink)';
        document.body.appendChild(d);
        const c = getComputedStyle(d).color;
        d.remove();
        return c;
      })
    );
    expect(await contrastOf(page, '#countrySearchError')).toBeGreaterThanOrEqual(4.5);
    // поле начали править — ошибка уходит
    await field.pressSequentially('Гру');
    await expect(note).toHaveCount(0);
    await expect(field).not.toHaveAttribute('aria-invalid', /.*/);
    await expect(field).not.toHaveAttribute('aria-describedby', /countrySearchError/);
    await expectNoErrors(errors);
  });

  test('город: ошибка уходит, когда место выбрано из подсказок; смена типа тоже убирает', async ({ page }, info) => {
    const { errors } = await openApp(page);
    await openForm(page, info);
    await page.click('#typeToggle [data-type="city"]');
    await page.click('#saveBtn');
    await expect(page.locator('#citySearchError')).toBeVisible();
    await expect(page.locator('#citySearch')).toBeFocused();
    // выбор места (не ввод текста) — тоже исправление
    await page.evaluate(() => setSelectedTag('citySelectedTag', 'Тбилиси', () => {}));
    await expect(page.locator('#citySearchError')).toHaveCount(0);
    await expect(page.locator('#citySearch')).not.toHaveAttribute('aria-invalid', /.*/);
    await page.click('#saveBtn').catch(() => {});
    await page.click('#typeToggle [data-type="country"]');
    await page.click('#saveBtn');
    await expect(page.locator('#countrySearchError')).toBeVisible();
    await page.click('#typeToggle [data-type="city"]');
    await expect(page.locator('#addEntrySection .field-error')).toHaveCount(0);
    await expectNoErrors(errors);
  });

  test('маршрут по городам: «минимум 2 города» — у поля городов', async ({ page }, info) => {
    const { errors } = await openApp(page);
    await openForm(page, info);
    await page.click('#typeToggle [data-type="route"]');
    await page.click('[data-source="cities"]');
    await page.click('#saveBtn');
    await expect(page.locator('#routeCitySearchError')).toHaveText('Добавьте минимум 2 города для маршрута');
    await expect(page.locator('#routeCitySearch')).toBeFocused();
    await expect(page.locator('#routeCitySearch')).toHaveAttribute('aria-invalid', 'true');
    await expectNoErrors(errors);
  });

  test('телефон с клавиатурой: поле и строка ошибки видны, не под кнопками', async ({ page }, info) => {
    test.skip(!isPhone(info), 'клавиатура — на телефоне');
    await page.setViewportSize({ width: 412, height: 860 });
    const { errors } = await openApp(page);
    await page.click('[data-mtab-btn="add"]');
    await page.fill('#citySearch', 'Неизвестноград');
    await page.keyboard.press('Escape');
    await page.click('#saveBtn');
    await expect(page.locator('#citySearchError')).toBeVisible();
    await expect(page.locator('#citySearch')).toBeFocused();
    // открылась клавиатура: окно ниже на 340 px
    await page.setViewportSize({ width: 412, height: 520 });
    await page.waitForFunction(() => document.body.classList.contains('mnav-typing'));
    await page.waitForTimeout(300);
    const box = await page.evaluate(() => {
      const r = id => document.getElementById(id).getBoundingClientRect();
      const sheet = r('sidebar'),
        head = r('mnavSheetHead'),
        actions = r('formActions');
      return { field: r('citySearch'), note: r('citySearchError'), top: Math.max(sheet.top, head.bottom), bottom: Math.min(actions.top, innerHeight) };
    });
    for (const k of ['field', 'note']) {
      expect(box[k].top, k).toBeGreaterThanOrEqual(box.top - 1);
      expect(box[k].bottom, k).toBeLessThanOrEqual(box.bottom + 1);
    }
    await expectNoErrors(errors);
  });
});

test.describe('«Статус» — группа для диктора (F5)', () => {
  test('подпись «Статус» называет группу, а не поле страны; у маршрута варианты disabled', async ({ page }, info) => {
    const { errors } = await openApp(page);
    await openForm(page, info);
    const group = page.locator('#statusToggle');
    await expect(group).toHaveAttribute('role', 'group');
    await expect(group).toHaveAttribute('aria-labelledby', 'statusLabel');
    await expect(page.getByRole('group', { name: 'Статус' })).toHaveCount(1);
    await expect(page.getByRole('group', { name: 'Тип' })).toHaveCount(1);
    await page.click('#typeToggle [data-type="country"]');
    // поле страны называется «Страна», а подпись «Статус» ни к какому полю не привязана
    await expect(page.locator('#countrySearch')).toHaveAccessibleName('Страна');
    expect(await page.locator('label', { hasText: /^Статус$/ }).getAttribute('for')).toBeNull();
    expect(await page.locator('label', { hasText: /^Источник маршрута$/ }).getAttribute('for')).toBeNull();
    // маршрут: статус по-настоящему недоступен
    await page.click('#typeToggle [data-type="route"]');
    for (const b of await group.locator('.type-btn').all()) await expect(b).toBeDisabled();
    await page.focus('#typeToggle [data-type="route"]');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement.closest('#statusToggle'))).toBe(false);
    // недоступное — цветом и штрихом, без прозрачности
    const look = await group
      .locator('.type-btn')
      .first()
      .evaluate(el => ({ o: getComputedStyle(el).opacity, b: getComputedStyle(el).borderTopStyle }));
    expect(look).toEqual({ o: '1', b: 'dashed' });
    expect(await group.evaluate(el => getComputedStyle(el).opacity)).toBe('1');
    // обратно к городу — снова доступен
    await page.click('#typeToggle [data-type="city"]');
    for (const b of await group.locator('.type-btn').all()) await expect(b).toBeEnabled();
    await page.click('#statusToggle [data-status="wishlist"]');
    await expect(page.locator('#statusToggle [data-status="wishlist"]')).toHaveAttribute('aria-pressed', 'true');
    await expectNoErrors(errors);
  });
});

test.describe('наведение (F6)', () => {
  for (const theme of ['light', 'dark']) {
    test(`«Найти новое место…» под мышью — от 4,5 : 1, ${theme}`, async ({ page }, info) => {
      test.skip(isPhone(info), 'мышь — на компьютере');
      const { errors } = await openApp(page, { theme });
      await page.click('#stab-stats'); // ввод открывает «Список», где своих строк нет (v3.35) — рисуем при скрытом
      await page.evaluate(() => renderWorldSuggest('Тби'));
      const world = page.locator('#worldSuggest .ws-world');
      await world.hover();
      expect(await contrastOf(page, '#worldSuggest .ws-world')).toBeGreaterThanOrEqual(4.5);
      expect(await contrastOf(page, '#worldSuggest .ws-world .ws-sub')).toBeGreaterThanOrEqual(4.5);
      // своя запись под мышью: подпись справа — тоже
      await page.locator('#worldSuggest .ws-own').first().hover();
      expect(await contrastOf(page, '#worldSuggest .ws-own .ws-sub')).toBeGreaterThanOrEqual(4.5);
      await expectNoErrors(errors);
    });

    test(`«Искать в сети» на телефоне: касание не оставляет подсветку, выбор стрелкой читается, ${theme}`, async ({ page }, info) => {
      test.skip(!isPhone(info), 'шторка телефона');
      const { errors } = await openApp(page, { theme });
      await page.click('[data-mtab-btn="add"]');
      await page.fill('#citySearch', 'Тбилис');
      const row = page.locator('#citySuggest .suggest-online');
      await expect(row).toBeVisible();
      const before = await row.evaluate(el => getComputedStyle(el).backgroundColor);
      await row.hover(); // на сенсорном экране :hover не срабатывает (@media (hover: hover))
      expect(await row.evaluate(el => getComputedStyle(el).backgroundColor)).toBe(before);
      expect(await contrastOf(page, '#citySuggest .suggest-online')).toBeGreaterThanOrEqual(4.5);
      await row.evaluate(el => el.classList.add('hl'));
      expect(await contrastOf(page, '#citySuggest .suggest-online')).toBeGreaterThanOrEqual(4.5);
      await expectNoErrors(errors);
    });
  }
});

test.describe('графики «По годам» (F7)', () => {
  for (const [w, h] of [
    [375, 812],
    [412, 915]
  ]) {
    test(`30 лет — не шире шторки на ${w} px`, async ({ page }, info) => {
      test.skip(!isPhone(info), 'шторка телефона');
      await page.setViewportSize({ width: w, height: h });
      const { errors } = await openApp(page, { entries: sampleEntries().concat(manyYearsEntries()) });
      await page.click('[data-mtab-btn="more"]');
      await page.click('#openStatsBtn');
      await expect(page.locator('#yearChart')).toBeVisible();
      const m = await page.evaluate(() => {
        const sb = document.getElementById('sidebar');
        const s = sb.getBoundingClientRect();
        return {
          sheet: { left: s.left, right: s.right, scroll: sb.scrollWidth, client: sb.clientWidth },
          charts: ['yearChart', 'seasonChart'].map(id => {
            const c = document.getElementById(id);
            const r = c.getBoundingClientRect();
            const bars = [...c.querySelectorAll('.year-bar-wrap, .season-col')].map(b => b.getBoundingClientRect());
            return { id, left: r.left, right: r.right, scroll: c.scrollWidth, client: c.clientWidth, n: bars.length, last: bars[bars.length - 1].right };
          }),
          labels: [...document.querySelectorAll('#yearChart .year-bar-label')].map(l => l.textContent)
        };
      });
      expect(m.sheet.scroll).toBeLessThanOrEqual(m.sheet.client);
      for (const c of m.charts) {
        expect(c.n, c.id).toBeGreaterThanOrEqual(c.id === 'seasonChart' ? 12 : 20);
        expect(c.right, c.id).toBeLessThanOrEqual(m.sheet.right);
        expect(c.last, c.id).toBeLessThanOrEqual(c.right + 0.5);
        expect(c.scroll, c.id).toBeLessThanOrEqual(c.client);
      }
      // подписи — у каждого пятого года и краёв, а не у всех тридцати
      expect(m.labels.filter(Boolean)).toEqual(['97', '00', '05', '10', '15', '20', '25']);
      await expectNoErrors(errors);
    });
  }
});

test.describe('♥ «Убрать из любимых» (F30)', () => {
  test('от 3 : 1 в светлой и тёмной теме, и на строке под мышью', async ({ page }, info) => {
    const { errors } = await openApp(page, { entries: sampleEntries().concat(manyYearsEntries()) });
    if (isPhone(info)) await page.click('[data-mtab-btn="list"]');
    else await page.click('#stab-list');
    const sel = '[data-act="fav"][title="Убрать из любимых"]';
    await page.locator(sel).first().scrollIntoViewIfNeeded();
    expect(await contrastOf(page, sel)).toBeGreaterThanOrEqual(3);
    if (!isPhone(info)) {
      await page.locator(sel).first().hover();
      expect(await contrastOf(page, sel)).toBeGreaterThanOrEqual(3);
    }
    await toggleTheme(page);
    await page.locator(sel).first().scrollIntoViewIfNeeded();
    expect(await contrastOf(page, sel)).toBeGreaterThanOrEqual(3);
    await expectNoErrors(errors);
  });
});

// одни и те же три группы — в шапке компьютера (меню) и в «Ещё» на телефоне (F11)
const GROUPS = {
  Итоги: ['openPassportBtn', 'openRecapBtn', 'openCompareBtn', 'openCalendarBtn', 'openMilestonesBtn', 'openCollectionsBtn', 'openTravelerBtn'],
  'Фото и игры': ['openGalleryBtn', 'openDiaryBtn', 'exportSnapshotBtn', 'openQuizBtn', 'openRunningBtn'],
  Данные: ['openPhotoImportBtn', 'openTableBtn', 'openDiagnosticsBtn', 'openChangelogBtn']
};

test.describe('группы «Итогов» и «Ещё» (F11)', () => {
  test('компьютер: три меню с теми же пунктами в том же порядке', async ({ page }, info) => {
    test.skip(isPhone(info), 'шапка компьютера');
    const { errors } = await openApp(page);
    const menus = { Итоги: 'openSummaryMenu', 'Фото и игры': 'openMediaMenu', Данные: 'openDataMenu' };
    // в шапке — три меню, тема и «Подсказки» (v3.36)
    const visible = await page.locator('header .header-actions > :visible').evaluateAll(els => els.map(e => e.id));
    expect(visible).toEqual(['summaryMenuWrap', 'mediaMenuWrap', 'dataMenuWrap', 'themeToggleBtn', 'openTipsBtn']);
    for (const [name, btnId] of Object.entries(menus)) {
      const btn = page.locator('#' + btnId);
      await expect(btn).toHaveText(new RegExp('^' + name + ' ▾'));
      await btn.click();
      await expect(btn).toHaveAttribute('aria-expanded', 'true');
      const menuId = await btn.getAttribute('aria-controls');
      const ids = await page.locator('#' + menuId + ' > button').evaluateAll(els => els.map(e => e.id));
      // «Статистика» на компьютере — вкладка панели; в меню её нет (скрыта)
      expect(ids.filter(id => id !== 'openStatsBtn' && id !== 'backupNudgeBtn')).toEqual(GROUPS[name]);
      await expect(page.locator('#openStatsBtn')).toBeHidden();
      // открыто только одно меню
      await expect(page.locator('.header-menu:visible')).toHaveCount(1);
    }
    await page.keyboard.press('Escape');
    await expect(page.locator('.header-menu:visible')).toHaveCount(0);
    // пункт меню открывает своё окно, меню закрывается, Escape возвращает фокус на «Данные ▾»
    await page.click('#openDataMenu');
    await page.click('#openTableBtn');
    await expect(page.locator('#tableModal')).toBeVisible();
    await expect(page.locator('#dataMenu')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('#tableModal')).toBeHidden();
    await expect(page.locator('#openDataMenu')).toBeFocused();
    await expectNoErrors(errors);
  });

  test('компьютер: число замечаний проверки — и на кнопке «Данные ▾»', async ({ page }, info) => {
    test.skip(isPhone(info), 'шапка компьютера');
    // дубль — настоящее замечание: «страны по годам» в числе на значке с v3.40 не считаются
    const entries = sampleEntries().concat(manyYearsEntries());
    entries.push({ ...entries.find(e => e.id === 'ci_kz'), id: 'ci_kz2' });
    const { errors } = await openApp(page, { entries });
    const inner = page.locator('#openDiagnosticsBtn .diag-badge');
    await expect(inner).toHaveCount(1);
    await expect(page.locator('#openDataMenu .diag-badge')).toBeVisible();
    await expect(page.locator('#openDataMenu .diag-badge')).toHaveText(await inner.textContent());
    await expectNoErrors(errors);
  });

  test('телефон: в «Ещё» — те же группы и тот же порядок; «Статистика» — первой в «Итогах»', async ({ page }, info) => {
    test.skip(!isPhone(info), 'вкладка «Ещё» — на телефоне');
    const { errors } = await openApp(page, { entries: sampleEntries().concat(manyYearsEntries()), races: [] });
    await page.evaluate(() => (document.getElementById('openRunningBtn').style.display = '')); // «Бег» — при беговых записях
    await page.click('[data-mtab-btn="more"]');
    await page.waitForFunction(() => document.getAnimations().length === 0);
    const got = await page.evaluate(() => {
      const items = [...document.querySelectorAll('#moreActionsSlot .more-group-title, #moreActionsSlot .header-menu-item, #moreActionsSlot .header-btn')]
        .filter(e => e.getClientRects().length)
        .map(e => ({ e, r: e.getBoundingClientRect() }))
        .sort((a, b) => (Math.abs(a.r.top - b.r.top) > 6 ? a.r.top - b.r.top : a.r.left - b.r.left));
      const out = {};
      let cur = null;
      items.forEach(({ e }) => {
        if (e.classList.contains('more-group-title')) out[(cur = e.textContent.trim())] = [];
        else if (cur) out[cur].push(e.id);
      });
      return out;
    });
    expect(got['Итоги']).toEqual(['openStatsBtn', ...GROUPS['Итоги']]);
    expect(got['Фото и игры']).toEqual(GROUPS['Фото и игры']);
    expect(got['Данные']).toEqual(GROUPS['Данные']);
    // меню-кнопок в «Ещё» нет
    await expect(page.locator('#moreActionsSlot .header-menu-btn:visible')).toHaveCount(0);
    await expectNoErrors(errors);
  });
});
