// ---------- init ----------
// «Показать всё» у друзей (v3.55): на компьютере — в меню «Итоги», на телефоне — в «Ещё».
// «Бег» переезжает к свёрнутым пунктам, чтобы кнопка была одна. Открыто, пока открыта страница
const FRIEND_MORE_IDS = ['openCompareBtn', 'openCalendarBtn', 'openMilestonesBtn', 'openCollectionsBtn', 'openTravelerBtn', 'openRunningBtn', 'openDiaryBtn'];
function setupFriendMore() {
  const menu = document.getElementById('summaryMenu');
  const first = document.getElementById(FRIEND_MORE_IDS[0]);
  if (!menu || !first) return;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'friendMoreBtn';
  toggle.className = 'header-menu-item friend-more-btn';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.textContent = 'Показать всё';
  menu.insertBefore(toggle, first);
  FRIEND_MORE_IDS.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('friend-extra');
    menu.appendChild(el);
  });
  toggle.addEventListener('click', e => {
    e.stopPropagation(); // выпадающее меню не закрывается
    const open = document.body.classList.toggle('friend-more-open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Свернуть' : 'Показать всё';
  });
}

// в read-only сборке эти элементы всегда скрыты — редактирование недоступно
// в принципе, поэтому даже форма добавления/импорт/массовые действия не нужны
function applyReadOnlyUI() {
  if (!READ_ONLY) return;
  const addSection = document.getElementById('addEntrySection');
  if (addSection) addSection.style.display = 'none';
  const importBtn = document.getElementById('importBtn');
  if (importBtn) importBtn.style.display = 'none';
  const diagnosticsBtn = document.getElementById('openDiagnosticsBtn');
  if (diagnosticsBtn) diagnosticsBtn.style.display = 'none'; // «нажал — исправил» не имеет смысла, когда редактирование заблокировано
  const photoBtn = document.getElementById('openPhotoImportBtn');
  if (photoBtn) photoBtn.style.display = 'none'; // импорт существует только чтобы создавать записи
  // заметки в версию для друзей не попадают — дневник там был бы пустым
  // журнал правок ведётся в браузере автора — у друзей он всегда пустой
  const changelogBtn = document.getElementById('openChangelogBtn');
  if (changelogBtn) changelogBtn.style.display = 'none';
  // меню «Ещё» у зрителя (v3.55, решение владельца): сразу — рассказ о поездках, остальное
  // под «Показать всё»; таблицы отметок и картинки для сторис о чужих поездках нет.
  // Без таблицы группа и меню «Данные» пусты — убираются
  document.body.classList.add('friends-view');
  ['dataMenuWrap', 'moreGroupData', 'openTableBtn', 'exportSnapshotBtn'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.remove();
  });
  setupFriendMore();
  const diaryBtn = document.getElementById('openDiaryBtn');
  if (diaryBtn && !BAKED_ENTRIES.some(e => e.notes && !e.hidden)) diaryBtn.style.display = 'none';
  const bulkBar = document.getElementById('bulkBar');
  if (bulkBar) bulkBar.style.setProperty('display', 'none', 'important');
  const selectAllTh = document.getElementById('selectAllCheckbox');
  if (selectAllTh) selectAllTh.style.display = 'none';
  // «Настройки» у зрителя не нужны (v3.27, решение владельца): синхронизации и дома
  // у друзей нет и раньше, а «Резервная копия» отдавала все данные карты файлами
  // (JSON, таблицы, GPX/KML). «Карта без сети» — тоже автора: скачать заранее
  // подробную подложку района, где он сам будет без интернета; зрителю, который
  // заглядывает в чужую карту, она ни к чему, а места в браузере берёт до 50 МБ.
  // Без этих разделов нет и «Настроек» в «Ещё» (вместе с подписью «есть что
  // проверить»), и вкладки «Настройки» на компьютере.
  ['backupSection', 'offlineMapSection', 'moreDataToggle'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.remove();
  });
  const dataTab = document.getElementById('stab-data');
  if (dataTab) dataTab.hidden = true;
  // вкладки панели уже выбраны (44a-side-tabs.js) — до того, как «Настройки» скрыты; если выбрана она, переходим на «Список» (v3.38)
  if (typeof sideTabCurrent === 'function' && sideTabCurrent() && !sideTabIds().includes(sideTabCurrent())) sideTabShow('list', { remember: false });
  const h1 = document.querySelector('header h1');
  if (h1) {
    // имя автора (v3.33): «Карта путешествий · Имя»; на телефоне имя — строкой под
    // названием (стили .has-author), поэтому название собрано в свой блок
    if (FRIENDS_AUTHOR) {
      const title = document.createElement('span');
      title.className = 'ro-title';
      title.append(...h1.childNodes);
      h1.append(title);
      h1.classList.add('has-author');
      h1.insertAdjacentHTML('beforeend', `<span class="ro-author"><span class="ro-author-sep"> · </span>${escapeHtml(FRIENDS_AUTHOR)}</span>`);
    } else h1.innerHTML = 'Карта <span>друга</span>'; // чья карта, а не как называется приложение (v3.41)
    h1.insertAdjacentHTML('beforeend', ' <span class="ro-badge">Только просмотр</span>');
  }
  const legendVersion = document.getElementById('legendVersion');
  if (legendVersion) {
    legendVersion.textContent += '-RO'; // техническая пометка сборки, не подпись
    const d = BAKED_SAVED_AT ? new Date(BAKED_SAVED_AT) : null;
    if (d && !isNaN(d)) legendVersion.textContent += ' · данные от ' + d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  // легенда — для зрителя: «хочу посетить» и «дом» здесь чужие (v3.20)
  const planText = document.getElementById('legendPlanText');
  if (planText) planText.textContent = 'В планах друга — штрих без заливки';
  const homeText = document.getElementById('legendHomeText');
  if (homeText) homeText.textContent = 'Дом друга — синяя заливка';
  const seasonNote = document.getElementById('seasonTitleNote');
  if (seasonNote) seasonNote.textContent = '— в скольких годах друг ездил в этом месяце';
  // поиск у друзей — только по записям карты, и поле не обещает большего (v3.51)
  const search = document.getElementById('globalSearch');
  if (search) {
    search.placeholder = 'Найти место на карте…';
    search.setAttribute('aria-label', 'Поиск по записям карты');
  }
  if (!/только просмотр/i.test(document.title)) document.title += ' · только просмотр';
}

