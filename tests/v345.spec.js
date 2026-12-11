// v3.45: у страницы не было значка вкладки, и браузер просил favicon.ico в корне
// домена, получая 404.
const { test, expect } = require('@playwright/test');
const { openApp, expectNoErrors } = require('./helpers');

for (const build of ['edit', 'friends']) {
  const label = build === 'friends' ? 'версия для друзей' : 'основная версия';
  test(`${label}: значок вкладки задан, и его файл есть на сайте`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'от раскладки не зависит');
    const { errors } = await openApp(page, { build });
    const href = await page.locator('link[rel="icon"]').getAttribute('href');
    const url = new URL(href, page.url()).href;
    // у каждой версии своя копия значка — рядом с её страницей
    expect(url).toBe(`https://travel-map.test/${build === 'friends' ? 'friends/' : ''}icon-192.png`);
    expect(await page.evaluate(u => fetch(u).then(r => r.status), url)).toBe(200);
    await expectNoErrors(errors);
  });
}
