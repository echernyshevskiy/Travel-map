// ---------- квиз ----------
// Режимы: флаг → страна, страна → столица, столица → страна, «Где это?»
// (клик по чистой карте), регионы России и вопросы по самой карте (v3.41,
// src/lib/author-quiz.js). Формат: раунд из 10 вопросов или марафон до первой
// ошибки. Набор: весь мир, часть света или «мои» страны. Рекорды — в браузере.
// В квиз входят страны ООН и Ватикан; территории и частично признанные — нет.
const QUIZ_EXCLUDE = new Set([
  'Antarctica',
  'Bermuda',
  'Falkland Islands',
  'French Guiana',
  'French Southern and Antarctic Lands',
  'Greenland',
  'Kosovo',
  'New Caledonia',
  'Northern Cyprus',
  'Puerto Rico',
  'Somaliland',
  'Taiwan',
  'West Bank',
  'Western Sahara'
]);
// у этих стран столица спорная или их несколько — в вопросах о столицах их нет
const QUIZ_NO_CAPITAL = new Set(['Bolivia', 'South Africa', 'Israel']);
// пояснения после ответа, где столица — не самый известный город
const QUIZ_CAPITAL_NOTES = {
  'Benin': 'Официальная столица — Порто-Ново, правительство работает в Котону.',
  'Ivory Coast': 'Официальная столица — Ямусукро, крупнейший город — Абиджан.',
  'Sri Lanka': 'Официальная столица — Шри-Джаяварденепура-Котте, пригород Коломбо.',
  'Netherlands': 'Столица — Амстердам, но правительство и король — в Гааге.',
  'Malaysia': 'Столица — Куала-Лумпур, правительство переехало в Путраджаю.',
  'Swaziland': 'Административная столица — Мбабане, королевская и законодательная — Лобамба.',
  'United Republic of Tanzania': 'Официальная столица — Додома, крупнейший город — Дар-эс-Салам.',
  'Nigeria': 'Столица с 1991 года — Абуджа, крупнейший город — Лагос.',
  'Myanmar': 'Столица с 2005 года — Нейпьидо, крупнейший город — Янгон.',
  'Turkey': 'Столица — Анкара, крупнейший город — Стамбул.',
  'Australia': 'Столица — Канберра, а не Сидней или Мельбурн.',
  'Canada': 'Столица — Оттава, а не Торонто.',
  'Brazil': 'Столица — Бразилиа, построена с нуля в 1960 году.',
  'Kazakhstan': 'Столица — Астана, до 1997 года — Алматы.',
  'Burundi': 'Столица с 2019 года — Гитега, до этого — Бужумбура.',
  'Switzerland': 'Официально столицы нет: Берн — «федеральный город».',
  'Pakistan': 'Столица — Исламабад, крупнейший город — Карачи.',
  'Morocco': 'Столица — Рабат, крупнейший город — Касабланка.',
  'New Zealand': 'Столица — Веллингтон, крупнейший город — Окленд.',
  'Vietnam': 'Столица — Ханой, крупнейший город — Хошимин.'
};
// похожие флаги: друг для друга в варианты ответа не попадают
const QUIZ_FLAG_LOOKALIKES = [
  ['Chad', 'Romania', 'Andorra', 'Moldova'],
  ['Monaco', 'Indonesia', 'Poland'],
  ['Ireland', 'Ivory Coast'],
  ['Italy', 'Mexico'],
  ['Netherlands', 'Luxembourg'],
  ['Australia', 'New Zealand'],
  ['Colombia', 'Ecuador', 'Venezuela'],
  ['Senegal', 'Mali', 'Guinea', 'Cameroon'],
  ['Qatar', 'Bahrain'],
  ['Egypt', 'Syria', 'Iraq', 'Yemen'],
  ['Honduras', 'Nicaragua', 'El Salvador'],
  ['Slovenia', 'Slovakia', 'Russia', 'Republic of Serbia'],
  ['Norway', 'Iceland'],
  ['Niger', 'India'],
  ['Haiti', 'Liechtenstein']
];
// вопросы про путешествия автора — у друзей первыми, в своей карте последними
const QUIZ_AUTHOR_MODE = READ_ONLY ? { title: 'Где был друг?', sub: 'Вопросы о путешествиях друга' } : { title: 'Где я был?', sub: 'Вопросы по вашим записям' };
const QUIZ_MODES = {
  ...(READ_ONLY ? { author: QUIZ_AUTHOR_MODE } : {}),
  flag: { title: 'Флаг → страна', sub: 'Чей это флаг?' },
  capital: { title: 'Страна → столица', sub: 'Какая столица у страны?' },
  country: { title: 'Столица → страна', sub: 'Столицей чего является город?' },
  map: { title: 'Где это?', sub: 'Найдите страну на карте' },
  ruregion: { title: 'Регионы России', sub: 'Найдите регион на карте' },
  ...(READ_ONLY ? {} : { author: QUIZ_AUTHOR_MODE })
};
const QUIZ_REGION_SETS = [
  ['all', 'Все регионы'],
  ['visited', READ_ONLY ? 'Где был друг' : 'Где я был'],
  ['unvisited', READ_ONLY ? 'Где друг не был' : 'Ещё не был']
];
const isMapMode = mode => mode === 'map' || mode === 'ruregion';
// регионы, где были: по всем посещённым записям, без учёта фильтров карты
function quizVisitedRegions() {
  try {
    return new Set(computeRuRegions(allEntries.filter(e => e.status !== 'wishlist')).visited.keys());
  } catch (e) {
    return new Set();
  }
}
const quizIsRegion = () => quizState && quizState.mode === 'ruregion';
function quizName(k) {
  return quizIsRegion() ? k : COUNTRY_RU[k] || k;
}
function quizFlag(k) {
  return quizIsRegion() ? '' : countryFlag(k) || '';
}
function quizGeom(k) {
  if (quizIsRegion()) {
    const r = RU_REGIONS.find(x => x.name === k);
    return r ? r.geometry : null;
  }
  return getCountryGeometry(k);
}
function quizBounds(k) {
  if (!quizIsRegion()) return countryBounds(k);
  const g = quizGeom(k);
  if (!g) return null;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const all = polys.flatMap(p => p[0]);
  const xs = all.map(c => c[0]);
  // Чукотка пересекает линию перемены дат — берём её основной контур
  const use =
    maxOf(xs) - minOf(xs) > 300
      ? polys
          .map(p => p[0])
          .sort((a, b) => b.length - a.length)
          .find(r => maxOf(r.map(c => c[0])) > 0)
      : all;
  return L.latLngBounds(use.map(c => [c[1], c[0]]));
}
const QUIZ_SETS_ALL = [
  ['world', 'Весь мир'],
  ['Европа', 'Европа'],
  ['Азия', 'Азия'],
  ['Африка', 'Африка'],
  ['Северная Америка', 'Северная Америка'],
  ['Южная Америка', 'Южная Америка'],
  ['Австралия и Океания', 'Океания'],
  // в версии для друзей «мои» — это страны автора карты
  ['visited', READ_ONLY ? 'Где был друг' : 'Где я был'],
  ['planned', READ_ONLY ? 'Планы друга' : 'Мои планы']
];
// В версии для друзей квиз — прежде всего про автора карты (v3.21): «Где был автор»
// стоит первым и выбран по умолчанию, а не прячется в конце после частей света.
const QUIZ_SETS = READ_ONLY ? [QUIZ_SETS_ALL.find(x => x[0] === 'visited'), ...QUIZ_SETS_ALL.filter(x => x[0] !== 'visited')] : QUIZ_SETS_ALL;
const QUIZ_DEFAULT_SET = READ_ONLY ? 'visited' : 'world';
const QUIZ_DEFAULT_MODE = READ_ONLY ? 'author' : 'flag';
const QUIZ_KEY = 'travel-map-quiz';
const QUIZ_ROUND = 10;
let quizState = null; // текущая игра
let quizOptsOpen = false; // раскрыты ли формат и набор на экране настроек