// Боковая панель выросла до двух десятков блоков, а на мобильном видно меньше
// половины экрана. Каждый заголовок теперь сворачивает свой блок, состояние
// запоминается между сессиями.
const COLLAPSE_KEY = uiKey('travel-map-collapsed');
(function makeSectionsCollapsible() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '{}');
  } catch (e) {
    saved = {};
  }
  sidebar.querySelectorAll('.section').forEach(sec => {
    const titles = Array.from(sec.children).filter(el => el.classList && el.classList.contains('section-title'));
    titles.forEach(title => {
      const body = document.createElement('div');
      body.className = 'section-body';
      let node = title.nextSibling;
      while (node && !(node.nodeType === 1 && node.classList && node.classList.contains('section-title'))) {
        const next = node.nextSibling;
        body.appendChild(node);
        node = next;
      }
      title.insertAdjacentElement('afterend', body);
      title.classList.add('collapsible');
      // ключ — сам заголовок, без приписки выбранного в фильтре («· Май»); у заголовка,
      // который меняется на ходу («Страны / Города по годам», v3.34), — постоянный data-key
      const key =
        title.dataset.key ||
        [...title.childNodes]
          .filter(n => !(n.classList && n.classList.contains('filter-picked')))
          .map(n => n.textContent)
          .join('')
          .trim()
          .slice(0, 40);
      // Фильтры (v3.11): пока человек сам не раскрыл группу, открыт только год —
      // остальные свёрнуты, выбранное в них видно в заголовке. «Показывать» —
      // слои карты, а не фильтр, и остаётся открытым.
      const filterDefault = sec.dataset.mtab === 'filters' && !sec.querySelector('#yearChips, [data-layer]');
      if (!(key in saved) && filterDefault) saved[key] = true;
      const apply = collapsed => {
        body.style.display = collapsed ? 'none' : '';
        title.classList.toggle('collapsed', collapsed);
        title.setAttribute('aria-expanded', String(!collapsed));
      };
      apply(!!saved[key]);
      title.setAttribute('role', 'button');
      title.setAttribute('tabindex', '0');
      const toggle = () => {
        const collapsed = body.style.display !== 'none';
        apply(collapsed);
        saved[key] = collapsed;
        prefSet(COLLAPSE_KEY, JSON.stringify(saved));
      };
      title.addEventListener('click', toggle);
      title.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      });
    });
  });
})();

