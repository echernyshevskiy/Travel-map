// Новая печать в паспорте (v3.02): какие страны впервые стали посещёнными после
// действия пользователя и как об этом сказать. Паспорт собирает печати из
// записей «Страна» (кроме «Хочу посетить») — здесь то же правило. unit/stamp.test.js.

// круглые числа стран — те же пороги, что у вех
export const STAMP_MILESTONES = [5, 10, 20, 30, 40, 50, 75, 100, 150];

// ключи стран, у которых уже есть печать
export function stampKeys(entries) {
  const keys = new Set();
  (entries || []).forEach(e => {
    if (e && e.type === 'country' && e.status !== 'wishlist' && e.countryKey) keys.add(e.countryKey);
  });
  return keys;
}

// Что появилось по сравнению со снимком «до». null — новых печатей нет
// (повторная поездка в ту же страну, город, маршрут, план).
// Иначе { fresh: [{ countryKey, name, color, year }], total, stamps, milestone }:
// stamps — печатей в паспорте, total — стран вместе с домом (opts.homeKey):
// так же, как «Стран» в шапке и в паспорте (src/lib/countries.js, v3.16). У дома
// печати нет, но в числе стран он есть — «Грузия — 2-я страна», а печать первая.
export function newStamps(beforeKeys, entries, opts = {}) {
  const after = stampKeys(entries);
  const fresh = [];
  const seen = new Set();
  (entries || []).forEach(e => {
    if (!e || e.type !== 'country' || e.status === 'wishlist' || !e.countryKey) return;
    if (beforeKeys.has(e.countryKey) || seen.has(e.countryKey)) return;
    seen.add(e.countryKey);
    fresh.push({ countryKey: e.countryKey, name: e.name || e.countryKey, color: e.color || null, year: e.year || null });
  });
  if (!fresh.length) return null;
  // дом: в числе стран, если не отмечен своей записью (тогда он уже среди печатей)
  const home = k => (opts.homeKey && !k.has(opts.homeKey) ? 1 : 0);
  const total = after.size + home(after);
  const before = beforeKeys.size + home(beforeKeys);
  // веха — если именно это действие перешагнуло круглое число
  const milestone = STAMP_MILESTONES.filter(n => n > before && n <= total).pop() || null;
  return { fresh, total, stamps: after.size, milestone };
}

function stranWord(n) {
  const t = n % 10,
    h = n % 100;
  if (h >= 11 && h <= 14) return 'стран';
  if (t === 1) return 'страна';
  if (t >= 2 && t <= 4) return 'страны';
  return 'стран';
}

// Заголовок и строка под ним — короткие, в голосе паспорта.
export function stampWording(info) {
  const { fresh, total, milestone } = info;
  const stamps = info.stamps == null ? total : info.stamps;
  if (fresh.length > 1) {
    const names = fresh.map(f => f.name);
    const list = names.length > 3 ? `${names.slice(0, 3).join(', ')} и ещё ${names.length - 3}` : names.join(', ');
    return {
      title: `Новые печати: ${fresh.length}`,
      text: `${list}. Теперь в паспорте ${total} ${stranWord(total)}.`
    };
  }
  const name = fresh[0].name;
  if (stamps === 1) return { title: 'Первая печать', text: `${name} открывает ваш паспорт.` };
  if (milestone) return { title: `${milestone} ${stranWord(milestone)}!`, text: `${name} — ${total}-я страна в паспорте. Круглое число.` };
  return { title: 'Новая печать', text: `${name} — ${total}-я страна в паспорте.` };
}
