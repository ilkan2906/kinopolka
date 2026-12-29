// Автоподбор видео для карточки: поиск сразу по нескольким открытым
// источникам (Rutube, Internet Archive) и выбор лучшего совпадения.

export type WatchHitSource = "rutube" | "archive";

export interface WatchHit {
  source: WatchHitSource;
  /** id ролика на площадке (для Rutube — 32 hex, для Archive — identifier). */
  id: string;
  title: string;
  year: number | null;
  durationSec: number | null;
  author: string;
  thumbnail: string;
  /** Готовая ссылка для блока «Смотреть». */
  url: string;
}

const STOP_WORDS = new Set(
  "the a an of and or in on to for with from film фильм сериал мультфильм мультсериал аниме".split(
    " ",
  ),
);

// Чисел в словах навыка нет: год из запроса («Стендап: Inside 2021») не должен
// совпадать с годом в чужом названии и давать ложный автоподбор.
function words(value: string): string[] {
  return value
    .toLocaleLowerCase("ru")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .map((word) => word.trim())
    .filter(
      (word) =>
        word.length > 1 && /\p{L}/u.test(word) && !STOP_WORDS.has(word),
    );
}

/** Доля слов запроса, найденных в названии ролика (0..1). */
export function titleOverlap(query: string, candidate: string): number {
  const want = words(query);
  if (want.length === 0) return 0;
  const have = new Set(words(candidate));
  if (have.size === 0) return 0;
  let matched = 0;
  for (const word of want) {
    if (have.has(word)) {
      matched += 1;
      continue;
    }
    // Лёгкие словоформы: «матрица» / «матрицу», «титан» / «титанов».
    const stem = word.slice(0, Math.max(4, word.length - 2));
    if ([...have].some((item) => item.startsWith(stem))) matched += 1;
  }
  return matched / want.length;
}

export interface RankedHit extends WatchHit {
  score: number;
  /** Доля слов названия, найденных в ролике (0..1). */
  overlap: number;
  fullLength: boolean;
}

/**
 * Ранжирование результатов: название, год, длительность (полный ролик
 * важнее трейлера). Возвращает отсортированный список.
 */
export function rankHits(
  query: string,
  year: number | null | undefined,
  hits: WatchHit[],
): RankedHit[] {
  return hits
    .map((hit) => {
      const overlap = titleOverlap(query, hit.title);
      const yearBonus =
        year && hit.year ? (hit.year === year ? 0.35 : -0.15) : 0;
      const fullBonus = (hit.durationSec ?? 0) >= 600 ? 0.25 : 0;
      const archivePenalty = hit.source === "archive" ? -0.05 : 0;
      return {
        ...hit,
        overlap,
        fullLength: (hit.durationSec ?? 0) >= 600,
        score: overlap + yearBonus + fullBonus + archivePenalty,
      };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Уверенное совпадение, которое можно сразу показать без выбора вручную:
 * название совпадает хотя бы наполовину, а оценка не ниже порога.
 */
export function autoPick(hits: RankedHit[]): RankedHit | null {
  const top = hits[0];
  if (!top) return null;
  // Год и длительность не спасают: название должно действительно совпасть.
  if (top.overlap < 0.5) return null;
  return top.score >= 0.75 ? top : null;
}

/** Настолько уверенно, что можно сразу записать ссылку в карточку. */
export function isConfident(hit: RankedHit | null): boolean {
  return Boolean(hit && hit.overlap >= 0.85 && hit.score >= 1);
}