// Навигация по статистике: на телефоне вкладка длинная, поэтому сверху —
// липкая строка с разделами. Нажатие раскрывает раздел (если свёрнут) и
// прокручивает к нему; подсвечивается раздел, который сейчас на экране.
// «Свернуть всё / Развернуть всё» — состояние запоминается как и раньше.
// С v3.21 «Свернуть всё» — отдельной строкой под навигацией, а не последней
// «вкладкой» в ней; у края ленты — затухание со стрелкой, пока есть что листать.
const STATS_NAV = [
  ['Статистика (с учётом фильтров)', 'Сводка'],
  ['По годам', 'По годам'], // «Страны / Города по годам» (v3.34) — по data-key заголовка
  ['Сезонность', 'Сезоны'],
  ['По частям света', 'Части света'],
  ['Топ-5 стран', 'Страны'],
  ['Топ-5 городов', 'Города'],
  ['Топ-5 регионов', 'Регионы'],
  ['Моря и океаны', 'Моря']
];
(function statsNav() {
  const sec = document.getElementById('mnavStatsSection');
  if (!sec) return;
  const titles = [...sec.querySelectorAll(':scope > .section-title')];
  const items = STATS_NAV.map(([start, label]) => ({
    label,
    title: titles.find(t => t.dataset.key === start || t.textContent.trim().startsWith(start))
  })).filter(x => x.title);
  if (items.length < 3) return;
  const nav = document.createElement('nav');
  nav.className = 'stats-nav';
  nav.setAttribute('aria-label', 'Разделы статистики');
  nav.innerHTML = items.map((x, i) => `<button type="button" data-sn="${i}">${escapeHtml(x.label)}</button>`).join('');
  const tools = document.createElement('div');
  tools.className = 'stats-tools';
  tools.innerHTML = '<button type="button" class="sn-all" data-sn-all>Свернуть всё</button>';
  const allBtn = tools.firstChild;
  sec.prepend(tools);
  sec.prepend(nav);
  // намёк, что лента листается: затухание у края, пока не долистали до конца
  const edges = () => {
    const max = nav.scrollWidth - nav.clientWidth;
    nav.classList.toggle('more-right', max > 2 && nav.scrollLeft < max - 2);
    nav.classList.toggle('more-left', max > 2 && nav.scrollLeft > 2);
  };
  nav.addEventListener('scroll', edges, { passive: true });
  window.addEventListener('resize', edges);
  // вкладка стала видимой (ширина была 0) — пересчитать
  if (typeof ResizeObserver === 'function') new ResizeObserver(edges).observe(nav);
  const scroller = () => {
    const sb = document.getElementById('sidebar');
    return sb && sb.scrollHeight > sb.clientHeight ? sb : document.scrollingElement;
  };
  // на телефоне над строкой липнут шапка листа и переключатель «Записи / Статистика»,
  // на компьютере — шапка панели с поиском и вкладками
  const stickTop = () => {
    let top = 0;
    for (const id of ['listSwitch', 'sideHead']) {
      const el = document.getElementById(id),
        cs = el && getComputedStyle(el);
      if (cs && cs.position === 'sticky' && cs.display !== 'none') top = Math.max(top, (parseFloat(cs.top) || 0) + el.offsetHeight);
    }
    nav.style.top = top + 'px';
    return top;
  };
  stickTop();
  window.addEventListener('resize', stickTop);
  const isCollapsed = t => t.classList.contains('collapsed');
  const syncAll = () => {
    allBtn.textContent = items.every(x => isCollapsed(x.title)) ? 'Развернуть всё' : 'Свернуть всё';
  };
  allBtn.addEventListener('click', () => {
    const collapse = !items.every(x => isCollapsed(x.title));
    items.forEach(x => {
      if (isCollapsed(x.title) !== collapse) x.title.click();
    });
    syncAll();
  });
  nav.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    wanted = +b.dataset.sn;
    const t = items[wanted].title;
    if (isCollapsed(t)) t.click();
    const sc = scroller(),
      base = sc === document.scrollingElement ? 0 : sc.getBoundingClientRect().top;
    const top = t.getBoundingClientRect().top - base + sc.scrollTop - stickTop() - nav.offsetHeight - 6;
    sc.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    syncAll();
  });
  sec.addEventListener('click', e => {
    if (e.target.closest('.section-title')) syncAll();
  });
  // подсветка текущего раздела при прокрутке
  let raf = 0;
  let wanted = null;
  const mark = () => {
    raf = 0;
    const edge = nav.getBoundingClientRect().bottom + 8;
    let cur = 0;
    items.forEach((x, i) => {
      if (x.title.getBoundingClientRect().top <= edge) cur = i;
    });
    // в самом низу последние разделы до верха не доезжают — тогда тот, что выбрали
    const sc = scroller(),
      atEnd = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4;
    if (atEnd && wanted !== null && items[wanted].title.getBoundingClientRect().top < innerHeight) cur = wanted;
    nav.querySelectorAll('[data-sn]').forEach(b => {
      const on = +b.dataset.sn === cur;
      b.classList.toggle('on', on);
      // выбранная кнопка — в видимой части строки
      if (on && (b.offsetLeft < nav.scrollLeft || b.offsetLeft + b.offsetWidth > nav.scrollLeft + nav.clientWidth)) nav.scrollLeft = b.offsetLeft - 8;
    });
    edges();
  };
  const onScroll = () => {
    if (!raf) raf = requestAnimationFrame(mark);
  };
  const sb = document.getElementById('sidebar');
  if (sb) sb.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => {
    stickTop();
    onScroll();
  });
  document.querySelectorAll('#listSwitch [data-lsw]').forEach(b =>
    b.addEventListener('click', () =>
      setTimeout(() => {
        stickTop();
        mark();
        edges();
      }, 0)
    )
  );
  stickTop();
  syncAll();
  mark();
  edges();
})();

