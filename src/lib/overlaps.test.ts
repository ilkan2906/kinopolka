import { describe, expect, it } from "vitest";
import type { Movie, User } from "./types";
import { collectOverlaps } from "./overlaps";

function movie(patch: Partial<Movie> & { id: string }): Movie {
  return {
    tmdbId: null,
    title: "",
    originalTitle: "",
    type: "movie",
    status: "want",
    year: 0,
    genres: [],
    country: "",
    companies: [],
    tags: [],
    description: "",
    posterUrl: "",
    directors: [],
    actors: [],
    cast: [],
    ageRating: "",
    recommended: false,
    durationMin: null,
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
    collection: "",
    collectionTmdbId: null,
    trailerKey: null,
    listOnly: false,
    listIds: [],
    createdBy: "me",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    updatedBy: "me",
    ...patch,
  } as Movie;
}

const users = [
  { id: "me", name: "Я" },
  { id: "friend", name: "Друг" },
] as User[];

describe("collectOverlaps", () => {
  it("находит одинаковые тайтлы у друзей", () => {
    const mine = [movie({ id: "m1", title: "Матрица", year: 1999 })];
    const all = [
      ...mine,
      movie({ id: "f1", title: "Матрица", year: 1999, createdBy: "friend" }),
    ];

    const groups = collectOverlaps(mine, all, users, "me");
    expect(groups).toHaveLength(1);
    expect(groups[0].user.id).toBe("friend");
    expect(groups[0].items).toHaveLength(1);
  });

  it("считает совпадением одинаковый id TMDb даже при разных названиях", () => {
    const mine = [movie({ id: "m1", title: "Матрица", year: 1999, tmdbId: 603 })];
    const all = [
      ...mine,
      movie({ id: "f1", title: "The Matrix", year: 1999, tmdbId: 603, createdBy: "friend" }),
    ];

    expect(collectOverlaps(mine, all, users, "me")[0].items).toHaveLength(1);
  });

  it("не показывает тайтлы, которые попали в чужой лист только через список", () => {
    const mine = [movie({ id: "m1", title: "Матрица", year: 1999 })];
    const all = [
      ...mine,
      movie({ id: "f1", title: "Матрица", year: 1999, createdBy: "friend", listOnly: true }),
    ];

    expect(collectOverlaps(mine, all, users, "me")).toHaveLength(0);
  });

  it("не дублирует один и тот же тайтл", () => {
    const mine = [movie({ id: "m1", title: "Матрица", year: 1999 })];
    const all = [
      ...mine,
      movie({ id: "f1", title: "Матрица", year: 1999, createdBy: "friend" }),
      movie({ id: "f2", title: "Матрица", year: 1999, createdBy: "friend" }),
    ];

    expect(collectOverlaps(mine, all, users, "me")[0].items).toHaveLength(1);
  });

  it("сортирует людей по числу совпадений", () => {
    const mine = [
      movie({ id: "m1", title: "Матрица", year: 1999 }),
      movie({ id: "m2", title: "Начало", year: 2010 }),
    ];
    const all = [
      ...mine,
      movie({ id: "f1", title: "Матрица", year: 1999, createdBy: "friend" }),
      movie({ id: "s1", title: "Начало", year: 2010, createdBy: "second" }),
      movie({ id: "s2", title: "Матрица", year: 1999, createdBy: "second" }),
    ];
    const everyone = [...users, { id: "second", name: "Второй" } as User];

    const groups = collectOverlaps(mine, all, everyone, "me");
    expect(groups[0].user.id).toBe("second");
    expect(groups[0].items).toHaveLength(2);
  });
});