function quizStore() {
  try {
    return Object.assign(
      { mode: QUIZ_DEFAULT_MODE, format: 'round', set: QUIZ_DEFAULT_SET, records: {}, stats: {} },
      JSON.parse(localStorage.getItem(QUIZ_KEY) || '{}')
    );
  } catch (e) {
    return { mode: QUIZ_DEFAULT_MODE, format: 'round', set: QUIZ_DEFAULT_SET, records: {}, stats: {} };
  }
}
// выбранный режим; «про автора» без достаточных данных — «Флаг → страна»
function quizSettings() {
  const st = quizStore();
  if (st.mode === 'author' && !authorQuizAvailable(allEntries)) st.mode = 'flag';
  return st;
}
function quizAuthorQuestions() {
  const countries = quizCountries()
    .map(k => {
      const b = countryBounds(k);
      const c = b && b.getCenter();
      return c && COUNTRY_RU[k] ? { key: k, name: COUNTRY_RU[k], center: [c.lat, c.lng] } : null;
    })
    .filter(Boolean);
  // точки записанных треков (через одну двадцатую) — чтобы не спросить «нет» про город на пути
  const extraPoints = allEntries
    .filter(e => e.type === 'route' && e.status !== 'wishlist' && !isFlight(e) && !e.waypointCoords)
    .flatMap(e => {
      const c = getEntryCoords(e);
      return c.filter((_, i) => i % Math.max(1, Math.floor(c.length / 20)) === 0);
    });
  return buildAuthorQuiz({ entries: allEntries, homeKey: HOME_COUNTRY_KEY, countries, cities: getWorldCities(), extraPoints, own: !READ_ONLY });
}
function quizSave(st) {
  prefSet(QUIZ_KEY, JSON.stringify(st));
}
const quizCountries = () => COUNTRY_LIST.map(c => c.key).filter(k => !QUIZ_EXCLUDE.has(k));
const quizCapital = k => ((COUNTRY_INFO[k] || {}).capital || '').trim();
const normQ = s =>
  String(s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/^эль-/, '');