// Свайп вниз закрывает модалку — на телефоне они почти во весь экран, и
// дотягиваться до крестика вверху неудобно. Работает только когда содержимое
// прокручено в самый верх, иначе жест конфликтовал бы с обычной прокруткой.
(function enableModalSwipeClose() {
  const SWIPE_CLOSE_PX = 90; // порог закрытия
  const SWIPE_MAX_X = 60; // горизонтальный увод — значит, жест не тот
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    const panel = overlay.querySelector('.modal-panel');
    if (!panel) return;
    let startY = 0,
      startX = 0,
      tracking = false,
      scroller = null;

    panel.addEventListener(
      'touchstart',
      e => {
        if (e.touches.length !== 1) return;
        // ближайший прокручиваемый предок внутри модалки
        scroller = e.target.closest('.table-wrap') || panel;
        if (scroller.scrollTop > 0) {
          tracking = false;
          return;
        }
        startY = e.touches[0].clientY;
        startX = e.touches[0].clientX;
        tracking = true;
        panel.style.transition = '';
      },
      { passive: true }
    );

    panel.addEventListener(
      'touchmove',
      e => {
        if (!tracking || e.touches.length !== 1) return;
        const dy = e.touches[0].clientY - startY;
        const dx = Math.abs(e.touches[0].clientX - startX);
        if (dx > SWIPE_MAX_X) {
          tracking = false;
          panel.style.transform = '';
          return;
        }
        if (dy > 0) {
          // тянем панель за пальцем, с сопротивлением
          panel.style.transform = `translateY(${dy * 0.6}px)`;
          panel.style.opacity = String(Math.max(0.55, 1 - dy / 420));
        }
      },
      { passive: true }
    );

    const finish = e => {
      if (!tracking) return;
      tracking = false;
      const dy = (e.changedTouches && e.changedTouches[0].clientY - startY) || 0;
      panel.style.transition = 'transform 0.22s ease, opacity 0.22s ease';
      if (dy > SWIPE_CLOSE_PX) {
        overlay.style.display = 'none';
        // сбрасываем, иначе при следующем открытии панель окажется сдвинутой
        setTimeout(() => {
          panel.style.transform = '';
          panel.style.opacity = '';
          panel.style.transition = '';
        }, 30);
      } else {
        panel.style.transform = '';
        panel.style.opacity = '';
      }
    };
    panel.addEventListener('touchend', finish, { passive: true });
    panel.addEventListener('touchcancel', finish, { passive: true });
  });
})();

