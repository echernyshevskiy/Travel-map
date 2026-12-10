function purposeLabel(key) {
  const p = PURPOSES.find(p => p.key === key);
  return p ? p.ru : '—';
}
function companyLabel(key) {
  const p = COMPANIES.find(p => p.key === key);
  return p ? p.ru : null;
}
// В карточке места и в строке списка компания читается как часть фразы (v3.35): одинокое
// «Друзья» ничего не говорило — «с друзьями», «один». В таблице и выгрузке подписи прежние.
const COMPANY_PHRASE = { alone: 'в одиночку', couple: 'с парой', friends: 'с друзьями', parents: 'с родителями' };
function companyPhrase(key) {
  return COMPANY_PHRASE[key] || companyLabel(key);
}
// сообщество — название из данных (своё) или прежнее название старого ключа;
// это пользовательский текст: в разметку — только через escapeHtml
function communityLabel(key) {
  return communityName(key);
}
// то же, уже экранированное, — для разметки (null, если сообщества нет)
function communityHtml(key) {
  const name = communityName(key);
  return name ? escapeHtml(name) : null;
}
// Варианты сообществ для формы и фильтра (v3.22) — из записей, а не вшитым
// списком. Пересчитываются только при новой версии данных (dataVersion растёт
// в rebuildAll) или другом массиве записей — не на каждое открытие формы.
let communityOptsCache = null;
function communityOpts() {
  const c = communityOptsCache;
  if (c && c.v === dataVersion && c.list === allEntries && c.n === allEntries.length) return c.opts;
  const opts = communityOptions(allEntries);
  communityOptsCache = { v: dataVersion, list: allEntries, n: allEntries.length, opts };
  return opts;
}
function seasonLabel(key) {
  const p = SEASONS.find(p => p.key === key);
  return p ? p.ru : null;
}
function monthLabel(key) {
  const m = MONTHS.find(m => m.key === key);
  return m ? m.short : null;
}
// «когда» записи: точные даты, если указаны, иначе месяц и год
function whenLabel(e) {
  if (!e) return '';
  return formatDateRange(e.dateFrom, e.dateTo) || [monthLabel(e.month), e.year].filter(Boolean).join(' ');
}
function seasonForMonth(month) {
  // Северное полушарие — самая частая ситуация для этой карты; если поездка
  // была в южном полушарии, сезон можно переопределить вручную после подстановки
  if ([12, 1, 2].includes(month)) return 'winter';
  if ([3, 4, 5].includes(month)) return 'spring';
  if ([6, 7, 8].includes(month)) return 'summer';
  if ([9, 10, 11].includes(month)) return 'autumn';
  return null;
}
function activityLabel(key) {
  const p = ACTIVITIES.find(p => p.key === key);
  return p ? p.ru : null;
}

