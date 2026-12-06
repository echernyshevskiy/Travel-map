// v3.09: устойчивость к крайним данным. Раньше:
// - карточка места с длинной заметкой (тысячи знаков) не открывалась — была выше
//   карты, карта сдвигалась под неё, и карточка тут же закрывалась;
// - проверка данных выводила все находки: на однотипных названиях — сотни тысяч
//   строк, окно открывалось секундами; значок на кнопке был шестизначным;
// - название из одного длинного слова вылезало за край в таблице, на странице
//   поездки, в дневнике и в проверке данных.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const base = { photos: [], purpose: 'tourism', status: 'visited', color: '#3F5240' };
const LONG_WORD = 'Ллантвирпуллгуингиллгогерихуирндробуллллантисилиогогогох';
const TRIP = 'Длинная поездка';

function entries(similar = 0) {
  const out = [
    {
      ...base,
      id: 'v309_long',
      type: 'city',
      name: LONG_WORD + LONG_WORD,
      year: 2025,
      month: 3,
      lat: 45.3,
      lng: 6.5,
      countryKey: 'France',
      trip: TRIP,
      notes: 'Очень длинная заметка. '.repeat(250)
    },
    { ...base, id: 'v309_fr', type: 'country', name: 'Франция', year: 2025, countryKey: 'France', color: '#A6592E' }
  ];
  // «Город a», «Город b»… — каждая пара похожа: находок — квадрат от числа городов.
  // Буквы, а не цифры: «Город 1» и «Город 2» с v3.30 — разные города, не опечатка
  for (let i = 0; i < similar; i++)
    out.push({
      ...base,
      id: 'v309_s' + i,
      type: 'city',
      name: 'Город ' + 'abcdefghijklmnopqrstuvwxyzабвгдежзийклмнопрстуфхцчшщъыьэюяёé'[i],
      year: 2020,
      month: 1,
      lat: 46 + i * 0.05,
      lng: 2 + i * 0.05,
      countryKey: 'France'
    });
  return out;
}

test('карточка места с очень длинной заметкой открывается и помещается на экране', async ({ page }) => {
  const { errors } = await openApp(page, { entries: entries(), races: [] });
  await page.evaluate(() => focusEntry(allEntries.find(e => e.id === 'v309_long')));
  const popup = page.locator('.leaflet-popup');
  await expect(popup).toBeVisible();
  await page.waitForTimeout(600); // после подлёта карточка не должна закрыться
  await expect(popup).toBeVisible();
  const box = await popup.boundingBox();
  const vh = page.viewportSize().height;
  expect(box.height).toBeLessThan(vh);
  // заметка — первые строки, а не тысячи знаков
  const note = await page.locator('.leaflet-popup .popup-note').evaluate(el => ({ h: el.clientHeight, full: el.scrollHeight }));
  expect(note.h).toBeLessThan(note.full);
  await expectNoErrors(errors);
});

test('проверка данных показывает первые строки раздела, значок — «99+»', async ({ page }) => {
  const { errors } = await openApp(page, { entries: entries(60), races: [] });
  await expect(page.locator('#openDiagnosticsBtn .diag-badge')).toHaveText(/^99\+/); // у тихого значка ещё скрытое «— новых нет» для экранного диктора
  await expect(page.locator('#openDiagnosticsBtn .diag-badge')).toHaveAttribute('title', /^Замечаний: \d[\d\s ]*\d, новых нет$/); // v3.27: первый подсчёт — точка отсчёта
  await page.evaluate(() => {
    document.getElementById('diagnosticsModal').style.display = 'flex';
    renderDiagnostics();
  });
  const sections = await page.evaluate(() =>
    [...document.querySelectorAll('#diagnosticsBody .diag-section')].map(s => ({
      rows: s.querySelectorAll(':scope > .diag-list > .diag-row').length,
      more: s.querySelector('.diag-more')?.textContent || ''
    }))
  );
  for (const s of sections) expect(s.rows).toBeLessThanOrEqual(50);
  const capped = sections.find(s => s.more);
  expect(capped.rows).toBe(50);
  expect(capped.more).toMatch(/^Показаны первые 50 из 1[\s ]?770\. Разберите их — список обновится\.$/);
  await expectNoErrors(errors);
});

test('название из одного длинного слова не вылезает за край', async ({ page }) => {
  const { errors } = await openApp(page, { entries: entries(), races: [] });
  const spills = async sel =>
    page
      .locator(sel)
      .first()
      .evaluate(el => {
        const r = el.getBoundingClientRect();
        return el.scrollWidth > el.clientWidth + 1 || r.right > innerWidth + 1;
      });
  await page.evaluate(t => openTripPage(t), TRIP);
  expect(await spills('#tripPageBody .tp-stop-name')).toBe(false);
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    document.getElementById('diaryModal').style.display = 'flex';
    renderDiary();
  });
  expect(await spills('#diaryBody .diary-place')).toBe(false);
  await page.evaluate(() => {
    document.getElementById('diaryModal').style.display = 'none';
    document.getElementById('openTableBtn').click();
  });
  expect(await spills('#entriesTable td.name-cell')).toBe(false);
  await expectNoErrors(errors);
});
