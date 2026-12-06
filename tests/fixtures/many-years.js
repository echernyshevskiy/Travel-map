// Синтетический архив за много лет (v3.32): графики «По годам» и «Новых стран в
// год» при 20+ годах. Города и страны выдуманы по справочнику — личных данных нет.
const RU = require('../../src/data/country_ru.json');
const COUNTRIES = [
  ['Georgia', 'Тбилиси', 41.72, 44.79],
  ['Armenia', 'Ереван', 40.18, 44.51],
  ['Turkey', 'Стамбул', 41.01, 28.98],
  ['Italy', 'Рим', 41.9, 12.5],
  ['France', 'Париж', 48.86, 2.35],
  ['Spain', 'Мадрид', 40.42, -3.7],
  ['Portugal', 'Лиссабон', 38.72, -9.14],
  ['Germany', 'Берлин', 52.52, 13.4],
  ['Austria', 'Вена', 48.21, 16.37],
  ['Czech Republic', 'Прага', 50.08, 14.44],
  ['Hungary', 'Будапешт', 47.5, 19.04],
  ['Greece', 'Афины', 37.98, 23.73],
  ['Croatia', 'Загреб', 45.81, 15.98],
  ['Montenegro', 'Подгорица', 42.44, 19.26],
  ['Republic of Serbia', 'Белград', 44.82, 20.46],
  ['Bulgaria', 'София', 42.7, 23.32],
  ['Finland', 'Хельсинки', 60.17, 24.94],
  ['Estonia', 'Таллин', 59.44, 24.75],
  ['Netherlands', 'Амстердам', 52.37, 4.9],
  ['Belgium', 'Брюссель', 50.85, 4.35],
  ['Switzerland', 'Берн', 46.95, 7.45],
  ['Norway', 'Осло', 59.91, 10.75],
  ['Denmark', 'Копенгаген', 55.68, 12.57],
  ['Poland', 'Варшава', 52.23, 21.01],
  ['Egypt', 'Каир', 30.04, 31.24],
  ['Morocco', 'Рабат', 34.02, -6.84],
  ['Thailand', 'Бангкок', 13.76, 100.5],
  ['Vietnam', 'Ханой', 21.03, 105.85],
  ['Japan', 'Токио', 35.68, 139.69],
  ['India', 'Дели', 28.61, 77.21]
];
// годы from…to подряд: в каждом — страна (впервые) и её столица, через год — ещё город
function manyYearsEntries(from = 1997, to = 2026) {
  const out = [];
  for (let y = from, i = 0; y <= to; y++, i++) {
    const [key, city, lat, lng] = COUNTRIES[i % COUNTRIES.length];
    out.push({ id: 'my_c' + y, type: 'country', name: RU[key] || key, year: y, month: 6, countryKey: key, status: 'visited', photos: [], color: '#A6592E' });
    out.push({
      id: 'my_t' + y,
      type: 'city',
      name: city,
      year: y,
      month: 6,
      lat,
      lng,
      countryKey: key,
      status: 'visited',
      photos: [],
      color: '#3F5240',
      favorite: i % 4 === 0
    });
    if (i % 2)
      out.push({
        id: 'my_u' + y,
        type: 'city',
        name: city + ' (ещё раз)',
        year: y,
        month: 8,
        lat: lat + 0.1,
        lng: lng + 0.1,
        countryKey: key,
        status: 'visited',
        photos: [],
        color: '#3F5240'
      });
  }
  return out;
}
module.exports = { manyYearsEntries };