function buildSparkline(profile) {
  if (!profile || profile.length < 2) return '';
  const min = minOf(profile),
    max = maxOf(profile);
  const range = max - min || 1;
  const w = 150,
    h = 34;
  const pts = profile
    .map((e, i) => {
      const x = (i / (profile.length - 1)) * w;
      const y = h - ((e - min) / range) * (h - 2) - 1;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return `<svg width="${w}" height="${h}" style="margin-top:6px;display:block;"><polyline points="${pts}" fill="none" stroke="#3F5240" stroke-width="1.5"/></svg>`;
}

function routeStatsLine(entry) {
  const parts = [];
  if (entry.elevationGain !== null && entry.elevationGain !== undefined) parts.push(`+${Math.round(entry.elevationGain)} м набора`);
  if (entry.maxElevation !== null && entry.maxElevation !== undefined) parts.push(`макс. ${Math.round(entry.maxElevation)} м`);
  if (entry.durationMin !== null && entry.durationMin !== undefined) parts.push(formatDuration(entry.durationMin));
  return parts.join(' · ');
}

function shortLinkLabel(url) {
  try {
    // через safeUrl — иначе адрес без схемы («disk.yandex.ru/i/…») не парсится
    // как URL и подпись вырождалась в обезличенное «ссылка»
    const host = new URL(safeUrl(url)).hostname.replace(/^www\./, '');
    return host;
  } catch (err) {
    return 'ссылка';
  }
}

function buildPopup(entry) {
  const heart = entry.type === 'city' && entry.favorite ? '❤ ' : '';
  const wishTag = entry.status === 'wishlist' ? ' <span style="color:var(--amber);font-style:italic;">· план</span>' : '';
  const flag = entry.type === 'country' ? countryFlag(entry.countryKey) : entry.type === 'city' ? countryFlag(entry.countryKey) : '';
  const flagPrefix = flag ? `${flag} ` : '';
  // только заполненное, без «дек 2012 · —» на месте пустой цели (v3.27, как в списке)
  // у друзей цель — с подписью, в метках ниже (v3.43): одно «Туризм» ничего не говорило
  const when = metaLine([escapeHtml(whenLabel(entry)), READ_ONLY ? null : purposeLabel(entry.purpose)]);
  let html = `<div class="epop">
    <b>${flagPrefix}${heart}${escapeHtml(entry.name)}</b>${wishTag}${when ? `<br><span class="u-dim">${when /* html-ok: части экранированы или наши подписи */}</span>` : ''}`;
  if (entry.type === 'city' && entry.countryKey && flag)
    html += `<br><span class="u-dim">${flag} ${escapeHtml(COUNTRY_RU[entry.countryKey] || entry.countryKey)}</span>`;
  if (entry.type === 'country') html += buildCountryInfoHtml(entry.countryKey) + buildCountryTravelHtml(entry.countryKey);
  // Поездка — кнопка, как в карточке страны: раньше название выглядело ссылкой,
  // но не нажималось (v3.15)
  // У друзей поездка — главная кнопка карточки (v3.36, ниже), здесь её нет
  if (entry.trip && !READ_ONLY)
    html += `<br><button type="button" class="epop-trip" data-popup-act="trip" data-trip="${escapeAttr(entry.trip)}" title="Открыть поездку">${escapeHtml(entry.trip)}</button>`;
  // У друзей метки с подписями (v3.36): «лето · с друзьями» без пояснений ничего не говорило
  const tag = (label, value) => (value ? (READ_ONLY ? `${label}: ${value}` : value) : null);
  const low = v => (v ? v.charAt(0).toLowerCase() + v.slice(1) : v);
  const extras = [
    READ_ONLY ? tag('Цель', low(purposeLabel(entry.purpose))) : null,
    tag('Сезон', low(seasonLabel(entry.season))),
    tag('Компания', companyPhrase(entry.company)),
    tag('Сообщество', communityHtml(entry.community)),
    entry.type === 'route' ? tag('Вид', low(activityLabel(entry.activity))) : null
  ].filter(Boolean);
  if (extras.length) html += `<br><span class="u-dim">${extras.join(' · ') /* html-ok: подписи свои, сообщество экранировано */}</span>`;
  if (isFlight(entry)) {
    const codes = (entry.airports || []).map(escapeHtml).join(' → ');
    html += `<br>✈ ${codes ? codes + ' · ' : ''}${Math.round(entry.distanceKm).toLocaleString('ru-RU')} км${entry.flightNo ? ` · рейс ${escapeHtml(entry.flightNo)}` : ''}`;
  } else if (entry.type === 'route') {
    html += `<br>${formatKm(entry.distanceKm)}${entry.isEstimated ? ' <span style="color:var(--text-dim);font-style:italic;">(по прямой)</span>' : ''}`;
    const statsLine = routeStatsLine(entry);
    if (statsLine) html += `<br><span class="u-dim">${statsLine}</span>`;
    if (entry.waypointNames && entry.waypointNames.length)
      html += `<br><span class="u-dim">через: ${entry.waypointNames.map(n => escapeHtml(cleanPlaceName(n))).join(' → ')}</span>`;
    html += buildSparkline(entry.profile);
  }
  // Заметка в карточке — первые строки: целиком её видно в поездке и в дневнике.
  // Длинная (тысячи знаков) делала карточку выше карты — карта сдвигалась под
  // неё, и карточка тут же закрывалась, не успев показаться.
  if (entry.notes) html += `<span class="popup-note">${escapeHtml(entry.notes)}</span>`;
  const photos = (entry.photos || []).filter(Boolean);
  // Первая ссылка, ведущая прямо на изображение, показывается миниатюрой.
  // Раньше картинка появлялась только вместе со ссылкой на Instagram — без неё
  // фотография оставалась просто ссылкой, хотя показать её было можно.
  const cover = photos.find(u => !photoLinkProblem(u));
  const albums = photos.filter(u => photoLinkProblem(u));
  // У фото размер задан заранее (width/height и высота в стилях): иначе карта
  // подстраивалась под карточку без фото, а после загрузки карточка вырастала
  // вверх — под кнопки карты и за край экрана (v3.15)
  if (cover && !entry.instagramUrl) {
    html += `<a class="popup-photo" href="${escapeAttr(safeUrl(cover))}" target="_blank" rel="noopener">
      <img src="${escapeAttr(safeUrl(cover))}" alt="" width="240" height="140" loading="lazy" data-photo>
    </a>`;
  }
  if (albums.length) {
    html += `<br>${albums.map(u => `<a href="${escapeAttr(safeUrl(u))}" target="_blank" rel="noopener" class="link-with-ico">${listIcon('album') /* html-ok: свой значок */}${escapeHtml(shortLinkLabel(u))}</a>`).join(' · ')}`;
  }
  if (photos.length > 1 && cover) {
    html += `<div style="font-family:var(--font-figures);font-size:var(--fs-1);color:var(--text-dim);margin-top:3px;">фото: ${photos.length}</div>`;
  }
  if (entry.instagramUrl) {
    if (cover) {
      html += `<a class="ig-card" href="${escapeAttr(safeUrl(entry.instagramUrl))}" target="_blank" rel="noopener">
        <img src="${escapeAttr(safeUrl(cover))}" alt="" width="240" height="130" loading="lazy" data-photo>
        <span class="ig-caption">${listIcon('insta') /* html-ok: свой значок */}Открыть в Instagram →</span>
      </a>`;
    } else {
      html += `<a class="ig-badge" href="${escapeAttr(safeUrl(entry.instagramUrl))}" target="_blank" rel="noopener">${listIcon('insta') /* html-ok: свой значок */}Пост в Instagram →</a>`;
    }
  }
  if (entry.mapLinkUrl)
    html += `<a class="ig-badge" href="${escapeAttr(safeUrl(entry.mapLinkUrl))}" target="_blank" rel="noopener">${listIcon('map') /* html-ok: свой значок */}Место на карте →</a>`;
  if (entry.docLinkUrl)
    html += `<a class="ig-badge" href="${escapeAttr(safeUrl(entry.docLinkUrl))}" target="_blank" rel="noopener">${listIcon('doc') /* html-ok: свой значок */}Документ →</a>`;
  if (entry.type === 'route') {
    html += `<button type="button" class="popup-tour-btn" data-tour-entry="${escapeAttr(entry.id)}">${uiIcon('globe')} Облёт на глобусе${entry.trip ? ' · вся поездка' : ''}</button>`;
  }
  // Действия (v3.15): главное — «Править», рядом — «В списке»; удаление —
  // тихая ссылка сургучными чернилами (оно и так отменяемо). Раньше единственной
  // залитой кнопкой во всю ширину было как раз «Удалить отметку».
  const id = escapeAttr(entry.id);
  html += `<div class="epop-actions">`;
  if (!READ_ONLY) html += `<button type="button" class="epop-btn epop-primary" data-popup-act="edit" data-id="${id}">Править</button>`;
  else if (entry.trip)
    html += `<button type="button" class="epop-btn epop-primary epop-trip-main" data-popup-act="trip" data-trip="${escapeAttr(entry.trip)}" title="Открыть поездку">${tripHasOwnPrefix(entry.trip) ? '' : 'Поездка: '}${escapeHtml(entry.trip)}</button>`;
  html += `<button type="button" class="epop-btn popup-inlist-btn" data-popup-act="inlist" data-id="${id}">≡ В списке</button>`;
  html += `</div>`;
  if (!READ_ONLY && entry.status === 'wishlist') {
    html += `<button type="button" class="epop-btn epop-wide" data-popup-act="upgrade" data-id="${id}">✓ Отметить как посещённое</button>`;
  }
  if (!READ_ONLY) {
    html += `<button type="button" class="epop-delete" data-popup-act="delete" data-id="${id}">Удалить отметку</button>`;
  }
  html += `</div>`;
  return html;
}

// Обычная ссылка Google Drive ведёт на страницу просмотра, а не на сам файл,
// поэтому в <img> она не отображается. Вытаскиваем идентификатор файла и
// собираем прямой адрес. Форму uc?export=view намеренно не используем — она
// упирается в 403 и лимиты запросов.
function normalizePhotoUrl(raw) {
  const url = safeUrl(raw);
  if (!url) return '';
  const m =
    url.match(/drive\.google\.com\/file\/d\/([-\w]{10,})/) ||
    url.match(/drive\.google\.com\/open\?id=([-\w]{10,})/) ||
    url.match(/drive\.google\.com\/uc\?(?:[^#]*&)?id=([-\w]{10,})/);
  if (m) return 'https://lh3.googleusercontent.com/d/' + m[1];
  // GitHub: ссылка вида /blob/ ведёт на страницу просмотра, а не на файл.
  // Тот же случай, что с Google Drive — переписываем на прямой адрес.
  const gh = url.match(/^https?:\/\/github\.com\/([^\/]+)\/([^\/]+)\/blob\/([^\/]+)\/(.+)$/i);
  if (gh) return `https://raw.githubusercontent.com/${gh[1]}/${gh[2]}/${gh[3]}/${gh[4].split('?')[0]}`;
  return url;
}

// ссылки, которые заведомо ведут на страницу или альбом, а не на файл картинки
const NON_IMAGE_HOST_PATTERNS = [
  { re: /(^|\/\/)(disk\.yandex\.[a-z]+|yadi\.sk)\//i, ru: 'Яндекс.Диск — публичная ссылка ведёт на страницу, не на файл' },
  { re: /instagram\.com\//i, ru: 'Instagram — ссылка на пост, не на изображение' },
  { re: /(^|\/\/)(m\.)?vk\.(com|ru)\//i, ru: 'ВКонтакте — ссылка на альбом или пост, не на изображение' },
  { re: /photos\.app\.goo\.gl|photos\.google\.com/i, ru: 'Google Фото — ссылка на альбом' },
  { re: /drive\.google\.com\/drive\/folders/i, ru: 'Google Drive — ссылка на папку' },
  { re: /drive\.google\.com/i, ru: 'Google Drive — ссылка не на файл изображения' },
  { re: /^https?:\/\/github\.com\/.+\/blob\//i, ru: 'GitHub — ссылка на страницу, нужна прямая на файл (raw)' },
  { re: /dropbox\.com\/(s|scl)\//i, ru: 'Dropbox — нужен параметр raw=1' }
];
function photoLinkProblem(raw) {
  const url = safeUrl(raw);
  if (!url) return null;
  const hit = NON_IMAGE_HOST_PATTERNS.find(p => p.re.test(url));
  return hit ? hit.ru : null;
}

// картинка не загрузилась — показываем понятную заглушку вместо пустого места
function photoFailed(img) {
  if (!img || img.dataset.failed) return;
  img.dataset.failed = '1';
  const ph = document.createElement('div');
  ph.className = 'img-failed';
  ph.title = img.getAttribute('src') || '';
  ph.textContent = 'фото не открывается';
  if (img.parentNode) img.parentNode.replaceChild(ph, img);
}
// Фото в карточках помечены data-photo. Событие error не всплывает, поэтому
// слушаем его на перехвате. Если картинка сломалась, пока разметка ещё не была
// в документе (собрана заранее и вставлена позже), её подберёт наблюдатель.
document.addEventListener(
  'error',
  e => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && t.hasAttribute('data-photo')) photoFailed(t);
  },
  true
);
new MutationObserver(records => {
  for (const r of records)
    for (const n of r.addedNodes) {
      if (n.nodeType !== 1) continue;
      const imgs = n.tagName === 'IMG' ? [n] : n.querySelectorAll ? n.querySelectorAll('img[data-photo]') : [];
      for (const img of imgs) if (img.hasAttribute('data-photo') && img.complete && !img.naturalWidth && img.getAttribute('src')) photoFailed(img);
    }
}).observe(document.body, { childList: true, subtree: true });

// ---------- карточка на карте не уходит под кнопки и за край (v3.15) ----------
// Кнопки карты, роза ветров, сводка, легенда и лента лет лежат слоем выше
// карточек. Раньше Leaflet отодвигал карточку только от края карты — и она
// оказывалась под кнопками: крестик ложился прямо на «Обычная», и нажатие
// переключало подложку. Теперь при открытии считаем, что из этого лежит над
// карточкой по горизонтали, и держим её между ними; если места мало — сама
// карточка становится ниже и прокручивается, а верх с крестиком остаётся виден.
const POPUP_GAP = 8;
const POPUP_OVERLAYS = [
  'header',
  '#mnavBar',
  '.map-controls > *',
  '.leaflet-control',
  '.compass-rose',
  '.collection-chip',
  '.map-glance',
  '.map-welcome',
  '.legend',
  '.timeline-bar',
  '.service-status'
].join(',');

// Сколько места сверху и снизу карты заняли плашки, перекрывающие полосу
// [x0, x1] (координаты — от левого края области). Область — карта или глобус.
function popupSafeInsets(area, x0, x1) {
  const mr = area.getBoundingClientRect();
  let top = POPUP_GAP,
    bottom = POPUP_GAP;
  document.querySelectorAll(POPUP_OVERLAYS).forEach(el => {
    if (!el.getClientRects().length) return; // скрыта
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (r.right - mr.left <= x0 || r.left - mr.left >= x1) return; // не над карточкой
    if (r.bottom <= mr.top || r.top >= mr.bottom) return; // не над картой
    if ((r.top + r.bottom) / 2 < mr.top + mr.height / 2) top = Math.max(top, r.bottom - mr.top + POPUP_GAP);
    else bottom = Math.max(bottom, mr.bottom - r.top + POPUP_GAP);
  });
  return { top, bottom };
}

(function patchPopups() {
  const P = L.Popup.prototype;
  const initLayout = P._initLayout;
  // крестик — по-русски (у Leaflet «Close popup»)
  P._initLayout = function () {
    initLayout.call(this);
    if (this._closeButton) {
      this._closeButton.setAttribute('aria-label', 'Закрыть карточку');
      this._closeButton.title = 'Закрыть';
    }
  };
  // тот же расчёт, что у Leaflet 1.9 (Popup._adjustPan), но отступы сверху и
  // снизу — от плашек над картой, а не постоянные
  P._adjustPan = function () {
    if (!this.options.autoPan) return;
    const m = this._map;
    if (m._panAnim) m._panAnim.stop();
    if (this._autopanning) {
      this._autopanning = false;
      return;
    }
    const container = this._container,
      content = this._contentNode;
    const marginBottom = () => parseInt(L.DomUtil.getStyle(container, 'marginBottom'), 10) || 0;
    const size = m.getSize(),
      width = this._containerWidth;
    const padding = L.point(this.options.autoPanPadding),
      padTL = L.point(this.options.autoPanPaddingTopLeft || padding),
      padBR = L.point(this.options.autoPanPaddingBottomRight || padding);
    const layerPos = () =>
      L.point(this._containerLeft, -(container.offsetHeight + marginBottom()) - this._containerBottom)._add(L.DomUtil.getPosition(container));
    let pos = m.layerPointToContainerPoint(layerPos());
    let dx = 0,
      dy = 0;
    if (pos.x + width + padBR.x > size.x) dx = pos.x + width - size.x + padBR.x;
    if (pos.x - dx - padTL.x < 0) dx = pos.x - padTL.x;
    const safe = popupSafeInsets(m.getContainer(), pos.x - dx, pos.x - dx + width);
    const top = Math.max(padTL.y, safe.top),
      bottom = Math.max(padBR.y, safe.bottom);
    // карточка не выше свободного места между плашками
    if (content) {
      content.style.maxHeight = '';
      const chrome = container.offsetHeight + marginBottom() - content.offsetHeight;
      const room = Math.floor(size.y - top - bottom - chrome);
      if (room > 0) content.style.maxHeight = `min(66dvh, ${Math.max(120, room)}px)`;
      pos = m.layerPointToContainerPoint(layerPos());
    }
    const height = container.offsetHeight + marginBottom();
    if (pos.y + height + bottom > size.y) dy = pos.y + height - size.y + bottom;
    if (pos.y - dy - top < 0) dy = pos.y - top; // верх с крестиком важнее низа
    if (dx || dy) {
      if (this.options.keepInView) this._autopanning = true;
      m.fire('autopanstart').panBy([dx, dy]);
    }
  };
})();

// Фокус после карточки (v3.18): карточку закрыли крестиком или Esc — фокус
// возвращается туда, откуда её открыли (строка списка, точка на карте), а если
// того уже не видно (на телефоне список спрятался) — на саму точку карточки.
(function popupFocusReturn() {
  let opener = null;
  map.on('popupopen', e => {
    const a = document.activeElement;
    const box = e.popup.getElement();
    opener = a && a !== document.body && !(box && box.contains(a)) && a !== map.getContainer() ? a : null;
  });
  map.on('popupclose', e => {
    const was = opener;
    opener = null;
    const box = e.popup.getElement();
    const a = document.activeElement;
    // фокус ушёл сам (нажали другое место, открыли другую вкладку) — не трогаем
    if (a && a !== document.body && !(box && box.contains(a))) return;
    const src = e.popup._source;
    const icon = src && src._icon;
    const target = [was, icon].find(el => el && el.isConnected && el.getClientRects().length);
    if (target) target.focus({ preventScroll: true });
  });
})();
