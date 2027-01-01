import type { Movie } from "./types";
import { normalizeTitle } from "./utils";

// Проверка полки на дубли. Один и тот же фильм мог попасть в лист дважды
// (после импорта, ручного добавления или копии без номера TMDb).
// Считаем дублями, если совпало ЛЮБОЕ из:
//  - одинаковый номер TMDb + тип (movie/tv);
//  - одинаковое нормализованное название и год (год обязателен: «Человек-паук»
//    1994 и 2002 — разные тайтлы).
// Важно: копия может быть без номера TMDb, а оригинал с ним — поэтому
// проверяем оба признака независимо и объединяем пересекающиеся группы.

export type DuplicateReason = "tmdb" | "title";

export interface DuplicateGroup {
  key: string;
  reason: DuplicateReason;
  movies: Movie[];
}

function tmdbKey(movie: Movie): string | null {
  return movie.tmdbId ? `tmdb:${movie.tmdbId}:${movie.tmdbKind ?? "movie"}` : null;
}

function titleKey(movie: Movie): string | null {
  const title = normalizeTitle(movie.title);
  if (!title || !movie.year) return null;
  return `title:${title}:${movie.year}`;
}

// Ключ для проверки одной записи (нужен и тестам, и интерфейсу).
export function duplicateKey(movie: Movie, reason?: DuplicateReason): string | null {
  if (reason === "title") return titleKey(movie);
  if (reason === "tmdb") return tmdbKey(movie);
  return tmdbKey(movie) ?? titleKey(movie);
}

function buckets(movies: Movie[], keyOf: (movie: Movie) => string | null) {
  const map = new Map<string, Movie[]>();
  for (const movie of movies) {
    const key = keyOf(movie);
    if (!key) continue;
    const bucket = map.get(key);
    if (bucket) bucket.push(movie);
    else map.set(key, [movie]);
  }
  return map;
}

export function findDuplicateGroups(movies: Movie[]): DuplicateGroup[] {
  const byTmdb = buckets(movies, tmdbKey);
  const byTitle = buckets(movies, titleKey);

  // Объединяем пересекающиеся группы (один и тот же тайтл может совпасть и по
  // TMDb, и по названию): склеиваем по общему id тайтла.
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    let root = parent.get(id) ?? id;
    if (root !== id) {
      root = find(root);
      parent.set(id, root);
    }
    return root;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  const candidateGroups: Movie[][] = [];
  for (const map of [byTmdb, byTitle]) {
    for (const list of map.values()) {
      if (list.length < 2) continue;
      candidateGroups.push(list);
      for (let i = 1; i < list.length; i++) union(list[0].id, list[i].id);
    }
  }
  if (!candidateGroups.length) return [];

  const merged = new Map<string, Movie[]>();
  const seen = new Set<string>();
  for (const group of candidateGroups) {
    for (const movie of group) {
      if (seen.has(movie.id)) continue;
      seen.add(movie.id);
      const root = find(movie.id);
      const bucket = merged.get(root);
      if (bucket) bucket.push(movie);
      else merged.set(root, [movie]);
    }
  }

  const result: DuplicateGroup[] = [];
  for (const [root, list] of merged) {
    if (list.length < 2) continue;
    const hasTmdbPair = list.some((movie) => movie.tmdbId);
    result.push({
      key: root,
      reason: hasTmdbPair ? "tmdb" : "title",
      movies: list.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    });
  }
  return result.sort((a, b) => b.movies.length - a.movies.length);
}

// Ключ коллекции: одинаковое название у разных людей — разные коллекции,
// смешивать их в карточке нельзя.
export function collectionKey(movie: {
  createdBy: string;
  collection: string;
}): string {
  return `${movie.createdBy}:${movie.collection.trim().toLowerCase()}`;
}

// Части той же коллекции того же владельца (без текущего тайтла).
export function collectionParts(all: Movie[], movie: Movie): Movie[] {
  const name = movie.collection.trim().toLowerCase();
  if (!name) return [];
  return all
    .filter(
      (item) =>
        item.id !== movie.id &&
        item.createdBy === movie.createdBy &&
        item.collection.trim().toLowerCase() === name,
    )
    .sort((a, b) => a.year - b.year);
}
