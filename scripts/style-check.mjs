// Проверка оформления (часть npm run lint). Размеры, цвета и слои задаются
// переменными в начале src/styles/app.css, а не числами в каждом правиле.
//   Размеры текста — только из шкалы --fs-*; мельче 12 px текста нет.
//   • font-size числом меньше 26 px — ошибка: используйте var(--fs-1…7);
//     крупные декоративные цифры и значки (от 26 px) можно числом;
//   • исключение — строка с пометкой fs-ok и причиной (значок-эмодзи,
//     аварийный баннер, которому нельзя зависеть от стилей).
//   Цвета (#abc, rgb(…), rgba(…) числами) — только в блоках переменных
//     :root и [data-theme='dark']; в правилах — var(--…), а с прозрачностью
//     rgb(var(--…-rgb) / 0.3). Во встроенных style="…" в разметке и шаблонах
//     тоже. Цвета, которыми рисуют на холсте и в Leaflet (опции слоёв), сюда
//     не относятся.
//   z-index — переменные --z-* (слои страницы); 0–9 можно числом для порядка
//     внутри одного блока.
//   Пометка style-ok с причиной снимает проверку цвета и слоя на строке.
//   Углы (border-radius, v3.20) — только из шкалы DESIGN.md: 2, 3, 4, 6, 14,
//     20 px и 50 % (и 0). Значок-счётчик — «пилюля» 20 px. Паспорт и штампы
//     (.pp-*, .stamp*) живут по своим правилам бумаги и печатей и не
//     проверяются; пометка radius-ok с причиной снимает проверку на строке.
//     Встроенный CSS Leaflet и markercluster (vendor/) сюда не относится.
// Проверяются src/styles/app.css, src/index.html и строки в src/app/*.js.
// Рисунки на холсте (ctx.font) и подписи внутри SVG масштабируются вместе
// с картинкой и сюда не относятся.
import fs from 'node:fs';
import path from 'node:path';

const FONT_MIN_FREE = 26; // от этого размера — декоративное, можно числом

export function checkStyles(root) {
  const out = [];
  const files = [
    'src/styles/app.css',
    'src/index.html',
    ...fs
      .readdirSync(path.join(root, 'src/app'))
      .filter(f => f.endsWith('.js'))
      .map(f => 'src/app/' + f)
  ];
  for (const file of files) {
    const lines = fs.readFileSync(path.join(root, file), 'utf8').split('\n');
    lines.forEach((line, i) => {
      for (const m of line.matchAll(/font-size\s*:\s*([0-9.]+)px/g)) {
        if (+m[1] >= FONT_MIN_FREE || /fs-ok/.test(line)) continue;
        out.push({
          file,
          line: i + 1,
          col: m.index + 1,
          sev: 2,
          rule: 'font-scale',
          msg: `размер текста ${m[1]}px вне шкалы: используйте var(--fs-1…7) из src/styles/app.css (или пометку fs-ok с причиной)`
        });
      }
    });
  }
  out.push(...checkCssTokens(root));
  out.push(...checkRadiusCss(fs.readFileSync(path.join(root, 'src/styles/app.css'), 'utf8'), 'src/styles/app.css'));
  out.push(
    ...checkInlineRadius(
      root,
      files.filter(f => f !== 'src/styles/app.css')
    )
  );
  out.push(
    ...checkInlineColors(
      root,
      files.filter(f => f !== 'src/styles/app.css')
    )
  );
  return out;
}

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d/g;

