// ---------- «Подсказки» (v3.36) ----------
// В приложении не было «Как пользоваться» (F29): человек, открывший карту первый
// раз, угадывал, где лента лет, поездки и резервная копия. Теперь в «Ещё» есть
// пункт «Подсказки» — шесть коротких карточек о главном. Карточки строятся при
// открытии окна, а не при запуске: до нажатия кнопки эта часть кода ничего не делает.
// В версии для друзей тот же пункт зовётся «Как смотреть эту карту»: те же окно и
// механизм, свои шесть карточек в третьем лице и кнопка, возвращающая приветствие,
// которое показывается один раз (17a-welcome.js).
const TIPS = [
  [
    'Добавить место',
    'Откройте «Добавить», впишите город или страну и нажмите «Сохранить». Даты, заметку и поездку можно добавить там же. Можно и просто нажать на карту.'
  ],
  ['Лента лет', 'Кнопка «Годы» на карте открывает ленту. Двигайте ползунок или нажмите ▶ — карта покажет, где вы были к каждому году.'],
  [
    'Фильтры',
    'Во вкладке «Фильтры» оставьте на карте только нужное: один год, только города или только места, где хотите побывать. Метка у вкладки напомнит, что фильтр включён.'
  ],
  ['Поездки', 'Отметки одной поездки можно собрать вместе. Вкладка «Поездки» показывает их карточками, а страница поездки — маршрут, фото и заметки.'],
  ['Паспорт', 'В «Ещё» → «Итоги» → «Паспорт» собраны штампы по странам и города, где вы были. Рядом — «Год в путешествиях» и «Вехи».'],
  [
    'Резервная копия',
    'Отметки хранятся только в этом браузере. В «Ещё» → «Настройки» → «Резервная копия» сохраните их файлом — и держите его в надёжном месте.'
  ]
];
// У друзей (v3.36) — про просмотр чужой карты, об авторе в третьем лице
const TIPS_FRIENDS = [
  ['Карта', 'Нажмите на страну или город — появится карточка: когда друг там был и в какой поездке. Кнопка «Вид» меняет вид карты, в том числе на глобус.'],
  ['Лента лет', 'Кнопка «Годы» на карте открывает ленту. Двигайте ползунок или нажмите ▶ — карта покажет, где друг побывал к каждому году.'],
  ['Фильтры', 'Во вкладке «Фильтры» оставьте на карте только нужное: один год, только города или одну поездку.'],
  [
    'Поездки',
    'Вкладка «Поездки» показывает поездки друга карточками, а страница поездки — маршрут, города и фото. Кнопка «Переслать» на ней отправит ссылку на поездку.'
  ],
  [
    'Паспорт',
    'В «Ещё» → «Итоги» → «Паспорт» собраны штампы по странам, где был друг. Рядом — «Год в путешествиях», а под кнопкой «Показать всё» — «Вехи» и «Коллекции».'
  ],
  [
    'Только просмотр',
    'Менять на этой карте ничего нельзя. Новые места друг добавляет сам, а карта обновляется вместе с ними. Приветствие первого экрана всегда можно показать снова — кнопкой внизу окна.'
  ]
];
function renderTips() {
  const body = document.getElementById('tipsBody');
  if (!body) return;
  const list = document.createElement('ol');
  list.className = 'tips-list';
  (READ_ONLY ? TIPS_FRIENDS : TIPS).forEach(([title, text], i) => {
    const li = document.createElement('li');
    li.className = 'tip-card';
    const num = document.createElement('span');
    num.className = 'tip-num';
    num.setAttribute('aria-hidden', 'true');
    num.textContent = String(i + 1);
    const h = document.createElement('h3');
    h.textContent = title;
    const p = document.createElement('p');
    p.textContent = text;
    li.append(num, h, p);
    list.append(li);
  });
  body.replaceChildren(list);
  if (READ_ONLY) {
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'cancel-edit tips-welcome-btn';
    again.textContent = 'Показать приветствие';
    again.addEventListener('click', () => {
      document.getElementById('tipsModal').style.display = 'none';
      reopenFriendWelcome();
    });
    body.append(again);
  }
}
function openTips() {
  renderTips();
  document.getElementById('tipsModal').style.display = 'flex';
}
(function setupTips() {
  const btn = document.getElementById('openTipsBtn');
  if (!btn) return;
  if (READ_ONLY) {
    btn.title = 'Как смотреть эту карту';
    const label = btn.querySelector('.theme-label');
    if (label) label.textContent = 'Как смотреть эту карту';
    const h = document.querySelector('#tipsModal .modal-header h2');
    if (h) h.textContent = 'Как смотреть эту карту';
  }
  btn.addEventListener('click', openTips);
  const modal = document.getElementById('tipsModal');
  document.getElementById('closeTipsModal').addEventListener('click', () => {
    modal.style.display = 'none';
  });
  modal.addEventListener('click', e => {
    if (e.target === modal) modal.style.display = 'none';
  });
})();
