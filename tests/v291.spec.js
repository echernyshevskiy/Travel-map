// v2.91: «Найденные перелёты» — вкладка окна импорта, куда собираются
// перелёты из истории Google Maps, подсказки по поездкам и быстрый ввод текстом;
// повторы журнала не отмечены, поездка подставляется по датам
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

const openFlights = async page => {
  await page.evaluate(() => document.getElementById('openPhotoImportBtn').click());
  await page.locator('[data-imp-tab="flights"]').click();
  await expect(page.locator('#impFlightPane')).toBeVisible();
};
// поездка с точными датами (синтетика)
const city = (id, name, lat, lng, trip, dateFrom, dateTo, tripOrder) => ({
  id,
  type: 'city',
  name,
  lat,
  lng,
  countryKey: 'Turkey',
  trip,
  tripOrder,
  year: +dateFrom.slice(0, 4),
  month: +dateFrom.slice(5, 7),
  dateFrom,
  dateTo,
  status: 'visited',
  color: '#3F5240',
  photos: []
});
const istanbulTrip = () => [city('c1', 'Стамбул', 41.01, 28.98, 'Стамбул 2025', '2025-06-12', '2025-06-16', 1)];
const fileOf = obj => ({ name: 'Timeline.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(obj)) });

test.describe('найденные перелёты', () => {
  test('быстрый ввод: перелёты в список, поездка по датам, добавить и отменить', async ({ page }, info) => {
    const { errors } = await openApp(page, { entries: istanbulTrip() });
    await openFlights(page);
    await page.fill('#fltText', '2025-06-12 VKO SAW PC 387\n2025-06-16 IST SVO\n2019 SVO LED\nSVO LED');
    await page.click('#fltParseBtn');
    await expect(page.locator('.flt-row')).toHaveCount(3);
    await expect(page.locator('#fltStatus')).toContainText('строка 4: нет даты');
    // поездка подставлена тем, чьи даты совпали
    expect(await page.locator('[data-flt-trip="1"]').inputValue()).toBe('Стамбул 2025');
    expect(await page.locator('[data-flt-trip="0"]').inputValue()).toBe('');
    await expect(page.locator('#fltApply')).toHaveText('Добавить отмеченные (3)');
    // старый перелёт без поездки — снимаем
    await page.locator('[data-flt="0"]').uncheck();
    await expect(page.locator('#fltApply')).toHaveText('Добавить отмеченные (2)');
    await page.click('#fltApply');
    await expect.poll(() => page.evaluate(() => allEntries.filter(isFlight).length)).toBe(2);
    const fl = await page.evaluate(() =>
      allEntries
        .filter(isFlight)
        .map(e => ({
          a: e.airports.join('-'),
          d: e.dateFrom,
          trip: e.trip,
          order: e.tripOrder,
          no: e.flightNo || null,
          name: e.name,
          n: getEntryCoords(e).length
        }))
        .sort((x, y) => x.d.localeCompare(y.d))
    );
    expect(fl[0]).toMatchObject({ a: 'VKO-SAW', d: '2025-06-12', trip: 'Стамбул 2025', no: 'PC 387', name: 'Москва — Стамбул', n: 65 });
    // вылет в день заселения — перед городом, возвращение — после
    expect(fl[0].order).toBeLessThan(1);
    expect(fl[1]).toMatchObject({ a: 'IST-SVO', d: '2025-06-16', trip: 'Стамбул 2025' });
    expect(fl[1].order).toBeGreaterThan(1);
    // в списке остался снятый перелёт
    await expect(page.locator('.flt-row')).toHaveCount(1);
    // всё отменяется одним действием
    await page.locator('.toast button').last().click();
    await expect.poll(() => page.evaluate(() => allEntries.filter(isFlight).length)).toBe(0);
    if (info.project.name !== 'desktop') {
      // на телефоне строка не шире окна
      const over = await page.evaluate(() => document.querySelector('.flt-row').scrollWidth - document.querySelector('.flt-row').clientWidth);
      expect(over).toBeLessThanOrEqual(1);
    }
    await expectNoErrors(errors);
  });

  test('история Google Maps: сегмент «полёт» и скачок без сегмента; повтор журнала не отмечен', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
    // уже внесён перелёт туда (из другого аэропорта Москвы, на день раньше)
    const known = {
      id: 'f0',
      type: 'route',
      activity: 'flight',
      name: 'Москва — Стамбул',
      year: 2025,
      month: 6,
      dateFrom: '2025-06-11',
      status: 'visited',
      color: '#3F5240',
      photos: [],
      airports: ['SVO', 'IST'],
      distanceKm: 1750,
      waypointNames: ['Москва', 'Стамбул'],
      waypointCoords: [
        [55.97, 37.41],
        [41.26, 28.74]
      ],
      waypointCountryKeys: ['Russia', 'Turkey'],
      coordsEncoded: '_p~iF~ps|U_ulLnnqC'
    };
    const { errors } = await openApp(page, { entries: [...istanbulTrip(), known] });
    const timeline = {
      semanticSegments: [
        {
          startTime: '2025-06-01T08:00:00.000+03:00',
          endTime: '2025-06-12T09:00:00.000+03:00',
          visit: { topCandidate: { placeLocation: { latLng: '55.75°, 37.62°' } } }
        },
        {
          startTime: '2025-06-12T10:30:00.000+03:00',
          endTime: '2025-06-12T13:30:00.000+03:00',
          activity: { start: { latLng: '55.6°, 37.27°' }, end: { latLng: '40.9°, 29.31°' }, topCandidate: { type: 'FLYING' } }
        },
        {
          startTime: '2025-06-12T14:30:00.000+03:00',
          endTime: '2025-06-16T09:00:00.000+03:00',
          visit: { topCandidate: { placeLocation: { latLng: '41.01°, 28.98°' } } }
        },
        // обратно телефон был выключен: следующая точка — уже дома, через 6 часов
        {
          startTime: '2025-06-16T15:00:00.000+03:00',
          endTime: '2025-06-30T09:00:00.000+03:00',
          visit: { topCandidate: { placeLocation: { latLng: '55.75°, 37.62°' } } }
        }
      ]
    };
    await openFlights(page);
    await page.setInputFiles('#fltGtlInput', fileOf(timeline));
    await expect(page.locator('.flt-row')).toHaveCount(2);
    await expect(page.locator('#fltStatus')).toContainText('В истории перелётов: 2');
    await expect(page.locator('#fltStatus')).toContainText('уже в журнале: 1');
    const rows = await page.locator('.flt-row').allTextContents();
    expect(rows[0]).toContain('VKO → SAW');
    expect(rows[0]).toContain('уже в журнале');
    expect(rows[1]).toContain('→ VKO');
    expect(rows[1]).toContain('по скорости');
    await expect(page.locator('[data-flt="0"]')).not.toBeChecked();
    await expect(page.locator('[data-flt="1"]')).toBeChecked();
    expect(await page.locator('[data-flt-trip="1"]').inputValue()).toBe('Стамбул 2025');
    await page.click('#fltApply');
    await expect.poll(() => page.evaluate(() => allEntries.filter(isFlight).length)).toBe(2);
    // тот же файл ещё раз — оба уже в журнале
    await page.click('#fltClear');
    await page.setInputFiles('#fltGtlInput', fileOf(timeline));
    await expect(page.locator('#fltStatus')).toContainText('уже в журнале: 2');
    await expect(page.locator('#fltApply')).toBeDisabled();
    await expectNoErrors(errors);
  });

  test('из вкладки истории: подсказка «в истории есть перелёты» ведёт в «Перелёты»', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
    const path = require('path');
    const { errors } = await openApp(page, { entries: [] });
    await page.evaluate(() => document.getElementById('openPhotoImportBtn').click());
    await page.locator('[data-imp-tab="gtl"]').click();
    // в обычной выгрузке Москва → Казань → Москва (синтетика): переезды за полдня-сутки — не перелёты
    await page.setInputFiles('#gtlInput', path.join(__dirname, 'fixtures', 'timeline-android.json'));
    await expect(page.locator('#gtlStatus')).toContainText('поездок:'); // дома у пустой карты нет — «вне дома» не пишем (v3.43)
    await expect(page.locator('#gtlFlightsHint')).toBeHidden();
    const timeline = {
      semanticSegments: [
        {
          startTime: '2024-03-01T10:00:00.000+03:00',
          endTime: '2024-03-01T11:30:00.000+03:00',
          activity: { start: { latLng: '55.97°, 37.41°' }, end: { latLng: '59.8°, 30.26°' }, topCandidate: { type: 'FLYING' } }
        },
        {
          startTime: '2024-03-01T12:00:00.000+03:00',
          endTime: '2024-03-03T12:00:00.000+03:00',
          visit: { topCandidate: { placeLocation: { latLng: '59.93°, 30.31°' } } }
        }
      ]
    };
    await page.setInputFiles('#gtlInput', fileOf(timeline));
    await expect(page.locator('#gtlFlightsHint')).toContainText('перелёты: 1');
    await page.click('#gtlToFlights');
    await expect(page.locator('#impFlightPane')).toBeVisible();
    await expect(page.locator('.flt-row')).toHaveCount(1);
    await expect(page.locator('.flt-row')).toContainText('SVO → LED');
    await expectNoErrors(errors);
  });

  test('подсказки по поездкам: прыжки от дома и домой, короткие не отмечены', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
    const entries = [
      { ...city('j1', 'Осака', 34.69, 135.5, 'Япония', '2025-04-12', '2025-04-15', 1), countryKey: 'Japan' },
      { ...city('j2', 'Токио', 35.68, 139.69, 'Япония', '2025-04-18', '2025-04-25', 2), countryKey: 'Japan' },
      { ...city('k1', 'Казань', 55.79, 49.12, 'Казань', '2026-05-01', '2026-05-04', 1), countryKey: 'Russia' }
    ];
    const { errors } = await openApp(page, { entries });
    await openFlights(page);
    await page.click('#fltTripsBtn');
    await expect(page.locator('.flt-row')).toHaveCount(4);
    const r = await page.evaluate(() => fltCands.map(c => `${c.a.city}→${c.b.city} ${c.dateFrom} ${c.trip} ${c.checked}`));
    expect(r).toEqual([
      'Москва→Осака 2025-04-12 Япония true',
      'Токио→Москва 2025-04-25 Япония true',
      // 720 км — мог быть и поезд: решаете сами
      'Москва→Казань 2026-05-01 Казань false',
      'Казань→Москва 2026-05-04 Казань false'
    ]);
    // повторный запрос подсказок не дублирует список
    await page.click('#fltTripsBtn');
    await expect(page.locator('.flt-row')).toHaveCount(4);
    await expectNoErrors(errors);
  });

  test('из формы перелёта — ссылка на «Найденные перелёты»', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'достаточно одной раскладки');
    const { errors } = await openApp(page);
    await page.click('#stab-add');
    await page.locator('.type-btn[data-type="route"]').click();
    await page.selectOption('#fieldActivity', 'flight');
    await page.click('#openFlightFinderBtn');
    await expect(page.locator('#photoImportModal')).toBeVisible();
    await expect(page.locator('#impFlightPane')).toBeVisible();
    await expect(page.locator('#impPhotoPane')).toBeHidden();
    await expectNoErrors(errors);
  });
});
