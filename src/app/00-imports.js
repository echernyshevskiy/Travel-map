// Код приложения разложен по файлам src/app/NN-раздел.js; сборка склеивает их по порядку
// в один модуль (плагин appParts в vite.config.mjs). Справочные данные — JSON-модули.
import COUNTRIES_GEOJSON from '../data/countries.min.json?geopack';
// Границы регионов России (упрощённые, ~100 КБ) — для отметок внутри
// домашнего региона. Крым — одним контуром из тех же границ стран.
import RU_REGIONS_GEOJSON from '../data/ru_regions.json?geopack';
// Справочник городов для поиска без сети: столицы и крупные города мира (от
// 100 тыс., Natural Earth) и все 1117 городов России с регионом (hflabs/city,
// CC BY-SA 4.0). Строка «название|широта|долгота|страна|население, тыс.|столица|регион»;
// разбирается при первом поиске.
import WORLD_CITIES_TXT from '../data/world_cities.json';
// Подробные границы (Natural Earth 1:10m, регионы — OSM) лежат отдельными файлами
// в папке borders/ рядом с приложением и подгружаются только при приближении
import BORDERS_INDEX from '../data/borders_index.json';
import COUNTRY_RU from '../data/country_ru.json';
import COUNTRY_CONTINENT from '../data/country_continent.json';
import COUNTRY_ISO from '../data/country_iso.json';
import COUNTRY_INFO from '../data/country_info.json';
// справка для поездки: розетки, напряжение, сторона движения, код, экстренные номера (scripts/build-country-travel.mjs)
import COUNTRY_TRAVEL from '../data/country_travel.json';
// объекты ЮНЕСКО — текстом, разбираются при первом открытии коллекций (старт не замедляют)
import UNESCO_TXT from '../data/unesco.json?raw';
// подписи океанов, морей, заливов и проливов (Natural Earth): точка, ось, вид
import SEAS from '../data/seas.json';
// контуры водоёмов (упрощённые) — «на каком море город»; текстом, разбираются при первом обращении
import SEA_SHAPES_TXT from '../data/sea_shapes.txt?raw';

// (контуры стран и регионов встраиваются компактной строкой без потерь — плагин geo-pack в vite.config.mjs)
// Независимая логика — настоящие ES-модули с модульными тестами (src/lib/)
import {
  haversine,
  pointInGeometry,
  trackDistanceKm,
  encodePolyline,
  getEntryCoords,
  downsample,
  downsampleNumeric,
  downsampleSegments,
  gpxDistanceKm,
  geomAreaKm2,
  polyLabelPoint,
  mainRing,
  decodedCoordsCache,
  snapToTrack,
  simplifyLine,
  greatCircle,
  wrapLng,
  antimeridianBreaks
} from '../lib/geo.js';
import {
  escapeHtml,
  escapeAttr,
  safeUrl,
  normSearch,
  formatPace,
  parseRaceTime,
  formatRaceTime,
  fmtDelta,
  daysWord,
  pluralVisits,
  recordsWord,
  presentOptions,
  monthsWord,
  cleanPlaceName,
  looksLikeAdminArea,
  placeStemGuess,
  parseIsoDate,
  formatDateRange,
  dateSpan,
  localDateAt,
  isUsableEntry,
  normalizeEntryShape,
  minOf,
  maxOf,
  isFlight,
  cleanFlightNo,
  flightsWord,
  pluralRu,
  pinLabel,
  clusterLabel,
  badgeCount,
  countWord,
  formatKm
} from '../lib/format.js';
import { getAllCityVisits, uniqueCityVisits, distinctCityKeys } from '../lib/visits.js';
import { SYNC_META, itemJson, mergeKind, parseTokenExpiry } from '../lib/sync-merge.js';
import { gtlExtract } from '../lib/timeline-parse.js';
import { matchRaceTracks } from '../lib/race-match.js';
import {
  gtlFindFlights,
  flightJumps,
  mergeFound,
  placeFlights,
  nearestAirport,
  parseFlightText,
  sameFlight,
  tripRanges,
  overlapTrip,
  pickTrip,
  nearestTrip,
  tripOrderFor,
  tripHops
} from '../lib/flight-find.js';
import { travelerProfile } from '../lib/traveler.js';
import { parseSeaShapes, seaNear, seaUnits, seaBasin } from '../lib/seas.js';
import { plugCompat, emergencyLines, timeDiffInfo, formatDiff } from '../lib/country-travel.js';
import { createErrorLog, formatErrorLog } from '../lib/errlog.js';
import { levenshteinWithin, numbersIn } from '../lib/text-distance.js';
import { stampKeys, newStamps, stampWording } from '../lib/stamp.js';
import { visitedCountryKeys, placeCountryKeys, countryAskFor, countryAccusative, countryKeyByName } from '../lib/countries.js';
import { createMapViewTally, mapViewParts, routeStopsNote } from '../lib/map-view.js';
import { quizGapNote } from '../lib/count-notes.js';
import { ribbonYears, yearStepAt, yearSteps, ribbonCaption, yearChartTicks, YEAR_TICKS_ALL } from '../lib/year-ribbon.js';
import { cityKeyer, firstYears, statsByYear, yearBars } from '../lib/year-places.js';
import { storyReadingLine, nearestCard } from '../lib/story-focus.js';
import {
  buildTripList,
  tripMetaLine,
  filterTrips,
  placesWord,
  TRIP_SEARCH_FROM,
  tripHasOwnPrefix,
  orderStopsByDate,
  orderTripEntries,
  canSwapStops,
  swappedTripOrder
} from '../lib/trips.js';
import { OFM_ORIGIN, vectorStyleUrl, russifyStyle, vectorTileKey, planDownload, tilesOf } from '../lib/vector-map.js';
import { countryFill, fillBand } from '../lib/map-fill.js';
import { createRouteDraft, routeDraftChanged, applyRouteDraft, followAutoName, trackDraftWork } from '../lib/route-draft.js';
import { sortForList, isFutureYear, metaLine, metaParts } from '../lib/list-order.js';
import { diagIssueKeys, countUnseen, shortKey } from '../lib/diag-seen.js';
import { fitNameLines } from '../lib/name-lines.js';
import { cleanAuthorName, normalizeAuthor, mergeAuthor, friendsMapTitle, friendsHomeLabel, AUTHOR_NAME_MAX, FRIENDS_NO_NAME_TITLE } from '../lib/author.js';
import { authorQuizAvailable, buildAuthorQuiz } from '../lib/author-quiz.js';
import { savedMessage } from '../lib/saved-message.js';
import { typeTargets, lostOnTypeChange, changeEntryType } from '../lib/type-change.js';
import { communityName, communityOptions, communityValueFor } from '../lib/communities.js';
// проекция для режима «Глобус» (только нужные части d3-geo, ~30 КБ)
import { geoOrthographic, geoPath, geoGraticule10, geoArea, geoCentroid, geoInterpolate } from 'd3-geo';
