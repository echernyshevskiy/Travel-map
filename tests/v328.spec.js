// v3.28: счётчиков «Всего» в шапке компьютера больше нет (сводка на карте и
// «Статистика» показывают то же); строка «Перелёт» в легенде — переключатель
// «показывать перелёты на карте». Только вид: числа считают перелёты как раньше.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, sampleEntries } = require('./helpers');

const isPhone = info => info.project.name === 'phone';

const flight = (id, a, b, year, extra = {}) => ({
  id,
  type: 'route',
  activity: 'flight',
  name: `${a} — ${b}`,
  year,
  month: 5,
  status: 'visited',
  color: '#4F6A86',
  photos: [],
  airports: [a, b],
  distanceKm: 1650,
  waypointNames: [a, b],
  waypointCoords: [
    [55.97, 37.38],
    [41.66, 44.95]
  ],
  waypointCountryKeys: ['Russia', 'Georgia'],
  coordsEncoded: '_p~iF~ps|U_ulLnnqC',
  ...extra
});
const withFlights = () => [...sampleEntries(), flight('f1', 'SVO', 'TBS', 2023, { trip: 'Кавказ 2023' }), flight('f2', 'TBS', 'SVO', 2024)];

const toggle = page => page.locator('#legendFlightsToggle');
async function openLegend(page) {
  if ((await page.locator('#legendToggle').getAttribute('aria-expanded')) !== 'true') await page.click('#legendToggle');
  await expect(toggle(page)).toBeVisible();
}
// что сейчас на карте: линии перелётов и обычного маршрута, точки концов перелётов и остановки маршрутов
const mapState = page =>
  page.evaluate(() => ({
    group: map.hasLayer(flightsLayer),
    f1: map.hasLayer(layers.f1),
    f2: map.hasLayer(layers.f2),
    ground: map.hasLayer(layers.rt_city),
    flightStops: flightStopsLayer.getLayers().filter(m => map.hasLayer(m)).length,
    routeStops: routeStopsLayer.getLayers().filter(m => map.hasLayer(m)).length
  }));

test.describe('шапка без счётчиков «Всего»', () => {
  test('счётчиков нет ни в шапке, ни во «Ещё»; числа — в сводке и «Статистике»', async ({ page }, info) => {
    const { errors } = await openApp(page);
    for (const sel of ['header .stats', '#statCountries', '#statCities', '#statRoutes', '#statKm', '.stats-scope'])
      await expect(page.locator(sel)).toHaveCount(0);
    await expect(page.locator('header')).not.toContainText('Всего:');
    if (isPhone(info)) {
      await page.click('[data-mtab-btn="more"]');
      await expect(page.locator('#moreActionsSlot #openPassportBtn')).toBeVisible();
      await expect(page.locator('#moreActionsSlot')).not.toContainText('Всего:');
    }
    // общие числа остались: сводка на карте и «Статистика»
    await expect(page.locator('#mapGlanceFull')).toContainText('3');
    await expect(page.locator('#statCountriesF')).toHaveText('3');
    await expect(page.locator('#statRouteKmF')).not.toHaveText('0');
    await expectNoErrors(errors);
  });

  for (const [w, h] of [
    [1366, 900],
    [1024, 768]
  ]) {
    test(`шапка компьютера ${w}×${h}: кнопки в шапке, без прокрутки вбок`, async ({ page }, info) => {
      test.skip(isPhone(info), 'шапка с кнопками — на компьютере');
      await page.setViewportSize({ width: w, height: h });
      const { errors } = await openApp(page);
      const r = await page.evaluate(() => {
        const head = document.querySelector('header').getBoundingClientRect();
        const btns = [...document.querySelectorAll('header .header-actions > .header-btn, header .header-menu-wrap > .header-btn')].filter(b => b.offsetParent);
        // строка — по середине кнопки: «Проверка данных» со значком на 2 px выше соседей
        const rows = new Set(
          btns.map(b => {
            const x = b.getBoundingClientRect();
            return Math.round((x.top + x.bottom) / 4);
          })
        );
        return {
          scroll: document.documentElement.scrollWidth - innerWidth,
          headH: head.height,
          rows: rows.size,
          n: btns.length,
          inside: btns.every(b => {
            const x = b.getBoundingClientRect();
            return x.left >= head.left && x.right <= head.right + 0.5 && x.top >= head.top && x.bottom <= head.bottom + 0.5;
          }),
          title: document.querySelector('header h1').getBoundingClientRect().height
        };
      });
      expect(r.scroll).toBeLessThanOrEqual(0);
      expect(r.n).toBe(5); // v3.32: «Итоги ▾», «Фото и игры ▾», «Данные ▾» и тема; v3.36: + «Подсказки»
      expect(r.inside).toBe(true);
      // на широком экране — одна строка кнопок; на узком — не больше двух (раньше сверху стояли счётчики)
      expect(r.rows).toBeLessThanOrEqual(w >= 1280 ? 1 : 2);
      expect(r.headH).toBeLessThan(w >= 1280 ? 80 : 120);
      await expectNoErrors(errors);
    });
  }
});

