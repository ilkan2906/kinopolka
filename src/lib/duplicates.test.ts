import { describe, expect, it } from "vitest";
import type { Movie } from "./types";
import {
  collectionKey,
  collectionParts,
  duplicateKey,
  findDuplicateGroups,
} from "./duplicates";

function movie(patch: Partial<Movie>): Movie {
  return {
    id: "m_1",
    tmdbId: null,
    tmdbKind: null,
    title: "Трансформеры",
    originalTitle: "Transformers",
    type: "movie",
    status: "want",
    year: 2007,
    genres: [],
    country: "",
    companies: [],
    description: "",
    posterUrl: "",
    directors: [],
    actors: [],
    ageRating: "",
    recommended: false,
    durationMin: 140,
    seasonsTotal: null,
    seasonCurrent: 1,
    episodesTotal: null,
    episodeDurationMin: null,
    episodeCurrent: 0,
    trackEpisodes: false,
    seasonEpisodes: [],
    rating: null,
    comment: "",
    startDate: "",
    endDate: "",
    collection: "Трансформеры (Коллекция)",
    collectionTmdbId: null,
    trailerKey: null,
    listOnly: false,
    listIds: [],
    createdBy: "u_1",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    updatedBy: "u_1",
    ...patch,
  };
}

describe("поиск дублей", () => {
  it("ловит дубль по tmdb_id даже при разных названиях", () => {
    const groups = findDuplicateGroups([
      movie({ id: "m_1", tmdbId: 1858, title: "Трансформеры" }),
      movie({ id: "m_2", tmdbId: 1858, title: "Transformers (2007)" }),
      movie({ id: "m_3", tmdbId: 1858, tmdbKind: "tv", title: "Трансформеры (сериал)" }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].reason).toBe("tmdb");
    expect(groups[0].movies.map((m) => m.id)).toEqual(["m_1", "m_2"]);
  });

  it("ловит дубль по названию и году, если номера TMDb нет", () => {
    const groups = findDuplicateGroups([
      movie({ id: "m_1", title: "Трансформеры" }),
      movie({ id: "m_2", title: " трансформеры " }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].reason).toBe("title");
    expect(groups[0].movies).toHaveLength(2);
  });

  it("ловит копию без TMDb рядом с оригиналом с TMDb", () => {
    const groups = findDuplicateGroups([
      movie({ id: "m_1", tmdbId: 1858, title: "Трансформеры", year: 2007 }),
      movie({ id: "m_2", tmdbId: null, title: "Трансформеры", year: 2007 }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].movies.map((m) => m.id)).toEqual(["m_1", "m_2"]);
  });

  it("объединяет пересекающиеся группы в одну", () => {
    const groups = findDuplicateGroups([
      movie({ id: "m_1", tmdbId: 1858, title: "Трансформеры", year: 2007 }),
      movie({ id: "m_2", tmdbId: null, title: "Трансформеры", year: 2007 }),
      movie({ id: "m_3", tmdbId: 1858, title: "Трансформеры (другое имя)", year: 2007 }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].movies).toHaveLength(3);
  });

  it("не считает дублем разные годы или разные названия", () => {
    expect(
      findDuplicateGroups([
        movie({ id: "m_1", title: "Человек-паук", year: 1994 }),
        movie({ id: "m_2", title: "Человек-паук", year: 2002 }),
      ]),
    ).toEqual([]);
    expect(
      findDuplicateGroups([
        movie({ id: "m_1", title: "Шрек" }),
        movie({ id: "m_2", title: "Шрек 2" }),
      ]),
    ).toEqual([]);
  });

  it("не считает дублем тайтлы без года и без TMDb", () => {
    expect(
      findDuplicateGroups([
        movie({ id: "m_1", year: 0, title: "Что-то" }),
        movie({ id: "m_2", year: 0, title: "Что-то" }),
      ]),
    ).toEqual([]);
  });

  it("собирает части коллекции только одного владельца", () => {
    const mine = movie({ id: "m_1", createdBy: "u_1" });
    const sameOwner = movie({ id: "m_2", createdBy: "u_1", year: 2009 });
    const stranger = movie({ id: "m_3", createdBy: "u_2", year: 2011 });
    const all = [mine, sameOwner, stranger];
    expect(collectionParts(all, mine).map((m) => m.id)).toEqual(["m_2"]);
    expect(collectionKey(mine)).not.toBe(collectionKey(stranger));
  });

  it("ключ TMDb важнее названия", () => {
    expect(duplicateKey(movie({ tmdbId: 1858 }))).toBe("tmdb:1858:movie");
    expect(duplicateKey(movie({ title: "Шрек", year: 2001 }))).toBe("title:шрек:2001");
  });
});