// Легенда сворачивается: на телефоне она закрывает заметную часть карты.
// Состояние запоминается, а на узких экранах по умолчанию свёрнута — там
// карта дороже подсказки, которую обычно читают один раз.
// Карте тесно: узкий экран телефона или маленькая карта рядом с панелью
// (планшет, телефон боком). Тогда сводка и легенда по умолчанию свёрнуты —
// развёрнутые, они закрывали друг друга и кнопки карты.
function mapIsCramped() {
  if (window.matchMedia && window.matchMedia('(max-width:768px)').matches) return true;
  const wrap = document.getElementById('mapWrap');
  if (!wrap || !wrap.clientWidth) return false;
  return wrap.clientWidth < 640 || wrap.clientHeight < 560;
}

// Телефон (F18): раскрытые сводка и легенда не помещаются рядом — открыли одну,
// сворачивается другая. На компьютере они друг другу не мешают
const mapCards = {};
const onlyOneCard = () => !!window.matchMedia && window.matchMedia('(max-width:768px)').matches;

(function setupMapGlanceToggle() {
  const card = document.getElementById('mapGlance');
  if (!card) return;
  const KEY = uiKey('travel-map-glance-collapsed');
  let saved = null;
  saved = prefGet(KEY);
  const isNarrow = mapIsCramped();
  const apply = state => {
    card.classList.toggle('collapsed', state);
    card.setAttribute('aria-expanded', String(!state));
    card.title = state ? 'Развернуть сводку' : 'Свернуть сводку';
  };
  apply(saved === null ? isNarrow : saved === '1');
  const set = next => {
    apply(next);
    prefSet(KEY, next ? '1' : '0');
  };
  mapCards.glance = { isOpen: () => !card.classList.contains('collapsed'), close: () => set(true) };
  const toggle = ev => {
    if (ev && ev.target && ev.target.closest && ev.target.closest('a')) return;
    const next = !card.classList.contains('collapsed');
    set(next);
    if (!next && onlyOneCard() && mapCards.legend && mapCards.legend.isOpen()) mapCards.legend.close();
  };
  card.addEventListener('click', toggle);
  card.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle();
    }
  });
  // клики и прокрутка по карточке не должны двигать карту
  if (window.L && L.DomEvent) {
    L.DomEvent.disableClickPropagation(card);
    L.DomEvent.disableScrollPropagation(card);
  }
})();

