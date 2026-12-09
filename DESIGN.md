---
name: Карта путешествий
description: Личный дорожный атлас — бумага, чернила и ржавый карандаш поверх живой карты
colors:
  atlas-paper: '#ded4b6'
  page-cream: '#e7dfc7'
  pressed-card: '#d2c6a0'
  pencil-rule: '#c4b78f'
  forest-ink: '#2b3b2e'
  faded-ink: '#59513a'
  rust-pencil: '#924e28'
  rust-deep: '#7c4222'
  moss-ink: '#3f5240'
  moss-deep: '#2e3d30'
  sealing-red: '#9c3b2e'
  cream-on-accent: '#f3ecd8'
  chart-sea: '#cfe0dc'
  tile-sea: '#d2ded6'
  sea-label: '#3f6378'
  home-ink: '#2a6a9e'
  rust-ink: '#7c4222'
  sealing-ink: '#85301f'
  selection: 'rgb(166 89 46 / 0.28)'
  pin-rust: '#a6592e'
  pin-blue: '#4f6a86'
  pin-ochre: '#b8862b'
  pin-plum: '#7a3e5a'
  pin-teal: '#2e6f73'
  cluster-fill: '#e7dfc7'
  cluster-ink: '#2e3d30'
  cluster-ring: '#3f5240'
  heart: '#d9704f'
  medal-gold: '#c9a227'
  passport-burgundy: '#7a1620'
  passport-gilt: '#d8b978'
  passport-ink: '#3a2a1a'
  passport-ink-faded: '#6a5232'
typography:
  display:
    fontFamily: "'Twemoji Country Flags', 'Playfair Display', serif"
    fontSize: '24px'
    fontWeight: 700
    lineHeight: 1.2
  headline:
    fontFamily: "'Twemoji Country Flags', 'Playfair Display', serif"
    fontSize: '20px'
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "'Twemoji Country Flags', 'EB Garamond', serif"
    fontSize: '16px'
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "'Twemoji Country Flags', 'EB Garamond', serif"
    fontSize: '15px'
    fontWeight: 400
    lineHeight: 1.45
  body-small:
    fontFamily: "'Twemoji Country Flags', 'EB Garamond', serif"
    fontSize: '14px'
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "'Twemoji Country Flags', 'EB Garamond', serif"
    fontSize: '13px'
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: '1.2px'
  figures:
    fontFamily: "'Twemoji Country Flags', 'Courier Prime Figures', 'EB Garamond', monospace"
    fontSize: '13px'
    fontWeight: 400
    lineHeight: 1.4
  caption:
    fontFamily: "'Twemoji Country Flags', 'Courier Prime Figures', 'EB Garamond', monospace"
    fontSize: '12px'
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: '1px'
rounded:
  hairline: '2px'
  sm: '3px'
  md: '4px'
  lg: '6px'
  sheet: '14px'
  pill: '20px'
spacing:
  xs: '6px'
  sm: '10px'
  md: '14px'
  lg: '18px'
  xl: '20px'
