// Наведение — только при мыши (v3.32, F6): каждое правило с :hover в app.css лежит
// внутри @media (hover: hover). На телефоне браузер ставит :hover на то, чего
// коснулись, и подсветка «залипала» (сливочный текст на картоне — 1,3 : 1).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CSS = readFileSync(fileURLToPath(new URL('../../src/styles/app.css', import.meta.url)), 'utf8');

// заголовки блоков с их вложенностью: [{ prelude, parents: [prelude…] }]
function blocks(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""');
  const out = [];
  const stack = [];
  let start = 0;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') {
      const prelude = src.slice(start, i).trim();
      out.push({ prelude, parents: stack.slice() });
      stack.push(prelude);
      start = i + 1;
    } else if (ch === '}') {
      stack.pop();
      start = i + 1;
    } else if (ch === ';') start = i + 1;
  }
  return out;
}

describe('наведение только при мыши (v3.32)', () => {
  const all = blocks(CSS);
  it('разбор видит правила наведения', () => {
    expect(all.filter(b => b.prelude.includes(':hover')).length).toBeGreaterThan(40);
  });
  it('нет :hover вне @media (hover: hover)', () => {
    const bad = all
      .filter(b => !b.prelude.startsWith('@') && b.prelude.includes(':hover'))
      .filter(b => !b.parents.some(p => /^@media[^{]*\(\s*hover\s*:\s*hover\s*\)/.test(p)))
      .map(b => b.prelude);
    expect(bad).toEqual([]);
  });
  it('проверка ловит нарушение', () => {
    const b = blocks('.a:hover{color:red}@media (hover: hover){.b:hover{color:red}}');
    const bad = b.filter(x => x.prelude.includes(':hover') && !x.parents.some(p => /hover\s*:\s*hover/.test(p)));
    expect(bad.map(x => x.prelude)).toEqual(['.a:hover']);
  });
});
