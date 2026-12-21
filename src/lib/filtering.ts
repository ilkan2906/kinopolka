import type { Filters, Movie, SortState } from "./types";
import {
  fieldMatchScore,
  isKeyFieldEmpty,
  isTmdbLinked,
  matchesSearchWords,
  queryWords,
  searchWords,
  totalEpisodes,
  totalWatchedMinutes,
  watchedEpisodes,
} from "./utils";

const collator = new Intl.Collator("ru", { sensitivity: "base" });

// Тяжёлая часть поиска — разбор полей тайтла на слова. Тайтлы в сторе
// неизменяемые: при правке создаётся новый объект, поэтому кеш по ссылке
// сам сбрасывается. На слабых ПК это убирает заметные лаги при наборе.
interface MovieSearchIndex {
  title: string[];
  originalTitle: string[];
  collection: string[];
  meta: string[];
  text: string[];
  all: string[];
}

const indexCache = new WeakMap<Movie, MovieSearchIndex>();

function wordsOf(value: string | number | null | undefined) {
  return searchWords(String(value ?? ""));
}

function searchIndex(movie: Movie): MovieSearchIndex {
  const cached = indexCache.get(movie);
  if (cached) return cached;
  const title = wordsOf(movie.title);
  const originalTitle = wordsOf(movie.originalTitle);
  const collection = wordsOf(movie.collection);
  const meta = [
    ...wordsOf(movie.country),
    ...wordsOf(movie.ageRating),
    ...wordsOf(movie.year),
    ...movie.directors.flatMap(wordsOf),
    ...movie.actors.flatMap(wordsOf),
    ...movie.genres.flatMap(wordsOf),
    ...(movie.tags ?? []).flatMap(wordsOf),
    ...(movie.companies ?? []).flatMap(wordsOf),
    ...(movie.cast ?? []).map((person) => wordsOf(person.name)).flat(),
  ];
  const text = [...wordsOf(movie.description), ...wordsOf(movie.comment)];
  const index: MovieSearchIndex = {
    title,
    originalTitle,
    collection,
    meta,
    text,
    all: [...title, ...originalTitle, ...collection, ...meta, ...text],
  };
  indexCache.set(movie, index);
  return index;
}

