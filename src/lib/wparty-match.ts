// wparty: подбор тайтла по названию и году через их поиск (Кинопоиск id).
// Нужно, чтобы комната открывалась уже с нужным фильмом: wparty понимает
// параметр ?kp=<id> и сам подставляет источник.

export interface WpartyCandidate {
  id: number;
  name: string;
  year?: string | number | null;
}

/** Сколько слов названия совпало (без учёта регистра и пунктуации). */
export function titleWordOverlap(query: string, candidate: string): number {
  const norm = (value: string) =>
    value
      .toLocaleLowerCase("ru")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const want = norm(query)
    .split(" ")
    .filter((word) => word.length > 1);
  if (want.length === 0) return 0;
  const have = new Set(
    norm(candidate)
      .split(" ")
      .filter((word) => word.length > 1),
  );
  const matched = want.filter((word) => have.has(word)).length;
  return matched / want.length;
}

export function pickWpartyMatch<T extends WpartyCandidate>(
  hits: T[],
  title: string,
  year?: number | null,
): T | null {
  if (!hits.length) return null;
  let best: T | null = null;
  let bestScore = 0;
  for (const hit of hits) {
    const overlap = titleWordOverlap(title, hit.name ?? "");
    if (overlap < 0.5) continue;
    const hitYear = Number(hit.year ?? 0);
    const yearBonus =
      year && hitYear && Math.abs(hitYear - year) <= 1 ? 0.2 : 0;
    const score = overlap + yearBonus;
    if (score > bestScore) {
      bestScore = score;
      best = hit;
    }
  }
  return best;
}