(function setupLegendToggle() {
  const legend = document.getElementById('legend');
  const btn = document.getElementById('legendToggle');
  const body = document.getElementById('legendBody');
  if (!legend || !btn || !body) return;
  const KEY = uiKey('travel-map-legend-collapsed');
  let saved = null;
  saved = prefGet(KEY);
  const isNarrow = mapIsCramped();
  const collapsed = saved === null ? isNarrow : saved === '1';
  const apply = state => {
    legend.classList.toggle('collapsed', state);
    btn.setAttribute('aria-expanded', String(!state));
    btn.title = state ? 'Развернуть легенду' : 'Свернуть легенду';
  };
  // обе могли остаться раскрытыми с прошлой версии — на телефоне оставляем сводку
  apply(collapsed || (onlyOneCard() && !!mapCards.glance && mapCards.glance.isOpen()));
  const set = next => {
    apply(next);
    prefSet(KEY, next ? '1' : '0');
  };
  mapCards.legend = { isOpen: () => !legend.classList.contains('collapsed'), close: () => set(true) };
  btn.addEventListener('click', () => {
    const next = !legend.classList.contains('collapsed');
    set(next);
    if (!next && onlyOneCard() && mapCards.glance && mapCards.glance.isOpen()) mapCards.glance.close();
  });
})();

// «Источники» (v3.20): лицензии данных и номер версии — в окне по тихой ссылке
// из легенды, а не мелким текстом в её теле. «Назад», Esc и фокус — общие (32a).
(function setupSourcesDialog() {
  const modal = document.getElementById('sourcesModal');
  const open = document.getElementById('legendSourcesBtn');
  if (!modal || !open) return;
  const close = () => {
    modal.style.display = 'none';
  };
  open.addEventListener('click', () => {
    modal.style.display = 'flex';
  });
  document.getElementById('closeSourcesModal').addEventListener('click', close);
  modal.addEventListener('click', e => {
    if (e.target === modal) close();
  });
})();

