import type { Movie, User } from "./types";
import { sameMovieTitle } from "./utils";

// Минимум полей, по которым узнаём «тот же тайтл». Подходит и для готового
// Movie, и для только что заполненного черновика MovieDraft.
export type OverlapTitle = {
  tmdbId?: number | null;
  title: string;
  year: number;
  type?: string;
};

export interface OverlapItem {
  // Тайтл, который есть у вас (для общей вкладки) или который вы только что
  // добавили (для подсказки после добавления).
  title: OverlapTitle;
  // Его копия в чужом листе — со своим статусом, оценкой и комментарием.
  theirMovie: Movie;
}

export interface OverlapGroup {
  user: User;
  items: OverlapItem[];
}

// Чужой тайтл считаем «в листе», только если он не попал туда исключительно
// через совместный список. Иначе подсказка говорила бы о тайтле, которого в
// личном листе человека нет.
function inPersonalSheet(movie: Movie) {
  return !movie.listOnly;
}

export function findTitleMatches(
  title: { tmdbId?: number | null; title: string; year: number },
  movies: Movie[],
  excludeUserId: string,
): Movie[] {
  return movies.filter(
    (movie) =>
      movie.createdBy !== excludeUserId &&
      inPersonalSheet(movie) &&
      sameMovieTitle(title, movie),
  );
}

// Совпадения по всем моим тайтлам: для каждого доступного человека собираем
// список «мой тайтл → его тайтл». Люди без совпадений не попадают в результат.
export function collectOverlaps(
  ownMovies: Movie[],
  allVisibleMovies: Movie[],
  users: User[],
  currentUserId: string,
): OverlapGroup[] {
  const byUser = new Map<string, OverlapGroup>();
  for (const title of ownMovies) {
    if (title.listOnly) continue;
    for (const theirMovie of findTitleMatches(
      title,
      allVisibleMovies,
      currentUserId,
    )) {
      const user = users.find((item) => item.id === theirMovie.createdBy);
      if (!user) continue;
      const group = byUser.get(user.id) ?? { user, items: [] };
      // Один и тот же тайтл не должен появиться дважды, даже если у человека
      // в листе случайно оказались две записи.
      if (
        !group.items.some(
          (item) =>
            item.theirMovie.id === theirMovie.id ||
            sameMovieTitle(item.title, title),
        )
      ) {
        group.items.push({ title, theirMovie });
      }
      byUser.set(user.id, group);
    }
  }
  return [...byUser.values()]
    .map((group) => ({
      ...group,
      items: [...group.items].sort(
        (a, b) =>
          a.title.title.localeCompare(b.title.title, "ru") ||
          a.title.year - b.title.year,
      ),
    }))
    .sort((a, b) => b.items.length - a.items.length);
}

// Совпадения для только что добавленных тайтлов. Нужны, чтобы сразу показать:
// «у Ани уже есть этот фильм, статус — Просмотрено».
export function collectMatchesForTitles(
  titles: { tmdbId?: number | null; title: string; year: number; type?: string }[],
  allVisibleMovies: Movie[],
  users: User[],
  currentUserId: string,
): OverlapGroup[] {
  const byUser = new Map<string, OverlapGroup>();
  for (const title of titles) {
    for (const theirMovie of findTitleMatches(
      title,
      allVisibleMovies,
      currentUserId,
    )) {
      const user = users.find((item) => item.id === theirMovie.createdBy);
      if (!user) continue;
      const group = byUser.get(user.id) ?? { user, items: [] };
      if (
        !group.items.some(
          (item) =>
            item.theirMovie.id === theirMovie.id ||
            sameMovieTitle(item.title, title),
        )
      ) {
        // Для подсказки после добавления достаточно полей, по которым тайтл
        // узнаётся; type нужен для подписи в окне.
        group.items.push({
          title: {
            tmdbId: title.tmdbId,
            title: title.title,
            year: title.year,
            type: (title as { type?: string }).type ?? "",
          },
          theirMovie,
        });
      }
      byUser.set(user.id, group);
    }
  }
  return [...byUser.values()].sort((a, b) => b.items.length - a.items.length);
}
