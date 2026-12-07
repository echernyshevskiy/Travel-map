#!/usr/bin/env node
// Собирает версию для друзей (app/friends/index.html) из основной app/index.html и данных.
//
// Данные берутся либо из закрытого репозитория синхронизации через GitHub API
// (переменные окружения DATA_REPO и DATA_TOKEN — так работает автосборка на
// GitHub), либо из локального файла: node scripts/build-friends.mjs --data backup.json
//
// Приватность: в результат попадают только поля из списков разрешённых
// (PUBLIC_ENTRY / PUBLIC_TRIP / PUBLIC_RACE ниже). Новое поле, которое появится
// в приложении, по умолчанию НЕ публикуется — его надо явно добавить в список.
// Не попадают записи с флагом «Не показывать друзьям» и заметки вообще;
// описания поездок — только у поездок, которые остались видимыми.
// Из ссылок остаются только обложки (первое фото-картинка записи и выбранные
// обложки поездок), Instagram и ссылки на карты; альбомы и документы убираются.
// Отложенная публикация: записи и поездки последних N дней (по умолчанию 7)
// пока не публикуются — друзья не видят, где вы сейчас (scripts/friends-delay.mjs).
// N — `--delay-days N` или переменная окружения FRIENDS_DELAY_DAYS; 0 — выключено.
// Имя автора (v3.33) — только если владелец сам вписал его в настройках
// (author.name в файле данных); очищается и в журнал сборки не пишется.
// Город дома в файл данных не попадает вовсе — это настройка устройства.
// Скрипт не содержит секретов и выводит только итоговые числа.
import { applyCsp } from './csp.mjs';
import { delayedSets } from './friends-delay.mjs';
import { cleanAuthorName } from '../src/lib/author.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = name => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const SRC = path.resolve(opt('--src') || path.join(ROOT, 'app', 'index.html'));
const OUT = path.resolve(opt('--out') || path.join(ROOT, 'app', 'friends', 'index.html'));
const DATA_FILE = opt('--data');
const DELAY_RAW = opt('--delay-days') ?? process.env.FRIENDS_DELAY_DAYS ?? '';
const DELAY_DAYS = DELAY_RAW === '' ? 7 : Number(DELAY_RAW);
if (!Number.isInteger(DELAY_DAYS) || DELAY_DAYS < 0 || DELAY_DAYS > 365) {
  console.error('Ошибка: задержка публикации (--delay-days / FRIENDS_DELAY_DAYS) — целое число дней от 0 до 365');
  process.exit(1);
}
const SYNC_FILE = 'travel-data.json';

function fail(msg) {
  console.error('Ошибка: ' + msg);
  process.exit(1);
}

async function loadData() {
  if (DATA_FILE) return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  const repo = process.env.DATA_REPO,
    token = process.env.DATA_TOKEN;
  if (!repo || !token) fail('нет DATA_REPO или DATA_TOKEN (Settings → Secrets and variables → Actions)');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) fail('DATA_REPO должен быть вида «логин/имя-репозитория»');
  const api = process.env.GITHUB_API_URL || 'https://api.github.com'; // в GitHub Actions задаётся сама
  const res = await fetch(`${api}/repos/${repo}/contents/${SYNC_FILE}`, {
    headers: { 'Accept': 'application/vnd.github.raw+json', 'Authorization': 'Bearer ' + token, 'User-Agent': 'travel-map-friends-build' }
  });
  if (res.status === 401) fail('токен DATA_TOKEN не подходит или истёк');
  if (res.status === 403 || res.status === 404) fail(`нет доступа к ${repo}/${SYNC_FILE}: проверьте имя репозитория и что у токена есть Contents: Read`);
  if (!res.ok) fail(`GitHub ответил ${res.status}`);
  return JSON.parse(await res.text());
}

// JSON внутри <script>: «</script>» в тексте закрыл бы тег раньше времени
const embed = v =>
  JSON.stringify(v)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

