import { describe, expect, it } from "vitest";
import {
  clampProgress,
  cleanupRange,
  continueMovies,
  hasWatchProgress,
  progressLabel,
  sortContinueMovies,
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
  it("нормализует отрицательные и дробные значения", () => {
    expect(
      clampProgress({ seasonCurrent: 1, episodeCurrent: 0 }, {
        watchSeason: 0,
        watchEpisode: -3,
        watchMinute: 12.7,
      }),
    ).toEqual({ watchSeason: 1, watchEpisode: 0, watchMinute: 12 });
  });

  it("подпись места: сезон, серия, минута", () => {
    expect(progressLabel({ watchSeason: 2, watchEpisode: 5, watchMinute: 37 }, true)).toBe(
      "сезон 2 · серия 5 · 37 мин",
    );
    expect(progressLabel({ watchMinute: 12 }, false)).toBe("12 мин");
    expect(progressLabel({}, true)).toBe("");
  });

  it("отметка места не зависит от статуса тайтла", () => {
    // Просмотренное с оставленной минутой всё равно в списке продолжения.
    expect(hasWatchProgress(movie({ watchMinute: 10 }))).toBe(true);
    expect(hasWatchProgress(movie({ watchMinute: 10, status: "watched" }))).toBe(true);
    expect(hasWatchProgress(movie({ watchEpisode: 3 }))).toBe(true);
    expect(hasWatchProgress(movie({ watchSeason: 2 }))).toBe(true);
    expect(hasWatchProgress(movie({}))).toBe(false);
    expect(hasWatchProgress(movie({ watchMinute: 0, watchEpisode: 0 }))).toBe(false);
  });

  it("в «Продолжить просмотр» — все тайтлы с отметкой места", () => {
    const list = continueMovies([
      movie({ id: "a", watchMinute: 10, watchedAt: "2026-01-01T00:00:00Z" }),
      movie({ id: "b", watchedAt: "2026-02-01T00:00:00Z", status: "watched" }),
      movie({ id: "c" }),
      movie({ id: "d", watchEpisode: 4, watchedAt: "2026-01-15T00:00:00Z" }),
    ]);
    expect(list.map((item) => item.id)).toEqual(["b", "d", "a"]);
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

describe("диапазоны очистки ленты", () => {
  const now = new Date(2026, 4, 15, 12, 0, 0); // 15 мая 2026

  it("сегодня — один и тот же день", () => {
    expect(cleanupRange("today", now)).toEqual(["2026-05-15", "2026-05-15"]);
  });

  it("7 дней — включая сегодняшний", () => {
    expect(cleanupRange("7d", now)).toEqual(["2026-05-09", "2026-05-15"]);
  });

  it("30 дней", () => {
    expect(cleanupRange("30d", now)).toEqual(["2026-04-16", "2026-05-15"]);
  });

  it("всё время — от самой ранней записи до сегодня", () => {
    expect(cleanupRange("all", now, "2026-03-02T10:00:00.000Z")).toEqual([
      "2026-03-02",
      "2026-05-15",
    ]);
    expect(cleanupRange("all", now, null)).toEqual(["2000-01-01", "2026-05-15"]);
  });
});
