// Сообщение после сохранения (v3.41, F5): что именно сохранено — с названием и
// в правильном роде. Впереди слово о том, что это («Город», «Страна», «Маршрут»,
// «Перелёт»): род названия по нему самому не угадать (Казань, Сочи, Афины).
export function savedMessage(entry, { edited = false, countryName = '' } = {}) {
  const e = entry || {};
  const name = String(e.name || 'без названия');
  let what,
    female = false;
  if (e.type === 'route' && e.activity === 'flight') {
    what = `Перелёт ${Array.isArray(e.airports) && e.airports.length ? e.airports.join(' → ') : `«${name}»`}`;
  } else if (e.type === 'route') what = `Маршрут «${name}»`;
  else if (e.type === 'country') {
    // своё название вместо названия страны («Отпуск у моря») — это уже «запись»
    female = true;
    what = countryName && name !== countryName ? `Запись «${name}»` : `Страна ${name}`;
  } else what = `Город ${name}`;
  const verb = edited ? (female ? 'сохранена' : 'сохранён') : female ? 'добавлена' : 'добавлен';
  return `${what} ${verb}${!edited && e.status === 'wishlist' ? ' в планы' : ''}`;
}
