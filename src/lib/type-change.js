// Смена типа записи при правке (v3.41, F12). Общие поля (название, даты, страна,
// заметка, цель, компания, поездка, ссылки, цвет) остаются; личные поля прежнего
// типа убираются — о них предупреждаем до сохранения. id записи не меняется.
// В маршрут не переводим: ему нужна линия на карте, а взять её не из чего.
const TARGETS = { city: ['country'], country: ['city'], route: ['city', 'country'] };

const ROUTE_ONLY = [
  'coordsEncoded',
  'coords',
  'segBreaks',
  'distanceKm',
  'elevationGain',
  'maxElevation',
  'durationMin',
  'profile',
  'waypointNames',
  'waypointCoords',
  'waypointCountryKeys',
  'isEstimated',
  'trackDays',
  'terrain',
  'activity',
  'airports',
  'flightNo'
];
const CITY_ONLY = ['lat', 'lng'];

export function typeTargets(from) {
  return TARGETS[from] || [];
}

// что пропадёт, словами — только то, что у записи действительно есть
export function lostOnTypeChange(entry, to) {
  const e = entry || {};
  if (!typeTargets(e.type).includes(to)) return [];
  const lost = [];
  if (e.type === 'route') {
    const flight = e.activity === 'flight';
    lost.push(flight ? 'линия перелёта' : 'линия маршрута');
    if (flight && e.airports && e.airports.length) lost.push('аэропорты');
    else if (e.waypointNames && e.waypointNames.length) lost.push('точки маршрута');
    if (e.flightNo) lost.push('номер рейса');
    if (e.distanceKm > 0) lost.push('расстояние');
    if (e.elevationGain > 0 || e.maxElevation > 0) lost.push('высоты');
    if (e.durationMin > 0) lost.push('время в пути');
    if (!flight && e.activity) lost.push('вид активности');
  }
  if (e.type === 'city' && e.lat != null) lost.push('точка на карте');
  if (to === 'country' && e.favorite) lost.push('отметка «любимое»');
  return lost;
}

// убрать из записи то, чего у нового типа нет, и сменить тип (меняет объект)
export function changeEntryType(entry, to) {
  if (!entry || !typeTargets(entry.type).includes(to)) return entry;
  if (entry.type === 'route') ROUTE_ONLY.forEach(k => delete entry[k]);
  if (entry.type === 'city') CITY_ONLY.forEach(k => delete entry[k]);
  if (to === 'country') delete entry.favorite;
  entry.type = to;
  return entry;
}