// ---------- что видно друзьям ----------
// Только эти поля. Всё остальное (в том числе поля, которых сегодня ещё нет)
// остаётся личным. Добавляя поле в приложение, решите, публичное ли оно, и
// впишите его сюда или в PRIVATE_* — сборка сообщит о поле, которого нет ни там, ни там.
const PUBLIC_ENTRY = [
  // что это и где
  'id',
  'type',
  'name',
  'countryKey',
  'lat',
  'lng',
  'color',
  'status',
  // когда
  'year',
  'month',
  'dateFrom',
  'dateTo',
  'season',
  // поездка и её свойства
  'trip',
  'tripOrder',
  'purpose',
  'company',
  'community',
  'activity',
  'terrain',
  'favorite',
  // маршрут
  'coordsEncoded',
  'segBreaks',
  'waypointNames',
  'waypointCoords',
  'waypointCountryKeys',
  'isEstimated',
  'distanceKm',
  'elevationGain',
  'maxElevation',
  'durationMin',
  'trackDays',
  'profile',
  // перелёт: коды аэропортов (номер рейса — личное)
  'airports',
  // ссылки: Instagram и карта (фото отбираются отдельно — только обложки)
  'instagramUrl',
  'mapLinkUrl',
  'photos'
];
const PRIVATE_ENTRY = ['notes', 'hidden', 'docLinkUrl', 'updatedAt', 'fieldTimes', 'ftBase', 'flightNo'];
const PUBLIC_TRIP = ['narrative', 'coverPhoto'];
const PRIVATE_TRIP = ['updatedAt', 'fieldTimes', 'ftBase'];
const PUBLIC_RACE = ['id', 'name', 'date', 'city', 'country', 'distanceKm', 'time', 'place', 'participants', 'status'];
const PRIVATE_RACE = ['notes', 'updatedAt', 'fieldTimes', 'ftBase'];
const unknownFields = new Set();
// копия объекта только с разрешёнными полями; незнакомые поля запоминаются для отчёта
const pick = (obj, allowed, known, kind) => {
  const o = {};
  for (const k of Object.keys(obj)) {
    if (allowed.includes(k)) o[k] = obj[k];
    else if (!known.includes(k)) unknownFields.add(`${kind}.${k}`);
  }
  return o;
};

function replaceOnce(html, pattern, replacement, label) {
  const matches = html.match(new RegExp(pattern.source, 'g'));
  if (!matches || matches.length !== 1) fail(`в index.html не найдено (или найдено несколько) место «${label}» — версия файла не та?`);
  return html.replace(pattern, () => replacement);
}

// Ссылки, которые ведут на страницу (альбом, папку, пост), а не на картинку.
// Тот же список, что NON_IMAGE_HOST_PATTERNS в приложении.
const NON_IMAGE = [
  /(^|\/\/)(disk\.yandex\.[a-z]+|yadi\.sk)\//i,
  /instagram\.com\//i,
  /(^|\/\/)(m\.)?vk\.(com|ru)\//i,
  /photos\.app\.goo\.gl|photos\.google\.com/i,
  /drive\.google\.com/i,
  /^https?:\/\/github\.com\/.+\/blob\//i,
  /dropbox\.com\/(s|scl)\//i
];
const isImageLink = u => typeof u === 'string' && /^https?:\/\//i.test(u.trim()) && !NON_IMAGE.some(re => re.test(u));

const data = await loadData();
if (!data || !Array.isArray(data.entries)) fail('в данных нет списка записей');
const all = data.entries.filter(e => e && typeof e.id === 'string' && e.type && e.name);
const tripCovers = new Set(
  Object.values(data.tripMeta || {})
    .map(m => m && m.coverPhoto)
    .filter(isImageLink)
);
// записи и поездки последних DELAY_DAYS дней — пока не публикуем
const delayed = delayedSets({ entries: all, races: data.races, days: DELAY_DAYS });
let removedLinks = 0;
const entries = all
  .filter(e => !e.hidden && !delayed.entryIds.has(e.id))
  .map(e => {
    const out = pick(e, PUBLIC_ENTRY, PRIVATE_ENTRY, 'запись');
    removedLinks += e.docLinkUrl ? 1 : 0;
    const photos = Array.isArray(e.photos) ? e.photos : [];
    const cover = photos.find(isImageLink);
    out.photos = photos.filter(p => p === cover || tripCovers.has(p));
    removedLinks += photos.length - out.photos.length;
    return out;
  });
