// v3.10: медаль старта показывает свой трек, а не первый трек того же месяца
// с похожей дистанцией (два старта на 10 км в октябре путались)
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const run = (id, name, dateFrom, km) => ({
  id,
  type: 'route',
  activity: 'running',
  name,
  year: +dateFrom.slice(0, 4),
  month: +dateFrom.slice(5, 7),
  dateFrom,
  distanceKm: km,
  status: 'visited',
  color: '#3F5240',
  photos: [],
  coordsEncoded: '_p~iF~ps|U_ulLnnqC'
});

test('медаль ведёт на трек своего старта', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
  // синтетика: трек забега у моря внесён раньше московского
  const entries = [run('sea', 'Забег у моря', '2026-10-04', 10.1), run('msk', 'Мещерский', '2026-10-24', 9.9)];
  const races = [
    { id: 'r-msk', name: 'Мещерский 10', date: '2026-10-24', distanceKm: 10, city: 'Москва', time: '0:48:00' },
    { id: 'r-sea', name: 'Забег у моря', date: '2026-10-04', distanceKm: 10, city: 'Херцег-Нови', time: '0:50:00' },
    // старт без трека — без ссылки на карту, а не с чужим треком
    { id: 'r-none', name: 'Осенний 10', date: '2026-10-11', distanceKm: 10, city: 'Казань', time: '0:49:00' }
  ];
  const { errors } = await openApp(page, { entries, races });
  await page.evaluate(() => document.getElementById('openRunningBtn').click());
  const medal = name => page.locator('#runMedals .medal', { has: page.locator('.medal-name', { hasText: name }) });
  await expect(medal('Мещерский 10')).toHaveAttribute('data-medal-track', 'msk');
  await expect(medal('Забег у моря')).toHaveAttribute('data-medal-track', 'sea');
  await expect(medal('Осенний 10')).not.toHaveAttribute('data-medal-track', /.*/);
  await medal('Мещерский 10').click();
  await expect(page.locator('#runningModal')).toBeHidden();
  await expectNoErrors(errors);
});