components:
  button-primary:
    backgroundColor: '{colors.rust-pencil}'
    textColor: '{colors.cream-on-accent}'
    typography: '{typography.title}'
    rounded: '{rounded.sm}'
    padding: '10px'
  button-primary-hover:
    backgroundColor: '{colors.rust-deep}'
  button-secondary:
    backgroundColor: '{colors.pressed-card}'
    textColor: '{colors.forest-ink}'
    typography: '{typography.body-small}'
    rounded: '{rounded.sm}'
    padding: '7px 14px'
  segment:
    backgroundColor: '{colors.atlas-paper}'
    textColor: '{colors.faded-ink}'
    typography: '{typography.body-small}'
    rounded: '{rounded.sm}'
    padding: '8px 4px'
  segment-active:
    backgroundColor: '{colors.rust-pencil}'
    textColor: '{colors.cream-on-accent}'
  map-toggle:
    backgroundColor: '{colors.page-cream}'
    textColor: '{colors.forest-ink}'
    typography: '{typography.body-small}'
    rounded: '{rounded.md}'
    padding: '7px 12px'
    height: '40px'
  map-toggle-active:
    backgroundColor: '{colors.moss-deep}'
    textColor: '{colors.cream-on-accent}'
  view-menu:
    backgroundColor: '{colors.page-cream}'
    textColor: '{colors.forest-ink}'
    typography: '{typography.body-small}'
    rounded: '{rounded.md}'
    height: '40px'
  view-menu-item-checked:
    backgroundColor: '{colors.rust-pencil}'
    textColor: '{colors.cream-on-accent}'
  chip:
    backgroundColor: '{colors.atlas-paper}'
    textColor: '{colors.faded-ink}'
    rounded: '{rounded.sm}'
    padding: '5px 10px'
  chip-active:
    backgroundColor: '{colors.rust-deep}'
    textColor: '{colors.cream-on-accent}'
  input:
    backgroundColor: '{colors.atlas-paper}'
    textColor: '{colors.forest-ink}'
    typography: '{typography.body}'
    rounded: '{rounded.sm}'
    padding: '8px 10px'
  modal-panel:
    backgroundColor: '{colors.page-cream}'
    textColor: '{colors.forest-ink}'
    rounded: '{rounded.lg}'
  toast:
    backgroundColor: '{colors.moss-deep}'
    textColor: '{colors.cream-on-accent}'
    typography: '{typography.body-small}'
    rounded: '{rounded.pill}'
    padding: '8px 16px'
  tab-bar:
    backgroundColor: '{colors.page-cream}'
    textColor: '{colors.faded-ink}'
    typography: '{typography.label}'
    height: '58px'
  card-action:
    backgroundColor: '{colors.pressed-card}'
    textColor: '{colors.forest-ink}'
    typography: '{typography.body-small}'
    rounded: '{rounded.sm}'
    padding: '8px 12px'
    height: '44px'
  card-action-primary:
    backgroundColor: '{colors.rust-pencil}'
    textColor: '{colors.cream-on-accent}'
  map-label:
    backgroundColor: '{colors.page-cream}'
    textColor: '{colors.forest-ink}'
    rounded: '{rounded.md}'
    padding: '0 12px'
    height: '44px'
  badge:
    backgroundColor: '{colors.rust-deep}'
    textColor: '{colors.cream-on-accent}'
    rounded: '{rounded.pill}'
    padding: '2px 8px'
---

# Design System: Карта путешествий

<!-- impeccable:design-map -->
Name: Карта путешествий
Colors: primary: rust-pencil #924e28; secondary: moss-ink #3f5240; tertiary: sealing-red #9c3b2e; neutral: atlas-paper #ded4b6; primary: rust-deep #7c4222; primary: rust-ink #7c4222 (+27 more in the sidecar)
Fonts: Twemoji Country Flags (display, headline, title, body, body-small, label, figures, caption)
Spacing: xs 6px, sm 10px, md 14px, lg 18px, xl 20px
Radius: hairline 2px, sm 3px, md 4px, lg 6px, sheet 14px, pill 20px
North Star: «Дорожный атлас путешественника»
Elevation:
- Карточка на карте: 0 3px 14px rgb(var(--black-rgb) / 0.35)
- Шторка: 0 -10px 30px rgb(var(--shade-rgb) / 0.28)
- Нижние вкладки: 0 -2px 12px rgb(var(--shade-rgb) / 0.1)
- Плавающая кнопка: 0 2px 8px rgb(var(--ink-rgb) / 0.18)
- Плашка первого экрана: 0 3px 14px rgb(var(--shade-rgb) / 0.18)
- Меню шапки: 0 6px 20px rgb(var(--ink-rgb) / 0.22)
- Прилипший низ: 0 -6px 12px -8px rgb(var(--shade-rgb) / 0.25)
- Оттиск: inset 0 2px 0 rgb(var(--shade-rgb) / 0.28)
Don't:
- Don't превращать атлас в типовое приложение: белый фон, синие кнопки, скруглённые карточки с мягкими тенями (отвергнуто владельцем).
- Don't вводить третий яркий акцент рядом с ржавчиной и мхом; сургуч — только для опасного.
- Don't ставить текст мельче 12 px или с контрастом ниже 4,5 : 1.
- Don't давать тень плоским панелям и разделам; тень — только у парящего над картой.
- Don't подключать шрифты, значки или картинки со сторонних сайтов.
- Don't ставить цветные эмодзи значками интерфейса (🌙 🌍 🏠 📖 📍 …): у каждой системы они свои, яркие и становятся третьим акцентом.
Map: src/styles/app.css
Map: scripts/style-check.mjs
Map: tests/v331.spec.js
Map: src/lib/map-fill.js
Map: app/fonts/
Map: vite.config.mjs
Map: src/index.html
Map: app/index.html
Full: .impeccable/design-full.md (read a section when you need its detail)