// Пустой файл данных — скорее сбой (не тот файл, недочитанный ответ): прежнюю
// версию не трогаем. А если записи есть, но все скрыты от друзей, — это решение
// владельца: публикуем пустую карту, иначе старая версия так и висела бы на сайте
if (all.length === 0) fail('в данных нет ни одной записи — версию для друзей не перезаписываю');
if (entries.length === 0) console.log('Все записи скрыты от друзей — публикуется пустая карта');
// Журналы Actions публичного репозитория видит кто угодно: «отложено 5 записей,
// 1 поездка» там означало бы «владелец сейчас в поездке». В сборке сайта
// (friends.yml: FRIENDS_QUIET_LOG=1) — только сколько опубликовано
const QUIET = process.env.FRIENDS_QUIET_LOG === '1';
if (delayed.cutoff && !QUIET)
  console.log(
    `Задержка публикации ${DELAY_DAYS} дн. (позже ${delayed.cutoff} — пока не видно): записей ${delayed.entryIds.size}, поездок ${delayed.trips.size}, стартов ${delayed.raceIds.size}`
  );
const trips = new Set(entries.map(e => e.trip).filter(Boolean));
const tripMeta = {};
const keptPhotos = new Set(entries.flatMap(e => e.photos));
Object.entries(data.tripMeta || {}).forEach(([k, v]) => {
  if (!trips.has(k) || !v || typeof v !== 'object') return;
  const m = pick(v, PUBLIC_TRIP, PRIVATE_TRIP, 'поездка');
  if (m.coverPhoto && !keptPhotos.has(m.coverPhoto)) delete m.coverPhoto;
  tripMeta[k] = m;
});
const races = (Array.isArray(data.races) ? data.races : [])
  .filter(r => r && typeof r === 'object' && !delayed.raceIds.has(r.id))
  .map(r => pick(r, PUBLIC_RACE, PRIVATE_RACE, 'старт'));
const savedAt = typeof data.savedAt === 'string' ? data.savedAt : typeof data.exportedAt === 'string' ? data.exportedAt : null;
// Имя автора (v3.33): необязательное, владелец сам задаёт его в «Настройках» —
// оно лежит в файле данных рядом с записями. Пусто — версия для друзей без имени.
// В журнал сборки не пишется: журналы публичного репозитория видит кто угодно.
const authorName = cleanAuthorName(data.author && data.author.name);

