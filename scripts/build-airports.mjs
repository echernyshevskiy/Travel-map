// Сборка app/data/airports.txt — справочника аэропортов для журнала перелётов.
// Запускается вручную, когда нужно обновить список:
//   node scripts/build-airports.mjs <airports.csv>
// airports.csv — из OurAirports (https://ourairports.com/data/, общественное
// достояние): https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv
// Берутся аэропорты с кодом IATA: крупные и средние — все (и без отметки о
// регулярных рейсах: у части российских её нет), малые — с регулярными рейсами.
// Строка результата: «IATA|широта|долгота|страна|город|название|размер», где страна —
// ключ нашей карты (как у отметок), город — по-русски, если рядом (до 60 км)
// есть город из встроенного справочника (крупный — выше ближнего посёлка) или русское название в ключевых словах
// OurAirports; иначе — как в OurAirports. Размер — L / M / S (крупный, средний,
// малый): крупные аэропорты выше в подсказках.
// Файл лежит рядом с приложением (data/), а не внутри него: справочник нужен
// только при добавлении перелёта, и грузится тогда же (≈ 150 КБ в сжатом виде).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { haversine } from '../src/lib/geo.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const csvFile = process.argv[2];
if (!csvFile) {
  console.error('usage: build-airports.mjs airports.csv');
  process.exit(1);
}

// простой разбор CSV с кавычками
function parseCsv(text) {
  const rows = [];
  let row = [],
    cell = '',
    q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const [head, ...rest] = rows;
  return rest.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] || ''])));
}

const isoToKey = new Map(Object.entries(JSON.parse(fs.readFileSync(path.join(root, 'src/data/country_iso.json'), 'utf8'))).map(([k, v]) => [v, k]));
// города встроенного справочника: «название|широта|долгота|страна|население…»
const cities = JSON.parse(fs.readFileSync(path.join(root, 'src/data/world_cities.json'), 'utf8'))
  .split('\n')
  .map(l => l.split('|'))
  .filter(p => p.length >= 4)
  .map(p => ({ name: p[0], lat: +p[1], lng: +p[2], country: p[3], pop: +p[4] || 0 }));
// город, который обслуживает аэропорт: не ближайший посёлок, а крупный город
// рядом — у Шереметьева это Москва, а не Лобня. Вес: население / (расстояние + 10 км)²
const nearestCity = (lat, lng, countryKey) => {
  let best = null,
    bestScore = 0;
  for (const c of cities) {
    if (countryKey && c.country !== countryKey) continue;
    if (Math.abs(c.lat - lat) > 1 || Math.abs(c.lng - lng) > 2) continue;
    const d = haversine([lat, lng], [c.lat, c.lng]);
    // дальше 25 км — только большой город (Москва, Осака): иначе аэропорт
    // маленького города (Тиват) достался бы соседней столице (Подгорице)
    if (d > 60 || (d > 25 && c.pop < 500)) continue;
    const score = Math.max(c.pop, 1) / (d + 10) ** 2;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
};
// русское название города из ключевых слов: кириллица, не код ИКАО (УХХД) и не «Аэропорт …»
const ruKeyword = kw =>
  kw
    .split(',')
    .map(s => s.trim())
    .find(s => /^[А-ЯЁ][а-яё]+([ -][А-ЯЁа-яё][а-яё]+)*$/.test(s) && !/а[эе]ро(порт|дром)/i.test(s)) || null;

const rows = parseCsv(fs.readFileSync(csvFile, 'utf8'));
// Поправки к OurAirports: у Манаса (Бишкек) там код BSZ вместо настоящего FRU
const CODE_FIX = { UAFM: 'FRU' };
// Город, который аэропорт обслуживает, но по весу «население / расстояние»
// побеждает соседний (Бенони у Йоханнесбурга, Кола у Мурманска)
const CITY_FIX = { JNB: 'Йоханнесбург', MMK: 'Мурманск', VVO: 'Владивосток' };
// Крупные и средние аэропорты берём и без отметки о регулярных рейсах: у части
// российских (Горно-Алтайск) она не проставлена, а Симферополь сейчас закрыт,
// но в прошлых перелётах встречается. Малые — только с регулярными рейсами.
const TYPE_RANK = { large_airport: 0, medium_airport: 1, small_airport: 2 };
const best = new Map();
for (const r of rows) {
  const code = CODE_FIX[r.ident] || r.iata_code;
  if (!/^[A-Z]{3}$/.test(code) || !(r.type in TYPE_RANK)) continue;
  const scheduled = r.scheduled_service === 'yes';
  if (r.type === 'small_airport' && !scheduled) continue;
  if (Object.values(CODE_FIX).includes(code) && !CODE_FIX[r.ident]) continue;
  // один код — один аэропорт: с регулярными рейсами и крупнее — главнее
  const score = (scheduled ? 0 : 10) + TYPE_RANK[r.type];
  const prev = best.get(code);
  if (!prev || score < prev.score) best.set(code, { r, score });
}
const out = [];
let ru = 0,
  noKey = 0;
for (const [code, { r }] of best) {
  const lat = +r.latitude_deg,
    lng = +r.longitude_deg;
  if (!isFinite(lat) || !isFinite(lng)) continue;
  let key = isoToKey.get(r.iso_country) || '';
  // город — сначала в той же стране; если там не нашёлся, то ближайший из
  // справочника, и страна тогда — как у этого города в приложении (чтобы
  // перелёт и отметка города в одном месте относились к одной стране)
  let near = nearestCity(lat, lng, key);
  if (!near) {
    near = nearestCity(lat, lng, null);
    if (near && haversine([lat, lng], [near.lat, near.lng]) <= 25) key = near.country;
    else near = null;
  }
  if (!key) noKey++;
  const city = CITY_FIX[code] || (near && near.name) || ruKeyword(r.keywords) || r.municipality || '';
  if (/[А-ЯЁа-яё]/.test(city)) ru++;
  const clean = s => s.replace(/\|/g, ' ').trim();
  out.push([code, lat.toFixed(3), lng.toFixed(3), key, clean(city), clean(r.name), r.type[0].toUpperCase()].join('|'));
}
out.sort();
fs.writeFileSync(path.join(root, 'app/data/airports.txt'), out.join('\n') + '\n');
console.log(`Аэропортов: ${out.length}, город по-русски: ${ru}, без страны на карте: ${noKey}`);
