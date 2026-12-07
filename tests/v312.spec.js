// v3.12: цвет на самой карте. Дом и регионы России — синие чернила атласа вместо
// холодного серого; заливки и контуры стран, как и точки городов, в тёмной теме
// высветляются; при смене темы слои перекрашиваются; глобус берёт те же цвета.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors, toggleTheme } = require('./helpers');

// цвета SVG-контуров на карте: страна, мечта, дом, посещённый регион России
const mapInks = page =>
  page.evaluate(() => {
    const path = layer => {
      const first = layer.getLayers ? layer.getLayers()[0] : layer;
      return first._path;
    };
    const attr = (el, name) => (el ? (el.getAttribute(name) || '').toLowerCase() : null);
    const ge = path(layers.c_ge),
      jp = path(layers.c_jp),
      home = path(homeRegionLayer);
    const region = ruRegionsLayer ? ruRegionsLayer.getLayers().find(l => ruRegionsState.visited.has(l.feature.properties.name)) : null;
    return {
      countryFill: attr(ge, 'fill'),
      countryStroke: attr(ge, 'stroke'),
      wishStroke: attr(jp, 'stroke'),
      homeStroke: attr(home, 'stroke'),
      homeFill: attr(home, 'fill'),
      regionFill: region ? attr(region._path, 'fill') : null
    };
  });

test('светлая тема: дом и регионы — синие чернила, страны — цвет записи', async ({ page }) => {
  const { errors } = await openApp(page, { theme: 'light' });
  const inks = await mapInks(page);
  expect(inks).toMatchObject({
    countryFill: '#a6592e',
    countryStroke: '#a6592e',
    wishStroke: '#a6592e',
    homeStroke: '#2a6a9e',
    homeFill: '#2a6a9e',
    regionFill: '#2a6a9e'
  });
  await expect(page.getByText('Дом — синяя заливка')).toBeAttached();
  await expectNoErrors(errors);
});

test('тёмная тема: страны высветлены, дом светлее', async ({ page }) => {
  const { errors } = await openApp(page, { theme: 'dark' });
  expect(await mapInks(page)).toMatchObject({
    countryFill: '#d9944f',
    countryStroke: '#d9944f',
    wishStroke: '#d9944f',
    homeStroke: '#8db4cf',
    regionFill: '#8db4cf'
  });
  // глобус рисует из той же палитры
  const globe = await page.evaluate(() => {
    const C = globeColors();
    return { home: C.home.toLowerCase(), rust: C.ink('#A6592E').toLowerCase(), moss: C.ink('#3F5240').toLowerCase() };
  });
  expect(globe).toEqual({ home: '#8db4cf', rust: '#d9944f', moss: '#9dbba5' });
  await expectNoErrors(errors);
});

test('смена темы перекрашивает страны, дом и регионы, не трогая видимость', async ({ page }) => {
  const { errors } = await openApp(page, { theme: 'light' });
  const opacityBefore = await page.evaluate(() => layers.c_ge.getLayers()[0]._path.getAttribute('fill-opacity'));
  await toggleTheme(page);
  expect(await mapInks(page)).toMatchObject({
    countryFill: '#d9944f',
    wishStroke: '#d9944f',
    homeStroke: '#8db4cf',
    homeFill: '#8db4cf',
    regionFill: '#8db4cf'
  });
  // мечта остаётся без заливки, у посещённой — прежняя насыщенность
  expect(await page.evaluate(() => layers.c_jp.getLayers()[0]._path.getAttribute('fill-opacity'))).toBe('0');
  // v3.36: в тёмной теме заливка тише (0,28 → 0,20), порядок «реже → чаще» тот же
  const dark = await page.evaluate(() => layers.c_ge.getLayers()[0]._path.getAttribute('fill-opacity'));
  expect(+dark).toBeGreaterThan(0);
  expect(+dark).toBeLessThan(+opacityBefore);
  await toggleTheme(page);
  expect(await page.evaluate(() => layers.c_ge.getLayers()[0]._path.getAttribute('fill-opacity'))).toBe(opacityBefore);
  expect(await mapInks(page)).toMatchObject({ countryFill: '#a6592e', homeStroke: '#2a6a9e', regionFill: '#2a6a9e' });
  await expectNoErrors(errors);
});
