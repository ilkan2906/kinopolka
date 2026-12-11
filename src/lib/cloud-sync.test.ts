import { describe, expect, it } from "vitest";
import type { HistoryEntry, Movie } from "./types";
import {
  PAGE_SIZE,
  latestStamp,
  mergeDelta,
  selectEveryPage,
  type DeltaPayload,
  type HistoryRow,
  type MovieRow,
} from "./cloud-sync";

function movieRow(id: string, patch: Partial<MovieRow> = {}): MovieRow {
  return {
    id,
    owner_id: "user-1",
    title: `Тайтл ${id}`,
    original_title: null,
    type: "movie",
    status: "watched",
    year: 2000,
    genres: [],
    country: "",
    companies: [],
    description: "",
    poster_url: "",
    directors: [],
    actors: [],
    age_rating: "",
    recommended: false,
    duration_min: null,
    seasons_total: null,
    season_current: null,
    episodes_total: null,
    episode_duration_min: null,
    episode_current: null,
    rating: null,
    comment: "",
    start_date: null,
    end_date: null,
    collection: "",
    list_ids: [],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    updated_by: "user-1",
    ...patch,
  };
}

function historyRow(id: string, at: string): HistoryRow {
  return {
    id,
    movie_id: "m1",
    field: "status",
    old_value: null,
    new_value: "watched",
    user_id: "user-1",
    at,
  };
}

function delta(patch: Partial<DeltaPayload>): DeltaPayload {
  return {
    movies: [],
    history: [],
    recommendations: [],
    visibleIds: [],
    at: "2026-01-01T00:00:00.000Z",
    ...patch,
  };
}

const base = {
  movies: [
    { id: "a", createdAt: "2026-01-01T00:00:00.000Z", title: "А" },
    { id: "b", createdAt: "2026-02-01T00:00:00.000Z", title: "Б" },
  ] as unknown as Movie[],
  history: [
    { id: "h1", at: "2026-01-01T00:00:00.000Z" },
  ] as unknown as HistoryEntry[],
};

describe("selectEveryPage", () => {
  it("забирает все страницы, а не первые 1000 строк", async () => {
    const total = PAGE_SIZE * 2 + 500;
    const calls: Array<[number, number]> = [];
    const rows = Array.from({ length: total }, (_, index) => ({ id: String(index) }));

    const result = await selectEveryPage<{ id: string }>(async (from, to) => {
      calls.push([from, to]);
      return { data: rows.slice(from, to + 1), error: null };
    });

    expect(result.error).toBeNull();
    expect(result.rows).toHaveLength(total);
    expect(calls).toEqual([
      [0, PAGE_SIZE - 1],
      [PAGE_SIZE, PAGE_SIZE * 2 - 1],
      [PAGE_SIZE * 2, PAGE_SIZE * 3 - 1],
    ]);
  });

  it("останавливается на короткой странице", async () => {
    let calls = 0;
    const result = await selectEveryPage<{ id: string }>(async () => {
      calls += 1;
      return { data: [{ id: "1" }], error: null };
    });
    expect(calls).toBe(1);
    expect(result.rows).toHaveLength(1);
  });

  it("возвращает ошибку и уже загруженное", async () => {
    const result = await selectEveryPage<{ id: string }>(async (from) =>
      from === 0
        ? { data: Array.from({ length: PAGE_SIZE }, () => ({ id: "x" })), error: null }
        : { data: null, error: { message: "boom" } },
    );
    expect(result.error).toBe("boom");
    expect(result.rows).toHaveLength(PAGE_SIZE);
  });
});

describe("latestStamp", () => {
  it("берёт максимум по тайтлам и истории", () => {
    const movies = [movieRow("a", { updated_at: "2026-05-05T10:00:00.000Z" })];
    const history = [historyRow("h1", "2026-06-06T10:00:00.000Z")];
    expect(latestStamp(movies, history, "")).toBe("2026-06-06T10:00:00.000Z");
  });

  it("оставляет прежнюю отметку, если ничего не изменилось", () => {
    expect(latestStamp([], [], "2026-01-01T00:00:00.000Z")).toBe(
      "2026-01-01T00:00:00.000Z",
    );
  });
});

describe("mergeDelta", () => {
  it("добавляет новые, обновляет изменённые и убирает удалённые", () => {
    const merged = mergeDelta(
      base,
      delta({
        movies: [
          movieRow("b", {
            title: "Б (обновлён)",
            updated_at: "2026-03-01T00:00:00.000Z",
          }),
          movieRow("c", { created_at: "2026-04-01T00:00:00.000Z" }),
        ],
        visibleIds: ["b", "c"],
      }),
    );

    expect(merged.movies.map((movie) => movie.id)).toEqual(["c", "b"]);
    expect(merged.movies[1].title).toBe("Б (обновлён)");
  });

  it("не дублирует строку, пришедшую дважды", () => {
    const merged = mergeDelta(
      base,
      delta({
        history: [historyRow("h1", "2026-01-01T00:00:00.000Z")],
        visibleIds: ["a", "b"],
      }),
    );
    expect(merged.history.filter((entry) => entry.id === "h1")).toHaveLength(1);
  });

  it("сортирует историю от свежих к старым", () => {
    const merged = mergeDelta(
      base,
      delta({
        history: [
          historyRow("h2", "2026-07-01T00:00:00.000Z"),
          historyRow("h3", "2026-03-01T00:00:00.000Z"),
        ],
        visibleIds: ["a", "b"],
      }),
    );
    expect(merged.history.map((entry) => entry.id)).toEqual(["h2", "h3", "h1"]);
  });

  it("не теряет остальные части состояния", () => {
    const state = { ...base, customTypes: [{ id: "t1" }] };
    const merged = mergeDelta(state, delta({ visibleIds: ["a", "b"] }));
    expect(merged.customTypes).toEqual([{ id: "t1" }]);
  });

  it("без изменений возвращает тот же объект", () => {
    const merged = mergeDelta(base, delta({ visibleIds: ["a", "b"] }));
    expect(merged).toBe(base);
  });
});