(async function init() {
  const T = perfStep('init');
  // код разобран — дальше данные (шаги на заставке, v3.33)
  await bootStep('Читаем данные', 0.7);
  T('заставка');
  try {
    applyReadOnlyUI();
  } catch (err) {
    logError('запуск: режим просмотра', err);
  }
  try {
    renderHomeRegion();
  } catch (err) {
    logError('запуск: домашний регион', err);
  }
  try {
    await loadData();
    dropUnusableEntries(); // до журнала, синхронизации и первой отрисовки
    renderFriendsAuthorField(); // имя для версии для друзей — из файла данных
  } catch (err) {
    logError('запуск: чтение данных', err);
    allEntries = [];
    tripMeta = {};
  }
  T('loadData');
  await bootStep('Рисуем карту', 0.85);
  T('заставка');
  // данные загружены — стартовый вид на телефоне можно навести на середину отметок
  // (если карту ещё никто не двигал и сохранённого вида нет)
  if (!savedMapView && atStartView()) applyStartView();
  try {
    rebuildAll();
  } catch (err) {
    showFatalErrorBanner('Не удалось инициализировать интерфейс: ' + (err && err.message ? err.message : err) + '.');
  }
  try {
    applyTripFromUrl();
  } catch (err) {
    logError('запуск: поездка из ссылки', err);
  }
  try {
    openTripPageFromUrl();
  } catch (err) {
    logError('запуск: страница поездки из ссылки', err);
  }
  try {
    addDraftRestore();
  } catch (err) {
    logError('запуск: черновик', err);
  }
  try {
    renderBackupReminder();
  } catch (err) {
    logError('запуск: напоминание о копии', err);
  }
  try {
    homeJustSet();
  } catch (err) {
    logError('запуск: новый дом', err);
  }
  // опорный снимок для журнала: изменения считаются относительно него
  try {
    changelogSnapshot = snapshotForLog();
  } catch (err) {
    logError('запуск: журнал изменений', err);
  }
  // и для синхронизации — после нормализации записей, чтобы она не считалась правкой
  try {
    snapshotSyncBase();
    renderSyncStatus();
  } catch (err) {
    logError('запуск: синхронизация', err);
  }
  if (!READ_ONLY && readSyncConfig()) scheduleSync(1500);
  // восстанавливаем выбранную подложку — если человек однажды переключился на
  // контуры, незачем каждый раз снова упираться в недоступные плитки
  // Проверку файла делаем ПЕРВОЙ и отдельно: на локальном файле хранилище
  // браузера может быть недоступно, и тогда чтение настройки бросит исключение
  // раньше, чем мы успеем переключиться на контуры.
  const isLocalFile = !SERVED_OVER_HTTP; // файл с диска, встроенный предпросмотр и т. п.
  if (isLocalFile) {
    // Файл открыт с диска: заголовок Referer в этом случае не отправляется,
    // а без него OpenStreetMap отдаёт картинку «Access blocked» вместо карты.
    // Это не сбой связи — картинка загружается успешно, поэтому обычное
    // переключение по ошибке плиток не срабатывает. Включаем контуры сразу.
    try {
      setBasemap('plain');
      setTimeout(() => toast('Файл открыт с диска — подложка карты недоступна, включены контуры стран. По ссылке в браузере карта работает полностью'), 900);
    } catch (err) {
      logError('запуск: включение контуров', err);
    }
  } else {
    try {
      const savedBase = localStorage.getItem('travel-map-basemap');
      if (savedBase === 'vector' && vectorDownSince()) {
        // «Подробная» недавно не отвечала — не ждём её снова при каждом запуске
        setBasemap('street', { auto: true });
        setTimeout(() => toast('Подробная карта недавно не отвечала — пока включена обычная. Вернуть можно в меню «Вид» на карте'), 900);
      } else if (savedBase && savedBase !== 'street') setBasemap(savedBase);
    } catch (err) {
      logError('запуск: подложка', err);
    }
  }

  // если при загрузке пришлось переписать ссылки на фото — сохраняем один раз,
  // иначе в резервную копию попадал бы старый, неотображаемый вид
  if (migrationChanged && !READ_ONLY) {
    try {
      await saveData();
    } catch (err) {
      logError('сохранение после обновления формата', err);
    }
  }

  // кнопка «наверх» появляется, только когда есть куда прокручивать
  const sidebarEl = document.getElementById('sidebar');
  const topBtn = document.getElementById('scrollTopBtn');
  if (sidebarEl && topBtn) {
    const syncTopBtn = () => {
      topBtn.style.display = sidebarEl.scrollTop > 260 ? 'flex' : 'none';
    };
    sidebarEl.addEventListener('scroll', syncTopBtn);
    topBtn.addEventListener('click', () => {
      // scrollTo с плавной прокруткой поддерживают не все браузеры (заметно на
      // старых Safari) — там просто прыгаем наверх, лишь бы кнопка работала
      if (typeof sidebarEl.scrollTo === 'function') {
        try {
          sidebarEl.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        } catch (e) {
          /* см. выше — прыгаем без анимации */
        }
      }
      sidebarEl.scrollTop = 0;
    });
    syncTopBtn();
  }

  // ярлыки на иконке приложения (долгое нажатие): ?action=add и ?action=quiz
  try {
    const params = new URLSearchParams(location.search);
    const action = params.get('action');
    if (action) {
      params.delete('action');
      const q = params.toString();
      history.replaceState(history.state, '', location.pathname + (q ? '?' + q : '') + location.hash);
      setTimeout(() => {
        if (action === 'quiz') openQuiz();
        else if (action === 'add' && !READ_ONLY) {
          mnavShow('add'); // на компьютере — вкладка «Добавить» боковой панели
          document.getElementById('addEntrySection').scrollIntoView({ block: 'start' });
        }
      }, 300);
    }
  } catch (e) {
    logError('запуск: ярлык приложения', e);
  }

  T('после rebuildAll');
  T.end();
  finishBoot();
  // прячем заставку в любом случае — даже если инициализация где-то споткнулась,
  // иначе пользователь останется смотреть на неё вечно
  const boot = document.getElementById('bootOverlay');
  if (boot) {
    bootStep('Готово', 1);
    boot.classList.add('hiding');
    setTimeout(() => {
      if (boot.parentNode) boot.parentNode.removeChild(boot);
    }, 400);
  }
})();
