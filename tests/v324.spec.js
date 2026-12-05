// v3.24: числа, которым можно верить (повторный разбор 05.12, правка 2).
// 1) Сводка на карте показывает то, что на карте сейчас: лента лет (год и режим) и
//    фильтры, рядом тихо — общее число («2 страны из 3»). Без фильтров на «Все годы» —
//    общие числа. Число стран на ленте то же, что в сводке, и видно только там, где
//    сводку закрывает плашка друзей. Шапка — «Всего:».
// 2) У поездки — страны всех её мест (записи-страны, города, точки маршрутов).
// 3) Паспорт и квиз объясняют, почему у них другое число: у дома нет печати, в
//    квиз входят не все страны.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const isPhone = info => info.project.name === 'phone';
const base = { photos: [], purpose: 'tourism', status: 'visited', color: '#3F5240' };
const city = (id, name, year, countryKey, lat, lng, extra = {}) => ({ ...base, id, type: 'city', name, year, countryKey, lat, lng, ...extra });
const country = (id, key, year, extra = {}) => ({ ...base, id, type: 'country', name: key, countryKey: key, year, color: '#A6592E', ...extra });

// Дом — Россия (по умолчанию). Всего: Франция, Япония и дом — 3 страны; городов 5
// (Рим — в планах). 2020 — Франция и четыре её города; 2021 — Япония и Токио (спорт).
const ENTRIES = [
  country('fr', 'France', 2020, { month: 5 }),
  city('c1', 'Лион', 2020, 'France', 45.76, 4.84),
  city('c2', 'Париж', 2020, 'France', 48.85, 2.35, { month: 3 }),
  city('c3', 'Ницца', 2020, 'France', 43.7, 7.27, { month: 9 }),
  city('c4', 'Марсель', 2020, 'France', 43.3, 5.37, { month: 9 }),
  country('jp', 'Japan', 2021, { month: 4, purpose: 'sport' }),
  city('c5', 'Токио', 2021, 'Japan', 35.68, 139.69, { month: 1, purpose: 'sport' }),
  country('it-plan', 'Italy', 2030, { status: 'wishlist' }),
  city('c-plan', 'Рим', 2030, 'Italy', 41.9, 12.5, { status: 'wishlist' })
];