let html = fs.readFileSync(SRC, 'utf8');
// данные — в JSON-тег, который собранная index.html оставляет пустым
html = replaceOnce(
  html,
  /<script type="application\/json" id="baked-data">[^<]*<\/script>/,
  `<script type="application/json" id="baked-data">${embed({ readOnly: true, entries, tripMeta, races, savedAt, ...(authorName ? { authorName } : {}) })}</script>`,
  'baked-data'
);
// шрифт флагов лежит в fonts/ основной версии — версия для друзей на уровень ниже
html = replaceOnce(html, /var FLAG_FONT_URL = 'fonts\//, "var FLAG_FONT_URL = '../fonts/", 'шрифт флагов');
// и шрифты интерфейса
{
  const n = (html.match(/url\(fonts\//g) || []).length;
  if (!n) throw new Error('build-friends: не найдены шрифты интерфейса (url(fonts/…))');
  html = html.replace(/url\(fonts\//g, 'url(../fonts/');
  // и ссылки preload на шрифты заставки (v3.33) — иначе шрифт качался бы дважды
  const p = (html.match(/<link rel="preload" href="fonts\//g) || []).length;
  if (!p) fail('в index.html не найдены ссылки preload на шрифты (<link rel="preload" href="fonts/…">) — версия файла не та?');
  html = html.replace(/<link rel="preload" href="fonts\//g, '<link rel="preload" href="../fonts/');
}
// заголовок вкладки и превью ссылки — по-русски и без имени владельца (v3.15)
const FRIENDS_TITLE = 'Карта путешествий · только просмотр';
html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${FRIENDS_TITLE}</title>`, 'title');
// превью ссылки ведёт на версию для друзей и берёт её копию значка
{
  const m = html.match(/<meta property="og:url" content="(https:[^"]*\/)">/);
  if (!m) fail('в index.html не найдено og:url — версия файла не та?');
  html = replaceOnce(html, /<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${m[1]}friends/">`, 'og:url');
}
html = html.replace(/(<meta (?:property="og:image"|name="twitter:image") content="[^"]*\/)icon-512\.png">/g, '$1friends/icon-512.png">');
html = replaceOnce(html, /<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${FRIENDS_TITLE}">`, 'og:title');
// превью ссылки в мессенджерах берут то og:, то twitter: — заголовок одинаковый
html = replaceOnce(html, /<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${FRIENDS_TITLE}">`, 'twitter:title');
html = replaceOnce(
  html,
  /<meta property="og:description" content="[^"]*">/,
  '<meta property="og:description" content="Карта путешествий: страны, города и маршруты на интерактивной карте">',
  'og:description'
);

// последняя проверка: ничего личного в файле не осталось
if (entries.some(e => 'notes' in e || e.hidden || e.docLinkUrl)) fail('в данных для друзей остались заметки, скрытые записи или личные ссылки');
const extra = (list, allowed) => list.flatMap(o => Object.keys(o).filter(k => !allowed.includes(k)));
if (extra(entries, PUBLIC_ENTRY).length || extra(Object.values(tripMeta), PUBLIC_TRIP).length || extra(races, PUBLIC_RACE).length)
  fail('в данных для друзей оказалось поле не из списка разрешённых');
if (unknownFields.size)
  console.log(`Не опубликованы незнакомые поля (впишите их в списки в scripts/build-friends.mjs): ${[...unknownFields].sort().join(', ')}`);
if (entries.some(e => e.photos.some(p => !isImageLink(p)))) fail('в данных для друзей осталась ссылка на альбом');

fs.mkdirSync(path.dirname(OUT), { recursive: true });

// Сервис-воркер версии для друзей — тот же sw.js, только со своим именем
// хранилищ (APP_VARIANT), чтобы версии не стирали кэш друг друга. Раньше копия
// лежала в friends/ отдельно и отставала от основной при правках.
const SW_SRC = path.join(ROOT, 'app', 'sw.js'),
  SW_OUT = path.join(path.dirname(OUT), 'sw.js');
if (fs.existsSync(SW_SRC)) {
  const sw = fs.readFileSync(SW_SRC, 'utf8');
  if (!sw.includes("const APP_VARIANT = 'edit';")) fail("в sw.js не найдено const APP_VARIANT = 'edit'");
  const swFriends = sw.replace("const APP_VARIANT = 'edit';", "const APP_VARIANT = 'friends';");
  if (!fs.existsSync(SW_OUT) || fs.readFileSync(SW_OUT, 'utf8') !== swFriends) {
    fs.writeFileSync(SW_OUT, swFriends);
    console.log('Сервис-воркер версии для друзей обновлён');
  }
}

// данные поменялись — пересчитываем политику безопасности (хэши скриптов)
html = applyCsp(html);
const before = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : null;
if (before === html) {
  console.log(`Без изменений: записей ${entries.length}`);
  process.exit(0);
}
fs.writeFileSync(OUT, html);
if (QUIET) console.log(`Версия для друзей обновлена: опубликовано записей ${entries.length}`);
else
  console.log(
    `Версия для друзей обновлена: записей ${entries.length} (скрыто ${all.length - entries.length}, из них отложено ${delayed.entryIds.size}), убрано ссылок ${removedLinks}, стартов ${races.length}, описаний поездок ${Object.keys(tripMeta).length}${savedAt ? ', данные от ' + savedAt.slice(0, 10) : ''}`
  );
