// Имя автора для версии для друзей (v3.33, решение владельца). Необязательное:
// пусто — версия для друзей подписывает всё нейтрально («автор»).
// Хранится в файле данных рядом с записями ({ name, updatedAt }) — так оно
// доходит до сборки версии для друзей тем же путём, что и записи: через
// синхронизацию с GitHub или файл резервной копии.

export const AUTHOR_NAME_MAX = 40;

// управляющие знаки, невидимые и меняющие направление текста, угловые скобки
const STRIP_CHARS = new RegExp(
  '[' +
    [
      [0x00, 0x1f],
      [0x7f, 0x9f],
      [0x200b, 0x200f],
      [0x2028, 0x202e],
      [0x2060, 0x206f],
      [0xfeff, 0xfeff]
    ]
      .map(([a, b]) => String.fromCharCode(a) + '-' + String.fromCharCode(b))
      .join('') +
    '<>]',
  'g'
);
// Имя, пригодное для показа: без управляющих знаков и угловых скобок, пробелы
// схлопнуты, не длиннее AUTHOR_NAME_MAX знаков. Не строка или пусто — ''.
export function cleanAuthorName(v) {
  if (typeof v !== 'string') return '';
  const s = v.replace(STRIP_CHARS, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(s).slice(0, AUTHOR_NAME_MAX).join('').trim();
}

// Значение из файла данных — в { name, updatedAt }; испорченное — пустое
export function normalizeAuthor(v) {
  if (!v || typeof v !== 'object') return { name: '', updatedAt: 0 };
  const t = Number(v.updatedAt);
  return { name: cleanAuthorName(v.name), updatedAt: isFinite(t) && t > 0 ? t : 0 };
}

// Синхронизация: побеждает более поздняя правка, при равенстве — своя
export function mergeAuthor(local, remote) {
  const l = normalizeAuthor(local),
    r = normalizeAuthor(remote);
  return r.updatedAt > l.updatedAt ? r : l;
}

// без имени (v3.41, FF4): общее название приложения не говорило, чья это карта
export const FRIENDS_NO_NAME_TITLE = 'Карта друга';

// «Карта путешествий · Имя» — плашка первого экрана. Перед точкой неразрывный
// пробел: при переносе точка остаётся в первой строке, а не начинает вторую
export function friendsMapTitle(name) {
  const n = cleanAuthorName(name);
  return n ? `Карта путешествий\u00a0· ${n}` : FRIENDS_NO_NAME_TITLE;
}

// Подпись значка дома у друзей: города нет (FF3), страна — по желанию
export function friendsHomeLabel(name, country) {
  const n = cleanAuthorName(name);
  const base = n ? `Дом · ${n}` : 'Дом автора';
  return country ? `${base}, ${country}` : base;
}