// цвета и z-index в стилях: числами — только в блоках переменных
function checkCssTokens(root) {
  const file = 'src/styles/app.css';
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  const out = [];
  const lineAt = i => text.slice(0, i).split('\n').length;
  for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim().split('\n').pop().trim();
    if (/^(:root|\[data-theme='dark'\])$/.test(selector)) continue;
    const body = m[2],
      start = m.index + m[0].indexOf('{') + 1;
    for (const c of body.matchAll(COLOR_RE)) {
      const line = lineAt(start + c.index);
      if (/style-ok/.test(text.split('\n')[line - 1])) continue;
      out.push({
        file,
        line,
        col: 1,
        sev: 2,
        rule: 'color-token',
        msg: `цвет «${c[0]}…» числом в правиле ${selector}: заведите переменную в :root (и для тёмной темы) и пишите var(--…)`
      });
    }
    for (const z of body.matchAll(/z-index\s*:\s*(-?\d+)/g)) {
      if (Math.abs(+z[1]) <= 9) continue;
      const line = lineAt(start + z.index);
      if (/style-ok/.test(text.split('\n')[line - 1])) continue;
      out.push({ file, line, col: 1, sev: 2, rule: 'z-token', msg: `z-index ${z[1]} числом в правиле ${selector}: используйте слой var(--z-…) из :root` });
    }
  }
  return out;
}

// цвета во встроенных style="…" в разметке и шаблонах
function checkInlineColors(root, files) {
  const out = [];
  for (const file of files) {
    fs.readFileSync(path.join(root, file), 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (/style-ok/.test(line)) return;
        for (const st of line.matchAll(/style="([^"]*)"/g)) {
          const c = st[1].match(/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d/);
          if (c)
            out.push({
              file,
              line: i + 1,
              col: st.index + 1,
              sev: 2,
              rule: 'color-token',
              msg: `цвет «${c[0]}…» числом во встроенном стиле: используйте var(--…)`
            });
        }
      });
  }
  return out;
}

// ---------- углы по шкале (v3.20) ----------
export const RADIUS_SCALE = ['0', '0px', '2px', '3px', '4px', '6px', '14px', '20px', '50%'];
const RADIUS_FREE = /^(inherit|initial|unset|var\(--[\w-]+\))$/;
// паспорт и штампы — исключение (DESIGN.md, Shapes)
const RADIUS_EXEMPT = /\.pp-|\.stamp|passport/;

// значения вне шкалы в одном объявлении: «5px 0 0 5px», «4px / 2px»
export function radiusOffScale(value) {
  return String(value)
    .trim()
    .split(/[\s/]+/)
    .filter(t => t && !RADIUS_SCALE.includes(t) && !RADIUS_FREE.test(t));
}

// углы в стилях: только из шкалы, кроме паспорта и штампов
export function checkRadiusCss(text, file) {
  const out = [];
  const lines = text.split('\n');
  const lineAt = i => text.slice(0, i).split('\n').length;
  for (const m of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim().split('\n').pop().trim();
    if (RADIUS_EXEMPT.test(selector)) continue;
    const start = m.index + m[0].indexOf('{') + 1;
    for (const r of m[2].matchAll(/border(?:-[a-z]+)*-radius\s*:\s*([^;]+)/g)) {
      const line = lineAt(start + r.index);
      if (/radius-ok/.test(lines[line - 1])) continue;
      const bad = radiusOffScale(r[1]);
      if (bad.length)
        out.push({
          file,
          line,
          col: 1,
          sev: 2,
          rule: 'radius-scale',
          msg: `угол ${bad.join(' ')} вне шкалы в правиле ${selector}: только 2, 3, 4, 6, 14, 20 px или 50 % (DESIGN.md, «Правило шкалы углов»; значок-счётчик — 20 px)`
        });
    }
  }
  return out;
}

// углы во встроенных стилях разметки и шаблонов
function checkInlineRadius(root, files) {
  const out = [];
  for (const file of files) {
    fs.readFileSync(path.join(root, file), 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (/radius-ok/.test(line)) return;
        for (const r of line.matchAll(/border-radius\s*:\s*([^;"'`}]+)/g)) {
          const bad = radiusOffScale(r[1]);
          if (bad.length)
            out.push({
              file,
              line: i + 1,
              col: r.index + 1,
              sev: 2,
              rule: 'radius-scale',
              msg: `угол ${bad.join(' ')} вне шкалы во встроенном стиле: только 2, 3, 4, 6, 14, 20 px или 50 %`
            });
        }
      });
  }
  return out;
}