function quizVisitedKeys() {
  // общее определение (v3.16): записи-страны плюс дом — «в своей стране вы, конечно, были»
  return visitedCountries();
}
// Почему посещённой страны нет в наборе «Где я был» этого режима (v3.24): в шапке
// 46, а в квизе 44 — без пояснения это выглядело ошибкой подсчёта
function quizGapReason(mode, k) {
  if (!COUNTRY_RU[k]) return 'unknown';
  if (QUIZ_EXCLUDE.has(k)) return 'excluded';
  if (mode === 'capital' || mode === 'country') {
    if (QUIZ_NO_CAPITAL.has(k)) return 'disputed-capital';
    if (!quizCapital(k)) return 'no-capital';
    return 'capital-in-name';
  }
  if (mode === 'map') return 'no-shape';
  return 'no-flag';
}
function quizVisitedGapNote(mode) {
  if (mode === 'ruregion') return '';
  const visited = quizVisitedKeys();
  const pool = new Set(quizPool(mode, 'visited'));
  const missing = [...visited].filter(k => !pool.has(k)).map(k => ({ name: COUNTRY_RU[k] || k, reason: quizGapReason(mode, k) }));
  return quizGapNote({ total: visited.size, inQuiz: pool.size, missing, whose: READ_ONLY ? 'друга' : 'ваших' });
}
function quizPlannedKeys() {
  return new Set(allEntries.filter(e => e.type === 'country' && e.status === 'wishlist' && e.countryKey).map(e => e.countryKey));
}
function quizEligible(mode, k) {
  if (mode === 'capital') return !!quizCapital(k) && !QUIZ_NO_CAPITAL.has(k);
  if (mode === 'country') {
    const cap = quizCapital(k);
    // «Монако — столица чего?» — не вопрос
    return !!cap && !QUIZ_NO_CAPITAL.has(k) && !normQ(COUNTRY_RU[k]).includes(normQ(cap)) && !normQ(cap).includes(normQ(COUNTRY_RU[k]));
  }
  if (mode === 'map') return !!getCountryGeometry(k);
  return !!countryFlag(k);
}
function quizPool(mode, set) {
  if (mode === 'author') return quizAuthorQuestions();
  if (mode === 'ruregion') {
    let names = RU_REGIONS.map(r => r.name);
    if (set === 'visited') {
      const v = quizVisitedRegions();
      names = names.filter(n => v.has(n));
    } else if (set === 'unvisited') {
      const v = quizVisitedRegions();
      names = names.filter(n => !v.has(n));
    }
    return names;
  }
  let keys = quizCountries().filter(k => quizEligible(mode, k));
  if (set === 'visited') {
    const v = quizVisitedKeys();
    keys = keys.filter(k => v.has(k));
  } else if (set === 'planned') {
    const pl = quizPlannedKeys();
    keys = keys.filter(k => pl.has(k));
  } else if (set !== 'world') keys = keys.filter(k => COUNTRY_CONTINENT[k] === set);
  return keys;
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function quizLookalikes(k) {
  const g = QUIZ_FLAG_LOOKALIKES.find(gr => gr.includes(k));
  return new Set(g || []);
}
// три неверных варианта: сначала из той же части света, чтобы не было слишком просто
function quizOptions(mode, target) {
  const avoid = mode === 'flag' ? quizLookalikes(target) : new Set();
  const all = quizCountries().filter(k => k !== target && !avoid.has(k) && (mode === 'capital' ? !!quizCapital(k) : true));
  const same = shuffle(all.filter(k => COUNTRY_CONTINENT[k] === COUNTRY_CONTINENT[target]));
  const other = shuffle(all.filter(k => COUNTRY_CONTINENT[k] !== COUNTRY_CONTINENT[target]));
  const picked = [];
  const label = k => (mode === 'capital' ? quizCapital(k) : COUNTRY_RU[k]);
  const used = new Set([normQ(label(target))]);
  for (const k of [...same, ...other]) {
    if (picked.length >= 3) break;
    const l = normQ(label(k));
    if (used.has(l)) continue;
    used.add(l);
    picked.push(k);
  }
  return shuffle([target, ...picked]);
}
function quizTravelNote(k) {
  if (quizIsRegion()) {
    try {
      const places = computeRuRegions(allEntries.filter(e => e.status !== 'wishlist')).visited.get(k);
      return places
        ? `${READ_ONLY ? 'Друг был здесь' : 'Вы были здесь'}: ${[...places].slice(0, 5).join(', ')}${places.size > 5 ? ' и ещё ' + (places.size - 5) : ''}`
        : '';
    } catch (e) {
      return '';
    }
  }
  if (k === HOME_COUNTRY_KEY) return READ_ONLY ? 'Дом друга' : 'Ваш дом';
  const own = allEntries.filter(e => e.type === 'country' && e.countryKey === k);
  const years = [
    ...new Set(
      own
        .filter(e => e.status !== 'wishlist')
        .map(e => e.year)
        .filter(Boolean)
    )
  ].sort((a, b) => a - b);
  if (years.length) return `${READ_ONLY ? 'Друг был здесь' : 'Вы были здесь'}: ${years.join(', ')}`;
  if (own.some(e => e.status === 'wishlist')) return READ_ONLY ? 'В планах друга' : 'В ваших планах';
  return '';
}
const quizRecordKey = (mode, format, set) => `${mode}|${format}|${set}`;

function openQuiz() {
  if (quizMapActive()) return; // идёт «Где это?»
  if (quizLooking) return quizLookBack(); // смотрели ошибку на карте — итоги не теряются
  quizState = null;
  quizOptsOpen = false;
  renderQuizSetup();
  document.getElementById('quizModal').style.display = 'flex';
}
function closeQuiz() {
  quizLookLeave();
  if (quizState && isMapMode(quizState.mode)) quizMapStop();
  quizState = null;
  document.getElementById('quizModal').style.display = 'none';
}
function renderQuizSetup() {
  const st = quizSettings();
  const author = st.mode === 'author';
  // у регионов свои наборы; наборы без единого вопроса («· 0») не показываем
  // (v3.22): у пустой карты «Где я был» был неактивной кнопкой с нулём.
  // У вопросов про автора набор один — сама карта
  const allSets = author ? [] : st.mode === 'ruregion' ? QUIZ_REGION_SETS : QUIZ_SETS;
  const setSize = new Map(allSets.map(([k]) => [k, quizPool(st.mode, k).length]));
  const nonEmpty = allSets.filter(([k]) => setSize.get(k) > 0);
  const sets = nonEmpty.length ? nonEmpty : allSets;
  if (!author && !sets.some(x => x[0] === st.set)) {
    st.set = sets[0][0];
    quizSave(st);
  }
  const body = document.getElementById('quizBody');
  // настройки перерисовываются при каждом выборе — фокус клавиатуры возвращаем на ту же кнопку
  const fa = document.activeElement;
  const keep = fa && body.contains(fa) ? ['qmode', 'qformat', 'qset'].find(k => fa.dataset[k] != null) : null;
  const keepVal = keep ? fa.dataset[keep] : null;
  const pool = quizPool(st.mode, st.set);
  const rec = st.records[quizRecordKey(st.mode, st.format, author ? 'map' : st.set)];
  const stat = st.stats[st.mode];
  // пояснение к «Где я был · 44»: набор выбран — видно сразу, иначе вместе с кнопками наборов
  const gapNote = sets.some(x => x[0] === 'visited') ? quizVisitedGapNote(st.mode) : '';
  const gapHtml = gapNote ? `<p class="quiz-gap">${escapeHtml(gapNote)}</p>` : '';
  // настройки одной строкой (v3.55): называет ровно то, что запустится
  const length = Math.min(QUIZ_ROUND, pool.length);
  const summary = [
    st.format === 'marathon' ? 'Марафон' : `${length} ${countWord(length, 'question')}`,
    author ? '' : (sets.find(x => x[0] === st.set) || [null, ''])[1]
  ]
    .filter(Boolean)
    .join(' · ');
  body.innerHTML = `
    <div class="quiz-label">Режим</div>
    <div class="quiz-modes">${Object.entries(QUIZ_MODES)
      .filter(([k]) => k !== 'author' || authorQuizAvailable(allEntries))
      .map(
        ([k, m]) =>
          `<button type="button" class="quiz-mode${st.mode === k ? ' active' : ''}" aria-pressed="${st.mode === k}" data-qmode="${k}"><b>${m.title}</b><span>${m.sub}</span></button>`
      )
      .join('')}</div>
    ${st.set === 'visited' && !author ? gapHtml : ''}
    <div class="quiz-record">
      ${pool.length ? `В наборе ${author ? 'вопросов' : st.mode === 'ruregion' ? 'регионов' : 'стран'}: <b>${pool.length}</b>${st.format === 'round' && pool.length < QUIZ_ROUND ? ` — раунд будет короче` : ''}` : 'В этом наборе нет подходящих стран'}<br>
      ${rec ? (st.format === 'round' ? `Рекорд: <b>${+rec.best} из ${+rec.total}</b> · ${new Date(rec.at).toLocaleDateString('ru-RU')}` : `Рекорд серии: <b>${+rec.best}</b> · ${new Date(rec.at).toLocaleDateString('ru-RU')}`) : 'Рекорда в этой комбинации пока нет'}
      ${stat && stat.answered ? `<br>Всего ответов в режиме: <b>${+stat.answered}</b>, верно <b>${Math.round((stat.correct / stat.answered) * 100)}%</b>` : ''}
    </div>
    <div class="quiz-start-bar">
      <button type="button" class="quiz-summary" id="quizOptsBtn" aria-expanded="${quizOptsOpen}" aria-controls="quizOpts"><span>${escapeHtml(summary)}</span><span class="quiz-summary-act">${quizOptsOpen ? 'Свернуть' : 'Изменить'}</span></button>
      <div class="quiz-opts" id="quizOpts"${quizOptsOpen ? '' : ' hidden'}>
        <div class="quiz-label">Формат</div>
        <div class="quiz-chips">
          <button type="button" class="chip${st.format === 'round' ? ' active' : ''}" aria-pressed="${st.format === 'round'}" data-qformat="round">Раунд · ${QUIZ_ROUND} вопросов</button>
          <button type="button" class="chip${st.format === 'marathon' ? ' active' : ''}" aria-pressed="${st.format === 'marathon'}" data-qformat="marathon">Марафон · до первой ошибки</button>
        </div>
        ${
          author
            ? ''
            : `<div class="quiz-label">${st.mode === 'ruregion' ? 'Регионы' : 'Страны'}</div>
        <div class="quiz-chips">${sets
          .map(([k, label]) => {
            const n = +setSize.get(k);
            return `<button type="button" class="chip${st.set === k ? ' active' : ''}${n ? '' : ' disabled'}" aria-pressed="${st.set === k}" data-qset="${escapeAttr(k)}">${escapeHtml(label)}${k === 'visited' || k === 'planned' || k === 'unvisited' ? ` · ${n}` : ''}</button>`;
          })
          .join('')}</div>`
        }
        ${st.set === 'visited' || author ? '' : gapHtml}
      </div>
      <button class="save-btn quiz-start" id="quizStartBtn"${pool.length ? '' : ' disabled'}>Начать</button>
    </div>`;
  const optsBtn = document.getElementById('quizOptsBtn');
  optsBtn.addEventListener('click', () => {
    quizOptsOpen = !quizOptsOpen;
    optsBtn.setAttribute('aria-expanded', String(quizOptsOpen));
    optsBtn.querySelector('.quiz-summary-act').textContent = quizOptsOpen ? 'Свернуть' : 'Изменить';
    document.getElementById('quizOpts').hidden = !quizOptsOpen;
  });
  body.querySelectorAll('[data-qmode]').forEach(b =>
    b.addEventListener('click', () => {
      const s2 = quizStore();
      // набор помнится для каждого режима отдельно (v3.36): вернулись в «Флаги» — снова «Европа»
      s2.setBy = Object.assign({}, s2.setBy, { [s2.mode]: s2.set });
      s2.mode = b.dataset.qmode;
      if (s2.setBy[s2.mode]) s2.set = s2.setBy[s2.mode];
      quizSave(s2);
      renderQuizSetup();
    })
  );
  body.querySelectorAll('[data-qformat]').forEach(b =>
    b.addEventListener('click', () => {
      const s2 = quizStore();
      s2.format = b.dataset.qformat;
      quizSave(s2);
      renderQuizSetup();
    })
  );
  body.querySelectorAll('[data-qset]').forEach(b =>
    b.addEventListener('click', () => {
      const s2 = quizStore();
      s2.set = b.dataset.qset;
      s2.setBy = Object.assign({}, s2.setBy, { [s2.mode]: s2.set });
      quizSave(s2);
      renderQuizSetup();
    })
  );
  document.getElementById('quizStartBtn').addEventListener('click', () => quizStart());
  if (keep) {
    const again = [...body.querySelectorAll('[data-' + keep + ']')].find(x => x.dataset[keep] === keepVal);
    if (again) again.focus({ preventScroll: true });
  }
}
function quizStart() {
  const st = quizSettings();
  const pool = shuffle(quizPool(st.mode, st.set));
  if (!pool.length) return;
  quizState = {
    mode: st.mode,
    format: st.format,
    set: st.mode === 'author' ? 'map' : st.set,
    queue: st.format === 'round' ? pool.slice(0, QUIZ_ROUND) : pool,
    i: 0,
    correct: 0,
    mistakes: [],
    answered: false,
    active: true
  };
  if (isMapMode(st.mode)) {
    quizMapStart();
    return;
  }
  renderQuizQuestion();
}
function quizCount(ok) {
  const st = quizStore();
  const s = st.stats[quizState.mode] || { answered: 0, correct: 0 };
  s.answered++;
  if (ok) s.correct++;
  st.stats[quizState.mode] = s;
  quizSave(st);
}
function renderQuizQuestion() {
  const q = quizState,
    k = q.queue[q.i];
  q.answered = false;
  q.options = q.mode === 'author' ? k.options : quizOptions(q.mode, k);
  const body = document.getElementById('quizBody');
  const progress = q.format === 'round' ? `Вопрос ${q.i + 1} из ${q.queue.length}` : `Марафон · вопрос ${q.i + 1}`;
  let prompt;
  if (q.mode === 'author') prompt = `<div class="quiz-q quiz-q-long">${escapeHtml(k.text)}</div>`;
  else if (q.mode === 'flag') prompt = `<div class="quiz-flag">${countryFlag(k)}</div><div class="quiz-q">Чей это флаг?</div>`;
  else if (q.mode === 'capital')
    prompt = `<div class="quiz-q">${countryFlag(k) || ''} ${escapeHtml(COUNTRY_RU[k])}</div><div class="quiz-hint">Какая столица у этой страны?</div>`;
  else prompt = `<div class="quiz-q">«${escapeHtml(quizCapital(k))}»</div><div class="quiz-hint">Столица какой страны?</div>`;
  const label = o => escapeHtml(q.mode === 'author' ? o : q.mode === 'capital' ? quizCapital(o) : COUNTRY_RU[o]);
  body.innerHTML = `
    <div class="quiz-progress"><span>${progress /* html-ok: номер вопроса и счёт — числа */}</span><span class="quiz-correct" aria-live="polite">верно: ${q.correct /* html-ok: номер вопроса и счёт — числа */}</span></div>
    <div class="quiz-prompt">${prompt}</div>
    <div class="quiz-options">${q.options.map((o, i) => `<button class="quiz-opt" data-qopt="${i}"><kbd>${i + 1}</kbd>${label(o)}</button>`).join('')}</div>
    <div class="quiz-feedback" id="quizFeedback"></div>
    <div class="quiz-actions quiz-next-slot" id="quizNext"><button class="save-btn" id="quizNextBtn">Дальше →</button></div>`;
  body.querySelectorAll('[data-qopt]').forEach(b => b.addEventListener('click', () => quizAnswer(+b.dataset.qopt)));
}
function quizAnswer(i) {
  const q = quizState;
  if (!q || q.answered || isMapMode(q.mode) || i >= q.options.length) return;
  q.answered = true;
  const k = q.queue[q.i];
  const author = q.mode === 'author';
  const right = author ? k.answer : k;
  const chosen = q.options[i];
  const ok = chosen === right;
  if (ok) q.correct++;
  else q.mistakes.push({ key: k, chosen });
  quizShowScore();
  quizCount(ok);
  const btns = document.querySelectorAll('#quizBody [data-qopt]');
  btns.forEach((b, j) => {
    b.disabled = true;
    if (q.options[j] === right) b.classList.add('right');
    else if (j === i) b.classList.add('wrong');
  });
  const facts = [];
  if (author) facts.push(k.note);
  else if (q.mode === 'flag') facts.push(`${countryFlag(k)} ${COUNTRY_RU[k]}${quizCapital(k) ? ' · столица — ' + quizCapital(k) : ''}`);
  else facts.push(`${countryFlag(k)} ${COUNTRY_RU[k]} — ${quizCapital(k)}`);
  if (!author && QUIZ_CAPITAL_NOTES[k] && q.mode !== 'flag') facts.push(QUIZ_CAPITAL_NOTES[k]);
  const trip = author ? '' : quizTravelNote(k);
  document.getElementById('quizFeedback').innerHTML =
    `<b>${ok ? '✓ Верно' : '✗ Неверно'}</b> · ${escapeHtml(facts[0])}` +
    (facts[1] ? `<br><span class="u-dim">${escapeHtml(facts[1])}</span>` : '') +
    (trip ? `<br><span class="quiz-trip">${escapeHtml(trip)}</span>` : '');
  const last = q.i + 1 >= q.queue.length || (q.format === 'marathon' && !ok);
  const next = document.getElementById('quizNext');
  next.classList.add('is-shown');
  document.getElementById('quizNextBtn').textContent = last ? 'Итог →' : 'Дальше →';
  document.getElementById('quizNextBtn').addEventListener('click', () => quizNext(ok));
  document.getElementById('quizNextBtn').focus();
}
// счёт меняется сразу после ответа, а не со следующим вопросом (v3.41)
function quizShowScore() {
  document.querySelectorAll('.quiz-correct').forEach(el => (el.textContent = `верно: ${quizState.correct}`));
}
function quizNext(lastOk) {
  const q = quizState;
  if (!q) return;
  const finished = q.i + 1 >= q.queue.length || (q.format === 'marathon' && !lastOk);
  if (finished) {
    quizFinish();
    return;
  }
  q.i++;
  if (isMapMode(q.mode)) quizMapQuestion();
  else renderQuizQuestion();
}
function quizFinish() {
  const q = quizState;
  q.active = false;
  if (isMapMode(q.mode)) quizMapStop();
  const st = quizStore();
  const key = quizRecordKey(q.mode, q.format, q.set);
  const prev = st.records[key];
  const score = q.correct;
  // в марафоне считается серия; если прошли весь набор без ошибок — тоже рекорд
  const better = !prev || score > prev.best || (q.format === 'round' && score === prev.best && q.queue.length > prev.total);
  if (better && score > 0) {
    st.records[key] = { best: score, total: q.queue.length, at: Date.now() };
    quizSave(st);
  }
  const perfect = q.format === 'marathon' && score === q.queue.length;
  const label = k => (q.mode === 'capital' ? quizCapital(k) : COUNTRY_RU[k]);
  q.targets = q.mistakes.map(m => quizTarget(m.key));
  const onMap = i =>
    q.targets[i]
      ? `<button type="button" class="chip quiz-onmap" data-qmap="${i /* html-ok: номер в списке */}" aria-label="На карте: ${escapeAttr(q.targets[i].name)}">На карте</button>`
      : '';
  const body = document.getElementById('quizBody');
  body.innerHTML = `
    <div class="quiz-result">
      <div class="quiz-label">${escapeHtml([QUIZ_MODES[q.mode].title, ([...QUIZ_SETS, ...QUIZ_REGION_SETS].find(s => s[0] === q.set) || [null, ''])[1]].filter(Boolean).join(' · '))}</div>
      <div class="quiz-score">${q.format === 'round' ? `${score /* html-ok: счёт — число */} из ${q.queue.length}` : score /* html-ok: счёт — число */}</div>
      <div>${q.format === 'round' ? 'правильных ответов' : perfect ? 'весь набор без единой ошибки!' : 'правильных ответов подряд'}</div>
      ${better && score > 0 ? `<div class="quiz-badge">${prev ? 'Новый рекорд!' : 'Первый рекорд'}</div>` : prev ? `<div class="quiz-record">Рекорд: <b>${+prev.best}${q.format === 'round' ? ' из ' + +prev.total : ''}</b></div>` : ''}
    </div>
    ${
      q.mistakes.length
        ? `<div class="quiz-label">Ошибки</div><div class="quiz-mistakes">${q.mistakes
            .map((m, i) => {
              const text =
                q.mode === 'author'
                  ? `<b>${escapeHtml(m.key.text)}</b> ${escapeHtml(m.key.answer)} <span class="u-dim">(вы ответили: ${escapeHtml(m.chosen)})</span>`
                  : `${quizFlag(m.key)} <b>${escapeHtml(quizName(m.key))}</b>${q.mode === 'flag' || isMapMode(q.mode) ? '' : ' — ' + escapeHtml(quizCapital(m.key))}` +
                    (m.chosen
                      ? ` <span class="u-dim">(вы ${isMapMode(q.mode) ? 'попали' : 'ответили'}: ${escapeHtml(isMapMode(q.mode) ? m.chosen : label(m.chosen))})</span>`
                      : '');
              return `<div class="quiz-mistake"><div>${text}</div>${onMap(i)}</div>`;
            })
            .join('')}</div>`
        : ''
    }
    <div class="quiz-actions">
      <button class="save-btn" id="quizAgainBtn">${q.format === 'round' ? 'Ещё раунд' : 'Ещё раз'}</button>
      <button class="cancel-edit" id="quizSetupBtn">Другой режим</button>
    </div>`;
  document.getElementById('quizModal').style.display = 'flex';
  body.querySelectorAll('[data-qmap]').forEach(b => b.addEventListener('click', () => quizLook(+b.dataset.qmap)));
  document.getElementById('quizAgainBtn').addEventListener('click', () => quizStart());
  document.getElementById('quizSetupBtn').addEventListener('click', () => {
    quizState = null;
    renderQuizSetup();
  });
}

// ---- вид карты: запомнить и вернуть (v3.55) ----
function quizRememberView() {
  if (!globe.active) return { globe: false, center: map.getCenter(), zoom: map.getZoom() };
  const z = Math.round(globeZoomForScale(globe.proj.scale()));
  return { globe: true, center: globeCenter(), zoom: Math.max(2, Math.min(GLOBE_HANDOFF_ZOOM, z)) };
}
function quizRestoreView(v) {
  const go = () => {
    map.invalidateSize();
    map.setView(v.center, v.zoom, { animate: false });
    if (v.globe) globeEnter({ noFlyOut: true });
  };
  // пока идёт анимация масштаба, Leaflet новое положение молча пропускает — ждём её конца
  if (map._animatingZoom) map.once('zoomend', go);
  else go();
}

// ---- «На карте» из итогов (v3.55) ----
let quizLooking = null; // { i, view, layer, step } — смотрим ошибку на карте
// что показать по ошибке: страна, регион или место из вопроса; нечего — null
function quizTarget(key) {
  if (quizState.mode === 'author') {
    const p = key.place;
    if (!p) return null;
    if (p.lat != null) return { name: p.name, point: [p.lat, p.lng] };
    key = p.countryKey;
  }
  const geom = quizGeom(key);
  if (!geom) return null;
  return { name: quizName(key), geom, bounds: quizBounds(key), small: quizCountryAreaKm2(key) < QUIZ_SMALL_KM2 };
}
function quizLook(i) {
  const t = quizState.targets[i];
  const modal = document.getElementById('quizModal');
  const info = dialogInfo.get(modal);
  quizLooking = { i, view: quizRememberView(), step: info.pushed, opener: info.opener };
  info.pushed = false; // шаг истории окна переходит плашке: «Назад» вернёт к итогам
  modal.style.display = 'none';
  mnavShow('map');
  map.closePopup();
  if (globe.active) globeExit();
  document.body.classList.add('quiz-look');
  const panel = document.getElementById('quizMapPanel');
  panel.innerHTML = `<div class="quiz-q">${escapeHtml(t.name)}</div>
    <div class="quiz-actions"><button type="button" class="save-btn" id="quizLookBack">← К итогам</button><button type="button" class="cancel-edit" id="quizLookClose">Закрыть квиз</button></div>`;
  panel.style.display = 'block';
  document.getElementById('quizLookBack').addEventListener('click', () => quizLookBack());
  document.getElementById('quizLookClose').addEventListener('click', quizLookClose);
  const style = { className: 'quiz-mark', color: '#A6592E', weight: 3, fillColor: '#D2691E', fillOpacity: 0.3, interactive: false };
  const ring = at => L.circleMarker(at, Object.assign({ radius: 18 }, style));
  // крошечную страну на карте не разглядеть — обводим кольцом и не приближаем вплотную
  quizLooking.layer = (t.point ? ring(t.point) : L.featureGroup([L.geoJSON(t.geom, { style }), ...(t.small ? [ring(t.bounds.getCenter())] : [])])).addTo(map);
  const pad = { paddingTopLeft: [30, panel.offsetHeight + 24], paddingBottomRight: [30, 30], animate: false };
  map.invalidateSize();
  if (t.point) map.fitBounds(L.latLngBounds(t.point, t.point), Object.assign({ maxZoom: 7 }, pad));
  else map.fitBounds(t.bounds, Object.assign({ maxZoom: t.small ? 4 : 6 }, pad));
  document.getElementById('quizLookBack').focus({ preventScroll: true });
}
// убрать плашку и подсветку, вернуть прежний вид; что было — возвращает
function quizLookLeave() {
  const look = quizLooking;
  if (!look) return null;
  quizLooking = null;
  map.removeLayer(look.layer);
  map.closePopup();
  document.getElementById('quizMapPanel').style.display = 'none';
  quizRestoreView(look.view);
  document.body.classList.remove('quiz-look');
  return look;
}
// fromBack — системное «Назад» уже сняло шаг истории само
function quizLookBack(fromBack) {
  const look = quizLookLeave();
  if (!look) return;
  if (look.step && !fromBack) historyBackSilently(); // окно добавит свой шаг заново
  const modal = document.getElementById('quizModal');
  modal.style.display = 'flex';
  const b = modal.querySelector(`[data-qmap="${look.i}"]`);
  if (b) b.focus();
  setTimeout(() => (dialogInfo.get(modal).opener = look.opener), 0);
}
function quizLookClose() {
  const look = quizLookLeave();
  if (!look) return;
  if (look.step) historyBackSilently();
  quizState = null;
}

// ---- «Где это?» ----
let quizMarks = null,
  quizPrevView = null,
  quizPrevBasemap = null,
  quizViewBounds = null;
const QUIZ_SMALL_KM2 = 3000;
function quizCountryAreaKm2(k) {
  const g = quizGeom(k);
  if (!g) return 0;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let a = 0;
  polys.forEach(p => {
    const r = p[0];
    let s = 0,
      lat = 0;
    for (let i = 0; i < r.length - 1; i++) {
      s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1];
      lat += r[i][1];
    }
    a += (Math.abs(s) / 2) * 111 * 111 * Math.cos(((lat / Math.max(1, r.length - 1)) * Math.PI) / 180);
  });
  return a;
}
// расстояние от точки до границы страны, км (0 — внутри)
function quizDistanceKm(latlng, k) {
  const g = quizGeom(k);
  if (!g) return Infinity;
  if (pointInGeometry([latlng.lat, latlng.lng], g)) return 0;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const cl = Math.cos((latlng.lat * Math.PI) / 180);
  let best = Infinity;
  polys.forEach(p => {
    const r = p[0];
    for (let i = 0; i < r.length - 1; i++) {
      let dx1 = r[i][0] - latlng.lng,
        dx2 = r[i + 1][0] - latlng.lng;
      if (dx1 > 180) dx1 -= 360;
      if (dx1 < -180) dx1 += 360;
      if (dx2 > 180) dx2 -= 360;
      if (dx2 < -180) dx2 += 360;
      const ax = dx1 * cl,
        ay = r[i][1] - latlng.lat,
        bx = dx2 * cl,
        by = r[i + 1][1] - latlng.lat;
      const dx = bx - ax,
        dy = by - ay,
        L2 = dx * dx + dy * dy;
      const t = L2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy) * 111);
    }
  });
  return best;
}
function quizMapActive() {
  return !!(quizState && isMapMode(quizState.mode) && quizState.active);
}
// допуск: страны — 30 км, маленькие (< 3000 км²) — 150 км; регионы — 20 км,
// маленькие (Москва, Петербург, Ингушетия) — 60 км
function quizTolerance(k) {
  const a = quizCountryAreaKm2(k);
  if (quizIsRegion()) return a < 5000 ? 60 : 20;
  return a < QUIZ_SMALL_KM2 ? 150 : 30;
}
let quizRegionOutline = null;
function quizMapStart() {
  document.getElementById('quizModal').style.display = 'none';
  quizPrevView = quizRememberView();
  mnavShow('map');
  map.closePopup();
  quizPrevBasemap = basemapMode;
  if (quizIsRegion()) {
    // границы регионов — контуром, без заливки и подписей
    quizRegionOutline = L.geoJSON(RU_REGIONS_GEOJSON, {
      style: { className: 'quiz-base', color: '#8C8064', weight: 0.7, opacity: 0.8, fill: false },
      interactive: false
    }).addTo(map);
  }
  if (basemapMode !== 'plain') setBasemap('plain'); // на подложке OSM подписаны названия стран
  document.getElementById('map').classList.add('quiz-clean');
  document.body.classList.add('quiz-map');
  // вид — по набору стран
  let b = null;
  if (quizIsRegion() && quizState.set === 'all')
    b = L.latLngBounds([
      [41, 19],
      [78, 180]
    ]);
  else if (quizState.set !== 'world') {
    quizState.queue.forEach(k => {
      const cb = quizBounds(k);
      if (cb) b = b ? b.extend(cb) : L.latLngBounds(cb.getSouthWest(), cb.getNorthEast());
    });
  }
  quizViewBounds = b && b.isValid() ? b : L.latLngBounds(WORLD_VIEW_BOUNDS);
  quizMarks = L.layerGroup().addTo(map);
  quizMapQuestion();
}
function quizMapQuestion() {
  const q = quizState,
    k = q.queue[q.i];
  q.answered = false;
  quizMarks.clearLayers();
  map.fitBounds(quizViewBounds, { padding: [20, 20] });
  const progress = q.format === 'round' ? `${q.i + 1} из ${q.queue.length}` : `марафон · ${q.i + 1}`;
  document.getElementById('quizMapPanel').innerHTML = `
    <div class="quiz-progress" style="margin:0 0 4px;"><span>${progress /* html-ok: номер вопроса и счёт — числа */}</span><span class="quiz-correct">верно: ${q.correct /* html-ok: номер вопроса и счёт — числа */}</span></div>
    <div class="quiz-q">Где ${quizFlag(k)} ${escapeHtml(quizName(k))}?</div>
    <div class="quiz-hint">Нажмите на карту${!quizIsRegion() && quizTolerance(k) > 30 ? ' · маленькая страна: засчитывается в радиусе 150 км' : quizIsRegion() && quizTolerance(k) > 20 ? ' · маленький регион: засчитывается в радиусе 60 км' : ''}</div>
    <div class="quiz-feedback" id="quizMapFeedback"></div>
    <div class="quiz-actions">
      <button class="cancel-edit" id="quizMapSkip">Не знаю</button>
      <button class="cancel-edit" id="quizMapExit">Выйти</button>
    </div>`;
  document.getElementById('quizMapPanel').style.display = 'block';
  document.getElementById('quizMapSkip').addEventListener('click', () => quizMapAnswer(null));
  document.getElementById('quizMapExit').addEventListener('click', () => {
    quizMapStop();
    quizState = null;
    toast('Квиз прерван');
  });
}
function quizMapAnswer(latlng) {
  const q = quizState;
  if (!q || q.answered) return;
  q.answered = true;
  const k = q.queue[q.i];
  const tol = quizTolerance(k);
  const dist = latlng ? quizDistanceKm(latlng, k) : Infinity;
  const ok = dist <= tol;
  let hitName = null;
  if (latlng && quizIsRegion()) {
    const r = regionAt(latlng.lat, latlng.lng);
    const c = r ? null : findCountryFeature(latlng);
    hitName = r ? r.name : c ? COUNTRY_RU[c.properties.name] || c.properties.name : 'море';
  } else if (latlng) {
    const hit = findCountryFeature(latlng);
    hitName = hit ? COUNTRY_RU[hit.properties.name] || hit.properties.name : 'море';
  }
  if (ok) q.correct++;
  else q.mistakes.push({ key: k, chosen: hitName || 'пропуск' });
  quizShowScore();
  quizCount(ok);
  const geom = quizGeom(k);
  if (geom)
    L.geoJSON(geom, { style: { className: 'quiz-mark', color: '#A6592E', weight: 2, fillColor: '#D2691E', fillOpacity: 0.45 }, interactive: false }).addTo(
      quizMarks
    );
  if (latlng)
    L.circleMarker(latlng, {
      className: 'quiz-mark',
      radius: 6,
      color: ok ? '#3F5240' : '#9C3B2E',
      weight: 2,
      fillColor: '#fff',
      fillOpacity: 1,
      interactive: false
    }).addTo(quizMarks);
  const cb = quizBounds(k);
  if (cb) {
    const view = latlng && !ok ? cb.extend(latlng) : cb;
    map.flyToBounds(view, { padding: [60, 60], maxZoom: 6, duration: 0.6 });
  }
  const trip = quizTravelNote(k);
  const kmText = d => (d >= 1000 ? `${(d / 1000).toFixed(1).replace('.', ',')} тыс. км` : `${Math.round(d)} км`);
  document.getElementById('quizMapFeedback').innerHTML =
    (ok ? `<b>✓ Верно</b>` : latlng ? `<b>✗ Мимо</b> · это ${escapeHtml(hitName)}, до цели ${kmText(dist)}` : `<b>Вот где</b>`) +
    (trip ? `<br><span class="quiz-trip">${escapeHtml(trip)}</span>` : '');
  const last = q.i + 1 >= q.queue.length || (q.format === 'marathon' && !ok);
  const acts = document.querySelector('#quizMapPanel .quiz-actions');
  acts.innerHTML = `<button class="save-btn" id="quizMapNext">${last ? 'Итог →' : 'Дальше →'}</button><button class="cancel-edit" id="quizMapExit2">Выйти</button>`;
  document.getElementById('quizMapNext').addEventListener('click', () => quizNext(ok));
  document.getElementById('quizMapExit2').addEventListener('click', () => {
    quizMapStop();
    quizState = null;
  });
}
function quizMapStop() {
  document.getElementById('quizMapPanel').style.display = 'none';
  document.getElementById('map').classList.remove('quiz-clean');
  document.body.classList.remove('quiz-map');
  scheduleMapLabels();
  if (quizMarks) {
    map.removeLayer(quizMarks);
    quizMarks = null;
  }
  if (quizRegionOutline) {
    map.removeLayer(quizRegionOutline);
    quizRegionOutline = null;
  }
  if (quizPrevBasemap && quizPrevBasemap !== basemapMode) setBasemap(quizPrevBasemap);
  quizPrevBasemap = null;
  // вид и глобус — как до игры (v3.55)
  if (quizPrevView) quizRestoreView(quizPrevView);
  quizPrevView = null;
  if (quizState) quizState.active = false;
}

document.getElementById('openQuizBtn').addEventListener('click', openQuiz);
document.getElementById('closeQuizModal').addEventListener('click', closeQuiz);
document.getElementById('quizModal').addEventListener('click', e => {
  if (e.target.id === 'quizModal') closeQuiz();
});
document.addEventListener('keydown', e => {
  if (!quizState) return;
  if (quizLooking) {
    if (e.key === 'Escape' && !openModalIds().length) {
      e.stopImmediatePropagation(); // иначе общий Esc тут же закрыл бы вернувшиеся итоги
      quizLookBack();
    }
    return;
  }
  const inModal = document.getElementById('quizModal').style.display !== 'none';
  if (e.key === 'Escape') {
    if (quizMapActive()) {
      quizMapStop();
      quizState = null;
    }
    return;
  }
  if (!inModal || isMapMode(quizState.mode)) return;
  if (!quizState.answered && /^[1-4]$/.test(e.key)) {
    e.preventDefault();
    quizAnswer(+e.key - 1);
  }
});
