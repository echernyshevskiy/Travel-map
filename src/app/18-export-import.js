// ---------- export / import ----------
// общая выгрузка резервной копии — используется и кнопкой экспорта,
// и автоматически перед импортом с заменой
function downloadBackup(suffix, isAuto) {
  const data = JSON.stringify({ entries: allEntries, tripMeta, races, author: authorForFile(), exportedAt: new Date().toISOString() }, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `travel-map-${new Date().toISOString().slice(0, 10)}${suffix || ''}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  // автоматическая копия перед импортом не считается: пользователь её не
  // выбирал и мог даже не заметить, напоминание должно остаться
  if (!isAuto) markBackupDone();
}

// есть ли что сохранять: пустой список мест ещё не значит пустой архив (старты, коллекции)
const hasAnyData = () => allEntries.length > 0 || races.length > 0 || Object.keys(tripMeta || {}).length > 0;

document.getElementById('exportBtn').addEventListener('click', () => {
  if (!hasAnyData()) {
    toast('Пока нечего скачивать — сначала отметьте хотя бы одно место');
    return;
  }
  downloadBackup();
  toast(`Файл скачан: ${allEntries.length} ${countWord(allEntries.length, 'entry')}${races.length ? `, стартов: ${races.length}` : ''}`);
});

function entriesToRows() {
  return allEntries.map(e => ({
    'Тип': e.type === 'country' ? 'Страна' : e.type === 'city' ? 'Город' : 'Маршрут',
    'Название': e.name,
    'Год': e.year,
    'Месяц': MONTHS.find(m => m.key === e.month)?.ru || '',
    'Дата_с': e.dateFrom || '',
    'Дата_по': e.dateTo || '',
    'Поездка': e.trip || '',
    'Порядок_в_поездке': e.trip && e.tripOrder != null ? e.tripOrder : '',
    'Статус': e.status === 'wishlist' ? 'План' : 'Посещено',
    'Цель': e.purpose ? purposeLabel(e.purpose) : '',
    'Компания': companyLabel(e.company) || '',
    'Сообщество': communityLabel(e.community) || '',
    'Сезон': seasonLabel(e.season) || '',
    'Активность': e.type === 'route' ? activityLabel(e.activity) || '' : '',
    'Дней_в_пути': e.type === 'route' && e.activity === 'hiking' && e.trackDays ? e.trackDays : '',
    'Точки_маршрута': e.type === 'route' && e.waypointNames ? e.waypointNames.join(' → ') : '',
    'Дистанция_км': e.type === 'route' ? Number(e.distanceKm.toFixed(2)) : '',
    'НаборВысоты_м': e.type === 'route' && e.elevationGain != null ? Math.round(e.elevationGain) : '',
    'МаксВысота_м': e.type === 'route' && e.maxElevation != null ? Math.round(e.maxElevation) : '',
    'Длительность_мин': e.type === 'route' && e.durationMin != null ? Math.round(e.durationMin) : '',
    'Избранное': e.type === 'city' ? (e.favorite ? 'да' : 'нет') : '',
    'Цвет': e.color || '',
    'Фото': (e.photos || []).join(' | '),
    'Instagram': e.instagramUrl || '',
    'Карта_место': e.mapLinkUrl || '',
    'Документ': e.docLinkUrl || '',
    'Заметка': e.notes || ''
  }));
}

function toCSV(rows) {
  const headers = Object.keys(rows[0]);
  const esc = v => {
    let s = String(v === undefined || v === null ? '' : v);
    // текст, начинающийся с = + - @ (или табуляции), Excel примет за формулу —
    // такой текст помечаем апострофом; числа остаются числами
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [headers.map(esc).join(',')];
  rows.forEach(r => lines.push(headers.map(h => esc(r[h])).join(',')));
  return '\uFEFF' + lines.join('\r\n');
}

document.getElementById('exportCsvBtn').addEventListener('click', () => {
  if (allEntries.length === 0) {
    toast('Пока нечего скачивать — сначала отметьте хотя бы одно место');
    return;
  }
  const rows = entriesToRows();
  const csv = toCSV(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `travel-map-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast(`Таблица скачана: ${rows.length} ${countWord(rows.length, 'entry')}`);
});