test.describe('переключатель перелётов в легенде', () => {
  test('прячет и возвращает дуги и точки аэропортов, помнит выбор после перезагрузки', async ({ page }, info) => {
    const { errors } = await openApp(page, { entries: withFlights() });
    // с v3.53 точки остановок видны только при приближении
    const zoomIn = () => page.evaluate(() => map.setZoom(6, { animate: false }));
    await zoomIn();
    await openLegend(page);
    const btn = page.getByRole('button', { name: 'Показывать перелёты' });
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await expect(btn).toContainText('Перелёт — точки по дуге');
    // палец — не меньше 44 px, мышь — не меньше 24
    const box = await btn.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(isPhone(info) ? 44 : 24);
    expect(await mapState(page)).toMatchObject({ group: true, f1: true, f2: true, ground: true });
    expect((await mapState(page)).flightStops).toBeGreaterThan(0);
    const routeStops = (await mapState(page)).routeStops;
    expect(routeStops).toBeGreaterThan(0);

    // без перестройки слоёв и перебора архива: версия данных та же, слой маршрута тот же
    await page.evaluate(() => {
      window.__v = dataVersion;
      window.__ground = layers.rt_city;
    });
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    expect(await mapState(page)).toEqual({ group: false, f1: false, f2: false, ground: true, flightStops: 0, routeStops });
    expect(await page.evaluate(() => [dataVersion === window.__v, layers.rt_city === window.__ground])).toEqual([true, true]);
    expect(await page.evaluate(() => localStorage.getItem('travel-map-flights-shown'))).toBe('0');
    // выключенное состояние видно: образец перечёркнут
    await expect(page.locator('#legendFlightsToggle .lg-sw .lg-off-strike')).toBeVisible();

    await page.reload();
    await page.waitForFunction(() => !!window.__travelMap);
    await zoomIn();
    await openLegend(page);
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    expect(await mapState(page)).toMatchObject({ group: false, f1: false, f2: false, ground: true, flightStops: 0 });

    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    const on = await mapState(page);
    expect(on).toMatchObject({ group: true, f1: true, f2: true, ground: true });
    expect(on.flightStops).toBeGreaterThan(0);
    expect(await page.evaluate(() => [layers.f1.options.opacity, layers.f2.options.opacity])).toEqual([0.8, 0.8]);
    await expect(page.locator('#legendFlightsToggle .lg-sw .lg-off-strike')).toBeHidden();
    await expectNoErrors(errors);
  });

  test('только вид: сводка, список, фильтры, «Статистика» и поездки считают перелёты как раньше', async ({ page }, info) => {
    const { errors } = await openApp(page, { entries: withFlights() });
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1');
    const numbers = () =>
      page.evaluate(() => {
        updateFilteredStats();
        mapViewFlush();
        return {
          glance: document.getElementById('mapGlanceFull').textContent,
          compact: document.getElementById('mapGlanceCompact').textContent,
          shown: mapShown.list.length,
          flightsShown: mapShown.list.filter(isFlight).length,
          filterCount: document.getElementById('filterCount').textContent,
          flights: document.getElementById('statFlightsF').textContent,
          flightKm: document.getElementById('statFlightKmF').textContent,
          routeKm: document.getElementById('statRouteKmF').textContent,
          countries: document.getElementById('statCountriesF').textContent,
          cities: document.getElementById('statCitiesF').textContent
        };
      });
    const before = await numbers();
    expect(before.flights).toBe('2');
    expect(before.flightsShown).toBe(2);
    await openLegend(page);
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
    expect(await numbers()).toEqual(before);
    // список — тоже с перелётами
    if (isPhone(info)) await page.click('[data-mtab-btn="list"]');
    else await page.click('#stab-list');
    await expect(page.locator('#entryList')).toContainText('SVO — TBS');
    // и фильтр по поездке: перелёт поездки в ней, только не нарисован
    await page.evaluate(() => {
      activeTrips.add('Кавказ 2023');
      applyFilters();
    });
    expect(await page.evaluate(() => [mapShown.list.some(e => e.id === 'f1'), flightsLayer.hasLayer(layers.f1), map.hasLayer(layers.f1)])).toEqual([
      true,
      true,
      false
    ]);
    await expectNoErrors(errors);
  });

  test('лента лет: ▶ не рисует перелёты, пока они скрыты; включили посреди — встают по году', async ({ page }, info) => {
    test.skip(isPhone(info), 'лента одна и та же; достаточно одной раскладки');
    const { errors } = await openApp(page, { entries: withFlights() });
    await openLegend(page);
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
    await page.evaluate(() => startTimelinePlay());
    // несколько подшагов: ни линий перелётов, ни точек их концов
    for (let i = 0; i < 8; i++) {
      await page.waitForTimeout(250);
      const s = await mapState(page);
      expect(s.group).toBe(false);
      expect(await page.evaluate(() => flightStopsLayer.getLayers().length)).toBe(0);
      expect(s.f1 || s.f2).toBe(false);
    }
    expect(await page.evaluate(() => timelinePlaying)).toBe(true);
    // включили посреди ▶ — перелёт виден, только если его год уже наступил
    await toggle(page).click();
    const r = await page.evaluate(() => {
      const e1 = allEntries.find(e => e.id === 'f1'),
        e2 = allEntries.find(e => e.id === 'f2');
      return {
        on: map.hasLayer(layers.f1) && map.hasLayer(layers.f2),
        ok: [e1, e2].every(e => layers[e.id].options.opacity === (timelineIncludes(e) ? 0.8 : 0))
      };
    });
    expect(r).toEqual({ on: true, ok: true });
    // ▶ дальше — перелёты появляются как раньше; в конце — «Все годы», оба видны
    await page.evaluate(() => stopTimelinePlay());
    await page.evaluate(() => timelineShowAll());
    expect(await page.evaluate(() => [layers.f1.options.opacity, layers.f2.options.opacity])).toEqual([0.8, 0.8]);
    await expectNoErrors(errors);
  });

  test('«История» поездки показывает её перелёты и при скрытых перелётах', async ({ page }, info) => {
    test.skip(isPhone(info), 'мини-карта одна и та же; достаточно одной раскладки');
    const { errors } = await openApp(page, { entries: withFlights() });
    await openLegend(page);
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
    await page.evaluate(() => openTripStory('Кавказ 2023'));
    await page.waitForFunction(() => storyMap && storyRouteLayers.f1);
    expect(await page.evaluate(() => storyMap.hasLayer(storyRouteLayers.f1))).toBe(true);
    // на большой карте — всё так же скрыты
    expect(await page.evaluate(() => map.hasLayer(layers.f1))).toBe(false);
    await expectNoErrors(errors);
  });

  test('«На карте» у перелёта из списка возвращает скрытые перелёты', async ({ page }, info) => {
    test.skip(isPhone(info), 'достаточно одной раскладки');
    const { errors } = await openApp(page, { entries: withFlights() });
    await openLegend(page);
    await toggle(page).click();
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
    await page.evaluate(() => focusEntry(allEntries.find(e => e.id === 'f2')));
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => map.hasLayer(layers.f2))).toBe(true);
    await expect(page.locator('#toast')).toContainText('Перелёты снова видны');
    await expectNoErrors(errors);
  });

  test('глобус: скрытые перелёты не рисуются и не ловят нажатий', async ({ page }, info) => {
    test.skip(isPhone(info), 'достаточно одной раскладки');
    const { errors } = await openApp(page, { entries: withFlights() });
    await openLegend(page);
    await toggle(page).click();
    const r = await page.evaluate(async () => {
      globeEnter({ noFlyOut: true });
      await new Promise(res => setTimeout(res, 500));
      globeDraw();
      const flights = globe.data.routes.filter(x => x.flight).length;
      // нажатие точно в середину дуги перелёта не выбирает перелёт
      const rt = globe.data.routes.find(x => x.flight);
      const seg = rt.coarse.coordinates[0];
      const mid = seg[Math.floor(seg.length / 2)];
      globe.proj.rotate([-mid[0], -mid[1], 0]);
      globeDraw();
      const [px, py] = globe.proj(mid);
      const box = globe.canvas.getBoundingClientRect();
      const hit = globeHit(box.left + px, box.top + py);
      // и со включёнными — тот же щелчок попадает в перелёт (проверка самой проверки)
      setFlightsShown(true);
      const hitOn = globeHit(box.left + px, box.top + py);
      globeExit();
      return { flights, hitFlight: !!(hit && hit.entry && isFlight(hit.entry)), hitOn: !!(hitOn && hitOn.entry && isFlight(hitOn.entry)) };
    });
    expect(r.flights).toBe(2); // данные шара те же — прячет только рисунок
    expect(r.hitFlight).toBe(false);
    expect(r.hitOn).toBe(true);
    await expectNoErrors(errors);
  });
});

