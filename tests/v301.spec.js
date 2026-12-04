// v3.01: тексты — склонения после чисел, запятая в километрах, русские подписи масштаба.
// Раньше сводка писала «1 стран · 1 городов», статистика — «162.0 км», кнопки масштаба — «Zoom in».
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const base = { photos: [], purpose: 'tourism', status: 'visited' };
const entries = [
  { ...base, id: 'v301_ge', type: 'country', name: 'Грузия', year: 2023, month: 5, countryKey: 'Georgia', color: '#A6592E' },
  { ...base, id: 'v301_kzn', type: 'city', name: 'Казань', year: 2024, month: 7, lat: 55.79, lng: 49.12, country: 'Россия', countryKey: 'Russia' },
  {
    ...base,
    id: 'v301_rt',
    type: 'route',
    name: 'Тестовый маршрут',
    year: 2022,
    month: 1,
    distanceKm: 162.04,
    isEstimated: true,
    coords: [
      [55.75, 37.62],
      [56.86, 35.9]
    ]
  }
];

test('сводка склоняет подписи, километры — с запятой', async ({ page }) => {
  const { errors } = await openApp(page, { entries });
  const compact = (await page.locator('#mapGlanceCompact').textContent()).replace(/\s+/g, ' ');
  // Грузия и дом (v3.16) — «2 страны»
  expect(compact).toMatch(/2 ?страны ·/);
  expect(compact).toMatch(/1 ?город ·/);
  expect(compact).not.toMatch(/стр\.|гор\./);
  const full = (await page.locator('#mapGlanceFull').textContent()).replace(/\s+/g, ' ');
  expect(full).toMatch(/2 ?страны/);
  await expect(page.locator('#statLongestF')).toHaveText(/162,0 км/);
  await expectNoErrors(errors);
});

test('кнопки масштаба подписаны по-русски', async ({ page }) => {
  const { errors } = await openApp(page, { entries });
  await expect(page.locator('#map .leaflet-control-zoom-in')).toHaveAttribute('aria-label', 'Приблизить');
  await expect(page.locator('#map .leaflet-control-zoom-out')).toHaveAttribute('aria-label', 'Отдалить');
  await expectNoErrors(errors);
});