// Библиотека XLSX весит около 900 КБ — вчетверо больше самого приложения.
// Раньше она грузилась при каждом первом открытии, даже если кнопкой ни разу
// не пользовались. Теперь подгружаем её только по нажатию.
let xlsxLoading = null;
// SheetJS 0.18.5 из npm (xlsx/dist/xlsx.full.min.js); тот же файл лежит на cdnjs
const XLSX_FILE = 'xlsx-0.18.5.full.min.js';
const XLSX_SRI = 'sha512-r22gChDnGvBylk90+2e/ycr3RVrDi8DIOkIGNhJlKfuyQM4tIRAI062MaV8sfjQKYVGjOBaZBOA87z+IhZE9DA==';
function loadXlsxLib() {
  if (typeof XLSX !== 'undefined') return Promise.resolve(true);
  if (xlsxLoading) return xlsxLoading;
  // Сначала — своя копия рядом с сайтом, затем запасной CDN. В обоих случаях
  // браузер сверяет хэш файла (integrity): подменённый файл не выполнится,
  // а значит не доберётся ни до данных, ни до токена синхронизации.
  const sources = [];
  if (SERVED_OVER_HTTP) sources.push((READ_ONLY ? '../' : '') + 'vendor/' + XLSX_FILE);
  sources.push('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
  const tryLoad = src =>
    new Promise(resolve => {
      const s = document.createElement('script');
      s.src = src;
      s.integrity = XLSX_SRI;
      s.crossOrigin = 'anonymous';
      s.onload = () => resolve(typeof XLSX !== 'undefined');
      s.onerror = () => {
        s.remove();
        resolve(false);
      };
      document.head.appendChild(s);
    });
  xlsxLoading = (async () => {
    for (const src of sources) {
      if (await tryLoad(src)) return true;
    }
    xlsxLoading = null;
    return false;
  })();
  return xlsxLoading;
}

document.getElementById('exportXlsxBtn').addEventListener('click', async () => {
  if (allEntries.length === 0) {
    toast('Пока нечего скачивать — сначала отметьте хотя бы одно место');
    return;
  }
  const btn = document.getElementById('exportXlsxBtn');
  const original = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Готовлю файл…';
  const ready = await loadXlsxLib();
  btn.disabled = false;
  btn.textContent = original;
  if (!ready) {
    toast('Не удалось подготовить XLSX — скачайте CSV, он тоже открывается в Excel');
    return;
  }
  try {
    const rows = entriesToRows();
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Отметки');
    XLSX.writeFile(wb, `travel-map-${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast(`Таблица скачана: ${rows.length} ${countWord(rows.length, 'entry')}`);
  } catch (err) {
    toast('Не удалось создать XLSX — попробуйте CSV');
  }
});

document.getElementById('importBtn').addEventListener('click', () => {
  document.getElementById('importInput').click();
});
document.getElementById('importInput').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      const imported = Array.isArray(parsed) ? parsed : parsed.entries;
      if (!Array.isArray(imported)) {
        toast('Это не резервная копия карты — нужен файл из «Скачать копию данных»');
        return;
      }
      // Проверка типа пропускала мусор вроде lat: 999999 — такая запись ломает
      // подгонку масштаба карты. Проверяем и диапазон.
      const validCoord = (lat, lng) => Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lng) && lng >= -180 && lng <= 180;
      const valid = imported.filter(
        x =>
          x &&
          x.id &&
          x.type &&
          x.name &&
          (x.type === 'route'
            ? (typeof x.coordsEncoded === 'string' && x.coordsEncoded.length > 0) || (Array.isArray(x.coords) && x.coords.length > 1)
            : x.type === 'city'
              ? validCoord(x.lat, x.lng)
              : x.type === 'country'
                ? typeof x.countryKey === 'string'
                : false)
      );
      const skipped = imported.length - valid.length;
      if (valid.length === 0) {
        toast('В файле не найдено подходящих записей');
        return;
      }
      // приводим поля к безопасному виду ещё до сохранения, а не только при отрисовке
      valid.forEach(migrateEntry);
      // Раньше был системный confirm, где «Отмена» означала «добавить» — отказаться
      // от загрузки было нельзя. Теперь три явных действия
      const have = new Set(allEntries.map(x => x.id));
      const fresh = valid.filter(x => !have.has(x.id)).length;
      const mode = await askImportMode({ total: valid.length, fresh, skipped, current: allEntries.length });
      if (!mode) {
        toast('Загрузка отменена — данные не изменились');
        document.getElementById('importInput').value = '';
        return;
      }
      const replace = mode === 'replace';
      const importedMeta = parsed && typeof parsed.tripMeta === 'object' && parsed.tripMeta ? parsed.tripMeta : null;
      if (replace) {
        // единственное необратимое действие во всём приложении: отмены для него нет,
        // поэтому перед заменой сохраняем текущее состояние отдельным файлом
        if (hasAnyData()) {
          try {
            downloadBackup('-before-import', true);
            toast('Скачана копия текущих данных перед заменой');
          } catch (err) {
            logError('копия перед импортом', err);
          }
        }
        allEntries = valid;
        if (importedMeta) tripMeta = JSON.parse(JSON.stringify(importedMeta));
        if (Array.isArray(parsed.races)) races = JSON.parse(JSON.stringify(parsed.races));
        if (parsed.author) friendsAuthor = normalizeAuthor(parsed.author);
      } else {
        const existingIds = new Set(allEntries.map(x => x.id));
        allEntries = allEntries.concat(valid.filter(x => !existingIds.has(x.id)));
        // при добавлении не затираем уже написанные описания — берём только те поездки, которых ещё нет
        if (importedMeta)
          Object.keys(importedMeta).forEach(k => {
            if (!tripMeta[k]) tripMeta[k] = importedMeta[k];
          });
        if (Array.isArray(parsed.races)) {
          const haveRaces = new Set(races.map(r => r.id));
          races = races.concat(parsed.races.filter(r => r && r.id && !haveRaces.has(r.id)));
        }
        // имя автора — только если своего ещё нет, как с описаниями поездок
        if (!friendsAuthor.updatedAt && parsed.author) friendsAuthor = normalizeAuthor(parsed.author);
      }
      renderFriendsAuthorField();
      pendingBulkChanges = Math.max(0, (replace ? valid.length : fresh) - 1);
      const saved = await saveData();
      pendingBulkChanges = 0; // сохранение не удалось — не копим на следующее
      rebuildAll();
      // замена всех данных — и недописанная запись уходит вместе со старыми
      if (saved && replace) {
        addDraftResetForm();
        addDraftDiscard();
      }
      if (saved) toast(replace ? 'Данные заменены' : 'Данные добавлены');
    } catch (err) {
      toast('Файл не читается: он повреждён или это не резервная копия карты (.json)');
    }
    document.getElementById('importInput').value = '';
  };
  reader.readAsText(file);
});

// Окно выбора: добавить / заменить / отмена. Возвращает 'add', 'replace' или null.
function askImportMode({ total, fresh, skipped, current }) {
  const modal = document.getElementById('importModeModal');
  const n = k => {
    const t = k % 10,
      h = k % 100;
    return `${k} ${h >= 11 && h <= 14 ? 'записей' : t === 1 ? 'запись' : t >= 2 && t <= 4 ? 'записи' : 'записей'}`;
  };
  document.getElementById('importModeSummary').textContent =
    `В файле ${n(total)}: новых — ${fresh}, уже есть у вас — ${total - fresh}.` +
    (skipped ? ` Пропущено повреждённых: ${skipped}.` : '') +
    ` Сейчас у вас ${n(current)}.`;
  document.getElementById('importModeAdd').textContent = fresh ? `Добавить к своим (${fresh})` : 'Добавить к своим (нового нет)';
  return new Promise(resolve => {
    const ids = ['importModeAdd', 'importModeReplace', 'importModeCancel', 'closeImportModeModal'];
    const finish = v => {
      ids.forEach(id => (document.getElementById(id).onclick = null));
      modal.onclick = null;
      modal.style.display = 'none';
      resolve(v);
    };
    document.getElementById('importModeAdd').onclick = () => finish('add');
    document.getElementById('importModeReplace').onclick = () => finish('replace');
    document.getElementById('importModeCancel').onclick = () => finish(null);
    // крестик, щелчок по фону и системная «Назад» (она нажимает крестик) — отмена
    document.getElementById('closeImportModeModal').onclick = () => finish(null);
    modal.onclick = e => {
      if (e.target === modal) finish(null);
    };
    modal.style.display = 'flex';
  });
}

// строка-напоминание в меню «Данные» / в «Ещё»: нажатие — сразу скачать копию (v3.39)
(function setupBackupNudge() {
  const b = document.getElementById('backupNudgeBtn');
  if (!b) return;
  b.addEventListener('click', () => {
    if (!hasAnyData()) return;
    downloadBackup();
    toast(`Файл скачан: ${allEntries.length} ${countWord(allEntries.length, 'entry')}`);
  });
})();
