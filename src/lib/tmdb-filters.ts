// Состояние фильтров подбора TMDb. Отдельный модуль, потому что та же панель
// нужна и в «Подборках», и в окне добавления тайтла.

export type TmdbKind = "movie" | "tv";

export interface TmdbFilterState {
  kind: TmdbKind;
  /** Номера жанров TMDb. Несколько значений — «любой из». */
  genres: number[];
  /** Коды стран ISO: RU, US, FR… Несколько — «любая из». */
  countries: string[];
  /** Имена актёров. Несколько — «снимались вместе». */
  people: string[];
  yearFrom: string;
  yearTo: string;
  ratingFrom: string;
  sort: string;
}

export const EMPTY_TMDB_FILTERS: TmdbFilterState = {
  kind: "movie",
  genres: [],
  countries: [],
  people: [],
  yearFrom: "",
  yearTo: "",
  ratingFrom: "",
  sort: "popularity.desc",
};

export function countTmdbFilters(filters: TmdbFilterState) {
  return (
    filters.genres.length +
    filters.countries.length +
    filters.people.length +
    (filters.yearFrom ? 1 : 0) +
    (filters.yearTo ? 1 : 0) +
    (filters.ratingFrom ? 1 : 0)
  );
}

// Фильтры-«условия». Тип и сортировка сюда не входят: они есть всегда.
export function hasTmdbFilters(filters: TmdbFilterState) {
  return countTmdbFilters(filters) > 0;
}

export function toggleNumber(list: number[], value: number) {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];
}

export function toggleString(list: string[], value: string) {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];
}

export function tmdbDiscoverUrl(filters: TmdbFilterState, page = 1) {
  const params = new URLSearchParams({
    discover: "1",
    kind: filters.kind,
    page: String(page),
    sort: filters.sort,
  });
  if (filters.genres.length > 0) params.set("genres", filters.genres.join(","));
  if (filters.countries.length > 0) {
    params.set("countries", filters.countries.join(","));
  }
  if (filters.people.length > 0) {
    params.set("people", filters.people.join(","));
  }
  if (filters.yearFrom) params.set("yearFrom", filters.yearFrom);
  if (filters.yearTo) params.set("yearTo", filters.yearTo);
  if (filters.ratingFrom) params.set("ratingFrom", filters.ratingFrom);
  return `/api/tmdb?${params.toString()}`;
}
