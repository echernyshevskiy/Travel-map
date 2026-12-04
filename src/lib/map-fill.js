// Заливка посещённой страны на карте (v3.20).
// Насыщенность — число визитов: одна поездка и десять выглядят по-разному.
// На общем виде мира — вся шкала. При приближении страна занимает пол-экрана
// и больше, и самые посещённые превращались в сплошную яркую плиту (в тёмной
// теме — оранжевую), под которой не видно подложки. Поэтому ближе заливка
// тише, но порядок «реже → чаще» сохраняется.

// 1, 2, 3, 4, 5 и больше визитов — на общем виде
export const FILL_STEPS = [0.28, 0.4, 0.52, 0.62, 0.72];
// множитель для ступени масштаба: общий вид, средний, крупный
export const FILL_BAND_SCALE = [1, 0.7, 0.45];

// ступень масштаба: 0 — до 4-го уровня, 1 — 5-й, 2 — с 6-го
export function fillBand(zoom) {
  const z = Number(zoom);
  if (!isFinite(z) || z < 5) return 0;
  return z < 6 ? 1 : 2;
}

// непрозрачность заливки страны с числом визитов visits на ступени band
export function countryFill(visits, band = 0) {
  const n = Math.max(1, Math.min(FILL_STEPS.length, Math.floor(Number(visits)) || 1));
  const k = FILL_BAND_SCALE[band] === undefined ? 1 : FILL_BAND_SCALE[band];
  return Math.round(FILL_STEPS[n - 1] * k * 100) / 100;
}
