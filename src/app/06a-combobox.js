// ---------- подсказки для экранного диктора (v3.40) ----------
// Поле с подсказками — по образцу ARIA 1.2 combobox: у поля role="combobox" и
// «раскрыт ли список», у списка role="listbox", у строк — role="option";
// подсвеченную стрелками строку поле называет через aria-activedescendant. Сколько
// нашлось, читается из скрытой живой области #suggestStatus — без этого с диктором
// не узнать, что подсказки вообще появились, а без выбора подсказки место не добавить.
//
// Списки рисуют разные функции (из справочника, из сети, с ошибкой), поэтому
// разметка не расставляется в каждой из них, а следует за самим списком.
function wireCombobox(inputId, boxId, label) {
  const input = document.getElementById(inputId);
  const box = document.getElementById(boxId);
  const status = document.getElementById('suggestStatus');
  if (!input || !box || !status) return;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', boxId);
  input.setAttribute('aria-expanded', 'false');
  box.setAttribute('role', 'listbox');
  box.setAttribute('aria-label', label);
  let said = '';
  const say = text => {
    if (text === said) return;
    said = text;
    status.textContent = text;
  };
  const sync = () => {
    const shown = box.style.display !== 'none';
    const options = shown ? [...box.querySelectorAll('.suggest-item')] : [];
    let active = null;
    options.forEach((el, i) => {
      el.id = `${boxId}-opt-${i}`;
      el.setAttribute('role', 'option');
      const on = el.classList.contains('hl');
      el.setAttribute('aria-selected', String(on));
      if (on) active = el;
    });
    // заголовки и «ничего не найдено» — не пункты списка
    box.querySelectorAll('.ws-head, .suggest-empty').forEach(el => el.setAttribute('role', 'presentation'));
    input.setAttribute('aria-expanded', String(options.length > 0));
    if (active) {
      input.setAttribute('aria-activedescendant', active.id);
      active.scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
    say(shown ? comboboxSummary(box, options) : '');
  };
  new MutationObserver(sync).observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
}
// Что сказать о списке: «Ищу…», «Найдено: 5», «Ничего не найдено» или текст ошибки
function comboboxSummary(box, options) {
  if ([...box.children].some(el => el.textContent.trim().startsWith('Ищу'))) return 'Ищу…';
  // служебные строки («Искать в сети», «Найти новое место…», «Все N») — не находки
  const found = options.filter(el => !el.matches('.suggest-online, .ws-world, .ws-all')).length;
  if (found) return `Найдено: ${found}`;
  const note = box.querySelector('.suggest-empty');
  if (note) return note.textContent.trim();
  // поиск по карте, пока свои записи видны списком: в подсказке — только их число
  const head = box.querySelector('.ws-head');
  return head ? head.textContent.trim() : '';
}
wireCombobox('countrySearch', 'countrySuggest', 'Подходящие страны');
wireCombobox('citySearch', 'citySuggest', 'Подходящие города');
wireCombobox('globalSearch', 'worldSuggest', READ_ONLY ? 'Найденные записи' : 'Найденные записи и места');
