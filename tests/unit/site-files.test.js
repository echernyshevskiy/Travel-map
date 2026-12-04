import { describe, it, expect } from 'vitest';
import { siteFiles } from '../../scripts/site-files.mjs';

describe('файлы сайта', () => {
  const tracked = [
    'app/index.html',
    'app/sw.js',
    'app/manifest.json',
    'app/icon-192.png',
    'app/fonts/a.woff2',
    'app/borders/m/00.json',
    'app/covers/Altai.webp',
    'app/data/airports.txt',
    'app/vendor/maplibre-gl-6.16.0/maplibre-gl.mjs',
    'app/friends/manifest.json',
    'app/friends/icon-192.png',
    'src/app/01-map.js',
    'src/data/world.json',
    'tests/helpers.js',
    'tests/unit/x.test.js',
    'scripts/build-friends.mjs',
    'docs/DEVELOPMENT.md',
    'docs/data-repo/backup.yml',
    '.github/workflows/friends.yml',
    '.githooks/pre-commit',
    '.gitleaks.toml',
    '.gitignore',
    'package.json',
    'package-lock.json',
    'vite.config.mjs',
    'playwright.config.js',
    'README.md',
    'PRODUCT.md',
    'DESIGN.md',
    '.impeccable/design.json'
  ];
  it('сайт — содержимое app/ в корне, собранные файлы — всегда', () => {
    expect(siteFiles(tracked)).toEqual([
      'borders/m/00.json',
      'covers/Altai.webp',
      'data/airports.txt',
      'fonts/a.woff2',
      'friends/icon-192.png',
      'friends/index.html',
      'friends/manifest.json',
      'friends/sw.js',
      'icon-192.png',
      'index.html',
      'manifest.json',
      'sw.js',
      'vendor/maplibre-gl-6.16.0/maplibre-gl.mjs'
    ]);
  });
  it('то, что сборка положила в app/fonts/ и app/vendor/, попадает на сайт, даже если не закоммичено', () => {
    const out = siteFiles(['app/index.html'], ['app/fonts/new.woff2', 'app/vendor/lib-2.0/lib.mjs']);
    expect(out).toContain('fonts/new.woff2');
    expect(out).toContain('vendor/lib-2.0/lib.mjs');
  });
});
