import { describe, expect, it } from "vitest";
import {
  clampProgress,
  isContinueWatching,
  progressLabel,
  sortContinueMovies,
  statusAfterContinue,
  type WatchProgressMovie,
} from "./watch-progress";

function movie(patch: Partial<WatchProgressMovie> = {}): WatchProgressMovie {
  return {
    id: "m1",
    status: "watching",
    seasonCurrent: 1,
    episodeCurrent: 0,
    durationMin: 100,
    episodeDurationMin: null,
    watchSeason: null,
    watchEpisode: null,
    watchMinute: null,
    watchedAt: null,
    ...patch,
  };
}

describe("прогресс просмотра", () => {
  it("«продолжить позже» возвращает просмотренное в «смотрю»", () => {
    expect(statusAfterContinue("watched")).toBe("watching");
    expect(statusAfterContinue("rewatch")).toBe("watching");
    expect(statusAfterContinue("watching")).toBe("watching");
    expect(statusAfterContinue("want")).toBe("want");
  });

  it("нормализует отрицательные и дробные значения", () => {
    expect(
      clampProgress({ seasonCurrent: 1, episodeCurrent: 0 }, {
        watchSeason: 0,
        watchEpisode: -3,
        watchMinute: 12.7,
      }),
    ).toEqual({ watchSeason: 1, watchEpisode: 0, watchMinute: 12 });
  });

  it("пустые значения остаются пустыми", () => {
    expect(
      clampProgress({ seasonCurrent: 1, episodeCurrent: 0 }, {}),
    ).toEqual({ watchSeason: null, watchEpisode: null, watchMinute: null });
  });

  it("подпись сериала и фильма", () => {
    expect(
      progressLabel({ watchSeason: 2, watchEpisode: 5, watchMinute: 37 }, true),
    ).toBe("сезон 2 · серия 5 · 37 мин");
    expect(progressLabel({ watchMinute: 15 })).toBe("15 мин");
    expect(progressLabel({})).toBe("");
  });

  it("в «Продолжить» попадает только начатое и не завершённое", () => {
    expect(isContinueWatching(movie({ watchedAt: "2026-01-01T00:00:00Z" }))).toBe(true);
    expect(isContinueWatching(movie({ watchMinute: 10 }))).toBe(false);
    expect(
      isContinueWatching(movie({ watchedAt: "2026-01-01T00:00:00Z", status: "watched" })),
    ).toBe(false);
    expect(
      isContinueWatching(movie({ watchedAt: "2026-01-01T00:00:00Z", status: "rewatch" })),
    ).toBe(false);
  });

  it("сортирует по времени последнего просмотра (новые выше)", () => {
    const sorted = sortContinueMovies([
      movie({ id: "old", watchedAt: "2026-01-01T00:00:00Z" }),
      movie({ id: "new", watchedAt: "2026-02-01T00:00:00Z" }),
      movie({ id: "mid", watchedAt: "2026-01-15T00:00:00Z" }),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(["new", "mid", "old"]);
  });

  it("битая дата не ломает сортировку", () => {
    const sorted = sortContinueMovies([
      movie({ id: "bad", watchedAt: "не дата" }),
      movie({ id: "good", watchedAt: "2026-01-01T00:00:00Z" }),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(["good", "bad"]);
  });
});
