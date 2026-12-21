import { describe, expect, it } from "vitest";
import { filterMovies } from "./filtering";
import type { Filters, Movie } from "./types";

function filters(patch: Partial<Filters>): Filters {
  return {
    query: "",
    types: [],
    statuses: [],
    genres: [],
    tags: [],
    countries: [],
    companies: [],
    collections: [],
    directors: [],
    actors: [],
    missingFields: [],
    yearFrom: "",
    yearTo: "",
    ratingFrom: null,
    ratingTo: null,
    dateMode: "all",
    commentMode: "all",
    tmdbMode: "all",
    ...patch,
  };
}

function movie(patch: Partial<Movie> & { id: string }): Movie {
  return {
    title: "Тайтл",
    originalTitle: "",
    type: "movie",
    status: "want",
    year: 2000,
    genres: [],
    country: "",
    description: "",
    posterUrl: "",
    directors: [],
    actors: [],
    cast: [],
    rating: null,
    comment: "",
    collection: "",
    listIds: [],
    tmdbId: null,
    ...patch,
  } as Movie;
}

describe("фильтр по жанрам", () => {
  const movies = [
    movie({ id: "a", title: "Первый", genres: ["драма"] }),
    movie({ id: "b", title: "Второй", genres: ["Драма", "Комедия"] }),
    movie({ id: "c", title: "Третий", genres: ["Фантастика"] }),
  ];

  it("находит оба написания жанра при выборе «драма»", () => {
    const found = filterMovies(movies, filters({ genres: ["драма"] }));
    expect(found.map((item) => item.id).sort()).toEqual(["a", "b"]);
  });

  it("регистр выбранного жанра тоже не важен", () => {
    const found = filterMovies(movies, filters({ genres: ["ДРАМА"] }));
    expect(found.map((item) => item.id).sort()).toEqual(["a", "b"]);
  });

  it("не подмешивает чужие жанры", () => {
    const found = filterMovies(movies, filters({ genres: ["комедия"] }));
    expect(found.map((item) => item.id)).toEqual(["b"]);
  });

  it("несколько жанров — любой из выбранных", () => {
    const found = filterMovies(
      movies,
      filters({ genres: ["фантастика", "драма"] }),
    );
    expect(found).toHaveLength(3);
  });
});
