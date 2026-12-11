import { describe, expect, it } from "vitest";
import {
  EMPTY_TMDB_FILTERS,
  countTmdbFilters,
  hasTmdbFilters,
  tmdbDiscoverUrl,
  toggleNumber,
  toggleString,
} from "./tmdb-filters";

describe("фильтры TMDb", () => {
  it("пустые фильтры ничего не значат", () => {
    expect(hasTmdbFilters(EMPTY_TMDB_FILTERS)).toBe(false);
    expect(countTmdbFilters(EMPTY_TMDB_FILTERS)).toBe(0);
  });

  it("считает выбранные условия", () => {
    const filters = {
      ...EMPTY_TMDB_FILTERS,
      genres: [28, 12],
      countries: ["RU"],
      people: ["Бред Питт"],
      yearFrom: "1990",
      ratingFrom: "7",
    };
    expect(countTmdbFilters(filters)).toBe(6);
    expect(hasTmdbFilters(filters)).toBe(true);
  });

  it("добавляет и убирает значения в категории", () => {
    expect(toggleNumber([], 28)).toEqual([28]);
    expect(toggleNumber([28], 28)).toEqual([]);
    expect(toggleString([], "RU")).toEqual(["RU"]);
    expect(toggleString(["RU", "US"], "RU")).toEqual(["US"]);
  });

  it("собирает адрес подбора с несколькими значениями", () => {
    const url = new URL(
      tmdbDiscoverUrl(
        {
          ...EMPTY_TMDB_FILTERS,
          kind: "tv",
          genres: [35, 18],
          countries: ["RU", "KZ"],
          people: ["Актёр"],
          yearFrom: "2000",
          yearTo: "2010",
          ratingFrom: "7",
          sort: "vote_average.desc",
        },
        3,
      ),
      "https://kinopolka.test",
    );
    expect(url.pathname).toBe("/api/tmdb");
    expect(url.searchParams.get("discover")).toBe("1");
    expect(url.searchParams.get("kind")).toBe("tv");
    expect(url.searchParams.get("genres")).toBe("35,18");
    expect(url.searchParams.get("countries")).toBe("RU,KZ");
    expect(url.searchParams.get("people")).toBe("Актёр");
    expect(url.searchParams.get("yearFrom")).toBe("2000");
    expect(url.searchParams.get("yearTo")).toBe("2010");
    expect(url.searchParams.get("ratingFrom")).toBe("7");
    expect(url.searchParams.get("page")).toBe("3");
  });

  it("не отправляет пустые условия", () => {
    const url = new URL(
      tmdbDiscoverUrl(EMPTY_TMDB_FILTERS, 1),
      "https://kinopolka.test",
    );
    expect(url.searchParams.has("genres")).toBe(false);
    expect(url.searchParams.has("countries")).toBe(false);
    expect(url.searchParams.has("ratingFrom")).toBe(false);
  });
});