export function filterMovies(movies: Movie[], filters: Filters) {
  const query = filters.query.trim();
  const tokens = query ? queryWords(query) : [];
  const yearFrom = filters.yearFrom ? Number(filters.yearFrom) : null;
  const yearTo = filters.yearTo ? Number(filters.yearTo) : null;

  // Сначала отбираем по всем обычным фильтрам. Поиск применяем отдельно:
  // так можно показывать сначала совпадения по названию, а не всё подряд.
  const base = movies.filter((movie) => {
    if (filters.tmdbMode !== "all") {
      const linked = isTmdbLinked(movie);
      // «Без TMDb» — только созданные вручную. Старые добавления из TMDb
      // (с постером TMDb, коллекцией или трейлером) сюда не попадают.
      if (filters.tmdbMode === "missing" && linked) return false;
      if (filters.tmdbMode === "linked" && !linked) return false;
    }

    if (filters.types.length > 0 && !filters.types.includes(movie.type)) {
      return false;
    }
    if (
      filters.statuses.length > 0 &&
      !filters.statuses.includes(movie.status)
    ) {
      return false;
    }
    if (filters.genres.length > 0) {
      // Жанры в базе бывают и «драма», и «Драма» — регистр не должен
      // влиять ни на варианты, ни на отбор.
      const movieGenres = new Set(
        movie.genres.map((genre) => genre.trim().toLocaleLowerCase("ru")),
      );
      if (
        !filters.genres.some((genre) =>
          movieGenres.has(genre.trim().toLocaleLowerCase("ru")),
        )
      ) {
        return false;
      }
    }
    if (filters.tags.length > 0) {
      const tags = (movie.tags ?? []).map((tag) => tag.toLowerCase());
      if (
        !filters.tags.some((tag) => tags.includes(tag.toLowerCase()))
      ) {
        return false;
      }
    }
    if (filters.countries.length > 0) {
      const countries = movie.country
        .split(",")
        .map((part) => part.trim().toLowerCase())
        .filter(Boolean);
      if (
        !filters.countries.some((country) =>
          countries.includes(country.toLowerCase()),
        )
      ) {
        return false;
      }
    }
    if (filters.companies.length > 0) {
      const companies = (movie.companies ?? []).map((company) =>
        company.toLowerCase(),
      );
      if (
        !filters.companies.some((company) =>
          companies.includes(company.toLowerCase()),
        )
      ) {
        return false;
      }
    }
    if (filters.directors.length > 0) {
      const directors = movie.directors.map((name) => name.toLowerCase());
      if (
        !filters.directors.some((name) =>
          directors.includes(name.toLowerCase()),
        )
      ) {
        return false;
      }
    }
    if (filters.actors.length > 0) {
      const actors = [
        ...movie.actors,
        ...(movie.cast ?? []).map((person) => person.name),
      ].map((name) => name.toLowerCase());
      if (
        !filters.actors.some((name) => actors.includes(name.toLowerCase()))
      ) {
        return false;
      }
    }
    if (yearFrom !== null && movie.year < yearFrom) return false;
    if (yearTo !== null && movie.year > yearTo) return false;
    if (filters.ratingFrom !== null || filters.ratingTo !== null) {
      if (movie.rating === null) return false;
      if (filters.ratingFrom !== null && movie.rating < filters.ratingFrom) {
        return false;
      }
      if (filters.ratingTo !== null && movie.rating > filters.ratingTo) {
        return false;
      }
    }
    if (filters.collections.length > 0) {
      const collection = movie.collection.trim().toLowerCase();
      if (
        !filters.collections.some(
          (name) => collection === name.trim().toLowerCase(),
        )
      ) {
        return false;
      }
    }
    if (
      filters.missingFields.length > 0 &&
      !filters.missingFields.some((field) => isKeyFieldEmpty(movie, field))
    ) {
      return false;
    }
    if (filters.dateMode !== "all") {
      const hasDates = Boolean(movie.startDate || movie.endDate);
      if (filters.dateMode === "with" && !hasDates) return false;
      if (filters.dateMode === "without" && hasDates) return false;
    }
    if (filters.commentMode !== "all") {
      const hasComment = Boolean(movie.comment.trim());
      if (filters.commentMode === "with" && !hasComment) return false;
      if (filters.commentMode === "without" && hasComment) return false;
    }

    return true;
  });

  if (!query || tokens.length === 0) return base;

  // Запрос только из цифр почти всегда означает год — тогда не скрываем
  // совпадения по году из-за того, что год не написан в названии.
  const numericOnly = tokens.every((token) => /^\d+$/.test(token));

  const scored: { movie: Movie; strong: boolean; rank: number }[] = [];
  for (const movie of base) {
    const index = searchIndex(movie);
    if (!matchesSearchWords(index.all, query)) continue;

    const title = Math.max(
      fieldMatchScore(index.title, tokens),
      fieldMatchScore(index.originalTitle, tokens),
    );
    const collection = fieldMatchScore(index.collection, tokens);
    const meta = fieldMatchScore(index.meta, tokens);
    const text = fieldMatchScore(index.text, tokens);
    // Совпадение по названию или коллекции — самое важное. Если оно есть,
    // описания и второстепенные поля уже не засоряют выдачу.
    const strong = title > 0 || collection > 0;
    scored.push({
      movie,
      strong,
      rank: title * 100 + collection * 40 + meta * 10 + text,
    });
  }

  // Если нашлось хоть одно совпадение по названию — показываем только их.
  // Иначе (поиск по актёру, жанру, году) оставляем остальные совпадения.
  const hasStrong = scored.some((item) => item.strong);
  const kept =
    hasStrong && !numericOnly
      ? scored.filter((item) => item.strong)
      : scored;

  return kept
    .sort((a, b) => b.rank - a.rank)
    .map((item) => item.movie);
}

export function sortMovies(movies: Movie[], sort: SortState) {
  const direction = sort.dir === "asc" ? 1 : -1;
  const sorted = [...movies];

  sorted.sort((a, b) => {
    switch (sort.key) {
      case "title":
        return collator.compare(a.title, b.title) * direction;
      case "year":
        return (a.year - b.year) * direction;
      case "rating": {
        if (a.rating === null && b.rating === null) return 0;
        if (a.rating === null) return 1;
        if (b.rating === null) return -1;
        return (a.rating - b.rating) * direction;
      }
      case "episodes": {
        const progressA = totalEpisodes(a)
          ? watchedEpisodes(a) / totalEpisodes(a)
          : -1;
        const progressB = totalEpisodes(b)
          ? watchedEpisodes(b) / totalEpisodes(b)
          : -1;
        return (progressA - progressB) * direction;
      }
      case "watched":
        return (
          (totalWatchedMinutes(a) - totalWatchedMinutes(b)) *
          direction
        );
      case "updatedAt":
      default:
        return a.updatedAt.localeCompare(b.updatedAt) * direction;
    }
  });

  return sorted;
}
