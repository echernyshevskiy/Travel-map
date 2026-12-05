// Почему одно и то же «стран» в разных местах разное (v3.24). Шапка, сводка и
// паспорт считают страны вместе с домом (src/lib/countries.js), печатей у дома
// нет, а в квиз входят не все страны: территории и частично признанные — нет, в
// вопросах о столицах — нет стран со спорной столицей и т. д. Здесь — короткая
// тихая подпись к набору квиза «Где я был», когда в нём меньше стран, чем в шапке.
// unit/map-view.test.js.

// Причины, по которым посещённой страны нет в наборе квиза
export const QUIZ_GAP_REASONS = {
  excluded: 'территории и частично признанные в квиз не входят',
  'no-flag': 'нет флага',
  'disputed-capital': 'столица спорная или их несколько',
  'no-capital': 'нет сведений о столице',
  'capital-in-name': 'столица звучит как сама страна',
  'no-shape': 'нет контура на карте',
  unknown: 'нет в справочнике стран'
};

//   total   — сколько стран посещено (как в шапке);
//   inQuiz  — сколько из них в наборе квиза;
//   missing — [{ name, reason }] — каких нет и почему (reason — ключ QUIZ_GAP_REASONS);
//   whose   — «ваших» или «автора» (версия для друзей).
// «Из 46 ваших стран здесь 44: Косово, Тайвань — территории и частично признанные
// в квиз не входят». Пусто, если расхождения нет.
export function quizGapNote({ total, inQuiz, missing, whose = 'ваших' }) {
  if (!missing || !missing.length || total === inQuiz) return '';
  const groups = new Map();
  missing.forEach(m => {
    const why = QUIZ_GAP_REASONS[m.reason] || QUIZ_GAP_REASONS.unknown;
    if (!groups.has(why)) groups.set(why, []);
    groups.get(why).push(m.name);
  });
  const of = whose === 'автора' ? `${total} стран автора` : `${total} ${whose} стран`;
  const why = [...groups].map(([text, names]) => `${names.join(', ')} — ${text}`).join('; ');
  return `Из ${of} здесь ${inQuiz}: ${why}.`;
}
