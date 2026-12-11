import { matchesSmartQuery, normalizeTitle } from "./utils";

export interface MatchTarget {
  title: string;
  originalTitle?: string | null;
  year?: number | null;
  kind?: "movie" | "tv" | null;
}

export interface MatchCandidate {
  title: string;
  originalTitle?: string | null;
  year: number;
  kind: "movie" | "tv";
}

function titleScore(target: MatchTarget, candidate: MatchCandidate) {
  const wanted = normalizeTitle(target.title);
  const found = normalizeTitle(candidate.title);
  if (!wanted || !found) return 0;
  if (wanted === found) return 100;

  const wantedOriginal = normalizeTitle(target.originalTitle ?? "");
  const foundOriginal = normalizeTitle(candidate.originalTitle ?? "");
  if (wantedOriginal && foundOriginal && wantedOriginal === foundOriginal) {
    return 96;
  }

  if (found.startsWith(wanted) || wanted.startsWith(found)) return 82;
  if (matchesSmartQuery(candidate.title, target.title)) return 64;
  if (
    wantedOriginal &&
    matchesSmartQuery(candidate.originalTitle ?? "", wantedOriginal)
  ) {
    return 60;
  }
  return 0;
}

// Выбираем только уверенное совпадение: лучше показать «не найден», чем
// привязать тайтл к чужому фильму с похожим названием.
export function pickBestTmdbMatch<T extends MatchCandidate>(
  candidates: T[],
  target: MatchTarget,
): T | null {
  let best: T | null = null;
  let bestScore = 0;

  for (const candidate of candidates) {
    let score = titleScore(target, candidate);
    if (!score) continue;
    if (target.kind && candidate.kind === target.kind) score += 14;

    const wantedYear = target.year ?? 0;
    if (wantedYear && candidate.year) {
      const diff = Math.abs(wantedYear - candidate.year);
      if (diff === 0) score += 20;
      else if (diff === 1) score += 10;
      else if (diff > 2) score -= 35;
    }

    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  if (!best || bestScore < 60) return null;
  if (
    target.year &&
    best.year &&
    Math.abs(target.year - best.year) > 2
  ) {
    return null;
  }
  return best;
}