const squash = s =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
// сводка — та часть, что видна (на телефоне по умолчанию свёрнута)
const glance = async page => {
  const collapsed = await page.locator('#mapGlance').evaluate(c => c.classList.contains('collapsed'));
  // в развёрнутой карточке слова отделены отступами, а не пробелами — сравниваем без пробелов
  return (await page.locator(collapsed ? '#mapGlanceCompact' : '#mapGlanceFull .glance-nums').textContent()).replace(/\s+/g, '');
};
const sliderText = page => page.locator('#timelineSlider').getAttribute('aria-valuetext');
async function setSlider(page, value) {
  await page.evaluate(v => {
    const s = document.getElementById('timelineSlider');
    s.value = v;
    s.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  await page.waitForTimeout(150); // перерисовка после ползунка отложена на 40 мс и до кадра
}
// первое число перед словом «стран…» в тексте
const countriesIn = text => {
  const m = squash(text).match(/(\d+) ?стран/);
  return m ? Number(m[1]) : null;
};

test('сводка следует за лентой лет: «2 страны из 3», на «Все годы» — общие числа', async ({ page }, info) => {
  const { errors } = await openApp(page, { entries: ENTRIES });
  // видно всё — как раньше, без «из» и с долей стран мира
  expect(await glance(page)).toMatch(/^3страны·5городов·1%странмира/);
  expect(await glance(page)).not.toContain('из');
  if (!isPhone(info)) {
    await expect(page.locator('header .stats')).toContainText('Всего:');
    await expect(page.locator('#statCountries')).toHaveText('3');
  }

  // «К 2020 году»: Франция и дом, четыре города
  await setSlider(page, 0);
  await expect.poll(() => glance(page)).toMatch(/^2страныиз3·4городаиз5/);
  // подпись ленты — без числа (оно в сводке), диктору — с числом, то же самое
  await expect(page.locator('#timelineYearLabel')).toHaveText(/^К 2020 году/);
  expect(await page.locator('#timelineYearLabel .tl-count').isVisible()).toBe(false);
  expect(await sliderText(page)).toBe('К 2020 году · 2 страны');
  // шапка — всё равно весь архив
  if (!isPhone(info)) await expect(page.locator('#statCountries')).toHaveText('3');

  // «Только 2021»: Япония; дома в 2021 не было — дом не засчитан
  await page.locator('.tl-mode-btn[data-mode="single"]').click();
  await setSlider(page, 1);
  await expect.poll(() => glance(page)).toMatch(/^1странаиз3·1городиз5/);
  expect(await sliderText(page)).toBe('Только 2021 · 1 страна');

  // снова «Все годы» — общие числа
  await page.locator('.tl-mode-btn[data-mode="cumulative"]').click();
  await setSlider(page, 2);
  await expect.poll(() => glance(page)).toMatch(/^3страны·5городов/);
  await expectNoErrors(errors);
});

test('сводка следует за фильтрами; ноль — честный ноль', async ({ page }) => {
  const { errors } = await openApp(page, { entries: ENTRIES });
  await page.evaluate(() => {
    activePurposes.add('sport');
    applyFilters();
  });
  // «Спорт»: Япония и Токио; дома среди отобранного нет
  await expect.poll(() => glance(page)).toMatch(/^1странаиз3·1городиз5/);
  // фильтр + лента: «К 2020 году» спорта не было
  await setSlider(page, 0);
  await expect.poll(() => glance(page)).toMatch(/^0страниз3·0городовиз5/);
  await setSlider(page, 2);
  await page.evaluate(() => {
    resetAllFilters();
    applyFilters();
  });
  await expect.poll(() => glance(page)).toMatch(/^3страны·5городов/);
  await expectNoErrors(errors);
});

test('▶: сводка и лента не расходятся ни на одном шаге', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // годами целиком — шаги дольше, их проще поймать
  const { errors } = await openApp(page, { entries: ENTRIES });
  const seen = [];
  await page.evaluate(() => document.getElementById('timelinePlayBtn').click());
  for (let i = 0; i < 30; i++) {
    const s = await page.evaluate(() => ({
      playing: timelinePlaying,
      year: timelineCurrentYear(),
      aria: document.getElementById('timelineSlider').getAttribute('aria-valuetext'),
      compact: document.getElementById('mapGlanceCompact').textContent,
      frame: mapViewFrame
    }));
    if (!s.playing) break;
    // пока перерисовка сводки ждёт кадра, сравнивать рано
    if (!s.frame && s.year !== undefined) {
      seen.push(s.year);
      expect(countriesIn(s.compact), `${s.aria} ↔ ${s.compact}`).toBe(countriesIn(s.aria));
    }
    await page.waitForTimeout(120);
  }
  expect(new Set(seen).size).toBeGreaterThanOrEqual(2);
  await expect.poll(() => glance(page), { timeout: 6000 }).toMatch(/^3страны·5городов/);
  await expectNoErrors(errors);
});

// Поездка: одна запись-страна (Грузия), города в Армении и Азербайджане, маршрут через
// Турцию, перелёт с пересадкой в Дохе. Стран — 4 (Катар — пересадка, не страна поездки).
const TRIP = 'Кавказ и вокруг';
const TRIP_ENTRIES = [
  country('t-ge', 'Georgia', 2023, { month: 5, trip: TRIP }),
  city('t-ev', 'Ереван', 2023, 'Armenia', 40.18, 44.51, { month: 5, trip: TRIP }),
  city('t-bk', 'Баку', 2023, 'Azerbaijan', 40.41, 49.87, { month: 6, trip: TRIP }),
  {
    ...base,
    id: 't-rt',
    type: 'route',
    name: 'Батуми — Трабзон',
    year: 2023,
    month: 6,
    trip: TRIP,
    activity: 'roadtrip',
    distanceKm: 200,
    isEstimated: true,
    waypointNames: ['Батуми', 'Трабзон'],
    waypointCoords: [
      [41.64, 41.63],
      [41.0, 39.72]
    ],
    waypointCountryKeys: ['Georgia', 'Turkey'],
    coords: [
      [41.64, 41.63],
      [41.0, 39.72]
    ]
  },
  {
    ...base,
    id: 't-fl',
    type: 'route',
    name: 'Москва — Доха',
    year: 2023,
    month: 5,
    trip: TRIP,
    activity: 'flight',
    distanceKm: 3700,
    isEstimated: false,
    airports: ['SVO', 'DOH'],
    waypointNames: ['Москва', 'Доха'],
    waypointCoords: [
      [55.97, 37.41],
      [25.27, 51.6]
    ],
    waypointCountryKeys: ['Russia', 'Qatar'],
    coords: [
      [55.97, 37.41],
      [25.27, 51.6]
    ]
  }
];

test('поездка: страны всех её мест — «4 страны» под четырьмя флагами, и в списке поездок', async ({ page }) => {
  const { errors } = await openApp(page, { entries: TRIP_ENTRIES });
  await page.evaluate(t => openTripPage(t), TRIP);
  const body = page.locator('#tripPageBody');
  await expect(body).toBeVisible();
  const flags = squash(await body.locator('.tp-flags').textContent());
  for (const name of ['Грузия', 'Армения', 'Азербайджан', 'Турция']) expect(flags).toContain(name);
  expect(flags).not.toContain('Катар');
  expect(flags).not.toContain('Россия');
  expect(flags.split('·').length).toBe(4);
  // раньше — «1 страна»: считались только записи «Страна»
  expect(squash(await body.textContent())).toMatch(/4 ?страны/);
  // карточка в «Поездках» — то же число
  const tile = await page.evaluate(() => {
    tripsView.key = '';
    renderTripsView();
    return document.querySelector('#tripsView .trip-tile').textContent;
  });
  expect(squash(tile)).toContain('4 страны');
  // общее правило для архива прежнее: в шапке — запись-страна и дом
  expect(await page.evaluate(() => visitedCountries().size)).toBe(2);
  await expectNoErrors(errors);
});

test('паспорт: «+ дом — без печати»; дом своей записью — без пояснения', async ({ page }) => {
  // по умолчанию: Грузия и Армения — печати, дом — без записи
  const { errors } = await openApp(page);
  await page.evaluate(() => document.getElementById('openPassportBtn').click());
  await expect(page.locator('#passportCount')).toHaveText(/^Собрано печатей: 2 \+ дом — без печати · стран: 3 из \d+/);
  await page.locator('#ppNext').click();
  await expect(page.locator('.pp-bio-photo b')).toHaveText('3');
  await expect(page.locator('.pp-bio-home')).toHaveText('2 печати + дом');
  // пояснение читается: непрозрачные чернила, не мельче 12 px
  const look = await page.locator('.pp-bio-home').evaluate(el => {
    const cs = getComputedStyle(el);
    return { size: parseFloat(cs.fontSize), color: cs.color };
  });
  expect(look.size).toBeGreaterThanOrEqual(12);
  expect(look.color).not.toMatch(/rgba\(.*, 0\.\d+\)/);
  await page.keyboard.press('Escape');
  await expectNoErrors(errors);
});

test('паспорт: дом отмечен своей записью — печатей столько же, сколько стран', async ({ page }) => {
  const { errors } = await openApp(page, { entries: [country('ru', 'Russia', 2020), country('fr', 'France', 2021)] });
  await page.evaluate(() => document.getElementById('openPassportBtn').click());
  await expect(page.locator('#passportCount')).toHaveText(/^Собрано печатей: 2 · стран: 2 из/);
  await page.locator('#ppNext').click();
  await expect(page.locator('.pp-bio-home')).toHaveCount(0);
  await expectNoErrors(errors);
});

test('квиз: «Где я был · 2» объясняет, почему не 4', async ({ page }) => {
  // Косово и Тайвань в квиз не входят (частично признанные), Франция и дом — входят
  const entries = [country('fr', 'France', 2020), country('xk', 'Kosovo', 2021), country('tw', 'Taiwan', 2022)];
  const { errors } = await openApp(page, { entries });
  await page.evaluate(() => document.getElementById('openQuizBtn').click());
  await expect(page.locator('#quizBody [data-qset="visited"]')).toHaveText('Где я был · 2');
  await expect(page.locator('#quizBody .quiz-gap')).toHaveText(
    'Из 4 ваших стран здесь 2: Косово, Тайвань — территории и частично признанные в квиз не входят.'
  );
  // в режиме «Где это?» и у других режимов — своя причина и своё число, но всегда объяснено
  await page.locator('#quizBody [data-qmode="capital"]').click();
  const capital = await page.evaluate(() => ({ n: quizPool('capital', 'visited').length, note: quizVisitedGapNote('capital') }));
  expect(capital.note).toContain(`здесь ${capital.n}:`);
  // всё в квизе — пояснения нет
  await page.evaluate(() => {
    allEntries.splice(1, 2);
    rebuildAll();
  });
  await page.locator('#quizBody [data-qmode="flag"]').click();
  await expect(page.locator('#quizBody .quiz-gap')).toHaveCount(0);
  await expectNoErrors(errors);
});

test('версия для друзей: та же сводка, следует за лентой; под плашкой число — на ленте', async ({ page }) => {
  const { errors } = await openApp(page, { build: 'friends' });
  // пока видна плашка первого захода, сводка спрятана — число стран показывает лента
  await expect(page.locator('body')).toHaveClass(/friend-welcome/);
  await setSlider(page, 0);
  await expect(page.locator('#timelineYearLabel .tl-count')).toBeVisible();
  const aria = await sliderText(page);
  expect(squash(await page.locator('#timelineYearLabel').textContent())).toBe(aria);
  // плашку закрыли — число переезжает в сводку, на ленте его больше нет
  await page.locator('.map-welcome-close').click();
  await expect(page.locator('#mapGlance')).toBeVisible();
  expect(await page.locator('#timelineYearLabel .tl-count').isVisible()).toBe(false);
  await expect.poll(async () => countriesIn(await glance(page))).toBe(countriesIn(aria));
  expect(await glance(page)).toMatch(/из\d+/);
  await setSlider(page, await page.evaluate(() => timelineYears.length));
  expect(await glance(page)).not.toContain('из');
  await expectNoErrors(errors);
});
