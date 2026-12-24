// Квиз «Где был автор?» (v3.41, FF5): вопросы строятся из самих записей карты.
// Берутся только поля, которые есть и в версии для друзей (тип, название, год,
// страна, точки, статус), — заметки, ссылки и номера рейсов сюда не попадают.
// Неверные варианты — соседи, которых на карте точно нет: иначе у вопроса
// было бы два верных ответа.

// меньше посещённых записей — режима нет: вопросы повторялись бы
export const AUTHOR_QUIZ_MIN = 5;
const SAME_PLACE_KM = 60;

const norm = s =>
  String(s || '')
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е');
const km = (a, b) => {
  let dLng = Math.abs(a[1] - b[1]);
  if (dLng > 180) dLng = 360 - dLng;
  return Math.hypot(dLng * Math.cos(((a[0] + b[0]) / 2) * (Math.PI / 180)), a[0] - b[0]) * 111;
};
function shuffled(list, rnd) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const isVisit = e => e && e.status !== 'wishlist' && !(e.type === 'route' && e.activity === 'flight');

export function authorQuizAvailable(entries) {
  let n = 0;
  for (const e of entries) if (isVisit(e) && ++n >= AUTHOR_QUIZ_MIN) return true;
  return false;
}

// countries: [{ key, name, center: [lat, lng] }]; cities: [{ name, lat, lng, countryKey, pop }]
// extraPoints: точки треков — рядом с ними «не был» не спрашиваем
export function buildAuthorQuiz({ entries, homeKey, countries, cities, extraPoints = [], own = false, rnd = Math.random }) {
  const byKey = new Map(countries.map(c => [c.key, c]));
  const everywhere = new Set(homeKey ? [homeKey] : []); // где был хоть раз — не годится в неверные
  const byYear = new Map(); // год → страны этого года
  const myCities = new Map(); // название → { name, countryKey, years }
  const names = new Set(); // все названия на карте, включая планы
  const points = extraPoints.slice();

  for (const e of entries) {
    names.add(norm(e.name));
    (e.waypointNames || []).forEach(n => names.add(norm(n)));
    if (e.status === 'wishlist') continue;
    const keys = (e.type === 'route' ? e.waypointCountryKeys || [] : [e.countryKey]).filter(Boolean);
    keys.forEach(k => everywhere.add(k));
    (e.waypointCoords || []).forEach(p => p && points.push(p));
    if (e.type === 'city' && e.lat != null) points.push([e.lat, e.lng]);
    if (!isVisit(e)) continue; // перелёт: пересадка — не «был в стране»
    if (e.year)
      keys.forEach(k => {
        if (!byYear.has(e.year)) byYear.set(e.year, new Set());
        byYear.get(e.year).add(k);
      });
    if (e.type === 'city' && e.lat != null) {
      const id = norm(e.name) + '|' + (e.countryKey || '');
      if (!myCities.has(id)) myCities.set(id, { name: e.name, countryKey: e.countryKey, lat: e.lat, lng: e.lng, years: new Set() });
      // два разных места с одним названием в одной стране — «на карте» показывать нечего
      else if (km([e.lat, e.lng], [myCities.get(id).lat, myCities.get(id).lng]) > SAME_PLACE_KM) myCities.get(id).ambiguous = true;
      if (e.year) myCities.get(id).years.add(e.year);
    }
  }
  if (!authorQuizAvailable(entries)) return [];

  const questions = [];
  for (const [year, set] of byYear) {
    const mine = [...set].filter(k => k !== homeKey && byKey.has(k));
    if (!mine.length) continue;
    const answer = byKey.get(shuffled(mine, rnd)[0]);
    const near = countries
      .filter(c => !everywhere.has(c.key) && c.name !== answer.name)
      .map(c => ({ c, d: km(c.center, answer.center) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 7)
      .map(x => x.c.name);
    if (near.length < 3) continue;
    const all = [...set].filter(k => byKey.has(k)).map(k => byKey.get(k).name);
    questions.push({
      kind: 'year',
      place: { countryKey: answer.key },
      text: own ? `В какой стране вы были в ${year} году?` : `В какой стране друг был в ${year} году?`,
      options: shuffled([answer.name, ...shuffled(near, rnd).slice(0, 3)], rnd),
      answer: answer.name,
      note: `${year}: ${all.slice(0, 6).join(', ')}${all.length > 6 ? ` и ещё ${all.length - 6}` : ''}`
    });
  }

  const ask = (name, countryKey) => {
    const where = byKey.has(countryKey) ? ` (${byKey.get(countryKey).name})` : '';
    return own ? `Были ли вы в городе ${name}${where}?` : `Был ли друг в городе ${name}${where}?`;
  };
  const yes = shuffled([...myCities.values()], rnd).slice(0, 10);
  yes.forEach(c => {
    const years = [...c.years].sort((a, b) => a - b);
    questions.push({
      kind: 'city',
      place: c.ambiguous ? null : { name: c.name, lat: c.lat, lng: c.lng },
      text: ask(c.name, c.countryKey),
      options: ['Да', 'Нет'],
      answer: 'Да',
      note: years.length ? `Да: ${years.join(', ')}` : 'Да, этот город есть на карте'
    });
  });
  // «Нет»: крупный город по соседству с посещённым, но не ближе 60 км ни к одной точке карты
  const used = new Set();
  for (const base of shuffled(yes, rnd)) {
    const near = cities.filter(c => {
      if (c.pop < 100 || used.has(c.name) || names.has(norm(c.name))) return false;
      if (Math.abs(c.lat - base.lat) > 7) return false;
      const d = km([c.lat, c.lng], [base.lat, base.lng]);
      return d > 80 && d < 700 && !points.some(p => Math.abs(p[0] - c.lat) < 1 && km(p, [c.lat, c.lng]) < 60);
    });
    if (!near.length) continue;
    const c = shuffled(near, rnd)[0];
    used.add(c.name);
    const twin = cities.some(o => o.name === c.name && o.countryKey === c.countryKey && km([o.lat, o.lng], [c.lat, c.lng]) > SAME_PLACE_KM);
    const place = twin ? null : { name: c.name, lat: c.lat, lng: c.lng };
    questions.push({
      kind: 'city',
      place,
      text: ask(c.name, c.countryKey),
      options: ['Да', 'Нет'],
      answer: 'Нет',
      note: 'Нет, этого города на карте нет'
    });
  }
  return questions.length >= AUTHOR_QUIZ_MIN ? shuffled(questions, rnd) : [];
}
