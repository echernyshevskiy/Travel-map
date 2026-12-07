// ---------- PWA service worker (only active when hosted over http/https with sw.js present) ----------
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {
      /* sw.js not present — fine, app still works */
    });
  });
}

// ---------- dark/light theme ----------
const THEME_STORAGE_KEY = 'travel-map-theme';
// Кнопка темы (v3.31) — в «Ещё» (на компьютере — значок в шапке), а не на карте.
// Подпись называет, куда переключит («Тёмная тема» / «Светлая тема»), как
// «Глобус» ↔ «Карта»; значок — линейная луна или солнце вместо цветных 🌙 ☀️.
function applyTheme(theme) {
  const dark = theme === 'dark';
  if (dark) document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
  if (typeof setCountryFillDark === 'function') setCountryFillDark(dark);
  const btn = document.getElementById('themeToggleBtn');
  const label = dark ? 'Светлая тема' : 'Тёмная тема';
  btn.innerHTML = uiIcon(dark ? 'sun' : 'moon', 'more-ico') + `<span class="theme-label">${label}</span>`;
  btn.title = dark ? 'Включить светлую тему' : 'Включить тёмную тему';
}
// Пока тему не выбирали вручную, она следует системной (и меняется вместе с ней).
// После нажатия на кнопку выбор запоминается и система больше не влияет.
const THEME_SYSTEM_MQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function savedTheme() {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === 'dark' || v === 'light' ? v : null;
  } catch (e) {
    return null;
  }
}
function systemTheme() {
  return THEME_SYSTEM_MQ && THEME_SYSTEM_MQ.matches ? 'dark' : 'light';
}
(function initTheme() {
  applyTheme(savedTheme() || systemTheme());
  if (!THEME_SYSTEM_MQ) return;
  const follow = () => {
    if (savedTheme()) return;
    applyTheme(systemTheme());
    repaintRouteInks();
  };
  if (THEME_SYSTEM_MQ.addEventListener) THEME_SYSTEM_MQ.addEventListener('change', follow);
  else if (THEME_SYSTEM_MQ.addListener) THEME_SYSTEM_MQ.addListener(follow);
})();
document.getElementById('themeToggleBtn').addEventListener('click', () => {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const next = isDark ? 'light' : 'dark';
  applyTheme(next);
  prefSet(THEME_STORAGE_KEY, next);
  repaintRouteInks(); // линии и остановки маршрутов рисует холст — цвет темы передаём заново
});