test('версия для друзей: переключатель перелётов работает и запоминается', async ({ page }) => {
  // плашка первого захода прячет легенду — этот зритель её уже закрывал
  await page.addInitScript(() => localStorage.setItem('travel-map-friend-welcome', 'done'));
  const { errors } = await openApp(page, { build: 'friends' });
  await expect(page.locator('header .stats')).toHaveCount(0);
  // перелёт (выдуманный) появляется у друга после загрузки — тоже в группе перелётов
  const add = () =>
    page.evaluate(() => {
      allEntries.push({
        id: 'fx1',
        type: 'route',
        activity: 'flight',
        name: 'SVO — TBS',
        year: 2023,
        status: 'visited',
        color: '#4F6A86',
        photos: [],
        airports: ['SVO', 'TBS'],
        distanceKm: 1650,
        coordsEncoded: '_p~iF~ps|U_ulLnnqC'
      });
      rebuildAll();
    });
  await add();
  await openLegend(page); // строка перелётов появляется вместе с первым перелётом (v3.51)
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => [map.hasLayer(flightsLayer), map.hasLayer(layers.fx1)])).toEqual([true, true]);
  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => [map.hasLayer(flightsLayer), map.hasLayer(layers.fx1)])).toEqual([false, false]);
  await page.reload();
  await page.waitForFunction(() => !!window.__travelMap);
  await add();
  await openLegend(page);
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => [map.hasLayer(flightsLayer), flightsLayer.hasLayer(layers.fx1), map.hasLayer(layers.fx1)])).toEqual([false, true, false]);
  await toggle(page).click();
  expect(await page.evaluate(() => map.hasLayer(layers.fx1))).toBe(true);
  await expectNoErrors(errors);
});
